import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import {
  base64ToImageFile,
  generateAiCartoonImage,
  generateAiText,
} from '../../lib/aiAssistant';
import type {
  AiImageStyle,
  AiWriteAction,
  AiWriteResult,
} from '../../lib/aiAssistant';
import { uploadArticleImage } from '../../lib/mediaUpload';
import type { Article } from '../../types/database';

interface AiAssistantPanelProps {
  article: Article;
  editionId: string;
  onApplyText: (patch: Partial<Article>) => void;
  onImageSaved: (imageUrl: string | null) => Promise<void>;
  onUploadNotice: (notice: { type: 'ok' | 'err'; text: string }) => void;
}

const WRITE_ACTION_OPTIONS: Array<{
  value: AiWriteAction;
  label: string;
  hint: string;
}> = [
  {
    value: 'draft',
    label: 'မူကြမ်းအသစ် ရေးမည်',
    hint: 'အချက်အလက်အတို ရိုက်ထည့်လျှင် ခေါင်းစီး၊ အနှစ်ချုပ်နှင့် စာကိုယ် ရေးပေးပါမည်။',
  },
  {
    value: 'polish',
    label: 'စာလုံးပေါင်း / အရေးအသား ချောမည်',
    hint: 'လက်ရှိ ရိုက်ပြီးသား စာသားများကို မြန်မာသတင်းစာဟန် ပြန်ချောပေးပါမည်။',
  },
  {
    value: 'shorten',
    label: 'အတိုချုံ့မည်',
    hint: 'လက်ရှိ သတင်းကို ဖုန်းပေါ်ဖတ်ရလွယ်အောင် အတိုချုံ့ပေးပါမည်။',
  },
  {
    value: 'cartoon_caption',
    label: 'ကာတွန်း ဇာတ်ကွက် + Caption',
    hint: 'ဟာသ/သရော် ဇာတ်ကွက်၊ Caption နှင့် ပုံဆွဲရန် အင်္ဂလိပ် Prompt ထုတ်ပေးပါမည်။',
  },
  {
    value: 'quote',
    label: 'စကားပုံ / သုတ အကြံပြုမည်',
    hint: 'ခေါင်းစဉ်ပေးလိုက်လျှင် မှတ်သားဖွယ် စကားစုနှင့် အမှာစကား ရေးပေးပါမည်။',
  },
];

const IMAGE_STYLE_OPTIONS: Array<{
  value: AiImageStyle;
  label: string;
}> = [
  { value: 'editorial_cartoon', label: 'သတင်းစာ မင်ခြစ်ကာတွန်း' },
  { value: 'vintage_sketch', label: 'ခဲခြစ်/မင်ခြစ် သရုပ်ဖော်' },
  { value: 'woodcut', label: 'သစ်ထွင်းပုံနှိပ် စတိုင်' },
];

function getInitialAction(layoutType: Article['layout_type']): AiWriteAction {
  if (layoutType === 'cartoon') return 'cartoon_caption';
  if (layoutType === 'quote') return 'quote';
  return 'draft';
}

export function AiAssistantPanel({
  article,
  editionId,
  onApplyText,
  onImageSaved,
  onUploadNotice,
}: AiAssistantPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<'write' | 'image'>('write');

  // Text generation state
  const [writeAction, setWriteAction] = useState<AiWriteAction>(() =>
    getInitialAction(article.layout_type),
  );
  const [notes, setNotes] = useState('');
  const [generatingText, setGeneratingText] = useState(false);
  const [textResult, setTextResult] = useState<AiWriteResult | null>(null);
  const [textNotice, setTextNotice] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Image generation state
  const [imageStyle, setImageStyle] =
    useState<AiImageStyle>('editorial_cartoon');
  const [imagePrompt, setImagePrompt] = useState('');
  const [generatingImage, setGeneratingImage] = useState(false);
  const [imageNotice, setImageNotice] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const selectedActionMeta =
    WRITE_ACTION_OPTIONS.find((opt) => opt.value === writeAction) ??
    WRITE_ACTION_OPTIONS[0];

  const handleGenerateText = async () => {
    setGeneratingText(true);
    setTextNotice(null);
    try {
      const result = await generateAiText({
        action: writeAction,
        notes: notes.trim(),
        layoutType: article.layout_type,
        currentHeadline: article.headline ?? '',
        currentSubheadline: article.subheadline ?? '',
        currentBody: article.body ?? '',
      });
      setTextResult(result);
      if (result.suggested_image_prompt && !imagePrompt.trim()) {
        setImagePrompt(result.suggested_image_prompt);
      }
      setTextNotice({
        type: 'ok',
        text: 'AI မူကြမ်း ထွက်လာပါပြီ — အောက်တွင် စစ်ဆေးပြီး 「အကွက်ထဲ ထည့်သုံးမည်」 ကို နှိပ်ပါ။',
      });
    } catch (err: unknown) {
      setTextNotice({
        type: 'err',
        text:
          err instanceof Error ? err.message : 'AI စာသား ဖန်တီး၍မရပါ။',
      });
    } finally {
      setGeneratingText(false);
    }
  };

  const handleApplyText = () => {
    if (!textResult) return;
    const patch: Partial<Article> = {};
    if (textResult.headline.trim()) {
      patch.headline = textResult.headline.trim();
    }
    if (textResult.subheadline.trim()) {
      patch.subheadline = textResult.subheadline.trim();
    }
    if (textResult.body.trim()) {
      patch.body = textResult.body.trim();
    }
    if (textResult.image_caption.trim()) {
      patch.image_caption = textResult.image_caption.trim();
    }

    if (Object.keys(patch).length > 0) {
      onApplyText(patch);
    }
    if (textResult.suggested_image_prompt.trim()) {
      setImagePrompt(textResult.suggested_image_prompt.trim());
    }
    setTextResult(null);
    setTextNotice({
      type: 'ok',
      text: 'အကွက်ထဲ ထည့်ပြီးပါပြီ — ပြန်စစ်ဆေးပြီး 「ပြင်ဆင်မှု သိမ်းမည်」 ကို နှိပ်ပါ။',
    });
  };

  const handleGenerateImage = async () => {
    const promptToUse = imagePrompt.trim();
    if (!promptToUse) {
      setImageNotice({
        type: 'err',
        text: 'ဆွဲလိုသည့် ကာတွန်း / သရုပ်ဖော်ပုံ အကြောင်းအရာကို ရိုက်ထည့်ပေးပါ။',
      });
      return;
    }

    setGeneratingImage(true);
    setImageNotice(null);
    try {
      const generated = await generateAiCartoonImage({
        prompt: promptToUse,
        style: imageStyle,
      });
      const file = base64ToImageFile(
        generated.imageBase64,
        generated.mimeType,
        'ai-cartoon',
      );
      const uploaded = await uploadArticleImage(file, editionId);
      await onImageSaved(uploaded.publicUrl);

      const message = `AI ပုံဆွဲပြီး Storage ထဲ သိမ်းပြီးပါပြီ (~${uploaded.sizeKb} KB)${
        generated.translatedFromMyanmar
          ? ' — မြန်မာ prompt ကို အင်္ဂလိပ်သို့ အလိုအလျောက် ပြောင်းဆွဲထားပါသည်။'
          : ''
      }`;
      setImageNotice({ type: 'ok', text: message });
      onUploadNotice({ type: 'ok', text: message });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'AI ပုံဖန်တီး၍မရပါ။';
      setImageNotice({ type: 'err', text: message });
    } finally {
      setGeneratingImage(false);
    }
  };

  return (
    <div className="border border-brass/70 bg-brass-soft/45 font-ui">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-brass-soft/75 transition-colors"
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink">
          <Sparkles className="w-3.5 h-3.5 text-crimson shrink-0" />
          <span>AI အကူအညီ (စာရေး / ကာတွန်းပုံ — Free)</span>
        </span>
        {isOpen ? (
          <ChevronUp className="w-4 h-4 text-ink-muted shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-ink-muted shrink-0" />
        )}
      </button>

      {isOpen && (
        <div className="px-3 pb-3 pt-2 border-t border-brass/40 space-y-3 bg-parchment-light/85">
          {/* Mode Switch Tabs */}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setMode('write')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold border ${
                mode === 'write'
                  ? 'bg-ink text-parchment-light border-ink'
                  : 'bg-parchment text-ink-muted border-rule hover:border-ink'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>AI စာရေး / ပြင်ဆင် (OpenRouter)</span>
            </button>

            <button
              type="button"
              onClick={() => setMode('image')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold border ${
                mode === 'image'
                  ? 'bg-ink text-parchment-light border-ink'
                  : 'bg-parchment text-ink-muted border-rule hover:border-ink'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>AI ကာတွန်း / သရုပ်ဖော်ပုံ (Cloudflare)</span>
            </button>
          </div>

          {mode === 'write' ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap gap-1.5">
                {WRITE_ACTION_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setWriteAction(opt.value)}
                    className={`px-2 py-1 text-[11px] font-bold border ${
                      writeAction === opt.value
                        ? 'bg-crimson text-parchment-light border-crimson-dark'
                        : 'bg-parchment text-ink border-rule hover:border-ink'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <p className="text-[11px] text-ink-muted">
                {selectedActionMeta.hint}
              </p>

              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  writeAction === 'polish' || writeAction === 'shorten'
                    ? 'ထပ်မံ မှာကြားချင်တာ ရှိရင် ရိုက်ထည့်ပါ (အလွတ်ထားရင် လက်ရှိစာသားများကို တိုက်ရိုက် ပြင်ပေးပါမည်)...'
                    : 'ဥပမာ — မန္တလေး လက်ဖက်ရည်ဆိုင်မှာ ဈေးနှုန်းတက်တဲ့အကြောင်း စကားပြောနေကြတဲ့ ဟာသကာတွန်း / သို့မဟုတ် သတင်းအချက်အလက်အတိုများ...'
                }
                className="vintage-input !py-2 text-xs leading-relaxed"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] text-ink-faint">
                  သတိပြုရန် — ရက်စွဲ၊ ဂဏန်းနှင့် နာမည်များကို ထုတ်ဝေမီ အယ်ဒီတာမှ ပြန်စစ်ပါ။
                </span>
                <button
                  type="button"
                  disabled={generatingText}
                  onClick={() => void handleGenerateText()}
                  className="vintage-btn-primary !py-1.5 !px-3 text-xs"
                >
                  {generatingText ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {generatingText ? 'AI ရေးနေပါသည်...' : 'AI ဖြင့် ရေးပေးမည်'}
                  </span>
                </button>
              </div>

              {textNotice && (
                <div
                  className={`p-2.5 border text-[11px] flex items-start gap-2 ${
                    textNotice.type === 'ok'
                      ? 'border-brass bg-brass-soft text-ink'
                      : 'border-crimson bg-crimson-soft text-crimson'
                  }`}
                >
                  {textNotice.type === 'ok' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-brass shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-crimson shrink-0 mt-0.5" />
                  )}
                  <span>{textNotice.text}</span>
                </div>
              )}

              {textResult && (
                <div className="border border-ink/40 bg-parchment/80 p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-rule">
                    <span className="font-bold text-ink">AI မူကြမ်း အကြိုကြည့်ရှုချက်</span>
                    <button
                      type="button"
                      onClick={() => setTextResult(null)}
                      className="text-ink-faint hover:text-ink"
                      aria-label="ပယ်ဖျက်မည်"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {textResult.headline && (
                    <div>
                      <span className="text-[10px] font-bold text-ink-muted">
                        ခေါင်းစီး:
                      </span>
                      <p className="font-bold text-ink mt-0.5">
                        {textResult.headline}
                      </p>
                    </div>
                  )}

                  {textResult.subheadline && (
                    <div>
                      <span className="text-[10px] font-bold text-ink-muted">
                        ခေါင်းစီးငယ်:
                      </span>
                      <p className="text-ink mt-0.5">{textResult.subheadline}</p>
                    </div>
                  )}

                  {textResult.body && (
                    <div>
                      <span className="text-[10px] font-bold text-ink-muted">
                        စာကိုယ်:
                      </span>
                      <p className="text-ink mt-0.5 whitespace-pre-wrap leading-relaxed">
                        {textResult.body}
                      </p>
                    </div>
                  )}

                  {textResult.image_caption && (
                    <div>
                      <span className="text-[10px] font-bold text-ink-muted">
                        ပုံစာတန်း (Caption):
                      </span>
                      <p className="text-ink mt-0.5">
                        {textResult.image_caption}
                      </p>
                    </div>
                  )}

                  {textResult.suggested_image_prompt && (
                    <div className="p-2 border border-rule bg-parchment-light">
                      <span className="text-[10px] font-bold text-crimson">
                        ကာတွန်းပုံဆွဲရန် အကြံပြု Prompt (Image tab ထဲ အလိုအလျောက် ဖြည့်ထားသည်):
                      </span>
                      <p className="text-[11px] text-ink-muted mt-0.5">
                        {textResult.suggested_image_prompt}
                      </p>
                    </div>
                  )}

                  <div className="pt-2 flex flex-wrap justify-end gap-2 border-t border-rule">
                    {textResult.suggested_image_prompt && (
                      <button
                        type="button"
                        onClick={() => {
                          setImagePrompt(textResult.suggested_image_prompt);
                          setMode('image');
                        }}
                        className="vintage-btn-secondary !py-1 !px-2.5 text-[11px]"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-crimson" />
                        <span>ဒီ Prompt နဲ့ ပုံဆွဲရန် သွားမည်</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleApplyText}
                      className="vintage-btn-primary !py-1 !px-3 text-[11px]"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>အကွက်ထဲ ထည့်သုံးမည်</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] font-bold text-ink mb-1">
                  ပုံစတိုင် ရွေးချယ်ရန်
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {IMAGE_STYLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setImageStyle(opt.value)}
                      className={`px-2 py-1 text-[11px] font-bold border ${
                        imageStyle === opt.value
                          ? 'bg-crimson text-parchment-light border-crimson-dark'
                          : 'bg-parchment text-ink border-rule hover:border-ink'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-ink mb-1">
                  ပုံထဲတွင် ပါဝင်စေလိုသည့် မြင်ကွင်း (မြန်မာလို သို့မဟုတ် အင်္ဂလိပ်လို)
                </label>
                <textarea
                  rows={3}
                  value={imagePrompt}
                  onChange={(e) => setImagePrompt(e.target.value)}
                  placeholder="ဥပမာ — မန္တလေး လက်ဖက်ရည်ဆိုင်မှာ ဦးလေးနှစ်ယောက် လက်ဖက်ရည်သောက်ရင်း အံ့ဩနေပုံ (သို့မဟုတ် AI စာရေး tab မှ ထွက်လာသော English Prompt)..."
                  className="vintage-input !py-2 text-xs leading-relaxed"
                />
                <p className="text-[10px] text-ink-faint mt-1">
                  ပုံထဲ မြန်မာစာလုံး မပျက်စေရန် စာသား/စကားပြောပူဖောင်း မပါအောင်
                  ဆွဲပေးထားပါသည်။ ပြက်လုံး/စကားပြောကို ပုံစာတန်း (Caption) ထဲ ထည့်ပါ။
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={generatingImage}
                  onClick={() => void handleGenerateImage()}
                  className="vintage-btn-primary !py-1.5 !px-3.5 text-xs"
                >
                  {generatingImage ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {generatingImage
                      ? 'ပုံဆွဲပြီး တင်နေပါသည် (၁၀–၂၅ စက္ကန့်)...'
                      : 'AI ပုံ ဆွဲမည်'}
                  </span>
                </button>
              </div>

              {imageNotice && (
                <div
                  className={`p-2.5 border text-[11px] flex items-start gap-2 ${
                    imageNotice.type === 'ok'
                      ? 'border-brass bg-brass-soft text-ink'
                      : 'border-crimson bg-crimson-soft text-crimson'
                  }`}
                >
                  {imageNotice.type === 'ok' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-brass shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-crimson shrink-0 mt-0.5" />
                  )}
                  <span>{imageNotice.text}</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}