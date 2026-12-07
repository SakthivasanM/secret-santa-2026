-- ============================================================================
-- Separate Challenge 2 (Give a Dare) Unlock from Secret Santa Global Reveal
-- Adds events.challenge2_unlocked (+ timestamp/actor), adds
-- admin_unlock_challenge2(p_event_id), updates reveal_event_santa so reveal
-- no longer auto-unlocks Challenge 2, and gates Dare RPCs on
-- challenge2_unlocked = TRUE.
-- ============================================================================

BEGIN;

ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS challenge2_unlocked BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS challenge2_unlocked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS challenge2_unlocked_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- Preserve Challenge 2 access for any already-revealed event that already has dare activity
UPDATE public.events e
SET challenge2_unlocked = TRUE,
    challenge2_unlocked_at = COALESCE(e.challenge2_unlocked_at, e.revealed_at, pg_catalog.now()),
    challenge2_unlocked_by = COALESCE(e.challenge2_unlocked_by, e.revealed_by)
WHERE COALESCE(e.challenge2_unlocked, FALSE) = FALSE
  AND e.game_stage IN ('SANTA_REVEALED', 'COMPLETED')
  AND EXISTS (
    SELECT 1
    FROM public.santa_game_progress sgp
    WHERE sgp.event_id = e.id
      AND sgp.dare_status <> 'not_assigned'
  );

-- ----------------------------------------------------------------------------
-- 1. Update reveal_event_santa so it reveals Santas WITHOUT auto-unlocking Challenge 2
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.reveal_event_santa(UUID, BOOLEAN);
CREATE FUNCTION public.reveal_event_santa(
  p_event_id UUID,
  p_force BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_event RECORD;
  v_approved_count INTEGER;
  v_completed_count INTEGER;
  v_assignment_count INTEGER;
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_member UUID;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only an admin can reveal all Secret Santas.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF v_event.game_stage IN ('SANTA_REVEALED', 'COMPLETED')
     OR (v_event.event_status IN ('revealed', 'completed') AND v_event.revealed_at IS NOT NULL) THEN
    RETURN jsonb_build_object(
      'ok', true,
      'already_revealed', true,
      'revealed_at', v_event.revealed_at,
      'revealed_by', v_event.revealed_by
    );
  END IF;

  IF v_event.event_status = 'cancelled' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Cannot reveal a cancelled event.');
  END IF;

  IF NOT COALESCE(v_event.allocation_locked, FALSE) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Confirm and lock the allocation before revealing Secret Santas.');
  END IF;

  SELECT COUNT(*) INTO v_assignment_count
  FROM public.santa_assignments sa
  WHERE sa.event_id = p_event_id;

  IF v_assignment_count < 2 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Valid Secret Santa assignments do not exist yet.');
  END IF;

  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE sgp.guessed_at IS NOT NULL)
  INTO v_approved_count, v_completed_count
  FROM public.event_participants ep
  LEFT JOIN public.santa_game_progress sgp
    ON sgp.event_id = ep.event_id
   AND sgp.receiver_id = ep.user_id
  WHERE ep.event_id = p_event_id
    AND ep.approval_status = 'approved';

  IF v_approved_count < 2 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'At least 2 approved participants are required before revealing Secret Santas.'
    );
  END IF;

  IF NOT COALESCE(p_force, FALSE) AND v_completed_count < v_approved_count THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Cannot reveal yet: ' || (v_approved_count - v_completed_count) || ' approved participant(s) have not completed Challenge 1 (Find Your Secret Santa).'
    );
  END IF;

  UPDATE public.santa_game_progress
  SET santa_revealed_at = COALESCE(santa_revealed_at, v_now)
  WHERE event_id = p_event_id;

  UPDATE public.events
  SET event_status = 'revealed',
      game_stage = 'SANTA_REVEALED',
      revealed_at = v_now,
      revealed_by = auth.uid(),
      registration_open = FALSE
  WHERE id = p_event_id;

  FOR v_member IN
    SELECT ep.user_id FROM public.event_participants ep
    WHERE ep.event_id = p_event_id AND ep.approval_status = 'approved'
  LOOP
    PERFORM public.create_game_notification(
      p_event_id,
      v_member,
      'santa_revealed',
      'Secret Santas have been revealed!',
      'The official reveal for ' || v_event.name || ' is live! Discover who your Secret Santa is.',
      '/my-secret-santa',
      auth.uid()
    );
  END LOOP;

  PERFORM public.log_game_audit(
    p_event_id,
    'global_santa_reveal',
    p_event_id,
    jsonb_build_object(
      'revealed_at', v_now,
      'assignment_count', v_assignment_count,
      'forced_override', COALESCE(p_force, FALSE),
      'challenge1_completed_count', v_completed_count,
      'approved_count', v_approved_count
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'already_revealed', false,
    'revealed_at', v_now,
    'revealed_by', auth.uid(),
    'assignment_count', v_assignment_count,
    'message', 'All Secret Santas revealed simultaneously! You can now unlock Challenge 2 (Give a Dare) when ready.'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reveal_event_santa(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reveal_event_santa(UUID, BOOLEAN) TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. Admin RPC to unlock Challenge 2 after Secret Santa Reveal
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.admin_unlock_challenge2(UUID);
CREATE FUNCTION public.admin_unlock_challenge2(p_event_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_event RECORD;
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_member UUID;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only an admin can unlock Challenge 2.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF v_event.event_status = 'cancelled' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Cannot unlock Challenge 2 for a cancelled event.');
  END IF;

  IF NOT COALESCE(v_event.allocation_locked, FALSE)
     AND v_event.game_stage NOT IN ('ALLOCATION_LOCKED', 'SANTA_REVEALED', 'COMPLETED')
     AND v_event.event_status NOT IN ('active', 'revealed', 'completed') THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Confirm and lock Secret Santa pairs before unlocking Challenge 2 (Give a Dare).'
    );
  END IF;

  IF COALESCE(v_event.challenge2_unlocked, FALSE) THEN
    RETURN jsonb_build_object(
      'ok', true,
      'already_unlocked', true,
      'challenge2_unlocked_at', v_event.challenge2_unlocked_at,
      'message', 'Challenge 2 (Give a Dare) is already unlocked.'
    );
  END IF;

  UPDATE public.events
  SET challenge2_unlocked = TRUE,
      challenge2_unlocked_at = v_now,
      challenge2_unlocked_by = auth.uid()
  WHERE id = p_event_id;

  FOR v_member IN
    SELECT ep.user_id FROM public.event_participants ep
    WHERE ep.event_id = p_event_id AND ep.approval_status = 'approved'
  LOOP
    PERFORM public.create_game_notification(
      p_event_id,
      v_member,
      'challenge2_unlocked',
      'Challenge 2 (Dare Challenge) is now unlocked!',
      'Admin unlocked Challenge 2 for ' || v_event.name || '. Assign a dare to your Receiver and complete yours!',
      '/dare-challenge',
      auth.uid()
    );
  END LOOP;

  PERFORM public.log_game_audit(
    p_event_id,
    'challenge2_unlocked',
    p_event_id,
    jsonb_build_object(
      'unlocked_at', v_now,
      'unlocked_by', auth.uid()
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'already_unlocked', false,
    'challenge2_unlocked_at', v_now,
    'message', 'Challenge 2 (Give a Dare) is now unlocked for all participants!'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_unlock_challenge2(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_unlock_challenge2(UUID) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. Gate Challenge 2 participant RPCs on challenge2_unlocked = TRUE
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
  v_santa_name TEXT;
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

  SELECT display_name INTO v_santa_name FROM public.profiles WHERE id = v_user_id;

  PERFORM public.create_game_notification(
    p_event_id,
    v_progress.receiver_id,
    'dare_assigned',
    'Your Secret Santa gave you a Dare!',
    COALESCE(v_santa_name, 'Your Secret Santa') || ' assigned you "' || v_title || '". Complete it to unlock your gift!',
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

DROP FUNCTION IF EXISTS public.request_different_dare(UUID, TEXT);
CREATE FUNCTION public.request_different_dare(
  p_event_id UUID,
  p_reason TEXT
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
  v_receiver_name TEXT;
  v_reason TEXT := trim(COALESCE(p_reason, ''));
  v_now TIMESTAMPTZ := pg_catalog.now();
BEGIN
  IF v_user_id IS NULL OR NOT public.is_approved_member(p_event_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only approved participants can request a dare change.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id;
  IF NOT FOUND OR NOT COALESCE(v_event.challenge2_unlocked, FALSE) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Challenge 2 is not active yet.');
  END IF;

  IF char_length(v_reason) < 3 OR char_length(v_reason) > 400 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Please share a brief reason (3–400 characters) for requesting a different dare.');
  END IF;

  SELECT * INTO v_progress
  FROM public.santa_game_progress sgp
  WHERE sgp.event_id = p_event_id
    AND sgp.receiver_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND OR v_progress.dare_status NOT IN ('assigned', 'rejected') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'You can only request a different dare while a dare is assigned or awaiting resubmission.');
  END IF;

  UPDATE public.santa_game_progress
  SET dare_status = 'change_requested',
      dare_change_requested_at = v_now,
      dare_change_reason = v_reason
  WHERE id = v_progress.id;

  SELECT display_name INTO v_receiver_name FROM public.profiles WHERE id = v_user_id;

  PERFORM public.create_game_notification(
    p_event_id,
    v_progress.santa_id,
    'dare_change_requested',
    'Your Receiver requested a different Dare',
    COALESCE(v_receiver_name, 'Your Receiver') || ' requested a different dare: "' || v_reason || '"',
    '/dare-challenge',
    v_user_id
  );

  PERFORM public.log_game_audit(
    p_event_id,
    'dare_change_requested',
    v_user_id,
    jsonb_build_object('reason', v_reason)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Dare change request sent to your Secret Santa!'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.request_different_dare(UUID, TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.request_different_dare(UUID, TEXT) TO authenticated;

DROP FUNCTION IF EXISTS public.submit_dare_proof(UUID, TEXT, TEXT);
CREATE FUNCTION public.submit_dare_proof(
  p_event_id UUID,
  p_proof_text TEXT,
  p_proof_url TEXT DEFAULT NULL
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
  v_receiver_name TEXT;
  v_trimmed_proof TEXT := trim(COALESCE(p_proof_text, ''));
  v_trimmed_url TEXT := NULLIF(trim(COALESCE(p_proof_url, '')), '');
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_admin_id UUID;
BEGIN
  IF v_user_id IS NULL OR NOT public.is_approved_member(p_event_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only approved event participants can submit dare proof.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id;
  IF NOT FOUND OR NOT COALESCE(v_event.challenge2_unlocked, FALSE) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Challenge 2 has not been unlocked by the Admin yet.');
  END IF;

  IF char_length(v_trimmed_proof) < 3 OR char_length(v_trimmed_proof) > 1000 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Proof or confirmation note must be between 3 and 1000 characters.');
  END IF;

  IF v_trimmed_url IS NOT NULL AND v_trimmed_url !~* '^https?://.+' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Proof link must start with http:// or https://.');
  END IF;

  SELECT * INTO v_progress
  FROM public.santa_game_progress sgp
  WHERE sgp.event_id = p_event_id
    AND sgp.receiver_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND OR v_progress.dare_status = 'not_assigned' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Your Secret Santa has not sent your Dare yet.');
  END IF;

  IF v_progress.dare_status NOT IN ('assigned', 'rejected') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Your dare proof is already submitted or approved.');
  END IF;

  UPDATE public.santa_game_progress
  SET dare_proof_text = v_trimmed_proof,
      dare_proof_url = v_trimmed_url,
      dare_submitted_at = v_now,
      dare_status = 'submitted',
      dare_review_note = NULL
  WHERE id = v_progress.id;

  SELECT display_name INTO v_receiver_name FROM public.profiles WHERE id = v_user_id;

  PERFORM public.create_game_notification(
    p_event_id,
    v_progress.santa_id,
    'dare_submitted',
    'Your Receiver submitted Dare proof!',
    COALESCE(v_receiver_name, 'Your Receiver') || ' submitted proof for their dare.',
    '/dare-challenge',
    v_user_id
  );

  FOR v_admin_id IN
    SELECT p.id FROM public.profiles p WHERE p.role = 'admin'
  LOOP
    PERFORM public.create_game_notification(
      p_event_id,
      v_admin_id,
      'dare_submitted',
      'New Dare Proof Awaiting Review',
      COALESCE(v_receiver_name, 'A participant') || ' submitted dare proof for review.',
      '/admin/dares',
      v_user_id
    );
  END LOOP;

  PERFORM public.log_game_audit(
    p_event_id,
    'dare_proof_submitted',
    v_user_id,
    jsonb_build_object('has_url', v_trimmed_url IS NOT NULL)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Dare proof submitted! Waiting for Admin verification.'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_dare_proof(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submit_dare_proof(UUID, TEXT, TEXT) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Return challenge2_unlocked from receiver and santa state RPCs
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_my_receiver_game_state(UUID);
CREATE FUNCTION public.get_my_receiver_game_state(p_event_id UUID)
RETURNS TABLE (
  has_assignment BOOLEAN,
  allocation_locked BOOLEAN,
  game_stage TEXT,
  santa_revealed BOOLEAN,
  challenge2_unlocked BOOLEAN,
  santa_id UUID,
  santa_name TEXT,
  santa_avatar_url TEXT,
  santa_department TEXT,
  santa_designation TEXT,
  santa_revealed_at TIMESTAMPTZ,
  guessed_santa_id UUID,
  guessed_santa_name TEXT,
  guess_message TEXT,
  guess_is_correct BOOLEAN,
  guessed_at TIMESTAMPTZ,
  dare_title TEXT,
  dare_text TEXT,
  dare_given_at TIMESTAMPTZ,
  dare_change_requested_at TIMESTAMPTZ,
  dare_change_reason TEXT,
  dare_proof_text TEXT,
  dare_proof_url TEXT,
  dare_submitted_at TIMESTAMPTZ,
  dare_status TEXT,
  dare_review_note TEXT,
  dare_reviewed_at TIMESTAMPTZ,
  gift_status TEXT,
  gift_received BOOLEAN,
  gift_received_at TIMESTAMPTZ,
  gift_received_note TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_approved_member(p_event_id) THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    TRUE AS has_assignment,
    COALESCE(e.allocation_locked, FALSE) AS allocation_locked,
    e.game_stage,
    (
      e.game_stage IN ('SANTA_REVEALED', 'COMPLETED')
      AND e.revealed_at IS NOT NULL
    ) AS santa_revealed,
    COALESCE(e.challenge2_unlocked, FALSE) AS challenge2_unlocked,
    CASE WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') AND e.revealed_at IS NOT NULL THEN sp.id ELSE NULL END AS santa_id,
    CASE WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') AND e.revealed_at IS NOT NULL THEN sp.display_name ELSE NULL END AS santa_name,
    CASE WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') AND e.revealed_at IS NOT NULL THEN sp.avatar_url ELSE NULL END AS santa_avatar_url,
    CASE WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') AND e.revealed_at IS NOT NULL THEN sp.department ELSE NULL END AS santa_department,
    CASE WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') AND e.revealed_at IS NOT NULL THEN sp.designation ELSE NULL END AS santa_designation,
    CASE WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') AND e.revealed_at IS NOT NULL THEN e.revealed_at ELSE NULL END AS santa_revealed_at,
    sgp.guessed_santa_id,
    gp.display_name AS guessed_santa_name,
    sgp.guess_message,
    CASE WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') AND e.revealed_at IS NOT NULL THEN sgp.guess_is_correct ELSE NULL END AS guess_is_correct,
    sgp.guessed_at,
    CASE WHEN COALESCE(e.challenge2_unlocked, FALSE) THEN sgp.dare_title ELSE NULL END AS dare_title,
    CASE WHEN COALESCE(e.challenge2_unlocked, FALSE) THEN sgp.dare_text ELSE NULL END AS dare_text,
    sgp.dare_given_at,
    sgp.dare_change_requested_at,
    sgp.dare_change_reason,
    sgp.dare_proof_text,
    sgp.dare_proof_url,
    sgp.dare_submitted_at,
    COALESCE(sgp.dare_status, 'not_assigned') AS dare_status,
    sgp.dare_review_note,
    sgp.dare_reviewed_at,
    CASE
      WHEN COALESCE(e.challenge2_unlocked, FALSE) AND COALESCE(sgp.dare_status, 'not_assigned') = 'approved'
      THEN COALESCE(g.gift_status, 'planning')
      ELSE 'planning'
    END AS gift_status,
    COALESCE(sgp.gift_received, FALSE) AS gift_received,
    sgp.gift_received_at,
    sgp.gift_received_note
  FROM public.santa_assignments sa
  JOIN public.events e ON e.id = sa.event_id
  JOIN public.profiles sp ON sp.id = sa.giver_id
  LEFT JOIN public.santa_game_progress sgp
    ON sgp.event_id = sa.event_id
   AND sgp.receiver_id = sa.receiver_id
  LEFT JOIN public.profiles gp ON gp.id = sgp.guessed_santa_id
  LEFT JOIN public.gifts g
    ON g.event_id = sa.event_id
   AND g.santa_id = sa.giver_id
  WHERE sa.event_id = p_event_id
    AND sa.receiver_id = auth.uid()
    AND (
      e.allocation_locked = TRUE
      OR e.event_status = ANY (ARRAY['active'::text, 'revealed'::text, 'completed'::text])
    )
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_receiver_game_state(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_receiver_game_state(UUID) TO authenticated;

DROP FUNCTION IF EXISTS public.get_my_santa_duty_state(UUID);
CREATE FUNCTION public.get_my_santa_duty_state(p_event_id UUID)
RETURNS TABLE (
  receiver_id UUID,
  receiver_name TEXT,
  receiver_avatar_url TEXT,
  receiver_department TEXT,
  receiver_designation TEXT,
  game_stage TEXT,
  challenge2_unlocked BOOLEAN,
  guessed_santa_name TEXT,
  guess_message TEXT,
  guess_is_correct BOOLEAN,
  guessed_at TIMESTAMPTZ,
  santa_revealed_at TIMESTAMPTZ,
  dare_title TEXT,
  dare_text TEXT,
  dare_given_at TIMESTAMPTZ,
  dare_change_requested_at TIMESTAMPTZ,
  dare_change_reason TEXT,
  dare_proof_text TEXT,
  dare_proof_url TEXT,
  dare_submitted_at TIMESTAMPTZ,
  dare_status TEXT,
  dare_review_note TEXT,
  dare_reviewed_at TIMESTAMPTZ,
  gift_status TEXT,
  purchased_at TIMESTAMPTZ,
  wrapped_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  gift_received BOOLEAN,
  gift_received_at TIMESTAMPTZ,
  gift_received_note TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_approved_member(p_event_id) THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    sa.receiver_id,
    rp.display_name AS receiver_name,
    rp.avatar_url AS receiver_avatar_url,
    rp.department AS receiver_department,
    rp.designation AS receiver_designation,
    e.game_stage,
    COALESCE(e.challenge2_unlocked, FALSE) AS challenge2_unlocked,
    CASE WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') THEN gp.display_name ELSE NULL END AS guessed_santa_name,
    CASE WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') THEN sgp.guess_message ELSE NULL END AS guess_message,
    CASE WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') THEN sgp.guess_is_correct ELSE NULL END AS guess_is_correct,
    sgp.guessed_at,
    sgp.santa_revealed_at,
    sgp.dare_title,
    sgp.dare_text,
    sgp.dare_given_at,
    sgp.dare_change_requested_at,
    sgp.dare_change_reason,
    sgp.dare_proof_text,
    sgp.dare_proof_url,
    sgp.dare_submitted_at,
    COALESCE(sgp.dare_status, 'not_assigned') AS dare_status,
    sgp.dare_review_note,
    sgp.dare_reviewed_at,
    COALESCE(g.gift_status, 'planning') AS gift_status,
    g.purchased_at,
    g.wrapped_at,
    g.delivered_at,
    COALESCE(sgp.gift_received, FALSE) AS gift_received,
    sgp.gift_received_at,
    sgp.gift_received_note
  FROM public.santa_assignments sa
  JOIN public.events e ON e.id = sa.event_id
  JOIN public.profiles rp ON rp.id = sa.receiver_id
  LEFT JOIN public.santa_game_progress sgp
    ON sgp.event_id = sa.event_id
   AND sgp.receiver_id = sa.receiver_id
  LEFT JOIN public.profiles gp ON gp.id = sgp.guessed_santa_id
  LEFT JOIN public.gifts g
    ON g.event_id = sa.event_id
   AND g.santa_id = sa.giver_id
  WHERE sa.event_id = p_event_id
    AND sa.giver_id = auth.uid()
    AND (
      e.allocation_locked = TRUE
      OR e.event_status = ANY (ARRAY['active'::text, 'revealed'::text, 'completed'::text])
    )
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_santa_duty_state(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_santa_duty_state(UUID) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
