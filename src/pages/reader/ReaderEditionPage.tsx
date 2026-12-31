import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  LogIn,
  Monitor,
  Newspaper,
  Share2,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import { NewspaperSheet } from '../../components/newspaper/NewspaperSheet';
import { ThalikarEmblem } from '../../components/newspaper/ThalikarEmblem';
import type { RenderableAd } from '../../components/newspaper/VintageAdCard';
import {
  captureSourceTagFromSearch,
  trackAdClick,
  trackAdImpressionsOnce,
  trackScanOnce,
} from '../../lib/analytics';
import { toMyanmarDigits } from '../../lib/formatters';
import {
  loadEditionCache,
  loadLatestCachedEdition,
  saveEditionCache,
} from '../../lib/readerCache';
import { APP_NAME, supabase } from '../../lib/supabase';
import type {
  Article,
  Edition,
  EditionAdPlacement,
} from '../../types/database';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface AdjacentIssue {
  edition_date: string;
  issue_no: number;
}

function mapPlacementsToRenderableAds(
  placements: EditionAdPlacement[],
): RenderableAd[] {
  const ads: RenderableAd[] = [];
  placements.forEach((p) => {
    const snap = p.snapshot_json;
    if (!snap) return;
    ads.push({
      id: p.id,
      contract_id: snap.contract_id,
      advertiser_name: snap.advertiser_name,
      slot_type: snap.slot_type,
      title: snap.title,
      body_copy: snap.body_copy,
      image_url: snap.image_url,
      cta_type: snap.cta_type,
      cta_value: snap.cta_value,
    });
  });
  return ads;
}

export function ReaderEditionPage() {
  const { date } = useParams<{ date?: string }>();
  const location = useLocation();
  const isTodayRoute = !date;

  const [edition, setEdition] = useState<Edition | null>(null);
  const [articles, setArticles] = useState<Article[]>([]);
  const [ads, setAds] = useState<RenderableAd[]>([]);
  const [prevIssue, setPrevIssue] = useState<AdjacentIssue | null>(null);
  const [nextIssue, setNextIssue] = useState<AdjacentIssue | null>(null);
  const [loading, setLoading] = useState(true);
  const [isOfflineCopy, setIsOfflineCopy] = useState(false);
  const [notFoundMessage, setNotFoundMessage] = useState<string | null>(null);
  const [sourceTag, setSourceTag] = useState<string>('direct');
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  const [viewMode, setViewMode] = useState<'mobile' | 'broadsheet'>(() =>
    typeof window !== 'undefined' && window.innerWidth >= 768
      ? 'broadsheet'
      : 'mobile',
  );

  // Capture Android/Chrome PWA install prompt
  useEffect(() => {
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setInstallPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const loadEdition = useCallback(async () => {
    const activeTag = captureSourceTagFromSearch(location.search);
    setSourceTag(activeTag);
    setLoading(true);
    setIsOfflineCopy(false);
    setNotFoundMessage(null);
    setPrevIssue(null);
    setNextIssue(null);

    if (!isTodayRoute && (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date))) {
      setEdition(null);
      setArticles([]);
      setAds([]);
      setNotFoundMessage('စာစောင် ရက်စွဲပုံစံ မမှန်ကန်ပါ။');
      setLoading(false);
      return;
    }

    const fallbackFromCache = () => {
      const cached = isTodayRoute
        ? loadLatestCachedEdition()
        : date
          ? loadEditionCache(date)
          : null;
      if (cached) {
        setEdition(cached.edition);
        setArticles(cached.articles);
        setAds(cached.ads);
        setIsOfflineCopy(true);
        return true;
      }
      return false;
    };

    if (!supabase) {
      if (!fallbackFromCache()) {
        setEdition(null);
        setArticles([]);
        setAds([]);
        setNotFoundMessage('Supabase ချိတ်ဆက်မှု မပြည့်စုံသေးပါ။');
      }
      setLoading(false);
      return;
    }

    try {
      let targetEdition: Edition | null = null;

      if (isTodayRoute) {
        const { data: latestPub, error: pubErr } = await supabase
          .from('editions')
          .select('*')
          .eq('status', 'published')
          .order('edition_date', { ascending: false })
          .order('issue_no', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (pubErr) throw new Error(pubErr.message);

        if (latestPub) {
          targetEdition = latestPub as Edition;
        } else {
          // Graceful fallback: latest archived issue if none marked published
          const { data: latestArc, error: arcErr } = await supabase
            .from('editions')
            .select('*')
            .eq('status', 'archived')
            .order('edition_date', { ascending: false })
            .order('issue_no', { ascending: false })
            .limit(1)
            .maybeSingle();
          if (arcErr) throw new Error(arcErr.message);
          targetEdition = (latestArc as Edition | null) ?? null;
        }
      } else if (date) {
        const { data: byDate, error: dateErr } = await supabase
          .from('editions')
          .select('*')
          .eq('edition_date', date)
          .in('status', ['published', 'archived'])
          .maybeSingle();
        if (dateErr) throw new Error(dateErr.message);
        targetEdition = (byDate as Edition | null) ?? null;
      }

      if (!targetEdition) {
        setEdition(null);
        setArticles([]);
        setAds([]);
        setNotFoundMessage(
          isTodayRoute
            ? 'မကြာမီ ထုတ်ဝေဖြန့်ချိတော့မည် — ယခုအချိန်ထိ ထုတ်ဝေပြီးသား စာစောင် မရှိသေးပါ။'
            : `${date} ရက်စွဲဖြင့် ထုတ်ဝေထားသော စာစောင် မတွေ့ရှိပါ။`,
        );
        setLoading(false);
        return;
      }

      const [artRes, plcRes, prevRes, nextRes] = await Promise.all([
        supabase
          .from('articles')
          .select('*')
          .eq('edition_id', targetEdition.id)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true }),
        supabase
          .from('edition_ad_placements')
          .select('*')
          .eq('edition_id', targetEdition.id)
          .eq('is_billed', true)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true }),
        supabase
          .from('editions')
          .select('edition_date, issue_no')
          .in('status', ['published', 'archived'])
          .lt('issue_no', targetEdition.issue_no)
          .order('issue_no', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('editions')
          .select('edition_date, issue_no')
          .in('status', ['published', 'archived'])
          .gt('issue_no', targetEdition.issue_no)
          .order('issue_no', { ascending: true })
          .limit(1)
          .maybeSingle(),
      ]);

      if (artRes.error) throw new Error(artRes.error.message);
      if (plcRes.error) throw new Error(plcRes.error.message);

      const loadedArticles = (artRes.data as Article[]) ?? [];
      const loadedAds = mapPlacementsToRenderableAds(
        (plcRes.data as EditionAdPlacement[]) ?? [],
      );

      setEdition(targetEdition);
      setArticles(loadedArticles);
      setAds(loadedAds);
      setPrevIssue((prevRes.data as AdjacentIssue | null) ?? null);
      setNextIssue((nextRes.data as AdjacentIssue | null) ?? null);

      saveEditionCache({
        edition: targetEdition,
        articles: loadedArticles,
        ads: loadedAds,
      });

      // Record scan & ad impressions once per session (no StrictMode double counts)
      trackScanOnce(targetEdition.id, activeTag);
      if (loadedAds.length > 0) {
        trackAdImpressionsOnce(
          targetEdition.id,
          activeTag,
          loadedAds.map((a) => a.contract_id),
        );
      }
    } catch {
      if (!fallbackFromCache()) {
        setEdition(null);
        setArticles([]);
        setAds([]);
        setNotFoundMessage(
          'အင်တာနက်လိုင်း မကောင်းပါ သို့မဟုတ် အော့ဖ်လိုင်း မှတ်တမ်း မရှိသေးပါ။ လိုင်းပြန်ရလျှင် ထပ်မံဖွင့်ကြည့်ပါ။',
        );
      }
    } finally {
      setLoading(false);
    }
  }, [date, isTodayRoute, location.search]);

  useEffect(() => {
    void loadEdition();
  }, [loadEdition]);

  const handleAdClick = useCallback(
    (ad: RenderableAd) => {
      if (!edition || isOfflineCopy) return;
      trackAdClick(edition.id, sourceTag, ad.contract_id);
    },
    [edition, isOfflineCopy, sourceTag],
  );

  const handleShare = async () => {
    if (!edition) return;
    const shareUrl = `${window.location.origin}/edition/${edition.edition_date}`;
    const shareTitle = `${APP_NAME} — အမှတ် (${toMyanmarDigits(edition.issue_no)})`;

    if (navigator.share) {
      try {
        await navigator.share({ title: shareTitle, url: shareUrl });
        return;
      } catch {
        // User cancelled or share failed; fall back to copy
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareNotice('စာစောင်လင့်ခ်ကို ကူးယူပြီးပါပြီ');
    } catch {
      setShareNotice(shareUrl);
    }

    window.setTimeout(() => setShareNotice(null), 3000);
  };

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    try {
      await installPrompt.userChoice;
    } finally {
      setInstallPrompt(null);
    }
  };

  return (
    <div className="min-h-screen py-4 sm:py-6 px-3 sm:px-6">
      {/* Compact Top Reader Action Bar */}
      <div className="max-w-4xl mx-auto mb-3 flex flex-wrap items-center justify-between gap-2 text-xs font-ui">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/today"
            className="vintage-btn-secondary !py-1.5 !px-3 text-xs"
          >
            <Newspaper className="w-3.5 h-3.5 text-crimson" />
            <span>ယနေ့စာစောင်</span>
          </Link>
          <Link
            to="/archive"
            className="vintage-btn-secondary !py-1.5 !px-3 text-xs"
          >
            <Archive className="w-3.5 h-3.5 text-crimson" />
            <span>စာစောင်ဟောင်းများ</span>
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {edition && (
            <>
              <button
                type="button"
                onClick={() =>
                  setViewMode((prev) =>
                    prev === 'mobile' ? 'broadsheet' : 'mobile',
                  )
                }
                className="vintage-btn-secondary !py-1.5 !px-2.5 text-xs"
                title="မြင်ကွင်းပြောင်းမည်"
              >
                {viewMode === 'mobile' ? (
                  <>
                    <Monitor className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Broadsheet</span>
                  </>
                ) : (
                  <>
                    <Smartphone className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">ဖုန်းစတိုင်</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleShare()}
                className="vintage-btn-secondary !py-1.5 !px-2.5 text-xs"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>မျှဝေ</span>
              </button>
            </>
          )}

          {installPrompt && (
            <button
              type="button"
              onClick={() => void handleInstallPwa()}
              className="vintage-btn-primary !py-1.5 !px-2.5 text-xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>App ထည့်မည်</span>
            </button>
          )}

          <Link
            to="/login"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-ink-muted hover:text-crimson"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">ဝန်ထမ်း</span>
          </Link>
        </div>
      </div>

      {/* Transient Share Notice */}
      {shareNotice && (
        <div className="max-w-4xl mx-auto mb-3 p-2.5 border border-brass bg-brass-soft text-ink text-xs font-ui text-center font-bold">
          {shareNotice}
        </div>
      )}

      {/* Offline Banner */}
      {isOfflineCopy && (
        <div className="max-w-4xl mx-auto mb-3 p-2.5 border border-crimson/60 bg-crimson-soft text-crimson text-xs font-ui flex items-center justify-center gap-2 font-bold">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>
            အော့ဖ်လိုင်း (Offline) မှတ်တမ်းဖြင့် ဖော်ပြနေပါသည် — အင်တာနက်ရလျှင်
            စာစောင်အသစ် ပြန်လည်စစ်ဆေးပါမည်။
          </span>
        </div>
      )}

      {/* Body */}
      {loading ? (
        <div className="paper-sheet max-w-md mx-auto my-12 px-8 py-12 text-center">
          <ThalikarEmblem className="w-16 h-16 mx-auto text-crimson mb-3" />
          <p className="text-xl font-bold text-ink mb-2">{APP_NAME}</p>
          <div className="rule-double my-4" />
          <div className="inline-flex items-center gap-2 text-sm font-ui text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin text-crimson" />
            <span>သတင်းစာစောင် ဖွင့်နေပါသည်...</span>
          </div>
        </div>
      ) : !edition ? (
        <div className="paper-sheet max-w-2xl mx-auto p-8 sm:p-10 text-center">
          <ThalikarEmblem className="w-20 h-20 mx-auto text-crimson mb-3" />
          <h1 className="text-3xl font-bold text-ink mb-2">{APP_NAME}</h1>
          <div className="w-24 mx-auto rule-double my-4" />
          <p className="text-sm sm:text-base font-ui text-ink-muted leading-relaxed max-w-lg mx-auto">
            {notFoundMessage ?? 'စာစောင် မတွေ့ရှိပါ။'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/archive" className="vintage-btn-secondary">
              <Archive className="w-4 h-4" />
              <span>စာစောင်ဟောင်းများ</span>
            </Link>
            <Link to="/login" className="vintage-btn-primary">
              <LogIn className="w-4 h-4" />
              <span>CMS / စီမံခန့်ခွဲမှု ဝင်မည်</span>
            </Link>
          </div>
        </div>
      ) : (
        <>
          <NewspaperSheet
            edition={edition}
            articles={articles}
            ads={ads}
            viewMode={viewMode}
            interactiveAds={true}
            onAdClick={handleAdClick}
          />

          {/* Prev / Next Issue Navigation */}
          <nav
            className={`${
              viewMode === 'broadsheet' ? 'max-w-4xl' : 'max-w-[400px]'
            } mx-auto mt-4 flex flex-wrap items-center justify-between gap-2 text-xs font-ui`}
          >
            {prevIssue ? (
              <Link
                to={`/edition/${prevIssue.edition_date}`}
                className="vintage-btn-secondary !py-1.5 !px-3 text-xs"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>
                  အမှတ် ({toMyanmarDigits(prevIssue.issue_no)})
                </span>
              </Link>
            ) : (
              <span />
            )}

            <Link
              to="/archive"
              className="text-ink-muted hover:text-crimson font-bold underline underline-offset-4"
            >
              စာစောင်အားလုံး ကြည့်ရန်
            </Link>

            {nextIssue ? (
              <Link
                to={`/edition/${nextIssue.edition_date}`}
                className="vintage-btn-secondary !py-1.5 !px-3 text-xs"
              >
                <span>
                  အမှတ် ({toMyanmarDigits(nextIssue.issue_no)})
                </span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <span />
            )}
          </nav>
        </>
      )}
    </div>
  );
}