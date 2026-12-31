-- ============================================================================
-- သာလိကာ သတင်းစဉ် (thalikar-daily)
-- Allow Admin (manager / super_admin) to delete published, archived, or draft editions
-- File: supabase/migrations/004_admin_delete_edition.sql
-- ============================================================================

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
  IF NOT public.is_manager() THEN
    RAISE EXCEPTION 'Manager သို့မဟုတ် Super Admin သာ စာစောင်ဖျက်ခွင့် ရှိပါသည်';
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

  -- Allow protected triggers inside this transaction only
  PERFORM set_config('app.allow_contract_finance', 'true', true);
  PERFORM set_config('app.allow_publish', 'true', true);

  -- Optionally refund billed ad credits (e.g., deleting a test or mistake edition)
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

  -- Record immutable audit log before deleting the edition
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

  -- Delete placements explicitly first (trigger checks app.allow_publish = 'true')
  DELETE FROM public.edition_ad_placements
  WHERE edition_id = p_edition_id;

  -- Delete the edition (cascades articles and analytics_daily)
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

REVOKE ALL ON FUNCTION public.delete_edition(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_edition(UUID, BOOLEAN) TO authenticated;

NOTIFY pgrst, 'reload schema';