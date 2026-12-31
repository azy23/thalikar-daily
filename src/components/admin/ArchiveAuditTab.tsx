import { useCallback, useEffect, useMemo, useState } from 'react';
import type { MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ExternalLink,
  FileText,
  History,
  Loader2,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  EDITION_STATUS_LABELS,
  formatEditionDateDisplay,
  toMyanmarDigits,
} from '../../lib/formatters';
import type { AuditLog, Edition, EditionStatus } from '../../types/database';

type EditionFilter = 'all' | EditionStatus;

interface ArchiveAuditTabProps {
  refreshToken: number;
  onToast: (type: 'ok' | 'err', text: string) => void;
}

interface DeleteEditionResult {
  edition_id: string;
  edition_date: string;
  issue_no: number;
  previous_status: EditionStatus;
  articles_deleted: number;
  placements_deleted: number;
  refunded_credits: number;
}

const ACTION_LABELS: Record<string, string> = {
  publish_edition: 'စာစောင် ထုတ်ဝေ',
  archive_edition: 'စာစောင် Archive လုပ်',
  delete_edition: 'စာစောင် ဖျက်ပစ်',
  create_ad_contract: 'ကြော်ငြာစာချုပ်အသစ် ဖွင့်',
  extend_ad_credits: 'ကြော်ငြာ Credit တိုး',
  record_ad_payment: 'ငွေသွင်း မှတ်တမ်းတင်',
  revoke_ad_credits: 'ကြော်ငြာ Credit ပြန်နှုတ်',
};

function formatAuditTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-GB', {
      timeZone: 'Asia/Yangon',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function summarizeAuditDetail(log: AuditLog): string {
  const d = log.detail_json;
  if (!d) return '—';

  if (log.action === 'delete_edition') {
    const issueNo = typeof d.issue_no === 'number' ? d.issue_no : '?';
    const edDate = typeof d.edition_date === 'string' ? d.edition_date : '—';
    const prevStatus =
      typeof d.previous_status === 'string' ? d.previous_status : '—';
    const refunded =
      typeof d.refunded_credits === 'number' ? d.refunded_credits : 0;
    return `အမှတ် (${issueNo}) • ${edDate} • မူလ: ${prevStatus}${
      refunded > 0 ? ` • Credit ပြန်ထည့်: ${refunded}` : ''
    }`;
  }

  if (log.action === 'publish_edition') {
    const issueNo = typeof d.issue_no === 'number' ? d.issue_no : '?';
    const adsBilled = typeof d.ads_billed === 'number' ? d.ads_billed : 0;
    return `အမှတ် (${issueNo}) • ကြော်ငြာဖြတ်: ${adsBilled}`;
  }

  if (log.action === 'archive_edition') {
    const issueNo = typeof d.issue_no === 'number' ? d.issue_no : '?';
    const edDate = typeof d.edition_date === 'string' ? d.edition_date : '—';
    return `အမှတ် (${issueNo}) • ${edDate}`;
  }

  return Object.entries(d)
    .slice(0, 4)
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join(' • ');
}

export function ArchiveAuditTab({
  refreshToken,
  onToast,
}: ArchiveAuditTabProps) {
  const [editions, setEditions] = useState<Edition[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<EditionFilter>('all');

  const [archivingId, setArchivingId] = useState<string | null>(null);

  // Delete modal state
  const [deleteTarget, setDeleteTarget] = useState<Edition | null>(null);
  const [impactLoading, setImpactLoading] = useState(false);
  const [articleCount, setArticleCount] = useState(0);
  const [billedAdCount, setBilledAdCount] = useState(0);
  const [refundCredits, setRefundCredits] = useState(false);
  const [confirmAck, setConfirmAck] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);

    try {
      const [edRes, logRes] = await Promise.all([
        supabase
          .from('editions')
          .select('*')
          .order('edition_date', { ascending: false })
          .order('issue_no', { ascending: false })
          .limit(100),
        supabase
          .from('audit_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(60),
      ]);

      if (edRes.error) throw new Error(edRes.error.message);
      if (logRes.error) throw new Error(logRes.error.message);

      setEditions((edRes.data as Edition[]) ?? []);
      setAuditLogs((logRes.data as AuditLog[]) ?? []);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Archive နှင့် Audit အချက်အလက်များ ဖတ်၍မရပါ။',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshToken]);

  useEffect(() => {
    if (!deleteTarget) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !deleting) {
        setDeleteTarget(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [deleteTarget, deleting]);

  const filteredEditions = useMemo(() => {
    if (filter === 'all') return editions;
    return editions.filter((ed) => ed.status === filter);
  }, [editions, filter]);

  const handleArchive = async (ed: Edition) => {
    if (!supabase) return;
    setArchivingId(ed.id);
    try {
      const { error: err } = await supabase.rpc('archive_edition', {
        p_edition_id: ed.id,
      });
      if (err) throw new Error(err.message);
      onToast(
        'ok',
        `အမှတ် (${toMyanmarDigits(ed.issue_no)}) ကို Archive ပြောင်းလဲပြီးပါပြီ။`,
      );
      await loadData();
    } catch (err: unknown) {
      onToast(
        'err',
        err instanceof Error ? err.message : 'Archive လုပ်၍ မရပါ။',
      );
    } finally {
      setArchivingId(null);
    }
  };

  const openDeleteModal = async (ed: Edition) => {
    setDeleteTarget(ed);
    setArticleCount(0);
    setBilledAdCount(0);
    setRefundCredits(false);
    setConfirmAck(false);
    setDeleteError(null);

    if (!supabase) return;
    setImpactLoading(true);
    try {
      const [artRes, plcRes] = await Promise.all([
        supabase
          .from('articles')
          .select('id', { count: 'exact', head: true })
          .eq('edition_id', ed.id),
        supabase
          .from('edition_ad_placements')
          .select('id', { count: 'exact', head: true })
          .eq('edition_id', ed.id)
          .eq('is_billed', true),
      ]);

      setArticleCount(artRes.count ?? 0);
      setBilledAdCount(plcRes.count ?? 0);
    } catch {
      // Non-blocking: deletion RPC will still report exact counts
    } finally {
      setImpactLoading(false);
    }
  };

  const closeDeleteModal = () => {
    if (deleting) return;
    setDeleteTarget(null);
  };

  const handleBackdropMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) {
      closeDeleteModal();
    }
  };

  const handleConfirmDelete = async () => {
    if (!supabase || !deleteTarget || !confirmAck) return;
    setDeleting(true);
    setDeleteError(null);

    try {
      const { data, error: err } = await supabase.rpc('delete_edition', {
        p_edition_id: deleteTarget.id,
        p_refund_ad_credits:
          deleteTarget.status !== 'draft' ? refundCredits : false,
      });

      if (err) throw new Error(err.message);

      const res = data as DeleteEditionResult | null;
      const refunded = res?.refunded_credits ?? 0;

      setDeleteTarget(null);
      await loadData();

      if (refunded > 0) {
        onToast(
          'ok',
          `အမှတ် (${toMyanmarDigits(
            deleteTarget.issue_no,
          )}) ကို ဖျက်ပြီးပါပြီ။ ကြော်ငြာ Credit ${toMyanmarDigits(
            refunded,
          )} ခု ပြန်ထည့်ပေးပြီးပါပြီ — ကြော်ငြာစာချုပ် Tab တွင် အသစ်မြင်ရန် Refresh နှိပ်ပါ။`,
        );
      } else {
        onToast(
          'ok',
          `အမှတ် (${toMyanmarDigits(deleteTarget.issue_no)}) ကို အပြီးအပိုင် ဖျက်ပြီးပါပြီ။`,
        );
      }
    } catch (err: unknown) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : 'စာစောင်ကို ဖျက်၍မရပါ။',
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3 border border-crimson bg-crimson-soft text-crimson text-xs font-ui flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Editions Management Section */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-ink flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-crimson" />
              <span>စာစောင်များ စီမံခန့်ခွဲခြင်း (Archive & ဖျက်ခြင်း)</span>
            </h3>
            <p className="text-xs font-ui text-ink-muted mt-0.5">
              Admin (Manager / Super Admin) သည် ထုတ်ဝေပြီးသား (`published`),
              `archived` နှင့် `draft` စာစောင်များကို Archive ပြောင်းခြင်း သို့မဟုတ်
              အပြီးအပိုင် ဖျက်ခြင်း ပြုလုပ်နိုင်ပါသည်။
            </p>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadData()}
            className="vintage-btn-secondary !py-1.5 !px-2.5 text-xs"
            aria-label="ပြန်စစ်"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
            />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'အားလုံး' },
              { id: 'published', label: 'ထုတ်ဝေပြီး' },
              { id: 'archived', label: 'Archive' },
              { id: 'draft', label: 'မူကြမ်း (Draft)' },
            ] as Array<{ id: EditionFilter; label: string }>
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-2.5 py-1 text-xs font-bold font-ui border ${
                filter === f.id
                  ? 'bg-ink text-parchment-light border-ink'
                  : 'bg-parchment text-ink-muted border-rule hover:border-ink'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {loading && editions.length === 0 ? (
          <div className="py-10 flex items-center justify-center gap-2 text-sm font-ui text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin text-crimson" />
            <span>စာစောင်စာရင်း ဖတ်နေပါသည်...</span>
          </div>
        ) : filteredEditions.length === 0 ? (
          <div className="p-8 text-center border border-dashed border-rule bg-parchment/40 text-xs font-ui text-ink-muted">
            ရွေးချယ်ထားသော အခြေအနေဖြင့် စာစောင် မတွေ့ရှိပါ။
          </div>
        ) : (
          <div className="overflow-x-auto border border-rule">
            <table className="w-full text-left text-xs font-ui">
              <thead className="bg-parchment border-b border-ink font-bold text-ink">
                <tr>
                  <th className="p-2.5">အတွဲ / အမှတ်</th>
                  <th className="p-2.5">ရက်စွဲ</th>
                  <th className="p-2.5">အခြေအနေ</th>
                  <th className="p-2.5 text-right">လုပ်ဆောင်ချက်</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule bg-parchment-light">
                {filteredEditions.map((ed) => (
                  <tr key={ed.id}>
                    <td className="p-2.5 font-bold text-ink whitespace-nowrap">
                      အတွဲ ({toMyanmarDigits(ed.volume_no)}) • အမှတ် (
                      {toMyanmarDigits(ed.issue_no)})
                    </td>
                    <td className="p-2.5 text-ink-muted whitespace-nowrap">
                      {formatEditionDateDisplay(ed.edition_date)}
                    </td>
                    <td className="p-2.5 whitespace-nowrap">
                      <span
                        className={`inline-block text-[10px] font-bold px-2 py-0.5 border ${
                          ed.status === 'published'
                            ? 'border-brass bg-brass-soft text-ink'
                            : ed.status === 'archived'
                              ? 'border-ink/50 bg-parchment text-ink-muted'
                              : 'border-rule bg-parchment-light text-ink-faint'
                        }`}
                      >
                        {EDITION_STATUS_LABELS[ed.status]}
                      </span>
                    </td>
                    <td className="p-2.5">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {ed.status !== 'draft' && (
                          <Link
                            to={`/edition/${ed.edition_date}`}
                            target="_blank"
                            rel="noreferrer"
                            className="vintage-btn-secondary !py-1 !px-2 text-[11px]"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>ဖွင့်ကြည့်</span>
                          </Link>
                        )}

                        {ed.status === 'published' && (
                          <button
                            type="button"
                            disabled={archivingId === ed.id}
                            onClick={() => void handleArchive(ed)}
                            className="vintage-btn-secondary !py-1 !px-2 text-[11px]"
                          >
                            {archivingId === ed.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Archive className="w-3 h-3" />
                            )}
                            <span>Archive</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => void openDeleteModal(ed)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold font-ui border border-crimson bg-crimson-soft text-crimson hover:bg-crimson hover:text-parchment-light transition-colors"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>ဖျက်မည်</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Audit Logs Section */}
      <section className="pt-4 border-t-2 border-ink space-y-3">
        <h3 className="text-base font-bold text-ink flex items-center gap-1.5">
          <History className="w-4 h-4 text-crimson" />
          <span>လုပ်ဆောင်မှု မှတ်တမ်း (Audit Logs)</span>
        </h3>

        {auditLogs.length === 0 ? (
          <p className="p-6 text-center border border-dashed border-rule bg-parchment/40 text-xs font-ui text-ink-muted">
            Audit Log မှတ်တမ်း မရှိသေးပါ။
          </p>
        ) : (
          <div className="overflow-x-auto border border-rule">
            <table className="w-full text-left text-xs font-ui">
              <thead className="bg-parchment border-b border-ink font-bold text-ink">
                <tr>
                  <th className="p-2.5">အချိန် (Yangon)</th>
                  <th className="p-2.5">လုပ်ဆောင်ချက်</th>
                  <th className="p-2.5">အသေးစိတ်</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule bg-parchment-light">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="p-2.5 text-ink-muted whitespace-nowrap">
                      {formatAuditTime(log.created_at)}
                    </td>
                    <td className="p-2.5 whitespace-nowrap">
                      <span
                        className={`font-bold ${
                          log.action === 'delete_edition'
                            ? 'text-crimson'
                            : 'text-ink'
                        }`}
                      >
                        {ACTION_LABELS[log.action] ?? log.action}
                      </span>
                    </td>
                    <td className="p-2.5 text-ink-muted">
                      {summarizeAuditDetail(log)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Delete Confirmation Modal (pinned header & footer) */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-ink/65 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-edition-modal-title"
          onMouseDown={handleBackdropMouseDown}
        >
          <div className="paper-sheet w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden">
            {/* Pinned Header */}
            <div className="shrink-0 flex items-start justify-between gap-3 px-5 py-4 border-b-2 border-crimson bg-crimson-soft">
              <div className="min-w-0">
                <h2
                  id="delete-edition-modal-title"
                  className="text-lg font-bold text-crimson flex items-center gap-1.5"
                >
                  <Trash2 className="w-5 h-5 shrink-0" />
                  <span>စာစောင်ကို အပြီးအပိုင် ဖျက်မည်လား?</span>
                </h2>
                <p className="text-xs font-ui text-ink-muted mt-0.5">
                  အတွဲ ({toMyanmarDigits(deleteTarget.volume_no)}) • အမှတ် (
                  {toMyanmarDigits(deleteTarget.issue_no)}) —{' '}
                  {deleteTarget.edition_date}
                </p>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={closeDeleteModal}
                className="shrink-0 p-1.5 border border-crimson/40 bg-parchment-light text-crimson hover:bg-crimson hover:text-parchment-light transition-colors"
                aria-label="ပိတ်မည်"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 text-xs font-ui">
              <div className="p-3 border border-rule bg-parchment space-y-1.5">
                <p>
                  <strong>အခြေအနေ:</strong>{' '}
                  {EDITION_STATUS_LABELS[deleteTarget.status]}
                </p>
                {impactLoading ? (
                  <p className="text-ink-muted flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>ပါဝင်သည့် သတင်းနှင့် ကြော်ငြာအရေအတွက် စစ်နေပါသည်...</span>
                  </p>
                ) : (
                  <>
                    <p>
                      <strong>အတူပျက်သွားမည့် သတင်း:</strong>{' '}
                      {toMyanmarDigits(articleCount)} ပုဒ်
                    </p>
                    <p>
                      <strong>ပါဝင်သည့် ထုတ်ဝေပြီး ကြော်ငြာ:</strong>{' '}
                      {toMyanmarDigits(billedAdCount)} ခု
                    </p>
                  </>
                )}
                <p className="text-crimson pt-1">
                  သတိပြုရန် — ဤစာစောင်၏ သတင်းစာသားများ၊ ကြော်ငြာ Snapshot များနှင့်
                  Analytics စာရင်းများ ပြန်လည်ရယူ၍ မရနိုင်အောင် ပျက်သွားပါမည်
                  (Audit Log တွင်သာ မှတ်တမ်းကျန်ပါမည်)။
                </p>
              </div>

              {deleteTarget.status !== 'draft' && billedAdCount > 0 && (
                <label className="flex items-start gap-2.5 p-3 border border-brass bg-brass-soft/60 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={refundCredits}
                    onChange={(e) => setRefundCredits(e.target.checked)}
                    className="mt-0.5 accent-[#7A241C]"
                  />
                  <span className="text-ink leading-relaxed">
                    <strong>ကြော်ငြာ Credit ပြန်ထည့်ပေးမည် (Refund)</strong>
                    <br />
                    <span className="text-ink-muted">
                      စမ်းသပ်ထုတ်ဝေမိခြင်း သို့မဟုတ် မှားယွင်းထုတ်ဝေမိခြင်းဖြစ်ပါက
                      ခြစ်ပါ။ တကယ်ဖြန့်ချိပြီးသား ကြော်ငြာများအတွက် မခြစ်ဘဲ ထားပါ။
                    </span>
                  </span>
                </label>
              )}

              <label className="flex items-start gap-2.5 p-3 border border-crimson/50 bg-crimson-soft/40 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmAck}
                  onChange={(e) => setConfirmAck(e.target.checked)}
                  className="mt-0.5 accent-[#7A241C]"
                />
                <span className="font-bold text-crimson leading-relaxed">
                  ဤစာစောင်ကို အပြီးအပိုင် ဖျက်ပစ်မည်ကို နားလည်သဘောတူပါသည်။
                </span>
              </label>

              {deleteError && (
                <div className="p-2.5 border border-crimson bg-crimson-soft text-crimson flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{deleteError}</span>
                </div>
              )}
            </div>

            {/* Pinned Footer */}
            <div className="shrink-0 px-5 py-3.5 border-t border-rule bg-parchment flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={closeDeleteModal}
                className="vintage-btn-secondary !py-2 text-xs"
              >
                မဖျက်တော့ပါ
              </button>
              <button
                type="button"
                disabled={!confirmAck || deleting}
                onClick={() => void handleConfirmDelete()}
                className="vintage-btn-primary !py-2 text-xs"
              >
                {deleting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                <span>အပြီးအပိုင် ဖျက်မည်</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}