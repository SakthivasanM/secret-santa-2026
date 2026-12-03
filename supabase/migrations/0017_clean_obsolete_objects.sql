-- ============================================================================
-- Kryptos Secret Santa 2026 - Clean Obsolete Legacy DB Objects
-- ============================================================================
-- Safe, idempotent cleanup migration to remove legacy 5-day challenge objects
-- after migrating to the sequential 5-stage game flow (0013..0016).
--
-- Preserves all active tables & data:
--   profiles, events, invitation_codes, event_participants,
--   santa_assignments, santa_game_progress, gifts, santa_messages,
--   notifications, game_audit_logs.
-- ============================================================================

BEGIN;

-- 1. Update get_admin_event_stats so it no longer queries legacy challenge tables
DROP FUNCTION IF EXISTS public.get_admin_event_stats(UUID);
CREATE FUNCTION public.get_admin_event_stats(p_event_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_res JSONB;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  SELECT jsonb_build_object(
    'total_participants', (SELECT COUNT(*) FROM public.event_participants ep WHERE ep.event_id = p_event_id),
    'pending_participants', (SELECT COUNT(*) FROM public.event_participants ep WHERE ep.event_id = p_event_id AND ep.approval_status = 'pending'),
    'approved_participants', (SELECT COUNT(*) FROM public.event_participants ep WHERE ep.event_id = p_event_id AND ep.approval_status = 'approved'),
    'rejected_participants', (SELECT COUNT(*) FROM public.event_participants ep WHERE ep.event_id = p_event_id AND ep.approval_status = 'rejected'),
    'assignments_count', (SELECT COUNT(*) FROM public.santa_assignments sa WHERE sa.event_id = p_event_id),
    'gifts_planning', (SELECT COUNT(*) FROM public.gifts g WHERE g.event_id = p_event_id AND g.gift_status = 'planning'),
    'gifts_purchased', (SELECT COUNT(*) FROM public.gifts g WHERE g.event_id = p_event_id AND g.gift_status = 'purchased'),
    'gifts_wrapped', (SELECT COUNT(*) FROM public.gifts g WHERE g.event_id = p_event_id AND g.gift_status = 'wrapped'),
    'gifts_delivered', (SELECT COUNT(*) FROM public.gifts g WHERE g.event_id = p_event_id AND g.gift_status IN ('delivered', 'received')),
    'total_challenges', 0,
    'total_submissions', 0
  ) INTO v_res;

  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_event_stats(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_admin_event_stats(UUID) TO authenticated;

-- 2. Drop obsolete triggers
DROP TRIGGER IF EXISTS trg_seed_default_challenges ON public.events;

DO $$
BEGIN
  IF to_regclass('public.challenge_submissions') IS NOT NULL THEN
    EXECUTE 'DROP TRIGGER IF EXISTS trg_sync_participant_points ON public.challenge_submissions';
    EXECUTE 'DROP TRIGGER IF EXISTS trg_protect_challenge_submission_fields ON public.challenge_submissions';
    EXECUTE 'DROP TRIGGER IF EXISTS trg_challenge_submissions_updated_at ON public.challenge_submissions';
  END IF;
  IF to_regclass('public.challenges') IS NOT NULL THEN
    EXECUTE 'DROP TRIGGER IF EXISTS trg_challenges_updated_at ON public.challenges';
  END IF;
END;
$$;

-- 3. Drop obsolete legacy RPCs & trigger functions
DROP FUNCTION IF EXISTS public.admin_get_challenge_submissions(UUID);
DROP FUNCTION IF EXISTS public.get_my_participant_points(UUID);
DROP FUNCTION IF EXISTS public.seed_default_challenges();
DROP FUNCTION IF EXISTS public.protect_challenge_submission_fields();
DROP FUNCTION IF EXISTS public.sync_participant_points();

-- 4. Drop obsolete legacy tables & column
DROP TABLE IF EXISTS public.challenge_submissions;
DROP TABLE IF EXISTS public.challenges;

ALTER TABLE public.event_participants
  DROP COLUMN IF EXISTS total_points;

-- 5. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';

COMMIT;
