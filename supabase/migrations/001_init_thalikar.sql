-- ============================================================================
-- သာလိကာ သတင်းစဉ် (thalikar-daily)
-- Issue-Credit Based Ad & Manual Publish CMS Schema
-- File: supabase/migrations/001_init_thalikar.sql
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. TABLES
-- ----------------------------------------------------------------------------

-- 1.1 Staff roles (CMS editor vs Management manager vs super_admin)
CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('editor', 'manager', 'super_admin')),
  display_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1.2 Advertisers (private to manager / super_admin)
CREATE TABLE IF NOT EXISTS public.advertisers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT,
  business_type TEXT,
  address TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1.3 Ad packages (rate per published issue)
CREATE TABLE IF NOT EXISTS public.ad_packages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slot_type TEXT NOT NULL CHECK (
    slot_type IN ('ear_box', 'inline_box', 'full_page', 'classified', 'edition_sponsor')
  ),
  label TEXT NOT NULL,
  rate_per_issue NUMERIC(12, 2) NOT NULL CHECK (rate_per_issue >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1.4 Ad contracts (Issue Credit balance & lock state)
CREATE TABLE IF NOT EXISTS public.ad_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  advertiser_id UUID NOT NULL REFERENCES public.advertisers(id) ON DELETE RESTRICT,
  package_id UUID REFERENCES public.ad_packages(id) ON DELETE SET NULL,
  slot_type TEXT NOT NULL CHECK (
    slot_type IN ('ear_box', 'inline_box', 'full_page', 'classified', 'edition_sponsor')
  ),
  title TEXT NOT NULL,
  body_copy TEXT,
  image_url TEXT,
  cta_type TEXT NOT NULL DEFAULT 'none' CHECK (cta_type IN ('none', 'tel', 'viber', 'url', 'map')),
  cta_value TEXT,
  credits_purchased INTEGER NOT NULL DEFAULT 0 CHECK (credits_purchased >= 0),
  credits_used INTEGER NOT NULL DEFAULT 0 CHECK (credits_used >= 0),
  credits_remaining INTEGER GENERATED ALWAYS AS (credits_purchased - credits_used) STORED,
  agreed_total NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (agreed_total >= 0),
  paid_total NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (paid_total >= 0),
  allow_credit BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'cancelled')),
  note TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_credits_used_le_purchased CHECK (credits_used <= credits_purchased)
);

-- 1.5 Immutable payment & credit extension ledger
CREATE TABLE IF NOT EXISTS public.ad_payments_credits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.ad_contracts(id) ON DELETE RESTRICT,
  action_type TEXT NOT NULL CHECK (
    action_type IN ('initial', 'extension', 'bonus_credit', 'payment_only', 'credit_revoke')
  ),
  credits_delta INTEGER NOT NULL DEFAULT 0,
  prev_credits_purchased INTEGER NOT NULL,
  new_credits_purchased INTEGER NOT NULL,
  amount_charged NUMERIC(12, 2) NOT NULL DEFAULT 0,
  amount_paid NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'none' CHECK (
    payment_method IN ('cash', 'kpay', 'wavepay', 'ayapay', 'bank_transfer', 'other', 'none')
  ),
  receipt_ref TEXT,
  note TEXT,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1.6 Editions (Manual Publish only — no cron job required)
CREATE TABLE IF NOT EXISTS public.editions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  edition_date DATE NOT NULL UNIQUE,
  volume_no INTEGER NOT NULL DEFAULT 1,
  issue_no INTEGER NOT NULL UNIQUE,
  myanmar_era_date TEXT,
  weather_note TEXT,
  editor_note TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  published_at TIMESTAMPTZ,
  published_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1.7 Articles / cartoons / quotes inside an edition
CREATE TABLE IF NOT EXISTS public.articles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  edition_id UUID NOT NULL REFERENCES public.editions(id) ON DELETE CASCADE,
  section TEXT NOT NULL DEFAULT 'general',
  layout_type TEXT NOT NULL DEFAULT 'standard' CHECK (
    layout_type IN ('hero', 'standard', 'quote', 'cartoon', 'notice')
  ),
  sort_order INTEGER NOT NULL DEFAULT 0,
  headline TEXT NOT NULL,
  subheadline TEXT,
  body TEXT,
  image_url TEXT,
  image_caption TEXT,
  image_filter TEXT NOT NULL DEFAULT 'sepia_bw' CHECK (
    image_filter IN ('original', 'sepia_bw', 'halftone')
  ),
  is_breaking BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1.8 Ad placements inside an edition (also acts as billing proof & archive snapshot)
CREATE TABLE IF NOT EXISTS public.edition_ad_placements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  edition_id UUID NOT NULL REFERENCES public.editions(id) ON DELETE CASCADE,
  ad_contract_id UUID NOT NULL REFERENCES public.ad_contracts(id) ON DELETE RESTRICT,
  slot_type TEXT NOT NULL CHECK (
    slot_type IN ('ear_box', 'inline_box', 'full_page', 'classified', 'edition_sponsor')
  ),
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_billed BOOLEAN NOT NULL DEFAULT false,
  billed_at TIMESTAMPTZ,
  snapshot_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_edition_ad_contract UNIQUE (edition_id, ad_contract_id)
);

-- 1.9 Audit logs (immutable)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_table TEXT NOT NULL,
  target_id UUID,
  detail_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for fast queries & pagination
CREATE INDEX IF NOT EXISTS idx_ad_contracts_advertiser ON public.ad_contracts(advertiser_id);
CREATE INDEX IF NOT EXISTS idx_ad_contracts_status ON public.ad_contracts(status);
CREATE INDEX IF NOT EXISTS idx_payments_contract_created ON public.ad_payments_credits(contract_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_editions_status_date ON public.editions(status, edition_date DESC);
CREATE INDEX IF NOT EXISTS idx_articles_edition_sort ON public.articles(edition_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_placements_edition ON public.edition_ad_placements(edition_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_placements_contract_billed ON public.edition_ad_placements(ad_contract_id, is_billed);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);

-- ----------------------------------------------------------------------------
-- 2. ROLE HELPER FUNCTIONS (SECURITY DEFINER avoids RLS recursion)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.user_roles WHERE user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_manager()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role IN ('manager', 'super_admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role = 'super_admin'
  );
$$;

-- ----------------------------------------------------------------------------
-- 3. INTEGRITY TRIGGERS
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.trg_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_advertisers_updated_at ON public.advertisers;
CREATE TRIGGER set_advertisers_updated_at
  BEFORE UPDATE ON public.advertisers
  FOR EACH ROW EXECUTE FUNCTION public.trg_set_updated_at();

DROP TRIGGER IF EXISTS set_ad_contracts_updated_at ON public.ad_contracts;
CREATE TRIGGER set_ad_contracts_updated_at
  BEFORE UPDATE ON public.ad_contracts
  FOR EACH ROW EXECUTE FUNCTION public.trg_set_updated_at();

DROP TRIGGER IF EXISTS set_editions_updated_at ON public.editions;
CREATE TRIGGER set_editions_updated_at
  BEFORE UPDATE ON public.editions
  FOR EACH ROW EXECUTE FUNCTION public.trg_set_updated_at();

DROP TRIGGER IF EXISTS set_articles_updated_at ON public.articles;
CREATE TRIGGER set_articles_updated_at
  BEFORE UPDATE ON public.articles
  FOR EACH ROW EXECUTE FUNCTION public.trg_set_updated_at();

-- 3.1 Protect ad_contracts financial/credit fields from direct edits
CREATE OR REPLACE FUNCTION public.trg_protect_contract_finance()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('app.allow_contract_finance', true) = 'true' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    RAISE EXCEPTION 'ကြော်ငြာစာချုပ်အသစ်ကို create_ad_contract() RPC မှတဆင့်သာ ဖန်တီးပါ';
  END IF;

  IF NEW.credits_purchased IS DISTINCT FROM OLD.credits_purchased
     OR NEW.credits_used IS DISTINCT FROM OLD.credits_used
     OR NEW.agreed_total IS DISTINCT FROM OLD.agreed_total
     OR NEW.paid_total IS DISTINCT FROM OLD.paid_total THEN
    RAISE EXCEPTION 'စာစောင်အရေအတွက်နှင့် ငွေစာရင်းကို Management RPC မှတဆင့်သာ ပြင်ဆင်နိုင်ပါသည်';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_contract_finance ON public.ad_contracts;
CREATE TRIGGER protect_contract_finance
  BEFORE INSERT OR UPDATE ON public.ad_contracts
  FOR EACH ROW EXECUTE FUNCTION public.trg_protect_contract_finance();

-- 3.2 Protect editions status transitions (Manual Publish must use RPC)
CREATE OR REPLACE FUNCTION public.trg_protect_edition_publish()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.status = 'archived' AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Archive လုပ်ပြီးသား စာစောင်ကို ပြင်ဆင်၍ မရပါ';
  END IF;

  IF OLD.status = 'draft' AND NEW.status = 'published' THEN
    IF current_setting('app.allow_publish', true) IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'publish_edition() RPC မှတဆင့်သာ စာစောင်ထုတ်ဝေနိုင်ပါသည်';
    END IF;
  END IF;

  IF OLD.status = 'published' AND NEW.status = 'draft' THEN
    RAISE EXCEPTION 'ထုတ်ဝေပြီးသား စာစောင်ကို Draft ပြန်ပြောင်း၍ မရပါ';
  END IF;

  IF OLD.status = 'draft' AND NEW.status = 'archived' THEN
    RAISE EXCEPTION 'မထုတ်ဝေရသေးသော Draft စာစောင်ကို Archive လုပ်၍ မရပါ';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_edition_publish ON public.editions;
CREATE TRIGGER protect_edition_publish
  BEFORE UPDATE ON public.editions
  FOR EACH ROW EXECUTE FUNCTION public.trg_protect_edition_publish();

-- 3.3 Check credit availability & serialize concurrent draft reservations
CREATE OR REPLACE FUNCTION public.trg_check_ad_placement()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_edition_status TEXT;
  v_contract public.ad_contracts%ROWTYPE;
  v_reserved_other INT;
  v_available INT;
BEGIN
  SELECT status INTO v_edition_status
  FROM public.editions
  WHERE id = NEW.edition_id;

  IF v_edition_status IS NULL THEN
    RAISE EXCEPTION 'စာစောင် မတွေ့ရှိပါ';
  END IF;

  IF v_edition_status <> 'draft' THEN
    RAISE EXCEPTION 'ထုတ်ဝေပြီးသား သို့မဟုတ် Archive စာစောင်ထဲသို့ ကြော်ငြာအသစ် ထည့်၍ မရပါ';
  END IF;

  -- FOR UPDATE prevents two concurrent draft inserts from overbooking the last credit
  SELECT * INTO v_contract
  FROM public.ad_contracts
  WHERE id = NEW.ad_contract_id
  FOR UPDATE;

  IF v_contract.id IS NULL THEN
    RAISE EXCEPTION 'ကြော်ငြာစာချုပ် မတွေ့ရှိပါ';
  END IF;

  IF v_contract.status <> 'active' THEN
    RAISE EXCEPTION 'ဤကြော်ငြာကို ရပ်နားထားသည် သို့မဟုတ် ပယ်ဖျက်ထားပါသည်';
  END IF;

  IF v_contract.paid_total < v_contract.agreed_total AND NOT v_contract.allow_credit THEN
    RAISE EXCEPTION 'ငွေအပြည့် မချေရသေးပါ — Management Dashboard မှ ငွေသွင်းမှတ်တမ်းတင်ပါ သို့မဟုတ် အကြွေးခွင့်ပြုချက် ဖွင့်ပါ';
  END IF;

  SELECT COUNT(*)::INT INTO v_reserved_other
  FROM public.edition_ad_placements p
  JOIN public.editions e ON e.id = p.edition_id
  WHERE p.ad_contract_id = NEW.ad_contract_id
    AND p.is_billed = false
    AND e.status = 'draft'
    AND (TG_OP = 'INSERT' OR p.id <> NEW.id);

  v_available := v_contract.credits_remaining - v_reserved_other;

  IF v_available <= 0 THEN
    IF v_contract.credits_remaining <= 0 THEN
      RAISE EXCEPTION 'ကြော်ငြာစာစောင် လက်ကျန်ကုန်နေပါပြီ — Management Dashboard မှ စာစောင်အရေအတွက် ထပ်တိုးပေးပါ';
    ELSE
      RAISE EXCEPTION 'လက်ကျန် % စောင်လုံးကို အခြား Draft စာစောင်များတွင် ကြိုသုံးထားပြီး ဖြစ်ပါသည်', v_contract.credits_remaining;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS check_ad_placement ON public.edition_ad_placements;
CREATE TRIGGER check_ad_placement
  BEFORE INSERT OR UPDATE OF edition_id, ad_contract_id ON public.edition_ad_placements
  FOR EACH ROW EXECUTE FUNCTION public.trg_check_ad_placement();

-- 3.4 Lock billed placements permanently (protect billing & archive snapshot)
CREATE OR REPLACE FUNCTION public.trg_protect_billed_placement()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('app.allow_publish', true) = 'true' THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.is_billed = true OR NEW.billed_at IS NOT NULL OR NEW.snapshot_json IS NOT NULL THEN
      RAISE EXCEPTION 'ကြော်ငြာ Billing အချက်အလက်ကို တိုက်ရိုက်ထည့်၍ မရပါ';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.is_billed = true THEN
      RAISE EXCEPTION 'ထုတ်ဝေပြီးသား စာစောင်မှ ကြော်ငြာကို ဖျက်၍ မရပါ';
    END IF;
    RETURN OLD;
  END IF;

  -- UPDATE
  IF OLD.is_billed = false AND NEW.is_billed = true THEN
    RAISE EXCEPTION 'publish_edition() RPC မှတဆင့်သာ ကြော်ငြာထုတ်ဝေမှု အတည်ပြုနိုင်ပါသည်';
  END IF;

  IF OLD.is_billed = true THEN
    IF NEW.edition_id IS DISTINCT FROM OLD.edition_id
       OR NEW.ad_contract_id IS DISTINCT FROM OLD.ad_contract_id
       OR NEW.slot_type IS DISTINCT FROM OLD.slot_type
       OR NEW.is_billed IS DISTINCT FROM OLD.is_billed
       OR NEW.billed_at IS DISTINCT FROM OLD.billed_at
       OR NEW.snapshot_json IS DISTINCT FROM OLD.snapshot_json THEN
      RAISE EXCEPTION 'ထုတ်ဝေပြီးသား ကြော်ငြာမှတ်တမ်းကို ပြင်ဆင်၍ မရပါ';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_billed_placement ON public.edition_ad_placements;
CREATE TRIGGER protect_billed_placement
  BEFORE INSERT OR UPDATE OR DELETE ON public.edition_ad_placements
  FOR EACH ROW EXECUTE FUNCTION public.trg_protect_billed_placement();

-- ----------------------------------------------------------------------------
-- 4. RPC FUNCTIONS (CMS & MANAGEMENT)
-- ----------------------------------------------------------------------------

-- 4.1 Safe CMS Ad Picker (hides advertiser phone/revenue from editors)
CREATE OR REPLACE FUNCTION public.get_cms_ad_picker(
  p_exclude_edition_id UUID DEFAULT NULL
)
RETURNS TABLE (
  contract_id UUID,
  advertiser_name TEXT,
  slot_type TEXT,
  title TEXT,
  body_copy TEXT,
  image_url TEXT,
  cta_type TEXT,
  cta_value TEXT,
  credits_purchased INTEGER,
  credits_used INTEGER,
  credits_remaining INTEGER,
  reserved_in_other_drafts INTEGER,
  available_to_place INTEGER,
  status TEXT,
  payment_ok BOOLEAN,
  allow_credit BOOLEAN,
  is_locked BOOLEAN,
  lock_reason TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION 'ခွင့်ပြုချက် မရှိပါ';
  END IF;

  RETURN QUERY
  SELECT
    c.id AS contract_id,
    a.name AS advertiser_name,
    c.slot_type,
    c.title,
    c.body_copy,
    c.image_url,
    c.cta_type,
    c.cta_value,
    c.credits_purchased,
    c.credits_used,
    c.credits_remaining,
    COALESCE(r.reserved_cnt, 0)::INT AS reserved_in_other_drafts,
    GREATEST(c.credits_remaining - COALESCE(r.reserved_cnt, 0), 0)::INT AS available_to_place,
    c.status,
    (c.paid_total >= c.agreed_total OR c.allow_credit) AS payment_ok,
    c.allow_credit,
    (
      c.status <> 'active'
      OR NOT (c.paid_total >= c.agreed_total OR c.allow_credit)
      OR (c.credits_remaining - COALESCE(r.reserved_cnt, 0)) <= 0
    ) AS is_locked,
    CASE
      WHEN c.status = 'paused' THEN 'ရပ်နားထားသည် — Management မှ ပြန်ဖွင့်ပါ'
      WHEN c.status = 'cancelled' THEN 'ပယ်ဖျက်ပြီး ကြော်ငြာ'
      WHEN c.paid_total < c.agreed_total AND NOT c.allow_credit THEN 'ငွေအပြည့် မချေရသေးပါ — Management မှ စစ်ဆေးပါ'
      WHEN c.credits_remaining <= 0 THEN 'စာစောင်လက်ကျန် ကုန်ပြီး — Management မှ ထပ်တိုးပါ'
      WHEN (c.credits_remaining - COALESCE(r.reserved_cnt, 0)) <= 0 THEN 'လက်ကျန်ကို အခြား Draft တွင် ကြိုသုံးထားသည်'
      ELSE NULL
    END AS lock_reason
  FROM public.ad_contracts c
  JOIN public.advertisers a ON a.id = c.advertiser_id
  LEFT JOIN LATERAL (
    SELECT COUNT(*)::INT AS reserved_cnt
    FROM public.edition_ad_placements p
    JOIN public.editions e ON e.id = p.edition_id
    WHERE p.ad_contract_id = c.id
      AND p.is_billed = false
      AND e.status = 'draft'
      AND (p_exclude_edition_id IS NULL OR p.edition_id <> p_exclude_edition_id)
  ) r ON true
  ORDER BY
    (
      c.status <> 'active'
      OR NOT (c.paid_total >= c.agreed_total OR c.allow_credit)
      OR (c.credits_remaining - COALESCE(r.reserved_cnt, 0)) <= 0
    ) ASC,
    c.credits_remaining ASC,
    c.created_at DESC;
END;
$$;

-- 4.2 Manual Publish Edition (atomic credit deduction + archive snapshot)
CREATE OR REPLACE FUNCTION public.publish_edition(
  p_edition_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_edition public.editions%ROWTYPE;
  v_article_count INT;
  v_rec RECORD;
  v_ads_billed INT := 0;
  v_snapshot JSONB;
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION 'ခွင့်ပြုချက် မရှိပါ';
  END IF;

  SELECT * INTO v_edition
  FROM public.editions
  WHERE id = p_edition_id
  FOR UPDATE;

  IF v_edition.id IS NULL THEN
    RAISE EXCEPTION 'စာစောင် မတွေ့ရှိပါ';
  END IF;

  IF v_edition.status <> 'draft' THEN
    RAISE EXCEPTION 'ဤစာစောင်သည် ထုတ်ဝေပြီးသား သို့မဟုတ် Archive လုပ်ပြီးသား ဖြစ်ပါသည်';
  END IF;

  SELECT COUNT(*)::INT INTO v_article_count
  FROM public.articles
  WHERE edition_id = p_edition_id;

  IF v_article_count = 0 THEN
    RAISE EXCEPTION 'သတင်း အနည်းဆုံး ၁ ပုဒ် ပါဝင်မှ ထုတ်ဝေနိုင်ပါသည်';
  END IF;

  PERFORM set_config('app.allow_contract_finance', 'true', true);
  PERFORM set_config('app.allow_publish', 'true', true);

  FOR v_rec IN
    SELECT
      p.id AS placement_id,
      p.ad_contract_id,
      p.slot_type AS placement_slot,
      c.title,
      c.body_copy,
      c.image_url,
      c.cta_type,
      c.cta_value,
      c.credits_remaining,
      c.agreed_total,
      c.paid_total,
      c.allow_credit,
      c.status AS contract_status,
      a.name AS advertiser_name
    FROM public.edition_ad_placements p
    JOIN public.ad_contracts c ON c.id = p.ad_contract_id
    JOIN public.advertisers a ON a.id = c.advertiser_id
    WHERE p.edition_id = p_edition_id
      AND p.is_billed = false
    ORDER BY c.id
    FOR UPDATE OF p, c
  LOOP
    IF v_rec.contract_status <> 'active' THEN
      RAISE EXCEPTION 'ကြော်ငြာ "%" သည် ရပ်နား/ပယ်ဖျက်ထားသဖြင့် ထုတ်ဝေ၍ မရပါ', v_rec.title;
    END IF;

    IF v_rec.paid_total < v_rec.agreed_total AND NOT v_rec.allow_credit THEN
      RAISE EXCEPTION 'ကြော်ငြာ "%" သည် ငွေအပြည့် မချေရသေးပါ', v_rec.title;
    END IF;

    IF v_rec.credits_remaining <= 0 THEN
      RAISE EXCEPTION 'ကြော်ငြာ "%" သည် စာစောင်လက်ကျန် ကုန်နေပါပြီ — ဖယ်ထုတ်ပါ သို့မဟုတ် Management မှ ထပ်တိုးပါ', v_rec.title;
    END IF;

    UPDATE public.ad_contracts
    SET credits_used = credits_used + 1,
        updated_at = now()
    WHERE id = v_rec.ad_contract_id;

    v_snapshot := jsonb_build_object(
      'contract_id', v_rec.ad_contract_id,
      'advertiser_name', v_rec.advertiser_name,
      'slot_type', v_rec.placement_slot,
      'title', v_rec.title,
      'body_copy', v_rec.body_copy,
      'image_url', v_rec.image_url,
      'cta_type', v_rec.cta_type,
      'cta_value', v_rec.cta_value,
      'edition_date', v_edition.edition_date,
      'issue_no', v_edition.issue_no
    );

    UPDATE public.edition_ad_placements
    SET is_billed = true,
        billed_at = now(),
        snapshot_json = v_snapshot
    WHERE id = v_rec.placement_id;

    v_ads_billed := v_ads_billed + 1;
  END LOOP;

  UPDATE public.editions
  SET status = 'published',
      published_at = now(),
      published_by = auth.uid(),
      updated_at = now()
  WHERE id = p_edition_id;

  INSERT INTO public.audit_logs (actor_id, action, target_table, target_id, detail_json)
  VALUES (
    auth.uid(),
    'publish_edition',
    'editions',
    p_edition_id,
    jsonb_build_object(
      'edition_date', v_edition.edition_date,
      'issue_no', v_edition.issue_no,
      'articles_count', v_article_count,
      'ads_billed', v_ads_billed
    )
  );

  PERFORM set_config('app.allow_publish', 'false', true);
  PERFORM set_config('app.allow_contract_finance', 'false', true);

  RETURN jsonb_build_object(
    'edition_id', p_edition_id,
    'edition_date', v_edition.edition_date,
    'issue_no', v_edition.issue_no,
    'status', 'published',
    'ads_billed', v_ads_billed
  );
END;
$$;

-- 4.3 Archive a published edition (manager only)
CREATE OR REPLACE FUNCTION public.archive_edition(
  p_edition_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_edition public.editions%ROWTYPE;
BEGIN
  IF NOT public.is_manager() THEN
    RAISE EXCEPTION 'Manager သို့မဟုတ် Super Admin သာ Archive လုပ်နိုင်ပါသည်';
  END IF;

  SELECT * INTO v_edition FROM public.editions WHERE id = p_edition_id FOR UPDATE;
  IF v_edition.id IS NULL THEN
    RAISE EXCEPTION 'စာစောင် မတွေ့ရှိပါ';
  END IF;
  IF v_edition.status <> 'published' THEN
    RAISE EXCEPTION 'ထုတ်ဝေပြီးသား စာစောင်ကိုသာ Archive လုပ်နိုင်ပါသည်';
  END IF;

  UPDATE public.editions
  SET status = 'archived', updated_at = now()
  WHERE id = p_edition_id;

  INSERT INTO public.audit_logs (actor_id, action, target_table, target_id, detail_json)
  VALUES (
    auth.uid(),
    'archive_edition',
    'editions',
    p_edition_id,
    jsonb_build_object('issue_no', v_edition.issue_no, 'edition_date', v_edition.edition_date)
  );

  RETURN jsonb_build_object('edition_id', p_edition_id, 'status', 'archived');
END;
$$;

-- 4.4 Create ad contract with initial issue credits (manager only)
CREATE OR REPLACE FUNCTION public.create_ad_contract(
  p_advertiser_id UUID,
  p_package_id UUID,
  p_slot_type TEXT,
  p_title TEXT,
  p_body_copy TEXT,
  p_image_url TEXT,
  p_cta_type TEXT,
  p_cta_value TEXT,
  p_initial_credits INTEGER,
  p_agreed_total NUMERIC,
  p_initial_paid NUMERIC,
  p_payment_method TEXT DEFAULT 'cash',
  p_receipt_ref TEXT DEFAULT NULL,
  p_allow_credit BOOLEAN DEFAULT false,
  p_note TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_contract_id UUID;
BEGIN
  IF NOT public.is_manager() THEN
    RAISE EXCEPTION 'Manager သို့မဟုတ် Super Admin သာ ကြော်ငြာစာချုပ် ဖွင့်နိုင်ပါသည်';
  END IF;

  IF p_initial_credits <= 0 THEN
    RAISE EXCEPTION 'စတင်ဝယ်ယူမည့် စာစောင်အရေအတွက်သည် ၀ ထက် ကြီးရပါမည်';
  END IF;

  IF p_agreed_total < 0 OR p_initial_paid < 0 THEN
    RAISE EXCEPTION 'ငွေပမာဏ အနုတ်မဖြစ်ရပါ';
  END IF;

  PERFORM set_config('app.allow_contract_finance', 'true', true);

  INSERT INTO public.ad_contracts (
    advertiser_id, package_id, slot_type, title, body_copy, image_url,
    cta_type, cta_value, credits_purchased, credits_used,
    agreed_total, paid_total, allow_credit, status, note, created_by
  ) VALUES (
    p_advertiser_id, p_package_id, p_slot_type, p_title, p_body_copy, p_image_url,
    COALESCE(p_cta_type, 'none'), p_cta_value, p_initial_credits, 0,
    p_agreed_total, p_initial_paid, COALESCE(p_allow_credit, false), 'active', p_note, auth.uid()
  )
  RETURNING id INTO v_contract_id;

  INSERT INTO public.ad_payments_credits (
    contract_id, action_type, credits_delta,
    prev_credits_purchased, new_credits_purchased,
    amount_charged, amount_paid, payment_method, receipt_ref, note, approved_by
  ) VALUES (
    v_contract_id, 'initial', p_initial_credits,
    0, p_initial_credits,
    p_agreed_total, p_initial_paid, COALESCE(p_payment_method, 'cash'), p_receipt_ref, p_note, auth.uid()
  );

  INSERT INTO public.audit_logs (actor_id, action, target_table, target_id, detail_json)
  VALUES (
    auth.uid(),
    'create_ad_contract',
    'ad_contracts',
    v_contract_id,
    jsonb_build_object(
      'initial_credits', p_initial_credits,
      'agreed_total', p_agreed_total,
      'initial_paid', p_initial_paid
    )
  );

  PERFORM set_config('app.allow_contract_finance', 'false', true);
  RETURN v_contract_id;
END;
$$;

-- 4.5 Extend issue credits (+4, +5 issues, or bonus credit) (manager only)
CREATE OR REPLACE FUNCTION public.extend_ad_credits(
  p_contract_id UUID,
  p_credits_to_add INTEGER,
  p_amount_charged NUMERIC DEFAULT 0,
  p_amount_paid NUMERIC DEFAULT 0,
  p_action_type TEXT DEFAULT 'extension',
  p_payment_method TEXT DEFAULT 'cash',
  p_receipt_ref TEXT DEFAULT NULL,
  p_note TEXT DEFAULT NULL,
  p_reactivate BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_contract public.ad_contracts%ROWTYPE;
  v_new_purchased INT;
  v_new_agreed NUMERIC(12, 2);
  v_new_paid NUMERIC(12, 2);
  v_new_status TEXT;
BEGIN
  IF NOT public.is_manager() THEN
    RAISE EXCEPTION 'Manager သို့မဟုတ် Super Admin သာ သက်တမ်းတိုးနိုင်ပါသည်';
  END IF;

  IF p_credits_to_add <= 0 THEN
    RAISE EXCEPTION 'ထပ်တိုးမည့် စာစောင်အရေအတွက်သည် ၀ ထက် ကြီးရပါမည်';
  END IF;

  IF p_action_type NOT IN ('extension', 'bonus_credit') THEN
    RAISE EXCEPTION 'မှားယွင်းသော action_type ဖြစ်ပါသည်';
  END IF;

  IF p_amount_charged < 0 OR p_amount_paid < 0 THEN
    RAISE EXCEPTION 'ငွေပမာဏ အနုတ်မဖြစ်ရပါ';
  END IF;

  SELECT * INTO v_contract
  FROM public.ad_contracts
  WHERE id = p_contract_id
  FOR UPDATE;

  IF v_contract.id IS NULL THEN
    RAISE EXCEPTION 'ကြော်ငြာစာချုပ် မတွေ့ရှိပါ';
  END IF;

  IF v_contract.status = 'cancelled' THEN
    RAISE EXCEPTION 'ပယ်ဖျက်ပြီးသား စာချုပ်ကို သက်တမ်းတိုး၍ မရပါ — စာချုပ်အသစ် ဖွင့်ပါ';
  END IF;

  v_new_purchased := v_contract.credits_purchased + p_credits_to_add;
  v_new_agreed := v_contract.agreed_total + p_amount_charged;
  v_new_paid := v_contract.paid_total + p_amount_paid;
  v_new_status := CASE
    WHEN p_reactivate AND v_contract.status = 'paused' THEN 'active'
    ELSE v_contract.status
  END;

  PERFORM set_config('app.allow_contract_finance', 'true', true);

  UPDATE public.ad_contracts
  SET credits_purchased = v_new_purchased,
      agreed_total = v_new_agreed,
      paid_total = v_new_paid,
      status = v_new_status,
      updated_at = now()
  WHERE id = p_contract_id;

  INSERT INTO public.ad_payments_credits (
    contract_id, action_type, credits_delta,
    prev_credits_purchased, new_credits_purchased,
    amount_charged, amount_paid, payment_method, receipt_ref, note, approved_by
  ) VALUES (
    p_contract_id, p_action_type, p_credits_to_add,
    v_contract.credits_purchased, v_new_purchased,
    p_amount_charged, p_amount_paid, COALESCE(p_payment_method, 'none'), p_receipt_ref, p_note, auth.uid()
  );

  INSERT INTO public.audit_logs (actor_id, action, target_table, target_id, detail_json)
  VALUES (
    auth.uid(),
    'extend_ad_credits',
    'ad_contracts',
    p_contract_id,
    jsonb_build_object(
      'action_type', p_action_type,
      'credits_added', p_credits_to_add,
      'prev_purchased', v_contract.credits_purchased,
      'new_purchased', v_new_purchased,
      'amount_charged', p_amount_charged,
      'amount_paid', p_amount_paid
    )
  );

  PERFORM set_config('app.allow_contract_finance', 'false', true);

  RETURN jsonb_build_object(
    'contract_id', p_contract_id,
    'prev_credits_purchased', v_contract.credits_purchased,
    'new_credits_purchased', v_new_purchased,
    'credits_used', v_contract.credits_used,
    'credits_remaining', v_new_purchased - v_contract.credits_used,
    'status', v_new_status
  );
END;
$$;

-- 4.6 Record payment against existing contract balance (manager only)
CREATE OR REPLACE FUNCTION public.record_ad_payment(
  p_contract_id UUID,
  p_amount_paid NUMERIC,
  p_payment_method TEXT DEFAULT 'cash',
  p_receipt_ref TEXT DEFAULT NULL,
  p_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_contract public.ad_contracts%ROWTYPE;
BEGIN
  IF NOT public.is_manager() THEN
    RAISE EXCEPTION 'Manager သို့မဟုတ် Super Admin သာ ငွေသွင်းမှတ်တမ်း တင်နိုင်ပါသည်';
  END IF;

  IF p_amount_paid <= 0 THEN
    RAISE EXCEPTION 'ပေးချေငွေသည် ၀ ထက် ကြီးရပါမည်';
  END IF;

  SELECT * INTO v_contract FROM public.ad_contracts WHERE id = p_contract_id FOR UPDATE;
  IF v_contract.id IS NULL THEN
    RAISE EXCEPTION 'ကြော်ငြာစာချုပ် မတွေ့ရှိပါ';
  END IF;

  PERFORM set_config('app.allow_contract_finance', 'true', true);

  UPDATE public.ad_contracts
  SET paid_total = paid_total + p_amount_paid,
      updated_at = now()
  WHERE id = p_contract_id;

  INSERT INTO public.ad_payments_credits (
    contract_id, action_type, credits_delta,
    prev_credits_purchased, new_credits_purchased,
    amount_charged, amount_paid, payment_method, receipt_ref, note, approved_by
  ) VALUES (
    p_contract_id, 'payment_only', 0,
    v_contract.credits_purchased, v_contract.credits_purchased,
    0, p_amount_paid, COALESCE(p_payment_method, 'cash'), p_receipt_ref, p_note, auth.uid()
  );

  INSERT INTO public.audit_logs (actor_id, action, target_table, target_id, detail_json)
  VALUES (
    auth.uid(),
    'record_ad_payment',
    'ad_contracts',
    p_contract_id,
    jsonb_build_object('amount_paid', p_amount_paid, 'payment_method', p_payment_method)
  );

  PERFORM set_config('app.allow_contract_finance', 'false', true);

  RETURN jsonb_build_object(
    'contract_id', p_contract_id,
    'new_paid_total', v_contract.paid_total + p_amount_paid,
    'balance_due', GREATEST(v_contract.agreed_total - (v_contract.paid_total + p_amount_paid), 0)
  );
END;
$$;

-- 4.7 Revoke unused credits safely (manager only)
CREATE OR REPLACE FUNCTION public.revoke_ad_credits(
  p_contract_id UUID,
  p_credits_to_revoke INTEGER,
  p_amount_reduction NUMERIC DEFAULT 0,
  p_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_contract public.ad_contracts%ROWTYPE;
  v_new_purchased INT;
BEGIN
  IF NOT public.is_manager() THEN
    RAISE EXCEPTION 'Manager သို့မဟုတ် Super Admin သာ Credit ပြန်နှုတ်နိုင်ပါသည်';
  END IF;

  IF p_credits_to_revoke <= 0 OR p_amount_reduction < 0 THEN
    RAISE EXCEPTION 'ထည့်သွင်းသော အရေအတွက် မမှန်ပါ';
  END IF;

  SELECT * INTO v_contract FROM public.ad_contracts WHERE id = p_contract_id FOR UPDATE;
  IF v_contract.id IS NULL THEN
    RAISE EXCEPTION 'ကြော်ငြာစာချုပ် မတွေ့ရှိပါ';
  END IF;

  v_new_purchased := v_contract.credits_purchased - p_credits_to_revoke;
  IF v_new_purchased < v_contract.credits_used THEN
    RAISE EXCEPTION 'ထုတ်ဝေပြီးသား % စောင်ထက် လျော့နည်းအောင် နှုတ်၍ မရပါ', v_contract.credits_used;
  END IF;

  PERFORM set_config('app.allow_contract_finance', 'true', true);

  UPDATE public.ad_contracts
  SET credits_purchased = v_new_purchased,
      agreed_total = GREATEST(agreed_total - p_amount_reduction, 0),
      updated_at = now()
  WHERE id = p_contract_id;

  INSERT INTO public.ad_payments_credits (
    contract_id, action_type, credits_delta,
    prev_credits_purchased, new_credits_purchased,
    amount_charged, amount_paid, payment_method, note, approved_by
  ) VALUES (
    p_contract_id, 'credit_revoke', -p_credits_to_revoke,
    v_contract.credits_purchased, v_new_purchased,
    -p_amount_reduction, 0, 'none', p_note, auth.uid()
  );

  INSERT INTO public.audit_logs (actor_id, action, target_table, target_id, detail_json)
  VALUES (
    auth.uid(),
    'revoke_ad_credits',
    'ad_contracts',
    p_contract_id,
    jsonb_build_object('revoked', p_credits_to_revoke, 'amount_reduction', p_amount_reduction, 'note', p_note)
  );

  PERFORM set_config('app.allow_contract_finance', 'false', true);

  RETURN jsonb_build_object(
    'contract_id', p_contract_id,
    'new_credits_purchased', v_new_purchased,
    'credits_remaining', v_new_purchased - v_contract.credits_used
  );
END;
$$;

-- Tighten business RPC execution permissions
REVOKE ALL ON FUNCTION public.get_cms_ad_picker(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_cms_ad_picker(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.publish_edition(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_edition(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.archive_edition(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.archive_edition(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.create_ad_contract(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, NUMERIC, NUMERIC, TEXT, TEXT, BOOLEAN, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_ad_contract(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, NUMERIC, NUMERIC, TEXT, TEXT, BOOLEAN, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.extend_ad_credits(UUID, INTEGER, NUMERIC, NUMERIC, TEXT, TEXT, TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.extend_ad_credits(UUID, INTEGER, NUMERIC, NUMERIC, TEXT, TEXT, TEXT, TEXT, BOOLEAN) TO authenticated;

REVOKE ALL ON FUNCTION public.record_ad_payment(UUID, NUMERIC, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_ad_payment(UUID, NUMERIC, TEXT, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.revoke_ad_credits(UUID, INTEGER, NUMERIC, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revoke_ad_credits(UUID, INTEGER, NUMERIC, TEXT) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advertisers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ad_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ad_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ad_payments_credits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.editions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edition_ad_placements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- user_roles
DROP POLICY IF EXISTS "roles_select_own_or_manager" ON public.user_roles;
CREATE POLICY "roles_select_own_or_manager" ON public.user_roles
  FOR SELECT USING (auth.uid() = user_id OR public.is_manager());

DROP POLICY IF EXISTS "roles_super_admin_write" ON public.user_roles;
CREATE POLICY "roles_super_admin_write" ON public.user_roles
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- advertisers (manager / super_admin only)
DROP POLICY IF EXISTS "advertisers_manager_all" ON public.advertisers;
CREATE POLICY "advertisers_manager_all" ON public.advertisers
  FOR ALL USING (public.is_manager()) WITH CHECK (public.is_manager());

-- ad_packages
DROP POLICY IF EXISTS "packages_staff_select" ON public.ad_packages;
CREATE POLICY "packages_staff_select" ON public.ad_packages
  FOR SELECT USING (public.is_staff());

DROP POLICY IF EXISTS "packages_manager_write" ON public.ad_packages;
CREATE POLICY "packages_manager_write" ON public.ad_packages
  FOR ALL USING (public.is_manager()) WITH CHECK (public.is_manager());

-- ad_contracts (manager / super_admin only; editors use get_cms_ad_picker RPC)
DROP POLICY IF EXISTS "contracts_manager_select" ON public.ad_contracts;
CREATE POLICY "contracts_manager_select" ON public.ad_contracts
  FOR SELECT USING (public.is_manager());

DROP POLICY IF EXISTS "contracts_manager_update" ON public.ad_contracts;
CREATE POLICY "contracts_manager_update" ON public.ad_contracts
  FOR UPDATE USING (public.is_manager()) WITH CHECK (public.is_manager());

-- ad_payments_credits (read-only for managers; inserts via RPC)
DROP POLICY IF EXISTS "payments_manager_select" ON public.ad_payments_credits;
CREATE POLICY "payments_manager_select" ON public.ad_payments_credits
  FOR SELECT USING (public.is_manager());

-- editions
DROP POLICY IF EXISTS "editions_public_or_staff_select" ON public.editions;
CREATE POLICY "editions_public_or_staff_select" ON public.editions
  FOR SELECT USING (status IN ('published', 'archived') OR public.is_staff());

DROP POLICY IF EXISTS "editions_staff_insert_draft" ON public.editions;
CREATE POLICY "editions_staff_insert_draft" ON public.editions
  FOR INSERT WITH CHECK (public.is_staff() AND status = 'draft');

DROP POLICY IF EXISTS "editions_staff_update" ON public.editions;
CREATE POLICY "editions_staff_update" ON public.editions
  FOR UPDATE USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "editions_staff_delete_draft" ON public.editions;
CREATE POLICY "editions_staff_delete_draft" ON public.editions
  FOR DELETE USING (public.is_staff() AND status = 'draft');

-- articles
DROP POLICY IF EXISTS "articles_public_or_staff_select" ON public.articles;
CREATE POLICY "articles_public_or_staff_select" ON public.articles
  FOR SELECT USING (
    public.is_staff()
    OR EXISTS (
      SELECT 1 FROM public.editions e
      WHERE e.id = edition_id AND e.status IN ('published', 'archived')
    )
  );

DROP POLICY IF EXISTS "articles_staff_insert" ON public.articles;
CREATE POLICY "articles_staff_insert" ON public.articles
  FOR INSERT WITH CHECK (
    public.is_staff()
    AND EXISTS (
      SELECT 1 FROM public.editions e
      WHERE e.id = edition_id AND e.status IN ('draft', 'published')
    )
  );

DROP POLICY IF EXISTS "articles_staff_update" ON public.articles;
CREATE POLICY "articles_staff_update" ON public.articles
  FOR UPDATE USING (
    public.is_staff()
    AND EXISTS (
      SELECT 1 FROM public.editions e
      WHERE e.id = edition_id AND e.status IN ('draft', 'published')
    )
  ) WITH CHECK (
    public.is_staff()
    AND EXISTS (
      SELECT 1 FROM public.editions e
      WHERE e.id = edition_id AND e.status IN ('draft', 'published')
    )
  );

DROP POLICY IF EXISTS "articles_staff_delete" ON public.articles;
CREATE POLICY "articles_staff_delete" ON public.articles
  FOR DELETE USING (
    public.is_staff()
    AND EXISTS (
      SELECT 1 FROM public.editions e
      WHERE e.id = edition_id AND e.status IN ('draft', 'published')
    )
  );

-- edition_ad_placements
DROP POLICY IF EXISTS "placements_public_or_staff_select" ON public.edition_ad_placements;
CREATE POLICY "placements_public_or_staff_select" ON public.edition_ad_placements
  FOR SELECT USING (
    public.is_staff()
    OR (
      is_billed = true
      AND EXISTS (
        SELECT 1 FROM public.editions e
        WHERE e.id = edition_id AND e.status IN ('published', 'archived')
      )
    )
  );

DROP POLICY IF EXISTS "placements_staff_insert" ON public.edition_ad_placements;
CREATE POLICY "placements_staff_insert" ON public.edition_ad_placements
  FOR INSERT WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "placements_staff_update" ON public.edition_ad_placements;
CREATE POLICY "placements_staff_update" ON public.edition_ad_placements
  FOR UPDATE USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "placements_staff_delete" ON public.edition_ad_placements;
CREATE POLICY "placements_staff_delete" ON public.edition_ad_placements
  FOR DELETE USING (public.is_staff());

-- audit_logs (read-only for managers)
DROP POLICY IF EXISTS "audit_manager_select" ON public.audit_logs;
CREATE POLICY "audit_manager_select" ON public.audit_logs
  FOR SELECT USING (public.is_manager());

-- ----------------------------------------------------------------------------
-- 6. STORAGE BUCKETS & POLICIES
-- ----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public)
VALUES ('news-media', 'news-media', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('ad-media', 'ad-media', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "news_media_public_read" ON storage.objects;
CREATE POLICY "news_media_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'news-media');

DROP POLICY IF EXISTS "news_media_staff_write" ON storage.objects;
CREATE POLICY "news_media_staff_write" ON storage.objects
  FOR ALL USING (bucket_id = 'news-media' AND public.is_staff())
  WITH CHECK (bucket_id = 'news-media' AND public.is_staff());

DROP POLICY IF EXISTS "ad_media_public_read" ON storage.objects;
CREATE POLICY "ad_media_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'ad-media');

DROP POLICY IF EXISTS "ad_media_manager_write" ON storage.objects;
CREATE POLICY "ad_media_manager_write" ON storage.objects
  FOR ALL USING (bucket_id = 'ad-media' AND public.is_manager())
  WITH CHECK (bucket_id = 'ad-media' AND public.is_manager());

-- ----------------------------------------------------------------------------
-- 7. STARTER SEED DATA (Ad Packages — edit rates anytime)
-- ----------------------------------------------------------------------------

INSERT INTO public.ad_packages (slot_type, label, rate_per_issue)
SELECT * FROM (
  VALUES
    ('ear_box', 'ခေါင်းစီးဘေး နားကပ်ကွက် (၁ စောင်)', 15000::NUMERIC),
    ('inline_box', 'သတင်းကြား အကွက်ကြော်ငြာ (၁ စောင်)', 10000::NUMERIC),
    ('full_page', 'စာမျက်နှာပြည့် ရှေးဟောင်းပိုစတာ (၁ စောင်)', 30000::NUMERIC),
    ('classified', 'အောက်ခြေ ကြော်ငြာတို (၁ စောင်)', 3000::NUMERIC),
    ('edition_sponsor', 'တစ်စောင်လုံး ပံ့ပိုးသူ (၁ စောင်)', 50000::NUMERIC)
) AS v(slot_type, label, rate_per_issue)
WHERE NOT EXISTS (SELECT 1 FROM public.ad_packages);