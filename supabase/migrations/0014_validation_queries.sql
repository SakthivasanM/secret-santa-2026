-- ============================================================================
-- Validation Queries for 0014_secret_santa_redesign_workflow.sql
-- Run manually in Supabase SQL Editor after executing 0014.
-- ============================================================================

-- 1. Verify new tables exist with RLS enabled
SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('santa_game_progress', 'notifications', 'game_audit_logs')
ORDER BY c.relname;

-- 2. Verify profiles.designation and events registration columns exist
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (
    (table_name = 'profiles' AND column_name = 'designation')
    OR (table_name = 'events' AND column_name IN ('registration_start_at', 'registration_end_at', 'allocation_locked', 'game_stage', 'revealed_by'))
    OR (table_name = 'gifts' AND column_name IN ('wrapped_at', 'received_at', 'confirmed_by'))
    OR (table_name = 'santa_game_progress' AND column_name IN ('dare_title', 'dare_change_requested_at', 'dare_change_reason'))
  )
ORDER BY table_name, column_name;

-- 3. Verify legacy default challenges trigger is removed
SELECT trigger_name, event_object_table
FROM information_schema.triggers
WHERE event_object_schema = 'public'
  AND trigger_name = 'trg_seed_default_challenges';

-- 4. Verify gifts.gift_status constraint allows planning, purchased, wrapped, delivered, received
SELECT conname, pg_get_constraintdef(oid) AS constraint_def
FROM pg_constraint
WHERE conrelid = 'public.gifts'::regclass
  AND contype = 'c';

-- 5. Verify all new workflow RPCs exist
SELECT p.proname AS function_name, pg_get_function_identity_arguments(p.oid) AS args
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'admin_update_event',
    'admin_update_participant_profile',
    'admin_remove_participant',
    'create_santa_dare',
    'request_different_dare',
    'submit_dare_proof',
    'admin_review_dare',
    'mark_gift_received',
    'get_my_notifications',
    'get_unread_notification_count',
    'mark_notification_read',
    'mark_all_notifications_read',
    'admin_send_notification',
    'admin_get_audit_logs',
    'admin_get_notification_overview'
  )
ORDER BY p.proname;
