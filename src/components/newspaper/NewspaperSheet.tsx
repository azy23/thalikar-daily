import { AlertTriangle, Newspaper, Quote } from 'lucide-react';
import { APP_NAME } from '../../lib/supabase';
import { formatEditionDateDisplay, toMyanmarDigits } from '../../lib/formatters';
import {
  IMAGE_FILTER_CLASS,
  SECTION_LABELS,
} from '../../lib/newspaperConstants';
import type { Article, Edition } from '../../types/database';
import { ThalikarEmblem } from './ThalikarEmblem';
import { VintageAdCard } from './VintageAdCard';
import type { RenderableAd } from './VintageAdCard';

interface NewspaperSheetProps {
  edition: Pick<
    Edition,
    | 'edition_date'
    | 'volume_no'
    | 'issue_no'
    | 'myanmar_era_date'
    | 'weather_note'
    | 'editor_note'
    | 'status'
  >;
  articles: Article[];
  ads: RenderableAd[];
  viewMode?: 'mobile' | 'broadsheet';
  interactiveAds?: boolean;
  onAdClick?: (ad: RenderableAd) => void;
}

export function NewspaperSheet({
  edition,
  articles,
  ads,
  viewMode = 'mobile',
  interactiveAds = false,
  onAdClick,
}: NewspaperSheetProps) {
  const isBroadsheet = viewMode === 'broadsheet';

  const earAds = ads.filter((a) => a.slot_type === 'ear_box');
  const sponsorAds = ads.filter((a) => a.slot_type === 'edition_sponsor');
  const inlineAds = ads.filter((a) => a.slot_type === 'inline_box');
  const fullPageAds = ads.filter((a) => a.slot_type === 'full_page');
  const classifiedAds = ads.filter((a) => a.slot_type === 'classified');

  const heroArticles = articles.filter((a) => a.layout_type === 'hero');
  const bodyArticles = articles.filter((a) => a.layout_type !== 'hero');
  const hasBreaking = articles.some((a) => a.is_breaking);

  const leftEar = earAds[0] ?? null;
  const rightEar = earAds[1] ?? null;
  const extraEarAds = earAds.slice(2);

  // Interleave inline ads naturally (one after every 2 body articles)
  const feedItems: Array<
    | { kind: 'article'; data: Article }
    | { kind: 'ad'; data: RenderableAd }
  > = [];

  let inlineIdx = 0;
  bodyArticles.forEach((article, idx) => {
    feedItems.push({ kind: 'article', data: article });
    if ((idx + 1) % 2 === 0 && inlineIdx < inlineAds.length) {
      feedItems.push({ kind: 'ad', data: inlineAds[inlineIdx] });
      inlineIdx += 1;
    }
  });
  while (inlineIdx < inlineAds.length) {
    feedItems.push({ kind: 'ad', data: inlineAds[inlineIdx] });
    inlineIdx += 1;
  }

  const renderArticle = (article: Article, isHero = false) => {
    const filterClass =
      IMAGE_FILTER_CLASS[article.image_filter] ?? 'img-filter-sepia-bw';
    const rawSectionKey = (article.section ?? '').trim().toLowerCase();
    const sectionLabel =
      SECTION_LABELS[rawSectionKey] || article.section?.trim() || 'အထွေထွေ';

    if (article.layout_type === 'quote') {
      return (
        <article
          key={article.id}
          className="flex flex-col border-y-2 border-ink bg-parchment-dark/25 px-4 py-4 text-center"
        >
          <Quote className="w-5 h-5 text-crimson mx-auto mb-1.5" />
          <h3
            className={`font-bold text-ink leading-[1.75] break-words ${
              isBroadsheet ? 'text-base sm:text-lg' : 'text-[15px]'
            }`}
          >
            “{article.headline}”
          </h3>
          {article.body && (
            <p className="text-xs font-ui text-ink-muted mt-2 whitespace-pre-line leading-relaxed break-words">
              {article.body}
            </p>
          )}
          {article.subheadline && (
            <p className="text-[11px] font-ui font-bold text-crimson mt-2 leading-relaxed">
              — {article.subheadline}
            </p>
          )}
        </article>
      );
    }

    if (article.layout_type === 'notice') {
      return (
        <article
          key={article.id}
          className="flex flex-col border-2 border-ink/80 bg-brass-soft/70 p-3.5"
        >
          <div className="relative z-10 flex flex-wrap items-center gap-2 mb-3.5 pb-0.5">
            <span className="inline-flex items-center text-[11px] font-ui font-bold leading-[1.6] bg-ink text-parchment-light px-2.5 py-1 overflow-visible">
              အသိပေးချက်
            </span>
            {article.is_breaking && (
              <span className="inline-flex items-center text-[11px] font-ui font-bold leading-[1.6] text-crimson border border-crimson px-2 py-1 overflow-visible">
                အရေးကြီး
              </span>
            )}
          </div>
          <h3 className="relative z-0 bg-transparent m-0 pt-1 text-base font-bold text-ink leading-[1.7] break-words">
            {article.headline}
          </h3>
          {article.body && (
            <p className="text-xs font-ui text-ink-muted mt-2 whitespace-pre-line leading-relaxed break-words">
              {article.body}
            </p>
          )}
          {article.image_url && (
            <figure className="mt-3">
              <img
                src={article.image_url}
                alt={article.image_caption || article.headline}
                className={`w-full max-h-60 object-cover border border-ink/60 ${filterClass}`}
              />
              {article.image_caption && (
                <figcaption className="text-[10px] font-ui text-ink-faint mt-1.5 italic leading-relaxed">
                  {article.image_caption}
                </figcaption>
              )}
            </figure>
          )}
        </article>
      );
    }

    if (article.layout_type === 'cartoon') {
      return (
        <article
          key={article.id}
          className="flex flex-col border border-ink bg-parchment-light p-3"
        >
          <p className="text-[11px] font-ui font-bold text-crimson border-b border-rule pb-1.5 mb-3 leading-[1.6]">
            ကာတွန်း / ဓာတ်ပုံမှတ်တမ်း
          </p>
          <h3 className="relative z-0 bg-transparent m-0 pt-0.5 text-base font-bold text-ink leading-[1.7] mb-2.5 break-words">
            {article.headline}
          </h3>
          {article.image_url ? (
            <figure>
              <img
                src={article.image_url}
                alt={article.image_caption || article.headline}
                className={`w-full max-h-80 object-contain bg-parchment border border-ink/60 ${filterClass}`}
              />
              {article.image_caption && (
                <figcaption className="text-[11px] font-ui text-ink-muted mt-1.5 text-center leading-relaxed">
                  {article.image_caption}
                </figcaption>
              )}
            </figure>
          ) : (
            <div className="h-32 border border-dashed border-rule bg-parchment/60 flex items-center justify-center text-xs font-ui text-ink-faint">
              ပုံထည့်သွင်းရန် ကျန်နေပါသေးသည်
            </div>
          )}
          {article.body && (
            <p className="text-xs font-ui text-ink-muted mt-2.5 whitespace-pre-line leading-relaxed break-words">
              {article.body}
            </p>
          )}
        </article>
      );
    }

    // hero or standard
    return (
      <article
        key={article.id}
        className={`flex flex-col ${
          isHero ? 'pb-5 border-b-2 border-ink' : 'pb-4 border-b border-rule'
        }`}
      >
        <div className="relative z-10 flex flex-wrap items-center gap-2 mb-4 pb-1">
          {article.is_breaking && (
            <span className="inline-flex items-center gap-1 text-[11px] font-ui font-bold leading-[1.6] bg-crimson text-parchment-light px-2.5 py-1 overflow-visible">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              <span>သတင်းထူး</span>
            </span>
          )}
          <span className="inline-flex items-center text-[11px] font-ui font-bold leading-[1.6] text-ink border border-ink/50 bg-parchment px-2.5 py-1 overflow-visible">
            {sectionLabel}
          </span>
        </div>

        <h2
          className={`relative z-0 bg-transparent m-0 pt-1 font-bold text-ink break-words ${
            isHero
              ? isBroadsheet
                ? 'text-[22px] sm:text-[26px] leading-[1.8]'
                : 'text-[20px] leading-[1.8]'
              : isBroadsheet
                ? 'text-lg leading-[1.7]'
                : 'text-base leading-[1.7]'
          }`}
        >
          {article.headline}
        </h2>

        {article.subheadline && (
          <p
            className={`font-ui font-bold text-ink-muted mt-2 leading-[1.7] break-words ${
              isBroadsheet ? 'text-sm' : 'text-[13px]'
            }`}
          >
            {article.subheadline}
          </p>
        )}

        {article.image_url && (
          <figure className={isHero ? 'mt-4' : 'mt-3'}>
            <img
              src={article.image_url}
              alt={article.image_caption || article.headline}
              className={`w-full ${
                isHero ? 'max-h-72' : 'max-h-52'
              } object-cover border border-ink/70 ${filterClass}`}
            />
            {article.image_caption && (
              <figcaption className="text-[11px] font-ui text-ink-faint mt-1.5 italic leading-relaxed">
                {article.image_caption}
              </figcaption>
            )}
          </figure>
        )}

        {article.body && (
          <p
            className={`mt-3 text-ink whitespace-pre-line break-words ${
              isHero ? 'text-sm leading-relaxed' : 'text-[13px] leading-relaxed'
            }`}
          >
            {article.body}
          </p>
        )}
      </article>
    );
  };

  return (
    <div
      className={`paper-sheet mx-auto ${
        isBroadsheet ? 'w-full max-w-4xl p-5 sm:p-7' : 'w-full max-w-[400px] p-4'
      }`}
    >
      {/* Top Edition Metadata Strip */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-ui text-ink-muted pb-1.5 border-b border-ink">
        <span>
          အတွဲ ({toMyanmarDigits(edition.volume_no)}) • အမှတ် (
          {toMyanmarDigits(edition.issue_no)})
        </span>
        <span>{formatEditionDateDisplay(edition.edition_date)}</span>
        {edition.myanmar_era_date && (
          <span className="text-crimson font-bold">{edition.myanmar_era_date}</span>
        )}
      </div>

      {/* Masthead with optional Ear Boxes */}
      <header className="py-4 rule-double-b">
        <div
          className={`grid gap-3 items-center ${
            isBroadsheet && (leftEar || rightEar)
              ? 'grid-cols-1 md:grid-cols-[1fr_2fr_1fr]'
              : 'grid-cols-1'
          }`}
        >
          {isBroadsheet && leftEar && (
            <div className="hidden md:block">
              <VintageAdCard
                ad={leftEar}
                interactive={interactiveAds}
                onAdClick={onAdClick}
              />
            </div>
          )}

          <div className="text-center">
            <div className="inline-flex items-center justify-center gap-2.5">
              <ThalikarEmblem
                className={
                  isBroadsheet
                    ? 'w-14 h-14 text-crimson shrink-0'
                    : 'w-11 h-11 text-crimson shrink-0'
                }
              />
              <div className="text-left">
                <h1
                  className={
                    isBroadsheet
                      ? 'text-3xl sm:text-4xl font-bold text-ink tracking-wide leading-[1.5]'
                      : 'text-2xl font-bold text-ink tracking-wide leading-[1.5]'
                  }
                >
                  {APP_NAME}
                </h1>
                <p className="text-[10px] font-ui text-ink-muted mt-1 tracking-wider leading-relaxed">
                  နေ့စဉ်သတင်း • သုတ • ရသ • ရပ်ရွာကြော်ငြာစုံ
                </p>
              </div>
            </div>
          </div>

          {isBroadsheet && rightEar && (
            <div className="hidden md:block">
              <VintageAdCard
                ad={rightEar}
                interactive={interactiveAds}
                onAdClick={onAdClick}
              />
            </div>
          )}
        </div>

        {/* Mobile/narrow ear boxes */}
        {(leftEar || rightEar) && (
          <div
            className={`mt-3 grid grid-cols-2 gap-2 ${
              isBroadsheet ? 'md:hidden' : ''
            }`}
          >
            {leftEar && (
              <VintageAdCard
                ad={leftEar}
                interactive={interactiveAds}
                onAdClick={onAdClick}
              />
            )}
            {rightEar && (
              <VintageAdCard
                ad={rightEar}
                interactive={interactiveAds}
                onAdClick={onAdClick}
              />
            )}
          </div>
        )}

        {extraEarAds.length > 0 && (
          <div className="mt-2 grid grid-cols-2 gap-2">
            {extraEarAds.map((ad) => (
              <VintageAdCard
                key={ad.id}
                ad={ad}
                interactive={interactiveAds}
                onAdClick={onAdClick}
              />
            ))}
          </div>
        )}
      </header>

      {/* Sub-strip: Weather + Draft Stamp */}
      <div className="flex flex-wrap items-center justify-between gap-2 py-2 border-b border-rule text-[10px] font-ui">
        <span className="text-ink-muted">
          {edition.weather_note || 'မနက်ခင်း အထူးထုတ်ဝေစဉ်'}
        </span>
        <div className="flex items-center gap-1.5">
          {hasBreaking && (
            <span className="text-parchment-light bg-crimson px-1.5 py-0.5 font-bold">
              သတင်းထူးပါသည်
            </span>
          )}
          {edition.status === 'draft' && (
            <span className="border border-crimson text-crimson bg-crimson-soft px-1.5 py-0.5 font-bold">
              မူကြမ်း (မထုတ်ဝေရသေး)
            </span>
          )}
          {edition.status === 'archived' && (
            <span className="border border-ink/50 text-ink-muted bg-parchment-dark px-1.5 py-0.5 font-bold">
              Archive
            </span>
          )}
        </div>
      </div>

      {/* Edition Sponsor Banner */}
      {sponsorAds.length > 0 && (
        <div className="mt-3 space-y-2">
          {sponsorAds.map((ad) => (
            <VintageAdCard
              key={ad.id}
              ad={ad}
              interactive={interactiveAds}
              onAdClick={onAdClick}
            />
          ))}
        </div>
      )}

      {/* Main Content */}
      <div className="py-4 space-y-5">
        {articles.length === 0 && ads.length === 0 && (
          <div className="py-10 text-center border border-dashed border-rule bg-parchment/50">
            <Newspaper className="w-8 h-8 mx-auto text-ink-faint mb-2" />
            <p className="text-sm font-bold text-ink">
              သတင်းနှင့် ကြော်ငြာများ မထည့်ရသေးပါ
            </p>
            <p className="text-xs font-ui text-ink-muted mt-1">
              ဘယ်ဘက် Block Builder မှ ခေါင်းကြီးသတင်း စတင်ထည့်သွင်းပါ။
            </p>
          </div>
        )}

        {/* Hero Section */}
        {heroArticles.length > 0 && (
          <div className="space-y-5">
            {heroArticles.map((article) => renderArticle(article, true))}
          </div>
        )}

        {/* Body Articles & Interleaved Inline Ads */}
        {feedItems.length > 0 && (
          <div
            className={
              isBroadsheet
                ? 'grid grid-cols-1 md:grid-cols-2 gap-5 items-start'
                : 'space-y-4'
            }
          >
            {feedItems.map((item) =>
              item.kind === 'article' ? (
                <div key={`art-${item.data.id}`}>{renderArticle(item.data, false)}</div>
              ) : (
                <div
                  key={`ad-${item.data.id}`}
                  className={isBroadsheet ? 'md:col-span-2' : ''}
                >
                  <VintageAdCard
                    ad={item.data}
                    interactive={interactiveAds}
                    onAdClick={onAdClick}
                  />
                </div>
              ),
            )}
          </div>
        )}

        {/* Full-Page Poster Insert */}
        {fullPageAds.length > 0 && (
          <div className="space-y-4 pt-2">
            {fullPageAds.map((ad) => (
              <VintageAdCard
                key={ad.id}
                ad={ad}
                interactive={interactiveAds}
                onAdClick={onAdClick}
              />
            ))}
          </div>
        )}

        {/* Classifieds Grid */}
        {classifiedAds.length > 0 && (
          <section className="pt-3 border-t-2 border-ink">
            <h3 className="text-center text-xs font-bold font-ui text-crimson tracking-widest mb-2.5">
              — ကြော်ငြာတိုများ (Classifieds) —
            </h3>
            <div
              className={`grid gap-2 ${
                isBroadsheet ? 'grid-cols-2 md:grid-cols-3' : 'grid-cols-1'
              }`}
            >
              {classifiedAds.map((ad) => (
                <VintageAdCard
                  key={ad.id}
                  ad={ad}
                  interactive={interactiveAds}
                  onAdClick={onAdClick}
                />
              ))}
            </div>
          </section>
        )}

        {/* Editor's Note */}
        {edition.editor_note && (
          <div className="border-t border-rule pt-3 text-center">
            <p className="text-[10px] font-ui font-bold text-ink-muted">
              အယ်ဒီတာ့ မှတ်ချက်
            </p>
            <p className="text-xs font-ui text-ink-muted mt-1 italic whitespace-pre-line leading-relaxed">
              {edition.editor_note}
            </p>
          </div>
        )}
      </div>

      {/* Vintage Colophon Footer */}
      <footer className="pt-3 rule-double flex flex-wrap items-center justify-between gap-2 text-[10px] font-ui text-ink-faint">
        <span>{APP_NAME}</span>
        <span>အမှတ် ({toMyanmarDigits(edition.issue_no)})</span>
      </footer>
    </div>
  );
}