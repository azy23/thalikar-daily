import type {
  ContractStatus,
  EditionStatus,
  PaymentMethod,
  SlotType,
  UserRole,
} from '../types/database';

const MYANMAR_DIGITS = ['၀', '၁', '၂', '၃', '၄', '၅', '၆', '၇', '၈', '၉'];

export function toMyanmarDigits(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => MYANMAR_DIGITS[Number(digit)] ?? digit);
}

export function formatMmk(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${safe.toLocaleString('en-US')} ကျပ်`;
}

export function formatEditionDateDisplay(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }
  const day = parsed.getDate();
  const year = parsed.getFullYear();
  const monthNames = [
    'ဇန်နဝါရီ',
    'ဖေဖော်ဝါရီ',
    'မတ်',
    'ဧပြီ',
    'မေ',
    'ဇွန်',
    'ဇူလိုင်',
    'ဩဂုတ်',
    'စက်တင်ဘာ',
    'အောက်တိုဘာ',
    'နိုဝင်ဘာ',
    'ဒီဇင်ဘာ',
  ];
  const month = monthNames[parsed.getMonth()] ?? '';
  return `${toMyanmarDigits(year)} ခုနှစ်၊ ${month}လ ${toMyanmarDigits(day)} ရက်`;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  editor: 'အယ်ဒီတာ (CMS)',
  manager: 'မန်နေဂျာ (ကြော်ငြာနှင့်ငွေစာရင်း)',
  super_admin: 'ပိုင်ရှင် / Super Admin',
};

export const SLOT_LABELS: Record<SlotType, string> = {
  ear_box: 'ခေါင်းစီးဘေး နားကပ်ကွက်',
  inline_box: 'သတင်းကြား အကွက်ကြော်ငြာ',
  full_page: 'စာမျက်နှာပြည့် ပိုစတာ',
  classified: 'အောက်ခြေ ကြော်ငြာတို',
  edition_sponsor: 'တစ်စောင်လုံး ပံ့ပိုးသူ',
};

export const EDITION_STATUS_LABELS: Record<EditionStatus, string> = {
  draft: 'မူကြမ်း (Draft)',
  published: 'ထုတ်ဝေပြီး',
  archived: 'သိမ်းဆည်းပြီး (Archive)',
};

export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  active: 'ဖွင့်ထားသည်',
  paused: 'ရပ်နားထားသည်',
  cancelled: 'ပယ်ဖျက်ပြီး',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'လက်ငင်းငွေသား',
  kpay: 'KBZPay',
  wavepay: 'WavePay',
  ayapay: 'AYAPay',
  bank_transfer: 'ဘဏ်လွှဲ',
  other: 'အခြား',
  none: 'မသတ်မှတ်',
};

export function translateAuthError(message: string): string {
  const normalized = message.toLowerCase();
  if (normalized.includes('invalid login credentials')) {
    return 'အီးမေးလ် သို့မဟုတ် စကားဝှက် မှားယွင်းနေပါသည်။';
  }
  if (normalized.includes('email not confirmed')) {
    return 'ဤအီးမေးလ်အကောင့်ကို အတည်မပြုရသေးပါ။ Supabase Users တွင် Confirm လုပ်ပေးပါ။';
  }
  if (normalized.includes('failed to fetch') || normalized.includes('network')) {
    return 'အင်တာနက်လိုင်း သို့မဟုတ် Supabase URL ချိတ်ဆက်မှုကို ပြန်လည်စစ်ဆေးပါ။';
  }
  if (normalized.includes('too many requests')) {
    return 'ကြိုးစားမှု အကြိမ်များလွန်းသဖြင့် ခဏစောင့်ပြီးမှ ပြန်ဝင်ပါ။';
  }
  return message;
}