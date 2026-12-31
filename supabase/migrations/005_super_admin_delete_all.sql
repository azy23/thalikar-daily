-- ============================================================================
-- သာလိကာ သတင်းစဉ် (thalikar-daily)
-- Super Admin ONLY Delete & Full Clear-Out RPCs + Strict RLS DELETE Policies
-- File: supabase/migrations/005_super_admin_delete_all.sql
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. TIGHTEN DIRECT TABLE DELETE POLICIES TO super_admin ONLY
--    (managers can still SELECT / INSERT / UPDATE; only super_admin can DELETE)
-- ----------------------------------------------------------------------------

-- advertisers
DROP POLICY IF EXISTS "advertisers_manager_all" ON public.advertisers;
DROP POLICY IF EXISTS "advertisers_manager_select" ON public.advertisers;
DROP POLICY IF EXISTS "advertisers_manager_insert" ON public.advertisers;
DROP POLICY IF EXISTS "advertisers_manager_update" ON public.advertisers;
DROP POLICY IF EXISTS "advertisers_super_admin_delete" ON public.advertisers;

CREATE POLICY "advertisers_manager_select" ON public.advertisers
  FOR SELECT USING (public.is_manager());

CREATE POLICY "advertisers_manager_insert" ON public.advertisers
  FOR INSERT WITH CHECK (public.is_manager());

CREATE POLICY "advertisers_manager_update" ON public.advertisers
  FOR UPDATE USING (public.is_manager()) WITH CHECK (public.is_manager());

CREATE POLICY "advertisers_super_admin_delete" ON public.advertisers
  FOR DELETE USING (public.is_super_admin());

-- ad_packages (keep existing packages_staff_select)
DROP POLICY IF EXISTS "packages_manager_write" ON public.ad_packages;
DROP POLICY IF EXISTS "packages_manager_insert" ON public.ad_packages;
DROP POLICY IF EXISTS "packages_manager_update" ON public.ad_packages;
DROP POLICY IF EXISTS "packages_super_admin_delete" ON public.ad_packages;

CREATE POLICY "packages_manager_insert" ON public.ad_packages
  FOR INSERT WITH CHECK (public.is_manager());

CREATE POLICY "packages_manager_update" ON public.ad_packages
  FOR UPDATE USING (public.is_manager()) WITH CHECK (public.is_manager());

CREATE POLICY "packages_super_admin_delete" ON public.ad_packages
  FOR DELETE USING (public.is_super_admin());

-- qr_locations
DROP POLICY IF EXISTS "qr_locations_manager_all" ON public.qr_locations;
DROP POLICY IF EXISTS "qr_locations_manager_select" ON public.qr_locations;
DROP POLICY IF EXISTS "qr_locations_manager_insert" ON public.qr_locations;
DROP POLICY IF EXISTS "qr_locations_manager_update" ON public.qr_locations;
DROP POLICY IF EXISTS "qr_locations_super_admin_delete" ON public.qr_locations;

CREATE POLICY "qr_locations_manager_select" ON public.qr_locations
  FOR SELECT USING (public.is_manager());

CREATE POLICY "qr_locations_manager_insert" ON public.qr_locations
  FOR INSERT WITH CHECK (public.is_manager());

CREATE POLICY "qr_locations_manager_update" ON public.qr_locations
  FOR UPDATE USING (public.is_manager()) WITH CHECK (public.is_manager());

CREATE POLICY "qr_locations_super_admin_delete" ON public.qr_locations
  FOR DELETE USING (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- 2. UPDATE delete_edition() TO super_admin ONLY
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.delete_edition(
  p_edition_id UUID,
  p_refund_ad_credits BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_edition public.editions%ROWTYPE;
  v_article_count INT := 0;
  v_placement_count INT := 0;
  v_refunded_credits INT := 0;
  v_refunded_contracts JSONB := '[]'::JSONB;
  v_rec RECORD;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Super Admin တစ်ဦးတည်းသာ စာစောင်ဖျက်ခွင့် ရှိပါသည်';
  END IF;

  SELECT * INTO v_edition
  FROM public.editions
  WHERE id = p_edition_id
  FOR UPDATE;

  IF v_edition.id IS NULL THEN
    RAISE EXCEPTION 'စာစောင် မတွေ့ရှိပါ';
  END IF;

  SELECT COUNT(*)::INT INTO v_article_count
  FROM public.articles
  WHERE edition_id = p_edition_id;

  SELECT COUNT(*)::INT INTO v_placement_count
  FROM public.edition_ad_placements
  WHERE edition_id = p_edition_id;

  PERFORM set_config('app.allow_contract_finance', 'true', true);
  PERFORM set_config('app.allow_publish', 'true', true);

  IF COALESCE(p_refund_ad_credits, false) = true
     AND v_edition.status IN ('published', 'archived') THEN
    FOR v_rec IN
      SELECT
        p.ad_contract_id,
        c.title AS contract_title,
        c.credits_used
      FROM public.edition_ad_placements p
      JOIN public.ad_contracts c ON c.id = p.ad_contract_id
      WHERE p.edition_id = p_edition_id
        AND p.is_billed = true
      ORDER BY c.id
      FOR UPDATE OF p, c
    LOOP
      IF v_rec.credits_used > 0 THEN
        UPDATE public.ad_contracts
        SET credits_used = credits_used - 1,
            updated_at = now()
        WHERE id = v_rec.ad_contract_id;

        v_refunded_credits := v_refunded_credits + 1;
        v_refunded_contracts := v_refunded_contracts || jsonb_build_array(
          jsonb_build_object(
            'contract_id', v_rec.ad_contract_id,
            'title', v_rec.contract_title
          )
        );
      END IF;
    END LOOP;
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, target_table, target_id, detail_json)
  VALUES (
    auth.uid(),
    'delete_edition',
    'editions',
    p_edition_id,
    jsonb_build_object(
      'edition_date', v_edition.edition_date,
      'volume_no', v_edition.volume_no,
      'issue_no', v_edition.issue_no,
      'previous_status', v_edition.status,
      'articles_count', v_article_count,
      'ad_placements_count', v_placement_count,
      'refund_requested', COALESCE(p_refund_ad_credits, false),
      'refunded_credits', v_refunded_credits,
      'refunded_contracts', v_refunded_contracts
    )
  );

  DELETE FROM public.edition_ad_placements
  WHERE edition_id = p_edition_id;

  DELETE FROM public.editions
  WHERE id = p_edition_id;

  PERFORM set_config('app.allow_publish', 'false', true);
  PERFORM set_config('app.allow_contract_finance', 'false', true);

  RETURN jsonb_build_object(
    'edition_id', p_edition_id,
    'edition_date', v_edition.edition_date,
    'issue_no', v_edition.issue_no,
    'previous_status', v_edition.status,
    'articles_deleted', v_article_count,
    'placements_deleted', v_placement_count,
    'refunded_credits', v_refunded_credits
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. delete_advertiser() — super_admin ONLY
--    (deletes linked placements, analytics ad rows, ledger, contracts, advertiser)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.delete_advertiser(
  p_advertiser_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_adv public.advertisers%ROWTYPE;
  v_contract_count INT := 0;
  v_payment_count INT := 0;
  v_placement_count INT := 0;
  v_analytics_count INT := 0;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Super Admin တစ်ဦးတည်းသာ ကြော်ငြာရှင် ဖျက်ခွင့် ရှိပါသည်';
  END IF;

  SELECT * INTO v_adv
  FROM public.advertisers
  WHERE id = p_advertiser_id
  FOR UPDATE;

  IF v_adv.id IS NULL THEN
    RAISE EXCEPTION 'ကြော်ငြာရှင် မတွေ့ရှိပါ';
  END IF;

  SELECT COUNT(*)::INT INTO v_contract_count
  FROM public.ad_contracts
  WHERE advertiser_id = p_advertiser_id;

  SELECT COUNT(*)::INT INTO v_payment_count
  FROM public.ad_payments_credits
  WHERE contract_id IN (
    SELECT id FROM public.ad_contracts WHERE advertiser_id = p_advertiser_id
  );

  SELECT COUNT(*)::INT INTO v_placement_count
  FROM public.edition_ad_placements
  WHERE ad_contract_id IN (
    SELECT id FROM public.ad_contracts WHERE advertiser_id = p_advertiser_id
  );

  SELECT COUNT(*)::INT INTO v_analytics_count
  FROM public.analytics_daily
  WHERE ad_contract_id IN (
    SELECT id FROM public.ad_contracts WHERE advertiser_id = p_advertiser_id
  );

  PERFORM set_config('app.allow_contract_finance', 'true', true);
  PERFORM set_config('app.allow_publish', 'true', true);

  INSERT INTO public.audit_logs (actor_id, action, target_table, target_id, detail_json)
  VALUES (
    auth.uid(),
    'delete_advertiser',
    'advertisers',
    p_advertiser_id,
    jsonb_build_object(
      'name', v_adv.name,
      'phone', v_adv.phone,
      'contracts_deleted', v_contract_count,
      'payments_deleted', v_payment_count,
      'placements_deleted', v_placement_count,
      'analytics_deleted', v_analytics_count
    )
  );

  DELETE FROM public.edition_ad_placements
  WHERE ad_contract_id IN (
    SELECT id FROM public.ad_contracts WHERE advertiser_id = p_advertiser_id
  );

  DELETE FROM public.analytics_daily
  WHERE ad_contract_id IN (
    SELECT id FROM public.ad_contracts WHERE advertiser_id = p_advertiser_id
  );

  DELETE FROM public.ad_payments_credits
  WHERE contract_id IN (
    SELECT id FROM public.ad_contracts WHERE advertiser_id = p_advertiser_id
  );

  DELETE FROM public.ad_contracts
  WHERE advertiser_id = p_advertiser_id;

  DELETE FROM public.advertisers
  WHERE id = p_advertiser_id;

  PERFORM set_config('app.allow_publish', 'false', true);
  PERFORM set_config('app.allow_contract_finance', 'false', true);

  RETURN jsonb_build_object(
    'advertiser_id', p_advertiser_id,
    'name', v_adv.name,
    'contracts_deleted', v_contract_count,
    'payments_deleted', v_payment_count,
    'placements_deleted', v_placement_count,
    'analytics_deleted', v_analytics_count
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. delete_ad_contract() — super_admin ONLY
--    (deletes linked placements, analytics ad rows, ledger, contract)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.delete_ad_contract(
  p_contract_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_contract public.ad_contracts%ROWTYPE;
  v_advertiser_name TEXT;
  v_payment_count INT := 0;
  v_placement_count INT := 0;
  v_analytics_count INT := 0;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Super Admin တစ်ဦးတည်းသာ ကြော်ငြာစာချုပ် ဖျက်ခွင့် ရှိပါသည်';
  END IF;

  SELECT * INTO v_contract
  FROM public.ad_contracts
  WHERE id = p_contract_id
  FOR UPDATE;

  IF v_contract.id IS NULL THEN
    RAISE EXCEPTION 'ကြော်ငြာစာချုပ် မတွေ့ရှိပါ';
  END IF;

  SELECT name INTO v_advertiser_name
  FROM public.advertisers
  WHERE id = v_contract.advertiser_id;

  SELECT COUNT(*)::INT INTO v_payment_count
  FROM public.ad_payments_credits
  WHERE contract_id = p_contract_id;

  SELECT COUNT(*)::INT INTO v_placement_count
  FROM public.edition_ad_placements
  WHERE ad_contract_id = p_contract_id;

  SELECT COUNT(*)::INT INTO v_analytics_count
  FROM public.analytics_daily
  WHERE ad_contract_id = p_contract_id;

  PERFORM set_config('app.allow_contract_finance', 'true', true);
  PERFORM set_config('app.allow_publish', 'true', true);

  INSERT INTO public.audit_logs (actor_id, action, target_table, target_id, detail_json)
  VALUES (
    auth.uid(),
    'delete_ad_contract',
    'ad_contracts',
    p_contract_id,
    jsonb_build_object(
      'title', v_contract.title,
      'advertiser_name', COALESCE(v_advertiser_name, '—'),
      'payments_deleted', v_payment_count,
      'placements_deleted', v_placement_count,
      'analytics_deleted', v_analytics_count
    )
  );

  DELETE FROM public.edition_ad_placements WHERE ad_contract_id = p_contract_id;
  DELETE FROM public.analytics_daily WHERE ad_contract_id = p_contract_id;
  DELETE FROM public.ad_payments_credits WHERE contract_id = p_contract_id;
  DELETE FROM public.ad_contracts WHERE id = p_contract_id;

  PERFORM set_config('app.allow_publish', 'false', true);
  PERFORM set_config('app.allow_contract_finance', 'false', true);

  RETURN jsonb_build_object(
    'contract_id', p_contract_id,
    'title', v_contract.title,
    'payments_deleted', v_payment_count,
    'placements_deleted', v_placement_count,
    'analytics_deleted', v_analytics_count
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. delete_qr_location() — super_admin ONLY
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.delete_qr_location(
  p_location_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loc public.qr_locations%ROWTYPE;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Super Admin တစ်ဦးတည်းသာ QR နေရာ ဖျက်ခွင့် ရှိပါသည်';
  END IF;

  SELECT * INTO v_loc
  FROM public.qr_locations
  WHERE id = p_location_id
  FOR UPDATE;

  IF v_loc.id IS NULL THEN
    RAISE EXCEPTION 'QR နေရာ မတွေ့ရှိပါ';
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, target_table, target_id, detail_json)
  VALUES (
    auth.uid(),
    'delete_qr_location',
    'qr_locations',
    p_location_id,
    jsonb_build_object('code', v_loc.code, 'label', v_loc.label)
  );

  DELETE FROM public.qr_locations WHERE id = p_location_id;

  RETURN jsonb_build_object(
    'location_id', p_location_id,
    'code', v_loc.code,
    'label', v_loc.label
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. clear_all_data() — super_admin ONLY (Factory Reset with phrase guard)
--    NEVER deletes user_roles or auth.users!
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.clear_all_data(
  p_confirm_text TEXT,
  p_clear_editions BOOLEAN DEFAULT true,
  p_clear_advertisers BOOLEAN DEFAULT true,
  p_clear_qr_locations BOOLEAN DEFAULT false,
  p_clear_ad_packages BOOLEAN DEFAULT false,
  p_clear_audit_logs BOOLEAN DEFAULT false,
  p_reset_credits_used BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_editions_deleted INT := 0;
  v_articles_deleted INT := 0;
  v_placements_deleted INT := 0;
  v_analytics_deleted INT := 0;
  v_advertisers_deleted INT := 0;
  v_contracts_deleted INT := 0;
  v_payments_deleted INT := 0;
  v_qr_locations_deleted INT := 0;
  v_packages_deleted INT := 0;
  v_audit_logs_deleted INT := 0;
  v_credits_reset_count INT := 0;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Super Admin တစ်ဦးတည်းသာ ဒေတာအားလုံး ရှင်းလင်းခွင့် ရှိပါသည်';
  END IF;

  IF trim(COALESCE(p_confirm_text, '')) <> 'DELETE ALL' THEN
    RAISE EXCEPTION 'အတည်ပြုစာသား DELETE ALL ကို အတိအကျ ရိုက်ထည့်ပေးပါ';
  END IF;

  IF NOT (
    COALESCE(p_clear_editions, false)
    OR COALESCE(p_clear_advertisers, false)
    OR COALESCE(p_clear_qr_locations, false)
    OR COALESCE(p_clear_ad_packages, false)
    OR COALESCE(p_clear_audit_logs, false)
  ) THEN
    RAISE EXCEPTION 'ရှင်းလင်းမည့် အပိုင်း အနည်းဆုံး တစ်ခု ရွေးချယ်ပေးပါ';
  END IF;

  -- Count accurately before deletions
  IF COALESCE(p_clear_editions, false) THEN
    SELECT COUNT(*)::INT INTO v_editions_deleted FROM public.editions;
    SELECT COUNT(*)::INT INTO v_articles_deleted FROM public.articles;
    SELECT COUNT(*)::INT INTO v_placements_deleted FROM public.edition_ad_placements;
    SELECT COUNT(*)::INT INTO v_analytics_deleted FROM public.analytics_daily;
  ELSIF COALESCE(p_clear_advertisers, false) THEN
    SELECT COUNT(*)::INT INTO v_placements_deleted FROM public.edition_ad_placements;
    SELECT COUNT(*)::INT INTO v_analytics_deleted FROM public.analytics_daily WHERE ad_contract_id IS NOT NULL;
  END IF;

  IF COALESCE(p_clear_advertisers, false) THEN
    SELECT COUNT(*)::INT INTO v_advertisers_deleted FROM public.advertisers;
    SELECT COUNT(*)::INT INTO v_contracts_deleted FROM public.ad_contracts;
    SELECT COUNT(*)::INT INTO v_payments_deleted FROM public.ad_payments_credits;
  END IF;

  IF COALESCE(p_clear_qr_locations, false) THEN
    SELECT COUNT(*)::INT INTO v_qr_locations_deleted FROM public.qr_locations;
  END IF;

  IF COALESCE(p_clear_ad_packages, false) THEN
    SELECT COUNT(*)::INT INTO v_packages_deleted FROM public.ad_packages;
  END IF;

  IF COALESCE(p_clear_audit_logs, false) THEN
    SELECT COUNT(*)::INT INTO v_audit_logs_deleted FROM public.audit_logs;
  END IF;

  PERFORM set_config('app.allow_contract_finance', 'true', true);
  PERFORM set_config('app.allow_publish', 'true', true);

  -- Delete in FK-safe order
  IF COALESCE(p_clear_editions, false) THEN
    DELETE FROM public.edition_ad_placements WHERE true;
    DELETE FROM public.analytics_daily WHERE true;
    DELETE FROM public.editions WHERE true;
  END IF;

  IF COALESCE(p_clear_advertisers, false) THEN
    DELETE FROM public.edition_ad_placements WHERE true;
    DELETE FROM public.analytics_daily WHERE ad_contract_id IS NOT NULL;
    DELETE FROM public.ad_payments_credits WHERE true;
    DELETE FROM public.ad_contracts WHERE true;
    DELETE FROM public.advertisers WHERE true;
  ELSIF COALESCE(p_clear_editions, false) AND COALESCE(p_reset_credits_used, false) THEN
    UPDATE public.ad_contracts
    SET credits_used = 0, updated_at = now()
    WHERE credits_used > 0;
    GET DIAGNOSTICS v_credits_reset_count = ROW_COUNT;
  END IF;

  IF COALESCE(p_clear_qr_locations, false) THEN
    DELETE FROM public.qr_locations WHERE true;
  END IF;

  IF COALESCE(p_clear_ad_packages, false) THEN
    DELETE FROM public.ad_packages WHERE true;
  END IF;

  IF COALESCE(p_clear_audit_logs, false) THEN
    DELETE FROM public.audit_logs WHERE true;
  END IF;

  -- Record fresh audit log of the clear-out action
  INSERT INTO public.audit_logs (actor_id, action, target_table, target_id, detail_json)
  VALUES (
    auth.uid(),
    'clear_all_data',
    'system',
    NULL,
    jsonb_build_object(
      'editions_deleted', v_editions_deleted,
      'articles_deleted', v_articles_deleted,
      'placements_deleted', v_placements_deleted,
      'analytics_deleted', v_analytics_deleted,
      'advertisers_deleted', v_advertisers_deleted,
      'contracts_deleted', v_contracts_deleted,
      'payments_deleted', v_payments_deleted,
      'qr_locations_deleted', v_qr_locations_deleted,
      'packages_deleted', v_packages_deleted,
      'audit_logs_deleted', v_audit_logs_deleted,
      'credits_reset_count', v_credits_reset_count
    )
  );

  PERFORM set_config('app.allow_publish', 'false', true);
  PERFORM set_config('app.allow_contract_finance', 'false', true);

  RETURN jsonb_build_object(
    'editions_deleted', v_editions_deleted,
    'articles_deleted', v_articles_deleted,
    'placements_deleted', v_placements_deleted,
    'analytics_deleted', v_analytics_deleted,
    'advertisers_deleted', v_advertisers_deleted,
    'contracts_deleted', v_contracts_deleted,
    'payments_deleted', v_payments_deleted,
    'qr_locations_deleted', v_qr_locations_deleted,
    'packages_deleted', v_packages_deleted,
    'audit_logs_deleted', v_audit_logs_deleted,
    'credits_reset_count', v_credits_reset_count
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. EXPLICIT RPC PERMISSIONS
-- ----------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.delete_edition(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_edition(UUID, BOOLEAN) TO authenticated;

REVOKE ALL ON FUNCTION public.delete_advertiser(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_advertiser(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.delete_ad_contract(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_ad_contract(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.delete_qr_location(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_qr_location(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.clear_all_data(TEXT, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clear_all_data(TEXT, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN) TO authenticated;

NOTIFY pgrst, 'reload schema';