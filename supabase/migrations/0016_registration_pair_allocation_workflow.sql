-- ============================================================================
-- Secret Santa 2026 - Random Pair Generation During Open Registration,
--                     Reset & Regenerate, Explicit Closure Finalization,
--                     and Challenge 1 Immutability Lock
-- ============================================================================
-- Additive, idempotent migration on top of 0014_secret_santa_redesign_workflow.sql.
-- Preserves all auth.users, profiles, events, participants, invitations, and logs.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. ALLOCATION VERSIONING & TIGHTER RLS
-- ----------------------------------------------------------------------------
ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS allocation_version INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.santa_assignments
  ADD COLUMN IF NOT EXISTS allocation_version INTEGER NOT NULL DEFAULT 1;

-- Tighten santa_game_progress RLS so participants CANNOT read receiver_id
-- via direct table SELECT while registration is open / before allocation locks.
DROP POLICY IF EXISTS "Game progress select authorized" ON public.santa_game_progress;
CREATE POLICY "Game progress select authorized"
  ON public.santa_game_progress FOR SELECT
  TO authenticated
  USING (
    (SELECT public.is_admin())
    OR (
      santa_id = (SELECT auth.uid())
      AND EXISTS (
        SELECT 1 FROM public.events e
        WHERE e.id = santa_game_progress.event_id
          AND (
            COALESCE(e.allocation_locked, FALSE) = TRUE
            OR e.game_stage IN ('ALLOCATION_LOCKED', 'SANTA_REVEALED', 'COMPLETED')
          )
      )
    )
    OR (
      receiver_id = (SELECT auth.uid())
      AND santa_revealed_at IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.events e
        WHERE e.id = santa_game_progress.event_id
          AND e.game_stage IN ('SANTA_REVEALED', 'COMPLETED')
          AND e.revealed_at IS NOT NULL
      )
    )
  );

-- ----------------------------------------------------------------------------
-- 2. TRANSACTIONAL DERANGEMENT HELPER (NEVER PARTIAL / NEVER INVALID)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._regenerate_open_event_pairs(
  p_event_id UUID,
  p_audit_action TEXT DEFAULT 'pairs_regenerated',
  p_require_min_two BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_event RECORD;
  v_participants UUID[];
  v_count INTEGER;
  v_next_version INTEGER;
  v_i INTEGER;
BEGIN
  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF v_event.event_status = 'cancelled' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Cannot generate pairs for a cancelled event.');
  END IF;

  IF COALESCE(v_event.allocation_locked, FALSE)
     OR v_event.game_stage IN ('ALLOCATION_LOCKED', 'SANTA_REVEALED', 'COMPLETED')
     OR v_event.revealed_at IS NOT NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Final allocation is already locked; pairings cannot be regenerated.'
    );
  END IF;

  -- Cryptographic shuffle via pg_catalog.gen_random_uuid()
  SELECT ARRAY_AGG(ep.user_id ORDER BY pg_catalog.gen_random_uuid())
  INTO v_participants
  FROM public.event_participants ep
  WHERE ep.event_id = p_event_id
    AND ep.approval_status = 'approved';

  v_count := COALESCE(array_length(v_participants, 1), 0);

  IF v_count < 2 THEN
    DELETE FROM public.santa_assignments WHERE event_id = p_event_id;
    DELETE FROM public.santa_game_progress WHERE event_id = p_event_id;
    DELETE FROM public.gifts WHERE event_id = p_event_id;

    UPDATE public.events
    SET game_stage = 'SETUP',
        event_status = CASE WHEN registration_open THEN 'registration' ELSE 'allocation' END
    WHERE id = p_event_id;

    IF p_require_min_two THEN
      RETURN jsonb_build_object(
        'ok', false,
        'assigned_count', v_count,
        'error', 'At least 2 eligible approved participants are required to generate pairs.'
      );
    END IF;

    RETURN jsonb_build_object(
      'ok', true,
      'regenerated', false,
      'assigned_count', v_count,
      'message', 'At least 2 eligible approved participants are required before random pairs can be generated.'
    );
  END IF;

  v_next_version := COALESCE(v_event.allocation_version, 0) + 1;

  DELETE FROM public.santa_assignments WHERE event_id = p_event_id;
  DELETE FROM public.santa_game_progress WHERE event_id = p_event_id;
  DELETE FROM public.gifts WHERE event_id = p_event_id;

  -- Complete single Hamiltonian cycle derangement (100% bijection, zero self-matches)
  FOR v_i IN 1..v_count LOOP
    INSERT INTO public.santa_assignments (event_id, giver_id, receiver_id, allocation_version)
    VALUES (
      p_event_id,
      v_participants[v_i],
      v_participants[CASE WHEN v_i = v_count THEN 1 ELSE v_i + 1 END],
      v_next_version
    );
  END LOOP;

  INSERT INTO public.gifts (event_id, santa_id, receiver_id, gift_status)
  SELECT a.event_id, a.giver_id, a.receiver_id, 'planning'
  FROM public.santa_assignments a
  WHERE a.event_id = p_event_id
  ON CONFLICT DO NOTHING;

  UPDATE public.events
  SET allocation_version = v_next_version,
      game_stage = 'PAIRS_GENERATED',
      allocation_locked = FALSE,
      allocation_locked_at = NULL,
      event_status = CASE WHEN v_event.registration_open THEN 'registration' ELSE 'allocation' END
  WHERE id = p_event_id;

  PERFORM public.log_game_audit(
    p_event_id,
    p_audit_action,
    p_event_id,
    jsonb_build_object(
      'participant_count', v_count,
      'allocation_version', v_next_version,
      'registration_open', v_event.registration_open
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'regenerated', true,
    'assigned_count', v_count,
    'allocation_version', v_next_version,
    'game_stage', 'PAIRS_GENERATED',
    'message', 'Generated valid random Secret Santa pairs for all ' || v_count || ' approved participants (v' || v_next_version || ').'
  );
END;
$$;

REVOKE ALL ON FUNCTION public._regenerate_open_event_pairs(UUID, TEXT, BOOLEAN)
  FROM PUBLIC, anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 3. PARTICIPANT ROSTER MUTATIONS (AUTO-REGENERATE PAIRS WHILE REGISTRATION OPEN)
-- ----------------------------------------------------------------------------

-- 3a. Admin approve/reject participant -> returns JSONB and regenerates pairs
DROP FUNCTION IF EXISTS public.admin_update_participant_status(UUID, TEXT);
CREATE FUNCTION public.admin_update_participant_status(
  p_participant_id UUID,
  p_status TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_row RECORD;
  v_regen JSONB;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin privileges required.');
  END IF;

  IF p_status NOT IN ('pending', 'approved', 'rejected') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid approval status.');
  END IF;

  SELECT ep.*, e.allocation_locked, e.registration_open, e.name AS event_name
    INTO v_row
  FROM public.event_participants ep
  JOIN public.events e ON e.id = ep.event_id
  WHERE ep.id = p_participant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Participant record not found.');
  END IF;

  IF COALESCE(v_row.allocation_locked, FALSE) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Final allocation is locked; participant status changes are disabled.'
    );
  END IF;

  IF NOT COALESCE(v_row.registration_open, FALSE) AND p_status <> v_row.approval_status THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Registration is closed for final pair review. Reopen registration if you need to add or approve participants.'
    );
  END IF;

  UPDATE public.event_participants
  SET approval_status = p_status,
      approved_at = CASE WHEN p_status = 'approved' THEN pg_catalog.now() ELSE NULL END
  WHERE id = p_participant_id;

  IF p_status = 'approved' AND v_row.approval_status <> 'approved' THEN
    PERFORM public.create_game_notification(
      v_row.event_id,
      v_row.user_id,
      'participant_approved',
      'You are approved for ' || v_row.event_name || '!',
      'Welcome to Secret Santa 2026. Update your wishlist and profile while registration wraps up.',
      '/dashboard'
    );
  ELSIF p_status = 'rejected' AND v_row.approval_status <> 'rejected' THEN
    PERFORM public.create_game_notification(
      v_row.event_id,
      v_row.user_id,
      'participant_rejected',
      'Event participation update',
      'Your participation status for ' || v_row.event_name || ' was updated.',
      '/dashboard'
    );
  END IF;

  PERFORM public.log_game_audit(
    v_row.event_id,
    'participant_status_' || p_status,
    v_row.user_id,
    jsonb_build_object(
      'participant_id', p_participant_id,
      'previous_status', v_row.approval_status,
      'new_status', p_status
    )
  );

  v_regen := public._regenerate_open_event_pairs(
    v_row.event_id,
    'pairs_auto_regenerated_on_roster_change',
    FALSE
  );

  RETURN jsonb_build_object(
    'ok', true,
    'status', p_status,
    'assigned_count', COALESCE((v_regen->>'assigned_count')::INTEGER, 0),
    'regenerated', COALESCE((v_regen->>'regenerated')::BOOLEAN, FALSE)
  );
END;
$$;

-- 3b. Admin enroll participant -> blocked when registration closed/locked; regenerates pairs
DROP FUNCTION IF EXISTS public.admin_enroll_participant(UUID, UUID, TEXT);
CREATE FUNCTION public.admin_enroll_participant(
  p_event_id UUID,
  p_user_id UUID,
  p_status TEXT DEFAULT 'approved'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_event RECORD;
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_regen JSONB := '{}'::jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin privileges required.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF COALESCE(v_event.allocation_locked, FALSE) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Final allocation is locked; new participants cannot be added.');
  END IF;

  IF NOT COALESCE(v_event.registration_open, FALSE) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Registration is closed. Reopen registration before enrolling additional participants.'
    );
  END IF;

  IF p_status NOT IN ('pending', 'approved', 'rejected') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid approval status.');
  END IF;

  INSERT INTO public.event_participants (event_id, user_id, approval_status, approved_at)
  VALUES (
    p_event_id,
    p_user_id,
    p_status,
    CASE WHEN p_status = 'approved' THEN v_now ELSE NULL END
  )
  ON CONFLICT (event_id, user_id) DO UPDATE
  SET approval_status = EXCLUDED.approval_status,
      approved_at = CASE
        WHEN EXCLUDED.approval_status = 'approved' THEN COALESCE(public.event_participants.approved_at, v_now)
        ELSE NULL
      END;

  IF p_status = 'approved' THEN
    PERFORM public.create_game_notification(
      p_event_id,
      p_user_id,
      'participant_approved',
      'Added to ' || v_event.name,
      'You have been added and approved for Secret Santa 2026!',
      '/dashboard'
    );
  END IF;

  PERFORM public.log_game_audit(
    p_event_id,
    'participant_enrolled',
    p_user_id,
    jsonb_build_object('status', p_status)
  );

  IF p_status = 'approved' THEN
    v_regen := public._regenerate_open_event_pairs(
      p_event_id,
      'pairs_auto_regenerated_on_roster_change',
      FALSE
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'assigned_count', COALESCE((v_regen->>'assigned_count')::INTEGER, 0),
    'regenerated', COALESCE((v_regen->>'regenerated')::BOOLEAN, FALSE)
  );
END;
$$;

-- 3c. Admin remove participant -> blocked when registration closed or allocation locked; regenerates pairs
DROP FUNCTION IF EXISTS public.admin_remove_participant(UUID, UUID);
CREATE FUNCTION public.admin_remove_participant(
  p_event_id UUID,
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_event RECORD;
  v_regen JSONB;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin privileges required.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF COALESCE(v_event.allocation_locked, FALSE) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Cannot remove participants after final allocation is confirmed and locked.'
    );
  END IF;

  IF NOT COALESCE(v_event.registration_open, FALSE) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Registration is closed. Reopen registration before removing participants.'
    );
  END IF;

  DELETE FROM public.santa_assignments sa
  WHERE sa.event_id = p_event_id
    AND (sa.giver_id = p_user_id OR sa.receiver_id = p_user_id);

  DELETE FROM public.santa_game_progress sgp
  WHERE sgp.event_id = p_event_id
    AND (sgp.santa_id = p_user_id OR sgp.receiver_id = p_user_id);

  DELETE FROM public.event_participants ep
  WHERE ep.event_id = p_event_id
    AND ep.user_id = p_user_id;

  PERFORM public.log_game_audit(
    p_event_id,
    'participant_removed',
    p_user_id,
    '{}'::jsonb
  );

  v_regen := public._regenerate_open_event_pairs(
    p_event_id,
    'pairs_auto_regenerated_on_roster_change',
    FALSE
  );

  RETURN jsonb_build_object(
    'ok', true,
    'assigned_count', COALESCE((v_regen->>'assigned_count')::INTEGER, 0),
    'message', 'Participant removed and eligible pairs updated.'
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. RESET & REGENERATE, CLOSE REGISTRATION, REOPEN, MANUAL EDIT, IMMUTABLE LOCK
-- ----------------------------------------------------------------------------

-- 4a. Generate random pairs (manual button / open registration)
DROP FUNCTION IF EXISTS public.generate_secret_santa_assignments(UUID);
CREATE FUNCTION public.generate_secret_santa_assignments(p_event_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only an admin can generate Secret Santa pairs.');
  END IF;

  RETURN public._regenerate_open_event_pairs(p_event_id, 'pairs_generated', TRUE);
END;
$$;

-- 4b. Reset & Regenerate Pairs while registration is open (audited)
DROP FUNCTION IF EXISTS public.admin_reset_and_regenerate_pairs(UUID);
CREATE FUNCTION public.admin_reset_and_regenerate_pairs(p_event_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_event RECORD;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only an admin can reset and regenerate pairs.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF COALESCE(v_event.allocation_locked, FALSE) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Allocation is locked; Reset & Regenerate is disabled.'
    );
  END IF;

  IF NOT COALESCE(v_event.registration_open, FALSE) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Reset & Regenerate is only available while registration is open. Reopen registration if you want to discard the final allocation and regenerate.'
    );
  END IF;

  RETURN public._regenerate_open_event_pairs(p_event_id, 'pairs_reset_and_regenerated', TRUE);
END;
$$;

-- 4c. Close Registration -> Stop new entries, validate roster, generate final pairs for review
DROP FUNCTION IF EXISTS public.admin_close_registration_and_allocate(UUID);
CREATE FUNCTION public.admin_close_registration_and_allocate(p_event_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_event RECORD;
  v_approved_count INTEGER;
  v_regen JSONB;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin privileges required.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF v_event.event_status = 'cancelled' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Cannot close registration for a cancelled event.');
  END IF;

  IF COALESCE(v_event.allocation_locked, FALSE) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Final allocation is already locked.');
  END IF;

  SELECT COUNT(*) INTO v_approved_count
  FROM public.event_participants ep
  WHERE ep.event_id = p_event_id
    AND ep.approval_status = 'approved';

  IF v_approved_count < 2 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'At least 2 approved participants are required before closing registration and generating final pairs.'
    );
  END IF;

  UPDATE public.events
  SET registration_open = FALSE,
      event_status = 'allocation'
  WHERE id = p_event_id;

  v_regen := public._regenerate_open_event_pairs(
    p_event_id,
    'registration_closed_final_allocation',
    TRUE
  );

  IF NOT COALESCE((v_regen->>'ok')::BOOLEAN, FALSE) THEN
    RAISE EXCEPTION '%', COALESCE(v_regen->>'error', 'Could not generate final allocation.');
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'assigned_count', COALESCE((v_regen->>'assigned_count')::INTEGER, v_approved_count),
    'allocation_version', COALESCE((v_regen->>'allocation_version')::INTEGER, 1),
    'message', 'Registration closed! Fresh final Secret Santa pairs generated from the ' || v_approved_count || ' approved participants. Review them below and confirm to lock.'
  );
END;
$$;

-- 4d. Reopen Registration (before final lock) -> invalidates unstarted closed allocation
DROP FUNCTION IF EXISTS public.admin_reopen_registration(UUID);
CREATE FUNCTION public.admin_reopen_registration(p_event_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_event RECORD;
  v_had_assignments BOOLEAN;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin privileges required.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF COALESCE(v_event.allocation_locked, FALSE)
     OR v_event.revealed_at IS NOT NULL
     OR v_event.game_stage IN ('ALLOCATION_LOCKED', 'SANTA_REVEALED', 'COMPLETED') THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Cannot reopen registration after final allocation is locked.'
    );
  END IF;

  v_had_assignments := EXISTS (
    SELECT 1 FROM public.santa_assignments sa WHERE sa.event_id = p_event_id
  );

  DELETE FROM public.santa_assignments WHERE event_id = p_event_id;
  DELETE FROM public.santa_game_progress WHERE event_id = p_event_id;
  DELETE FROM public.gifts WHERE event_id = p_event_id;

  UPDATE public.events
  SET registration_open = TRUE,
      event_status = 'registration',
      game_stage = 'SETUP',
      allocation_version = COALESCE(allocation_version, 0) + 1
  WHERE id = p_event_id;

  PERFORM public.log_game_audit(
    p_event_id,
    'registration_reopened_allocation_invalidated',
    p_event_id,
    jsonb_build_object('invalidated_previous_pairs', v_had_assignments)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Registration reopened and the previous unstarted allocation was invalidated. A new final allocation will be required when you close registration.'
  );
END;
$$;

-- 4e. Manual edit/swap pairings (accepts p_pairs from TS; blocked after lock)
DROP FUNCTION IF EXISTS public.admin_update_assignments(UUID, JSONB);
CREATE FUNCTION public.admin_update_assignments(
  p_event_id UUID,
  p_pairs JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_event RECORD;
  v_approved_count INTEGER;
  v_input_count INTEGER;
  v_distinct_santa_count INTEGER;
  v_distinct_recipient_count INTEGER;
  v_self_match_count INTEGER;
  v_invalid_member_count INTEGER;
  v_next_version INTEGER;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only an admin can edit Secret Santa assignments.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF COALESCE(v_event.allocation_locked, FALSE)
     OR v_event.game_stage IN ('ALLOCATION_LOCKED', 'SANTA_REVEALED', 'COMPLETED') THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Assignments are locked and cannot be edited.'
    );
  END IF;

  IF p_pairs IS NULL OR jsonb_typeof(p_pairs) <> 'array' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid assignments payload.');
  END IF;

  CREATE TEMP TABLE _tmp_edited_pairs ON COMMIT DROP AS
  SELECT
    COALESCE(item->>'santa_id', item->>'santaId')::UUID AS santa_id,
    COALESCE(item->>'recipient_id', item->>'recipientId')::UUID AS recipient_id
  FROM jsonb_array_elements(p_pairs) AS item;

  SELECT COUNT(*) INTO v_approved_count
  FROM public.event_participants ep
  WHERE ep.event_id = p_event_id AND ep.approval_status = 'approved';

  SELECT
    COUNT(*),
    COUNT(DISTINCT santa_id),
    COUNT(DISTINCT recipient_id),
    COUNT(*) FILTER (WHERE santa_id = recipient_id)
  INTO
    v_input_count,
    v_distinct_santa_count,
    v_distinct_recipient_count,
    v_self_match_count
  FROM _tmp_edited_pairs;

  IF v_input_count < 2 OR v_input_count <> v_approved_count THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Every approved participant must appear exactly once as Secret Santa and once as Receiver.');
  END IF;

  IF v_distinct_santa_count <> v_input_count OR v_distinct_recipient_count <> v_input_count THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Duplicate Secret Santa or Receiver detected.');
  END IF;

  IF v_self_match_count > 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'No participant can be assigned to themselves.');
  END IF;

  SELECT COUNT(*) INTO v_invalid_member_count
  FROM _tmp_edited_pairs tp
  WHERE NOT EXISTS (
    SELECT 1 FROM public.event_participants ep
    WHERE ep.event_id = p_event_id AND ep.user_id = tp.santa_id AND ep.approval_status = 'approved'
  )
  OR NOT EXISTS (
    SELECT 1 FROM public.event_participants ep
    WHERE ep.event_id = p_event_id AND ep.user_id = tp.recipient_id AND ep.approval_status = 'approved'
  );

  IF v_invalid_member_count > 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'All paired members must be approved participants of this event.');
  END IF;

  v_next_version := COALESCE(v_event.allocation_version, 0) + 1;

  DELETE FROM public.santa_assignments WHERE event_id = p_event_id;
  DELETE FROM public.santa_game_progress WHERE event_id = p_event_id;
  DELETE FROM public.gifts WHERE event_id = p_event_id;

  INSERT INTO public.santa_assignments (event_id, giver_id, receiver_id, allocation_version)
  SELECT p_event_id, tp.santa_id, tp.recipient_id, v_next_version
  FROM _tmp_edited_pairs tp;

  INSERT INTO public.gifts (event_id, santa_id, receiver_id, gift_status)
  SELECT a.event_id, a.giver_id, a.receiver_id, 'planning'
  FROM public.santa_assignments a
  WHERE a.event_id = p_event_id
  ON CONFLICT DO NOTHING;

  UPDATE public.events
  SET allocation_version = v_next_version,
      game_stage = 'PAIRS_GENERATED',
      event_status = CASE WHEN v_event.registration_open THEN 'registration' ELSE 'allocation' END
  WHERE id = p_event_id;

  PERFORM public.log_game_audit(
    p_event_id,
    'pairs_manually_updated',
    p_event_id,
    jsonb_build_object('pair_count', v_input_count, 'allocation_version', v_next_version)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'assigned_count', v_input_count,
    'allocation_version', v_next_version,
    'message', 'Secret Santa pairings validated and saved (v' || v_next_version || ').'
  );
END;
$$;

-- 4f. Admin Lock Allocation -> requires closed registration & complete valid cycle
DROP FUNCTION IF EXISTS public.admin_lock_allocation(UUID);
CREATE FUNCTION public.admin_lock_allocation(p_event_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_event RECORD;
  v_approved_count INTEGER;
  v_assignment_count INTEGER;
  v_distinct_santas INTEGER;
  v_distinct_receivers INTEGER;
  v_self_matches INTEGER;
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_member UUID;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin privileges required.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF v_event.event_status = 'cancelled' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Cannot lock a cancelled event.');
  END IF;

  IF v_event.revealed_at IS NOT NULL OR v_event.game_stage IN ('SANTA_REVEALED', 'COMPLETED') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event is already revealed.');
  END IF;

  IF COALESCE(v_event.allocation_locked, FALSE) THEN
    RETURN jsonb_build_object('ok', true, 'already_locked', true, 'locked_at', v_event.allocation_locked_at);
  END IF;

  IF COALESCE(v_event.registration_open, FALSE) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Close Registration first to generate and review the final allocation from the closed participant list before locking.'
    );
  END IF;

  SELECT COUNT(*) INTO v_approved_count
  FROM public.event_participants ep
  WHERE ep.event_id = p_event_id AND ep.approval_status = 'approved';

  SELECT
    COUNT(*),
    COUNT(DISTINCT sa.giver_id),
    COUNT(DISTINCT sa.receiver_id),
    COUNT(*) FILTER (WHERE sa.giver_id = sa.receiver_id)
  INTO v_assignment_count, v_distinct_santas, v_distinct_receivers, v_self_matches
  FROM public.santa_assignments sa
  WHERE sa.event_id = p_event_id;

  IF v_approved_count < 2 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Need at least 2 approved participants.');
  END IF;

  IF v_assignment_count <> v_approved_count
     OR v_distinct_santas <> v_approved_count
     OR v_distinct_receivers <> v_approved_count
     OR v_self_matches > 0 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Final allocation does not match the approved participant list. Close Registration again to regenerate complete final pairs.'
    );
  END IF;

  INSERT INTO public.santa_game_progress (event_id, santa_id, receiver_id)
  SELECT sa.event_id, sa.giver_id, sa.receiver_id
  FROM public.santa_assignments sa
  WHERE sa.event_id = p_event_id
  ON CONFLICT (event_id, receiver_id) DO UPDATE
  SET santa_id = EXCLUDED.santa_id;

  UPDATE public.events
  SET allocation_locked = TRUE,
      allocation_locked_at = v_now,
      registration_open = FALSE,
      event_status = 'active',
      game_stage = 'ALLOCATION_LOCKED'
  WHERE id = p_event_id;

  FOR v_member IN
    SELECT ep.user_id FROM public.event_participants ep
    WHERE ep.event_id = p_event_id AND ep.approval_status = 'approved'
  LOOP
    PERFORM public.create_game_notification(
      p_event_id,
      v_member,
      'allocation_locked',
      'Find Your Secret Santa is now open!',
      'Secret Santa pairs are locked for ' || v_event.name || '. Submit your Secret Santa guess to unlock the reveal!',
      '/find-your-santa',
      auth.uid()
    );
  END LOOP;

  PERFORM public.log_game_audit(
    p_event_id,
    'allocation_locked',
    p_event_id,
    jsonb_build_object('pair_count', v_assignment_count, 'allocation_version', v_event.allocation_version)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'already_locked', false,
    'locked_at', v_now,
    'message', 'Final allocation confirmed & locked! Challenge 1 (Find Your Secret Santa) is now active.'
  );
END;
$$;

-- 4g. Exceptional Admin Reset (strictly BEFORE Challenge 1 submissions & BEFORE reveal)
DROP FUNCTION IF EXISTS public.admin_reset_allocation_lock(UUID, BOOLEAN);
CREATE FUNCTION public.admin_reset_allocation_lock(
  p_event_id UUID,
  p_confirm BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_event RECORD;
  v_guess_count INTEGER;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin privileges required.');
  END IF;

  IF NOT COALESCE(p_confirm, FALSE) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Explicit confirmation is required for an exceptional allocation reset.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF v_event.revealed_at IS NOT NULL OR v_event.game_stage IN ('SANTA_REVEALED', 'COMPLETED') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Assignments are immutable after Secret Santas have been revealed.');
  END IF;

  SELECT COUNT(*) INTO v_guess_count
  FROM public.santa_game_progress sgp
  WHERE sgp.event_id = p_event_id
    AND sgp.guessed_at IS NOT NULL;

  IF v_guess_count > 0 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Challenge 1 has already started (' || v_guess_count || ' participant guess(es) submitted). Assignments must remain immutable.'
    );
  END IF;

  UPDATE public.events
  SET allocation_locked = FALSE,
      allocation_locked_at = NULL,
      event_status = 'allocation',
      game_stage = 'PAIRS_GENERATED'
  WHERE id = p_event_id;

  PERFORM public.log_game_audit(
    p_event_id,
    'allocation_exceptional_reset_before_challenge1',
    p_event_id,
    jsonb_build_object('allocation_version', v_event.allocation_version)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Exceptional reset completed before Challenge 1 started. You may review pairs or reopen registration.'
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. EXPLICIT PERMISSIONS FOR NEW / UPDATED FUNCTIONS
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.admin_update_participant_status(UUID, TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_update_participant_status(UUID, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_enroll_participant(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_enroll_participant(UUID, UUID, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_remove_participant(UUID, UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_remove_participant(UUID, UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.generate_secret_santa_assignments(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.generate_secret_santa_assignments(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_reset_and_regenerate_pairs(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_reset_and_regenerate_pairs(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_close_registration_and_allocate(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_close_registration_and_allocate(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_reopen_registration(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_reopen_registration(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_update_assignments(UUID, JSONB) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_update_assignments(UUID, JSONB) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_lock_allocation(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_lock_allocation(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_reset_allocation_lock(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_reset_allocation_lock(UUID, BOOLEAN) TO authenticated;

COMMIT;
