import { useCallback, useEffect, useMemo, useState } from 'react';
import type { MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  Building2,
  ExternalLink,
  FileText,
  History,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  CONTRACT_STATUS_LABELS,
  EDITION_STATUS_LABELS,
  SLOT_LABELS,
  formatEditionDateDisplay,
  formatMmk,
  toMyanmarDigits,
} from '../../lib/formatters';
import type {
  AdContract,
  Advertiser,
  AuditLog,
  Edition,
  EditionStatus,
  QrLocation,
} from '../../types/database';

type EditionFilter = 'all' | EditionStatus;

interface ArchiveAuditTabProps {
  refreshToken: number;
  onToast: (type: 'ok' | 'err', text: string) => void;
  onDataChanged?: () => void | Promise<void>;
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

interface ClearAllResult {
  editions_deleted: number;
  articles_deleted: number;
  placements_deleted: number;
  analytics_deleted: number;
  advertisers_deleted: number;
  contracts_deleted: number;
  payments_deleted: number;
  qr_locations_deleted: number;
  packages_deleted: number;
  audit_logs_deleted: number;
  credits_reset_count: number;
}

type DeleteTarget =
  | { kind: 'edition'; edition: Edition }
  | { kind: 'advertiser'; advertiser: Advertiser; contractCount: number }
  | { kind: 'contract'; contract: AdContract; advertiserName: string }
  | { kind: 'qr_location'; location: QrLocation };

const ACTION_LABELS: Record<string, string> = {
  publish_edition: 'စာစောင် ထုတ်ဝေ',
  archive_edition: 'စာစောင် Archive လုပ်',
  delete_edition: 'စာစောင် ဖျက်ပစ်',
  delete_advertiser: 'ကြော်ငြာရှင် ဖျက်ပစ်',
  delete_ad_contract: 'ကြော်ငြာစာချုပ် ဖျက်ပစ်',
  delete_qr_location: 'QR နေရာ ဖျက်ပစ်',
  clear_all_data: 'ဒေတာအားလုံး ရှင်းလင်း',
  create_ad_contract: 'ကြော်ငြာစာချုပ်အသစ် ဖွင့်',
  extend_ad_credits: 'ကြော်ငြာ Credit တိုး',
  record_ad_payment: 'ငွေသွင်း မှတ်တမ်းတင်',
  revoke_ad_credits: 'ကြော်ငြာ Credit ပြန်နှုတ်',
};

const DESTRUCTIVE_ACTIONS = new Set([
  'delete_edition',
  'delete_advertiser',
  'delete_ad_contract',
  'delete_qr_location',
  'clear_all_data',
]);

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

  if (log.action === 'delete_advertiser') {
    const name = typeof d.name === 'string' ? d.name : '—';
    const contracts =
      typeof d.contracts_deleted === 'number' ? d.contracts_deleted : 0;
    return `${name} • စာချုပ်: ${contracts}`;
  }

  if (log.action === 'delete_ad_contract') {
    const title = typeof d.title === 'string' ? d.title : '—';
    const adv =
      typeof d.advertiser_name === 'string' ? d.advertiser_name : '—';
    return `${title} (${adv})`;
  }

  if (log.action === 'delete_qr_location') {
    const label = typeof d.label === 'string' ? d.label : '—';
    const code = typeof d.code === 'string' ? d.code : '—';
    return `${label} (?loc=${code})`;
  }

  if (log.action === 'clear_all_data') {
    const ed = typeof d.editions_deleted === 'number' ? d.editions_deleted : 0;
    const adv =
      typeof d.advertisers_deleted === 'number' ? d.advertisers_deleted : 0;
    const con =
      typeof d.contracts_deleted === 'number' ? d.contracts_deleted : 0;
    const qr =
      typeof d.qr_locations_deleted === 'number' ? d.qr_locations_deleted : 0;
    return `စာစောင်: ${ed} • ကြော်ငြာရှင်: ${adv} • စာချုပ်: ${con} • QR: ${qr}`;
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
  onDataChanged,
}: ArchiveAuditTabProps) {
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [editions, setEditions] = useState<Edition[]>([]);
  const [advertisers, setAdvertisers] = useState<Advertiser[]>([]);
  const [contracts, setContracts] = useState<AdContract[]>([]);
  const [qrLocations, setQrLocations] = useState<QrLocation[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<EditionFilter>('all');
  const [archivingId, setArchivingId] = useState<string | null>(null);

  // Single-entity delete modal state
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [impactLoading, setImpactLoading] = useState(false);
  const [articleCount, setArticleCount] = useState(0);
  const [billedAdCount, setBilledAdCount] = useState(0);
  const [refundCredits, setRefundCredits] = useState(false);
  const [confirmAck, setConfirmAck] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Clear-all (Factory Reset) state
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [clearEditions, setClearEditions] = useState(true);
  const [clearAdvertisers, setClearAdvertisers] = useState(true);
  const [clearQrLocations, setClearQrLocations] = useState(false);
  const [clearAdPackages, setClearAdPackages] = useState(false);
  const [clearAuditLogs, setClearAuditLogs] = useState(false);
  const [resetCreditsUsed, setResetCreditsUsed] = useState(false);
  const [clearConfirmText, setClearConfirmText] = useState('');
  const [clearAck, setClearAck] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);

    try {
      const [roleRes, edRes, logRes] = await Promise.all([
        supabase.rpc('get_my_role'),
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

      const superAdminFlag = !roleRes.error && roleRes.data === 'super_admin';
      setIsSuperAdmin(superAdminFlag);
      setEditions((edRes.data as Edition[]) ?? []);
      setAuditLogs((logRes.data as AuditLog[]) ?? []);

      if (superAdminFlag) {
        const [advRes, conRes, qrRes] = await Promise.all([
          supabase
            .from('advertisers')
            .select('*')
            .order('name', { ascending: true }),
          supabase
            .from('ad_contracts')
            .select('*')
            .order('created_at', { ascending: false }),
          supabase
            .from('qr_locations')
            .select('*')
            .order('created_at', { ascending: false }),
        ]);

        if (advRes.error) throw new Error(advRes.error.message);
        if (conRes.error) throw new Error(conRes.error.message);
        if (qrRes.error) throw new Error(qrRes.error.message);

        setAdvertisers((advRes.data as Advertiser[]) ?? []);
        setContracts((conRes.data as AdContract[]) ?? []);
        setQrLocations((qrRes.data as QrLocation[]) ?? []);
      } else {
        setAdvertisers([]);
        setContracts([]);
        setQrLocations([]);
      }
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
    const anyModalOpen = deleteTarget !== null || clearModalOpen;
    if (!anyModalOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (deleteTarget && !deleting) setDeleteTarget(null);
        if (clearModalOpen && !clearingAll) setClearModalOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [deleteTarget, deleting, clearModalOpen, clearingAll]);

  const notifyRefresh = useCallback(
    async (message: string) => {
      onToast('ok', message);
      if (onDataChanged) {
        await onDataChanged();
      } else {
        await loadData();
      }
    },
    [onToast, onDataChanged, loadData],
  );

  const advertiserMap = useMemo(() => {
    const map = new Map<string, Advertiser>();
    advertisers.forEach((a) => map.set(a.id, a));
    return map;
  }, [advertisers]);

  const contractCountByAdvertiser = useMemo(() => {
    const map = new Map<string, number>();
    contracts.forEach((c) => {
      map.set(c.advertiser_id, (map.get(c.advertiser_id) ?? 0) + 1);
    });
    return map;
  }, [contracts]);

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
      await notifyRefresh(
        `အမှတ် (${toMyanmarDigits(ed.issue_no)}) ကို Archive ပြောင်းလဲပြီးပါပြီ။`,
      );
    } catch (err: unknown) {
      onToast(
        'err',
        err instanceof Error ? err.message : 'Archive လုပ်၍ မရပါ။',
      );
    } finally {
      setArchivingId(null);
    }
  };

  const openDeleteEditionModal = async (ed: Edition) => {
    setDeleteTarget({ kind: 'edition', edition: ed });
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
      // RPC reports exact counts
    } finally {
      setImpactLoading(false);
    }
  };

  const openDeleteAdvertiserModal = (adv: Advertiser) => {
    setDeleteTarget({
      kind: 'advertiser',
      advertiser: adv,
      contractCount: contractCountByAdvertiser.get(adv.id) ?? 0,
    });
    setRefundCredits(false);
    setConfirmAck(false);
    setDeleteError(null);
  };

  const openDeleteContractModal = (contract: AdContract) => {
    setDeleteTarget({
      kind: 'contract',
      contract,
      advertiserName: advertiserMap.get(contract.advertiser_id)?.name ?? '—',
    });
    setRefundCredits(false);
    setConfirmAck(false);
    setDeleteError(null);
  };

  const openDeleteQrModal = (location: QrLocation) => {
    setDeleteTarget({ kind: 'qr_location', location });
    setRefundCredits(false);
    setConfirmAck(false);
    setDeleteError(null);
  };

  const closeDeleteModal = () => {
    if (deleting) return;
    setDeleteTarget(null);
  };

  const handleDeleteBackdropMouseDown = (
    event: MouseEvent<HTMLDivElement>,
  ) => {
    if (event.target === event.currentTarget) {
      closeDeleteModal();
    }
  };

  const handleConfirmDelete = async () => {
    if (!supabase || !deleteTarget || !confirmAck) return;
    setDeleting(true);
    setDeleteError(null);

    try {
      if (deleteTarget.kind === 'edition') {
        const ed = deleteTarget.edition;
        const { data, error: err } = await supabase.rpc('delete_edition', {
          p_edition_id: ed.id,
          p_refund_ad_credits: ed.status !== 'draft' ? refundCredits : false,
        });
        if (err) throw new Error(err.message);

        const res = data as DeleteEditionResult | null;
        const refunded = res?.refunded_credits ?? 0;
        setDeleteTarget(null);
        await notifyRefresh(
          refunded > 0
            ? `အမှတ် (${toMyanmarDigits(
                ed.issue_no,
              )}) ကို ဖျက်ပြီး ကြော်ငြာ Credit ${toMyanmarDigits(
                refunded,
              )} ခု ပြန်ထည့်ပြီးပါပြီ။`
            : `အမှတ် (${toMyanmarDigits(
                ed.issue_no,
              )}) ကို အပြီးအပိုင် ဖျက်ပြီးပါပြီ။`,
        );
      } else if (deleteTarget.kind === 'advertiser') {
        const adv = deleteTarget.advertiser;
        const { error: err } = await supabase.rpc('delete_advertiser', {
          p_advertiser_id: adv.id,
        });
        if (err) throw new Error(err.message);
        setDeleteTarget(null);
        await notifyRefresh(
          `ကြော်ငြာရှင် "${adv.name}" နှင့် ဆက်စပ်စာချုပ်များကို ဖျက်ပြီးပါပြီ။`,
        );
      } else if (deleteTarget.kind === 'contract') {
        const con = deleteTarget.contract;
        const { error: err } = await supabase.rpc('delete_ad_contract', {
          p_contract_id: con.id,
        });
        if (err) throw new Error(err.message);
        setDeleteTarget(null);
        await notifyRefresh(
          `ကြော်ငြာစာချုပ် "${con.title}" ကို အပြီးအပိုင် ဖျက်ပြီးပါပြီ။`,
        );
      } else if (deleteTarget.kind === 'qr_location') {
        const loc = deleteTarget.location;
        const { error: err } = await supabase.rpc('delete_qr_location', {
          p_location_id: loc.id,
        });
        if (err) throw new Error(err.message);
        setDeleteTarget(null);
        await notifyRefresh(`QR နေရာ "${loc.label}" ကို ဖျက်ပြီးပါပြီ။`);
      }
    } catch (err: unknown) {
      setDeleteError(
        err instanceof Error ? err.message : 'ဖျက်သိမ်း၍ မရပါ။',
      );
    } finally {
      setDeleting(false);
    }
  };

  const openClearAllModal = () => {
    setClearEditions(true);
    setClearAdvertisers(true);
    setClearQrLocations(false);
    setClearAdPackages(false);
    setClearAuditLogs(false);
    setResetCreditsUsed(false);
    setClearConfirmText('');
    setClearAck(false);
    setClearError(null);
    setClearModalOpen(true);
  };

  const hasAnyClearOption =
    clearEditions ||
    clearAdvertisers ||
    clearQrLocations ||
    clearAdPackages ||
    clearAuditLogs;

  const handleConfirmClearAll = async () => {
    if (!supabase || !hasAnyClearOption || !clearAck) return;
    if (clearConfirmText.trim() !== 'DELETE ALL') {
      setClearError('အတည်ပြုစာသား DELETE ALL ကို အတိအကျ ရိုက်ထည့်ပေးပါ။');
      return;
    }

    setClearingAll(true);
    setClearError(null);

    try {
      const { data, error: err } = await supabase.rpc('clear_all_data', {
        p_confirm_text: clearConfirmText.trim(),
        p_clear_editions: clearEditions,
        p_clear_advertisers: clearAdvertisers,
        p_clear_qr_locations: clearQrLocations,
        p_clear_ad_packages: clearAdPackages,
        p_clear_audit_logs: clearAuditLogs,
        p_reset_credits_used:
          clearEditions && !clearAdvertisers ? resetCreditsUsed : false,
      });

      if (err) throw new Error(err.message);

      const res = data as ClearAllResult | null;
      setClearModalOpen(false);
      await notifyRefresh(
        `ရှင်းလင်းမှု အောင်မြင်ပါပြီ — စာစောင် ${toMyanmarDigits(
          res?.editions_deleted ?? 0,
        )}, ကြော်ငြာရှင် ${toMyanmarDigits(
          res?.advertisers_deleted ?? 0,
        )}, စာချုပ် ${toMyanmarDigits(
          res?.contracts_deleted ?? 0,
        )}, QR ${toMyanmarDigits(res?.qr_locations_deleted ?? 0)} ခု ဖျက်ပြီးပါပြီ။`,
      );
    } catch (err: unknown) {
      setClearError(
        err instanceof Error
          ? err.message
          : 'ဒေတာအားလုံး ရှင်းလင်း၍ မရပါ။',
      );
    } finally {
      setClearingAll(false);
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

      {/* Role Notice */}
      {!loading && (
        <div
          className={`p-3 border text-xs font-ui flex items-start gap-2 ${
            isSuperAdmin
              ? 'border-crimson/50 bg-crimson-soft/50 text-ink'
              : 'border-brass bg-brass-soft/60 text-ink'
          }`}
        >
          <ShieldAlert className="w-4 h-4 text-crimson shrink-0 mt-0.5" />
          <span>
            {isSuperAdmin
              ? 'Super Admin အကောင့်ဖြင့် ဝင်ထားသဖြင့် Archived / Published / Draft စာစောင်၊ ကြော်ငြာရှင်၊ ကြော်ငြာစာချုပ်၊ QR နေရာများနှင့် ဒေတာအားလုံးကို ရှင်းလင်းဖျက်သိမ်းခွင့် ရှိပါသည်။'
              : 'သတင်းစာ၊ ကြော်ငြာရှင်နှင့် ဒေတာအားလုံး ဖျက်သိမ်းရှင်းလင်းခြင်းကို Super Admin အကောင့် တစ်ဦးတည်းသာ ပြုလုပ်ခွင့် ရှိပါသည် (Manager အနေဖြင့် Archive ပြောင်းခြင်းသာ ပြုလုပ်နိုင်ပါသည်)။'}
          </span>
        </div>
      )}

      {/* 1. Editions Management Section */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-ink flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-crimson" />
              <span>စာစောင်များ စီမံခန့်ခွဲခြင်း (Published / Archived / Draft)</span>
            </h3>
            <p className="text-xs font-ui text-ink-muted mt-0.5">
              ထုတ်ဝေပြီးသား (`published`) ကို Archive ပြောင်းနိုင်ပြီး Super Admin
              ဖြစ်ပါက Archived အပါအဝင် စာစောင်အားလုံးကို ဖျက်နိုင်ပါသည်။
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

                        {isSuperAdmin && (
                          <button
                            type="button"
                            onClick={() => void openDeleteEditionModal(ed)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold font-ui border border-crimson bg-crimson-soft text-crimson hover:bg-crimson hover:text-parchment-light transition-colors"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>ဖျက်မည်</span>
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
      </section>

      {/* 2. Super Admin Only: Advertisers, Contracts, QR Locations, & Clear All */}
      {isSuperAdmin && (
        <>
          {/* Advertisers Delete Table */}
          <section className="pt-4 border-t-2 border-ink space-y-3">
            <div>
              <h3 className="text-base font-bold text-ink flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-crimson" />
                <span>ကြော်ငြာရှင်များ ဖျက်ခြင်း (Super Admin သီးသန့်)</span>
              </h3>
              <p className="text-xs font-ui text-ink-muted mt-0.5">
                ကြော်ငြာရှင်တစ်ဦးကို ဖျက်ပါက ဆက်စပ်နေသည့် စာချုပ်၊ ငွေသွင်းမှတ်တမ်းနှင့်
                စာစောင်ထဲ ထည့်ထားပြီးသား ကြော်ငြာ Snapshot များပါ အတူပျက်သွားပါမည်။
              </p>
            </div>

            {advertisers.length === 0 ? (
              <p className="p-5 text-center border border-dashed border-rule bg-parchment/40 text-xs font-ui text-ink-muted">
                ကြော်ငြာရှင် စာရင်း မရှိပါ။
              </p>
            ) : (
              <div className="overflow-x-auto border border-rule">
                <table className="w-full text-left text-xs font-ui">
                  <thead className="bg-parchment border-b border-ink font-bold text-ink">
                    <tr>
                      <th className="p-2.5">ကြော်ငြာရှင် အမည်</th>
                      <th className="p-2.5">ဖုန်းနံပါတ်</th>
                      <th className="p-2.5 text-right">စာချုပ်</th>
                      <th className="p-2.5 text-right">ဖျက်ရန်</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule bg-parchment-light">
                    {advertisers.map((adv) => (
                      <tr key={adv.id}>
                        <td className="p-2.5 font-bold text-ink">
                          {adv.name}
                        </td>
                        <td className="p-2.5 text-ink-muted whitespace-nowrap">
                          {adv.phone ?? '—'}
                        </td>
                        <td className="p-2.5 text-right whitespace-nowrap">
                          {toMyanmarDigits(
                            contractCountByAdvertiser.get(adv.id) ?? 0,
                          )}{' '}
                          ခု
                        </td>
                        <td className="p-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => openDeleteAdvertiserModal(adv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold font-ui border border-crimson bg-crimson-soft text-crimson hover:bg-crimson hover:text-parchment-light transition-colors"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>ဖျက်မည်</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Ad Contracts Delete Table */}
          <section className="pt-4 border-t border-rule space-y-3">
            <div>
              <h3 className="text-base font-bold text-ink flex items-center gap-1.5">
                <Trash2 className="w-4 h-4 text-crimson" />
                <span>ကြော်ငြာစာချုပ်များ ဖျက်ခြင်း (Super Admin သီးသန့်)</span>
              </h3>
              <p className="text-xs font-ui text-ink-muted mt-0.5">
                ကြော်ငြာရှင်ကို ချန်ထားပြီး စာချုပ်တစ်ခုတည်းကိုပဲ ဖျက်လိုပါက ဤနေရာမှ
                ဖျက်နိုင်ပါသည်။
              </p>
            </div>

            {contracts.length === 0 ? (
              <p className="p-5 text-center border border-dashed border-rule bg-parchment/40 text-xs font-ui text-ink-muted">
                ကြော်ငြာစာချုပ် မရှိပါ။
              </p>
            ) : (
              <div className="overflow-x-auto border border-rule">
                <table className="w-full text-left text-xs font-ui">
                  <thead className="bg-parchment border-b border-ink font-bold text-ink">
                    <tr>
                      <th className="p-2.5">ကြော်ငြာ / ကြော်ငြာရှင်</th>
                      <th className="p-2.5">အမျိုးအစား</th>
                      <th className="p-2.5">အခြေအနေ</th>
                      <th className="p-2.5 text-right">ပေးပြီး / သဘောတူ</th>
                      <th className="p-2.5 text-right">ဖျက်ရန်</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule bg-parchment-light">
                    {contracts.map((con) => (
                      <tr key={con.id}>
                        <td className="p-2.5">
                          <p className="font-bold text-ink">{con.title}</p>
                          <p className="text-[11px] text-ink-faint">
                            {advertiserMap.get(con.advertiser_id)?.name ?? '—'}
                          </p>
                        </td>
                        <td className="p-2.5 text-ink-muted whitespace-nowrap">
                          {SLOT_LABELS[con.slot_type]}
                        </td>
                        <td className="p-2.5 whitespace-nowrap">
                          {CONTRACT_STATUS_LABELS[con.status]}
                        </td>
                        <td className="p-2.5 text-right whitespace-nowrap text-ink-muted">
                          {formatMmk(Number(con.paid_total))} /{' '}
                          {formatMmk(Number(con.agreed_total))}
                        </td>
                        <td className="p-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => openDeleteContractModal(con)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold font-ui border border-crimson bg-crimson-soft text-crimson hover:bg-crimson hover:text-parchment-light transition-colors"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>ဖျက်မည်</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* QR Locations Delete Table */}
          <section className="pt-4 border-t border-rule space-y-3">
            <div>
              <h3 className="text-base font-bold text-ink flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-crimson" />
                <span>QR နေရာများ ဖျက်ခြင်း (Super Admin သီးသန့်)</span>
              </h3>
              <p className="text-xs font-ui text-ink-muted mt-0.5">
                ဆိုင်မှာ ပုံနှိပ်ကပ်ပြီးသား QR နေရာများကို မလိုအပ်မှသာ ဖျက်ပါ။
              </p>
            </div>

            {qrLocations.length === 0 ? (
              <p className="p-5 text-center border border-dashed border-rule bg-parchment/40 text-xs font-ui text-ink-muted">
                QR နေရာ စာရင်း မရှိပါ။
              </p>
            ) : (
              <div className="overflow-x-auto border border-rule">
                <table className="w-full text-left text-xs font-ui">
                  <thead className="bg-parchment border-b border-ink font-bold text-ink">
                    <tr>
                      <th className="p-2.5">ဆိုင် / နေရာ အမည်</th>
                      <th className="p-2.5">URL ကုဒ်</th>
                      <th className="p-2.5 text-right">ဖျက်ရန်</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule bg-parchment-light">
                    {qrLocations.map((loc) => (
                      <tr key={loc.id}>
                        <td className="p-2.5 font-bold text-ink">
                          {loc.label}
                        </td>
                        <td className="p-2.5 text-ink-muted whitespace-nowrap">
                          ?loc={loc.code}
                        </td>
                        <td className="p-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => openDeleteQrModal(loc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold font-ui border border-crimson bg-crimson-soft text-crimson hover:bg-crimson hover:text-parchment-light transition-colors"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>ဖျက်မည်</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Danger Zone: Clear All Data */}
          <section className="p-4 sm:p-5 border-2 border-crimson bg-crimson-soft/45 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-crimson flex items-center gap-1.5">
                  <ShieldAlert className="w-5 h-5 shrink-0" />
                  <span>Danger Zone — ဒေတာအားလုံး ရှင်းလင်းခြင်း (Clear All)</span>
                </h3>
                <p className="text-xs font-ui text-ink mt-1 leading-relaxed">
                  စမ်းသပ်ထားသမျှ သတင်းစာ၊ ကြော်ငြာရှင်၊ စာချုပ်၊ ငွေစာရင်း၊ QR နေရာနှင့်
                  Audit Logs များကို အသစ်အတိုင်း ရှင်းထုတ်နိုင်ပါသည်။{' '}
                  <strong>ဝန်ထမ်းအကောင့်များ (`user_roles`) ကို မဖျက်ပါ။</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={openClearAllModal}
                className="vintage-btn-primary !py-2 !px-4 text-xs shrink-0"
              >
                <Trash2 className="w-4 h-4" />
                <span>အားလုံး ရှင်းလင်းမည်...</span>
              </button>
            </div>
          </section>
        </>
      )}

      {/* 3. Audit Logs Section */}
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
                          DESTRUCTIVE_ACTIONS.has(log.action)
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

      {/* Single-Item Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-ink/65 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          onMouseDown={handleDeleteBackdropMouseDown}
        >
          <div className="paper-sheet w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden">
            <div className="shrink-0 flex items-start justify-between gap-3 px-5 py-4 border-b-2 border-crimson bg-crimson-soft">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-crimson flex items-center gap-1.5">
                  <Trash2 className="w-5 h-5 shrink-0" />
                  <span>
                    {deleteTarget.kind === 'edition'
                      ? 'စာစောင်ကို အပြီးအပိုင် ဖျက်မည်လား?'
                      : deleteTarget.kind === 'advertiser'
                        ? 'ကြော်ငြာရှင်ကို အပြီးအပိုင် ဖျက်မည်လား?'
                        : deleteTarget.kind === 'contract'
                          ? 'ကြော်ငြာစာချုပ်ကို ဖျက်မည်လား?'
                          : 'QR နေရာကို ဖျက်မည်လား?'}
                  </span>
                </h2>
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

            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 text-xs font-ui">
              <div className="p-3 border border-rule bg-parchment space-y-1.5">
                {deleteTarget.kind === 'edition' && (
                  <>
                    <p>
                      <strong>စာစောင်:</strong> အတွဲ (
                      {toMyanmarDigits(deleteTarget.edition.volume_no)}) • အမှတ် (
                      {toMyanmarDigits(deleteTarget.edition.issue_no)}) —{' '}
                      {deleteTarget.edition.edition_date}
                    </p>
                    <p>
                      <strong>အခြေအနေ:</strong>{' '}
                      {EDITION_STATUS_LABELS[deleteTarget.edition.status]}
                    </p>
                    {impactLoading ? (
                      <p className="text-ink-muted flex items-center gap-1.5">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>အရေအတွက် စစ်နေပါသည်...</span>
                      </p>
                    ) : (
                      <>
                        <p>
                          <strong>အတူပျက်သွားမည့် သတင်း:</strong>{' '}
                          {toMyanmarDigits(articleCount)} ပုဒ်
                        </p>
                        <p>
                          <strong>ထုတ်ဝေပြီး ကြော်ငြာ:</strong>{' '}
                          {toMyanmarDigits(billedAdCount)} ခု
                        </p>
                      </>
                    )}
                  </>
                )}

                {deleteTarget.kind === 'advertiser' && (
                  <>
                    <p>
                      <strong>ကြော်ငြာရှင်:</strong>{' '}
                      {deleteTarget.advertiser.name}
                    </p>
                    <p>
                      <strong>အတူပျက်သွားမည့် စာချုပ်:</strong>{' '}
                      {toMyanmarDigits(deleteTarget.contractCount)} ခု (ငွေစာရင်း
                      Ledger နှင့် စာစောင်ထဲရှိ ကြော်ငြာ Snapshot များပါ ပျက်ပါမည်)
                    </p>
                  </>
                )}

                {deleteTarget.kind === 'contract' && (
                  <>
                    <p>
                      <strong>ကြော်ငြာ:</strong> {deleteTarget.contract.title}
                    </p>
                    <p>
                      <strong>ကြော်ငြာရှင်:</strong>{' '}
                      {deleteTarget.advertiserName}
                    </p>
                    <p className="text-crimson pt-1">
                      ဤစာချုပ်နှင့် ဆက်စပ်သော ငွေသွင်းမှတ်တမ်း၊ ကြော်ငြာ Placement
                      နှင့် Analytics မှတ်တမ်းများ အတူပျက်သွားပါမည်။
                    </p>
                  </>
                )}

                {deleteTarget.kind === 'qr_location' && (
                  <>
                    <p>
                      <strong>ဆိုင် / နေရာ:</strong>{' '}
                      {deleteTarget.location.label}
                    </p>
                    <p>
                      <strong>ကုဒ်:</strong> ?loc={deleteTarget.location.code}
                    </p>
                  </>
                )}

                <p className="text-crimson pt-1">
                  ဖျက်ပြီးပါက ပြန်လည်ရယူ၍ မရနိုင်ပါ (Audit Log တွင်သာ
                  မှတ်တမ်းကျန်ပါမည်)။
                </p>
              </div>

              {deleteTarget.kind === 'edition' &&
                deleteTarget.edition.status !== 'draft' &&
                billedAdCount > 0 && (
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
                        စမ်းသပ်/မှားယွင်း စာစောင်ဖြစ်ပါက ခြစ်ပါ။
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
                  အပြီးအပိုင် ဖျက်ပစ်မည်ကို နားလည်သဘောတူပါသည်။
                </span>
              </label>

              {deleteError && (
                <div className="p-2.5 border border-crimson bg-crimson-soft text-crimson flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{deleteError}</span>
                </div>
              )}
            </div>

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

      {/* Clear All Data Modal */}
      {clearModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-ink/70 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !clearingAll) {
              setClearModalOpen(false);
            }
          }}
        >
          <div className="paper-sheet w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden">
            <div className="shrink-0 flex items-start justify-between gap-3 px-5 py-4 border-b-2 border-crimson bg-crimson-soft">
              <div>
                <h2 className="text-lg font-bold text-crimson flex items-center gap-1.5">
                  <ShieldAlert className="w-5 h-5 shrink-0" />
                  <span>ဒေတာအားလုံး ရှင်းလင်းရန် (Super Admin)</span>
                </h2>
                <p className="text-xs font-ui text-ink-muted mt-0.5">
                  ရှင်းလင်းလိုသည့် အပိုင်းများကို ရွေးချယ်ပါ — ဝန်ထမ်းအကောင့်များ
                  (`user_roles`) မပျက်ပါ။
                </p>
              </div>
              <button
                type="button"
                disabled={clearingAll}
                onClick={() => setClearModalOpen(false)}
                className="shrink-0 p-1.5 border border-crimson/40 bg-parchment-light text-crimson hover:bg-crimson hover:text-parchment-light transition-colors"
                aria-label="ပိတ်မည်"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-3 text-xs font-ui">
              <label className="flex items-start gap-2.5 p-2.5 border border-rule bg-parchment cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearEditions}
                  onChange={(e) => setClearEditions(e.target.checked)}
                  className="mt-0.5 accent-[#7A241C]"
                />
                <span>
                  <strong>စာစောင်အားလုံး</strong> (Published, Archived, Draft,
                  သတင်းများ၊ ကြော်ငြာ Placement များ၊ Analytics) —{' '}
                  {toMyanmarDigits(editions.length)} စောင်
                </span>
              </label>

              {clearEditions && !clearAdvertisers && (
                <label className="flex items-start gap-2.5 p-2.5 ml-5 border border-brass bg-brass-soft/50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={resetCreditsUsed}
                    onChange={(e) => setResetCreditsUsed(e.target.checked)}
                    className="mt-0.5 accent-[#7A241C]"
                  />
                  <span>
                    စာစောင်များ ရှင်းလိုက်ချိန်တွင် ကျန်ရှိနေသော စာချုပ်များ၏{' '}
                    <strong>သုံးပြီး Credit ကို `0` ပြန်ချပေးမည်</strong>
                  </span>
                </label>
              )}

              <label className="flex items-start gap-2.5 p-2.5 border border-rule bg-parchment cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearAdvertisers}
                  onChange={(e) => setClearAdvertisers(e.target.checked)}
                  className="mt-0.5 accent-[#7A241C]"
                />
                <span>
                  <strong>ကြော်ငြာရှင်၊ စာချုပ်နှင့် ငွေစာရင်း Ledger အားလုံး</strong>{' '}
                  — ကြော်ငြာရှင် {toMyanmarDigits(advertisers.length)} / စာချုပ်{' '}
                  {toMyanmarDigits(contracts.length)}
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-2.5 border border-rule bg-parchment cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearQrLocations}
                  onChange={(e) => setClearQrLocations(e.target.checked)}
                  className="mt-0.5 accent-[#7A241C]"
                />
                <span>
                  <strong>QR နေရာများ (`qr_locations`) အားလုံး</strong> —{' '}
                  {toMyanmarDigits(qrLocations.length)} ခု
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-2.5 border border-rule bg-parchment cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearAdPackages}
                  onChange={(e) => setClearAdPackages(e.target.checked)}
                  className="mt-0.5 accent-[#7A241C]"
                />
                <span>
                  <strong>ကြော်ငြာနှုန်းထား Packages (`ad_packages`)</strong>{' '}
                  (ပုံမှန်အတိုင်း ထားလိုပါက မခြစ်ပါနှင့်)
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-2.5 border border-rule bg-parchment cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearAuditLogs}
                  onChange={(e) => setClearAuditLogs(e.target.checked)}
                  className="mt-0.5 accent-[#7A241C]"
                />
                <span>
                  <strong>Audit Logs အဟောင်းများ</strong> (ယခုရှင်းလင်းမှု
                  မှတ်တမ်းအသစ် ၁ ကြောင်းသာ ချန်ထားမည်)
                </span>
              </label>

              <div className="pt-2 space-y-1.5">
                <label className="block font-bold text-crimson">
                  အတည်ပြုရန် <code className="px-1 bg-crimson-soft">DELETE ALL</code>{' '}
                  ဟု ရိုက်ထည့်ပါ *
                </label>
                <input
                  type="text"
                  value={clearConfirmText}
                  onChange={(e) => setClearConfirmText(e.target.value)}
                  placeholder="DELETE ALL"
                  className="vintage-input !py-2 text-sm font-mono"
                />
              </div>

              <label className="flex items-start gap-2.5 p-3 border border-crimson/50 bg-crimson-soft/40 cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearAck}
                  onChange={(e) => setClearAck(e.target.checked)}
                  className="mt-0.5 accent-[#7A241C]"
                />
                <span className="font-bold text-crimson leading-relaxed">
                  ရွေးချယ်ထားသည့် ဒေတာများ အပြီးအပိုင် ပျက်သွားမည်ကို
                  နားလည်သဘောတူပါသည်။
                </span>
              </label>

              {clearError && (
                <div className="p-2.5 border border-crimson bg-crimson-soft text-crimson flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{clearError}</span>
                </div>
              )}
            </div>

            <div className="shrink-0 px-5 py-3.5 border-t border-rule bg-parchment flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={clearingAll}
                onClick={() => setClearModalOpen(false)}
                className="vintage-btn-secondary !py-2 text-xs"
              >
                မလုပ်တော့ပါ
              </button>
              <button
                type="button"
                disabled={
                  !hasAnyClearOption ||
                  !clearAck ||
                  clearConfirmText.trim() !== 'DELETE ALL' ||
                  clearingAll
                }
                onClick={() => void handleConfirmClearAll()}
                className="vintage-btn-primary !py-2 text-xs"
              >
                {clearingAll ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                <span>ရွေးချယ်ထားသမျှ အားလုံးဖျက်မည်</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}