import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { AlertTriangle, Copy, Loader2, Plus, RotateCcw, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { toMyanmarDigits } from '../../lib/formatters';
import { formatMyanmarEraDate } from '../../lib/myanmarDate';
import { addDaysIso, getLocalTodayIso } from '../../lib/newspaperConstants';
import type { Article, Edition } from '../../types/database';

interface NewEditionModalProps {
  open: boolean;
  latestEdition: Edition | null;
  recentEditions: Edition[];
  onClose: () => void;
  onCreated: (edition: Edition, warning?: string) => void;
}

export function NewEditionModal({
  open,
  latestEdition,
  recentEditions,
  onClose,
  onCreated,
}: NewEditionModalProps) {
  const { user } = useAuth();
  const [editionDate, setEditionDate] = useState(getLocalTodayIso());
  const [volumeNo, setVolumeNo] = useState('1');
  const [issueNo, setIssueNo] = useState('1');
  const [myanmarEraDate, setMyanmarEraDate] = useState('');
  const [weatherNote, setWeatherNote] = useState('');
  const [editorNote, setEditorNote] = useState('');
  const [cloneFromId, setCloneFromId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const defaultDate = latestEdition
      ? addDaysIso(latestEdition.edition_date, 1)
      : getLocalTodayIso();
    setEditionDate(defaultDate);
    setVolumeNo(String(latestEdition?.volume_no ?? 1));
    setIssueNo(String((latestEdition?.issue_no ?? 0) + 1));
    setMyanmarEraDate(formatMyanmarEraDate(defaultDate));
    setWeatherNote(latestEdition?.weather_note ?? '');
    setEditorNote('');
    setCloneFromId('');
    setError(null);
  }, [open, latestEdition]);

  if (!open) return null;

  const handleEditionDateChange = (nextDate: string) => {
    setEditionDate(nextDate);
    if (!nextDate) {
      setMyanmarEraDate('');
      return;
    }
    const autoMyanmarDate = formatMyanmarEraDate(nextDate);
    if (autoMyanmarDate) {
      setMyanmarEraDate(autoMyanmarDate);
    }
  };

  const handleRecalculateMyanmarDate = () => {
    if (!editionDate) return;
    const autoMyanmarDate = formatMyanmarEraDate(editionDate);
    if (autoMyanmarDate) {
      setMyanmarEraDate(autoMyanmarDate);
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!supabase) return;

    const parsedVolume = Number(volumeNo);
    const parsedIssue = Number(issueNo);

    if (!editionDate) {
      setError('ထုတ်ဝေမည့် ရက်စွဲ ရွေးချယ်ပေးပါ။');
      return;
    }
    if (!Number.isInteger(parsedVolume) || parsedVolume < 1) {
      setError('အတွဲနံပါတ်သည် ၁ နှင့်အထက် ကိန်းပြည့်ဖြစ်ရပါမည်။');
      return;
    }
    if (!Number.isInteger(parsedIssue) || parsedIssue < 1) {
      setError('အမှတ်စဉ်သည် ၁ နှင့်အထက် ကိန်းပြည့်ဖြစ်ရပါမည်။');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const { data: inserted, error: insertError } = await supabase
        .from('editions')
        .insert({
          edition_date: editionDate,
          volume_no: parsedVolume,
          issue_no: parsedIssue,
          myanmar_era_date: myanmarEraDate.trim() || null,
          weather_note: weatherNote.trim() || null,
          editor_note: editorNote.trim() || null,
          status: 'draft',
          created_by: user?.id ?? null,
        })
        .select('*')
        .single();

      if (insertError) {
        const lower = insertError.message.toLowerCase();
        if (lower.includes('edition_date') || insertError.code === '23505') {
          if (lower.includes('issue_no')) {
            throw new Error(
              `အမှတ် (${toMyanmarDigits(parsedIssue)}) သည် ရှိပြီးသား ဖြစ်ပါသည်။ အခြားနံပါတ် ပြောင်းထည့်ပါ။`,
            );
          }
          if (lower.includes('edition_date')) {
            throw new Error(
              `${editionDate} ရက်စွဲဖြင့် စာစောင်တစ်ခု ရှိပြီးသား ဖြစ်ပါသည်။`,
            );
          }
          throw new Error('ရက်စွဲ သို့မဟုတ် အမှတ်စဉ် ထပ်နေပါသည်။');
        }
        throw new Error(insertError.message);
      }

      const createdEdition = inserted as Edition;
      let warning: string | undefined;

      if (cloneFromId) {
        const { data: sourceArticles, error: readErr } = await supabase
          .from('articles')
          .select(
            'section, layout_type, sort_order, headline, subheadline, body, image_url, image_caption, image_filter, is_breaking',
          )
          .eq('edition_id', cloneFromId)
          .order('sort_order', { ascending: true });

        if (readErr) {
          warning = `စာစောင်အသစ် ဖန်တီးပြီးပါပြီ၊ သို့သော် ယခင်သတင်းများ ကူးယူမရပါ (${readErr.message})။`;
        } else if (sourceArticles && sourceArticles.length > 0) {
          const clonedRows = (
            sourceArticles as Array<
              Pick<
                Article,
                | 'section'
                | 'layout_type'
                | 'sort_order'
                | 'headline'
                | 'subheadline'
                | 'body'
                | 'image_url'
                | 'image_caption'
                | 'image_filter'
                | 'is_breaking'
              >
            >
          ).map((a, idx) => ({
            edition_id: createdEdition.id,
            section: a.section,
            layout_type: a.layout_type,
            sort_order: idx,
            headline: a.headline,
            subheadline: a.subheadline,
            body: a.body,
            image_url: a.image_url,
            image_caption: a.image_caption,
            image_filter: a.image_filter,
            is_breaking: a.is_breaking,
          }));

          const { error: cloneErr } = await supabase
            .from('articles')
            .insert(clonedRows);
          if (cloneErr) {
            warning = `စာစောင်အသစ် ဖန်တီးပြီးပါပြီ၊ သို့သော် သတင်းများ ကူးယူမရပါ (${cloneErr.message})။`;
          }
        }
      }

      onCreated(createdEdition, warning);
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'စာစောင်အသစ် ဖန်တီး၍မရပါ။',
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
      aria-labelledby="new-edition-title"
    >
      <div className="paper-sheet w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
        <div className="flex items-start justify-between gap-3 pb-3 border-b-2 border-ink">
          <div>
            <h2 id="new-edition-title" className="text-xl font-bold text-ink">
              စာစောင်အသစ် (Draft) ဖန်တီးမည်
            </h2>
            <p className="text-xs font-ui text-ink-muted mt-0.5">
              အချက်အလက်များ စစ်ဆေးပြီးမှသာ Manual Publish လုပ်ပါမည်။
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-1 text-ink-faint hover:text-ink"
            aria-label="ပိတ်မည်"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
              <label className="block text-xs font-bold font-ui text-ink mb-1">
                ထုတ်ဝေမည့် ရက်စွဲ *
              </label>
              <input
                type="date"
                required
                value={editionDate}
                onChange={(e) => handleEditionDateChange(e.target.value)}
                className="vintage-input !py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold font-ui text-ink mb-1">
                အတွဲ (Volume) *
              </label>
              <input
                type="number"
                min={1}
                required
                value={volumeNo}
                onChange={(e) => setVolumeNo(e.target.value)}
                className="vintage-input !py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold font-ui text-ink mb-1">
                အမှတ်စဉ် (Issue) *
              </label>
              <input
                type="number"
                min={1}
                required
                value={issueNo}
                onChange={(e) => setIssueNo(e.target.value)}
                className="vintage-input !py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-bold font-ui text-ink">
                မြန်မာသက္ကရာဇ် ရက်စွဲ (အလိုအလျောက် / ပြင်ဆင်နိုင်)
              </label>
              <button
                type="button"
                onClick={handleRecalculateMyanmarDate}
                disabled={!editionDate}
                className="inline-flex items-center gap-1 text-[11px] font-bold font-ui text-crimson hover:underline disabled:opacity-40"
              >
                <RotateCcw className="w-3 h-3" />
                <span>ပြန်တွက်</span>
              </button>
            </div>
            <input
              type="text"
              value={myanmarEraDate}
              onChange={(e) => setMyanmarEraDate(e.target.value)}
              placeholder="ဥပမာ — ၁၃၈၈ ခုနှစ်၊ နတ်တော်လဆုတ် ၇ ရက်၊ ကြာသပတေးနေ့"
              className="vintage-input !py-2 text-sm"
            />
            <p className="text-[11px] font-ui text-ink-faint mt-1">
              အင်္ဂလိပ်ရက်စွဲ ရွေးလိုက်တာနဲ့ အလိုအလျောက် တွက်ထည့်ပေးပါသည်။ လိုအပ်ပါက
              ကိုယ်တိုင် ပြင်ဆင်ရေးနိုင်ပါသည်။
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold font-ui text-ink mb-1">
              မိုးလေဝသ / ခေါင်းစီးမှတ်စု
            </label>
            <input
              type="text"
              value={weatherNote}
              onChange={(e) => setWeatherNote(e.target.value)}
              placeholder="ဥပမာ — မန္တလေး: နေသာ၊ ၂၇°C"
              className="vintage-input !py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold font-ui text-ink mb-1">
              အယ်ဒီတာ့ မှတ်ချက် (အောက်ခြေ)
            </label>
            <textarea
              rows={2}
              value={editorNote}
              onChange={(e) => setEditorNote(e.target.value)}
              placeholder="မနက်ခင်း နှုတ်ခွန်းဆက် သို့မဟုတ် အမှာစကား..."
              className="vintage-input !py-2 text-sm"
            />
          </div>

          {recentEditions.length > 0 && (
            <div className="p-3 border border-rule bg-parchment/70">
              <label className="flex items-center gap-1.5 text-xs font-bold font-ui text-ink mb-1.5">
                <Copy className="w-3.5 h-3.5 text-crimson" />
                <span>ယခင်စာစောင်မှ သတင်းများ Template အဖြစ် ကူးယူမည်လား?</span>
              </label>
              <select
                value={cloneFromId}
                onChange={(e) => setCloneFromId(e.target.value)}
                className="vintage-input !py-2 text-sm"
              >
                <option value="">မကူးယူဘဲ စာစောင်အလွတ် စတင်မည်</option>
                {recentEditions.map((ed) => (
                  <option key={ed.id} value={ed.id}>
                    အတွဲ ({toMyanmarDigits(ed.volume_no)}) • အမှတ် (
                    {toMyanmarDigits(ed.issue_no)}) — {ed.edition_date}
                  </option>
                ))}
              </select>
              <p className="text-[11px] font-ui text-ink-faint mt-1.5">
                မှတ်ချက် — ကြော်ငြာများကို Issue Credit မှားမနှုတ်မိစေရန် အလိုအလျောက်
                မကူးယူပါ။ စာစောင်ဖန်တီးပြီးမှ 「ကြော်ငြာများ」 tab မှ ရွေးထည့်ပါ။
              </p>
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
              onClick={onClose}
              disabled={submitting}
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
              <span>{submitting ? 'ဖန်တီးနေပါသည်...' : 'Draft ဖန်တီးမည်'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}