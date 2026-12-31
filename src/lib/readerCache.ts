import type { Article, Edition } from '../types/database';
import type { RenderableAd } from '../components/newspaper/VintageAdCard';

export interface CachedEditionBundle {
  edition: Edition;
  articles: Article[];
  ads: RenderableAd[];
  cachedAt: string;
}

const INDEX_KEY = 'thalikar_cached_editions_index';
const LATEST_DATE_KEY = 'thalikar_latest_edition_date';
const ENTRY_PREFIX = 'thalikar_edition_cache:';
const MAX_CACHED_EDITIONS = 14;

export function saveEditionCache(bundle: Omit<CachedEditionBundle, 'cachedAt'>): void {
  try {
    const dateKey = bundle.edition.edition_date;
    const payload: CachedEditionBundle = {
      ...bundle,
      cachedAt: new Date().toISOString(),
    };

    localStorage.setItem(`${ENTRY_PREFIX}${dateKey}`, JSON.stringify(payload));
    localStorage.setItem(LATEST_DATE_KEY, dateKey);

    const existing = listCachedEditions();
    const filtered = existing.filter((e) => e.edition_date !== dateKey);
    const updatedIndex = [bundle.edition, ...filtered]
      .sort((a, b) => b.edition_date.localeCompare(a.edition_date))
      .slice(0, MAX_CACHED_EDITIONS);

    const keptDates = new Set(updatedIndex.map((e) => e.edition_date));
    existing.forEach((oldEd) => {
      if (!keptDates.has(oldEd.edition_date)) {
        localStorage.removeItem(`${ENTRY_PREFIX}${oldEd.edition_date}`);
      }
    });

    localStorage.setItem(INDEX_KEY, JSON.stringify(updatedIndex));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadEditionCache(editionDate: string): CachedEditionBundle | null {
  try {
    const raw = localStorage.getItem(`${ENTRY_PREFIX}${editionDate}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedEditionBundle;
    if (!parsed?.edition?.id || !Array.isArray(parsed.articles)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function loadLatestCachedEdition(): CachedEditionBundle | null {
  try {
    const latestDate = localStorage.getItem(LATEST_DATE_KEY);
    if (latestDate) {
      const hit = loadEditionCache(latestDate);
      if (hit) return hit;
    }
    const list = listCachedEditions();
    if (list.length > 0) {
      return loadEditionCache(list[0].edition_date);
    }
    return null;
  } catch {
    return null;
  }
}

export function listCachedEditions(): Edition[] {
  try {
    const raw = localStorage.getItem(INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Edition[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getCachedDateSet(): Set<string> {
  return new Set(listCachedEditions().map((e) => e.edition_date));
}