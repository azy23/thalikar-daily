import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Save,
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
  AiAspectRatio,
  AiImageResult,
  AiImageStyle,
  AiModelPreset,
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
    hint: 'စိတ်ကူးယဉ် သတင်းမထွက်စေရန် အချက်အလက်အတို ၂–၃ ချက် (ဘယ်သူ/ဘယ်နေရာ/ဘယ်အချိန်/ဘာဖြစ်ပျက်) အနည်းဆုံး ၁၅ လုံး ထည့်ပေးပါ။',
  },
  {
    value: 'headlines',
    label: 'ခေါင်းစီး ၃ မျိုး',
    hint: 'လက်ရှိ သတင်း သို့မဟုတ် မှတ်စုပေါ်မူတည်ပြီး ဆွဲဆောင်မှုရှိသည့် မြန်မာခေါင်းစီး ၃ မျိုး ထုတ်ပေးပါမည်။',
  },
  {
    value: 'proofread',
    label: 'စာလုံးပေါင်းသာ စစ်မည်',
    hint: 'အချက်အလက်နှင့် ဝါကျဟန် မပြောင်းဘဲ စာလုံးပေါင်း၊ ပုဒ်ဖြတ်ပုဒ်ရပ်နှင့် Unicode အမှားများကိုသာ ပြင်ပေးပါမည်။',
  },
  {
    value: 'polish',
    label: 'အရေးအသား ချောမည်',
    hint: 'လက်ရှိ ရိုက်ပြီးသား စာသားများကို မြန်မာသတင်းစာဟန် ပြန်ချောပေးပါမည် (ဘေးချင်းယှဉ် စစ်ဆေးနိုင်သည်)။',
  },
  {
    value: 'shorten',
    label: 'အတိုချုံ့မည်',
    hint: 'လက်ရှိ သတင်းကို ဖုန်းပေါ်ဖတ်ရလွယ်အောင် အဓိကအချက် မပျက်စေဘဲ အတိုချုံ့ပေးပါမည်။',
  },
  {
    value: 'article_to_cartoon',
    label: 'သတင်း → ကာတွန်း Prompt',
    hint: 'လက်ရှိ သတင်းစာသားကို ဖတ်ပြီး ကာတွန်း Caption နှင့် အင်္ဂလိပ် ပုံဆွဲ Prompt ထုတ်ပေးပါမည်။',
  },
  {
    value: 'cartoon_caption',
    label: 'ကာတွန်း ဇာတ်ကွက် + Caption',
    hint: 'ဟာသ/သရော် ဇာတ်ကွက်၊ Caption နှင့် မြန်မာ့မြင်ကွင်း အင်္ဂလိပ် Prompt ထုတ်ပေးပါမည်။',
  },
  {
    value: 'quote',
    label: 'စကားပုံ / သုတ',
    hint: 'ခေါင်းစဉ်ပေးလိုက်လျှင် မှတ်သားဖွယ် စကားစုနှင့် အမှာစကား ရေးပေးပါမည်။',
  },
];

const MODEL_PRESET_OPTIONS: Array<{
  value: AiModelPreset;
  label: string;
}> = [
  {
    value: 'auto_burmese',
    label: 'မြန်မာစာ အကောင်းဆုံး — SEA-LION v4 (CF Free)',
  },
  {
    value: 'cf_fast',
    label: 'မြန်ဆန် & Neuron ချွေတာ — Gemma 4 (CF Free)',
  },
  {
    value: 'openrouter_free',
    label: 'OpenRouter အရန် (:free သာ)',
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

const ASPECT_RATIO_OPTIONS: Array<{
  value: AiAspectRatio;
  label: string;
}> = [
  { value: '1:1', label: '1:1 (ကာတွန်း)' },
  { value: '4:3', label: '4:3 (သတင်းပုံ)' },
  { value: '16:9', label: '16:9 (ခေါင်းကြီးဘန်နာ)' },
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
  const [modelPreset, setModelPreset] = useState<AiModelPreset>('auto_burmese');
  const [notes, setNotes] = useState('');
  const [generatingText, setGeneratingText] = useState(false);
  const [textResult, setTextResult] = useState<AiWriteResult | null>(null);
  const [textNotice, setTextNotice] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Image generation & preview-before-upload state
  const [imageStyle, setImageStyle] =
    useState<AiImageStyle>('editorial_cartoon');
  const [aspectRatio, setAspectRatio] = useState<AiAspectRatio>(() =>
    article.layout_type === 'hero' ? '16:9' : '1:1',
  );
  const [imagePrompt, setImagePrompt] = useState('');
  const [editedEnglishPrompt, setEditedEnglishPrompt] = useState('');
  const [generatingImage, setGeneratingImage] = useState(false);
  const [savingImage, setSavingImage] = useState(false);
  const [imagePreview, setImagePreview] = useState<AiImageResult | null>(null);
  const [imageNotice, setImageNotice] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const selectedActionMeta =
    WRITE_ACTION_OPTIONS.find((opt) => opt.value === writeAction) ??
    WRITE_ACTION_OPTIONS[0];

  const isCompareAction =
    writeAction === 'proofread' ||
    writeAction === 'polish' ||
    writeAction === 'shorten';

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
        modelPreset,
      });
      setTextResult(result);
      if (result.suggested_image_prompt && !imagePrompt.trim()) {
        setImagePrompt(result.suggested_image_prompt);
        setEditedEnglishPrompt(result.suggested_image_prompt);
      }
      setTextNotice({
        type: 'ok',
        text: 'AI မူကြမ်း ထွက်လာပါပြီ — အောက်တွင် စစ်ဆေးပြီးမှ အကွက်ထဲ ထည့်သုံးပါ။',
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

  const handleApplyHeadlineOption = (option: string) => {
    onApplyText({ headline: option });
    setTextNotice({
      type: 'ok',
      text: 'ရွေးချယ်ထားသော ခေါင်းစီးကို အကွက်ထဲ ထည့်ပြီးပါပြီ — 「ပြင်ဆင်မှု သိမ်းမည်」 ကို နှိပ်သိမ်းပါ။',
    });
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
      setEditedEnglishPrompt(textResult.suggested_image_prompt.trim());
    }
    setTextResult(null);
    setTextNotice({
      type: 'ok',
      text: 'အကွက်ထဲ ထည့်ပြီးပါပြီ — ပြန်စစ်ဆေးပြီး 「ပြင်ဆင်မှု သိမ်းမည်」 ကို နှိပ်ပါ။',
    });
  };

  const handleGenerateImage = async (useEditedEnglish = false) => {
    const promptToUse = useEditedEnglish
      ? editedEnglishPrompt.trim()
      : imagePrompt.trim();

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
        aspectRatio,
        skipTranslation: useEditedEnglish,
      });
      setImagePreview(generated);
      setEditedEnglishPrompt(generated.englishPromptUsed);
      setImageNotice({
        type: 'ok',
        text: 'ပုံအကြို ထွက်လာပါပြီ (Supabase ထဲ မသိမ်းရသေးပါ) — စိတ်ကြိုက်ဖြစ်မှ 「ပုံကို သတင်းထဲ သိမ်းမည်」 ကို နှိပ်ပါ။',
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'AI ပုံဖန်တီး၍မရပါ။';
      setImageNotice({ type: 'err', text: message });
    } finally {
      setGeneratingImage(false);
    }
  };

  const handleSavePreviewImage = async () => {
    if (!imagePreview) return;
    setSavingImage(true);
    setImageNotice(null);
    try {
      const file = base64ToImageFile(
        imagePreview.imageBase64,
        imagePreview.mimeType,
        'ai-cartoon',
      );
      const uploaded = await uploadArticleImage(file, editionId);
      await onImageSaved(uploaded.publicUrl);

      const message = `AI ပုံကို Storage ထဲ သိမ်းပြီးပါပြီ (~${uploaded.sizeKb} KB)`;
      setImagePreview(null);
      setImageNotice({ type: 'ok', text: message });
      onUploadNotice({ type: 'ok', text: message });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'ပုံသိမ်းဆည်း၍မရပါ။';
      setImageNotice({ type: 'err', text: message });
    } finally {
      setSavingImage(false);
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
          <span>AI အကူအညီ — အခမဲ့စစ်စစ် (Smart AI)</span>
        </span>
        {isOpen ? (
          <ChevronUp className="w-4 h-4 text-ink-muted shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-ink-muted shrink-0" />
        )}
      </button>

      {isOpen && (
        <div className="px-3 pb-3 pt-2 border-t border-brass/40 space-y-3 bg-parchment-light/85">
          <p className="text-[10px] text-ink-muted leading-relaxed">
            ကတ်မချိတ်ထားသည့် Workers Free (10,000 Neurons/day) နှင့် OpenRouter
            (:free) ကိုသာ သုံးထားပါသည် — limit ပြည့်လျှင် ငွေမဖြတ်ဘဲ ရပ်ပါမည်။
          </p>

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
              <span>AI စာရေး / ပြင်ဆင် (Smart AI)</span>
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
              <span>AI ကာတွန်း / သရုပ်ဖော်ပုံ (FLUX.2 Free)</span>
            </button>
          </div>

          {mode === 'write' ? (
            <div className="space-y-2.5">
              {/* Action Buttons */}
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

              {/* Free Model Preset */}
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-[11px] font-bold text-ink shrink-0">
                  အခမဲ့ Model:
                </label>
                <select
                  value={modelPreset}
                  onChange={(e) =>
                    setModelPreset(e.target.value as AiModelPreset)
                  }
                  className="vintage-input !py-1 !px-2 text-[11px] max-w-xs"
                >
                  {MODEL_PRESET_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <p className="text-[11px] text-ink-muted leading-relaxed">
                {selectedActionMeta.hint}
              </p>

              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  writeAction === 'proofread' ||
                  writeAction === 'polish' ||
                  writeAction === 'shorten' ||
                  writeAction === 'article_to_cartoon'
                    ? 'ထပ်မံ မှာကြားချင်တာ ရှိရင် ရိုက်ထည့်ပါ (အလွတ်ထားရင် လက်ရှိစာသားများကို တိုက်ရိုက် ဖတ်ယူဆောင်ရွက်ပါမည်)...'
                    : 'ဥပမာ — ချမ်းအေးသာစံမြို့နယ် စာကြည့်တိုက်တွင် လာမည့်စနေနေ့ နံနက် ၉ နာရီ၌ လူငယ်စာဖတ်ဝိုင်း အခမဲ့ ပြုလုပ်မည်၊ စာအုပ်ချစ်သူများ ကြိုတင်စာရင်းပေးနိုင်...'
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
                <div className="border border-ink/40 bg-parchment/80 p-3 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-rule">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-ink">
                        AI မူကြမ်း အကြိုကြည့်ရှုချက်
                      </span>
                      {textResult.modelUsed && (
                        <span className="text-[10px] px-1.5 py-0.5 border border-ink/30 bg-parchment-light text-ink-muted">
                          {textResult.modelUsed}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setTextResult(null)}
                      className="text-ink-faint hover:text-ink"
                      aria-label="ပယ်ဖျက်မည်"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {textResult.warnings && textResult.warnings.length > 0 && (
                    <div className="p-2 border border-brass bg-brass-soft/80 space-y-1 text-[11px] text-ink">
                      {textResult.warnings.map((w, idx) => (
                        <div key={idx} className="flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-crimson shrink-0 mt-0.5" />
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Clickable Headline Options */}
                  {textResult.headlineOptions &&
                    textResult.headlineOptions.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="text-[10px] font-bold text-crimson">
                          နှစ်သက်ရာ ခေါင်းစီးတစ်ခုကို နှိပ်ရွေးပါ:
                        </span>
                        <div className="space-y-1.5">
                          {textResult.headlineOptions.map((opt, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between gap-2 p-2 border border-rule bg-parchment-light"
                            >
                              <span className="font-bold text-ink leading-relaxed">
                                {idx + 1}. {opt}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleApplyHeadlineOption(opt)}
                                className="vintage-btn-secondary !py-1 !px-2 text-[10px] shrink-0"
                              >
                                ရွေးမည်
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                  {/* Side-by-side comparison for proofread/polish/shorten */}
                  {isCompareAction && (article.headline || article.body) ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="p-2 border border-rule bg-parchment-dark/25 space-y-1.5">
                        <span className="text-[10px] font-bold text-ink-muted block border-b border-rule pb-1">
                          မူရင်း စာသား
                        </span>
                        {article.headline && (
                          <p className="font-bold text-ink leading-relaxed">
                            {article.headline}
                          </p>
                        )}
                        {article.body && (
                          <p className="text-ink-muted whitespace-pre-wrap leading-relaxed text-[11px]">
                            {article.body}
                          </p>
                        )}
                      </div>
                      <div className="p-2 border border-brass bg-parchment-light space-y-1.5">
                        <span className="text-[10px] font-bold text-crimson block border-b border-rule pb-1">
                          AI ပြင်ဆင်ပြီး
                        </span>
                        {textResult.headline && (
                          <p className="font-bold text-ink leading-relaxed">
                            {textResult.headline}
                          </p>
                        )}
                        {textResult.subheadline && (
                          <p className="text-ink-muted text-[11px] font-bold leading-relaxed">
                            {textResult.subheadline}
                          </p>
                        )}
                        {textResult.body && (
                          <p className="text-ink whitespace-pre-wrap leading-relaxed text-[11px]">
                            {textResult.body}
                          </p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <>
                      {textResult.headline &&
                        !(
                          textResult.headlineOptions &&
                          textResult.headlineOptions.length > 0
                        ) && (
                          <div>
                            <span className="text-[10px] font-bold text-ink-muted">
                              ခေါင်းစီး:
                            </span>
                            <p className="font-bold text-ink mt-0.5 leading-relaxed">
                              {textResult.headline}
                            </p>
                          </div>
                        )}

                      {textResult.subheadline && (
                        <div>
                          <span className="text-[10px] font-bold text-ink-muted">
                            ခေါင်းစီးငယ်:
                          </span>
                          <p className="text-ink mt-0.5 leading-relaxed">
                            {textResult.subheadline}
                          </p>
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
                    </>
                  )}

                  {textResult.image_caption && (
                    <div>
                      <span className="text-[10px] font-bold text-ink-muted">
                        ပုံစာတန်း (Caption):
                      </span>
                      <p className="text-ink mt-0.5 leading-relaxed">
                        {textResult.image_caption}
                      </p>
                    </div>
                  )}

                  {textResult.suggested_image_prompt && (
                    <div className="p-2 border border-rule bg-parchment-light">
                      <span className="text-[10px] font-bold text-crimson">
                        ကာတွန်းပုံဆွဲရန် အကြံပြု English Prompt:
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
                          setEditedEnglishPrompt(
                            textResult.suggested_image_prompt,
                          );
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                    ပုံအချိုး (Aspect Ratio)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ASPECT_RATIO_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setAspectRatio(opt.value)}
                        className={`px-2 py-1 text-[11px] font-bold border ${
                          aspectRatio === opt.value
                            ? 'bg-ink text-parchment-light border-ink'
                            : 'bg-parchment text-ink border-rule hover:border-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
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
                  placeholder="ဥပမာ — မန္တလေး လက်ဖက်ရည်ဆိုင်လေးတွင် ပုဆိုးဝတ် ဦးလေးနှစ်ဦး ပလတ်စတစ်ခုံ၌ ထိုင်ကာ လက်ဖက်ရည်သောက်ရင်း ရယ်မောနေပုံ..."
                  className="vintage-input !py-2 text-xs leading-relaxed"
                />
                <p className="text-[10px] text-ink-faint mt-1 leading-relaxed">
                  စာသား/စကားပြောပူဖောင်းနှင့် မဆိုင်သော နိုင်ငံခြားတံဆိပ်များ မပါအောင်
                  ညွှန်ကြားထားပါသည်။ ပြက်လုံးကို ပုံစာတန်း (Caption) ထဲ ထည့်ပါ။
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={generatingImage || savingImage}
                  onClick={() => void handleGenerateImage(false)}
                  className="vintage-btn-primary !py-1.5 !px-3.5 text-xs"
                >
                  {generatingImage ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {generatingImage
                      ? 'ပုံအကြို ဆွဲနေပါသည် (၁၀–၂၅ စက္ကန့်)...'
                      : 'AI ပုံအကြို ဆွဲမည်'}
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

              {/* Preview Before Upload */}
              {imagePreview && (
                <div className="border border-ink/40 bg-parchment/85 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-rule text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-ink">
                        ပုံအကြိုကြည့်ရှုချက် (မသိမ်းရသေး)
                      </span>
                      {imagePreview.modelUsed && (
                        <span className="text-[10px] px-1.5 py-0.5 border border-ink/30 bg-parchment-light text-ink-muted">
                          {imagePreview.modelUsed}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setImagePreview(null)}
                      className="text-ink-faint hover:text-ink"
                      aria-label="ပယ်ဖျက်မည်"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {imagePreview.warnings && imagePreview.warnings.length > 0 && (
                    <div className="p-2 border border-brass bg-brass-soft/80 space-y-1 text-[11px] text-ink">
                      {imagePreview.warnings.map((w, idx) => (
                        <div key={idx} className="flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-crimson shrink-0 mt-0.5" />
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <img
                    src={`data:${imagePreview.mimeType};base64,${imagePreview.imageBase64}`}
                    alt="AI Cartoon Preview"
                    className="w-full max-h-80 object-contain border border-ink/60 bg-parchment-light"
                  />

                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-ink-muted">
                      ပုံဆွဲရာတွင် သုံးလိုက်သည့် English Prompt
                      {imagePreview.translatorUsed
                        ? ` (${imagePreview.translatorUsed})`
                        : ''}{' '}
                      — ပြင်ပြီး ပြန်ဆွဲနိုင်သည်:
                    </label>
                    <textarea
                      rows={2}
                      value={editedEnglishPrompt}
                      onChange={(e) => setEditedEnglishPrompt(e.target.value)}
                      className="vintage-input !py-1.5 text-[11px] leading-relaxed"
                    />
                  </div>

                  <div className="flex flex-wrap justify-end gap-2 pt-1.5 border-t border-rule">
                    <button
                      type="button"
                      disabled={generatingImage || savingImage}
                      onClick={() => void handleGenerateImage(true)}
                      className="vintage-btn-secondary !py-1 !px-2.5 text-[11px]"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>ဒီ English Prompt နဲ့ ပြန်ဆွဲမည်</span>
                    </button>

                    <button
                      type="button"
                      disabled={generatingImage || savingImage}
                      onClick={() => void handleSavePreviewImage()}
                      className="vintage-btn-primary !py-1 !px-3 text-[11px]"
                    >
                      {savingImage ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {savingImage
                          ? 'Storage ထဲ သိမ်းနေပါသည်...'
                          : 'ပုံကို သတင်းထဲ သိမ်းမည်'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}