-- ============================================================================
-- Allow Admin Global Reveal anytime after allocation is locked (with or
-- without 100% Challenge 1 completion) when p_force = TRUE.
-- ============================================================================

BEGIN;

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
      'The official reveal for ' || v_event.name || ' is live! Discover who your Secret Santa is and unlock Challenge 2.',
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
    'message', 'All Secret Santas revealed simultaneously! Challenge 2 (Give a Dare) is now unlocked.'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reveal_event_santa(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reveal_event_santa(UUID, BOOLEAN) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
