# သာလိကာ သတင်းစဉ် (`thalikar-daily`) — Backup & Recovery Guide

ဤလမ်းညွှန်သည် ကွန်ပျူတာပျက်ခြင်း၊ အကောင့်/Database ပြန်လည်တည်ဆောက်ရခြင်း သို့မဟုတ် Error ဖြစ်ပွားခြင်းများတွင် **သာလိကာ သတင်းစဉ်** စနစ်တစ်ခုလုံးကို အဆင့်ဆင့် ပြန်လည်ထူထောင်နိုင်ရန် မှတ်တမ်းတင်ထားခြင်း ဖြစ်ပါသည်။

---

## 1. Project အဓိက အချက်အလက်များ

- **Project Name:** `thalikar-daily`
- **Publication Name:** `သာလိကာ သတင်းစဉ်`
- **Live Production URL:** `https://thalikar-daily.vercel.app` (`/` ကို ဖွင့်လျှင် `/today` သို့ အလိုအလျောက် ပြောင်းပို့သည်)
- **GitHub Repository:** `https://github.com/azy23/thalikar-daily.git`
- **Local Folder (Windows):** `C:\Users\AZY\Desktop\thalikar-daily`
- **Supabase Project Name:** `thalikar-daily` (`wrttutvozneyhindhvqd`)
- **Supabase URL:** `https://wrttutvozneyhindhvqd.supabase.co`
- **Hosting:** Vercel (Vite SPA, `vercel.json` rewrite enabled)
- **Tech Stack:** React + TypeScript + Vite + Tailwind CSS v3.4.17 + Supabase + Native PWA (`manifest.webmanifest`, `sw.js`)
- **Publishing Model:** Manual Publish only (No cron job)
- **Ad Billing Model:** Issue Credits (ထုတ်ဝေပြီးသား စာစောင်အရေအတွက်အလိုက် atomic နှုတ်ယူမှု)

### Routes & Access Policy
- `/` — `/today` သို့ Redirect လုပ်ပေးသည်
- `/today` — စာဖတ်သူအတွက် နောက်ဆုံးထုတ်ဝေထားသော စာစောင် (Static QR target; `?loc=shop_code` ထောက်ပံ့သည်။ **ဝန်ထမ်း Login အိုင်ကွန် မပါဝင်ပါ**)
- `/edition/:date` — နေ့စွဲအလိုက် စာစောင်ဟောင်း (`YYYY-MM-DD`, Login အိုင်ကွန် မပါဝင်ပါ)
- `/archive` — စာစောင်ဟောင်း ရှာဖွေရေးနှင့် Offline Cache အညွှန်း
- `/login` — ဝန်ထမ်းဝင်ပေါက် (**Direct URL ဖြင့်သာ ဝင်ရောက်ရသည်**)
- `/cms` — သတင်းစာ ထုတ်ဝေမှု CMS (`editor`, `manager`, `super_admin`)
- `/admin` — ကြော်ငြာငွေစာရင်း၊ Issue Credit Lock/Unlock၊ စာစောင် Archive & ဖျက်ခြင်း၊ Audit Logs နှင့် QR Standee / Analytics (`manager`, `super_admin` only)

### အဓိက UI ပြင်ဆင်ချက် မှတ်တမ်းများ
- `src/pages/reader/ReaderEditionPage.tsx` — အများပြည်သူ စာဖတ်သူစာမျက်နှာ (Action Bar နှင့် Empty State နှစ်ခုလုံး) မှ `/login` ခလုတ်/အိုင်ကွန်ကို ဖယ်ထုတ်ထားသည်။
- `src/components/admin/QrStandeeModal.tsx` — Popup Header (`X`) နှင့် Footer (`ပိတ်မည်` / `PNG` / `Print`) ကို အသေကပ်ထားပြီး (`Esc` / Backdrop click ဖြင့် ပိတ်နိုင်)၊ Print layout ကို `print:` rules ဖြင့် ထိန်းထားသည်။
- `src/components/admin/ArchiveAuditTab.tsx` — ထုတ်ဝေပြီးသား (`published`), `archived` နှင့် `draft` စာစောင်များကို `manager` / `super_admin` မှ `ဖျက်မည်` ခလုတ်၊ Optional Refund checkbox နှင့် အတည်ပြု Modal ဖြင့် ဖျက်နိုင်ပြီး `Audit Logs` တွင် `စာစောင် ဖျက်ပစ်` ဟု မှတ်တမ်းတင်သည်။

---

## 2. Environment Variables (`.env.local` & Vercel)

**လျှို့ဝှက် Key (`service_role` / secret) ကို frontend သို့မဟုတ် GitHub ထဲ မထည့်ရပါ။**

`.env.local` (Local) နှင့် Vercel → Project Settings → Environment Variables တွင် အောက်ပါ ၃ ခု ရှိရပါမည်:

```env
VITE_SUPABASE_URL=[https://wrttutvozneyhindhvqd.supabase.co](https://wrttutvozneyhindhvqd.supabase.co)
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY
VITE_APP_NAME=သာလိကာ သတင်းစဉ်
```

- `VITE_*` တန်ဖိုးပြောင်းလဲတိုင်း Local တွင် `npm run dev` ပြန်စရမည်ဖြစ်ပြီး၊ Vercel တွင် **Redeploy** ပြုလုပ်ရပါမည်။

---

## 3. Supabase Database Migration အစီအစဉ် (Project အသစ် ပြန်ဆောက်ရန်)

Supabase Project အသစ်ဖွင့်ပါက (Region: Singapore `ap-southeast-1`) **SQL Editor** ထဲတွင် အောက်ပါဖိုင် ၄ ခုကို **အစီအစဉ်အတိုင်း** Run ပါ:

1. `supabase/migrations/001_init_thalikar.sql` — Core 9 tables, triggers, RPCs, RLS, `news-media` & `ad-media` buckets, 5 starter ad packages
2. `supabase/migrations/002_fix_table_grants.sql` — PostgREST schema/table/RPC explicit grants & `NOTIFY pgrst, 'reload schema';`
3. `supabase/migrations/003_analytics_and_qr.sql` — `qr_locations`, `analytics_daily`, `track_reader_event()` RPC, RLS & grants
4. `supabase/migrations/004_admin_delete_edition.sql` — `delete_edition(p_edition_id UUID, p_refund_ad_credits BOOLEAN)` RPC, `authenticated` execute grant & `NOTIFY pgrst, 'reload schema';`

### Expected Objects
- **Tables (11):** `ad_contracts`, `ad_packages`, `ad_payments_credits`, `advertisers`, `analytics_daily`, `articles`, `audit_logs`, `edition_ad_placements`, `editions`, `qr_locations`, `user_roles`
- **Storage Buckets (2):** `news-media` (public read, staff write), `ad-media` (public read, manager write)
- **Business RPCs (9):** `get_cms_ad_picker`, `publish_edition`, `archive_edition`, `delete_edition`, `create_ad_contract`, `extend_ad_credits`, `record_ad_payment`, `revoke_ad_credits`, `track_reader_event`

### `delete_edition` RPC အသေးစိတ် (`004_admin_delete_edition.sql`)
- **Signature:** `public.delete_edition(p_edition_id UUID, p_refund_ad_credits BOOLEAN DEFAULT false) RETURNS JSONB`
- **Permission:** `manager` နှင့် `super_admin` (`public.is_manager()`) သာ ခေါ်ဆိုနိုင်ပြီး `anon` / `PUBLIC` မှ ခေါ်ခွင့် ပိတ်ထားသည်။ (`super_admin` တစ်ဦးတည်းကိုသာ ခွင့်ပြုလိုပါက SQL ထဲရှိ `public.is_manager()` ကို `public.is_super_admin()` သို့ ပြောင်းပါ။)
- **လုပ်ဆောင်မှုအစဉ်:**
  1. Transaction အတွင်း၌သာ `app.allow_contract_finance` နှင့် `app.allow_publish` ကို `'true'` ဖွင့်ပြီး protected trigger များကို ကျော်ဖြတ်သည်။
  2. `p_refund_ad_credits = true` ဖြစ်ပြီး `status` သည် `published` သို့မဟုတ် `archived` ဖြစ်ပါက `is_billed = true` ဖြစ်သော ကြော်ငြာစာချုပ်များ၏ `credits_used` (၀ ထက် ကြီးလျှင်) ကို ၁ ခုစီ ပြန်လျှော့ပေးသည်။
  3. စာစောင်မဖျက်မီ `audit_logs` ထဲတွင် `action = 'delete_edition'` ဖြင့် မူလရက်စွဲ၊ အတွဲ/အမှတ်၊ မူလအခြေအနေ၊ သတင်း/ကြော်ငြာအရေအတွက်နှင့် refund စာရင်းကို အမြဲတမ်း သိမ်းဆည်းသည်။
  4. `edition_ad_placements` ကို အရင်ဖျက်ပြီး `editions` ကို ဖျက်သည် (`articles` နှင့် `analytics_daily` တို့ cascade အတူပျက်သွားသည်။)
- **Return JSONB Keys:** `edition_id`, `edition_date`, `issue_no`, `previous_status`, `articles_deleted`, `placements_deleted`, `refunded_credits`
- **သတိပြုရန် အချက်များ:**
  - `news-media` Storage ထဲရှိ ဓာတ်ပုံဖိုင်များကို တခြားစာစောင်များတွင် ပြန်သုံးထားနိုင်သောကြောင့် **အလိုအလျောက် မဖျက်ဘဲ ချန်ထားပါသည်**။
  - Credit Refund လုပ်ဆောင်ချက်သည် `ad_contracts.credits_used` ကို ပြန်လျှော့ပြီး `audit_logs` ထဲတွင် မှတ်တမ်းတင်ခြင်းဖြစ်ကာ `ad_payments_credits` ledger ဇယားထဲသို့ သီးခြား row အသစ် မထည့်ပါ။
  - စာဖတ်သူဖုန်းထဲက `localStorage` offline cache တွင် ယခင်သိမ်းမိပြီးသား စာစောင်သည် အင်တာနက်ပြန်ရပြီး စာမျက်နှာအသစ် ပြန်ခေါ်မှ အလိုအလျောက် အစားထိုးသွားတတ်ပါသည်။

---

## 4. Staff Accounts & Auth Security Settings

### Auth Configuration (`supabase.com` → `thalikar-daily` → Authentication)
- **URL Configuration → Site URL:** `https://thalikar-daily.vercel.app` (နောက်ဆုံး `/` မပါဘဲ)
- **URL Configuration → Redirect URLs:** `https://thalikar-daily.vercel.app/**` (Local စမ်းဦးမည်ဆိုပါက `http://localhost:5173/**` ပါ ထပ်ထည့်ထားနိုင်သည်)
- **Allow new users to sign up:** **Disabled (Off)** — ပြင်ပလူများ အကောင့်သစ် မဖွင့်နိုင်စေရန် ပိတ်ထားရမည်
- **Email Provider:** **Enabled (On)**
- **Confirm email:** **Enabled (On)** — ထို့ကြောင့် ဝန်ထမ်းအကောင့်အသစ် ဖန်တီးတိုင်း **Auto Confirm User?** ကို ခြစ်ပေးရမည်

### Staff Accounts & Role ပြန်လည်သတ်မှတ်ခြင်း
1. Supabase Dashboard → **Authentication → Users → Add user** မှ အကောင့်ဖန်တီးပါ (**Auto Confirm User?** ကို ခြစ်ပါ)။
2. SQL Editor ထဲတွင် Role ပြန်သတ်မှတ်ပါ (Email ကို မိမိအကောင့်အမှန်ဖြင့် အစားထိုးပါ):

```sql
INSERT INTO public.user_roles (user_id, role, display_name)
SELECT id, 'super_admin', 'Owner Admin'
FROM auth.users
WHERE lower(email) = lower('admin@thalikar.com')
ON CONFLICT (user_id) DO UPDATE
SET role = EXCLUDED.role,
    display_name = EXCLUDED.display_name;
```

အယ်ဒီတာအကောင့်အတွက် `'super_admin'` နေရာတွင် `'editor'` ဟု ပြောင်းသုံးပါ။ (`editor` သည် `/admin` နှင့် `delete_edition` ကို အသုံးပြုခွင့် မရှိပါ။)

---

## 5. System Health Check SQL

Database အခြေအနေ မှန်/မမှန် စစ်ဆေးရန် Supabase SQL Editor တွင် Run ပါ:

```sql
SELECT 'tables' AS item, COUNT(*) AS total
FROM information_schema.tables
WHERE table_schema = 'public'
UNION ALL
SELECT 'ad_packages', COUNT(*) FROM public.ad_packages
UNION ALL
SELECT 'user_roles', COUNT(*) FROM public.user_roles
UNION ALL
SELECT 'editions', COUNT(*) FROM public.editions
UNION ALL
SELECT 'ad_contracts', COUNT(*) FROM public.ad_contracts
UNION ALL
SELECT 'storage_buckets', COUNT(*) FROM storage.buckets
WHERE id IN ('news-media', 'ad-media');
```

Business RPC (9) ခုလုံး စုံ/မစုံ စစ်ရန်:

```sql
SELECT routine_name
FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name IN (
    'get_cms_ad_picker',
    'publish_edition',
    'archive_edition',
    'delete_edition',
    'create_ad_contract',
    'extend_ad_credits',
    'record_ad_payment',
    'revoke_ad_credits',
    'track_reader_event'
  )
ORDER BY routine_name;
```

Staff Roles စစ်ရန်:

```sql
SELECT u.email, r.role, r.display_name, u.email_confirmed_at
FROM public.user_roles r
JOIN auth.users u ON u.id = r.user_id
ORDER BY r.role;
```

---

## 6. Windows PC အသစ်တွင် Project ပြန်လည်စတင်ခြင်း

```powershell
git clone [https://github.com/azy23/thalikar-daily.git](https://github.com/azy23/thalikar-daily.git)
cd thalikar-daily
npm install
# .env.local ဖိုင်ကို project root တွင် ပြန်ဖန်တီး၍ Key များ ဖြည့်ပါ
npm run build
npm run dev
```

---

## 7. အဖြစ်များသော Error များနှင့် ဖြေရှင်းနည်း

### (က) `permission denied for table user_roles`
- **အကြောင်းရင်း:** PostgREST table-level `GRANT` မပါခြင်း သို့မဟုတ် schema cache မအသစ်ဖြစ်ခြင်း။
- **ဖြေရှင်းနည်း:** `supabase/migrations/002_fix_table_grants.sql` ကို SQL Editor တွင် ပြန် Run ပြီး `/cms` သို့မဟုတ် `/login` ကို `Ctrl + Shift + R` လုပ်ပါ။

### (ခ) `Could not find the function public.delete_edition` သို့မဟုတ် စာစောင်ဖျက်ခွင့် မရခြင်း
- **အကြောင်းရင်း:** `004_admin_delete_edition.sql` မ Run ရသေးခြင်း၊ PostgREST schema cache မအသစ်ဖြစ်ခြင်း သို့မဟုတ် လက်ရှိအကောင့်သည် `editor` ဖြစ်နေခြင်း။
- **ဖြေရှင်းနည်း:** SQL Editor တွင် `004_admin_delete_edition.sql` ကို Run ၍ `NOTIFY pgrst, 'reload schema';` လုပ်ဆောင်ပါ။ ထုတ်ဝေပြီးသား စာစောင်များကို Table Editor မှ တိုက်ရိုက်မဖျက်ဘဲ `/admin` → `Archive & Audit` tab မှသာ ဖျက်ပါ။

### (ဂ) `Admin` အကောင့် ဖျက်ပြီး ပြန်ဆောက်ပြီးနောက် ဝင်ခွင့်မရခြင်း
- **အကြောင်းရင်း:** `user_roles` တွင် `ON DELETE CASCADE` ရှိသဖြင့် အကောင့်ဟောင်း Role ပါ ပျက်သွားပြီး UID အသစ် မထည့်ရသေးခြင်း။
- **ဖြေရှင်းနည်း:** အပိုင်း (4) မှ SQL ကို အီးမေးလ်အမှန်ဖြင့် ပြန် Run ပါ။

### (ဃ) Vercel (`vercel.com`) တွင် `/auth/url-configuration` 404 ပြခြင်း
- **အကြောင်းရင်း:** Auth ဆက်တင်သည် Vercel ထဲတွင် မရှိဘဲ Supabase (`https://supabase.com/dashboard/project/wrttutvozneyhindhvqd/auth/url-configuration`) ထဲတွင် ရှိခြင်းဖြစ်သည်။

### (င) `.env.local` Error ပေါ်နေခြင်း သို့မဟုတ် Vercel တွင် အလုပ်မလုပ်ခြင်း
- **Local:** `.env.local` သည် `package.json` နှင့် တစ်တန်းတည်းရှိကြောင်း စစ်ပြီး `npm run dev` ကို ရပ်ကာ ပြန်စပါ။
- **Vercel:** Environment Variables ၃ ခုလုံး ပြန်စစ်ပြီး **Redeploy** လုပ်ပါ။

### (စ) `git push` တွင် `Recv failure: Connection was reset`
- VPN / Proxy / Antivirus firewall စစ်ဆေးပါ။
- `ipconfig /flushdns` Run ပြီး `git -c http.version=HTTP/1.1 push origin main` စမ်းပါ။
- မရသေးပါက GitHub SSH key ချိတ်၍ SSH remote (`git@github.com:azy23/thalikar-daily.git`) သို့ ပြောင်းသုံးပါ။

### (ဆ) ဖုန်းတွင် UI အသစ် မပြောင်းသေးခြင်း (PWA Cache)
- UI/JS အကြီးအကျယ် ပြင်ဆင်ပြီးတိုင်း `public/sw.js` ထဲက `CACHE_NAME = 'thalikar-shell-v1'` ကို `v2`, `v3` စသည် တိုးပေးပြီး Deploy လုပ်ပါ။ စမ်းသပ်ချိန် Incognito tab ဖြင့် ယှဉ်စစ်နိုင်ပါသည်။

### (ဇ) Supabase Free Tier Auto-Pause ဖြစ်ခြင်း
- Supabase Free plan project များသည် ရက်အနည်းငယ်ဆက်တိုက် (ပုံမှန် ၇ ရက်ဝန်းကျင်) activity မရှိပါက auto-pause ဖြစ်တတ်ပါသည်။ ဖြစ်ပွားပါက Supabase Dashboard သို့ ဝင်ပြီး **Restore project** နှိပ်ပါ (ပြန်ပွင့်ရန် မိနစ်အနည်းငယ် ကြာတတ်ပါသည်။)

---

## 8. ပုံမှန် Backup လုပ်ရမည့် အချိန်ဇယား

- **ကုဒ်ပြင်ဆင်မှုတိုင်း:** `git add . && git commit -m "..." && git push`
- **လစဉ် (သို့မဟုတ် အပတ်စဉ်):**
  - Supabase Dashboard → **Table Editor** မှ အရေးကြီးဇယားများ (`advertisers`, `ad_contracts`, `ad_payments_credits`, `editions`, `articles`, `edition_ad_placements`, `qr_locations`, `analytics_daily`, `audit_logs`) ကို CSV Export သိမ်းထားပါ။
  - `/admin` → `ငွေစာရင်း Ledger`၊ `Archive & Audit` နှင့် `QR & အစီရင်ခံစာ` တို့ကို လစဉ် စစ်ဆေးပါ။
- **စာစောင်ဖျက်ခြင်း မပြုမီ:** အရေးကြီးစာစောင်ဖြစ်ပါက ဖျက်မပစ်ဘဲ `Archive` ပြောင်းသုံးခြင်းကို ဦးစားပေးပါ။ စမ်းသပ်/မှားယွင်းစာစောင်ဖြစ်မှသာ `delete_edition` ဖြင့် ဖျက်ပါ။
- **QR Standee မှတ်တမ်း:**
  - `qr_locations` တွင် မှတ်ပုံတင်ထားသော `?loc=` ကုဒ်များကို ပုံနှိပ်ကပ်ပြီးသား Standee များ ဆက်လက်အလုပ်လုပ်နေစေရန် မဖျက်သင့်/မပြောင်းသင့်ပါ။
- **Database Dump (Optional, Supabase CLI ရှိပါက):**
  - `supabase db dump --data-only` ဖြင့် အော့ဖ်လိုင်း SQL backup သိမ်းထားနိုင်ပါသည်။