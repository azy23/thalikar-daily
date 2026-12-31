import { Link } from 'react-router-dom';
import { Archive, ArrowLeft } from 'lucide-react';
import { APP_NAME } from '../../lib/supabase';
import { ThalikarEmblem } from '../../components/newspaper/ThalikarEmblem';

export function ArchivePlaceholderPage() {
  return (
    <div className="min-h-screen py-6 px-3 sm:px-6">
      <div className="paper-sheet max-w-4xl mx-auto p-5 sm:p-10">
        <header className="pb-5 rule-double-b flex flex-wrap items-center justify-between gap-4">
          <Link to="/today" className="flex items-center gap-3">
            <ThalikarEmblem className="w-12 h-12 text-crimson" />
            <div>
              <p className="text-2xl font-bold text-ink">{APP_NAME}</p>
              <p className="text-xs font-ui text-ink-muted">
                သိမ်းဆည်းထားသော စာစောင်ဟောင်းများ
              </p>
            </div>
          </Link>

          <Link to="/today" className="vintage-btn-secondary !py-1.5 !px-3 text-xs">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>ယနေ့စာစောင်သို့</span>
          </Link>
        </header>

        <div className="py-12 text-center">
          <Archive className="w-10 h-10 mx-auto text-ink-faint mb-3" />
          <h1 className="text-2xl font-bold text-ink mb-2">
            စာစောင်ဟောင်းများ မရှိသေးပါ
          </h1>
          <p className="text-sm font-ui text-ink-muted max-w-md mx-auto">
            CMS မှ Manual Publish လုပ်ထားသည့် စာစောင်များနှင့် Archive
            စာစောင်များကို အဆင့် (၅) တွင် နေ့စွဲအလိုက် ပြန်လည်ရှာဖွေဖတ်ရှုနိုင်အောင်
            ချိတ်ဆက်ပေးပါမည်။
          </p>
        </div>
      </div>
    </div>
  );
}