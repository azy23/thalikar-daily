import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Eye,
  FileText,
  FolderOpen,
  Loader2,
  Megaphone,
  Monitor,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Settings2,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { AdPickerPanel } from '../../components/cms/AdPickerPanel';
import { ArticleBlockEditor } from '../../components/cms/ArticleBlockEditor';
import { EditionListDrawer } from '../../components/cms/EditionListDrawer';
import { NewEditionModal } from '../../components/cms/NewEditionModal';
import { NewspaperSheet } from '../../components/newspaper/NewspaperSheet';
import type { RenderableAd } from '../../components/newspaper/VintageAdCard';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import {
  EDITION_STATUS_LABELS,
  SLOT_LABELS,
  formatEditionDateDisplay,
  toMyanmarDigits,
} from '../../lib/formatters';
import { formatMyanmarEraDate } from '../../lib/myanmarDate';
import { formatDateTimeShort } from '../../lib/newspaperConstants';
import type {
  Article,
  ArticleLayoutType,
  CmsAdPickerItem,
  Edition,
  EditionAdPlacement,
  PublishEditionResult,
} from '../../types/database';

type EditorTab = 'articles' | 'ads' | 'meta';
type MobileTab = EditorTab | 'preview';

interface MetadataForm {
  edition_date: string;
  volume_no: string;
  issue_no: string;
  myanmar_era_date: string;
  weather_note: string;
  editor_note: string;
}

interface ToastMessage {
  type: 'ok' | 'err';
  text: string;
}

function editionToMetaForm(ed: Edition): MetadataForm {
  return {
    edition_date: ed.edition_date,
    volume_no: String(ed.volume_no),
    issue_no: String(ed.issue_no),
    myanmar_era_date: ed.myanmar_era_date ?? '',
    weather_note: ed.weather_note ?? '',
    editor_note: ed.editor_note ?? '',
  };
}

function getDefaultHeadline(layoutType: ArticleLayoutType): string {
  switch (layoutType) {
    case 'hero':
      return 'ခေါင်းကြီးသတင်း အသစ်';
    case 'cartoon':
      return 'ယနေ့ ကာတွန်းမှတ်တမ်း';
    case 'quote':
      return 'မှတ်သားဖွယ် စကားပုံအသစ်';
    case 'notice':
      return 'အသိပေး ကြေညာချက်';
    default:
      return 'သတင်းခေါင်းစီး အသစ်';
  }
}

export function CmsPage() {
  const { isManager } = useAuth();

  const [recentEditions, setRecentEditions] = useState<Edition[]>([]);
  const [selectedEdition, setSelectedEdition] = useState<Edition | null>(null);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const [articles, setArticles] = useState<Article[]>([]);
  const [dirtyArticleIds, setDirtyArticleIds] = useState<Set<string>>(new Set());
  const [savingArticleIds, setSavingArticleIds] = useState<Set<string>>(
    new Set(),
  );
  const [addingLayout, setAddingLayout] = useState<ArticleLayoutType | null>(
    null,
  );
  const [movingArticles, setMovingArticles] = useState(false);

  const [placements, setPlacements] = useState<EditionAdPlacement[]>([]);
  const [pickerItems, setPickerItems] = useState<CmsAdPickerItem[]>([]);
  const [loadingPicker, setLoadingPicker] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);
  const [busyContractId, setBusyContractId] = useState<string | null>(null);

  const [metaForm, setMetaForm] = useState<MetadataForm | null>(null);
  const [metaDirty, setMetaDirty] = useState(false);
  const [savingMeta, setSavingMeta] = useState(false);

  const [activeTab, setActiveTab] = useState<MobileTab>('articles');
  const [previewMode, setPreviewMode] = useState<'mobile' | 'broadsheet'>(
    'mobile',
  );

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerRefreshToken, setDrawerRefreshToken] = useState(0);
  const [newModalOpen, setNewModalOpen] = useState(false);

  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const [deleteDraftOpen, setDeleteDraftOpen] = useState(false);
  const [deletingDraft, setDeletingDraft] = useState(false);

  const [pendingEditionSwitch, setPendingEditionSwitch] =
    useState<Edition | null>(null);
  const [pendingOpenNew, setPendingOpenNew] = useState(false);

  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
  }, []);

  const hasUnsavedChanges = dirtyArticleIds.size > 0 || metaDirty;

  const loadRecentEditions = useCallback(async (): Promise<Edition[]> => {
    if (!supabase) return [];
    const { data, error } = await supabase
      .from('editions')
      .select('*')
      .order('edition_date', { ascending: false })
      .order('issue_no', { ascending: false })
      .limit(12);

    if (error) {
      showToast('err', `စာစောင်စာရင်း ရယူ၍မရပါ: ${error.message}`);
      return [];
    }

    const list = (data as Edition[]) ?? [];
    setRecentEditions(list);
    return list;
  }, [showToast]);

  const loadAdPicker = useCallback(async (editionId: string) => {
    if (!supabase) return;
    setLoadingPicker(true);
    setPickerError(null);
    try {
      const { data, error } = await supabase.rpc('get_cms_ad_picker', {
        p_exclude_edition_id: editionId,
      });
      if (error) throw new Error(error.message);
      setPickerItems((data as CmsAdPickerItem[]) ?? []);
    } catch (err: unknown) {
      setPickerError(
        err instanceof Error ? err.message : 'ကြော်ငြာစာရင်း ရယူ၍မရပါ။',
      );
      setPickerItems([]);
    } finally {
      setLoadingPicker(false);
    }
  }, []);

  const loadEditionDetails = useCallback(
    async (edition: Edition) => {
      if (!supabase) return;
      setLoadingDetails(true);
      setSelectedEdition(edition);
      setMetaForm(editionToMetaForm(edition));
      setMetaDirty(false);
      setDirtyArticleIds(new Set());

      try {
        const [artRes, placeRes] = await Promise.all([
          supabase
            .from('articles')
            .select('*')
            .eq('edition_id', edition.id)
            .order('sort_order', { ascending: true })
            .order('created_at', { ascending: true }),
          supabase
            .from('edition_ad_placements')
            .select('*')
            .eq('edition_id', edition.id)
            .order('sort_order', { ascending: true })
            .order('created_at', { ascending: true }),
        ]);

        if (artRes.error) throw new Error(artRes.error.message);
        if (placeRes.error) throw new Error(placeRes.error.message);

        setArticles((artRes.data as Article[]) ?? []);
        setPlacements((placeRes.data as EditionAdPlacement[]) ?? []);
        await loadAdPicker(edition.id);
      } catch (err: unknown) {
        showToast(
          'err',
          err instanceof Error
            ? err.message
            : 'စာစောင်အချက်အလက်များ ဖတ်၍မရပါ။',
        );
      } finally {
        setLoadingDetails(false);
      }
    },
    [loadAdPicker, showToast],
  );

  // Initial load: pick latest draft if any, else latest edition
  useEffect(() => {
    let active = true;
    const init = async () => {
      setLoadingInitial(true);
      const list = await loadRecentEditions();
      if (!active) return;

      if (list.length > 0) {
        const latestDraft = list.find((e) => e.status === 'draft');
        await loadEditionDetails(latestDraft ?? list[0]);
      } else {
        setSelectedEdition(null);
        setMetaForm(null);
        setArticles([]);
        setPlacements([]);
        setPickerItems([]);
      }
      if (active) setLoadingInitial(false);
    };

    void init();
    return () => {
      active = false;
    };
  }, [loadRecentEditions, loadEditionDetails]);

  const requestSelectEdition = (edition: Edition) => {
    if (edition.id === selectedEdition?.id) return;
    if (hasUnsavedChanges) {
      setPendingEditionSwitch(edition);
      return;
    }
    void loadEditionDetails(edition);
  };

  const requestOpenNewModal = () => {
    if (hasUnsavedChanges) {
      setPendingOpenNew(true);
      return;
    }
    setNewModalOpen(true);
  };

  const handleConfirmDiscard = () => {
    if (pendingEditionSwitch) {
      const target = pendingEditionSwitch;
      setPendingEditionSwitch(null);
      void loadEditionDetails(target);
      return;
    }
    if (pendingOpenNew) {
      setPendingOpenNew(false);
      setNewModalOpen(true);
    }
  };

  const handleEditionCreated = async (edition: Edition, warning?: string) => {
    await loadRecentEditions();
    setDrawerRefreshToken((n) => n + 1);
    setActiveTab('articles');
    await loadEditionDetails(edition);
    if (warning) {
      showToast('err', warning);
    } else {
      showToast(
        'ok',
        `အတွဲ (${toMyanmarDigits(edition.volume_no)}) • အမှတ် (${toMyanmarDigits(edition.issue_no)}) Draft ဖန်တီးပြီးပါပြီ။`,
      );
    }
  };

  const handleAddArticle = async (
    layoutType: ArticleLayoutType,
  ): Promise<string | null> => {
    if (!supabase || !selectedEdition) return null;
    setAddingLayout(layoutType);
    try {
      const nextSort =
        articles.length > 0
          ? Math.max(...articles.map((a) => a.sort_order)) + 1
          : 0;

      const { data, error } = await supabase
        .from('articles')
        .insert({
          edition_id: selectedEdition.id,
          section: layoutType === 'cartoon' ? 'cartoon' : 'general',
          layout_type: layoutType,
          sort_order: nextSort,
          headline: getDefaultHeadline(layoutType),
          subheadline: null,
          body: '',
          image_url: null,
          image_caption: null,
          image_filter: 'sepia_bw',
          is_breaking: false,
        })
        .select('*')
        .single();

      if (error) throw new Error(error.message);
      const inserted = data as Article;
      setArticles((prev) => [...prev, inserted]);
      showToast('ok', 'အကြောင်းအရာအကွက် အသစ်ထည့်ပြီးပါပြီ။');
      return inserted.id;
    } catch (err: unknown) {
      showToast(
        'err',
        err instanceof Error ? err.message : 'အကြောင်းအရာ အသစ်ထည့်၍မရပါ။',
      );
      return null;
    } finally {
      setAddingLayout(null);
    }
  };

  const handleUpdateArticleLocal = (
    articleId: string,
    patch: Partial<Article>,
  ) => {
    setArticles((prev) =>
      prev.map((art) => (art.id === articleId ? { ...art, ...patch } : art)),
    );
    setDirtyArticleIds((prev) => {
      const next = new Set(prev);
      next.add(articleId);
      return next;
    });
  };

  const handleSaveArticle = async (articleId: string) => {
    if (!supabase) return;
    const target = articles.find((a) => a.id === articleId);
    if (!target) return;

    if (!target.headline.trim()) {
      showToast('err', 'ခေါင်းစီး (Headline) ကို အလွတ်မထားပါနှင့်။');
      return;
    }

    setSavingArticleIds((prev) => {
      const next = new Set(prev);
      next.add(articleId);
      return next;
    });

    try {
      const { data, error } = await supabase
        .from('articles')
        .update({
          section: target.section,
          layout_type: target.layout_type,
          headline: target.headline.trim(),
          subheadline: target.subheadline?.trim() || null,
          body: target.body ?? '',
          image_caption: target.image_caption?.trim() || null,
          image_filter: target.image_filter,
          is_breaking: target.is_breaking,
        })
        .eq('id', articleId)
        .select('*')
        .single();

      if (error) throw new Error(error.message);
      const saved = data as Article;
      setArticles((prev) =>
        prev.map((a) => (a.id === articleId ? saved : a)),
      );
      setDirtyArticleIds((prev) => {
        const next = new Set(prev);
        next.delete(articleId);
        return next;
      });
      showToast('ok', `"${saved.headline}" ကို သိမ်းဆည်းပြီးပါပြီ။`);
    } catch (err: unknown) {
      showToast(
        'err',
        err instanceof Error ? err.message : 'သတင်းသိမ်းဆည်း၍မရပါ။',
      );
    } finally {
      setSavingArticleIds((prev) => {
        const next = new Set(prev);
        next.delete(articleId);
        return next;
      });
    }
  };

  const handleSaveAllDirtyArticles = async () => {
    const ids = Array.from(dirtyArticleIds);
    for (const id of ids) {
      await handleSaveArticle(id);
    }
  };

  const handleImageSaved = async (
    articleId: string,
    imageUrl: string | null,
  ) => {
    if (!supabase) return;
    const { error } = await supabase
      .from('articles')
      .update({ image_url: imageUrl })
      .eq('id', articleId);

    if (error) {
      showToast('err', `ပုံလင့်ခ် သိမ်း၍မရပါ: ${error.message}`);
      throw error;
    }

    setArticles((prev) =>
      prev.map((a) => (a.id === articleId ? { ...a, image_url: imageUrl } : a)),
    );
    showToast(
      'ok',
      imageUrl ? 'ပုံကို စာစောင်တွင် သိမ်းဆည်းပြီးပါပြီ။' : 'ပုံကို ဖယ်ထုတ်ပြီးပါပြီ။',
    );
  };

  const handleDeleteArticle = async (articleId: string) => {
    if (!supabase) return;
    try {
      const { error } = await supabase
        .from('articles')
        .delete()
        .eq('id', articleId);
      if (error) throw new Error(error.message);

      setArticles((prev) => prev.filter((a) => a.id !== articleId));
      setDirtyArticleIds((prev) => {
        const next = new Set(prev);
        next.delete(articleId);
        return next;
      });
      showToast('ok', 'အကြောင်းအရာကို ဖျက်ပြီးပါပြီ။');
    } catch (err: unknown) {
      showToast(
        'err',
        err instanceof Error ? err.message : 'ဖျက်၍မရပါ။',
      );
    }
  };

  const handleMoveArticle = async (
    articleId: string,
    direction: 'up' | 'down',
  ) => {
    if (!supabase) return;
    const idx = articles.findIndex((a) => a.id === articleId);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= articles.length) return;

    const reordered = [...articles];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, moved);

    const normalized = reordered.map((art, order) => ({
      ...art,
      sort_order: order,
    }));

    setMovingArticles(true);
    try {
      const updates = normalized.filter(
        (art, order) => articles[order]?.id !== art.id || art.sort_order !== order,
      );

      await Promise.all(
        updates.map(async (art) => {
          const { error } = await supabase!
            .from('articles')
            .update({ sort_order: art.sort_order })
            .eq('id', art.id);
          if (error) throw new Error(error.message);
        }),
      );

      setArticles(normalized);
    } catch (err: unknown) {
      showToast(
        'err',
        err instanceof Error ? err.message : 'အစီအစဉ် ပြောင်း၍မရပါ။',
      );
    } finally {
      setMovingArticles(false);
    }
  };

  const handlePlaceAd = async (item: CmsAdPickerItem) => {
    if (!supabase || !selectedEdition) return;
    setBusyContractId(item.contract_id);
    try {
      const nextSort =
        placements.length > 0
          ? Math.max(...placements.map((p) => p.sort_order)) + 1
          : 0;

      const { data, error } = await supabase
        .from('edition_ad_placements')
        .insert({
          edition_id: selectedEdition.id,
          ad_contract_id: item.contract_id,
          slot_type: item.slot_type,
          sort_order: nextSort,
        })
        .select('*')
        .single();

      if (error) throw new Error(error.message);

      setPlacements((prev) => [...prev, data as EditionAdPlacement]);
      await loadAdPicker(selectedEdition.id);
      showToast('ok', `"${item.title}" ကြော်ငြာကို စာစောင်ထဲ ထည့်ပြီးပါပြီ။`);
    } catch (err: unknown) {
      showToast(
        'err',
        err instanceof Error ? err.message : 'ကြော်ငြာထည့်၍မရပါ။',
      );
      await loadAdPicker(selectedEdition.id);
    } finally {
      setBusyContractId(null);
    }
  };

  const handleRemovePlacement = async (placement: EditionAdPlacement) => {
    if (!supabase || !selectedEdition) return;
    setBusyContractId(placement.ad_contract_id);
    try {
      const { error } = await supabase
        .from('edition_ad_placements')
        .delete()
        .eq('id', placement.id);

      if (error) throw new Error(error.message);

      setPlacements((prev) => prev.filter((p) => p.id !== placement.id));
      await loadAdPicker(selectedEdition.id);
      showToast('ok', 'ကြော်ငြာကို Draft မှ ဖယ်ထုတ်ပြီးပါပြီ။');
    } catch (err: unknown) {
      showToast(
        'err',
        err instanceof Error ? err.message : 'ကြော်ငြာဖယ်ထုတ်၍မရပါ။',
      );
    } finally {
      setBusyContractId(null);
    }
  };

  const handleRecalculateMetaMyanmarDate = () => {
    if (!metaForm || !metaForm.edition_date) return;
    const autoMyanmarDate = formatMyanmarEraDate(metaForm.edition_date);
    if (autoMyanmarDate) {
      setMetaForm({
        ...metaForm,
        myanmar_era_date: autoMyanmarDate,
      });
      setMetaDirty(true);
    }
  };

  const handleSaveMetadata = async () => {
    if (!supabase || !selectedEdition || !metaForm) return;

    const parsedVolume = Number(metaForm.volume_no);
    const parsedIssue = Number(metaForm.issue_no);

    if (!metaForm.edition_date) {
      showToast('err', 'ရက်စွဲ ဖြည့်သွင်းပေးပါ။');
      return;
    }
    if (!Number.isInteger(parsedVolume) || parsedVolume < 1) {
      showToast('err', 'အတွဲနံပါတ် မမှန်ကန်ပါ။');
      return;
    }
    if (!Number.isInteger(parsedIssue) || parsedIssue < 1) {
      showToast('err', 'အမှတ်စဉ် မမှန်ကန်ပါ။');
      return;
    }

    setSavingMeta(true);
    try {
      const { data, error } = await supabase
        .from('editions')
        .update({
          edition_date: metaForm.edition_date,
          volume_no: parsedVolume,
          issue_no: parsedIssue,
          myanmar_era_date: metaForm.myanmar_era_date.trim() || null,
          weather_note: metaForm.weather_note.trim() || null,
          editor_note: metaForm.editor_note.trim() || null,
        })
        .eq('id', selectedEdition.id)
        .select('*')
        .single();

      if (error) throw new Error(error.message);
      const updated = data as Edition;
      setSelectedEdition(updated);
      setMetaForm(editionToMetaForm(updated));
      setMetaDirty(false);
      setDrawerRefreshToken((n) => n + 1);
      await loadRecentEditions();
      showToast('ok', 'စာစောင်အချက်အလက်များကို သိမ်းဆည်းပြီးပါပြီ။');
    } catch (err: unknown) {
      showToast(
        'err',
        err instanceof Error
          ? err.message
          : 'စာစောင်အချက်အလက် သိမ်း၍မရပါ။',
      );
    } finally {
      setSavingMeta(false);
    }
  };

  const handleConfirmPublish = async () => {
    if (!supabase || !selectedEdition) return;
    if (hasUnsavedChanges) {
      setPublishModalOpen(false);
      showToast('err', 'မထုတ်ဝေမီ မသိမ်းရသေးသော ပြင်ဆင်မှုများကို အရင် Save လုပ်ပါ။');
      return;
    }

    setPublishing(true);
    try {
      const { data, error } = await supabase.rpc('publish_edition', {
        p_edition_id: selectedEdition.id,
      });

      if (error) throw new Error(error.message);
      const result = data as PublishEditionResult;

      setPublishModalOpen(false);
      await loadRecentEditions();
      setDrawerRefreshToken((n) => n + 1);

      const { data: refreshedEdition } = await supabase
        .from('editions')
        .select('*')
        .eq('id', selectedEdition.id)
        .single();

      if (refreshedEdition) {
        await loadEditionDetails(refreshedEdition as Edition);
      }

      showToast(
        'ok',
        `အမှတ် (${toMyanmarDigits(result.issue_no)}) ထုတ်ဝေပြီးပါပြီ — ကြော်ငြာ ${toMyanmarDigits(result.ads_billed)} ခုမှ Credit နှုတ်ယူပြီးပါပြီ။`,
      );
    } catch (err: unknown) {
      showToast(
        'err',
        err instanceof Error ? err.message : 'စာစောင်ထုတ်ဝေမှု မအောင်မြင်ပါ။',
      );
      setPublishModalOpen(false);
    } finally {
      setPublishing(false);
    }
  };

  const handleConfirmArchive = async () => {
    if (!supabase || !selectedEdition) return;
    setArchiving(true);
    try {
      const { error } = await supabase.rpc('archive_edition', {
        p_edition_id: selectedEdition.id,
      });
      if (error) throw new Error(error.message);

      setArchiveConfirmOpen(false);
      await loadRecentEditions();
      setDrawerRefreshToken((n) => n + 1);

      const { data: refreshed } = await supabase
        .from('editions')
        .select('*')
        .eq('id', selectedEdition.id)
        .single();
      if (refreshed) {
        await loadEditionDetails(refreshed as Edition);
      }
      showToast('ok', 'စာစောင်ကို Archive သိမ်းဆည်းပြီးပါပြီ။');
    } catch (err: unknown) {
      showToast(
        'err',
        err instanceof Error ? err.message : 'Archive လုပ်၍မရပါ။',
      );
      setArchiveConfirmOpen(false);
    } finally {
      setArchiving(false);
    }
  };

  const handleConfirmDeleteDraft = async () => {
    if (!supabase || !selectedEdition) return;
    setDeletingDraft(true);
    try {
      const deletedId = selectedEdition.id;
      const { error } = await supabase
        .from('editions')
        .delete()
        .eq('id', deletedId);
      if (error) throw new Error(error.message);

      setDeleteDraftOpen(false);
      setDrawerRefreshToken((n) => n + 1);
      const list = await loadRecentEditions();
      if (list.length > 0) {
        await loadEditionDetails(list[0]);
      } else {
        setSelectedEdition(null);
        setMetaForm(null);
        setArticles([]);
        setPlacements([]);
        setPickerItems([]);
      }
      showToast('ok', 'Draft စာစောင်ကို ဖျက်ပြီးပါပြီ။');
    } catch (err: unknown) {
      showToast(
        'err',
        err instanceof Error ? err.message : 'Draft ဖျက်၍မရပါ။',
      );
      setDeleteDraftOpen(false);
    } finally {
      setDeletingDraft(false);
    }
  };

  const pickerMap = useMemo(() => {
    const map = new Map<string, CmsAdPickerItem>();
    pickerItems.forEach((item) => map.set(item.contract_id, item));
    return map;
  }, [pickerItems]);

  const previewAds = useMemo<RenderableAd[]>(() => {
    return placements.map((p) => {
      if (p.is_billed && p.snapshot_json) {
        return {
          id: p.id,
          contract_id: p.snapshot_json.contract_id,
          advertiser_name: p.snapshot_json.advertiser_name,
          slot_type: p.snapshot_json.slot_type,
          title: p.snapshot_json.title,
          body_copy: p.snapshot_json.body_copy,
          image_url: p.snapshot_json.image_url,
          cta_type: p.snapshot_json.cta_type,
          cta_value: p.snapshot_json.cta_value,
        };
      }
      const live = pickerMap.get(p.ad_contract_id);
      if (live) {
        return {
          id: p.id,
          contract_id: live.contract_id,
          advertiser_name: live.advertiser_name,
          slot_type: p.slot_type,
          title: live.title,
          body_copy: live.body_copy,
          image_url: live.image_url,
          cta_type: live.cta_type,
          cta_value: live.cta_value,
        };
      }
      return {
        id: p.id,
        contract_id: p.ad_contract_id,
        advertiser_name: 'ကြော်ငြာရှင်',
        slot_type: p.slot_type,
        title: 'ကြော်ငြာအချက်အလက်',
        body_copy: null,
        image_url: null,
        cta_type: 'none',
        cta_value: null,
      };
    });
  }, [placements, pickerMap]);

  const previewEdition = useMemo(() => {
    if (!selectedEdition) return null;
    if (!metaForm) return selectedEdition;
    return {
      ...selectedEdition,
      edition_date: metaForm.edition_date || selectedEdition.edition_date,
      volume_no: Number(metaForm.volume_no) || selectedEdition.volume_no,
      issue_no: Number(metaForm.issue_no) || selectedEdition.issue_no,
      myanmar_era_date: metaForm.myanmar_era_date.trim() || null,
      weather_note: metaForm.weather_note.trim() || null,
      editor_note: metaForm.editor_note.trim() || null,
    };
  }, [selectedEdition, metaForm]);

  const desktopEditorTab: EditorTab =
    activeTab === 'preview' ? 'articles' : activeTab;

  return (
    <AppShell
      title="သတင်းစာ ထုတ်ဝေမှု CMS"
      subtitle="သတင်း/ဓာတ်ပုံများ စီစဉ်၊ Issue Credit လက်ကျန်စစ်ပြီးသား ကြော်ငြာများ ရွေးထည့်ကာ Manual Publish ပြုလုပ်နိုင်ပါသည်။"
    >
      {/* Toast Notification */}
      {toast && (
        <div
          className={`mb-4 p-3 border flex items-start justify-between gap-3 text-sm font-ui ${
            toast.type === 'ok'
              ? 'border-brass bg-brass-soft text-ink'
              : 'border-crimson bg-crimson-soft text-crimson'
          }`}
        >
          <div className="flex items-start gap-2">
            {toast.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-brass shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-crimson shrink-0 mt-0.5" />
            )}
            <span>{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-ink-faint hover:text-ink shrink-0"
            aria-label="ပိတ်မည်"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Edition Control Toolbar */}
      <div className="paper-sheet p-4 mb-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="vintage-btn-secondary !py-2 !px-3 text-xs"
          >
            <FolderOpen className="w-4 h-4 text-crimson" />
            <span>စာစောင်အားလုံး စာရင်း</span>
          </button>

          {recentEditions.length > 0 && (
            <select
              value={selectedEdition?.id ?? ''}
              onChange={(e) => {
                const target = recentEditions.find(
                  (ed) => ed.id === e.target.value,
                );
                if (target) requestSelectEdition(target);
              }}
              className="vintage-input !w-auto !py-2 !px-3 text-xs font-bold min-w-[230px]"
              aria-label="စာစောင်ရွေးချယ်ရန်"
            >
              {recentEditions.map((ed) => (
                <option key={ed.id} value={ed.id}>
                  အတွဲ {toMyanmarDigits(ed.volume_no)} • အမှတ်{' '}
                  {toMyanmarDigits(ed.issue_no)} ({ed.edition_date}) —{' '}
                  {EDITION_STATUS_LABELS[ed.status]}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={requestOpenNewModal}
            className="vintage-btn-dark !py-2 !px-3 text-xs"
          >
            <Plus className="w-4 h-4" />
            <span>စာစောင်အသစ်</span>
          </button>
        </div>

        {/* Status & Publish Actions */}
        {selectedEdition && (
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`text-xs font-bold font-ui px-2.5 py-1 border ${
                selectedEdition.status === 'draft'
                  ? 'border-crimson bg-crimson-soft text-crimson'
                  : selectedEdition.status === 'published'
                    ? 'border-brass bg-brass-soft text-ink'
                    : 'border-rule bg-parchment-dark text-ink-muted'
              }`}
            >
              {EDITION_STATUS_LABELS[selectedEdition.status]}
            </span>

            {hasUnsavedChanges && (
              <span className="text-[11px] font-bold font-ui text-crimson">
                • မသိမ်းရသေးသော ပြင်ဆင်မှုရှိသည်
              </span>
            )}

            {selectedEdition.status === 'draft' && (
              <>
                <button
                  type="button"
                  onClick={() => setDeleteDraftOpen(true)}
                  className="vintage-btn-secondary !py-2 !px-3 text-xs text-crimson"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Draft ဖျက်</span>
                </button>
                <button
                  type="button"
                  disabled={articles.length === 0 || hasUnsavedChanges}
                  onClick={() => setPublishModalOpen(true)}
                  className="vintage-btn-primary !py-2 !px-4 text-xs"
                  title={
                    articles.length === 0
                      ? 'သတင်း အနည်းဆုံး ၁ ပုဒ် ထည့်ပါ'
                      : hasUnsavedChanges
                        ? 'မသိမ်းရသေးသော ပြင်ဆင်မှုများကို အရင် Save လုပ်ပါ'
                        : 'ယခု ထုတ်ဝေမည်'
                  }
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>ယခု ထုတ်ဝေမည် (Publish Now)</span>
                </button>
              </>
            )}

            {selectedEdition.status === 'published' && isManager && (
              <button
                type="button"
                onClick={() => setArchiveConfirmOpen(true)}
                className="vintage-btn-secondary !py-2 !px-3 text-xs"
              >
                <Archive className="w-3.5 h-3.5 text-crimson" />
                <span>Archive သိမ်းမည်</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Content Area */}
      {loadingInitial ? (
        <div className="paper-sheet py-16 flex flex-col items-center justify-center gap-3 text-sm font-ui text-ink-muted">
          <Loader2 className="w-6 h-6 animate-spin text-crimson" />
          <span>စာစောင်အချက်အလက်များ ဖွင့်နေပါသည်...</span>
        </div>
      ) : !selectedEdition || !previewEdition ? (
        <div className="paper-sheet py-16 px-6 text-center">
          <FileText className="w-12 h-12 mx-auto text-crimson/70 mb-3" />
          <h2 className="text-2xl font-bold text-ink mb-2">
            ပထမဆုံး စာစောင်ကို စတင်ဖန်တီးပါ
          </h2>
          <p className="text-sm font-ui text-ink-muted max-w-md mx-auto mb-6">
            ယခုအချိန်ထိ ဖန်တီးထားသော သတင်းစာစောင် မရှိသေးပါ။ 「စာစောင်အသစ်」
            ခလုတ်ကို နှိပ်ပြီး အတွဲ (၁) • အမှတ် (၁) Draft စတင်လိုက်ပါ။
          </p>
          <button
            type="button"
            onClick={() => setNewModalOpen(true)}
            className="vintage-btn-primary"
          >
            <Plus className="w-4 h-4" />
            <span>ပထမဆုံး Draft ဖန်တီးမည်</span>
          </button>
        </div>
      ) : (
        <>
          {/* Mobile / Tablet Tabs */}
          <div className="xl:hidden flex flex-wrap gap-1.5 mb-4">
            {(
              [
                {
                  id: 'articles',
                  label: `အကြောင်းအရာ (${toMyanmarDigits(articles.length)})`,
                  icon: FileText,
                },
                {
                  id: 'ads',
                  label: `ကြော်ငြာ (${toMyanmarDigits(placements.length)})`,
                  icon: Megaphone,
                },
                { id: 'meta', label: 'စာစောင်အချက်အလက်', icon: Settings2 },
                { id: 'preview', label: 'Live Preview', icon: Eye },
              ] as Array<{
                id: MobileTab;
                label: string;
                icon: typeof FileText;
              }>
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold font-ui border ${
                  activeTab === id
                    ? 'bg-crimson text-parchment-light border-crimson-dark'
                    : 'bg-parchment-light text-ink border-rule'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {loadingDetails ? (
            <div className="paper-sheet py-14 flex items-center justify-center gap-2 text-sm font-ui text-ink-muted">
              <Loader2 className="w-5 h-5 animate-spin text-crimson" />
              <span>စာစောင် အသေးစိတ် ဖတ်နေပါသည်...</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              {/* Left Editor Pane */}
              <div
                className={`xl:col-span-7 paper-sheet p-4 sm:p-5 ${
                  activeTab === 'preview' ? 'hidden xl:block' : 'block'
                }`}
              >
                {/* Desktop Sub-Tabs */}
                <div className="hidden xl:flex items-center justify-between gap-2 pb-3 mb-4 border-b-2 border-ink">
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        {
                          id: 'articles',
                          label: `အကြောင်းအရာ (${toMyanmarDigits(articles.length)})`,
                          icon: FileText,
                        },
                        {
                          id: 'ads',
                          label: `ကြော်ငြာ (${toMyanmarDigits(placements.length)})`,
                          icon: Megaphone,
                        },
                        {
                          id: 'meta',
                          label: 'စာစောင်အချက်အလက်',
                          icon: Settings2,
                        },
                      ] as Array<{
                        id: EditorTab;
                        label: string;
                        icon: typeof FileText;
                      }>
                    ).map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setActiveTab(id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold font-ui border transition-colors ${
                          desktopEditorTab === id
                            ? 'bg-ink text-parchment-light border-ink'
                            : 'bg-parchment text-ink-muted border-rule hover:border-ink'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => void loadEditionDetails(selectedEdition)}
                    className="p-1.5 border border-rule bg-parchment text-ink-muted hover:text-ink"
                    title="ပြန်လည်ဖတ်ရှုမည်"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>

                {desktopEditorTab === 'articles' && (
                  <ArticleBlockEditor
                    editionId={selectedEdition.id}
                    editionStatus={selectedEdition.status}
                    articles={articles}
                    dirtyIds={dirtyArticleIds}
                    savingIds={savingArticleIds}
                    addingLayout={addingLayout}
                    moving={movingArticles}
                    onAddArticle={handleAddArticle}
                    onUpdateLocal={handleUpdateArticleLocal}
                    onSaveArticle={handleSaveArticle}
                    onSaveAllDirty={handleSaveAllDirtyArticles}
                    onDeleteArticle={handleDeleteArticle}
                    onMoveArticle={handleMoveArticle}
                    onImageSaved={handleImageSaved}
                  />
                )}

                {desktopEditorTab === 'ads' && (
                  <AdPickerPanel
                    editionStatus={selectedEdition.status}
                    placements={placements}
                    pickerItems={pickerItems}
                    loadingPicker={loadingPicker}
                    pickerError={pickerError}
                    busyContractId={busyContractId}
                    onRefreshPicker={() => loadAdPicker(selectedEdition.id)}
                    onPlaceAd={handlePlaceAd}
                    onRemovePlacement={handleRemovePlacement}
                  />
                )}

                {desktopEditorTab === 'meta' && metaForm && (
                  <div className="space-y-4">
                    {selectedEdition.published_at && (
                      <div className="p-3 border border-brass bg-brass-soft text-xs font-ui text-ink">
                        ထုတ်ဝေခဲ့သည့် အချိန် —{' '}
                        <strong>
                          {formatDateTimeShort(selectedEdition.published_at)}
                        </strong>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold font-ui text-ink mb-1">
                          ထုတ်ဝေသည့် ရက်စွဲ
                        </label>
                        <input
                          type="date"
                          disabled={selectedEdition.status === 'archived'}
                          value={metaForm.edition_date}
                          onChange={(e) => {
                            const nextDate = e.target.value;
                            const autoMyanmarDate = nextDate
                              ? formatMyanmarEraDate(nextDate)
                              : '';
                            setMetaForm({
                              ...metaForm,
                              edition_date: nextDate,
                              myanmar_era_date: nextDate
                                ? autoMyanmarDate || metaForm.myanmar_era_date
                                : '',
                            });
                            setMetaDirty(true);
                          }}
                          className="vintage-input !py-2 text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold font-ui text-ink mb-1">
                          အတွဲ (Volume)
                        </label>
                        <input
                          type="number"
                          min={1}
                          disabled={selectedEdition.status === 'archived'}
                          value={metaForm.volume_no}
                          onChange={(e) => {
                            setMetaForm({
                              ...metaForm,
                              volume_no: e.target.value,
                            });
                            setMetaDirty(true);
                          }}
                          className="vintage-input !py-2 text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold font-ui text-ink mb-1">
                          အမှတ်စဉ် (Issue)
                        </label>
                        <input
                          type="number"
                          min={1}
                          disabled={selectedEdition.status === 'archived'}
                          value={metaForm.issue_no}
                          onChange={(e) => {
                            setMetaForm({
                              ...metaForm,
                              issue_no: e.target.value,
                            });
                            setMetaDirty(true);
                          }}
                          className="vintage-input !py-2 text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="block text-xs font-bold font-ui text-ink">
                          မြန်မာသက္ကရာဇ် ရက်စွဲ
                        </label>
                        {selectedEdition.status !== 'archived' && (
                          <button
                            type="button"
                            onClick={handleRecalculateMetaMyanmarDate}
                            disabled={!metaForm.edition_date}
                            className="inline-flex items-center gap-1 text-[11px] font-bold font-ui text-crimson hover:underline disabled:opacity-40"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>ပြန်တွက်</span>
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        disabled={selectedEdition.status === 'archived'}
                        value={metaForm.myanmar_era_date}
                        onChange={(e) => {
                          setMetaForm({
                            ...metaForm,
                            myanmar_era_date: e.target.value,
                          });
                          setMetaDirty(true);
                        }}
                        placeholder="ဥပမာ — ၁၃၈၈ ခုနှစ်၊ နတ်တော်လဆုတ် ၇ ရက်၊ ကြာသပတေးနေ့"
                        className="vintage-input !py-2 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold font-ui text-ink mb-1">
                        မိုးလေဝသ / ခေါင်းစီးမှတ်စု
                      </label>
                      <input
                        type="text"
                        disabled={selectedEdition.status === 'archived'}
                        value={metaForm.weather_note}
                        onChange={(e) => {
                          setMetaForm({
                            ...metaForm,
                            weather_note: e.target.value,
                          });
                          setMetaDirty(true);
                        }}
                        placeholder="ဥပမာ — မန္တလေး: နေသာ၊ ၂၇°C"
                        className="vintage-input !py-2 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold font-ui text-ink mb-1">
                        အယ်ဒီတာ့ မှတ်ချက်
                      </label>
                      <textarea
                        rows={3}
                        disabled={selectedEdition.status === 'archived'}
                        value={metaForm.editor_note}
                        onChange={(e) => {
                          setMetaForm({
                            ...metaForm,
                            editor_note: e.target.value,
                          });
                          setMetaDirty(true);
                        }}
                        className="vintage-input !py-2 text-sm"
                      />
                    </div>

                    {selectedEdition.status !== 'archived' && (
                      <div className="pt-2 flex justify-end border-t border-rule">
                        <button
                          type="button"
                          disabled={savingMeta || !metaDirty}
                          onClick={() => void handleSaveMetadata()}
                          className="vintage-btn-primary"
                        >
                          {savingMeta ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Save className="w-4 h-4" />
                          )}
                          <span>
                            {savingMeta
                              ? 'သိမ်းနေပါသည်...'
                              : metaDirty
                                ? 'စာစောင်အချက်အလက် သိမ်းမည်'
                                : 'သိမ်းပြီး ✓'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right Live Preview Pane */}
              <div
                className={`xl:col-span-5 xl:sticky xl:top-20 space-y-3 ${
                  activeTab === 'preview' ? 'block' : 'hidden xl:block'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 bg-parchment border border-rule px-3 py-2">
                  <span className="text-xs font-bold font-ui text-ink flex items-center gap-1.5">
                    <Eye className="w-4 h-4 text-crimson" />
                    <span>Live Preview (စာဖတ်သူ မြင်ကွင်း)</span>
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPreviewMode('mobile')}
                      className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold font-ui border ${
                        previewMode === 'mobile'
                          ? 'bg-ink text-parchment-light border-ink'
                          : 'bg-parchment-light text-ink-muted border-rule'
                      }`}
                    >
                      <Smartphone className="w-3 h-3" />
                      <span>ဖုန်း</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode('broadsheet')}
                      className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold font-ui border ${
                        previewMode === 'broadsheet'
                          ? 'bg-ink text-parchment-light border-ink'
                          : 'bg-parchment-light text-ink-muted border-rule'
                      }`}
                    >
                      <Monitor className="w-3 h-3" />
                      <span>အပြည့်</span>
                    </button>
                  </div>
                </div>

                <div className="max-h-[calc(100vh-140px)] overflow-y-auto pb-4 pr-1">
                  <NewspaperSheet
                    edition={previewEdition}
                    articles={articles}
                    ads={previewAds}
                    viewMode={previewMode}
                    interactiveAds={false}
                  />
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Drawers & Modals */}
      <EditionListDrawer
        open={drawerOpen}
        selectedEditionId={selectedEdition?.id ?? null}
        refreshToken={drawerRefreshToken}
        onClose={() => setDrawerOpen(false)}
        onSelectEdition={requestSelectEdition}
        onOpenNewEdition={requestOpenNewModal}
      />

      <NewEditionModal
        open={newModalOpen}
        latestEdition={recentEditions[0] ?? null}
        recentEditions={recentEditions}
        onClose={() => setNewModalOpen(false)}
        onCreated={(ed, warning) => void handleEditionCreated(ed, warning)}
      />

      {/* Custom Publish Confirmation Modal (lists exact Issue Credits to be deducted) */}
      {publishModalOpen && selectedEdition && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="paper-sheet w-full max-w-lg p-6">
            <div className="flex items-start justify-between gap-3 pb-3 border-b-2 border-ink">
              <div className="flex items-center gap-2 text-crimson">
                <Send className="w-5 h-5" />
                <h2 className="text-xl font-bold text-ink">
                  စာစောင်ကို ယခု ထုတ်ဝေမည်လား?
                </h2>
              </div>
              <button
                type="button"
                disabled={publishing}
                onClick={() => setPublishModalOpen(false)}
                className="p-1 text-ink-faint hover:text-ink"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm font-ui">
              <div className="p-3 border border-rule bg-parchment/70 space-y-1">
                <p className="font-bold text-ink">
                  အတွဲ ({toMyanmarDigits(selectedEdition.volume_no)}) • အမှတ် (
                  {toMyanmarDigits(selectedEdition.issue_no)})
                </p>
                <p className="text-xs text-ink-muted">
                  {formatEditionDateDisplay(selectedEdition.edition_date)} • သတင်း{' '}
                  {toMyanmarDigits(articles.length)} ပုဒ် • ကြော်ငြာ{' '}
                  {toMyanmarDigits(placements.length)} ခု
                </p>
              </div>

              {placements.length > 0 ? (
                <div className="border border-crimson/40 bg-crimson-soft/40 p-3">
                  <p className="text-xs font-bold text-crimson mb-1.5">
                    အောက်ပါ ကြော်ငြာများမှ Issue Credit ၁ စောင်စီ နှုတ်ယူပါမည်—
                  </p>
                  <ul className="space-y-1 text-xs text-ink list-disc pl-5 max-h-36 overflow-y-auto">
                    {placements.map((p) => {
                      const live = pickerMap.get(p.ad_contract_id);
                      return (
                        <li key={p.id}>
                          <strong>{live?.title ?? 'ကြော်ငြာ'}</strong> (
                          {SLOT_LABELS[p.slot_type]})
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : (
                <p className="text-xs text-ink-muted">
                  ဤစာစောင်တွင် ကြော်ငြာမပါဝင်ပါ (Credit နှုတ်ယူမှု မရှိပါ)။
                </p>
              )}

              <p className="text-xs text-crimson font-bold leading-relaxed">
                သတိပြုရန် — ထုတ်ဝေပြီးပါက Draft သို့ ပြန်ပြောင်း၍ မရဘဲ ကြော်ငြာ
                Credit နှုတ်ယူမှုများ အပြီးအပိုင် အတည်ဖြစ်သွားပါမည်။
              </p>
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                disabled={publishing}
                onClick={() => setPublishModalOpen(false)}
                className="vintage-btn-secondary"
              >
                ပြန်စစ်ဦးမည်
              </button>
              <button
                type="button"
                disabled={publishing}
                onClick={() => void handleConfirmPublish()}
                className="vintage-btn-primary"
              >
                {publishing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>
                  {publishing
                    ? 'ထုတ်ဝေနေပါသည်...'
                    : 'အတည်ပြု၍ ထုတ်ဝေမည်'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={archiveConfirmOpen}
        title="ဤစာစောင်ကို Archive သိမ်းမည်လား?"
        description="Archive လုပ်ပြီးပါက သတင်းနှင့် ကြော်ငြာအားလုံးကို ဖတ်ရှုကြည့်ရုံသာ ရရှိပြီး အပြီးအပိုင် ပိတ်သိမ်းသွားပါမည်။"
        confirmLabel="Archive သိမ်းမည်"
        variant="primary"
        busy={archiving}
        onConfirm={() => void handleConfirmArchive()}
        onCancel={() => setArchiveConfirmOpen(false)}
      />

      <ConfirmDialog
        open={deleteDraftOpen}
        title="Draft စာစောင်ကို ဖျက်မည်လား?"
        description="ဤ Draft အတွင်းရှိ သတင်းများနှင့် ကြော်ငြာချိတ်ဆက်မှုများကို ဖယ်ရှားပါမည်။ (ကြော်ငြာ Issue Credit များကို မနှုတ်ပါ။)"
        confirmLabel="Draft ဖျက်မည်"
        variant="danger"
        busy={deletingDraft}
        onConfirm={() => void handleConfirmDeleteDraft()}
        onCancel={() => setDeleteDraftOpen(false)}
      />

      <ConfirmDialog
        open={pendingEditionSwitch !== null || pendingOpenNew}
        title="မသိမ်းရသေးသော ပြင်ဆင်မှုများ ရှိနေပါသည်"
        description="လက်ရှိစာစောင်တွင် Save မလုပ်ရသေးသော ပြင်ဆင်မှုများ ရှိနေပါသည်။ မသိမ်းဘဲ ဆက်သွားလျှင် အဆိုပါပြင်ဆင်မှုများ ပျောက်ဆုံးပါမည်။"
        confirmLabel="မသိမ်းဘဲ ဆက်သွားမည်"
        cancelLabel="ပြန်သိမ်းဦးမည်"
        variant="danger"
        onConfirm={handleConfirmDiscard}
        onCancel={() => {
          setPendingEditionSwitch(null);
          setPendingOpenNew(false);
        }}
      />
    </AppShell>
  );
}