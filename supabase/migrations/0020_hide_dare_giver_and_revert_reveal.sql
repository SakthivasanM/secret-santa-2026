-- ============================================================================
-- Migration 0020: Hide dare giver name in notifications + Revert Global Reveal
-- ============================================================================
-- 1. Updates create_santa_dare() so dare_assigned notifications never leak
--    the Secret Santa's name ("Your Secret Santa assigned you ...").
-- 2. Sanitizes any existing dare_assigned notifications in public.notifications.
-- 3. Adds public.revert_event_santa_reveal(p_event_id UUID) so an Admin can
--    revert an accidental or premature Global Reveal back to ALLOCATION_LOCKED.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Update create_santa_dare to keep the dare giver anonymous
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.create_santa_dare(UUID, TEXT, TEXT);
CREATE FUNCTION public.create_santa_dare(
  p_event_id UUID,
  p_dare_title TEXT,
  p_dare_description TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_event RECORD;
  v_progress RECORD;
  v_title TEXT := trim(COALESCE(p_dare_title, ''));
  v_desc TEXT := trim(COALESCE(p_dare_description, ''));
  v_now TIMESTAMPTZ := pg_catalog.now();
BEGIN
  IF v_user_id IS NULL OR NOT public.is_approved_member(p_event_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only approved event participants can create a dare.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id;
  IF NOT FOUND OR (
    NOT COALESCE(v_event.allocation_locked, FALSE)
    AND v_event.game_stage NOT IN ('ALLOCATION_LOCKED', 'SANTA_REVEALED', 'COMPLETED')
    AND v_event.event_status NOT IN ('active', 'revealed', 'completed')
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Challenge 2 (Give a Dare) requires locked Secret Santa pairs.');
  END IF;

  IF NOT COALESCE(v_event.challenge2_unlocked, FALSE) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Challenge 2 (Give a Dare) has not been unlocked by the Admin yet.');
  END IF;

  IF char_length(v_title) < 3 OR char_length(v_title) > 120 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Dare title must be between 3 and 120 characters.');
  END IF;

  IF char_length(v_desc) < 3 OR char_length(v_desc) > 600 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Dare description must be between 3 and 600 characters.');
  END IF;

  SELECT * INTO v_progress
  FROM public.santa_game_progress sgp
  WHERE sgp.event_id = p_event_id
    AND sgp.santa_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Secret Santa assignment not found.');
  END IF;

  IF v_progress.dare_status NOT IN ('not_assigned', 'change_requested', 'rejected') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'A dare is already active for your Receiver.');
  END IF;

  UPDATE public.santa_game_progress
  SET dare_title = v_title,
      dare_text = v_desc,
      dare_given_at = v_now,
      dare_change_requested_at = NULL,
      dare_change_reason = NULL,
      dare_proof_text = NULL,
      dare_proof_url = NULL,
      dare_submitted_at = NULL,
      dare_status = 'assigned',
      dare_review_note = NULL,
      dare_reviewed_by = NULL,
      dare_reviewed_at = NULL
  WHERE id = v_progress.id;

  PERFORM public.create_game_notification(
    p_event_id,
    v_progress.receiver_id,
    'dare_assigned',
    'Your Secret Santa gave you a Dare!',
    'Your Secret Santa assigned you "' || v_title || '". Complete it to unlock your gift!',
    '/dare-challenge',
    v_user_id
  );

  PERFORM public.log_game_audit(
    p_event_id,
    'dare_created',
    v_progress.receiver_id,
    jsonb_build_object('dare_title', v_title)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Dare sent to your Receiver! They have been notified to complete it.'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_santa_dare(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_santa_dare(UUID, TEXT, TEXT) TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. Sanitize existing dare_assigned notifications that contain a Santa name
-- ----------------------------------------------------------------------------
UPDATE public.notifications
SET message = regexp_replace(message, '^.+?\s+assigned you\s+', 'Your Secret Santa assigned you ')
WHERE type = 'dare_assigned'
  AND message ~ '^.+?\s+assigned you\s+'
  AND message NOT LIKE 'Your Secret Santa assigned you %';

-- ----------------------------------------------------------------------------
-- 3. Admin RPC: revert_event_santa_reveal
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.revert_event_santa_reveal(UUID);
CREATE FUNCTION public.revert_event_santa_reveal(
  p_event_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_event RECORD;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only an admin can revert the global reveal.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF v_event.event_status = 'cancelled' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Cannot revert reveal for a cancelled event.');
  END IF;

  IF NOT (
    v_event.game_stage IN ('SANTA_REVEALED', 'COMPLETED')
    OR v_event.event_status IN ('revealed', 'completed')
    OR v_event.revealed_at IS NOT NULL
  ) THEN
    RETURN jsonb_build_object(
      'ok', true,
      'already_reverted', true,
      'message', 'Event is not currently revealed.'
    );
  END IF;

  UPDATE public.santa_game_progress
  SET santa_revealed_at = NULL
  WHERE event_id = p_event_id;

  UPDATE public.events
  SET event_status = 'active',
      game_stage = 'ALLOCATION_LOCKED',
      revealed_at = NULL,
      revealed_by = NULL
  WHERE id = p_event_id;

  DELETE FROM public.notifications
  WHERE event_id = p_event_id
    AND type = 'santa_revealed';

  PERFORM public.log_game_audit(
    p_event_id,
    'global_santa_reveal_reverted',
    p_event_id,
    jsonb_build_object(
      'previous_revealed_at', v_event.revealed_at,
      'previous_revealed_by', v_event.revealed_by,
      'reverted_by', auth.uid()
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'already_reverted', false,
    'message', 'Global Reveal has been reverted. Secret Santa identities are hidden again.'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.revert_event_santa_reveal(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.revert_event_santa_reveal(UUID) TO authenticated;
