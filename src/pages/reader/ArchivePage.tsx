import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Search,
  WifiOff,
} from 'lucide-react';
import { ThalikarEmblem } from '../../components/newspaper/ThalikarEmblem';
import {
  EDITION_STATUS_LABELS,
  formatEditionDateDisplay,
  toMyanmarDigits,
} from '../../lib/formatters';
import { getCachedDateSet, listCachedEditions } from '../../lib/readerCache';
import { APP_NAME, supabase } from '../../lib/supabase';
import type { Edition } from '../../types/database';

const PAGE_SIZE = 12;

export function ArchivePage() {
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [editions, setEditions] = useState<Edition[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [offlineMode, setOfflineMode] = useState(false);
  const [cachedDates, setCachedDates] = useState<Set<string>>(() =>
    getCachedDateSet(),
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAppliedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadArchive = useCallback(async () => {
    setLoading(true);
    setOfflineMode(false);
    setCachedDates(getCachedDateSet());

    if (!supabase) {
      const local = listCachedEditions();
      setEditions(local);
      setTotalCount(local.length);
      setOfflineMode(true);
      setLoading(false);
      return;
    }

    try {
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      let query = supabase
        .from('editions')
        .select('*', { count: 'exact' })
        .in('status', ['published', 'archived'])
        .order('edition_date', { ascending: false })
        .order('issue_no', { ascending: false });

      if (appliedSearch) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(appliedSearch)) {
          query = query.eq('edition_date', appliedSearch);
        } else if (/^\d+$/.test(appliedSearch)) {
          query = query.eq('issue_no', Number(appliedSearch));
        } else {
          const safe = appliedSearch.replace(/[,()%*\\]/g, '').trim();
          if (safe) {
            query = query.or(
              `myanmar_era_date.ilike.%${safe}%,weather_note.ilike.%${safe}%,editor_note.ilike.%${safe}%`,
            );
          }
        }
      }

      const { data, error, count } = await query.range(from, to);
      if (error) throw new Error(error.message);

      setEditions((data as Edition[]) ?? []);
      setTotalCount(count ?? 0);
    } catch {
      const local = listCachedEditions();
      setEditions(local);
      setTotalCount(local.length);
      setOfflineMode(true);
    } finally {
      setLoading(false);
    }
  }, [page, appliedSearch]);

  useEffect(() => {
    void loadArchive();
  }, [loadArchive]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="min-h-screen py-5 px-3 sm:px-6">
      <div className="paper-sheet max-w-4xl mx-auto p-5 sm:p-8">
        <header className="pb-4 rule-double-b flex flex-wrap items-center justify-between gap-4">
          <Link to="/today" className="flex items-center gap-3">
            <ThalikarEmblem className="w-12 h-12 text-crimson shrink-0" />
            <div>
              <h1 className="text-2xl font-bold text-ink">{APP_NAME}</h1>
              <p className="text-xs font-ui text-ink-muted">
                သိမ်းဆည်းထားသော စာစောင်ဟောင်းများ (Archive)
              </p>
            </div>
          </Link>

          <Link to="/today" className="vintage-btn-secondary !py-1.5 !px-3 text-xs">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>ယနေ့စာစောင်သို့</span>
          </Link>
        </header>

        {offlineMode && (
          <div className="mt-4 p-3 border border-crimson/60 bg-crimson-soft text-crimson text-xs font-ui flex items-center gap-2 font-bold">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              အော့ဖ်လိုင်းဖြစ်နေသဖြင့် ဤဖုန်းထဲ သိမ်းဆည်းပြီးသား စာစောင်များကိုသာ
              ဖော်ပြနေပါသည်။
            </span>
          </div>
        )}

        <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-ink-faint absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="အမှတ် (ဥပမာ 1), 2026-12-31, မြန်မာရက်စွဲ..."
              className="vintage-input pl-9 !py-2 text-sm"
            />
          </div>
          <p className="text-xs font-ui text-ink-muted font-bold">
            စုစုပေါင်း {toMyanmarDigits(totalCount)} စောင်
          </p>
        </div>

        <div className="mt-5">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm font-ui text-ink-muted">
              <Loader2 className="w-5 h-5 animate-spin text-crimson" />
              <span>စာစောင်ဟောင်းများ ရှာဖွေနေပါသည်...</span>
            </div>
          ) : editions.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-rule bg-parchment/40">
              <Archive className="w-10 h-10 mx-auto text-ink-faint mb-2" />
              <p className="text-base font-bold text-ink">
                စာစောင်ဟောင်း မတွေ့ရှိပါ
              </p>
              <p className="text-xs font-ui text-ink-muted mt-1">
                ရှာဖွေမှု စကားလုံး ပြောင်းကြည့်ပါ သို့မဟုတ် CMS မှ စာစောင်
                ထုတ်ဝေပြီးမှ ပြန်လည်စစ်ဆေးပါ။
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {editions.map((ed) => {
                const isCached = cachedDates.has(ed.edition_date);
                return (
                  <Link
                    key={ed.id}
                    to={`/edition/${ed.edition_date}`}
                    className="group border border-rule bg-parchment-light hover:bg-parchment-dark/60 hover:border-crimson transition-colors p-4 flex flex-col justify-between gap-2.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-[10px] font-bold font-ui px-2 py-0.5 border border-ink/50 bg-parchment text-ink">
                          {EDITION_STATUS_LABELS[ed.status]}
                        </span>
                        {isCached && (
                          <span className="text-[10px] font-bold font-ui text-brass border border-brass bg-brass-soft px-1.5 py-0.5">
                            Offline ရ
                          </span>
                        )}
                      </div>
                      <h2 className="text-lg font-bold text-ink group-hover:text-crimson transition-colors">
                        အတွဲ ({toMyanmarDigits(ed.volume_no)}) • အမှတ် (
                        {toMyanmarDigits(ed.issue_no)})
                      </h2>
                      <p className="text-xs font-ui text-ink-muted mt-0.5">
                        {formatEditionDateDisplay(ed.edition_date)}
                      </p>
                      {ed.myanmar_era_date && (
                        <p className="text-[11px] font-ui text-ink-faint mt-0.5 truncate">
                          {ed.myanmar_era_date}
                        </p>
                      )}
                    </div>

                    <span className="text-[11px] font-bold font-ui text-crimson underline underline-offset-4">
                      ဖတ်ရှုမည် →
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {!offlineMode && totalPages > 1 && (
          <div className="mt-6 pt-4 border-t border-rule flex items-center justify-between gap-2 text-xs font-ui">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="vintage-btn-secondary !py-1.5 !px-3 text-xs"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>ရှေ့စာမျက်နှာ</span>
            </button>
            <span className="font-bold text-ink-muted">
              စာမျက်နှာ {toMyanmarDigits(page)} / {toMyanmarDigits(totalPages)}
            </span>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="vintage-btn-secondary !py-1.5 !px-3 text-xs"
            >
              <span>နောက်စာမျက်နှာ</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}