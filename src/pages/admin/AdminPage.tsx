import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  Ban,
  Building2,
  CheckCircle2,
  Edit3,
  ExternalLink,
  History,
  Loader2,
  Lock,
  MinusCircle,
  Package,
  PauseCircle,
  PlayCircle,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Unlock,
  Wallet,
  X,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { AdvertisersTab } from '../../components/admin/AdvertisersTab';
import { AnalyticsQrTab } from '../../components/admin/AnalyticsQrTab';
import { ArchiveAuditTab } from '../../components/admin/ArchiveAuditTab';
import { ContractHistoryModal } from '../../components/admin/ContractHistoryModal';
import { ContractModal } from '../../components/admin/ContractModal';
import { CreditExtendModal } from '../../components/admin/CreditExtendModal';
import { LedgerTab } from '../../components/admin/LedgerTab';
import { PackagesTab } from '../../components/admin/PackagesTab';
import { PaymentModal } from '../../components/admin/PaymentModal';
import { RevokeCreditModal } from '../../components/admin/RevokeCreditModal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { supabase } from '../../lib/supabase';
import {
  CONTRACT_STATUS_LABELS,
  SLOT_LABELS,
  formatMmk,
  toMyanmarDigits,
} from '../../lib/formatters';
import { evaluateContractLock } from '../../lib/adminConstants';
import type {
  AdContract,
  AdPackage,
  Advertiser,
  ContractStatus,
} from '../../types/database';

type AdminTab =
  | 'contracts'
  | 'advertisers'
  | 'packages'
  | 'ledger'
  | 'archive'
  | 'analytics';

type ContractFilter =
  | 'all'
  | 'unlocked'
  | 'locked'
  | 'expiring'
  | 'due'
  | 'paused'
  | 'cancelled';

type DraftReservedMap = Map<string, number>;

interface ToastState {
  type: 'ok' | 'err';
  text: string;
}

interface StatusActionTarget {
  contract: AdContract;
  nextStatus: ContractStatus;
  title: string;
  description: string;
  confirmLabel: string;
  variant: 'primary' | 'danger';
}

export function AdminPage() {
  const [activeTab, setActiveTab] = useState<AdminTab>('contracts');
  const [advertisers, setAdvertisers] = useState<Advertiser[]>([]);
  const [packages, setPackages] = useState<AdPackage[]>([]);
  const [contracts, setContracts] = useState<AdContract[]>([]);
  const [draftReservedMap, setDraftReservedMap] = useState<DraftReservedMap>(
    () => new Map(),
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);

  const [search, setSearch] = useState('');
  const [contractFilter, setContractFilter] = useState<ContractFilter>('all');

  const [contractModalOpen, setContractModalOpen] = useState(false);
  const [editingContract, setEditingContract] = useState<AdContract | null>(null);
  const [preselectedAdvertiserId, setPreselectedAdvertiserId] = useState<string | null>(null);

  const [extendTarget, setExtendTarget] = useState<AdContract | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<AdContract | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<AdContract | null>(null);
  const [historyTarget, setHistoryTarget] = useState<AdContract | null>(null);
  const [statusTarget, setStatusTarget] = useState<StatusActionTarget | null>(null);
  const [changingStatus, setChangingStatus] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
  }, []);

  const loadCoreData = useCallback(async () => {
    if (!supabase) return;
    const client = supabase;
    setLoading(true);
    setError(null);

    try {
      const [advRes, pkgRes, conRes, draftEdRes] = await Promise.all([
        client.from('advertisers').select('*').order('name', { ascending: true }),
        client
          .from('ad_packages')
          .select('*')
          .order('rate_per_issue', { ascending: true }),
        client
          .from('ad_contracts')
          .select('*')
          .order('created_at', { ascending: false }),
        client.from('editions').select('id').eq('status', 'draft'),
      ]);

      if (advRes.error) throw new Error(advRes.error.message);
      if (pkgRes.error) throw new Error(pkgRes.error.message);
      if (conRes.error) throw new Error(conRes.error.message);
      if (draftEdRes.error) throw new Error(draftEdRes.error.message);

      const draftIds = ((draftEdRes.data as Array<{ id: string }>) ?? []).map(
        (d) => d.id,
      );
      const reservedCounts: DraftReservedMap = new Map();

      if (draftIds.length > 0) {
        const { data: plcData, error: plcErr } = await client
          .from('edition_ad_placements')
          .select('ad_contract_id')
          .eq('is_billed', false)
          .in('edition_id', draftIds);

        if (plcErr) throw new Error(plcErr.message);

        ((plcData as Array<{ ad_contract_id: string }>) ?? []).forEach((p) => {
          reservedCounts.set(
            p.ad_contract_id,
            (reservedCounts.get(p.ad_contract_id) ?? 0) + 1,
          );
        });
      }

      setAdvertisers((advRes.data as Advertiser[]) ?? []);
      setPackages((pkgRes.data as AdPackage[]) ?? []);
      setContracts((conRes.data as AdContract[]) ?? []);
      setDraftReservedMap(reservedCounts);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'စီမံခန့်ခွဲမှု အချက်အလက်များ ဖတ်၍မရပါ။',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCoreData();
  }, [loadCoreData]);

  const handleActionSuccess = async (message: string) => {
    showToast('ok', message);
    await loadCoreData();
    setRefreshToken((n) => n + 1);
  };

  const advertiserMap = useMemo(() => {
    const map = new Map<string, Advertiser>();
    advertisers.forEach((a) => map.set(a.id, a));
    return map;
  }, [advertisers]);

  const packageMap = useMemo(() => {
    const map = new Map<string, AdPackage>();
    packages.forEach((p) => map.set(p.id, p));
    return map;
  }, [packages]);

  const enrichedContracts = useMemo(() => {
    return contracts.map((contract) => {
      const reserved = draftReservedMap.get(contract.id) ?? 0;
      const lock = evaluateContractLock(contract, reserved);
      const advertiser = advertiserMap.get(contract.advertiser_id) ?? null;
      const pkg = contract.package_id
        ? packageMap.get(contract.package_id) ?? null
        : null;
      return { contract, lock, advertiser, pkg };
    });
  }, [contracts, draftReservedMap, advertiserMap, packageMap]);

  const kpi = useMemo(() => {
    let unlockedCount = 0;
    let lockedCount = 0;
    let expiringCount = 0;
    let totalAgreed = 0;
    let totalPaid = 0;

    enrichedContracts.forEach(({ contract, lock }) => {
      if (contract.status !== 'cancelled') {
        totalAgreed += Number(contract.agreed_total);
        totalPaid += Number(contract.paid_total);
      }
      if (!lock.isLocked) unlockedCount += 1;
      else if (contract.status !== 'cancelled') lockedCount += 1;
      if (lock.isExpiringSoon) expiringCount += 1;
    });

    return {
      unlockedCount,
      lockedCount,
      expiringCount,
      totalAgreed,
      totalPaid,
      totalDue: Math.max(totalAgreed - totalPaid, 0),
    };
  }, [enrichedContracts]);

  const expiringContracts = useMemo(
    () => enrichedContracts.filter((item) => item.lock.isExpiringSoon),
    [enrichedContracts],
  );

  const filteredContracts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedContracts.filter(({ contract, lock, advertiser }) => {
      if (contractFilter === 'unlocked' && lock.isLocked) return false;
      if (contractFilter === 'locked' && !lock.isLocked) return false;
      if (contractFilter === 'expiring' && !lock.isExpiringSoon) return false;
      if (contractFilter === 'due' && lock.balanceDue <= 0) return false;
      if (contractFilter === 'paused' && contract.status !== 'paused') {
        return false;
      }
      if (contractFilter === 'cancelled' && contract.status !== 'cancelled') {
        return false;
      }

      if (!q) return true;
      return (
        contract.title.toLowerCase().includes(q) ||
        (advertiser?.name ?? '').toLowerCase().includes(q) ||
        (advertiser?.phone ?? '').toLowerCase().includes(q) ||
        SLOT_LABELS[contract.slot_type].toLowerCase().includes(q)
      );
    });
  }, [enrichedContracts, search, contractFilter]);

  const openCreateContract = (advertiserId: string | null = null) => {
    if (advertisers.length === 0) {
      setActiveTab('advertisers');
      showToast(
        'err',
        'ကြော်ငြာစာချုပ် မဖွင့်မီ 「ကြော်ငြာအပ်သူ」 အနည်းဆုံး တစ်ဦး အရင်ထည့်သွင်းပေးပါ။',
      );
      return;
    }
    setEditingContract(null);
    setPreselectedAdvertiserId(advertiserId);
    setContractModalOpen(true);
  };

  const handleConfirmStatusChange = async () => {
    if (!supabase || !statusTarget) return;
    setChangingStatus(true);
    try {
      const { error: err } = await supabase
        .from('ad_contracts')
        .update({ status: statusTarget.nextStatus })
        .eq('id', statusTarget.contract.id);
      if (err) throw new Error(err.message);

      const label = CONTRACT_STATUS_LABELS[statusTarget.nextStatus];
      setStatusTarget(null);
      await handleActionSuccess(
        `"${statusTarget.contract.title}" ကို "${label}" သို့ ပြောင်းလဲပြီးပါပြီ။`,
      );
    } catch (err: unknown) {
      showToast(
        'err',
        err instanceof Error ? err.message : 'အခြေအနေ ပြောင်း၍မရပါ။',
      );
      setStatusTarget(null);
    } finally {
      setChangingStatus(false);
    }
  };

  return (
    <AppShell
      title="စီမံခန့်ခွဲမှုနှင့် ကြော်ငြာငွေစာရင်း"
      subtitle="ကြော်ငြာအပ်သူ၊ နှုန်းထား Package၊ စာစောင် Credit သက်တမ်းတိုးမှု၊ ငွေသွင်းမှတ်တမ်းနှင့် QR / အစီရင်ခံစာ"
    >
      {/* Toast */}
      {toast && (
        <div
          className={`mb-4 p-3 border flex items-start justify-between gap-3 text-sm font-ui ${
            toast.type === 'ok'
              ? 'border-brass bg-brass-soft text-ink'
              : 'border-crimson bg-crimson-soft text-crimson'
          }`}
        >
          <div className="flex items-start gap-2">
            {toast.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-brass shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-crimson shrink-0 mt-0.5" />
            )}
            <span>{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-ink-faint hover:text-ink"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="mb-4 p-3 border border-crimson bg-crimson-soft text-crimson text-sm font-ui flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 mb-5">
        <div className="paper-sheet p-4">
          <p className="text-xs font-ui text-ink-muted">CMS တွင် ထည့်နိုင်</p>
          <p className="text-3xl font-bold text-ink mt-1">
            {toMyanmarDigits(kpi.unlockedCount)}
          </p>
          <p className="text-[11px] font-ui text-brass font-bold mt-1 flex items-center gap-1">
            <Unlock className="w-3.5 h-3.5" />
            <span>Unlocked စာချုပ်</span>
          </p>
        </div>

        <div className="paper-sheet p-4">
          <p className="text-xs font-ui text-ink-muted">Lock ကျနေသည်</p>
          <p className="text-3xl font-bold text-crimson mt-1">
            {toMyanmarDigits(kpi.lockedCount)}
          </p>
          <p className="text-[11px] font-ui text-ink-faint mt-1 flex items-center gap-1">
            <Lock className="w-3.5 h-3.5 text-crimson" />
            <span>ကုန်ခါနီး {toMyanmarDigits(kpi.expiringCount)} ခု</span>
          </p>
        </div>

        <div className="paper-sheet p-4">
          <p className="text-xs font-ui text-ink-muted">စုစုပေါင်း ရရှိပြီးငွေ</p>
          <p className="text-xl sm:text-2xl font-bold text-ink mt-1.5">
            {formatMmk(kpi.totalPaid)}
          </p>
          <p className="text-[11px] font-ui text-ink-faint mt-1">
            သဘောတူ: {formatMmk(kpi.totalAgreed)}
          </p>
        </div>

        <div className="paper-sheet p-4">
          <p className="text-xs font-ui text-ink-muted">ရရန်ကျန်ငွေ (Balance)</p>
          <p className="text-xl sm:text-2xl font-bold text-crimson mt-1.5">
            {formatMmk(kpi.totalDue)}
          </p>
          <p className="text-[11px] font-ui text-ink-faint mt-1">
            ပယ်ဖျက်ပြီးစာချုပ် မပါဝင်ပါ
          </p>
        </div>
      </div>

      {/* Expiring Soon Alert Strip */}
      {expiringContracts.length > 0 && activeTab === 'contracts' && (
        <div className="mb-5 p-3.5 border-2 border-brass bg-brass-soft/80">
          <p className="text-xs font-bold font-ui text-ink mb-2 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-crimson shrink-0" />
            <span>
              လက်ကျန် ကုန်ခါနီး ကြော်ငြာများ (၁–၂ စောင်သာ ကျန်တော့သည် — ကြိုတင်
              ဆက်သွယ်သက်တမ်းတိုးရန်)
            </span>
          </p>
          <div className="flex flex-wrap gap-2">
            {expiringContracts.map(({ contract, advertiser }) => (
              <button
                key={contract.id}
                type="button"
                onClick={() => setExtendTarget(contract)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold font-ui border border-ink/50 bg-parchment-light hover:bg-parchment"
              >
                <span>
                  {contract.title} ({advertiser?.name ?? '—'}) — ကျန်{' '}
                  {toMyanmarDigits(contract.credits_remaining)}
                </span>
                <span className="text-crimson underline">+တိုး</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Tab Navigation Bar */}
      <div className="paper-sheet p-3 mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              {
                id: 'contracts',
                label: `ကြော်ငြာစာချုပ် (${toMyanmarDigits(contracts.length)})`,
                icon: Lock,
              },
              {
                id: 'advertisers',
                label: `ကြော်ငြာအပ်သူ (${toMyanmarDigits(advertisers.length)})`,
                icon: Building2,
              },
              {
                id: 'packages',
                label: `နှုန်းထား (${toMyanmarDigits(packages.length)})`,
                icon: Package,
              },
              { id: 'ledger', label: 'ငွေစာရင်း Ledger', icon: Wallet },
              { id: 'archive', label: 'Archive & Audit', icon: Archive },
              { id: 'analytics', label: 'QR & အစီရင်ခံစာ', icon: QrCode },
            ] as Array<{ id: AdminTab; label: string; icon: typeof Lock }>
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold font-ui border transition-colors ${
                activeTab === id
                  ? 'bg-crimson text-parchment-light border-crimson-dark'
                  : 'bg-parchment-light text-ink border-rule hover:border-ink'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/cms"
            className="vintage-btn-secondary !py-1.5 !px-3 text-xs"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>CMS တွင် စစ်ဆေးမည်</span>
          </Link>
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              void loadCoreData();
              setRefreshToken((n) => n + 1);
            }}
            className="vintage-btn-secondary !py-1.5 !px-2.5 text-xs"
            aria-label="ပြန်လည်ရယူမည်"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Tab Body */}
      <div className="paper-sheet p-4 sm:p-5">
        {loading && contracts.length === 0 && advertisers.length === 0 ? (
          <div className="py-16 flex items-center justify-center gap-2 text-sm font-ui text-ink-muted">
            <Loader2 className="w-5 h-5 animate-spin text-crimson" />
            <span>စီမံခန့်ခွဲမှု အချက်အလက်များ ဖတ်နေပါသည်...</span>
          </div>
        ) : activeTab === 'contracts' ? (
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-ink-faint absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ကြော်ငြာအမည်၊ ဖောက်သည်အမည်၊ ဖုန်းနံပါတ်..."
                  className="vintage-input pl-9 !py-2 text-sm"
                />
              </div>

              <button
                type="button"
                onClick={() => openCreateContract(null)}
                className="vintage-btn-primary !py-2 text-xs"
              >
                <Plus className="w-4 h-4" />
                <span>ကြော်ငြာစာချုပ်အသစ် ဖွင့်မည်</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'အားလုံး' },
                  { id: 'unlocked', label: 'CMS ထည့်နိုင်' },
                  { id: 'locked', label: 'Lock ကျနေသည်' },
                  { id: 'expiring', label: 'ကုန်ခါနီး (≤၂ စောင်)' },
                  { id: 'due', label: 'ငွေကျန်ရှိ' },
                  { id: 'paused', label: 'ရပ်နားထား' },
                  { id: 'cancelled', label: 'ပယ်ဖျက်ပြီး' },
                ] as Array<{ id: ContractFilter; label: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setContractFilter(f.id)}
                  className={`px-2.5 py-1 text-xs font-bold font-ui border ${
                    contractFilter === f.id
                      ? 'bg-ink text-parchment-light border-ink'
                      : 'bg-parchment text-ink-muted border-rule hover:border-ink'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {filteredContracts.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-rule bg-parchment/40 space-y-3">
                <p className="text-sm font-bold font-ui text-ink">
                 ကြော်ငြာစာချုပ် မတွေ့ရှိပါ
                </p>
                <p className="text-xs font-ui text-ink-muted">
                  စာချုပ်အသစ် ဖွင့်ပြီး စာစောင် Credit သတ်မှတ်လိုက်သည်နှင့် CMS
                  ကြော်ငြာရွေးစရာထဲ အလိုအလျောက် ပေါ်လာပါမည်။
                </p>
                <button
                  type="button"
                  onClick={() => openCreateContract(null)}
                  className="vintage-btn-primary !py-1.5 text-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>ပထမဆုံး စာချုပ်ဖွင့်မည်</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3.5">
                {filteredContracts.map(({ contract, lock, advertiser }) => {
                  const usedPct =
                    contract.credits_purchased > 0
                      ? Math.min(
                          100,
                          Math.round(
                            (contract.credits_used / contract.credits_purchased) *
                              100,
                          ),
                        )
                      : 0;

                  return (
                    <div
                      key={contract.id}
                      className={`p-4 border transition-colors ${
                        lock.isLocked
                          ? 'border-crimson/50 bg-parchment-dark/35'
                          : 'border-rule bg-parchment-light'
                      }`}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="vintage-badge">
                              {SLOT_LABELS[contract.slot_type]}
                            </span>

                            {lock.isLocked ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold font-ui px-2 py-0.5 border border-crimson bg-crimson-soft text-crimson">
                                <Lock className="w-3 h-3" />
                                CMS Lock ကျနေသည်
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold font-ui px-2 py-0.5 border border-brass bg-brass-soft text-ink">
                                <Unlock className="w-3 h-3 text-brass" />
                                CMS တွင် ထည့်နိုင်
                              </span>
                            )}

                            {contract.status !== 'active' && (
                              <span className="text-[10px] font-bold font-ui px-2 py-0.5 border border-ink/50 bg-parchment-dark text-ink">
                                {CONTRACT_STATUS_LABELS[contract.status]}
                              </span>
                            )}

                            {contract.allow_credit && (
                              <span className="text-[10px] font-bold font-ui px-2 py-0.5 border border-brass text-brass bg-parchment-light">
                                အကြွေးခွင့်ပြုပြီး
                              </span>
                            )}
                          </div>

                          <div className="flex items-start gap-3">
                            {contract.image_url && (
                              <img
                                src={contract.image_url}
                                alt={contract.title}
                                className="w-16 h-16 object-cover border border-ink/50 shrink-0 img-filter-sepia-bw"
                              />
                            )}
                            <div className="min-w-0">
                              <h3 className="text-base font-bold text-ink truncate">
                                {contract.title}
                              </h3>
                              <p className="text-xs font-ui text-ink-muted">
                                ကြော်ငြာရှင် —{' '}
                                <strong>{advertiser?.name ?? '—'}</strong>
                                {advertiser?.phone ? ` (${advertiser.phone})` : ''}
                              </p>
                              {lock.lockReason && (
                                <p className="text-[11px] font-bold font-ui text-crimson mt-1">
                                  ⚠ {lock.lockReason}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="max-w-lg space-y-1">
                            <div className="flex flex-wrap justify-between gap-2 text-xs font-ui">
                              <span>
                                ဝယ်ထား:{' '}
                                <strong>
                                  {toMyanmarDigits(contract.credits_purchased)}
                                </strong>{' '}
                                • သုံးပြီး:{' '}
                                <strong>
                                  {toMyanmarDigits(contract.credits_used)}
                                </strong>
                                {lock.reservedInDrafts > 0 && (
                                  <span className="text-ink-muted">
                                    {' '}
                                    • Draft ကြိုသုံး:{' '}
                                    {toMyanmarDigits(lock.reservedInDrafts)}
                                  </span>
                                )}
                              </span>
                              <strong
                                className={
                                  contract.credits_remaining <= 0
                                    ? 'text-crimson'
                                    : lock.isExpiringSoon
                                      ? 'text-crimson'
                                      : 'text-ink'
                                }
                              >
                                လက်ကျန် {toMyanmarDigits(contract.credits_remaining)}{' '}
                                စောင်
                              </strong>
                            </div>
                            <div className="h-2 bg-parchment-dark border border-rule overflow-hidden">
                              <div
                                className={`h-full transition-all ${
                                  contract.credits_remaining <= 0
                                    ? 'bg-crimson'
                                    : lock.isExpiringSoon
                                      ? 'bg-brass'
                                      : 'bg-ink'
                                }`}
                                style={{ width: `${usedPct}%` }}
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs font-ui text-ink-muted">
                            <span>
                              သဘောတူငွေ:{' '}
                              <strong className="text-ink">
                                {formatMmk(Number(contract.agreed_total))}
                              </strong>
                            </span>
                            <span>
                              ပေးပြီး:{' '}
                              <strong className="text-ink">
                                {formatMmk(Number(contract.paid_total))}
                              </strong>
                            </span>
                            <span
                              className={
                                lock.balanceDue > 0
                                  ? 'text-crimson font-bold'
                                  : 'text-brass font-bold'
                              }
                            >
                              {lock.balanceDue > 0
                                ? `ကျန်ငွေ: ${formatMmk(lock.balanceDue)}`
                                : 'ငွေအပြည့်ချေပြီး ✓'}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap lg:justify-end gap-2 shrink-0 lg:max-w-[330px]">
                          {contract.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => setExtendTarget(contract)}
                              className="vintage-btn-primary !py-1.5 !px-3 text-xs"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>+၄/+၅ Credit တိုး</span>
                            </button>
                          )}

                          {contract.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => setPaymentTarget(contract)}
                              className="vintage-btn-dark !py-1.5 !px-3 text-xs"
                            >
                              <Wallet className="w-3.5 h-3.5" />
                              <span>ငွေသွင်း</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setHistoryTarget(contract)}
                            className="vintage-btn-secondary !py-1.5 !px-2.5 text-xs"
                          >
                            <History className="w-3.5 h-3.5" />
                            <span>မှတ်တမ်း</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setEditingContract(contract);
                              setPreselectedAdvertiserId(null);
                              setContractModalOpen(true);
                            }}
                            className="vintage-btn-secondary !py-1.5 !px-2.5 text-xs"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>ပြင်မည်</span>
                          </button>

                          {contract.credits_remaining > 0 &&
                            contract.status !== 'cancelled' && (
                              <button
                                type="button"
                                onClick={() => setRevokeTarget(contract)}
                                className="vintage-btn-secondary !py-1.5 !px-2.5 text-xs text-crimson"
                              >
                                <MinusCircle className="w-3.5 h-3.5" />
                                <span>Credit နှုတ်</span>
                              </button>
                            )}

                          {contract.status === 'active' && (
                            <button
                              type="button"
                              onClick={() =>
                                setStatusTarget({
                                  contract,
                                  nextStatus: 'paused',
                                  title: 'ကြော်ငြာကို ခေတ္တရပ်နားမည်လား?',
                                  description: `"${contract.title}" ကို ရပ်နားလိုက်ပါက CMS တွင် ချက်ချင်း Lock ကျသွားပြီး စာစောင်အသစ်များ၌ ထည့်၍မရတော့ပါ။`,
                                  confirmLabel: 'ရပ်နားမည်',
                                  variant: 'danger',
                                })
                              }
                              className="vintage-btn-secondary !py-1.5 !px-2.5 text-xs"
                            >
                              <PauseCircle className="w-3.5 h-3.5 text-crimson" />
                              <span>ရပ်နား</span>
                            </button>
                          )}

                          {contract.status === 'paused' && (
                            <button
                              type="button"
                              onClick={() =>
                                setStatusTarget({
                                  contract,
                                  nextStatus: 'active',
                                  title: 'ကြော်ငြာကို ပြန်ဖွင့်မည်လား?',
                                  description: `"${contract.title}" ကို ပြန်ဖွင့်လိုက်ပါက Credit နှင့် ငွေပေးချေမှု ပြည့်စုံလျှင် CMS တွင် ပြန်ထည့်နိုင်ပါမည်။`,
                                  confirmLabel: 'ပြန်ဖွင့်မည်',
                                  variant: 'primary',
                                })
                              }
                              className="vintage-btn-secondary !py-1.5 !px-2.5 text-xs"
                            >
                              <PlayCircle className="w-3.5 h-3.5 text-brass" />
                              <span>ပြန်ဖွင့်</span>
                            </button>
                          )}

                          {contract.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() =>
                                setStatusTarget({
                                  contract,
                                  nextStatus: 'cancelled',
                                  title: 'စာချုပ်ကို အပြီးအပိုင် ပယ်ဖျက်မည်လား?',
                                  description: `"${contract.title}" ကို ပယ်ဖျက်ပြီးပါက နောက်ထပ် သက်တမ်းတိုး၍ မရတော့ပါ (မှတ်တမ်းဟောင်းများကိုမူ မဖျက်ပစ်ပါ)။`,
                                  confirmLabel: 'ပယ်ဖျက်မည်',
                                  variant: 'danger',
                                })
                              }
                              className="vintage-btn-secondary !py-1.5 !px-2.5 text-xs text-crimson"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>ပယ်ဖျက်</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeTab === 'advertisers' ? (
          <AdvertisersTab
            advertisers={advertisers}
            contracts={contracts}
            onRefresh={async () => {
              await loadCoreData();
              setRefreshToken((n) => n + 1);
            }}
            onCreateContractFor={(advId) => openCreateContract(advId)}
            onToast={showToast}
          />
        ) : activeTab === 'packages' ? (
          <PackagesTab
            packages={packages}
            onRefresh={async () => {
              await loadCoreData();
            }}
            onToast={showToast}
          />
        ) : activeTab === 'ledger' ? (
          <LedgerTab
            contracts={contracts}
            advertisers={advertisers}
            refreshToken={refreshToken}
          />
        ) : activeTab === 'archive' ? (
          <ArchiveAuditTab
            refreshToken={refreshToken}
            onToast={showToast}
            onDataChanged={async () => {
              await loadCoreData();
              setRefreshToken((n) => n + 1);
            }}
          />
        ) : (
          <AnalyticsQrTab
            contracts={contracts}
            advertisers={advertisers}
            refreshToken={refreshToken}
            onToast={showToast}
          />
        )}
      </div>

      {/* Modals */}
      <ContractModal
        open={contractModalOpen}
        editingContract={editingContract}
        preselectedAdvertiserId={preselectedAdvertiserId}
        advertisers={advertisers}
        packages={packages}
        onClose={() => setContractModalOpen(false)}
        onSuccess={handleActionSuccess}
      />

      <CreditExtendModal
        open={extendTarget !== null}
        contract={extendTarget}
        advertiserName={
          extendTarget
            ? advertiserMap.get(extendTarget.advertiser_id)?.name ?? '—'
            : ''
        }
        linkedPackage={
          extendTarget?.package_id
            ? packageMap.get(extendTarget.package_id) ?? null
            : null
        }
        onClose={() => setExtendTarget(null)}
        onSuccess={handleActionSuccess}
      />

      <PaymentModal
        open={paymentTarget !== null}
        contract={paymentTarget}
        advertiserName={
          paymentTarget
            ? advertiserMap.get(paymentTarget.advertiser_id)?.name ?? '—'
            : ''
        }
        onClose={() => setPaymentTarget(null)}
        onSuccess={handleActionSuccess}
      />

      <RevokeCreditModal
        open={revokeTarget !== null}
        contract={revokeTarget}
        reservedInDrafts={
          revokeTarget ? draftReservedMap.get(revokeTarget.id) ?? 0 : 0
        }
        linkedPackage={
          revokeTarget?.package_id
            ? packageMap.get(revokeTarget.package_id) ?? null
            : null
        }
        onClose={() => setRevokeTarget(null)}
        onSuccess={handleActionSuccess}
      />

      <ContractHistoryModal
        open={historyTarget !== null}
        contract={historyTarget}
        advertiserName={
          historyTarget
            ? advertiserMap.get(historyTarget.advertiser_id)?.name ?? '—'
            : ''
        }
        onClose={() => setHistoryTarget(null)}
      />

      <ConfirmDialog
        open={statusTarget !== null}
        title={statusTarget?.title ?? ''}
        description={statusTarget?.description ?? ''}
        confirmLabel={statusTarget?.confirmLabel ?? 'အတည်ပြုမည်'}
        variant={statusTarget?.variant ?? 'primary'}
        busy={changingStatus}
        onConfirm={() => void handleConfirmStatusChange()}
        onCancel={() => setStatusTarget(null)}
      />
    </AppShell>
  );
}