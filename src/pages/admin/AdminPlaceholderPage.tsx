import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Shield,
  Wallet,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { supabase } from '../../lib/supabase';
import { toMyanmarDigits } from '../../lib/formatters';

interface AdminCheckStats {
  advertisersCount: number;
  contractsCount: number;
  paymentsCount: number;
  packagesCount: number;
}

export function AdminPlaceholderPage() {
  const [stats, setStats] = useState<AdminCheckStats | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const runCheck = useCallback(async () => {
    if (!supabase) return;
    setChecking(true);
    setError(null);

    try {
      const [advRes, contractRes, payRes, pkgRes] = await Promise.all([
        supabase.from('advertisers').select('id', { count: 'exact', head: true }),
        supabase.from('ad_contracts').select('id', { count: 'exact', head: true }),
        supabase
          .from('ad_payments_credits')
          .select('id', { count: 'exact', head: true }),
        supabase.from('ad_packages').select('id', { count: 'exact', head: true }),
      ]);

      if (advRes.error) throw new Error(`advertisers: ${advRes.error.message}`);
      if (contractRes.error) {
        throw new Error(`ad_contracts: ${contractRes.error.message}`);
      }
      if (payRes.error) {
        throw new Error(`ad_payments_credits: ${payRes.error.message}`);
      }
      if (pkgRes.error) throw new Error(`ad_packages: ${pkgRes.error.message}`);

      setStats({
        advertisersCount: advRes.count ?? 0,
        contractsCount: contractRes.count ?? 0,
        paymentsCount: payRes.count ?? 0,
        packagesCount: pkgRes.count ?? 0,
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Admin စစ်ဆေးမှု မအောင်မြင်ပါ။';
      setStats(null);
      setError(msg);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void runCheck();
  }, [runCheck]);

  return (
    <AppShell
      title="စီမံခန့်ခွဲမှုနှင့် ကြော်ငြာငွေစာရင်း (/admin)"
      subtitle="မန်နေဂျာနှင့် Super Admin အတွက် သီးသန့် — နောက်အဆင့်တွင် ကြော်ငြာစာချုပ်နှင့် +၄/+၅ စောင် သက်တမ်းတိုးစနစ် ထည့်သွင်းပါမည်။"
    >
      <div className="space-y-6">
        <div className="paper-sheet p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-rule">
            <div className="flex items-center gap-2.5">
              <Shield className="w-5 h-5 text-crimson" />
              <h2 className="text-lg font-bold text-ink">
                Manager / Super Admin အခွင့်အရေး စစ်ဆေးချက်
              </h2>
            </div>
            <button
              type="button"
              onClick={() => void runCheck()}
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
              <span>ကြော်ငြာငွေစာရင်း ဇယားများကို စစ်ဆေးနေပါသည်...</span>
            </div>
          )}

          {stats && (
            <>
              <div className="mt-4 p-3 border border-brass/60 bg-brass-soft text-ink text-sm font-ui flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-brass shrink-0" />
                <span>
                  ဤအကောင့်ဖြင့် ကြော်ငြာအပ်သူ၊ စာချုပ်နှင့် ငွေစာရင်းဇယားများကို
                  ဝင်ရောက်စစ်ဆေးနိုင်ပါသည်။
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="border border-rule bg-parchment/70 p-4">
                  <p className="text-xs font-ui text-ink-muted">ကြော်ငြာအပ်သူ</p>
                  <p className="text-3xl font-bold text-ink mt-1">
                    {toMyanmarDigits(stats.advertisersCount)}
                  </p>
                  <p className="text-[11px] font-ui text-ink-faint mt-1">
                    advertisers
                  </p>
                </div>

                <div className="border border-rule bg-parchment/70 p-4">
                  <p className="text-xs font-ui text-ink-muted">ကြော်ငြာစာချုပ်</p>
                  <p className="text-3xl font-bold text-ink mt-1">
                    {toMyanmarDigits(stats.contractsCount)}
                  </p>
                  <p className="text-[11px] font-ui text-ink-faint mt-1">
                    ad_contracts
                  </p>
                </div>

                <div className="border border-rule bg-parchment/70 p-4">
                  <p className="text-xs font-ui text-ink-muted">
                    ငွေသွင်း/တိုး မှတ်တမ်း
                  </p>
                  <p className="text-3xl font-bold text-ink mt-1">
                    {toMyanmarDigits(stats.paymentsCount)}
                  </p>
                  <p className="text-[11px] font-ui text-ink-faint mt-1">
                    ad_payments_credits
                  </p>
                </div>

                <div className="border border-rule bg-parchment/70 p-4">
                  <p className="text-xs font-ui text-ink-muted">Package နှုန်းထား</p>
                  <p className="text-3xl font-bold text-ink mt-1">
                    {toMyanmarDigits(stats.packagesCount)}
                  </p>
                  <p className="text-[11px] font-ui text-ink-faint mt-1">
                    ad_packages
                  </p>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="paper-sheet p-5 sm:p-6">
          <div className="flex items-center gap-2 pb-3 border-b border-rule mb-4">
            <Wallet className="w-5 h-5 text-crimson" />
            <h2 className="text-lg font-bold text-ink">
              အဆင့် (၄) တွင် ထည့်သွင်းမည့် လုပ်ဆောင်ချက်များ
            </h2>
          </div>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-sm font-ui text-ink-muted list-disc pl-5">
            <li>ကြော်ငြာအပ်သူ (Advertisers) စာရင်း ဖန်တီး/ပြင်ဆင်ခြင်း</li>
            <li>တစ်စောင်နှုန်းထား Package များ စီမံခြင်း</li>
            <li>ကြော်ငြာစာချုပ်အသစ် ဖွင့်ခြင်း (ပုံတင် + စာစောင် Credit သတ်မှတ်)</li>
            <li>+၄ / +၅ စောင် သက်တမ်းတိုးခြင်းနှင့် Bonus Credit ပေးခြင်း</li>
            <li>ငွေပေးချေမှုမှတ်တမ်း (KPay/Wave/Cash) နှင့် ကြွေးကျန်စာရင်း</li>
            <li>ထုတ်ဝေပြီးသား စာစောင်ဟောင်းများကို Archive လုပ်ထိန်းသိမ်းခြင်း</li>
          </ul>
        </div>
      </div>
    </AppShell>
  );
}