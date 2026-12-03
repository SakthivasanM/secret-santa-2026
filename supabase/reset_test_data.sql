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

BEGIN;

-- 1. Delete all test events (cascades all event-scoped data)
DELETE FROM public.events;

-- 2. Delete any remaining notifications or audit logs
DELETE FROM public.notifications;
DELETE FROM public.game_audit_logs;

-- 3. Delete all non-admin test participant accounts (cascades to public.profiles)
DELETE FROM auth.users
WHERE id IN (
  SELECT id
  FROM public.profiles
  WHERE COALESCE(role, 'participant') <> 'admin'
);

COMMIT;

-- Verification check (only your admin account(s) should remain)
SELECT
  (SELECT COUNT(*) FROM public.events) AS events_count,
  (SELECT COUNT(*) FROM public.event_participants) AS participants_count,
  (SELECT COUNT(*) FROM public.profiles) AS profiles_count,
  (SELECT COUNT(*) FROM auth.users) AS auth_users_count;

-- ============================================================================
-- OPTIONAL: Delete ONLY one specific event by name (uncomment if needed)
-- ============================================================================
-- DELETE FROM public.events WHERE name = 'Test Event Name';
