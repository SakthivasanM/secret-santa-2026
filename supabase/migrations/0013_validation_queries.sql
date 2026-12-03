-- ============================================================================
-- Secret Santa 2026 - Post-Migration 0013 Validation Queries (Read-Only)
-- ============================================================================
-- Run AFTER applying 0013_game_flow_guess_dare_gift_received.sql in Supabase
-- SQL Editor to verify schema columns, RLS, grants, triggers, and RPC security.
-- ============================================================================

SELECT jsonb_pretty(jsonb_build_object(
  'events_new_columns', (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'column', column_name,
      'data_type', data_type,
      'is_nullable', is_nullable
    ) ORDER BY column_name), '[]'::jsonb)
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'events'
      AND column_name IN ('allocation_locked', 'allocation_locked_at', 'revealed_by', 'game_stage')
  ),
  'santa_game_progress_rls', (
    SELECT jsonb_build_object(
      'rls_enabled', c.relrowsecurity,
      'rls_forced', c.relforcerowsecurity
    )
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'santa_game_progress'
  ),
  'santa_game_progress_privileges', (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'grantee', grantee,
      'privilege', privilege_type
    ) ORDER BY grantee, privilege_type), '[]'::jsonb)
    FROM information_schema.role_table_grants
    WHERE table_schema = 'public'
      AND table_name = 'santa_game_progress'
  ),
  'game_flow_functions_audit', (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'name', p.proname,
      'security_definer', p.prosecdef,
      'config', p.proconfig,
      'auth_can_exec', has_function_privilege('authenticated', p.oid, 'EXECUTE'),
      'anon_can_exec', has_function_privilege('anon', p.oid, 'EXECUTE')
    ) ORDER BY p.proname), '[]'::jsonb)
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'admin_enroll_participant',
        'admin_get_challenge1_progress',
        'admin_get_game_flow',
        'admin_lock_allocation',
        'admin_reset_allocation_lock',
        'admin_review_dare',
        'admin_update_assignments',
        'create_santa_dare',
        'generate_secret_santa_assignments',
        'get_event_candidates_for_guess',
        'get_event_gift_received_board',
        'get_my_assignment',
        'get_my_receiver_game_state',
        'get_my_santa_duty_state',
        'get_my_santa_identity',
        'mark_gift_received',
        'reveal_event_santa',
        'submit_dare_proof',
        'submit_santa_guess'
      )
  ),
  'triggers_installed', (
    SELECT COALESCE(jsonb_agg(trigger_name ORDER BY trigger_name), '[]'::jsonb)
    FROM information_schema.triggers
    WHERE event_object_schema = 'public'
      AND trigger_name IN (
        'trg_santa_game_progress_updated_at',
        'trg_sync_game_progress_from_assignment',
        'trg_protect_gift_stage_until_dare_approved'
      )
  ),
  'event_stage_summary', (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', e.id,
      'name', e.name,
      'event_status', e.event_status,
      'game_stage', e.game_stage,
      'allocation_locked', e.allocation_locked,
      'revealed_at', e.revealed_at,
      'revealed_by', e.revealed_by
    ) ORDER BY e.created_at DESC), '[]'::jsonb)
    FROM public.events e
  )
)) AS migration_0013_validation;
