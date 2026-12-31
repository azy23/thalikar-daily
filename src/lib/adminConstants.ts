import type {
  AdContract,
  CtaType,
  PaymentActionType,
  PaymentMethod,
  SlotType,
} from '../types/database';

export const SLOT_OPTIONS: SlotType[] = [
  'ear_box',
  'inline_box',
  'full_page',
  'classified',
  'edition_sponsor',
];

export const CTA_TYPE_OPTIONS: Array<{ value: CtaType; label: string; placeholder: string }> = [
  { value: 'none', label: 'ခလုတ်မထည့်ပါ', placeholder: '' },
  { value: 'tel', label: 'ဖုန်းခေါ်ဆိုရန် (tel:)', placeholder: '09123456789' },
  { value: 'viber', label: 'Viber ဆက်သွယ်ရန်', placeholder: '+959123456789' },
  { value: 'url', label: 'ဝဘ်ဆိုက် / Facebook လင့်ခ်', placeholder: 'https://example.com' },
  { value: 'map', label: 'Google Maps လင့်ခ်', placeholder: 'https://maps.google.com/...' },
];

export const ACTIVE_PAYMENT_METHODS: PaymentMethod[] = [
  'cash',
  'kpay',
  'wavepay',
  'ayapay',
  'bank_transfer',
  'other',
];

export const PAYMENT_ACTION_LABELS: Record<PaymentActionType, string> = {
  initial: 'စတင်စာချုပ်',
  extension: 'သက်တမ်းတိုး (+Credit)',
  bonus_credit: 'အခမဲ့ Bonus Credit',
  payment_only: 'ငွေသွင်းမှတ်တမ်း',
  credit_revoke: 'Credit ပြန်နှုတ်',
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  publish_edition: 'စာစောင်ထုတ်ဝေ',
  archive_edition: 'Archive သိမ်းဆည်း',
  create_ad_contract: 'ကြော်ငြာစာချုပ်ဖွင့်',
  extend_ad_credits: 'Credit သက်တမ်းတိုး',
  record_ad_payment: 'ငွေသွင်းမှတ်တမ်း',
  revoke_ad_credits: 'Credit ပြန်နှုတ်',
};

export interface ContractLockState {
  paymentOk: boolean;
  balanceDue: number;
  reservedInDrafts: number;
  availableToPlace: number;
  isLocked: boolean;
  lockReason: string | null;
  isExpiringSoon: boolean;
}

/**
 * Mirrors public.get_cms_ad_picker() PostgreSQL logic so /admin displays
 * the exact same Lock/Unlock state that /cms enforces.
 */
export function evaluateContractLock(
  contract: AdContract,
  reservedInDrafts: number,
): ContractLockState {
  const agreed = Number(contract.agreed_total) || 0;
  const paid = Number(contract.paid_total) || 0;
  const balanceDue = Math.max(agreed - paid, 0);
  const paymentOk = paid >= agreed || contract.allow_credit;
  const availableToPlace = Math.max(
    contract.credits_remaining - reservedInDrafts,
    0,
  );

  let lockReason: string | null = null;
  if (contract.status === 'paused') {
    lockReason = 'ရပ်နားထားသည် — ပြန်ဖွင့်မှ CMS တွင် ထည့်နိုင်မည်';
  } else if (contract.status === 'cancelled') {
    lockReason = 'ပယ်ဖျက်ပြီး ကြော်ငြာ';
  } else if (!paymentOk) {
    lockReason = 'ငွေအပြည့် မချေရသေးပါ — ငွေသွင်းပါ သို့မဟုတ် အကြွေးခွင့်ပြုပါ';
  } else if (contract.credits_remaining <= 0) {
    lockReason = 'စာစောင်လက်ကျန် ကုန်ပြီး — +Credit ထပ်တိုးပါ';
  } else if (availableToPlace <= 0) {
    lockReason = 'လက်ကျန်ကို Draft စာစောင်များတွင် ကြိုသုံးထားသည်';
  }

  const isLocked = lockReason !== null;
  const isExpiringSoon =
    contract.status === 'active' &&
    contract.credits_remaining > 0 &&
    contract.credits_remaining <= 2;

  return {
    paymentOk,
    balanceDue,
    reservedInDrafts,
    availableToPlace,
    isLocked,
    lockReason,
    isExpiringSoon,
  };
}