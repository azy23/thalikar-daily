import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  PAYMENT_METHOD_LABELS,
  formatMmk,
  toMyanmarDigits,
} from '../../lib/formatters';
import {
  ACTIVE_PAYMENT_METHODS,
  PAYMENT_ACTION_LABELS,
} from '../../lib/adminConstants';
import { formatDateTimeShort } from '../../lib/newspaperConstants';
import type {
  AdContract,
  AdPaymentCreditLedger,
  Advertiser,
  PaymentActionType,
  PaymentMethod,
} from '../../types/database';

const PAGE_SIZE = 15;

interface LedgerTabProps {
  contracts: AdContract[];
  advertisers: Advertiser[];
  refreshToken: number;
}

export function LedgerTab({
  contracts,
  advertisers,
  refreshToken,
}: LedgerTabProps) {
  const [actionFilter, setActionFilter] = useState<'all' | PaymentActionType>('all');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<AdPaymentCreditLedger[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const contractMap = useMemo(() => {
    const map = new Map<string, AdContract>();
    contracts.forEach((c) => map.set(c.id, c));
    return map;
  }, [contracts]);

  const advertiserMap = useMemo(() => {
    const map = new Map<string, Advertiser>();
    advertisers.forEach((a) => map.set(a.id, a));
    return map;
  }, [advertisers]);

  const loadLedger = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);

    try {
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      let query = supabase
        .from('ad_payments_credits')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false });

      if (actionFilter !== 'all') {
        query = query.eq('action_type', actionFilter);
      }
      if (methodFilter !== 'all') {
        query = query.eq('payment_method', methodFilter);
      }

      const { data, error: queryErr, count } = await query.range(from, to);
      if (queryErr) throw new Error(queryErr.message);

      setRows((data as AdPaymentCreditLedger[]) ?? []);
      setTotalCount(count ?? 0);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'ငွေစာရင်းမှတ်တမ်း ရယူ၍ မရပါ။',
      );
      setRows([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [page, actionFilter, methodFilter]);

  useEffect(() => {
    void loadLedger();
  }, [loadLedger, refreshToken]);

  const pagePaidSum = useMemo(
    () => rows.reduce((sum, r) => sum + Number(r.amount_paid || 0), 0),
    [rows],
  );
  const pageChargedSum = useMemo(
    () => rows.reduce((sum, r) => sum + Number(r.amount_charged || 0), 0),
    [rows],
  );
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value as 'all' | PaymentActionType);
              setPage(1);
            }}
            className="vintage-input !w-auto !py-1.5 text-xs"
          >
            <option value="all">အမျိုးအစား အားလုံး</option>
            {(Object.keys(PAYMENT_ACTION_LABELS) as PaymentActionType[]).map(
              (k) => (
                <option key={k} value={k}>
                  {PAYMENT_ACTION_LABELS[k]}
                </option>
              ),
            )}
          </select>

          <select
            value={methodFilter}
            onChange={(e) => {
              setMethodFilter(e.target.value as 'all' | PaymentMethod);
              setPage(1);
            }}
            className="vintage-input !w-auto !py-1.5 text-xs"
          >
            <option value="all">ငွေပေးချေမှု အားလုံး</option>
            {ACTIVE_PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {PAYMENT_METHOD_LABELS[m]}
              </option>
            ))}
            <option value="none">မသတ်မှတ် (Bonus/Revoke)</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-ui text-ink-muted">
            စုစုပေါင်း {toMyanmarDigits(totalCount)} ကြောင်း
          </span>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadLedger()}
            className="vintage-btn-secondary !py-1.5 !px-3 text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>ပြန်စစ်</span>
          </button>
        </div>
      </div>

      {rows.length > 0 && (
        <div className="p-3 border border-rule bg-parchment/70 flex flex-wrap gap-x-6 gap-y-1 text-xs font-ui">
          <span>
            ယခုစာမျက်နှာ ကျသင့်ငွေပေါင်း:{' '}
            <strong>{formatMmk(pageChargedSum)}</strong>
          </span>
          <span>
            ယခုစာမျက်နှာ ပေးချေငွေပေါင်း:{' '}
            <strong className="text-crimson">{formatMmk(pagePaidSum)}</strong>
          </span>
        </div>
      )}

      {error && (
        <div className="p-3 border border-crimson bg-crimson-soft text-crimson text-xs font-ui flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-sm font-ui text-ink-muted">
          <Loader2 className="w-4 h-4 animate-spin text-crimson" />
          <span>မှတ်တမ်းများ ဖတ်နေပါသည်...</span>
        </div>
      ) : rows.length === 0 ? (
        <div className="py-12 text-center border border-dashed border-rule bg-parchment/40 text-sm font-ui text-ink-muted">
          မှတ်တမ်း မတွေ့ရှိပါ။
        </div>
      ) : (
        <div className="overflow-x-auto border border-rule">
          <table className="w-full text-left text-xs font-ui">
            <thead className="bg-parchment border-b border-ink text-ink font-bold">
              <tr>
                <th className="p-2.5">နေ့စွဲ / အချိန်</th>
                <th className="p-2.5">ကြော်ငြာ / ဖောက်သည်</th>
                <th className="p-2.5">အမျိုးအစား</th>
                <th className="p-2.5">Credit</th>
                <th className="p-2.5">ကျသင့်ငွေ</th>
                <th className="p-2.5">ပေးချေငွေ</th>
                <th className="p-2.5">နည်းလမ်း / မှတ်ချက်</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule bg-parchment-light">
              {rows.map((row) => {
                const contract = contractMap.get(row.contract_id);
                const adv = contract
                  ? advertiserMap.get(contract.advertiser_id)
                  : undefined;

                return (
                  <tr key={row.id}>
                    <td className="p-2.5 whitespace-nowrap text-ink-muted">
                      {formatDateTimeShort(row.created_at)}
                    </td>
                    <td className="p-2.5">
                      <p className="font-bold text-ink">
                        {contract?.title ?? 'ကြော်ငြာစာချုပ်'}
                      </p>
                      <p className="text-[11px] text-ink-faint">
                        {adv?.name ?? '—'}
                      </p>
                    </td>
                    <td className="p-2.5 whitespace-nowrap font-bold text-ink">
                      {PAYMENT_ACTION_LABELS[row.action_type]}
                    </td>
                    <td className="p-2.5 whitespace-nowrap">
                      {row.credits_delta !== 0 ? (
                        <span
                          className={`font-bold ${
                            row.credits_delta > 0 ? 'text-brass' : 'text-crimson'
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
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 text-xs font-ui pt-1">
        <button
          type="button"
          disabled={page <= 1 || loading}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          className="vintage-btn-secondary !py-1.5 !px-3 text-xs"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>ရှေ့စာမျက်နှာ</span>
        </button>
        <span className="font-bold text-ink-muted">
          စာမျက်နှာ {toMyanmarDigits(page)} / {toMyanmarDigits(totalPages)}
        </span>
        <button
          type="button"
          disabled={page >= totalPages || loading}
          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          className="vintage-btn-secondary !py-1.5 !px-3 text-xs"
        >
          <span>နောက်စာမျက်နှာ</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}