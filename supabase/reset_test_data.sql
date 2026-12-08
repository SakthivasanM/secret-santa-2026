-- ============================================================================
-- Kryptos Secret Santa 2026 - Delete Test Events & Test Participants SQL
-- ============================================================================
-- Run this in the Supabase SQL Editor to clear all test data before launching
-- the live event.
--
-- What this deletes:
--   - All events (cascades automatically to invitation_codes,
--     event_participants, santa_assignments, santa_game_progress, gifts,
--     santa_messages, notifications, and game_audit_logs)
--   - Any remaining notifications / game_audit_logs
--   - All non-admin user accounts in auth.users (cascades to public.profiles)
--
-- What this KEEPS safe:
--   - All Admin accounts (public.profiles.role = 'admin')
--   - All database tables, RLS policies, triggers, and RPC functions
-- ============================================================================

DO $$
BEGIN
  -- 1. Delete all events (cascades automatically to invitation_codes,
  --    event_participants, santa_assignments, santa_game_progress / dares,
  --    gifts, santa_messages, notifications, and game_audit_logs)
  DELETE FROM public.events;

  -- 2. Delete any remaining notifications, audit logs, or rate limits
  DELETE FROM public.notifications;
  DELETE FROM public.game_audit_logs;
  IF to_regclass('public.rate_limits') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.rate_limits';
  END IF;

  -- 3. Delete all non-admin user accounts (cascades to public.profiles)
  DELETE FROM auth.users
  WHERE id NOT IN (
    SELECT id FROM public.profiles WHERE role = 'admin'
  );
END $$;

-- Verification check (only your admin account(s) should remain)
SELECT
  (SELECT COUNT(*) FROM public.events) AS events_count,
  (SELECT COUNT(*) FROM public.event_participants) AS participants_count,
  (SELECT COUNT(*) FROM public.santa_assignments) AS assignments_count,
  (SELECT COUNT(*) FROM public.santa_game_progress) AS game_progress_count,
  (SELECT COUNT(*) FROM public.gifts) AS gifts_count,
  (SELECT COUNT(*) FROM public.santa_messages) AS messages_count,
  (SELECT COUNT(*) FROM public.notifications) AS notifications_count,
  (SELECT COUNT(*) FROM public.profiles) AS profiles_count,
  (SELECT COUNT(*) FROM auth.users) AS auth_users_count;

-- ============================================================================
-- OPTIONAL TARGETED CLEANUP QUERIES (uncomment as needed)
-- ============================================================================

-- 1. Delete ONLY one specific event by name or ID:
-- DELETE FROM public.events WHERE name = 'Test Event Name';
-- DELETE FROM public.events WHERE id = '<EVENT_UUID>';

-- 2. Reset ONLY dares for a specific event (keeps event, participants & pairs):
-- UPDATE public.santa_game_progress
-- SET dare_title = NULL,
--     dare_text = NULL,
--     dare_given_at = NULL,
--     dare_change_requested_at = NULL,
--     dare_change_reason = NULL,
--     dare_proof_text = NULL,
--     dare_proof_url = NULL,
--     dare_submitted_at = NULL,
--     dare_status = 'not_assigned',
--     dare_review_note = NULL,
--     dare_reviewed_by = NULL,
--     dare_reviewed_at = NULL
-- WHERE event_id = '<EVENT_UUID>';

-- 3. Delete ONLY one non-admin participant by email:
-- DELETE FROM auth.users
-- WHERE email = 'user@example.com'
--   AND id NOT IN (SELECT id FROM public.profiles WHERE role = 'admin');
