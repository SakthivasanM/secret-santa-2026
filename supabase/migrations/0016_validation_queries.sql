-- ============================================================================
-- Validation Queries for 0016_registration_pair_allocation_workflow.sql
-- Run manually in Supabase SQL Editor after executing 0014 and 0016.
-- ============================================================================

-- 1. Verify allocation_version columns exist on events & santa_assignments
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND column_name = 'allocation_version'
  AND table_name IN ('events', 'santa_assignments')
ORDER BY table_name;

-- 2. Verify tighter RLS policy on santa_game_progress
SELECT policyname, cmd, qual
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'santa_game_progress';

-- 3. Verify all new/updated registration-allocation RPCs exist
SELECT p.proname AS function_name, pg_get_function_identity_arguments(p.oid) AS args
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    '_regenerate_open_event_pairs',
    'admin_update_participant_status',
    'admin_enroll_participant',
    'admin_remove_participant',
    'generate_secret_santa_assignments',
    'admin_reset_and_regenerate_pairs',
    'admin_close_registration_and_allocate',
    'admin_reopen_registration',
    'admin_update_assignments',
    'admin_lock_allocation',
    'admin_reset_allocation_lock'
  )
ORDER BY p.proname;
