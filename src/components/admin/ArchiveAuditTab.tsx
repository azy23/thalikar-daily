import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  History,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  EDITION_STATUS_LABELS,
  formatEditionDateDisplay,
  toMyanmarDigits,
} from '../../lib/formatters';
import { AUDIT_ACTION_LABELS } from '../../lib/adminConstants';
import { formatDateTimeShort } from '../../lib/newspaperConstants';
import type { AuditLog, Edition, EditionStatus } from '../../types/database';
import { ConfirmDialog } from '../ui/ConfirmDialog';

const EDITIONS_PAGE_SIZE = 10;
const AUDIT_PAGE_SIZE = 15;

interface ArchiveAuditTabProps {
  refreshToken: number;
  onToast: (type: 'ok' | 'err', text: string) => void;
}

function summarizeAuditDetail(log: AuditLog): string {
  const detail = log.detail_json;
  if (!detail) return '—';
  const parts: string[] = [];
  if (typeof detail.issue_no === 'number') {
    parts.push(`အမှတ် ${toMyanmarDigits(detail.issue_no)}`);
  }
  if (typeof detail.edition_date === 'string') {
    parts.push(detail.edition_date);
  }
  if (typeof detail.ads_billed === 'number') {
    parts.push(`ကြော်ငြာ ${toMyanmarDigits(detail.ads_billed)} ခုနှုတ်`);
  }
  if (typeof detail.credits_added === 'number') {
    parts.push(`+${toMyanmarDigits(detail.credits_added)} စောင်`);
  }
  if (typeof detail.initial_credits === 'number') {
    parts.push(`စတင် ${toMyanmarDigits(detail.initial_credits)} စောင်`);
  }
  if (typeof detail.revoked === 'number') {
    parts.push(`ပြန်နှုတ် ${toMyanmarDigits(detail.revoked)} စောင်`);
  }
  if (typeof detail.amount_paid === 'number' && detail.amount_paid > 0) {
    parts.push(`ပေးချေ ${detail.amount_paid.toLocaleString('en-US')} ကျပ်`);
  }
  return parts.length > 0 ? parts.join(' • ') : JSON.stringify(detail);
}

export function ArchiveAuditTab({
  refreshToken,
  onToast,
}: ArchiveAuditTabProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | EditionStatus>('all');
  const [edPage, setEdPage] = useState(1);
  const [editions, setEditions] = useState<Edition[]>([]);
  const [edTotal, setEdTotal] = useState(0);
  const [edLoading, setEdLoading] = useState(false);

  const [auditPage, setAuditPage] = useState(1);
  const [audits, setAudits] = useState<AuditLog[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditLoading, setAuditLoading] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Edition | null>(null);
  const [archiving, setArchiving] = useState(false);

  const loadEditions = useCallback(async () => {
    if (!supabase) return;
    setEdLoading(true);
    setError(null);
    try {
      const from = (edPage - 1) * EDITIONS_PAGE_SIZE;
      const to = from + EDITIONS_PAGE_SIZE - 1;
      let query = supabase
        .from('editions')
        .select('*', { count: 'exact' })
        .order('edition_date', { ascending: false })
        .order('issue_no', { ascending: false });

      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter);
      }

      const { data, error: err, count } = await query.range(from, to);
      if (err) throw new Error(err.message);
      setEditions((data as Edition[]) ?? []);
      setEdTotal(count ?? 0);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'စာစောင်စာရင်း ရယူ၍ မရပါ။');
    } finally {
      setEdLoading(false);
    }
  }, [edPage, statusFilter]);

  const loadAudits = useCallback(async () => {
    if (!supabase) return;
    setAuditLoading(true);
    try {
      const from = (auditPage - 1) * AUDIT_PAGE_SIZE;
      const to = from + AUDIT_PAGE_SIZE - 1;
      const { data, error: err, count } = await supabase
        .from('audit_logs')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(from, to);
      if (err) throw new Error(err.message);
      setAudits((data as AuditLog[]) ?? []);
      setAuditTotal(count ?? 0);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Audit log ရယူ၍ မရပါ။');
    } finally {
      setAuditLoading(false);
    }
  }, [auditPage]);

  useEffect(() => {
    void loadEditions();
  }, [loadEditions, refreshToken]);

  useEffect(() => {
    void loadAudits();
  }, [loadAudits, refreshToken]);

  const handleConfirmArchive = async () => {
    if (!supabase || !archiveTarget) return;
    setArchiving(true);
    try {
      const { error: rpcErr } = await supabase.rpc('archive_edition', {
        p_edition_id: archiveTarget.id,
      });
      if (rpcErr) throw new Error(rpcErr.message);

      onToast(
        'ok',
        `အမှတ် (${toMyanmarDigits(archiveTarget.issue_no)}) ကို Archive သိမ်းဆည်းပြီးပါပြီ။`,
      );
      setArchiveTarget(null);
      await Promise.all([loadEditions(), loadAudits()]);
    } catch (err: unknown) {
      onToast('err', err instanceof Error ? err.message : 'Archive လုပ်၍ မရပါ။');
      setArchiveTarget(null);
    } finally {
      setArchiving(false);
    }
  };

  const edTotalPages = Math.max(1, Math.ceil(edTotal / EDITIONS_PAGE_SIZE));
  const auditTotalPages = Math.max(1, Math.ceil(auditTotal / AUDIT_PAGE_SIZE));

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3 border border-crimson bg-crimson-soft text-crimson text-xs font-ui flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Editions Archive Management */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-ink">
          <div className="flex items-center gap-2">
            <Archive className="w-4 h-4 text-crimson" />
            <h3 className="text-base font-bold text-ink">
              သတင်းစာစောင်များ ထိန်းသိမ်းမှု ({toMyanmarDigits(edTotal)} စောင်)
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'draft', 'published', 'archived'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setStatusFilter(st);
                  setEdPage(1);
                }}
                className={`px-2.5 py-1 text-xs font-bold font-ui border ${
                  statusFilter === st
                    ? 'bg-ink text-parchment-light border-ink'
                    : 'bg-parchment text-ink-muted border-rule hover:border-ink'
                }`}
              >
                {st === 'all' ? 'အားလုံး' : EDITION_STATUS_LABELS[st]}
              </button>
            ))}
            <button
              type="button"
              onClick={() => void loadEditions()}
              className="vintage-btn-secondary !py-1 !px-2 text-xs"
              aria-label="ပြန်စစ်"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${edLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {edLoading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs font-ui text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin text-crimson" />
            <span>စာစောင်များ ဖတ်နေပါသည်...</span>
          </div>
        ) : editions.length === 0 ? (
          <p className="py-8 text-center text-xs font-ui text-ink-muted border border-dashed border-rule">
            စာစောင် မတွေ့ရှိပါ။
          </p>
        ) : (
          <div className="overflow-x-auto border border-rule">
            <table className="w-full text-left text-xs font-ui">
              <thead className="bg-parchment border-b border-ink text-ink font-bold">
                <tr>
                  <th className="p-2.5">အတွဲ / အမှတ်</th>
                  <th className="p-2.5">ရက်စွဲ</th>
                  <th className="p-2.5">အခြေအနေ</th>
                  <th className="p-2.5">ထုတ်ဝေချိန်</th>
                  <th className="p-2.5 text-right">လုပ်ဆောင်ချက်</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule bg-parchment-light">
                {editions.map((ed) => (
                  <tr key={ed.id}>
                    <td className="p-2.5 font-bold text-ink whitespace-nowrap">
                      အတွဲ ({toMyanmarDigits(ed.volume_no)}) • အမှတ် (
                      {toMyanmarDigits(ed.issue_no)})
                    </td>
                    <td className="p-2.5 whitespace-nowrap text-ink-muted">
                      {formatEditionDateDisplay(ed.edition_date)} ({ed.edition_date})
                    </td>
                    <td className="p-2.5 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 border font-bold text-[10px] ${
                          ed.status === 'draft'
                            ? 'border-crimson/60 bg-crimson-soft text-crimson'
                            : ed.status === 'published'
                              ? 'border-brass bg-brass-soft text-ink'
                              : 'border-rule bg-parchment-dark text-ink-muted'
                        }`}
                      >
                        {EDITION_STATUS_LABELS[ed.status]}
                      </span>
                    </td>
                    <td className="p-2.5 whitespace-nowrap text-ink-muted">
                      {formatDateTimeShort(ed.published_at)}
                    </td>
                    <td className="p-2.5 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          to="/cms"
                          className="vintage-btn-secondary !py-1 !px-2.5 text-[11px]"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>CMS ဖွင့်</span>
                        </Link>
                        {ed.status === 'published' && (
                          <button
                            type="button"
                            onClick={() => setArchiveTarget(ed)}
                            className="vintage-btn-dark !py-1 !px-2.5 text-[11px]"
                          >
                            <Archive className="w-3 h-3" />
                            <span>Archive သိမ်း</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 text-xs font-ui">
          <button
            type="button"
            disabled={edPage <= 1 || edLoading}
            onClick={() => setEdPage((p) => Math.max(1, p - 1))}
            className="vintage-btn-secondary !py-1 !px-2.5 text-xs"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>ရှေ့</span>
          </button>
          <span className="font-bold text-ink-muted">
            {toMyanmarDigits(edPage)} / {toMyanmarDigits(edTotalPages)}
          </span>
          <button
            type="button"
            disabled={edPage >= edTotalPages || edLoading}
            onClick={() => setEdPage((p) => Math.min(edTotalPages, p + 1))}
            className="vintage-btn-secondary !py-1 !px-2.5 text-xs"
          >
            <span>နောက်</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* Audit Logs */}
      <section className="space-y-3 pt-4 border-t-2 border-ink">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-crimson" />
            <h3 className="text-base font-bold text-ink">
              စနစ်ခြေရာခံမှတ်တမ်း — Audit Logs ({toMyanmarDigits(auditTotal)})
            </h3>
          </div>
          <button
            type="button"
            onClick={() => void loadAudits()}
            className="vintage-btn-secondary !py-1 !px-2 text-xs"
            aria-label="Audit logs ပြန်စစ်"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${auditLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {auditLoading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs font-ui text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin text-crimson" />
            <span>မှတ်တမ်းများ ဖတ်နေပါသည်...</span>
          </div>
        ) : audits.length === 0 ? (
          <p className="py-8 text-center text-xs font-ui text-ink-muted border border-dashed border-rule">
            Audit Log မရှိသေးပါ။
          </p>
        ) : (
          <div className="overflow-x-auto border border-rule">
            <table className="w-full text-left text-xs font-ui">
              <thead className="bg-parchment border-b border-ink text-ink font-bold">
                <tr>
                  <th className="p-2.5">အချိန်</th>
                  <th className="p-2.5">လုပ်ဆောင်ချက်</th>
                  <th className="p-2.5">ဇယား</th>
                  <th className="p-2.5">အသေးစိတ်</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule bg-parchment-light">
                {audits.map((log) => (
                  <tr key={log.id}>
                    <td className="p-2.5 whitespace-nowrap text-ink-muted">
                      {formatDateTimeShort(log.created_at)}
                    </td>
                    <td className="p-2.5 font-bold text-ink whitespace-nowrap">
                      {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                    </td>
                    <td className="p-2.5 whitespace-nowrap text-ink-faint">
                      {log.target_table}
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

        <div className="flex items-center justify-between gap-2 text-xs font-ui">
          <button
            type="button"
            disabled={auditPage <= 1 || auditLoading}
            onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
            className="vintage-btn-secondary !py-1 !px-2.5 text-xs"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>ရှေ့</span>
          </button>
          <span className="font-bold text-ink-muted">
            {toMyanmarDigits(auditPage)} / {toMyanmarDigits(auditTotalPages)}
          </span>
          <button
            type="button"
            disabled={auditPage >= auditTotalPages || auditLoading}
            onClick={() => setAuditPage((p) => Math.min(auditTotalPages, p + 1))}
            className="vintage-btn-secondary !py-1 !px-2.5 text-xs"
          >
            <span>နောက်</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={archiveTarget !== null}
        title="စာစောင်ကို Archive သိမ်းမည်လား?"
        description={`အမှတ် (${archiveTarget ? toMyanmarDigits(archiveTarget.issue_no) : ''}) ကို Archive သိမ်းလိုက်ပါက ဖတ်ရှုရုံသာ ရရှိပြီး အပြီးအပိုင် ပိတ်သိမ်းသွားပါမည်။`}
        confirmLabel="Archive သိမ်းမည်"
        busy={archiving}
        onConfirm={() => void handleConfirmArchive()}
        onCancel={() => setArchiveTarget(null)}
      />
    </div>
  );
}