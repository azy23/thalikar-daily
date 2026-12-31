-- ============================================================================
-- သာလိကာ သတင်းစဉ် (thalikar-daily)
-- QR Locations & Daily Aggregated Reader/Ad Analytics
-- File: supabase/migrations/003_analytics_and_qr.sql
-- ============================================================================

-- 1. QR Placement Locations (private to manager / super_admin)
CREATE TABLE IF NOT EXISTS public.qr_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9][a-z0-9_-]{1,39}$'),
  label TEXT NOT NULL,
  address TEXT,
  note TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS set_qr_locations_updated_at ON public.qr_locations;
CREATE TRIGGER set_qr_locations_updated_at
  BEFORE UPDATE ON public.qr_locations
  FOR EACH ROW EXECUTE FUNCTION public.trg_set_updated_at();

-- 2. Daily Aggregated Analytics (compact rows — safe for long-term growth)
CREATE TABLE IF NOT EXISTS public.analytics_daily (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_date DATE NOT NULL,
  edition_id UUID NOT NULL REFERENCES public.editions(id) ON DELETE CASCADE,
  ad_contract_id UUID REFERENCES public.ad_contracts(id) ON DELETE SET NULL,
  source_tag TEXT NOT NULL DEFAULT 'direct',
  event_type TEXT NOT NULL CHECK (event_type IN ('scan', 'impression', 'click')),
  count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_analytics_daily_edition_event
  ON public.analytics_daily (event_date, edition_id, source_tag, event_type)
  WHERE ad_contract_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_analytics_daily_ad_event
  ON public.analytics_daily (event_date, edition_id, ad_contract_id, source_tag, event_type)
  WHERE ad_contract_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_analytics_daily_date
  ON public.analytics_daily (event_date DESC);

CREATE INDEX IF NOT EXISTS idx_analytics_daily_edition
  ON public.analytics_daily (edition_id, event_date DESC);

CREATE INDEX IF NOT EXISTS idx_analytics_daily_ad
  ON public.analytics_daily (ad_contract_id, event_date DESC)
  WHERE ad_contract_id IS NOT NULL;

-- 3. Public-safe Atomic Tracking RPC (validates published edition & billed ad)
CREATE OR REPLACE FUNCTION public.track_reader_event(
  p_edition_id UUID,
  p_event_type TEXT,
  p_source_tag TEXT DEFAULT 'direct',
  p_ad_contract_id UUID DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event_date DATE;
  v_source_tag TEXT;
  v_ad_id UUID;
BEGIN
  IF p_event_type NOT IN ('scan', 'impression', 'click') THEN
    RAISE EXCEPTION 'Invalid event_type';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.editions
    WHERE id = p_edition_id AND status IN ('published', 'archived')
  ) THEN
    RETURN;
  END IF;

  v_source_tag := left(
    regexp_replace(lower(COALESCE(p_source_tag, '')), '[^a-z0-9_-]', '', 'g'),
    40
  );
  IF v_source_tag = '' THEN
    v_source_tag := 'direct';
  END IF;

  v_event_date := (now() AT TIME ZONE 'Asia/Yangon')::DATE;

  IF p_event_type = 'scan' THEN
    v_ad_id := NULL;
  ELSE
    IF p_ad_contract_id IS NULL THEN
      RETURN;
    END IF;

    -- Verify the ad was actually billed & placed in this edition
    IF NOT EXISTS (
      SELECT 1 FROM public.edition_ad_placements
      WHERE edition_id = p_edition_id
        AND ad_contract_id = p_ad_contract_id
        AND is_billed = true
    ) THEN
      RETURN;
    END IF;

    v_ad_id := p_ad_contract_id;
  END IF;

  IF v_ad_id IS NULL THEN
    INSERT INTO public.analytics_daily (
      event_date, edition_id, ad_contract_id, source_tag, event_type, count, updated_at
    )
    VALUES (v_event_date, p_edition_id, NULL, v_source_tag, p_event_type, 1, now())
    ON CONFLICT (event_date, edition_id, source_tag, event_type)
    WHERE ad_contract_id IS NULL
    DO UPDATE SET
      count = public.analytics_daily.count + 1,
      updated_at = now();
  ELSE
    INSERT INTO public.analytics_daily (
      event_date, edition_id, ad_contract_id, source_tag, event_type, count, updated_at
    )
    VALUES (v_event_date, p_edition_id, v_ad_id, v_source_tag, p_event_type, 1, now())
    ON CONFLICT (event_date, edition_id, ad_contract_id, source_tag, event_type)
    WHERE ad_contract_id IS NOT NULL
    DO UPDATE SET
      count = public.analytics_daily.count + 1,
      updated_at = now();
  END IF;
END;
$$;

-- 4. RLS Policies
ALTER TABLE public.qr_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analytics_daily ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "qr_locations_manager_all" ON public.qr_locations;
CREATE POLICY "qr_locations_manager_all" ON public.qr_locations
  FOR ALL USING (public.is_manager()) WITH CHECK (public.is_manager());

DROP POLICY IF EXISTS "analytics_daily_manager_select" ON public.analytics_daily;
CREATE POLICY "analytics_daily_manager_select" ON public.analytics_daily
  FOR SELECT USING (public.is_manager());

-- 5. Explicit Table & RPC Grants (PostgREST least privilege)
REVOKE ALL ON TABLE public.qr_locations, public.analytics_daily FROM anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.qr_locations TO authenticated;
GRANT SELECT ON TABLE public.analytics_daily TO authenticated;

REVOKE ALL ON FUNCTION public.track_reader_event(UUID, TEXT, TEXT, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.track_reader_event(UUID, TEXT, TEXT, UUID) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';