# သာလိကာ သတင်းစဉ် (`thalikar-daily`) — Backup & Recovery Guide

ဤလမ်းညွှန်သည် ကွန်ပျူတာပျက်ခြင်း၊ အကောင့်/Database ပြန်လည်တည်ဆောက်ရခြင်း သို့မဟုတ် Error ဖြစ်ပွားခြင်းများတွင် **သာလိကာ သတင်းစဉ်** စနစ်တစ်ခုလုံးကို အဆင့်ဆင့် ပြန်လည်ထူထောင်နိုင်ရန် မှတ်တမ်းတင်ထားခြင်း ဖြစ်ပါသည်။

---

## 1. Project အဓိက အချက်အလက်များ

- **Project Name:** `thalikar-daily`
- **Publication Name:** `သာလိကာ သတင်းစဉ်`
- **GitHub Repository:** `https://github.com/azy23/thalikar-daily.git`
- **Local Folder (Windows):** `C:\Users\AZY\Desktop\thalikar-daily`
- **Supabase Project Name:** `thalikar-daily` (`wrttutvozneyhindhvqd`)
- **Supabase URL:** `https://wrttutvozneyhindhvqd.supabase.co`
- **Hosting:** Vercel (Vite SPA, `vercel.json` rewrite enabled)
- **Tech Stack:** React + TypeScript + Vite + Tailwind CSS v3.4.17 + Supabase + Native PWA (`manifest.webmanifest`, `sw.js`)
- **Publishing Model:** Manual Publish only (No cron job)
- **Ad Billing Model:** Issue Credits (ထုတ်ဝေပြီးသား စာစောင်အရေအတွက်အလိုက် atomic နှုတ်ယူမှု)

### Routes
- `/today` — စာဖတ်သူအတွက် နောက်ဆုံးထုတ်ဝေထားသော စာစောင် (Static QR target; supports `?loc=shop_code`)
- `/edition/:date` — နေ့စွဲအလိုက် စာစောင်ဟောင်း (`YYYY-MM-DD`)
- `/archive` — စာစောင်ဟောင်း ရှာဖွေရေးနှင့် Offline Cache အညွှန်း
- `/login` — ဝန်ထမ်းဝင်ပေါက်
- `/cms` — သတင်းစာ ထုတ်ဝေမှု CMS (`editor`, `manager`, `super_admin`)
- `/admin` — ကြော်ငြာငွေစာရင်း၊ Issue Credit Lock/Unlock၊ Archive/Audit & QR Analytics (`manager`, `super_admin` only)

---

## 2. Environment Variables (`.env.local` & Vercel)

**လျှို့ဝှက် Key (`service_role` / secret) ကို frontend သို့မဟုတ် GitHub ထဲ မထည့်ရပါ။**

`.env.local` (Local) နှင့် Vercel → Project Settings → Environment Variables တွင် အောက်ပါ ၃ ခု ရှိရပါမည်:

```env
VITE_SUPABASE_URL=[https://wrttutvozneyhindhvqd.supabase.co](https://wrttutvozneyhindhvqd.supabase.co)
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY
VITE_APP_NAME=သာလိကာ သတင်းစဉ်