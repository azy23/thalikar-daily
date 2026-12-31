import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { AlertTriangle, Loader2, Unlock, Wallet, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { PAYMENT_METHOD_LABELS, formatMmk } from '../../lib/formatters';
import { ACTIVE_PAYMENT_METHODS } from '../../lib/adminConstants';
import type { AdContract, PaymentMethod } from '../../types/database';

interface PaymentModalProps {
  open: boolean;
  contract: AdContract | null;
  advertiserName: string;
  onClose: () => void;
  onSuccess: (message: string) => Promise<void>;
}

export function PaymentModal({
  open,
  contract,
  advertiserName,
  onClose,
  onSuccess,
}: PaymentModalProps) {
  const [amountPaid, setAmountPaid] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('kpay');
  const [receiptRef, setReceiptRef] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const balanceDue = contract
    ? Math.max(Number(contract.agreed_total) - Number(contract.paid_total), 0)
    : 0;

  useEffect(() => {
    if (!open || !contract) return;
    setAmountPaid(balanceDue > 0 ? String(balanceDue) : '');
    setPaymentMethod('kpay');
    setReceiptRef('');
    setNote('');
    setError(null);
  }, [open, contract, balanceDue]);

  if (!open || !contract) return null;

  const parsedPaid = Number(amountPaid) || 0;
  const remainingAfter = Math.max(balanceDue - parsedPaid, 0);
  const unlocksPaymentLock =
    Number(contract.paid_total) < Number(contract.agreed_total) &&
    !contract.allow_credit &&
    Number(contract.paid_total) + parsedPaid >= Number(contract.agreed_total);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!supabase) return;

    if (!Number.isFinite(parsedPaid) || parsedPaid <= 0) {
      setError('ပေးချေငွေသည် ၀ ထက် ကြီးရပါမည်။');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const { error: rpcErr } = await supabase.rpc('record_ad_payment', {
        p_contract_id: contract.id,
        p_amount_paid: parsedPaid,
        p_payment_method: paymentMethod,
        p_receipt_ref: receiptRef.trim() || null,
        p_note: note.trim() || null,
      });

      if (rpcErr) throw new Error(rpcErr.message);

      await onSuccess(
        `"${contract.title}" အတွက် ${formatMmk(parsedPaid)} (${PAYMENT_METHOD_LABELS[paymentMethod]}) မှတ်တမ်းတင်ပြီးပါပြီ။`,
      );
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'ငွေသွင်းမှတ်တမ်း တင်၍မရပါ။',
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
      <div className="paper-sheet w-full max-w-md p-6">
        <div className="flex items-start justify-between gap-3 pb-3 border-b-2 border-ink">
          <div>
            <h2 className="text-xl font-bold text-ink">
              ငွေပေးချေမှု မှတ်တမ်းတင်မည်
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

        <div className="mt-4 p-3 border border-rule bg-parchment/70 grid grid-cols-3 gap-2 text-center text-xs font-ui">
          <div>
            <p className="text-ink-faint">သဘောတူ</p>
            <p className="font-bold text-ink mt-0.5">
              {formatMmk(Number(contract.agreed_total))}
            </p>
          </div>
          <div>
            <p className="text-ink-faint">ပေးပြီး</p>
            <p className="font-bold text-ink mt-0.5">
              {formatMmk(Number(contract.paid_total))}
            </p>
          </div>
          <div>
            <p className="text-ink-faint">ကျန်ငွေ</p>
            <p className="font-bold text-crimson mt-0.5">
              {formatMmk(balanceDue)}
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold font-ui text-ink">
                ယခုသွင်းငွေ (ကျပ်) *
              </label>
              {balanceDue > 0 && (
                <button
                  type="button"
                  onClick={() => setAmountPaid(String(balanceDue))}
                  className="text-[11px] font-bold font-ui text-crimson underline"
                >
                  ကျန်ငွေအပြည့် ဖြည့်မည်
                </button>
              )}
            </div>
            <input
              type="number"
              min={1}
              step={100}
              required
              value={amountPaid}
              onChange={(e) => setAmountPaid(e.target.value)}
              className="vintage-input !py-2 text-sm font-bold"
            />
            <p className="text-[11px] font-ui text-ink-faint mt-1">
              သွင်းပြီးနောက် ကျန်ငွေ: {formatMmk(remainingAfter)}
            </p>
          </div>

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

          <div>
            <label className="block text-xs font-bold font-ui text-ink mb-1">
              မှတ်ချက်
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="ဒုတိယအရစ် ပေးချေမှု..."
              className="vintage-input !py-2 text-sm"
            />
          </div>

          {unlocksPaymentLock && (
            <div className="p-2.5 border border-brass bg-brass-soft text-ink text-xs font-ui flex items-center gap-2">
              <Unlock className="w-4 h-4 text-brass shrink-0" />
              <span>
                ငွေအပြည့်ပြည့်မီသွားသဖြင့် ငွေမပြည့် Lock ပြုတ်သွားပါမည်။
              </span>
            </div>
          )}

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
                <Wallet className="w-4 h-4" />
              )}
              <span>{submitting ? 'သိမ်းနေပါသည်...' : 'ငွေသွင်းမှတ်မည်'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}