import {
  ExternalLink,
  MapPin,
  MessageCircle,
  Phone,
  Sparkles,
} from 'lucide-react';
import { CTA_LABELS, buildSafeAdHref } from '../../lib/newspaperConstants';
import type { CtaType, SlotType } from '../../types/database';

export interface RenderableAd {
  id: string;
  contract_id: string;
  advertiser_name: string;
  slot_type: SlotType;
  title: string;
  body_copy: string | null;
  image_url: string | null;
  cta_type: CtaType;
  cta_value: string | null;
}

interface VintageAdCardProps {
  ad: RenderableAd;
  interactive?: boolean;
  onAdClick?: (ad: RenderableAd) => void;
}

function renderCtaIcon(ctaType: CtaType) {
  switch (ctaType) {
    case 'tel':
      return <Phone className="w-3 h-3 shrink-0" />;
    case 'viber':
      return <MessageCircle className="w-3 h-3 shrink-0" />;
    case 'map':
      return <MapPin className="w-3 h-3 shrink-0" />;
    default:
      return <ExternalLink className="w-3 h-3 shrink-0" />;
  }
}

export function VintageAdCard({
  ad,
  interactive = false,
  onAdClick,
}: VintageAdCardProps) {
  const href = buildSafeAdHref(ad.cta_type, ad.cta_value);
  const ctaLabel = CTA_LABELS[ad.cta_type];

  const renderCta = (compact = false) => {
    if (!href || !ctaLabel) return null;

    const className = compact
      ? 'inline-flex items-center gap-1 text-[10px] font-bold font-ui text-crimson border border-crimson/60 bg-crimson-soft/60 px-2 py-0.5 hover:bg-crimson hover:text-parchment-light transition-colors'
      : 'inline-flex items-center gap-1.5 text-xs font-bold font-ui text-parchment-light bg-crimson border border-crimson-dark px-2.5 py-1 hover:bg-crimson-dark transition-colors';

    if (!interactive) {
      return (
        <span className={className} title="Live Preview">
          {renderCtaIcon(ad.cta_type)}
          <span>{ctaLabel}</span>
        </span>
      );
    }

    const isExternal = ad.cta_type === 'url' || ad.cta_type === 'map';

    return (
      <a
        href={href}
        target={isExternal ? '_blank' : undefined}
        rel={isExternal ? 'noopener noreferrer' : undefined}
        onClick={() => onAdClick?.(ad)}
        className={className}
      >
        {renderCtaIcon(ad.cta_type)}
        <span>{ctaLabel}</span>
      </a>
    );
  };

  if (ad.slot_type === 'ear_box') {
    return (
      <div className="border-2 border-ink/80 bg-parchment-light/90 p-2 text-center shadow-sm">
        <p className="text-[9px] font-ui font-bold text-crimson tracking-wide uppercase border-b border-rule pb-0.5 mb-1">
          ကြော်ငြာ
        </p>
        {ad.image_url && (
          <img
            src={ad.image_url}
            alt={ad.title}
            className="w-full h-14 object-cover mb-1 border border-rule img-filter-sepia-bw"
          />
        )}
        <p className="text-xs font-bold text-ink leading-snug line-clamp-2">
          {ad.title}
        </p>
        {ad.body_copy && (
          <p className="text-[10px] font-ui text-ink-muted mt-0.5 line-clamp-2 leading-snug">
            {ad.body_copy}
          </p>
        )}
        {href && <div className="mt-1.5 flex justify-center">{renderCta(true)}</div>}
      </div>
    );
  }

  if (ad.slot_type === 'edition_sponsor') {
    return (
      <div className="border-y-2 border-crimson bg-crimson-soft/60 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-crimson shrink-0" />
          <div className="min-w-0">
            <p className="text-[10px] font-ui font-bold text-crimson">
              ယနေ့ သတင်းစဉ်ကို ကူညီပံ့ပိုးသူ — {ad.advertiser_name}
            </p>
            <p className="text-sm font-bold text-ink truncate">{ad.title}</p>
          </div>
        </div>
        {renderCta(true)}
      </div>
    );
  }

  if (ad.slot_type === 'classified') {
    return (
      <div className="border border-ink/70 bg-parchment-light p-2.5 h-full flex flex-col justify-between">
        <div>
          <p className="text-xs font-bold text-ink leading-snug">{ad.title}</p>
          {ad.body_copy && (
            <p className="text-[11px] font-ui text-ink-muted mt-1 leading-relaxed whitespace-pre-line">
              {ad.body_copy}
            </p>
          )}
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-dotted border-rule">
          <span className="text-[10px] font-ui text-ink-faint truncate">
            {ad.advertiser_name}
          </span>
          {renderCta(true)}
        </div>
      </div>
    );
  }

  if (ad.slot_type === 'full_page') {
    return (
      <div className="border-4 border-double border-ink bg-parchment-dark/40 p-4 sm:p-6 text-center">
        <p className="inline-block text-[10px] font-ui font-bold tracking-widest text-crimson border border-crimson px-2.5 py-0.5 mb-3">
          အထူးကြော်ငြာ ပိုစတာ
        </p>
        {ad.image_url && (
          <img
            src={ad.image_url}
            alt={ad.title}
            className="w-full max-h-72 object-cover mx-auto mb-4 border-2 border-ink/70 img-filter-sepia-bw"
          />
        )}
        <h4 className="text-xl sm:text-2xl font-bold text-ink leading-snug">
          {ad.title}
        </h4>
        {ad.body_copy && (
          <p className="text-sm font-ui text-ink-muted mt-2 max-w-xl mx-auto whitespace-pre-line leading-relaxed">
            {ad.body_copy}
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          <span className="text-xs font-ui font-bold text-ink">
            — {ad.advertiser_name}
          </span>
          {renderCta(false)}
        </div>
      </div>
    );
  }

  // inline_box (default)
  return (
    <div className="border-2 border-ink bg-parchment-dark/30 p-3 sm:p-4 relative">
      <div className="border border-dashed border-ink/50 p-3 bg-parchment-light/90">
        <div className="flex items-center justify-between gap-2 pb-1.5 mb-2 border-b border-rule">
          <span className="text-[10px] font-ui font-bold text-crimson">
            ကြော်ငြာကွက်
          </span>
          <span className="text-[10px] font-ui text-ink-faint truncate">
            {ad.advertiser_name}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-start">
          {ad.image_url && (
            <img
              src={ad.image_url}
              alt={ad.title}
              className="w-full sm:w-24 h-28 sm:h-24 object-cover border border-ink/50 shrink-0 img-filter-sepia-bw"
            />
          )}
          <div className="min-w-0 flex-1">
            <h4 className="text-base font-bold text-ink leading-snug">
              {ad.title}
            </h4>
            {ad.body_copy && (
              <p className="text-xs font-ui text-ink-muted mt-1 leading-relaxed whitespace-pre-line">
                {ad.body_copy}
              </p>
            )}
            {href && <div className="mt-2.5">{renderCta(true)}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}