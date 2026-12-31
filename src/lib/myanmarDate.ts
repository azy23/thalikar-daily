import { Mycal } from 'mycal';

interface FormatMyanmarDateOptions {
  /** Include Myanmar weekday name at the end (e.g. "ကြာသပတေးနေ့") */
  includeWeekday?: boolean;
  /** 'short' => "လဆုတ်" | 'full' => "လပြည့်ကျော်" */
  waningStyle?: 'short' | 'full';
}

/**
 * Convert an ISO date string (YYYY-MM-DD) into formatted Myanmar era date text.
 * Uses mycal properties: year.my, month.my, day.mp, day.fd, and weekday.my.
 */
export function formatMyanmarEraDate(
  isoDate: string,
  options: FormatMyanmarDateOptions = {},
): string {
  const { includeWeekday = true, waningStyle = 'short' } = options;
  const trimmed = isoDate.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return '';

  try {
    const cal = new Mycal(trimmed);
    const yearMy = cal.year.my.trim();
    const monthMy = cal.month.my.trim();
    const mpEn = cal.day.mp.en.trim().toLowerCase();
    const mpMy = cal.day.mp.my.trim();
    const fdMy = cal.day.fd.my.trim();

    let dayPart = '';
    if (mpEn === 'full moon' || mpMy === 'လပြည့်') {
      dayPart = `${monthMy}လပြည့်`;
    } else if (mpEn === 'new moon' || mpMy === 'လကွယ်') {
      dayPart = `${monthMy}လကွယ်`;
    } else if (mpEn === 'waning' || mpMy === 'လပြည့်ကျော်') {
      const phaseLabel = waningStyle === 'short' ? 'လဆုတ်' : 'လပြည့်ကျော်';
      dayPart = `${monthMy}${phaseLabel} ${fdMy} ရက်`;
    } else {
      dayPart = `${monthMy}${mpMy} ${fdMy} ရက်`;
    }

    const baseText = `${yearMy} ခုနှစ်၊ ${dayPart}`;
    if (!includeWeekday) return baseText;

    const rawWeekday = cal.weekday.my.trim();
    if (!rawWeekday) return baseText;
    const weekdayText = rawWeekday.endsWith('နေ့')
      ? rawWeekday
      : `${rawWeekday}နေ့`;

    return `${baseText}၊ ${weekdayText}`;
  } catch {
    return '';
  }
}