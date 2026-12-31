import { Link } from 'react-router-dom';
import { Archive, LogIn, Newspaper } from 'lucide-react';
import { APP_NAME } from '../../lib/supabase';
import { formatEditionDateDisplay } from '../../lib/formatters';
import { ThalikarEmblem } from '../../components/newspaper/ThalikarEmblem';

export function TodayPlaceholderPage() {
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="min-h-screen py-6 px-3 sm:px-6">
      <div className="paper-sheet max-w-4xl mx-auto p-5 sm:p-10">
        {/* Top edition metadata bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-ui text-ink-muted pb-2 border-b border-ink">
          <span>အတွဲ (၁) • အမှတ် (စမ်းသပ်မူ)</span>
          <span>{formatEditionDateDisplay(todayIso)}</span>
          <span className="text-crimson font-bold">မနက်ခင်း ထုတ်ဝေစဉ်</span>
        </div>

        {/* Masthead */}
        <header className="py-6 text-center rule-double-b">
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <ThalikarEmblem className="w-20 h-20 text-crimson shrink-0" />
            <div>
              <h1 className="text-4xl sm:text-5xl font-bold text-ink tracking-wide">
                {APP_NAME}
              </h1>
              <p className="text-xs sm:text-sm font-ui text-ink-muted mt-2 tracking-widest">
                နေ့စဉ်သတင်း • သုတ • ရသ • ရပ်ရွာကြော်ငြာစုံ
              </p>
            </div>
          </div>
        </header>

        {/* Sub-nav strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-2.5 border-b border-rule text-xs font-ui">
          <div className="flex items-center gap-2">
            <span className="vintage-stamp">ရှေးဟောင်းစတိုင် PWA</span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/archive"
              className="inline-flex items-center gap-1.5 font-bold text-ink-muted hover:text-crimson"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>စာစောင်ဟောင်းများ</span>
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 font-bold text-crimson hover:underline underline-offset-4"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>ဝန်ထမ်းဝင်ပေါက်</span>
            </Link>
          </div>
        </div>

        {/* Vintage sample front page notice */}
        <section className="py-8">
          <div className="border-2 border-ink/80 bg-parchment/50 p-5 sm:p-8 text-center">
            <Newspaper className="w-10 h-10 mx-auto text-crimson mb-3" />
            <h2 className="text-2xl sm:text-3xl font-bold text-ink mb-3">
              မကြာမီ ထုတ်ဝေဖြန့်ချိတော့မည်
            </h2>
            <div className="w-24 mx-auto rule-double my-4" />
            <p className="text-sm sm:text-base font-ui text-ink-muted max-w-xl mx-auto leading-relaxed">
              {APP_NAME} ၏ ရှေးဟောင်းသတင်းစာ မျက်နှာပြင် Theme အခြေခံတည်ဆောက်မှု
              အဆင်သင့်ဖြစ်ပါပြီ။ ယခု အဆင့် (၃) နှင့် (၄) တွင် CMS နှင့်
              ကြော်ငြာငွေစာရင်း စီမံခန့်ခွဲမှုကို အရင်တည်ဆောက်ပြီးနောက်
              အဆင့် (၅) တွင် ထုတ်ဝေပြီးသား စာစောင်များကို ဤစာမျက်နှာ၌
              တိုက်ရိုက်ဖော်ပြသွားပါမည်။
            </p>

            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link to="/login" className="vintage-btn-primary">
                <LogIn className="w-4 h-4" />
                <span>CMS / စီမံခန့်ခွဲမှု ဝင်ရောက်မည်</span>
              </Link>
              <Link to="/archive" className="vintage-btn-secondary">
                <Archive className="w-4 h-4" />
                <span>သိမ်းဆည်းစာစောင်များ</span>
              </Link>
            </div>
          </div>
        </section>

        <footer className="pt-4 rule-double flex flex-wrap items-center justify-between gap-2 text-xs font-ui text-ink-faint">
          <span>© {APP_NAME}</span>
          <span>QR ဖတ်ရုံဖြင့် မနက်ခင်းသတင်းစဉ် ဖတ်ရှုနိုင်မည့် စနစ်</span>
        </footer>
      </div>
    </div>
  );
}