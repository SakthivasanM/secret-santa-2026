-- ============================================================================
-- Secret Santa 2026 - Post-Migration Read-Only Validation Query
-- ============================================================================
-- Run this AFTER applying 0006_security_remediation_and_rpcs.sql to verify
-- RLS, column grants, service_role scoping, SECURITY DEFINER search_path,
-- function EXECUTE permissions, and untouched table counts.
-- ============================================================================

SELECT jsonb_pretty(jsonb_build_object(
  'rls_enabled', (
    SELECT jsonb_agg(jsonb_build_object(
      'table', c.relname,
      'rls_enabled', c.relrowsecurity,
      'rls_forced', c.relforcerowsecurity
    ) ORDER BY c.relname)
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'
  ),
  'service_role_table_grants', (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'table', table_name,
      'privilege', privilege_type
    ) ORDER BY table_name, privilege_type), '[]'::jsonb)
    FROM information_schema.role_table_grants
    WHERE table_schema = 'public' AND grantee = 'service_role'
  ),
  'unexpected_anon_or_truncate_grants', (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'table', table_name,
      'grantee', grantee,
      'privilege', privilege_type
    ) ORDER BY table_name, grantee, privilege_type), '[]'::jsonb)
    FROM information_schema.role_table_grants
    WHERE table_schema = 'public'
      AND (
        grantee = 'anon'
        OR privilege_type IN ('TRUNCATE', 'REFERENCES', 'TRIGGER')
      )
  ),
  'profiles_column_update_grants', (
    SELECT COALESCE(jsonb_agg(column_name ORDER BY column_name), '[]'::jsonb)
    FROM information_schema.column_privileges
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND grantee = 'authenticated'
      AND privilege_type = 'UPDATE'
  ),
  'functions_security_audit', (
    SELECT jsonb_agg(jsonb_build_object(
      'name', p.proname,
      'security_definer', p.prosecdef,
      'config', p.proconfig,
      'auth_can_exec', has_function_privilege('authenticated', p.oid, 'EXECUTE'),
      'service_can_exec', has_function_privilege('service_role', p.oid, 'EXECUTE'),
      'anon_can_exec', has_function_privilege('anon', p.oid, 'EXECUTE')
    ) ORDER BY p.proname)
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prokind = 'f'
  ),
  'events_defaults', (
    SELECT jsonb_agg(jsonb_build_object(
      'column', column_name,
      'default', column_default
    ) ORDER BY column_name)
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'events'
      AND column_name IN ('gift_budget_min', 'gift_budget_max')
  ),
  'profiles_columns', (
    SELECT jsonb_agg(column_name ORDER BY ordinal_position)
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles'
  ),
  'counts', jsonb_build_object(
    'profiles', (SELECT count(*) FROM public.profiles),
    'events', (SELECT count(*) FROM public.events),
    'challenges', (SELECT count(*) FROM public.challenges)
  )
)) AS post_migration_validation;
