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
- `/admin` — ကြော်ငြာငွေစာရင်း၊ Issue Credit Lock/Unlock၊ စာစောင် Archive၊ `super_admin` သီးသန့် ဖျက်သိမ်း/ရှင်းလင်းရေး၊ Audit Logs နှင့် QR Standee / Analytics (`manager`, `super_admin` only)

### Role အလိုက် ခွင့်ပြုချက် အကျဉ်းချုပ်
- **`editor`:** `/cms` တွင် Draft ဖန်တီး/ပြင်/ထုတ်ဝေ (`publish_edition`) လုပ်နိုင်သည်။ `/admin`၊ ကြော်ငြာငွေစာရင်းနှင့် destructive RPC များ အသုံးပြုခွင့် မရှိပါ။
- **`manager`:** `editor` လုပ်ဆောင်ချက်အားလုံးအပြင် `/admin` တွင် ကြော်ငြာအပ်သူ/စာချုပ်/Package/QR နေရာ **ကြည့်/ထည့်/ပြင်**၊ Credit တိုး/နှုတ်၊ ငွေသွင်းမှတ်တမ်းတင်နှင့် ထုတ်ဝေပြီးစာစောင် **Archive** ပြောင်းခြင်း ပြုလုပ်နိုင်သည်။ (`advertisers`, `ad_packages`, `qr_locations` နှင့် ထုတ်ဝေပြီး/Archive စာစောင်များကို **ဖျက်ခွင့် မရှိပါ**။)
- **`super_admin`:** စနစ်တစ်ခုလုံး၏ လုပ်ပိုင်ခွင့်အပြည့်အစုံအပြင် Archived/Published/Draft စာစောင်၊ ကြော်ငြာရှင်၊ ကြော်ငြာစာချုပ်၊ QR နေရာများ ဖျက်ခြင်းနှင့် **`DELETE ALL` ဖြင့် ဒေတာအားလုံး ရှင်းလင်းခြင်း (`clear_all_data`)** ပြုလုပ်နိုင်သည်။

### အဓိက UI ပြင်ဆင်ချက် မှတ်တမ်းများ
- `src/pages/reader/ReaderEditionPage.tsx` — အများပြည်သူ စာဖတ်သူစာမျက်နှာ (Action Bar နှင့် Empty State နှစ်ခုလုံး) မှ `/login` ခလုတ်/အိုင်ကွန်ကို ဖယ်ထုတ်ထားသည်။
- `src/components/admin/QrStandeeModal.tsx` — Popup Header (`X`) နှင့် Footer (`ပိတ်မည်` / `PNG` / `Print`) ကို အသေကပ်ထားပြီး (`Esc` / Backdrop click ဖြင့် ပိတ်နိုင်)၊ Print layout ကို `print:` rules ဖြင့် ထိန်းထားသည်။
- `src/components/admin/ArchiveAuditTab.tsx` — `get_my_role()` ဖြင့် `super_admin` စစ်ဆေးပြီး `super_admin` အတွက်သာ စာစောင် (`published`/`archived`/`draft`)၊ ကြော်ငြာရှင်၊ ကြော်ငြာစာချုပ်၊ QR နေရာ ဖျက်ခလုတ်များနှင့် **Danger Zone (`DELETE ALL` အတည်ပြု Modal)** ကို ဖော်ပြသည်။ `Audit Logs` တွင် ဖျက်သိမ်းမှု အမျိုးအစား ၅ ခုလုံး (`delete_edition`, `delete_advertiser`, `delete_ad_contract`, `delete_qr_location`, `clear_all_data`) ကို အနီရောင်ဖြင့် မှတ်တမ်းပြသည်။
- `src/pages/admin/AdminPage.tsx` — `ArchiveAuditTab` သို့ `onDataChanged` callback ချိတ်ထားသဖြင့် ဖျက်သိမ်း/ရှင်းလင်းပြီးတိုင်း KPI ကိန်းဂဏန်းများနှင့် Tab အားလုံး အလိုအလျောက် Refresh ဖြစ်သည်။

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

Supabase Project အသစ်ဖွင့်ပါက (Region: Singapore `ap-southeast-1`) **SQL Editor** ထဲတွင် အောက်ပါဖိုင် **၅ ခု** ကို **အစီအစဉ်အတိုင်း** Run ပါ:

1. `supabase/migrations/001_init_thalikar.sql` — Core 9 tables, triggers, RPCs, RLS, `news-media` & `ad-media` buckets, 5 starter ad packages
2. `supabase/migrations/002_fix_table_grants.sql` — PostgREST schema/table/RPC explicit grants & `NOTIFY pgrst, 'reload schema';`
3. `supabase/migrations/003_analytics_and_qr.sql` — `qr_locations`, `analytics_daily`, `track_reader_event()` RPC, RLS & grants
4. `supabase/migrations/004_admin_delete_edition.sql` — မူလ `delete_edition()` RPC စတင်ထည့်သွင်းမှု
5. `supabase/migrations/005_super_admin_delete_all.sql` — Direct `DELETE` RLS Policy များကို `super_admin` သီးသန့် တင်းကျပ်ခြင်း၊ `delete_edition()` ကို `super_admin` သီးသန့် ပြောင်းလဲခြင်း၊ `delete_advertiser()` / `delete_ad_contract()` / `delete_qr_location()` / `clear_all_data()` RPC အသစ် ၄ ခုနှင့် explicit grants + `NOTIFY pgrst, 'reload schema';`

### Expected Objects
- **Tables (11):** `ad_contracts`, `ad_packages`, `ad_payments_credits`, `advertisers`, `analytics_daily`, `articles`, `audit_logs`, `edition_ad_placements`, `editions`, `qr_locations`, `user_roles`
- **Storage Buckets (2):** `news-media` (public read, staff write), `ad-media` (public read, manager write)
- **Role Helper Functions (4):** `get_my_role`, `is_staff`, `is_manager`, `is_super_admin`
- **Business RPCs (13):** `get_cms_ad_picker`, `publish_edition`, `archive_edition`, `delete_edition`, `delete_advertiser`, `delete_ad_contract`, `delete_qr_location`, `clear_all_data`, `create_ad_contract`, `extend_ad_credits`, `record_ad_payment`, `revoke_ad_credits`, `track_reader_event`

### Direct `DELETE` RLS Policies (`005_super_admin_delete_all.sql`)
- **`public.advertisers`:** `SELECT`/`INSERT`/`UPDATE` = `is_manager()` | **`DELETE` = `is_super_admin()`** (`advertisers_super_admin_delete`)
- **`public.ad_packages`:** `SELECT` = `is_staff()`, `INSERT`/`UPDATE` = `is_manager()` | **`DELETE` = `is_super_admin()`** (`packages_super_admin_delete`)
- **`public.qr_locations`:** `SELECT`/`INSERT`/`UPDATE` = `is_manager()` | **`DELETE` = `is_super_admin()`** (`qr_locations_super_admin_delete`)
- *(မှတ်ချက် — CMS ထဲက Draft စာစောင်အသစ် ဖျက်ခွင့် `editions_staff_delete_draft` policy ကို မူလအတိုင်း ချန်ထားပါသည်။)*

### `super_admin` သီးသန့် Delete & Clear-Out RPCs (`005_super_admin_delete_all.sql`)

အောက်ပါ RPC **၅ ခုလုံး** သည် `public.is_super_admin()` စစ်ဆေးမှု ပါဝင်ပြီး `PUBLIC` / `anon` မှ ခေါ်ခွင့် ပိတ်ထားကာ `authenticated` သို့သာ `EXECUTE` grant ပေးထားပါသည် (Database transaction အတွင်း၌သာ `app.allow_contract_finance` နှင့် `app.allow_publish` ကို `'true'` ဖွင့်၍ ဖျက်ပြီး Audit Log မှတ်တမ်းတင်သည်။)

#### (၁) `public.delete_edition(p_edition_id UUID, p_refund_ad_credits BOOLEAN DEFAULT false) RETURNS JSONB`
- `published`, `archived` နှင့် `draft` စာစောင်များကို ဖျက်နိုင်သည်။
- `p_refund_ad_credits = true` ဖြစ်ပြီး စာစောင်သည် `published` သို့မဟုတ် `archived` ဖြစ်ပါက `is_billed = true` ဖြစ်သော စာချုပ်များ၏ `credits_used` (၀ ထက်ကြီးလျှင်) ကို ၁ ခုစီ ပြန်လျှော့ပေးသည်။
- Audit Log (`action = 'delete_edition'`, `target_table = 'editions'`) ကို အရင်သိမ်းပြီး `edition_ad_placements` → `editions` ကို ဖျက်သည် (`articles` နှင့် `analytics_daily` cascade အတူပျက်သည်။)
- **Return JSONB:** `edition_id`, `edition_date`, `issue_no`, `previous_status`, `articles_deleted`, `placements_deleted`, `refunded_credits`

#### (၂) `public.delete_advertiser(p_advertiser_id UUID) RETURNS JSONB`
- ကြော်ငြာရှင်တစ်ဦးနှင့် ဆက်စပ်နေသည့် မှတ်တမ်းအားလုံးကို FK-safe အစဉ် (`edition_ad_placements` → `analytics_daily` [ad rows] → `ad_payments_credits` → `ad_contracts` → `advertisers`) အတိုင်း ဖျက်သည်။
- Audit Log: `action = 'delete_advertiser'`, `target_table = 'advertisers'`
- **Return JSONB:** `advertiser_id`, `name`, `contracts_deleted`, `payments_deleted`, `placements_deleted`, `analytics_deleted`

#### (၃) `public.delete_ad_contract(p_contract_id UUID) RETURNS JSONB`
- ကြော်ငြာရှင်ကို ချန်ထားပြီး စာချုပ်တစ်ခုနှင့် ဆက်စပ်သော `edition_ad_placements`, `analytics_daily`, `ad_payments_credits` တို့ကို ဖျက်သည်။
- Audit Log: `action = 'delete_ad_contract'`, `target_table = 'ad_contracts'`
- **Return JSONB:** `contract_id`, `title`, `payments_deleted`, `placements_deleted`, `analytics_deleted`

#### (၄) `public.delete_qr_location(p_location_id UUID) RETURNS JSONB`
- QR ဆိုင်/နေရာ (`qr_locations`) တစ်ခုကို ဖျက်သည်။
- Audit Log: `action = 'delete_qr_location'`, `target_table = 'qr_locations'`
- **Return JSONB:** `location_id`, `code`, `label`

#### (၅) `public.clear_all_data(...) RETURNS JSONB`
- **Signature:**
  ```sql
  public.clear_all_data(
    p_confirm_text TEXT,
    p_clear_editions BOOLEAN DEFAULT true,
    p_clear_advertisers BOOLEAN DEFAULT true,
    p_clear_qr_locations BOOLEAN DEFAULT false,
    p_clear_ad_packages BOOLEAN DEFAULT false,
    p_clear_audit_logs BOOLEAN DEFAULT false,
    p_reset_credits_used BOOLEAN DEFAULT false
  ) RETURNS JSONB
  ```
- **ဘေးကင်းရေး အတားအဆီးများ:**
  - `p_confirm_text` သည် **`DELETE ALL`** အတိအကျ ဖြစ်ရမည်။
  - ရှင်းလင်းမည့် option ၅ ခုအနက် အနည်းဆုံး ၁ ခု `true` ဖြစ်ရမည်။
  - **`user_roles` နှင့် `auth.users` (ဝန်ထမ်းအကောင့်များ) ကို လုံးဝ မဖျက်ပါ။**
- **အထူးအပြုအမူ:**
  - `p_clear_editions = true` ဖြစ်ပြီး `p_clear_advertisers = false` ဖြစ်မှသာ `p_reset_credits_used = true` က ကျန်စာချုပ်များ၏ `credits_used` ကို `0` သို့ ပြန်ချပေးသည်။
  - `p_clear_audit_logs = true` ရွေးထားသော်လည်း အဟောင်းများကို ဖျက်ပြီးနောက် ယခုရှင်းလင်းမှု၏ မှတ်တမ်းအသစ် ၁ ကြောင်း (`action = 'clear_all_data'`, `target_table = 'system'`) ကို အသစ်ပြန်ရေးထားသည်။
- **Return JSONB:** `editions_deleted`, `articles_deleted`, `placements_deleted`, `analytics_deleted`, `advertisers_deleted`, `contracts_deleted`, `payments_deleted`, `qr_locations_deleted`, `packages_deleted`, `audit_logs_deleted`, `credits_reset_count`

### ဖျက်သိမ်းမှုဆိုင်ရာ သတိပြုရန် အချက်များ
- Supabase Storage (`news-media`, `ad-media`) ထဲရှိ ဓာတ်ပုံဖိုင်များကို SQL RPC များက **အလိုအလျောက် မဖျက်ပေးပါ** — ပုံဖိုင်များပါ ရှင်းလင်းလိုပါက Supabase Dashboard → **Storage** မှ ကိုယ်တိုင် ဖျက်ရပါမည်။
- `delete_edition` မှ Credit Refund သည် `ad_contracts.credits_used` ကို ပြန်လျှော့ပြီး `audit_logs` ထဲတွင် မှတ်တမ်းတင်ခြင်းဖြစ်ကာ `ad_payments_credits` ledger ဇယားထဲသို့ သီးခြား row အသစ် မထည့်ပါ။
- စာဖတ်သူဖုန်းထဲက `localStorage` offline cache တွင် ယခင်သိမ်းမိပြီးသား စာစောင်သည် အင်တာနက်ပြန်ရပြီး စာမျက်နှာအသစ် ပြန်ခေါ်မှ အများအားဖြင့် အစားထိုးသွားပါမည်။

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

မန်နေဂျာအကောင့်အတွက် `'manager'`၊ အယ်ဒီတာအကောင့်အတွက် `'editor'` ဟု ပြောင်းသုံးပါ။ (ဖျက်သိမ်း/ရှင်းလင်းရေး ခလုတ်များသည် `'super_admin'` အကောင့်တွင်သာ ပေါ်ပါမည်။)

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

Business RPC (**13**) ခုလုံး စုံ/မစုံ စစ်ရန်:

```sql
SELECT routine_name
FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name IN (
    'get_cms_ad_picker',
    'publish_edition',
    'archive_edition',
    'delete_edition',
    'delete_advertiser',
    'delete_ad_contract',
    'delete_qr_location',
    'clear_all_data',
    'create_ad_contract',
    'extend_ad_credits',
    'record_ad_payment',
    'revoke_ad_credits',
    'track_reader_event'
  )
ORDER BY routine_name;
```

`super_admin` သီးသန့် `DELETE` RLS Policy များ စစ်ရန်:

```sql
SELECT tablename, policyname, cmd, qual
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('advertisers', 'ad_packages', 'qr_locations')
  AND cmd = 'DELETE'
ORDER BY tablename;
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

### (ခ) `/admin` → `Archive & Audit` ထဲမှာ `ဖျက်မည်` ခလုတ်နှင့် Danger Zone မပေါ်ခြင်း
- **အကြောင်းရင်း:** လက်ရှိဝင်ထားသော အကောင့်သည် `super_admin` မဟုတ်ဘဲ `manager` (သို့မဟုတ် `editor`) ဖြစ်နေခြင်း၊ သို့မဟုတ် `005_super_admin_delete_all.sql` မ Run ရသေးခြင်း။
- **ဖြေရှင်းနည်း:** အပိုင်း (5) ရှိ Staff Roles SQL ဖြင့် `role` ကို စစ်ဆေးပါ (လိုအပ်ပါက အပိုင်း 4 SQL ဖြင့် `'super_admin'` သို့ ပြောင်းပါ)။ ပြီးလျှင် `005_super_admin_delete_all.sql` Run ပြီး Page ကို `Ctrl + Shift + R` Refresh လုပ်ပါ။

### (ဂ) `Could not find the function public.delete_advertiser` / `clear_all_data` စသည်
- **အကြောင်းရင်း:** `005_super_admin_delete_all.sql` မ Run ရသေးခြင်း သို့မဟုတ် PostgREST schema cache မအသစ်ဖြစ်ခြင်း။
- **ဖြေရှင်းနည်း:** SQL Editor တွင် `005_super_admin_delete_all.sql` ကို Run ၍ `NOTIFY pgrst, 'reload schema';` လုပ်ဆောင်ပါ။

### (ဃ) `Admin` အကောင့် ဖျက်ပြီး ပြန်ဆောက်ပြီးနောက် ဝင်ခွင့်မရခြင်း
- **အကြောင်းရင်း:** `user_roles` တွင် `ON DELETE CASCADE` ရှိသဖြင့် အကောင့်ဟောင်း Role ပါ ပျက်သွားပြီး UID အသစ် မထည့်ရသေးခြင်း။
- **ဖြေရှင်းနည်း:** အပိုင်း (4) မှ SQL ကို အီးမေးလ်အမှန်ဖြင့် ပြန် Run ပါ။

### (င) Vercel (`vercel.com`) တွင် `/auth/url-configuration` 404 ပြခြင်း
- **အကြောင်းရင်း:** Auth ဆက်တင်သည် Vercel ထဲတွင် မရှိဘဲ Supabase (`https://supabase.com/dashboard/project/wrttutvozneyhindhvqd/auth/url-configuration`) ထဲတွင် ရှိခြင်းဖြစ်သည်။

### (စ) `.env.local` Error ပေါ်နေခြင်း သို့မဟုတ် Vercel တွင် အလုပ်မလုပ်ခြင်း
- **Local:** `.env.local` သည် `package.json` နှင့် တစ်တန်းတည်းရှိကြောင်း စစ်ပြီး `npm run dev` ကို ရပ်ကာ ပြန်စပါ။
- **Vercel:** Environment Variables ၃ ခုလုံး ပြန်စစ်ပြီး **Redeploy** လုပ်ပါ။

### (ဆ) `git push` တွင် `Recv failure: Connection was reset`
- VPN / Proxy / Antivirus firewall စစ်ဆေးပါ။
- `ipconfig /flushdns` Run ပြီး `git -c http.version=HTTP/1.1 push origin main` စမ်းပါ။
- မရသေးပါက GitHub SSH key ချိတ်၍ SSH remote (`git@github.com:azy23/thalikar-daily.git`) သို့ ပြောင်းသုံးပါ။

### (ဇ) ဖုန်းတွင် UI အသစ် မပြောင်းသေးခြင်း (PWA Cache)
- UI/JS အကြီးအကျယ် ပြင်ဆင်ပြီးတိုင်း `public/sw.js` ထဲက `CACHE_NAME = 'thalikar-shell-v1'` ကို `v2`, `v3` စသည် တိုးပေးပြီး Deploy လုပ်ပါ။ စမ်းသပ်ချိန် Incognito tab ဖြင့် ယှဉ်စစ်နိုင်ပါသည်။

### (ဈ) Supabase Free Tier Auto-Pause ဖြစ်ခြင်း
- Supabase Free plan project များသည် ရက်အနည်းငယ်ဆက်တိုက် (ပုံမှန် ၇ ရက်ဝန်းကျင်) activity မရှိပါက auto-pause ဖြစ်တတ်ပါသည်။ ဖြစ်ပွားပါက Supabase Dashboard သို့ ဝင်ပြီး **Restore project** နှိပ်ပါ (ပြန်ပွင့်ရန် မိနစ်အနည်းငယ် ကြာတတ်ပါသည်။)

---

## 8. ပုံမှန် Backup လုပ်ရမည့် အချိန်ဇယား

- **ကုဒ်ပြင်ဆင်မှုတိုင်း:** `git add . && git commit -m "..." && git push`
- **လစဉ် (သို့မဟုတ် အပတ်စဉ်):**
  - Supabase Dashboard → **Table Editor** မှ အရေးကြီးဇယားများ (`advertisers`, `ad_contracts`, `ad_payments_credits`, `editions`, `articles`, `edition_ad_placements`, `qr_locations`, `analytics_daily`, `audit_logs`) ကို CSV Export သိမ်းထားပါ။
  - `/admin` → `ငွေစာရင်း Ledger`၊ `Archive & Audit` နှင့် `QR & အစီရင်ခံစာ` တို့ကို လစဉ် စစ်ဆေးပါ။
- **ဖျက်သိမ်း/ရှင်းလင်းခြင်း မပြုမီ:** အရေးကြီးစာစောင်ဖြစ်ပါက ဖျက်မပစ်ဘဲ `Archive` ပြောင်းသုံးခြင်းကို ဦးစားပေးပါ။ `clear_all_data` (`DELETE ALL`) မလုပ်မီ CSV Backup အရင်သိမ်းထားသင့်ပါသည်။
- **QR Standee မှတ်တမ်း:**
  - `qr_locations` တွင် မှတ်ပုံတင်ထားသော `?loc=` ကုဒ်များကို ပုံနှိပ်ကပ်ပြီးသား Standee များ ဆက်လက်အလုပ်လုပ်နေစေရန် မလိုအပ်ဘဲ မဖျက်သင့်/မပြောင်းသင့်ပါ။
- **Database Dump (Optional, Supabase CLI ရှိပါက):**
  - `supabase db dump --data-only` ဖြင့် အော့ဖ်လိုင်း SQL backup သိမ်းထားနိုင်ပါသည်။