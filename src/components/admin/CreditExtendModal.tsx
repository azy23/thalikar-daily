import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertTriangle,
  Gift,
  Loader2,
  Lock,
  Plus,
  Unlock,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  PAYMENT_METHOD_LABELS,
  formatMmk,
  toMyanmarDigits,
} from '../../lib/formatters';
import { ACTIVE_PAYMENT_METHODS } from '../../lib/adminConstants';
import type {
  AdContract,
  AdPackage,
  PaymentMethod,
} from '../../types/database';

interface CreditExtendModalProps {
  open: boolean;
  contract: AdContract | null;
  advertiserName: string;
  linkedPackage: AdPackage | null;
  onClose: () => void;
  onSuccess: (message: string) => Promise<void>;
}

export function CreditExtendModal({
  open,
  contract,
  advertiserName,
  linkedPackage,
  onClose,
  onSuccess,
}: CreditExtendModalProps) {
  const [actionType, setActionType] = useState<'extension' | 'bonus_credit'>(
    'extension',
  );
  const [creditsToAdd, setCreditsToAdd] = useState('5');
  const [amountCharged, setAmountCharged] = useState('0');
  const [amountPaid, setAmountPaid] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [receiptRef, setReceiptRef] = useState('');
  const [note, setNote] = useState('');
  const [reactivate, setReactivate] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ratePerIssue = linkedPackage ? Number(linkedPackage.rate_per_issue) : 0;

  useEffect(() => {
    if (!open || !contract) return;
    const defaultAdd = 5;
    const defaultCharge = Math.round(ratePerIssue * defaultAdd);
    setActionType('extension');
    setCreditsToAdd(String(defaultAdd));
    setAmountCharged(String(defaultCharge));
    setAmountPaid(String(defaultCharge));
    setPaymentMethod('cash');
    setReceiptRef('');
    setNote('');
    setReactivate(true);
    setError(null);
  }, [open, contract, ratePerIssue]);

  if (!open || !contract) return null;

  const applyQuickCredits = (count: number) => {
    setCreditsToAdd(String(count));
    if (actionType === 'extension' && ratePerIssue > 0) {
      const calc = Math.round(ratePerIssue * count);
      setAmountCharged(String(calc));
      setAmountPaid(String(calc));
    }
  };

  const handleModeChange = (nextMode: 'extension' | 'bonus_credit') => {
    setActionType(nextMode);
    if (nextMode === 'bonus_credit') {
      setAmountCharged('0');
      setAmountPaid('0');
    } else if (ratePerIssue > 0) {
      const count = Math.max(0, Number(creditsToAdd) || 0);
      const calc = Math.round(ratePerIssue * count);
      setAmountCharged(String(calc));
      setAmountPaid(String(calc));
    }
  };

  const parsedAdd = Number(creditsToAdd) || 0;
  const parsedCharged = Number(amountCharged) || 0;
  const parsedPaid = Number(amountPaid) || 0;

  const nextPurchased = contract.credits_purchased + Math.max(0, parsedAdd);
  const nextRemaining = contract.credits_remaining + Math.max(0, parsedAdd);
  const nextAgreed = Number(contract.agreed_total) + Math.max(0, parsedCharged);
  const nextPaid = Number(contract.paid_total) + Math.max(0, parsedPaid);
  const nextPaymentOk = nextPaid >= nextAgreed || contract.allow_credit;
  const nextStatus =
    reactivate && contract.status === 'paused' ? 'active' : contract.status;
  const willUnlock =
    nextStatus === 'active' && nextPaymentOk && nextRemaining > 0;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!supabase) return;

    if (!Number.isInteger(parsedAdd) || parsedAdd <= 0) {
      setError('ထပ်တိုးမည့် စာစောင်အရေအတွက်သည် ၁ နှင့်အထက် ကိန်းပြည့်ဖြစ်ရပါမည်။');
      return;
    }
    if (parsedCharged < 0 || parsedPaid < 0) {
      setError('ငွေပမာဏ အနုတ်မဖြစ်ရပါ။');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const { error: rpcErr } = await supabase.rpc('extend_ad_credits', {
        p_contract_id: contract.id,
        p_credits_to_add: parsedAdd,
        p_amount_charged: parsedCharged,
        p_amount_paid: parsedPaid,
        p_action_type: actionType,
        p_payment_method: parsedPaid > 0 ? paymentMethod : 'none',
        p_receipt_ref: receiptRef.trim() || null,
        p_note: note.trim() || null,
        p_reactivate: reactivate,
      });

      if (rpcErr) throw new Error(rpcErr.message);

      await onSuccess(
        `"${contract.title}" ကို +${toMyanmarDigits(parsedAdd)} စောင် ထပ်တိုးပြီးပါပြီ (လက်ကျန် ${toMyanmarDigits(nextRemaining)} စောင်)။`,
      );
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'သက်တမ်းတိုး၍ မရပါ။',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="paper-sheet w-full max-w-lg max-h-[92vh] overflow-y-auto p-6">
        <div className="flex items-start justify-between gap-3 pb-3 border-b-2 border-ink">
          <div>
            <h2 className="text-xl font-bold text-ink">
              စာစောင်အရေအတွက် (Credit) ထပ်တိုးမည်
            </h2>
            <p className="text-xs font-ui text-ink-muted mt-0.5">
              {contract.title} — {advertiserName}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="p-1 text-ink-faint hover:text-ink"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          {/* Action Type Toggle */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleModeChange('extension')}
              className={`py-2 px-3 text-xs font-bold font-ui border flex items-center justify-center gap-1.5 ${
                actionType === 'extension'
                  ? 'bg-crimson text-parchment-light border-crimson-dark'
                  : 'bg-parchment-light text-ink-muted border-rule'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>ငွေကောက် သက်တမ်းတိုး</span>
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('bonus_credit')}
              className={`py-2 px-3 text-xs font-bold font-ui border flex items-center justify-center gap-1.5 ${
                actionType === 'bonus_credit'
                  ? 'bg-ink text-parchment-light border-ink'
                  : 'bg-parchment-light text-ink-muted border-rule'
              }`}
            >
              <Gift className="w-3.5 h-3.5" />
              <span>အခမဲ့ Bonus Credit</span>
            </button>
          </div>

          {/* Quick preset buttons */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label className="text-xs font-bold font-ui text-ink">
                ထပ်တိုးမည့် စာစောင်အရေအတွက် *
              </label>
              <div className="flex gap-1.5">
                {[4, 5, 10, 30].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => applyQuickCredits(n)}
                    className={`px-2 py-0.5 text-[11px] font-bold font-ui border ${
                      Number(creditsToAdd) === n
                        ? 'bg-crimson text-parchment-light border-crimson-dark'
                        : 'bg-parchment text-ink border-rule hover:border-ink'
                    }`}
                  >
                    +{toMyanmarDigits(n)} စောင်
                  </button>
                ))}
              </div>
            </div>
            <input
              type="number"
              min={1}
              step={1}
              required
              value={creditsToAdd}
              onChange={(e) => {
                setCreditsToAdd(e.target.value);
                if (actionType === 'extension' && ratePerIssue > 0) {
                  const count = Math.max(0, Number(e.target.value) || 0);
                  setAmountCharged(String(Math.round(ratePerIssue * count)));
                }
              }}
              className="vintage-input !py-2 text-sm font-bold"
            />
            {ratePerIssue > 0 && actionType === 'extension' && (
              <p className="text-[11px] font-ui text-ink-faint mt-1">
                Package နှုန်းထား: တစ်စောင် {formatMmk(ratePerIssue)}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold font-ui text-ink mb-1">
                ထပ်ဆောင်း ကျသင့်ငွေ (ကျပ်)
              </label>
              <input
                type="number"
                min={0}
                step={100}
                value={amountCharged}
                onChange={(e) => setAmountCharged(e.target.value)}
                className="vintage-input !py-2 text-sm"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold font-ui text-ink">
                  ယခု ပေးချေငွေ (ကျပ်)
                </label>
                <button
                  type="button"
                  onClick={() => setAmountPaid(amountCharged)}
                  className="text-[10px] font-bold font-ui text-crimson underline"
                >
                  အပြည့်ဖြည့်
                </button>
              </div>
              <input
                type="number"
                min={0}
                step={100}
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                className="vintage-input !py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold font-ui text-ink mb-1">
                ငွေပေးချေမှု နည်းလမ်း
              </label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as PaymentMethod)
                }
                className="vintage-input !py-2 text-sm"
              >
                {ACTIVE_PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABELS[m]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold font-ui text-ink mb-1">
                ပြေစာ / Transaction Ref
              </label>
              <input
                type="text"
                value={receiptRef}
                onChange={(e) => setReceiptRef(e.target.value)}
                placeholder="KP-..."
                className="vintage-input !py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold font-ui text-ink mb-1">
              မှတ်ချက် (အဘယ်ကြောင့် တိုးကြောင်း)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                actionType === 'bonus_credit'
                  ? 'ဥပမာ — မိတ်ဆွေဖြစ် +၁ စောင် လက်ဆောင်'
                  : 'ဥပမာ — KPay ဖြင့် ၅ စောင် ထပ်တိုး'
              }
              className="vintage-input !py-2 text-sm"
            />
          </div>

          {contract.status === 'paused' && (
            <label className="flex items-center gap-2 text-xs font-bold font-ui text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={reactivate}
                onChange={(e) => setReactivate(e.target.checked)}
                className="w-4 h-4 accent-[#7A241C]"
              />
              <span>ရပ်နားထားမှုမှ ပြန်ဖွင့်မည် (active)</span>
            </label>
          )}

          {/* Before -> After Preview */}
          <div className="p-3 border-2 border-ink/70 bg-parchment/70 space-y-1.5 text-xs font-ui">
            <p className="font-bold text-ink">
              အတည်ပြုပြီးနောက် ပြောင်းလဲမည့် အခြေအနေ
            </p>
            <div className="flex flex-wrap justify-between gap-2 text-ink-muted">
              <span>စုစုပေါင်း ဝယ်ထား:</span>
              <strong className="text-ink">
                {toMyanmarDigits(contract.credits_purchased)} →{' '}
                {toMyanmarDigits(nextPurchased)} စောင်
              </strong>
            </div>
            <div className="flex flex-wrap justify-between gap-2 text-ink-muted">
              <span>လက်ကျန် Credit:</span>
              <strong className="text-crimson">
                {toMyanmarDigits(contract.credits_remaining)} →{' '}
                {toMyanmarDigits(nextRemaining)} စောင်
              </strong>
            </div>
            <div className="flex flex-wrap justify-between gap-2 text-ink-muted">
              <span>ကျန်ငွေ (Balance):</span>
              <strong className="text-ink">
                {formatMmk(Math.max(nextAgreed - nextPaid, 0))}
              </strong>
            </div>
            <div className="pt-1.5 mt-1.5 border-t border-rule flex items-center gap-1.5 font-bold">
              {willUnlock ? (
                <>
                  <Unlock className="w-4 h-4 text-brass" />
                  <span className="text-ink">
                    CMS တွင် ပြန်ပွင့်ပြီး ထည့်သွင်းနိုင်ပါမည်
                  </span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4 text-crimson" />
                  <span className="text-crimson">
                    CMS တွင် Lock ဆက်ကျနေပါမည် (ငွေအပြည့်ချေမှု/Status စစ်ဆေးပါ)
                  </span>
                </>
              )}
            </div>
          </div>

          {error && (
            <div className="p-3 border border-crimson bg-crimson-soft text-crimson text-xs font-ui flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="pt-2 flex flex-wrap justify-end gap-3 border-t border-rule">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="vintage-btn-secondary"
            >
              မလုပ်တော့ပါ
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="vintage-btn-primary"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span>
                {submitting
                  ? 'ထပ်တိုးနေပါသည်...'
                  : `+${toMyanmarDigits(Math.max(0, parsedAdd))} စောင် အတည်ပြုတိုးမည်`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}