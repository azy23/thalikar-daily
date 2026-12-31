import type {
  ArticleLayoutType,
  CtaType,
  ImageFilterType,
} from '../types/database';

export const LAYOUT_LABELS: Record<ArticleLayoutType, string> = {
  hero: 'ခေါင်းကြီးသတင်း',
  standard: 'သာမန်သတင်း',
  notice: 'အသိပေးကြေညာချက်',
  cartoon: 'ကာတွန်း / ဓာတ်ပုံ',
  quote: 'စကားပုံ / သုတကွက်',
};

export const LAYOUT_DESCRIPTIONS: Record<ArticleLayoutType, string> = {
  hero: 'မျက်နှာဖုံး ထိပ်ဆုံးတွင် ထင်ရှားစွာ ပြသမည့် အဓိကသတင်း',
  standard: 'နေ့စဉ် သတင်းတို/ရှည်များ',
  notice: 'ဘောင်ကွက်ဖြင့် သီးသန့်ဖော်ပြမည့် အကြောင်းကြားစာ',
  cartoon: 'ဓာတ်ပုံ သို့မဟုတ် ကာတွန်းပုံနှင့် စာတန်းအတို',
  quote: 'နေ့စဉ် မှတ်သားဖွယ် စကားပုံနှင့် ဆိုရိုးစကား',
};

export const SECTION_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'general', label: 'အထွေထွေ' },
  { value: 'local', label: 'ဒေသန္တရ' },
  { value: 'business', label: 'စီးပွားရေး / ဈေးကွက်' },
  { value: 'community', label: 'လူမှုရေး / ရပ်ရွာ' },
  { value: 'culture', label: 'ယဉ်ကျေးမှု / သုတ' },
  { value: 'weather', label: 'မိုးလေဝသ' },
  { value: 'cartoon', label: 'ကာတွန်း / ရသ' },
  { value: 'announcement', label: 'အကြောင်းကြားစာ' },
];

export const SECTION_LABELS: Record<string, string> = SECTION_OPTIONS.reduce(
  (acc, item) => {
    acc[item.value] = item.label;
    return acc;
  },
  {} as Record<string, string>,
);

export const IMAGE_FILTER_LABELS: Record<ImageFilterType, string> = {
  sepia_bw: 'ရှေးဟောင်း အဖြူအမဲ / Sepia',
  halftone: 'ပုံနှိပ် Contrast မြင့် (Halftone)',
  original: 'မူရင်းအရောင်',
};

export const IMAGE_FILTER_CLASS: Record<ImageFilterType, string> = {
  original: 'img-filter-original',
  sepia_bw: 'img-filter-sepia-bw',
  halftone: 'img-filter-halftone',
};

export const CTA_LABELS: Record<CtaType, string> = {
  none: '',
  tel: 'ဖုန်းခေါ်ဆိုရန်',
  viber: 'Viber မှ ဆက်သွယ်ရန်',
  url: 'ဝဘ်ဆိုက် ကြည့်ရန်',
  map: 'မြေပုံ လမ်းညွှန်',
};

export function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return getLocalTodayIso();
  }
  const date = new Date(parts[0], parts[1] - 1, parts[2] + days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateTimeShort(isoString: string | null): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString('en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function buildSafeAdHref(
  ctaType: CtaType,
  ctaValue: string | null,
): string | null {
  const raw = (ctaValue ?? '').trim();
  if (!raw || ctaType === 'none') return null;

  if (ctaType === 'tel') {
    const cleaned = raw.replace(/[^0-9+]/g, '');
    return cleaned ? `tel:${cleaned}` : null;
  }

  if (ctaType === 'viber') {
    const cleaned = raw.replace(/[^0-9+]/g, '');
    if (!cleaned) return null;
    return `viber://chat?number=${encodeURIComponent(cleaned)}`;
  }

  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}