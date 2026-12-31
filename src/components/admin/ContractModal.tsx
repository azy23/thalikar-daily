import { useEffect, useMemo, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { AlertTriangle, Loader2, Save, Upload, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { uploadAdImage } from '../../lib/mediaUpload';
import {
  PAYMENT_METHOD_LABELS,
  SLOT_LABELS,
  formatMmk,
  toMyanmarDigits,
} from '../../lib/formatters';
import {
  ACTIVE_PAYMENT_METHODS,
  CTA_TYPE_OPTIONS,
  SLOT_OPTIONS,
} from '../../lib/adminConstants';
import type {
  AdContract,
  AdPackage,
  Advertiser,
  CtaType,
  PaymentMethod,
  SlotType,
} from '../../types/database';
import { VintageAdCard } from '../newspaper/VintageAdCard';

interface ContractModalProps {
  open: boolean;
  editingContract: AdContract | null;
  preselectedAdvertiserId: string | null;
  advertisers: Advertiser[];
  packages: AdPackage[];
  onClose: () => void;
  onSuccess: (message: string) => Promise<void>;
}

export function ContractModal({
  open,
  editingContract,
  preselectedAdvertiserId,
  advertisers,
  packages,
  onClose,
  onSuccess,
}: ContractModalProps) {
  const isEdit = editingContract !== null;
  const activePackages = useMemo(
    () => packages.filter((p) => p.is_active),
    [packages],
  );

  const [advertiserId, setAdvertiserId] = useState('');
  const [packageId, setPackageId] = useState('');
  const [slotType, setSlotType] = useState<SlotType>('inline_box');
  const [title, setTitle] = useState('');
  const [bodyCopy, setBodyCopy] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [ctaType, setCtaType] = useState<CtaType>('tel');
  const [ctaValue, setCtaValue] = useState('');
  const [allowCredit, setAllowCredit] = useState(false);
  const [note, setNote] = useState('');

  // Initial finance/credit fields (create mode only)
  const [initialCredits, setInitialCredits] = useState('10');
  const [agreedTotal, setAgreedTotal] = useState('0');
  const [initialPaid, setInitialPaid] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [receiptRef, setReceiptRef] = useState('');

  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setUploadMsg(null);

    if (editingContract) {
      setAdvertiserId(editingContract.advertiser_id);
      setPackageId(editingContract.package_id ?? '');
      setSlotType(editingContract.slot_type);
      setTitle(editingContract.title);
      setBodyCopy(editingContract.body_copy ?? '');
      setImageUrl(editingContract.image_url);
      setCtaType(editingContract.cta_type);
      setCtaValue(editingContract.cta_value ?? '');
      setAllowCredit(editingContract.allow_credit);
      setNote(editingContract.note ?? '');
      setInitialCredits(String(editingContract.credits_purchased));
      setAgreedTotal(String(editingContract.agreed_total));
      setInitialPaid(String(editingContract.paid_total));
      setPaymentMethod('cash');
      setReceiptRef('');
      return;
    }

    const defaultAdvertiser = preselectedAdvertiserId || advertisers[0]?.id || '';
    const defaultPkg = activePackages[0] ?? packages[0] ?? null;
    const defaultCredits = 10;
    const defaultTotal = defaultPkg
      ? Number(defaultPkg.rate_per_issue) * defaultCredits
      : 0;

    setAdvertiserId(defaultAdvertiser);
    setPackageId(defaultPkg?.id ?? '');
    setSlotType(defaultPkg?.slot_type ?? 'inline_box');
    setTitle('');
    setBodyCopy('');
    setImageUrl(null);
    setCtaType('tel');
    setCtaValue('');
    setAllowCredit(false);
    setNote('');
    setInitialCredits(String(defaultCredits));
    setAgreedTotal(String(defaultTotal));
    setInitialPaid(String(defaultTotal));
    setPaymentMethod('cash');
    setReceiptRef('');
  }, [open, editingContract, preselectedAdvertiserId, advertisers, activePackages, packages]);

  const selectedPackage = useMemo(
    () => packages.find((p) => p.id === packageId) ?? null,
    [packages, packageId],
  );

  const selectedAdvertiserName = useMemo(
    () => advertisers.find((a) => a.id === advertiserId)?.name ?? 'ကြော်ငြာရှင်',
    [advertisers, advertiserId],
  );

  if (!open) return null;

  const handlePackageChange = (nextPkgId: string) => {
    setPackageId(nextPkgId);
    const pkg = packages.find((p) => p.id === nextPkgId);
    if (!pkg) return;

    setSlotType(pkg.slot_type);
    if (!isEdit) {
      const credits = Math.max(0, Number(initialCredits) || 0);
      const calcTotal = Math.round(Number(pkg.rate_per_issue) * credits);
      setAgreedTotal(String(calcTotal));
      setInitialPaid(String(calcTotal));
    }
  };

  const handleCreditsChange = (value: string) => {
    setInitialCredits(value);
    if (!isEdit && selectedPackage) {
      const credits = Math.max(0, Number(value) || 0);
      const calcTotal = Math.round(Number(selectedPackage.rate_per_issue) * credits);
      setAgreedTotal(String(calcTotal));
    }
  };

  const handleImageFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setUploadMsg(null);
    setError(null);
    try {
      const result = await uploadAdImage(file, editingContract?.id ?? 'new');
      setImageUrl(result.publicUrl);
      setUploadMsg(
        `ကြော်ငြာပုံ တင်ပြီးပါပြီ (~${result.sizeKb} KB, ${result.mimeType.replace('image/', '').toUpperCase()})`,
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'ပုံတင်၍မရပါ။');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!supabase) return;

    if (!advertiserId) {
      setError('ကြော်ငြာအပ်သူကို ရွေးချယ်ပေးပါ။');
      return;
    }
    if (!title.trim()) {
      setError('ကြော်ငြာခေါင်းစီးကို ဖြည့်သွင်းပေးပါ။');
      return;
    }

    const cleanCtaValue = ctaType === 'none' ? null : ctaValue.trim() || null;

    setSubmitting(true);
    setError(null);

    try {
      if (isEdit && editingContract) {
        // Note: NEVER send finance/credit columns in direct UPDATE (protected by DB trigger)
        const { error: updateErr } = await supabase
          .from('ad_contracts')
          .update({
            advertiser_id: advertiserId,
            package_id: packageId || null,
            slot_type: slotType,
            title: title.trim(),
            body_copy: bodyCopy.trim() || null,
            image_url: imageUrl,
            cta_type: ctaType,
            cta_value: cleanCtaValue,
            allow_credit: allowCredit,
            note: note.trim() || null,
          })
          .eq('id', editingContract.id);

        if (updateErr) throw new Error(updateErr.message);
        await onSuccess(`"${title.trim()}" ကြော်ငြာစာချုပ်ကို ပြင်ဆင်ပြီးပါပြီ။`);
        onClose();
        return;
      }

      const parsedCredits = Number(initialCredits);
      const parsedAgreed = Number(agreedTotal);
      const parsedPaid = Number(initialPaid);

      if (!Number.isInteger(parsedCredits) || parsedCredits <= 0) {
        throw new Error('စတင်ဝယ်ယူမည့် စာစောင်အရေအတွက်သည် ၁ နှင့်အထက် ကိန်းပြည့်ဖြစ်ရပါမည်။');
      }
      if (!Number.isFinite(parsedAgreed) || parsedAgreed < 0) {
        throw new Error('သဘောတူငွေပမာဏ မမှန်ကန်ပါ။');
      }
      if (!Number.isFinite(parsedPaid) || parsedPaid < 0) {
        throw new Error('စတင်ပေးချေငွေ မမှန်ကန်ပါ။');
      }

      const { error: rpcErr } = await supabase.rpc('create_ad_contract', {
        p_advertiser_id: advertiserId,
        p_package_id: packageId || null,
        p_slot_type: slotType,
        p_title: title.trim(),
        p_body_copy: bodyCopy.trim() || null,
        p_image_url: imageUrl,
        p_cta_type: ctaType,
        p_cta_value: cleanCtaValue,
        p_initial_credits: parsedCredits,
        p_agreed_total: parsedAgreed,
        p_initial_paid: parsedPaid,
        p_payment_method: parsedPaid > 0 ? paymentMethod : 'none',
        p_receipt_ref: receiptRef.trim() || null,
        p_allow_credit: allowCredit,
        p_note: note.trim() || null,
      });

      if (rpcErr) throw new Error(rpcErr.message);

      const lockHint =
        parsedPaid < parsedAgreed && !allowCredit
          ? ' (ငွေအပြည့် မချေရသေးသဖြင့် CMS တွင် Lock ချထားပါမည်)'
          : ' (CMS တွင် ထည့်သွင်းအသုံးပြုနိုင်ပါပြီ)';

      await onSuccess(
        `"${title.trim()}" စာချုပ် (${toMyanmarDigits(parsedCredits)} စောင်) ဖွင့်ပြီးပါပြီ။${lockHint}`,
      );
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'စာချုပ်သိမ်းဆည်း၍ မရပါ။',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const agreedNum = Number(agreedTotal) || 0;
  const paidNum = Number(initialPaid) || 0;
  const willBePaymentLocked = !isEdit && paidNum < agreedNum && !allowCredit;
  const selectedCtaOption = CTA_TYPE_OPTIONS.find((opt) => opt.value === ctaType);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="paper-sheet w-full max-w-4xl max-h-[92vh] overflow-y-auto p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3 pb-3 border-b-2 border-ink">
          <div>
            <h2 className="text-xl font-bold text-ink">
              {isEdit
                ? 'ကြော်ငြာစာချုပ် ပြင်ဆင်ရန်'
                : 'ကြော်ငြာစာချုပ်အသစ် ဖွင့်မည်'}
            </h2>
            <p className="text-xs font-ui text-ink-muted mt-0.5">
              {isEdit
                ? 'စာသား၊ ပုံနှင့် အကြွေးခွင့်ပြုချက် ပြင်ဆင်နိုင်ပါသည်။ Credit နှင့် ငွေစာရင်းကို +Credit တိုး / ငွေသွင်း ခလုတ်များမှသာ ပြောင်းလဲပါ။'
                : 'စတင်ဝယ်ယူသည့် စာစောင်အရေအတွက် (Issue Credit) နှင့် ငွေပေးချေမှုကို Ledger ထဲ အလိုအလျောက် မှတ်တမ်းတင်ပါမည်။'}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="p-1 text-ink-faint hover:text-ink"
            aria-label="ပိတ်မည်"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
        >
          {/* Form Fields */}
          <div className="lg:col-span-7 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold font-ui text-ink mb-1">
                  ကြော်ငြာအပ်သူ *
                </label>
                <select
                  required
                  value={advertiserId}
                  onChange={(e) => setAdvertiserId(e.target.value)}
                  className="vintage-input !py-2 text-sm"
                >
                  <option value="">-- ရွေးချယ်ပါ --</option>
                  {advertisers.map((adv) => (
                    <option key={adv.id} value={adv.id}>
                      {adv.name} {adv.phone ? `(${adv.phone})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold font-ui text-ink mb-1">
                  Package နှုန်းထား
                </label>
                <select
                  value={packageId}
                  onChange={(e) => handlePackageChange(e.target.value)}
                  className="vintage-input !py-2 text-sm"
                >
                  <option value="">စိတ်ကြိုက်ဈေးနှုန်း (Package မသုံး)</option>
                  {packages.map((pkg) => (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.label} — {formatMmk(Number(pkg.rate_per_issue))}
                      {!pkg.is_active ? ' (ပိတ်ထား)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold font-ui text-ink mb-1">
                ကြော်ငြာနေရာ (Slot) *
              </label>
              <select
                value={slotType}
                onChange={(e) => setSlotType(e.target.value as SlotType)}
                className="vintage-input !py-2 text-sm"
              >
                {SLOT_OPTIONS.map((slot) => (
                  <option key={slot} value={slot}>
                    {SLOT_LABELS[slot]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold font-ui text-ink mb-1">
                ကြော်ငြာခေါင်းစီး *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="ဥပမာ — ရွှေနဂါး လက်ဖက်ရည်ဆိုင်"
                className="vintage-input !py-2 text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold font-ui text-ink mb-1">
                ကြော်ငြာစာသား
              </label>
              <textarea
                rows={3}
                value={bodyCopy}
                onChange={(e) => setBodyCopy(e.target.value)}
                placeholder="လိပ်စာ၊ အထူးလျှော့ဈေး သို့မဟုတ် အသေးစိတ်..."
                className="vintage-input !py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold font-ui text-ink mb-1">
                  ဆက်သွယ်ရန် ခလုတ် (CTA)
                </label>
                <select
                  value={ctaType}
                  onChange={(e) => setCtaType(e.target.value as CtaType)}
                  className="vintage-input !py-2 text-sm"
                >
                  {CTA_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold font-ui text-ink mb-1">
                  ဖုန်းနံပါတ် / လင့်ခ်တန်ဖိုး
                </label>
                <input
                  type="text"
                  disabled={ctaType === 'none'}
                  value={ctaValue}
                  onChange={(e) => setCtaValue(e.target.value)}
                  placeholder={selectedCtaOption?.placeholder ?? ''}
                  className="vintage-input !py-2 text-sm"
                />
              </div>
            </div>

            {/* Image Upload (ad-media) */}
            <div className="p-3 border border-rule bg-parchment/50 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold font-ui text-ink">
                  ကြော်ငြာဓာတ်ပုံ (ad-media)
                </span>
                <div className="flex items-center gap-2">
                  <label className="vintage-btn-secondary !py-1 !px-2.5 text-xs cursor-pointer">
                    {uploading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-crimson" />
                    ) : (
                      <Upload className="w-3.5 h-3.5 text-crimson" />
                    )}
                    <span>
                      {uploading
                        ? 'တင်နေပါသည်...'
                        : imageUrl
                          ? 'ပုံပြောင်းမည်'
                          : 'ပုံရွေးတင်မည်'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      disabled={uploading}
                      onChange={(e) => void handleImageFile(e)}
                      className="hidden"
                    />
                  </label>
                  {imageUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setImageUrl(null);
                        setUploadMsg(null);
                      }}
                      className="p-1.5 border border-rule bg-parchment-light text-crimson hover:bg-crimson-soft"
                      aria-label="ပုံဖယ်မည်"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              {uploadMsg && (
                <p className="text-[11px] font-ui text-ink bg-brass-soft border border-brass px-2 py-1">
                  {uploadMsg}
                </p>
              )}
            </div>

            {/* Create-mode Credits & Payment */}
            {!isEdit && (
              <div className="p-3.5 border-2 border-ink/70 bg-parchment/70 space-y-3">
                <p className="text-xs font-bold font-ui text-crimson">
                  Issue Credit နှင့် စတင်ငွေပေးချေမှု
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold font-ui text-ink mb-1">
                      ဝယ်ယူမည့် စာစောင်အရေအတွက် *
                    </label>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      required
                      value={initialCredits}
                      onChange={(e) => handleCreditsChange(e.target.value)}
                      className="vintage-input !py-2 text-sm font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold font-ui text-ink mb-1">
                      သဘောတူငွေ စုစုပေါင်း (ကျပ်) *
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={100}
                      required
                      value={agreedTotal}
                      onChange={(e) => setAgreedTotal(e.target.value)}
                      className="vintage-input !py-2 text-sm"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-bold font-ui text-ink">
                        စတင်ပေးချေငွေ (ကျပ်)
                      </label>
                      <button
                        type="button"
                        onClick={() => setInitialPaid(agreedTotal)}
                        className="text-[10px] font-bold font-ui text-crimson underline"
                      >
                        အပြည့်ဖြည့်
                      </button>
                    </div>
                    <input
                      type="number"
                      min={0}
                      step={100}
                      required
                      value={initialPaid}
                      onChange={(e) => setInitialPaid(e.target.value)}
                      className="vintage-input !py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold font-ui text-ink mb-1">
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
                    <label className="block text-[11px] font-bold font-ui text-ink mb-1">
                      ပြေစာ / Transaction Ref
                    </label>
                    <input
                      type="text"
                      value={receiptRef}
                      onChange={(e) => setReceiptRef(e.target.value)}
                      placeholder="ဥပမာ — KP-00123"
                      className="vintage-input !py-2 text-sm"
                    />
                  </div>
                </div>

                {willBePaymentLocked && (
                  <div className="p-2.5 border border-crimson bg-crimson-soft text-crimson text-[11px] font-ui flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      ငွေအပြည့် မချေရသေးပါ (ကျန်ငွေ:{' '}
                      {formatMmk(agreedNum - paidNum)})။ ဤအတိုင်းသိမ်းပါက CMS
                      တွင် Lock ချထားမည်ဖြစ်ပြီး ငွေသွင်းပြီးမှ (သို့)
                      အောက်ပါအကြွေးခွင့်ပြုချက် ဖွင့်မှသာ CMS တွင်
                      ထည့်နိုင်ပါမည်။
                    </span>
                  </div>
                )}
              </div>
            )}

            <label className="flex items-start gap-2.5 p-3 border border-rule bg-brass-soft/60 cursor-pointer text-xs font-ui">
              <input
                type="checkbox"
                checked={allowCredit}
                onChange={(e) => setAllowCredit(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[#7A241C]"
              />
              <span>
                <strong className="text-ink">
                  အကြွေးခွင့်ပြုချက် (Allow Credit)
                </strong>
                <span className="block text-ink-muted mt-0.5">
                  လက်ရင်းဖောက်သည်ကြီးများအတွက် ငွေအပြည့်မချေရသေးသော်လည်း Credit
                  လက်ကျန်ရှိပါက CMS တွင် ထည့်သွင်းခွင့်ပြုပါမည်။
                </span>
              </span>
            </label>

            <div>
              <label className="block text-xs font-bold font-ui text-ink mb-1">
                မှတ်ချက် (Note)
              </label>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="စာချုပ်နှင့် ပတ်သက်သည့် မှတ်စု..."
                className="vintage-input !py-2 text-sm"
              />
            </div>

            {error && (
              <div className="p-3 border border-crimson bg-crimson-soft text-crimson text-xs font-ui flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Right Live Ad Preview */}
          <div className="lg:col-span-5 space-y-3">
            <div className="border border-rule bg-parchment/70 p-3">
              <p className="text-xs font-bold font-ui text-ink mb-2 pb-1.5 border-b border-rule">
                ရှေးဟောင်းကြော်ငြာ နမူနာ (Live Preview)
              </p>
              <VintageAdCard
                ad={{
                  id: 'preview',
                  contract_id: 'preview',
                  advertiser_name: selectedAdvertiserName,
                  slot_type: slotType,
                  title: title.trim() || 'ကြော်ငြာခေါင်းစီး နမူနာ',
                  body_copy: bodyCopy.trim() || 'ကြော်ငြာစာသား ဤနေရာတွင် ပေါ်ပါမည်။',
                  image_url: imageUrl,
                  cta_type: ctaType,
                  cta_value: ctaType === 'none' ? null : ctaValue.trim() || null,
                }}
                interactive={false}
              />
            </div>

            {!isEdit && (
              <div className="border border-rule bg-parchment-light p-3 text-xs font-ui space-y-1">
                <p className="font-bold text-ink">စတင်မည့် အခြေအနေ အကျဉ်းချုပ်</p>
                <p className="text-ink-muted">
                  Credit: <strong>{toMyanmarDigits(Number(initialCredits) || 0)} စောင်</strong>
                </p>
                <p className="text-ink-muted">
                  ကျသင့်ငွေ: <strong>{formatMmk(agreedNum)}</strong> • ပေးပြီး:{' '}
                  <strong>{formatMmk(paidNum)}</strong>
                </p>
                <p
                  className={`font-bold ${
                    willBePaymentLocked ? 'text-crimson' : 'text-brass'
                  }`}
                >
                  CMS: {willBePaymentLocked ? 'Lock ကျနေမည်' : 'ထည့်သွင်းနိုင်မည်'}
                </p>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={submitting || uploading}
                onClick={onClose}
                className="vintage-btn-secondary"
              >
                မလုပ်တော့ပါ
              </button>
              <button
                type="submit"
                disabled={submitting || uploading}
                className="vintage-btn-primary"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>
                  {submitting
                    ? 'သိမ်းနေပါသည်...'
                    : isEdit
                      ? 'ပြင်ဆင်မှု သိမ်းမည်'
                      : 'စာချုပ်ဖွင့်မည်'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}