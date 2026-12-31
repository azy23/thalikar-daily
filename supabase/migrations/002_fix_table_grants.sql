-- ============================================================================
-- သာလိကာ သတင်းစဉ် (thalikar-daily)
-- Fix table-level & schema-level privileges for PostgREST roles
-- File: supabase/migrations/002_fix_table_grants.sql
-- ============================================================================

-- 1. Schema usage
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- 2. Role helper functions (used inside RLS policies)
GRANT EXECUTE ON FUNCTION public.get_my_role() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_staff() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_manager() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO anon, authenticated;

-- 3. Reset direct table privileges cleanly before applying least-privilege grants
REVOKE ALL ON TABLE
  public.user_roles,
  public.advertisers,
  public.ad_packages,
  public.ad_contracts,
  public.ad_payments_credits,
  public.editions,
  public.articles,
  public.edition_ad_placements,
  public.audit_logs
FROM anon, authenticated;

-- 4. Public Reader PWA (anon) — RLS restricts to published/archived & billed snapshots
GRANT SELECT ON TABLE
  public.editions,
  public.articles,
  public.edition_ad_placements
TO anon;

-- 5. Staff (authenticated) — RLS separates editor vs manager vs super_admin
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.user_roles,
  public.advertisers,
  public.ad_packages,
  public.editions,
  public.articles,
  public.edition_ad_placements
TO authenticated;

-- ad_contracts: inserts & finance/credit changes must go through RPCs + triggers
GRANT SELECT, UPDATE ON TABLE public.ad_contracts TO authenticated;

-- Immutable ledgers: read-only for managers via RLS; written only via RPCs
GRANT SELECT ON TABLE
  public.ad_payments_credits,
  public.audit_logs
TO authenticated;

-- 6. Re-confirm RPC permissions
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

-- Refresh PostgREST schema cache
NOTIFY pgrst, 'reload schema';