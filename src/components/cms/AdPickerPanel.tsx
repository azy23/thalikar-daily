import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { SLOT_LABELS, toMyanmarDigits } from '../../lib/formatters';
import { formatDateTimeShort } from '../../lib/newspaperConstants';
import type {
  CmsAdPickerItem,
  EditionAdPlacement,
  EditionStatus,
} from '../../types/database';
import { ConfirmDialog } from '../ui/ConfirmDialog';

interface AdPickerPanelProps {
  editionStatus: EditionStatus;
  placements: EditionAdPlacement[];
  pickerItems: CmsAdPickerItem[];
  loadingPicker: boolean;
  pickerError: string | null;
  busyContractId: string | null;
  onRefreshPicker: () => Promise<void>;
  onPlaceAd: (item: CmsAdPickerItem) => Promise<void>;
  onRemovePlacement: (placement: EditionAdPlacement) => Promise<void>;
}

type LockFilter = 'all' | 'available' | 'locked';

export function AdPickerPanel({
  editionStatus,
  placements,
  pickerItems,
  loadingPicker,
  pickerError,
  busyContractId,
  onRefreshPicker,
  onPlaceAd,
  onRemovePlacement,
}: AdPickerPanelProps) {
  const { isManager } = useAuth();
  const [search, setSearch] = useState('');
  const [lockFilter, setLockFilter] = useState<LockFilter>('all');
  const [removeTarget, setRemoveTarget] = useState<EditionAdPlacement | null>(
    null,
  );
  const [removing, setRemoving] = useState(false);

  const isDraft = editionStatus === 'draft';

  const pickerMap = useMemo(() => {
    const map = new Map<string, CmsAdPickerItem>();
    pickerItems.forEach((item) => map.set(item.contract_id, item));
    return map;
  }, [pickerItems]);

  const placedContractIds = useMemo(
    () => new Set(placements.map((p) => p.ad_contract_id)),
    [placements],
  );

  const filteredPickerItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pickerItems.filter((item) => {
      if (lockFilter === 'available' && item.is_locked) return false;
      if (lockFilter === 'locked' && !item.is_locked) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.advertiser_name.toLowerCase().includes(q) ||
        SLOT_LABELS[item.slot_type].toLowerCase().includes(q)
      );
    });
  }, [pickerItems, search, lockFilter]);

  const handleConfirmRemove = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      await onRemovePlacement(removeTarget);
      setRemoveTarget(null);
    } finally {
      setRemoving(false);
    }
  };

  const getPlacementDisplayTitle = (p: EditionAdPlacement): string => {
    if (p.snapshot_json?.title) return p.snapshot_json.title;
    return pickerMap.get(p.ad_contract_id)?.title ?? 'ကြော်ငြာ';
  };

  const getPlacementAdvertiser = (p: EditionAdPlacement): string => {
    if (p.snapshot_json?.advertiser_name) return p.snapshot_json.advertiser_name;
    return pickerMap.get(p.ad_contract_id)?.advertiser_name ?? '—';
  };

  return (
    <div className="space-y-5">
      {/* Currently Placed Ads */}
      <section className="border border-rule bg-parchment/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-rule mb-3">
          <div>
            <h3 className="text-sm font-bold text-ink">
              ယခုစာစောင်တွင် ထည့်ထားသော ကြော်ငြာများ (
              {toMyanmarDigits(placements.length)})
            </h3>
            <p className="text-[11px] font-ui text-ink-muted mt-0.5">
              {isDraft
                ? 'Publish Now နှိပ်မှသာ ကြော်ငြာတစ်ခုချင်းစီမှ Issue Credit ၁ စောင် နှုတ်ယူပါမည်။'
                : 'ထုတ်ဝေပြီးသား ကြော်ငြာများကို Snapshot ဖြင့် အသေသိမ်းဆည်းထားပြီး ပြင်ဆင်/ဖျက်ဆီး၍ မရပါ။'}
            </p>
          </div>
        </div>

        {placements.length === 0 ? (
          <p className="text-xs font-ui text-ink-muted py-4 text-center border border-dashed border-rule bg-parchment-light/60">
            ယခုစာစောင်တွင် ကြော်ငြာ မထည့်ရသေးပါ။
          </p>
        ) : (
          <div className="space-y-2.5">
            {placements.map((p) => {
              const title = getPlacementDisplayTitle(p);
              const advertiser = getPlacementAdvertiser(p);
              const live = pickerMap.get(p.ad_contract_id);

              return (
                <div
                  key={p.id}
                  className="p-3 border border-rule bg-parchment-light flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className="text-[10px] font-bold font-ui px-2 py-0.5 border border-ink/60 bg-parchment text-ink">
                        {SLOT_LABELS[p.slot_type]}
                      </span>
                      {p.is_billed ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold font-ui text-ink border border-brass bg-brass-soft px-2 py-0.5">
                          <CheckCircle2 className="w-3 h-3 text-brass" />
                          Credit နှုတ်ပြီး • {formatDateTimeShort(p.billed_at)}
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold font-ui text-crimson border border-crimson/50 bg-crimson-soft px-2 py-0.5">
                          Publish ချိန် ၁ စောင်နှုတ်မည်
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-ink truncate">{title}</p>
                    <p className="text-[11px] font-ui text-ink-muted">
                      {advertiser}
                      {!p.is_billed && live && (
                        <>
                          {' '}
                          • လက်ကျန် {toMyanmarDigits(live.credits_remaining)} /{' '}
                          {toMyanmarDigits(live.credits_purchased)} စောင်
                        </>
                      )}
                    </p>
                  </div>

                  {isDraft && !p.is_billed && (
                    <button
                      type="button"
                      onClick={() => setRemoveTarget(p)}
                      disabled={busyContractId === p.ad_contract_id}
                      className="p-2 border border-rule bg-parchment text-crimson hover:bg-crimson-soft shrink-0"
                      title="စာစောင်မှ ဖယ်ထုတ်မည်"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Ad Picker List (Draft only) */}
      {isDraft && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-ink">
                Issue Credit လက်ကျန်စစ်ပြီး ကြော်ငြာရွေးထည့်ရန်
              </h3>
              <p className="text-[11px] font-ui text-ink-muted">
                လက်ကျန်ကုန်နေသော သို့မဟုတ် ငွေမပြည့်သေးသော ကြော်ငြာများကို စနစ်က
                အလိုအလျောက် Lock ချထားပါသည်။
              </p>
            </div>

            <button
              type="button"
              onClick={() => void onRefreshPicker()}
              disabled={loadingPicker}
              className="vintage-btn-secondary !py-1.5 !px-3 text-xs"
            >
              {loadingPicker ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>ပြန်စစ်မည်</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-ink-faint absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ကြော်ငြာအမည်၊ ဆိုင်အမည် ရှာရန်..."
                className="vintage-input pl-9 !py-2 text-sm"
              />
            </div>

            <div className="flex gap-1.5 shrink-0">
              {(
                [
                  { id: 'all', label: 'အားလုံး' },
                  { id: 'available', label: 'ထည့်နိုင်သည်' },
                  { id: 'locked', label: 'Lock ကျနေသည်' },
                ] as Array<{ id: LockFilter; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLockFilter(tab.id)}
                  className={`px-2.5 py-2 text-xs font-bold font-ui border ${
                    lockFilter === tab.id
                      ? 'bg-ink text-parchment-light border-ink'
                      : 'bg-parchment-light text-ink-muted border-rule hover:border-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {pickerError && (
            <div className="p-3 border border-crimson bg-crimson-soft text-crimson text-xs font-ui flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{pickerError}</span>
            </div>
          )}

          {loadingPicker && pickerItems.length === 0 ? (
            <div className="py-10 flex items-center justify-center gap-2 text-sm font-ui text-ink-muted">
              <Loader2 className="w-4 h-4 animate-spin text-crimson" />
              <span>ကြော်ငြာစာရင်း စစ်ဆေးနေပါသည်...</span>
            </div>
          ) : pickerItems.length === 0 ? (
            <div className="p-6 text-center border border-dashed border-rule bg-parchment/40 space-y-3">
              <p className="text-sm font-bold text-ink">
                ကြော်ငြာစာချုပ်များ မရှိသေးပါ
              </p>
              <p className="text-xs font-ui text-ink-muted max-w-md mx-auto">
                အဆင့် (၄) စီမံခန့်ခွဲမှု Dashboard (`/admin`) မှ ကြော်ငြာအပ်သူနှင့်
                စာစောင် Credit စာချုပ်များ ဖွင့်လှစ်ပြီးလျှင် ဤနေရာတွင် အလိုအလျောက်
                ပေါ်လာပါမည်။
              </p>
              {isManager && (
                <Link
                  to="/admin"
                  className="vintage-btn-dark !py-1.5 !px-3 text-xs"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>/admin စီမံခန့်ခွဲမှုသို့</span>
                </Link>
              )}
            </div>
          ) : filteredPickerItems.length === 0 ? (
            <p className="text-xs font-ui text-ink-muted py-6 text-center border border-dashed border-rule">
              ရှာဖွေမှုနှင့် ကိုက်ညီသော ကြော်ငြာ မတွေ့ရှိပါ။
            </p>
          ) : (
            <div className="space-y-2.5">
              {filteredPickerItems.map((item) => {
                const alreadyPlaced = placedContractIds.has(item.contract_id);
                const isBusy = busyContractId === item.contract_id;
                const locked = item.is_locked && !alreadyPlaced;

                return (
                  <div
                    key={item.contract_id}
                    className={`p-3.5 border transition-colors ${
                      locked
                        ? 'border-crimson/40 bg-parchment-dark/45 opacity-85'
                        : alreadyPlaced
                          ? 'border-brass bg-brass-soft/50'
                          : 'border-rule bg-parchment-light'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold font-ui px-2 py-0.5 border border-ink/50 bg-parchment text-ink">
                            {SLOT_LABELS[item.slot_type]}
                          </span>

                          <span
                            className={`text-[10px] font-bold font-ui px-2 py-0.5 border ${
                              item.credits_remaining <= 0
                                ? 'border-crimson bg-crimson-soft text-crimson'
                                : item.credits_remaining <= 2
                                  ? 'border-brass bg-brass-soft text-crimson'
                                  : 'border-rule bg-parchment text-ink-muted'
                            }`}
                          >
                            လက်ကျန် {toMyanmarDigits(item.credits_remaining)} /{' '}
                            {toMyanmarDigits(item.credits_purchased)} စောင်
                          </span>

                          {item.reserved_in_other_drafts > 0 && (
                            <span className="text-[10px] font-bold font-ui text-ink-muted border border-rule bg-parchment-dark px-2 py-0.5">
                              အခြား Draft တွင်{' '}
                              {toMyanmarDigits(item.reserved_in_other_drafts)}{' '}
                              စောင်ကြိုသုံး
                            </span>
                          )}

                          {item.allow_credit && !item.payment_ok && (
                            <span className="text-[10px] font-bold font-ui text-brass border border-brass px-1.5 py-0.5">
                              အကြွေးခွင့်ပြုပြီး
                            </span>
                          )}
                        </div>

                        <p className="text-sm font-bold text-ink truncate">
                          {item.title}
                        </p>
                        <p className="text-xs font-ui text-ink-muted">
                          ကြော်ငြာရှင် — {item.advertiser_name}
                        </p>

                        {locked && (
                          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold font-ui text-crimson pt-0.5">
                            <Lock className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {item.lock_reason ||
                                'Management Dashboard မှ သက်တမ်းတိုးပေးပါ'}
                            </span>
                          </p>
                        )}
                      </div>

                      <div className="shrink-0">
                        {alreadyPlaced ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold font-ui text-ink border border-brass bg-brass-soft px-3 py-1.5">
                            <CheckCircle2 className="w-4 h-4 text-brass" />
                            <span>ထည့်ထားပြီး</span>
                          </span>
                        ) : locked ? (
                          <div className="flex flex-col items-end gap-1.5">
                            <button
                              type="button"
                              disabled
                              className="inline-flex items-center gap-1.5 text-xs font-bold font-ui border border-rule bg-parchment-dark text-ink-faint px-3 py-1.5 cursor-not-allowed"
                            >
                              <Lock className="w-3.5 h-3.5" />
                              <span>ထည့်၍မရပါ</span>
                            </button>
                            {isManager && (
                              <Link
                                to="/admin"
                                className="text-[11px] font-bold font-ui text-crimson underline underline-offset-2"
                              >
                                /admin တွင် သက်တမ်းတိုးမည်
                              </Link>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void onPlaceAd(item)}
                            className="vintage-btn-primary !py-1.5 !px-3 text-xs"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Plus className="w-3.5 h-3.5" />
                            )}
                            <span>+ ဤစာစောင်ထဲ ထည့်မည်</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      <ConfirmDialog
        open={removeTarget !== null}
        title="ဤကြော်ငြာကို စာစောင်မှ ဖယ်ထုတ်မည်လား?"
        description={`"${
          removeTarget ? getPlacementDisplayTitle(removeTarget) : ''
        }" ကို ယခု Draft မှ ဖယ်ထုတ်ပါမည်။ (Issue Credit ကို မနှုတ်သေးပါ။)`}
        confirmLabel="ဖယ်ထုတ်မည်"
        variant="danger"
        busy={removing}
        onConfirm={() => void handleConfirmRemove()}
        onCancel={() => setRemoveTarget(null)}
      />
    </div>
  );
}