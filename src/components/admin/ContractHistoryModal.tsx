import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  History,
  Loader2,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  EDITION_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  formatMmk,
  toMyanmarDigits,
} from '../../lib/formatters';
import { PAYMENT_ACTION_LABELS } from '../../lib/adminConstants';
import { formatDateTimeShort } from '../../lib/newspaperConstants';
import type {
  AdContract,
  AdPaymentCreditLedger,
  EditionStatus,
} from '../../types/database';

interface PlacementHistoryRow {
  id: string;
  is_billed: boolean;
  billed_at: string | null;
  edition_id: string;
  edition_date: string;
  issue_no: number;
  status: EditionStatus;
}

interface ContractHistoryModalProps {
  open: boolean;
  contract: AdContract | null;
  advertiserName: string;
  onClose: () => void;
}

export function ContractHistoryModal({
  open,
  contract,
  advertiserName,
  onClose,
}: ContractHistoryModalProps) {
  const [ledger, setLedger] = useState<AdPaymentCreditLedger[]>([]);
  const [placements, setPlacements] = useState<PlacementHistoryRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !contract || !supabase) return;
    const client = supabase;
    let active = true;

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [ledRes, plcRes] = await Promise.all([
          client
            .from('ad_payments_credits')
            .select('*')
            .eq('contract_id', contract.id)
            .order('created_at', { ascending: false }),
          client
            .from('edition_ad_placements')
            .select('id, is_billed, billed_at, edition_id')
            .eq('ad_contract_id', contract.id)
            .order('created_at', { ascending: false }),
        ]);

        if (ledRes.error) throw new Error(ledRes.error.message);
        if (plcRes.error) throw new Error(plcRes.error.message);

        const rawPlacements = (plcRes.data as Array<{
          id: string;
          is_billed: boolean;
          billed_at: string | null;
          edition_id: string;
        }>) ?? [];

        const editionIds = Array.from(
          new Set(rawPlacements.map((p) => p.edition_id)),
        );

        const editionMap = new Map<
          string,
          { edition_date: string; issue_no: number; status: EditionStatus }
        >();

        if (editionIds.length > 0) {
          const { data: edData, error: edErr } = await client
            .from('editions')
            .select('id, edition_date, issue_no, status')
            .in('id', editionIds);
          if (edErr) throw new Error(edErr.message);

          (
            (edData as Array<{
              id: string;
              edition_date: string;
              issue_no: number;
              status: EditionStatus;
            }>) ?? []
          ).forEach((ed) => {
            editionMap.set(ed.id, {
              edition_date: ed.edition_date,
              issue_no: ed.issue_no,
              status: ed.status,
            });
          });
        }

        if (!active) return;

        setLedger((ledRes.data as AdPaymentCreditLedger[]) ?? []);
        setPlacements(
          rawPlacements.map((p) => {
            const ed = editionMap.get(p.edition_id);
            return {
              id: p.id,
              is_billed: p.is_billed,
              billed_at: p.billed_at,
              edition_id: p.edition_id,
              edition_date: ed?.edition_date ?? '—',
              issue_no: ed?.issue_no ?? 0,
              status: ed?.status ?? 'draft',
            };
          }),
        );
      } catch (err: unknown) {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : 'မှတ်တမ်း ရယူ၍ မရပါ။',
        );
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [open, contract]);

  if (!open || !contract) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="paper-sheet w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6">
        <div className="flex items-start justify-between gap-3 pb-3 border-b-2 border-ink">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-crimson shrink-0" />
            <div>
              <h2 className="text-xl font-bold text-ink">
                {contract.title} — မှတ်တမ်းအပြည့်အစုံ
              </h2>
              <p className="text-xs font-ui text-ink-muted">
                {advertiserName} • ဝယ်ထား{' '}
                {toMyanmarDigits(contract.credits_purchased)} / သုံးပြီး{' '}
                {toMyanmarDigits(contract.credits_used)} / လက်ကျန်{' '}
                {toMyanmarDigits(contract.credits_remaining)} စောင်
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-ink-faint hover:text-ink"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 border border-crimson bg-crimson-soft text-crimson text-xs font-ui flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-sm font-ui text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin text-crimson" />
            <span>မှတ်တမ်းများ ဖတ်နေပါသည်...</span>
          </div>
        ) : (
          <div className="mt-4 space-y-6">
            {/* Editions placed */}
            <section>
              <h3 className="text-sm font-bold text-ink mb-2">
                ပါဝင်ခဲ့သည့် / ကြိုထည့်ထားသည့် စာစောင်များ (
                {toMyanmarDigits(placements.length)})
              </h3>
              {placements.length === 0 ? (
                <p className="text-xs font-ui text-ink-muted p-3 border border-dashed border-rule">
                  မည်သည့် စာစောင်တွင်မျှ မထည့်ရသေးပါ။
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {placements.map((p) => (
                    <div
                      key={p.id}
                      className="p-2.5 border border-rule bg-parchment/60 text-xs font-ui flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-bold text-ink">
                          အမှတ် ({toMyanmarDigits(p.issue_no)}) • {p.edition_date}
                        </p>
                        <p className="text-[11px] text-ink-muted">
                          {EDITION_STATUS_LABELS[p.status]}
                        </p>
                      </div>
                      {p.is_billed ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 border border-brass bg-brass-soft text-ink">
                          <CheckCircle2 className="w-3 h-3 text-brass" />
                          နှုတ်ပြီး
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 border border-crimson/50 bg-crimson-soft text-crimson">
                          <Clock className="w-3 h-3" />
                          Draft ကြိုသုံး
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Ledger */}
            <section>
              <h3 className="text-sm font-bold text-ink mb-2">
                ငွေသွင်း / Credit တိုးနှုတ် မှတ်တမ်း (Immutable Ledger)
              </h3>
              {ledger.length === 0 ? (
                <p className="text-xs font-ui text-ink-muted p-3 border border-dashed border-rule">
                  မှတ်တမ်း မရှိသေးပါ။
                </p>
              ) : (
                <div className="overflow-x-auto border border-rule">
                  <table className="w-full text-left text-xs font-ui">
                    <thead className="bg-parchment border-b border-ink text-ink font-bold">
                      <tr>
                        <th className="p-2.5">နေ့စွဲ / အချိန်</th>
                        <th className="p-2.5">အမျိုးအစား</th>
                        <th className="p-2.5">Credit ပြောင်းလဲမှု</th>
                        <th className="p-2.5">ကျသင့်ငွေ</th>
                        <th className="p-2.5">ပေးချေငွေ</th>
                        <th className="p-2.5">နည်းလမ်း / မှတ်ချက်</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule bg-parchment-light">
                      {ledger.map((row) => (
                        <tr key={row.id}>
                          <td className="p-2.5 whitespace-nowrap text-ink-muted">
                            {formatDateTimeShort(row.created_at)}
                          </td>
                          <td className="p-2.5 font-bold text-ink whitespace-nowrap">
                            {PAYMENT_ACTION_LABELS[row.action_type]}
                          </td>
                          <td className="p-2.5 whitespace-nowrap">
                            {row.credits_delta !== 0 ? (
                              <span
                                className={`font-bold ${
                                  row.credits_delta > 0
                                    ? 'text-brass'
                                    : 'text-crimson'
                                }`}
                              >
                                {row.credits_delta > 0 ? '+' : ''}
                                {toMyanmarDigits(row.credits_delta)} (
                                {toMyanmarDigits(row.prev_credits_purchased)}→
                                {toMyanmarDigits(row.new_credits_purchased)})
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="p-2.5 whitespace-nowrap">
                            {Number(row.amount_charged) !== 0
                              ? formatMmk(Number(row.amount_charged))
                              : '—'}
                          </td>
                          <td className="p-2.5 whitespace-nowrap font-bold text-ink">
                            {Number(row.amount_paid) > 0
                              ? formatMmk(Number(row.amount_paid))
                              : '—'}
                          </td>
                          <td className="p-2.5 text-ink-muted">
                            {row.payment_method !== 'none' && (
                              <span className="font-bold text-ink">
                                {PAYMENT_METHOD_LABELS[row.payment_method]}
                              </span>
                            )}
                            {row.receipt_ref && (
                              <span className="ml-1">({row.receipt_ref})</span>
                            )}
                            {row.note && (
                              <div className="text-[11px] text-ink-faint mt-0.5">
                                {row.note}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        <div className="mt-5 pt-3 border-t border-rule flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="vintage-btn-secondary"
          >
            ပိတ်မည်
          </button>
        </div>
      </div>
    </div>
  );
}