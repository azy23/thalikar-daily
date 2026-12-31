import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  FileText,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import { ROLE_LABELS, toMyanmarDigits } from '../../lib/formatters';

interface CmsCheckStats {
  packagesCount: number;
  editionsCount: number;
  adPickerCount: number;
}

export function CmsPlaceholderPage() {
  const { profile, isManager } = useAuth();
  const [stats, setStats] = useState<CmsCheckStats | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const runHealthCheck = useCallback(async () => {
    if (!supabase) return;
    setChecking(true);
    setError(null);

    try {
      const [pkgRes, edRes, pickerRes] = await Promise.all([
        supabase.from('ad_packages').select('id', { count: 'exact', head: true }),
        supabase.from('editions').select('id', { count: 'exact', head: true }),
        supabase.rpc('get_cms_ad_picker', { p_exclude_edition_id: null }),
      ]);

      if (pkgRes.error) throw new Error(`ad_packages: ${pkgRes.error.message}`);
      if (edRes.error) throw new Error(`editions: ${edRes.error.message}`);
      if (pickerRes.error) {
        throw new Error(`get_cms_ad_picker: ${pickerRes.error.message}`);
      }

      const pickerRows = Array.isArray(pickerRes.data) ? pickerRes.data : [];

      setStats({
        packagesCount: pkgRes.count ?? 0,
        editionsCount: edRes.count ?? 0,
        adPickerCount: pickerRows.length,
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Supabase စစ်ဆေးမှု မအောင်မြင်ပါ။';
      setStats(null);
      setError(msg);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void runHealthCheck();
  }, [runHealthCheck]);

  return (
    <AppShell
      title="သတင်းစာ ထုတ်ဝေမှု CMS"
      subtitle="အဆင့် (၂) ချိတ်ဆက်မှု အတည်ပြုမျက်နှာပြင် — နောက်တစ်ဆင့်တွင် Visual Block Editor အပြည့်အစုံ ထည့်သွင်းပါမည်။"
    >
      <div className="space-y-6">
        <div className="paper-sheet p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-rule">
            <div className="flex items-center gap-2.5">
              <Database className="w-5 h-5 text-crimson" />
              <div>
                <h2 className="text-lg font-bold text-ink">
                  Supabase ချိတ်ဆက်မှုနှင့် RLS စစ်ဆေးချက်
                </h2>
                <p className="text-xs font-ui text-ink-muted">
                  လက်ရှိ Role:{' '}
                  <strong className="text-ink">
                    {profile ? ROLE_LABELS[profile.role] : '—'}
                  </strong>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void runHealthCheck()}
              disabled={checking}
              className="vintage-btn-secondary !py-1.5 !px-3 text-xs"
            >
              {checking ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>ပြန်စစ်မည်</span>
            </button>
          </div>

          {error && (
            <div className="mt-4 p-3 border border-crimson bg-crimson-soft text-crimson text-sm font-ui flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {checking && !stats && !error && (
            <div className="mt-5 flex items-center gap-2 text-sm font-ui text-ink-muted">
              <Loader2 className="w-4 h-4 animate-spin text-crimson" />
              <span>Supabase Database နှင့် RPC များကို စစ်ဆေးနေပါသည်...</span>
            </div>
          )}

          {stats && (
            <>
              <div className="mt-4 p-3 border border-brass/60 bg-brass-soft text-ink text-sm font-ui flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-brass shrink-0" />
                <span>
                  Auth, Role ခွဲခြားမှု, RLS Policy နှင့် CMS Ad Picker RPC
                  ချိတ်ဆက်မှု အောင်မြင်ပါသည်။
                </span>
              </div>

              <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="border border-rule bg-parchment/70 p-4">
                  <p className="text-xs font-ui text-ink-muted">
                    ကြော်ငြာ Package အမျိုးအစား
                  </p>
                  <p className="text-3xl font-bold text-ink mt-1">
                    {toMyanmarDigits(stats.packagesCount)}
                  </p>
                  <p className="text-[11px] font-ui text-ink-faint mt-1">
                    ad_packages (ပုံမှန် ၅ ခု)
                  </p>
                </div>

                <div className="border border-rule bg-parchment/70 p-4">
                  <p className="text-xs font-ui text-ink-muted">
                    သိမ်းဆည်းထားသော စာစောင်
                  </p>
                  <p className="text-3xl font-bold text-ink mt-1">
                    {toMyanmarDigits(stats.editionsCount)}
                  </p>
                  <p className="text-[11px] font-ui text-ink-faint mt-1">
                    editions (စတင်ချိန် ၀ စောင်)
                  </p>
                </div>

                <div className="border border-rule bg-parchment/70 p-4">
                  <p className="text-xs font-ui text-ink-muted">
                    CMS Ad Picker စာရင်း
                  </p>
                  <p className="text-3xl font-bold text-ink mt-1">
                    {toMyanmarDigits(stats.adPickerCount)}
                  </p>
                  <p className="text-[11px] font-ui text-ink-faint mt-1">
                    get_cms_ad_picker() RPC
                  </p>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="paper-sheet p-5 sm:p-6">
            <div className="flex items-center gap-2 pb-3 border-b border-rule mb-4">
              <FileText className="w-5 h-5 text-crimson" />
              <h2 className="text-lg font-bold text-ink">
                အဆင့် (၃) တွင် ထည့်သွင်းမည့် CMS လုပ်ဆောင်ချက်များ
              </h2>
            </div>
            <ul className="space-y-2.5 text-sm font-ui text-ink-muted list-disc pl-5">
              <li>စာစောင်အသစ် (Draft) ဖန်တီးခြင်းနှင့် အတွဲ/အမှတ်/မြန်မာရက်စွဲ ထည့်ခြင်း</li>
              <li>ခေါင်းကြီးသတင်း၊ သာမန်သတင်း၊ ကာတွန်း၊ စကားပုံ Block Builder</li>
              <li>ဓာတ်ပုံတင်ခြင်း (WebP ချုံ့ + ရှေးဟောင်း အဖြူအမဲ / Halftone Filter)</li>
              <li>ဘယ်-ညာ Live Preview (ဖုန်းမျက်နှာပြင်ပေါ် ပေါ်မည့်ပုံစံအတိအကျ)</li>
              <li>Issue Credit လက်ကျန်ရှိသော ကြော်ငြာများသာ ရွေးထည့်ခွင့် (Lock Badge)</li>
              <li>Manual Publish (`publish_edition()` RPC ဖြင့် Confirm Dialog အပါအဝင်)</li>
            </ul>
          </div>

          <div className="paper-sheet p-5 sm:p-6 flex flex-col justify-between">
            <div>
              <h2 className="text-lg font-bold text-ink pb-3 border-b border-rule mb-4">
                Role ခွဲခြားမှု စမ်းသပ်ရန်
              </h2>
              <p className="text-sm font-ui text-ink-muted leading-relaxed">
                အကယ်၍ <strong>editor</strong> အကောင့်ဖြင့် ဝင်ထားလျှင် အပေါ်မီနူး၌
                「စီမံခန့်ခွဲမှု & ကြော်ငြာ」 ခလုတ် မပေါ်ရပါ။ Browser URL မှာ{' '}
                <code className="px-1.5 py-0.5 bg-parchment border border-rule text-xs">
                  /admin
                </code>{' '}
                ကို တိုက်ရိုက်ရိုက်ဝင်လျှင်လည်း ဝင်ခွင့်ပိတ်ပေးထားပါမည်။
              </p>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              {isManager ? (
                <Link to="/admin" className="vintage-btn-dark">
                  <span>Management Dashboard (/admin) သို့</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <Link to="/admin" className="vintage-btn-secondary">
                  <span>/admin ကန့်သတ်ချက် စမ်းသပ်မည်</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}