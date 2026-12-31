import { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  EDITION_STATUS_LABELS,
  formatEditionDateDisplay,
  toMyanmarDigits,
} from '../../lib/formatters';
import type { Edition, EditionStatus } from '../../types/database';

const PAGE_SIZE = 10;

type StatusFilter = 'all' | EditionStatus;

interface EditionListDrawerProps {
  open: boolean;
  selectedEditionId: string | null;
  refreshToken: number;
  onClose: () => void;
  onSelectEdition: (edition: Edition) => void;
  onOpenNewEdition: () => void;
}

const FILTER_TABS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'အားလုံး' },
  { value: 'draft', label: 'မူကြမ်း' },
  { value: 'published', label: 'ထုတ်ဝေပြီး' },
  { value: 'archived', label: 'Archive' },
];

export function EditionListDrawer({
  open,
  selectedEditionId,
  refreshToken,
  onClose,
  onSelectEdition,
  onOpenNewEdition,
}: EditionListDrawerProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<Edition[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Debounce search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAppliedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchEditions = useCallback(async () => {
    if (!supabase || !open) return;

    setLoading(true);
    setError(null);

    try {
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      let query = supabase
        .from('editions')
        .select('*', { count: 'exact' })
        .order('edition_date', { ascending: false })
        .order('issue_no', { ascending: false });

      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter);
      }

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

      const { data, error: queryError, count } = await query.range(from, to);
      if (queryError) throw new Error(queryError.message);

      setRows((data as Edition[]) ?? []);
      setTotalCount(count ?? 0);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'စာစောင်စာရင်း ရယူ၍မရပါ။',
      );
      setRows([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [open, page, statusFilter, appliedSearch]);

  useEffect(() => {
    void fetchEditions();
  }, [fetchEditions, refreshToken]);

  if (!open) return null;

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const badgeClass = (status: EditionStatus) => {
    if (status === 'draft') {
      return 'border-crimson/60 bg-crimson-soft text-crimson';
    }
    if (status === 'published') {
      return 'border-brass bg-brass-soft text-ink';
    }
    return 'border-rule bg-parchment-dark text-ink-muted';
  };

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div
        className="flex-1 bg-ink/50 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="w-full max-w-md bg-parchment-light border-l-2 border-ink shadow-paper flex flex-col h-full">
        <div className="p-4 border-b-2 border-ink flex items-center justify-between gap-3 bg-parchment">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-crimson" />
            <div>
              <h2 className="text-lg font-bold text-ink">စာစောင်စာရင်း</h2>
              <p className="text-[11px] font-ui text-ink-muted">
                စုစုပေါင်း {toMyanmarDigits(totalCount)} စောင်
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 border border-rule bg-parchment-light text-ink-muted hover:text-ink"
            aria-label="ပိတ်မည်"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 border-b border-rule bg-parchment/60">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenNewEdition();
            }}
            className="vintage-btn-primary w-full"
          >
            <Plus className="w-4 h-4" />
            <span>စာစောင်အသစ် (Draft) ဖန်တီးမည်</span>
          </button>

          <div className="relative">
            <Search className="w-4 h-4 text-ink-faint absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="အမှတ် (ဥပမာ 5), 2026-12-31, မှတ်ချက်..."
              className="vintage-input pl-9 !py-2 text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.value);
                  setPage(1);
                }}
                className={`px-2.5 py-1 text-xs font-bold font-ui border transition-colors ${
                  statusFilter === tab.value
                    ? 'bg-ink text-parchment-light border-ink'
                    : 'bg-parchment-light text-ink-muted border-rule hover:border-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {error && (
            <div className="p-3 border border-crimson bg-crimson-soft text-crimson text-xs font-ui">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm font-ui text-ink-muted">
              <Loader2 className="w-4 h-4 animate-spin text-crimson" />
              <span>စာရင်းရယူနေပါသည်...</span>
            </div>
          ) : rows.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-rule bg-parchment/40">
              <p className="text-sm font-bold text-ink">စာစောင် မတွေ့ရှိပါ</p>
              <p className="text-xs font-ui text-ink-muted mt-1">
                ရှာဖွေမှု ပြောင်းကြည့်ပါ သို့မဟုတ် စာစောင်အသစ် ဖန်တီးပါ။
              </p>
            </div>
          ) : (
            rows.map((item) => {
              const isSelected = item.id === selectedEditionId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectEdition(item);
                    onClose();
                  }}
                  className={`w-full text-left p-3 border transition-colors ${
                    isSelected
                      ? 'border-2 border-crimson bg-crimson-soft/50'
                      : 'border-rule bg-parchment/70 hover:bg-parchment-dark/60 hover:border-ink'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-bold text-ink">
                      အတွဲ ({toMyanmarDigits(item.volume_no)}) • အမှတ် (
                      {toMyanmarDigits(item.issue_no)})
                    </p>
                    <span
                      className={`text-[10px] font-bold font-ui px-2 py-0.5 border shrink-0 ${badgeClass(
                        item.status,
                      )}`}
                    >
                      {EDITION_STATUS_LABELS[item.status]}
                    </span>
                  </div>
                  <p className="text-xs font-ui text-ink-muted mt-1">
                    {formatEditionDateDisplay(item.edition_date)} ({item.edition_date})
                  </p>
                  {item.myanmar_era_date && (
                    <p className="text-[11px] font-ui text-ink-faint mt-0.5 truncate">
                      {item.myanmar_era_date}
                    </p>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Pagination Footer */}
        <div className="p-3 border-t border-rule bg-parchment flex items-center justify-between gap-2 text-xs font-ui">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="vintage-btn-secondary !py-1.5 !px-2.5 text-xs"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>ရှေ့စာမျက်နှာ</span>
          </button>

          <span className="text-ink-muted font-bold">
            စာမျက်နှာ {toMyanmarDigits(page)} / {toMyanmarDigits(totalPages)}
          </span>

          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="vintage-btn-secondary !py-1.5 !px-2.5 text-xs"
          >
            <span>နောက်စာမျက်နှာ</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}