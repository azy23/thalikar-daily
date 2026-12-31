import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { AlertTriangle, Loader2, MinusCircle, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { formatMmk, toMyanmarDigits } from '../../lib/formatters';
import type { AdContract, AdPackage } from '../../types/database';

interface RevokeCreditModalProps {
  open: boolean;
  contract: AdContract | null;
  reservedInDrafts: number;
  linkedPackage: AdPackage | null;
  onClose: () => void;
  onSuccess: (message: string) => Promise<void>;
}

export function RevokeCreditModal({
  open,
  contract,
  reservedInDrafts,
  linkedPackage,
  onClose,
  onSuccess,
}: RevokeCreditModalProps) {
  const [creditsToRevoke, setCreditsToRevoke] = useState('1');
  const [amountReduction, setAmountReduction] = useState('0');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ratePerIssue = linkedPackage ? Number(linkedPackage.rate_per_issue) : 0;

  useEffect(() => {
    if (!open || !contract) return;
    setCreditsToRevoke('1');
    setAmountReduction(String(Math.round(ratePerIssue)));
    setNote('');
    setError(null);
  }, [open, contract, ratePerIssue]);

  if (!open || !contract) return null;

  const parsedRevoke = Number(creditsToRevoke) || 0;
  const parsedReduce = Number(amountReduction) || 0;
  const nextRemaining = contract.credits_remaining - Math.max(0, parsedRevoke);
  const belowReserved = nextRemaining < reservedInDrafts;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!supabase) return;

    if (!Number.isInteger(parsedRevoke) || parsedRevoke <= 0) {
      setError('ပြန်နှုတ်မည့် စာစောင်အရေအတွက်သည် ၁ နှင့်အထက် ဖြစ်ရပါမည်။');
      return;
    }
    if (parsedRevoke > contract.credits_remaining) {
      setError(
        `လက်ကျန် ${toMyanmarDigits(contract.credits_remaining)} စောင်ထက် ပိုနှုတ်၍ မရပါ။`,
      );
      return;
    }
    if (parsedReduce < 0) {
      setError('လျှော့ငွေပမာဏ အနုတ်မဖြစ်ရပါ။');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const { error: rpcErr } = await supabase.rpc('revoke_ad_credits', {
        p_contract_id: contract.id,
        p_credits_to_revoke: parsedRevoke,
        p_amount_reduction: parsedReduce,
        p_note: note.trim() || null,
      });

      if (rpcErr) throw new Error(rpcErr.message);

      await onSuccess(
        `"${contract.title}" မှ ${toMyanmarDigits(parsedRevoke)} စောင် ပြန်နှုတ်ပြီးပါပြီ (လက်ကျန် ${toMyanmarDigits(nextRemaining)} စောင်)။`,
      );
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Credit ပြန်နှုတ်၍ မရပါ။',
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
              မသုံးရသေးသော Credit ပြန်နှုတ်မည်
            </h2>
            <p className="text-xs font-ui text-ink-muted mt-0.5">
              {contract.title} — လက်ကျန် {toMyanmarDigits(contract.credits_remaining)} စောင်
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

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
          <div className="p-3 border border-rule bg-parchment/70 text-xs font-ui space-y-1">
            <p>
              ထုတ်ဝေပြီးသား: <strong>{toMyanmarDigits(contract.credits_used)} စောင်</strong>{' '}
              (ပြန်နှုတ်၍ မရပါ)
            </p>
            <p>
              အများဆုံး ပြန်နှုတ်နိုင်:{' '}
              <strong className="text-crimson">
                {toMyanmarDigits(contract.credits_remaining)} စောင်
              </strong>
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold font-ui text-ink mb-1">
              ပြန်နှုတ်မည့် စာစောင်အရေအတွက် *
            </label>
            <input
              type="number"
              min={1}
              max={contract.credits_remaining}
              step={1}
              required
              value={creditsToRevoke}
              onChange={(e) => {
                setCreditsToRevoke(e.target.value);
                if (ratePerIssue > 0) {
                  const n = Math.max(0, Number(e.target.value) || 0);
                  setAmountReduction(String(Math.round(ratePerIssue * n)));
                }
              }}
              className="vintage-input !py-2 text-sm font-bold"
            />
          </div>

          <div>
            <label className="block text-xs font-bold font-ui text-ink mb-1">
              သဘောတူငွေမှ လျှော့ချမည့် ပမာဏ (ကျပ်)
            </label>
            <input
              type="number"
              min={0}
              step={100}
              value={amountReduction}
              onChange={(e) => setAmountReduction(e.target.value)}
              className="vintage-input !py-2 text-sm"
            />
            <p className="text-[11px] font-ui text-ink-faint mt-1">
              လျှော့ပြီးနောက် သဘောတူငွေ:{' '}
              {formatMmk(Math.max(Number(contract.agreed_total) - parsedReduce, 0))}
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold font-ui text-ink mb-1">
              အကြောင်းရင်း မှတ်ချက် *
            </label>
            <input
              type="text"
              required
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="ဥပမာ — အရေအတွက် မှားထည့်မိသဖြင့် ပြန်ပြင်"
              className="vintage-input !py-2 text-sm"
            />
          </div>

          {belowReserved && parsedRevoke <= contract.credits_remaining && (
            <div className="p-2.5 border border-crimson bg-crimson-soft text-crimson text-[11px] font-ui flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                သတိပြုရန် — Draft စာစောင်များတွင်{' '}
                {toMyanmarDigits(reservedInDrafts)} စောင် ကြိုသုံးထားပါသည်။
                ပြန်နှုတ်ပြီးပါက CMS Publish ချိန်တွင် Credit မလုံလောက်ဘဲ
                ပိတ်ဆို့သွားနိုင်ပါသည်။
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
              disabled={submitting || contract.credits_remaining <= 0}
              className="vintage-btn-primary"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <MinusCircle className="w-4 h-4" />
              )}
              <span>{submitting ? 'နှုတ်နေပါသည်...' : 'ပြန်နှုတ်မည်'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}