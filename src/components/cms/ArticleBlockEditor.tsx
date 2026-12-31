import { useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  FileText,
  Image as ImageIcon,
  Loader2,
  Megaphone,
  Newspaper,
  Quote,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { uploadArticleImage } from '../../lib/mediaUpload';
import {
  IMAGE_FILTER_CLASS,
  IMAGE_FILTER_LABELS,
  LAYOUT_DESCRIPTIONS,
  LAYOUT_LABELS,
  SECTION_OPTIONS,
} from '../../lib/newspaperConstants';
import type {
  Article,
  ArticleLayoutType,
  EditionStatus,
  ImageFilterType,
} from '../../types/database';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { AiAssistantPanel } from './AiAssistantPanel';

interface ArticleBlockEditorProps {
  editionId: string;
  editionStatus: EditionStatus;
  articles: Article[];
  dirtyIds: Set<string>;
  savingIds: Set<string>;
  addingLayout: ArticleLayoutType | null;
  moving: boolean;
  onAddArticle: (layoutType: ArticleLayoutType) => Promise<string | null>;
  onUpdateLocal: (articleId: string, patch: Partial<Article>) => void;
  onSaveArticle: (articleId: string) => Promise<void>;
  onSaveAllDirty: () => Promise<void>;
  onDeleteArticle: (articleId: string) => Promise<void>;
  onMoveArticle: (articleId: string, direction: 'up' | 'down') => Promise<void>;
  onImageSaved: (articleId: string, imageUrl: string | null) => Promise<void>;
}

const QUICK_ADD_ITEMS: Array<{
  type: ArticleLayoutType;
  label: string;
  icon: typeof Newspaper;
}> = [
  { type: 'hero', label: 'ခေါင်းကြီးသတင်း', icon: Sparkles },
  { type: 'standard', label: 'သာမန်သတင်း', icon: Newspaper },
  { type: 'cartoon', label: 'ကာတွန်း / ဓာတ်ပုံ', icon: ImageIcon },
  { type: 'quote', label: 'စကားပုံ / သုတ', icon: Quote },
  { type: 'notice', label: 'အသိပေးချက်', icon: Megaphone },
];

export function ArticleBlockEditor({
  editionId,
  editionStatus,
  articles,
  dirtyIds,
  savingIds,
  addingLayout,
  moving,
  onAddArticle,
  onUpdateLocal,
  onSaveArticle,
  onSaveAllDirty,
  onDeleteArticle,
  onMoveArticle,
  onImageSaved,
}: ArticleBlockEditorProps) {
  const isArchived = editionStatus === 'archived';
  const [expandedId, setExpandedId] = useState<string | null>(
    articles[0]?.id ?? null,
  );
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<
    Record<string, { type: 'ok' | 'err'; text: string }>
  >({});
  const [deleteTarget, setDeleteTarget] = useState<Article | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleQuickAdd = async (layoutType: ArticleLayoutType) => {
    const newId = await onAddArticle(layoutType);
    if (newId) {
      setExpandedId(newId);
    }
  };

  const handleFileChange = async (
    articleId: string,
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setUploadingId(articleId);
    setUploadNotice((prev) => {
      const next = { ...prev };
      delete next[articleId];
      return next;
    });

    try {
      const result = await uploadArticleImage(file, editionId);
      await onImageSaved(articleId, result.publicUrl);
      setUploadNotice((prev) => ({
        ...prev,
        [articleId]: {
          type: 'ok',
          text: `ပုံတင်ပြီးပါပြီ (~${result.sizeKb} KB, ${result.mimeType.replace('image/', '').toUpperCase()})`,
        },
      }));
    } catch (err: unknown) {
      setUploadNotice((prev) => ({
        ...prev,
        [articleId]: {
          type: 'err',
          text: err instanceof Error ? err.message : 'ပုံတင်၍မရပါ။',
        },
      }));
    } finally {
      setUploadingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await onDeleteArticle(deleteTarget.id);
      if (expandedId === deleteTarget.id) {
        setExpandedId(null);
      }
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {editionStatus === 'published' && (
        <div className="p-3 border border-brass bg-brass-soft text-xs font-ui text-ink flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-brass shrink-0 mt-0.5" />
          <span>
            ထုတ်ဝေပြီးသား စာစောင်ဖြစ်ပါသည် — စာလုံးပေါင်းနှင့် သတင်းအမှား
            ပြင်ဆင်နိုင်ပါသည်။ (ကြော်ငြာများကိုမူ ပြင်ဆင်/ဖျက်ဆီး၍ မရပါ။)
          </span>
        </div>
      )}

      {isArchived && (
        <div className="p-3 border border-rule bg-parchment-dark/60 text-xs font-ui text-ink-muted">
          Archive သိမ်းပြီးသား စာစောင်ဖြစ်သဖြင့် အကြောင်းအရာများကို ဖတ်ရှုကြည့်ရုံသာ
          ခွင့်ပြုထားပါသည်။
        </div>
      )}

      {/* Quick Add Block Bar */}
      {!isArchived && (
        <div className="border border-rule bg-parchment/70 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <p className="text-xs font-bold font-ui text-ink">
              + အကြောင်းအရာ အသစ်ထည့်ရန်
            </p>
            {dirtyIds.size > 0 && (
              <button
                type="button"
                onClick={() => void onSaveAllDirty()}
                disabled={savingIds.size > 0}
                className="vintage-btn-primary !py-1 !px-2.5 text-xs"
              >
                <Save className="w-3.5 h-3.5" />
                <span>မသိမ်းရသေး ({dirtyIds.size}) ခုလုံး သိမ်းမည်</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {QUICK_ADD_ITEMS.map(({ type, label, icon: Icon }) => (
              <button
                key={type}
                type="button"
                disabled={addingLayout !== null}
                onClick={() => void handleQuickAdd(type)}
                className="vintage-btn-secondary !py-1.5 !px-3 text-xs"
              >
                {addingLayout === type ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-crimson" />
                ) : (
                  <Icon className="w-3.5 h-3.5 text-crimson" />
                )}
                <span>+ {label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Empty state */}
      {articles.length === 0 ? (
        <div className="py-10 text-center border border-dashed border-rule bg-parchment/40">
          <FileText className="w-8 h-8 mx-auto text-ink-faint mb-2" />
          <p className="text-sm font-bold font-ui text-ink">
            သတင်း Block များ မရှိသေးပါ
          </p>
          <p className="text-xs font-ui text-ink-muted mt-1">
            အပေါ်က 「+ ခေါင်းကြီးသတင်း」 သို့မဟုတ် 「+ သာမန်သတင်း」 ခလုတ်ကို
            နှိပ်ပြီး စတင်ရေးသားပါ။
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {articles.map((article, index) => {
            const isExpanded = expandedId === article.id;
            const isDirty = dirtyIds.has(article.id);
            const isSaving = savingIds.has(article.id);
            const isUploading = uploadingId === article.id;
            const notice = uploadNotice[article.id];

            return (
              <div
                key={article.id}
                className={`border bg-parchment-light transition-colors ${
                  isDirty ? 'border-crimson border-2' : 'border-rule'
                }`}
              >
                {/* Card Header */}
                <div className="p-3 flex items-center justify-between gap-2 bg-parchment/70 border-b border-rule/70">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedId(isExpanded ? null : article.id)
                    }
                    className="flex-1 min-w-0 text-left flex items-center gap-2"
                  >
                    <span className="text-[10px] font-bold font-ui px-2 py-0.5 border border-ink/50 bg-parchment-light text-ink shrink-0">
                      {LAYOUT_LABELS[article.layout_type]}
                    </span>
                    <span className="text-sm font-bold font-ui text-ink truncate">
                      {article.headline || '(ခေါင်းစီးမရှိသေး)'}
                    </span>
                    {article.is_breaking && (
                      <span className="text-[10px] font-bold font-ui text-parchment-light bg-crimson px-1.5 py-0.5 shrink-0">
                        ထူး
                      </span>
                    )}
                    {isDirty && (
                      <span className="text-[10px] font-bold font-ui text-crimson border border-crimson bg-crimson-soft px-1.5 py-0.5 shrink-0">
                        မသိမ်းရသေး
                      </span>
                    )}
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {!isArchived && (
                      <>
                        <button
                          type="button"
                          disabled={index === 0 || moving}
                          onClick={() => void onMoveArticle(article.id, 'up')}
                          className="p-1.5 border border-rule bg-parchment-light text-ink-muted hover:text-ink disabled:opacity-35"
                          title="အပေါ်သို့ ရွှေ့မည်"
                          aria-label="အပေါ်သို့ ရွှေ့မည်"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === articles.length - 1 || moving}
                          onClick={() => void onMoveArticle(article.id, 'down')}
                          className="p-1.5 border border-rule bg-parchment-light text-ink-muted hover:text-ink disabled:opacity-35"
                          title="အောက်သို့ ရွှေ့မည်"
                          aria-label="အောက်သို့ ရွှေ့မည်"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(article)}
                          className="p-1.5 border border-rule bg-parchment-light text-crimson hover:bg-crimson-soft"
                          title="ဖျက်မည်"
                          aria-label="ဖျက်မည်"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId(isExpanded ? null : article.id)
                      }
                      className="p-1.5 border border-rule bg-parchment-light text-ink"
                      aria-label={isExpanded ? 'ခေါက်သိမ်းမည်' : 'ဖွင့်ပြင်မည်'}
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Card Body */}
                {isExpanded && (
                  <div className="p-4 space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold font-ui text-ink mb-1">
                          ပုံစံအမျိုးအစား
                        </label>
                        <select
                          disabled={isArchived}
                          value={article.layout_type}
                          onChange={(e) =>
                            onUpdateLocal(article.id, {
                              layout_type: e.target.value as ArticleLayoutType,
                            })
                          }
                          className="vintage-input !py-2 text-sm"
                        >
                          {(
                            Object.keys(LAYOUT_LABELS) as ArticleLayoutType[]
                          ).map((key) => (
                            <option key={key} value={key}>
                              {LAYOUT_LABELS[key]}
                            </option>
                          ))}
                        </select>
                        <p className="text-[10px] font-ui text-ink-faint mt-1">
                          {LAYOUT_DESCRIPTIONS[article.layout_type]}
                        </p>
                      </div>

                      <div>
                        <label className="block text-xs font-bold font-ui text-ink mb-1">
                          ကဏ္ဍ (Section)
                        </label>
                        <select
                          disabled={isArchived}
                          value={article.section}
                          onChange={(e) =>
                            onUpdateLocal(article.id, {
                              section: e.target.value,
                            })
                          }
                          className="vintage-input !py-2 text-sm"
                        >
                          {SECTION_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {!isArchived && (
                      <AiAssistantPanel
                        article={article}
                        editionId={editionId}
                        onApplyText={(patch) =>
                          onUpdateLocal(article.id, patch)
                        }
                        onImageSaved={(url) => onImageSaved(article.id, url)}
                        onUploadNotice={(item) =>
                          setUploadNotice((prev) => ({
                            ...prev,
                            [article.id]: item,
                          }))
                        }
                      />
                    )}

                    <div>
                      <label className="block text-xs font-bold font-ui text-ink mb-1">
                        {article.layout_type === 'quote'
                          ? 'စကားပုံ / ဆိုရိုးစကား *'
                          : 'ခေါင်းစီး *'}
                      </label>
                      <input
                        type="text"
                        disabled={isArchived}
                        value={article.headline}
                        onChange={(e) =>
                          onUpdateLocal(article.id, {
                            headline: e.target.value,
                          })
                        }
                        placeholder="သတင်းခေါင်းစီး ရိုက်ထည့်ပါ..."
                        className="vintage-input !py-2 text-sm font-bold"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold font-ui text-ink mb-1">
                        {article.layout_type === 'quote'
                          ? 'မူရင်းပြောကြားသူ / ကျမ်းကိုး'
                          : 'ခေါင်းစီးငယ် / အနှစ်ချုပ်'}
                      </label>
                      <input
                        type="text"
                        disabled={isArchived}
                        value={article.subheadline ?? ''}
                        onChange={(e) =>
                          onUpdateLocal(article.id, {
                            subheadline: e.target.value,
                          })
                        }
                        placeholder={
                          article.layout_type === 'quote'
                            ? 'ဥပမာ — ရှေးမြန်မာဆိုရိုးစကား'
                            : 'စာဖတ်သူ ချက်ချင်းသိနိုင်မည့် အတိုချုပ်...'
                        }
                        className="vintage-input !py-2 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold font-ui text-ink mb-1">
                        စာကိုယ်
                      </label>
                      <textarea
                        rows={article.layout_type === 'hero' ? 5 : 4}
                        disabled={isArchived}
                        value={article.body ?? ''}
                        onChange={(e) =>
                          onUpdateLocal(article.id, { body: e.target.value })
                        }
                        placeholder="သတင်းအကြောင်းအရာ ရိုက်ထည့်ပါ..."
                        className="vintage-input !py-2 text-sm leading-relaxed"
                      />
                    </div>

                    {/* Image Upload + Vintage Filter */}
                    <div className="border border-rule bg-parchment/50 p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold font-ui text-ink flex items-center gap-1.5">
                          <ImageIcon className="w-3.5 h-3.5 text-crimson" />
                          <span>ဓာတ်ပုံ / ကာတွန်းပုံ</span>
                        </span>

                        {!isArchived && (
                          <div className="flex items-center gap-2">
                            <label className="vintage-btn-secondary !py-1 !px-2.5 text-xs cursor-pointer">
                              {isUploading ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-crimson" />
                              ) : (
                                <Upload className="w-3.5 h-3.5 text-crimson" />
                              )}
                              <span>
                                {isUploading
                                  ? 'ပုံတင်နေပါသည်...'
                                  : article.image_url
                                    ? 'ပုံပြောင်းတင်မည်'
                                    : 'ပုံရွေးတင်မည်'}
                              </span>
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/gif"
                                disabled={isUploading}
                                onChange={(e) =>
                                  void handleFileChange(article.id, e)
                                }
                                className="hidden"
                              />
                            </label>

                            {article.image_url && (
                              <button
                                type="button"
                                disabled={isUploading}
                                onClick={() =>
                                  void onImageSaved(article.id, null)
                                }
                                className="p-1.5 border border-rule bg-parchment-light text-crimson hover:bg-crimson-soft"
                                title="ပုံဖယ်ထုတ်မည်"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {notice && (
                        <p
                          className={`text-[11px] font-ui px-2.5 py-1.5 border ${
                            notice.type === 'ok'
                              ? 'border-brass bg-brass-soft text-ink'
                              : 'border-crimson bg-crimson-soft text-crimson'
                          }`}
                        >
                          {notice.text}
                        </p>
                      )}

                      {article.image_url && (
                        <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-3 items-start">
                          <img
                            src={article.image_url}
                            alt={article.image_caption || article.headline}
                            className={`w-full sm:w-28 h-24 object-cover border border-ink/60 ${
                              IMAGE_FILTER_CLASS[article.image_filter]
                            }`}
                          />
                          <div className="space-y-2">
                            <div>
                              <label className="block text-[11px] font-bold font-ui text-ink-muted mb-1">
                                ရှေးဟောင်း ပုံနှိပ်အရောင် Filter
                              </label>
                              <div className="flex flex-wrap gap-1.5">
                                {(
                                  [
                                    'sepia_bw',
                                    'halftone',
                                    'original',
                                  ] as ImageFilterType[]
                                ).map((filterKey) => (
                                  <button
                                    key={filterKey}
                                    type="button"
                                    disabled={isArchived}
                                    onClick={() =>
                                      onUpdateLocal(article.id, {
                                        image_filter: filterKey,
                                      })
                                    }
                                    className={`px-2 py-1 text-[11px] font-bold font-ui border ${
                                      article.image_filter === filterKey
                                        ? 'bg-crimson text-parchment-light border-crimson-dark'
                                        : 'bg-parchment-light text-ink-muted border-rule hover:border-ink'
                                    }`}
                                  >
                                    {IMAGE_FILTER_LABELS[filterKey]}
                                  </button>
                                ))}
                              </div>
                            </div>

                            <input
                              type="text"
                              disabled={isArchived}
                              value={article.image_caption ?? ''}
                              onChange={(e) =>
                                onUpdateLocal(article.id, {
                                  image_caption: e.target.value,
                                })
                              }
                              placeholder="ပုံစာတန်း (Image caption)..."
                              className="vintage-input !py-1.5 text-xs"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-rule">
                      <label className="inline-flex items-center gap-2 text-xs font-bold font-ui text-ink cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={isArchived}
                          checked={article.is_breaking}
                          onChange={(e) =>
                            onUpdateLocal(article.id, {
                              is_breaking: e.target.checked,
                            })
                          }
                          className="w-4 h-4 accent-[#7A241C]"
                        />
                        <span>သတင်းထူး (Breaking) တံဆိပ်ပြမည်</span>
                      </label>

                      {!isArchived && (
                        <button
                          type="button"
                          disabled={isSaving || !isDirty}
                          onClick={() => void onSaveArticle(article.id)}
                          className="vintage-btn-primary !py-1.5 !px-4 text-xs"
                        >
                          {isSaving ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Save className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {isSaving
                              ? 'သိမ်းနေပါသည်...'
                              : isDirty
                                ? 'ပြင်ဆင်မှု သိမ်းမည်'
                                : 'သိမ်းပြီး ✓'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="ဤအကြောင်းအရာကို ဖျက်မည်လား?"
        description={`"${deleteTarget?.headline || ''}" ကို ယခုစာစောင်မှ အပြီးအပိုင် ဖယ်ရှားပါမည်။`}
        confirmLabel="ဖျက်မည်"
        variant="danger"
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}