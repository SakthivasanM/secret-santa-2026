-- ============================================================================
-- Secret Santa 2026 - Random Allocation, Lock, Challenge 1 (Find Your Secret
--                     Santa), Admin-Controlled Global Reveal, Challenge 2
--                     (Give a Dare + Admin Approval), Gift Delivery & Receipt
-- ============================================================================
-- Additive, idempotent migration preserving existing accounts and event data.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. ADDITIVE SCHEMA UPDATES ON public.events
-- ----------------------------------------------------------------------------
ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS allocation_locked BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS allocation_locked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS revealed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS game_stage TEXT NOT NULL DEFAULT 'SETUP';

ALTER TABLE public.events
  DROP CONSTRAINT IF EXISTS events_game_stage_check;

ALTER TABLE public.events
  ADD CONSTRAINT events_game_stage_check
  CHECK (game_stage IN ('SETUP', 'PAIRS_GENERATED', 'ALLOCATION_LOCKED', 'SANTA_REVEALED', 'COMPLETED'));

-- Backfill game_stage and allocation_locked safely for pre-existing events
UPDATE public.events e
SET allocation_locked = CASE
      WHEN e.revealed_at IS NOT NULL OR e.event_status IN ('active', 'revealed', 'completed') THEN TRUE
      ELSE e.allocation_locked
    END,
    allocation_locked_at = CASE
      WHEN (e.revealed_at IS NOT NULL OR e.event_status IN ('active', 'revealed', 'completed'))
           AND e.allocation_locked_at IS NULL
      THEN COALESCE(e.revealed_at, pg_catalog.now())
      ELSE e.allocation_locked_at
    END,
    game_stage = CASE
      WHEN e.revealed_at IS NOT NULL OR e.event_status = 'revealed' THEN 'SANTA_REVEALED'
      WHEN e.event_status = 'completed' THEN 'COMPLETED'
      WHEN e.event_status = 'active' THEN 'ALLOCATION_LOCKED'
      WHEN EXISTS (SELECT 1 FROM public.santa_assignments sa WHERE sa.event_id = e.id) THEN 'PAIRS_GENERATED'
      ELSE 'SETUP'
    END;

-- ----------------------------------------------------------------------------
-- 2. GAME PROGRESS TABLE (per-pair Challenge 1, Reveal, Dare, Gift Receipt)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.santa_game_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  santa_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  -- Challenge 1: Find Your Secret Santa
  guessed_santa_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  guess_message TEXT,
  guess_is_correct BOOLEAN,
  guessed_at TIMESTAMPTZ,
  -- Global Reveal timestamp
  santa_revealed_at TIMESTAMPTZ,
  -- Challenge 2: Give a Dare (Santa creates -> Receiver submits proof -> Admin approves/rejects)
  dare_text TEXT,
  dare_given_at TIMESTAMPTZ,
  dare_proof_text TEXT,
  dare_proof_url TEXT,
  dare_submitted_at TIMESTAMPTZ,
  dare_status TEXT NOT NULL DEFAULT 'not_assigned'
    CHECK (dare_status IN ('not_assigned', 'assigned', 'submitted', 'approved', 'rejected')),
  dare_review_note TEXT,
  dare_reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  dare_reviewed_at TIMESTAMPTZ,
  -- Gift Received Confirmation
  gift_received BOOLEAN NOT NULL DEFAULT FALSE,
  gift_received_at TIMESTAMPTZ,
  gift_received_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CHECK (santa_id <> receiver_id),
  UNIQUE (event_id, receiver_id),
  UNIQUE (event_id, santa_id)
);

-- Ensure columns exist if an earlier draft of santa_game_progress existed
ALTER TABLE public.santa_game_progress
  ADD COLUMN IF NOT EXISTS dare_proof_text TEXT,
  ADD COLUMN IF NOT EXISTS dare_proof_url TEXT,
  ADD COLUMN IF NOT EXISTS dare_submitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS dare_review_note TEXT,
  ADD COLUMN IF NOT EXISTS dare_reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS dare_reviewed_at TIMESTAMPTZ;

ALTER TABLE public.santa_game_progress
  DROP CONSTRAINT IF EXISTS santa_game_progress_dare_status_check;

ALTER TABLE public.santa_game_progress
  ADD CONSTRAINT santa_game_progress_dare_status_check
  CHECK (dare_status IN ('not_assigned', 'assigned', 'submitted', 'approved', 'rejected'));

CREATE INDEX IF NOT EXISTS idx_santa_game_progress_event_santa
  ON public.santa_game_progress(event_id, santa_id);
CREATE INDEX IF NOT EXISTS idx_santa_game_progress_event_receiver
  ON public.santa_game_progress(event_id, receiver_id);

DROP TRIGGER IF EXISTS trg_santa_game_progress_updated_at ON public.santa_game_progress;
CREATE TRIGGER trg_santa_game_progress_updated_at
  BEFORE UPDATE ON public.santa_game_progress
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.santa_game_progress ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.santa_game_progress FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.santa_game_progress TO authenticated;

-- Strict RLS: Receiver CANNOT read their row until global reveal (santa_revealed_at IS NOT NULL).
DROP POLICY IF EXISTS "Game progress select authorized" ON public.santa_game_progress;
CREATE POLICY "Game progress select authorized"
  ON public.santa_game_progress FOR SELECT
  TO authenticated
  USING (
    santa_id = (SELECT auth.uid())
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
    OR (SELECT public.is_admin())
  );

-- ----------------------------------------------------------------------------
-- 3. TRIGGER: Sync santa_game_progress from santa_assignments
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sync_game_progress_from_assignment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  INSERT INTO public.santa_game_progress (event_id, santa_id, receiver_id)
  VALUES (NEW.event_id, NEW.giver_id, NEW.receiver_id)
  ON CONFLICT (event_id, receiver_id) DO UPDATE
  SET santa_id = EXCLUDED.santa_id,
      guessed_santa_id = CASE
        WHEN public.santa_game_progress.santa_id IS DISTINCT FROM EXCLUDED.santa_id THEN NULL
        ELSE public.santa_game_progress.guessed_santa_id
      END,
      guess_message = CASE
        WHEN public.santa_game_progress.santa_id IS DISTINCT FROM EXCLUDED.santa_id THEN NULL
        ELSE public.santa_game_progress.guess_message
      END,
      guess_is_correct = CASE
        WHEN public.santa_game_progress.santa_id IS DISTINCT FROM EXCLUDED.santa_id THEN NULL
        ELSE public.santa_game_progress.guess_is_correct
      END,
      guessed_at = CASE
        WHEN public.santa_game_progress.santa_id IS DISTINCT FROM EXCLUDED.santa_id THEN NULL
        ELSE public.santa_game_progress.guessed_at
      END,
      santa_revealed_at = CASE
        WHEN public.santa_game_progress.santa_id IS DISTINCT FROM EXCLUDED.santa_id THEN NULL
        ELSE public.santa_game_progress.santa_revealed_at
      END,
      dare_text = CASE
        WHEN public.santa_game_progress.santa_id IS DISTINCT FROM EXCLUDED.santa_id THEN NULL
        ELSE public.santa_game_progress.dare_text
      END,
      dare_given_at = CASE
        WHEN public.santa_game_progress.santa_id IS DISTINCT FROM EXCLUDED.santa_id THEN NULL
        ELSE public.santa_game_progress.dare_given_at
      END,
      dare_proof_text = CASE
        WHEN public.santa_game_progress.santa_id IS DISTINCT FROM EXCLUDED.santa_id THEN NULL
        ELSE public.santa_game_progress.dare_proof_text
      END,
      dare_proof_url = CASE
        WHEN public.santa_game_progress.santa_id IS DISTINCT FROM EXCLUDED.santa_id THEN NULL
        ELSE public.santa_game_progress.dare_proof_url
      END,
      dare_submitted_at = CASE
        WHEN public.santa_game_progress.santa_id IS DISTINCT FROM EXCLUDED.santa_id THEN NULL
        ELSE public.santa_game_progress.dare_submitted_at
      END,
      dare_status = CASE
        WHEN public.santa_game_progress.santa_id IS DISTINCT FROM EXCLUDED.santa_id THEN 'not_assigned'
        ELSE public.santa_game_progress.dare_status
      END,
      dare_review_note = CASE
        WHEN public.santa_game_progress.santa_id IS DISTINCT FROM EXCLUDED.santa_id THEN NULL
        ELSE public.santa_game_progress.dare_review_note
      END,
      dare_reviewed_by = CASE
        WHEN public.santa_game_progress.santa_id IS DISTINCT FROM EXCLUDED.santa_id THEN NULL
        ELSE public.santa_game_progress.dare_reviewed_by
      END,
      dare_reviewed_at = CASE
        WHEN public.santa_game_progress.santa_id IS DISTINCT FROM EXCLUDED.santa_id THEN NULL
        ELSE public.santa_game_progress.dare_reviewed_at
      END,
      gift_received = CASE
        WHEN public.santa_game_progress.santa_id IS DISTINCT FROM EXCLUDED.santa_id THEN FALSE
        ELSE public.santa_game_progress.gift_received
      END,
      gift_received_at = CASE
        WHEN public.santa_game_progress.santa_id IS DISTINCT FROM EXCLUDED.santa_id THEN NULL
        ELSE public.santa_game_progress.gift_received_at
      END,
      gift_received_note = CASE
        WHEN public.santa_game_progress.santa_id IS DISTINCT FROM EXCLUDED.santa_id THEN NULL
        ELSE public.santa_game_progress.gift_received_note
      END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_game_progress_from_assignment ON public.santa_assignments;
CREATE TRIGGER trg_sync_game_progress_from_assignment
  AFTER INSERT ON public.santa_assignments
  FOR EACH ROW EXECUTE FUNCTION public.sync_game_progress_from_assignment();

INSERT INTO public.santa_game_progress (event_id, santa_id, receiver_id)
SELECT sa.event_id, sa.giver_id, sa.receiver_id
FROM public.santa_assignments sa
ON CONFLICT (event_id, receiver_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 4. TRIGGER: Lock Gift Stage Until Dare Approval (PostgreSQL-enforced)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_gift_stage_until_dare_approved()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_game_stage TEXT;
  v_dare_status TEXT;
BEGIN
  IF current_user IN ('postgres', 'supabase_admin', 'service_role')
     OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.gift_status IS DISTINCT FROM 'planning' THEN
    SELECT e.game_stage, COALESCE(sgp.dare_status, 'not_assigned')
      INTO v_game_stage, v_dare_status
    FROM public.events e
    LEFT JOIN public.santa_game_progress sgp
      ON sgp.event_id = e.id
     AND sgp.santa_id = NEW.santa_id
    WHERE e.id = NEW.event_id;

    IF v_game_stage NOT IN ('SANTA_REVEALED', 'COMPLETED') THEN
      RAISE EXCEPTION 'Gift stage is locked until the Admin reveals all Secret Santas and your Receiver''s Dare is approved.';
    END IF;

    IF v_dare_status <> 'approved' THEN
      RAISE EXCEPTION 'Gift stage remains locked until your Receiver''s Dare is completed and approved by the Admin.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_gift_stage_until_dare_approved ON public.gifts;
CREATE TRIGGER trg_protect_gift_stage_until_dare_approved
  BEFORE UPDATE ON public.gifts
  FOR EACH ROW EXECUTE FUNCTION public.protect_gift_stage_until_dare_approved();

-- ----------------------------------------------------------------------------
-- 5. ALLOCATION & LOCK RPCs (Step 1 & Step 2)
-- ----------------------------------------------------------------------------

-- 5a. Generate (or re-roll before lock) random derangement pairs
CREATE OR REPLACE FUNCTION public.generate_secret_santa_assignments(p_event_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_event RECORD;
  v_participants UUID[];
  v_count INTEGER;
  v_i INTEGER;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only an admin can generate Secret Santa pairs.');
  END IF;

  SELECT * INTO v_event
  FROM public.events
  WHERE id = p_event_id
  FOR UPDATE;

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
      'error', 'Allocation is already locked. Reset allocation before Challenge 1 reveal to regenerate pairs.'
    );
  END IF;

  SELECT ARRAY(
    SELECT ep.user_id
    FROM public.event_participants ep
    WHERE ep.event_id = p_event_id
      AND ep.approval_status = 'approved'
    ORDER BY pg_catalog.gen_random_uuid()
  ) INTO v_participants;

  v_count := COALESCE(pg_catalog.array_length(v_participants, 1), 0);
  IF v_count < 2 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'At least 2 approved participants are required to generate pairs.');
  END IF;

  -- Replace any unlocked draft pairs cleanly
  DELETE FROM public.santa_assignments WHERE event_id = p_event_id;
  DELETE FROM public.gifts WHERE event_id = p_event_id;
  DELETE FROM public.santa_game_progress WHERE event_id = p_event_id;

  FOR v_i IN 1..v_count LOOP
    INSERT INTO public.santa_assignments (event_id, giver_id, receiver_id)
    VALUES (
      p_event_id,
      v_participants[v_i],
      v_participants[(v_i % v_count) + 1]
    );

    INSERT INTO public.gifts (event_id, santa_id, receiver_id, gift_status)
    VALUES (
      p_event_id,
      v_participants[v_i],
      v_participants[(v_i % v_count) + 1],
      'planning'
    )
    ON CONFLICT (event_id, santa_id) DO NOTHING;
  END LOOP;

  UPDATE public.events
  SET event_status = 'allocation',
      registration_open = FALSE,
      allocation_locked = FALSE,
      allocation_locked_at = NULL,
      game_stage = 'PAIRS_GENERATED'
  WHERE id = p_event_id;

  RETURN jsonb_build_object(
    'ok', true,
    'assigned_count', v_count,
    'game_stage', 'PAIRS_GENERATED',
    'message', 'Random Secret Santa pairs generated for ' || v_count || ' approved participants. Review or edit pairs, then confirm and lock allocation to start Challenge 1.'
  );
END;
$$;

-- 5b. Admin manual pair edit/swap (STRICTLY blocked once allocation_locked = TRUE)
CREATE OR REPLACE FUNCTION public.admin_update_assignments(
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
  v_pair_count INTEGER;
  v_distinct_santa_count INTEGER;
  v_distinct_recipient_count INTEGER;
  v_matched_count INTEGER;
  v_self_match_count INTEGER;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin privileges required.');
  END IF;

  SELECT * INTO v_event
  FROM public.events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF v_event.event_status = 'cancelled' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Cannot update assignments for a cancelled event.');
  END IF;

  IF COALESCE(v_event.allocation_locked, FALSE)
     OR v_event.game_stage IN ('ALLOCATION_LOCKED', 'SANTA_REVEALED', 'COMPLETED')
     OR v_event.revealed_at IS NOT NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Allocation is locked because Challenge 1 has started. Reset the game before reveal if you must change pairs.'
    );
  END IF;

  IF p_pairs IS NULL OR pg_catalog.jsonb_typeof(p_pairs) <> 'array' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid assignment payload.');
  END IF;

  CREATE TEMP TABLE _new_santa_pairs (
    santa_id UUID NOT NULL,
    recipient_id UUID NOT NULL
  ) ON COMMIT DROP;

  INSERT INTO _new_santa_pairs (santa_id, recipient_id)
  SELECT
    (elem ->> 'santaId')::UUID,
    (elem ->> 'recipientId')::UUID
  FROM pg_catalog.jsonb_array_elements(p_pairs) AS elem;

  SELECT COUNT(*) INTO v_approved_count
  FROM public.event_participants ep
  WHERE ep.event_id = p_event_id
    AND ep.approval_status = 'approved';

  SELECT
    COUNT(*),
    COUNT(DISTINCT santa_id),
    COUNT(DISTINCT recipient_id),
    COUNT(*) FILTER (WHERE santa_id = recipient_id)
  INTO
    v_pair_count,
    v_distinct_santa_count,
    v_distinct_recipient_count,
    v_self_match_count
  FROM _new_santa_pairs;

  IF v_approved_count < 2 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'At least 2 approved participants are required.');
  END IF;

  IF v_self_match_count > 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Self-assignments are not allowed.');
  END IF;

  IF v_pair_count <> v_approved_count
     OR v_distinct_santa_count <> v_approved_count
     OR v_distinct_recipient_count <> v_approved_count THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Every approved participant must be assigned exactly one Secret Santa and one Receiver.');
  END IF;

  SELECT COUNT(*) INTO v_matched_count
  FROM _new_santa_pairs np
  WHERE EXISTS (
    SELECT 1 FROM public.event_participants ep
    WHERE ep.event_id = p_event_id AND ep.user_id = np.santa_id AND ep.approval_status = 'approved'
  )
  AND EXISTS (
    SELECT 1 FROM public.event_participants ep
    WHERE ep.event_id = p_event_id AND ep.user_id = np.recipient_id AND ep.approval_status = 'approved'
  );

  IF v_matched_count <> v_approved_count THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Assignments contain unapproved or unknown participants.');
  END IF;

  DELETE FROM public.santa_assignments WHERE event_id = p_event_id;

  INSERT INTO public.santa_assignments (event_id, giver_id, receiver_id)
  SELECT p_event_id, np.santa_id, np.recipient_id
  FROM _new_santa_pairs np;

  UPDATE public.gifts g
  SET receiver_id = np.recipient_id
  FROM _new_santa_pairs np
  WHERE g.event_id = p_event_id
    AND g.santa_id = np.santa_id;

  INSERT INTO public.gifts (event_id, santa_id, receiver_id, gift_status)
  SELECT p_event_id, np.santa_id, np.recipient_id, 'planning'
  FROM _new_santa_pairs np
  ON CONFLICT (event_id, santa_id) DO NOTHING;

  RETURN jsonb_build_object(
    'ok', true,
    'updated_count', v_pair_count,
    'message', 'Secret Santa pairs validated and saved for ' || v_pair_count || ' participants.'
  );
END;
$$;

-- 5c. Confirm & Lock Allocation to enable Challenge 1 (Find Your Secret Santa)
CREATE OR REPLACE FUNCTION public.admin_lock_allocation(p_event_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_event RECORD;
  v_approved_count INTEGER;
  v_pair_count INTEGER;
  v_distinct_santa INTEGER;
  v_distinct_recipient INTEGER;
  v_self_matches INTEGER;
  v_now TIMESTAMPTZ := pg_catalog.now();
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin privileges required.');
  END IF;

  SELECT * INTO v_event
  FROM public.events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF v_event.event_status = 'cancelled' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Cannot lock a cancelled event.');
  END IF;

  IF v_event.allocation_locked THEN
    RETURN jsonb_build_object(
      'ok', true,
      'already_locked', true,
      'message', 'Allocation is already locked and Challenge 1 is active.'
    );
  END IF;

  SELECT COUNT(*) INTO v_approved_count
  FROM public.event_participants ep
  WHERE ep.event_id = p_event_id
    AND ep.approval_status = 'approved';

  SELECT
    COUNT(*),
    COUNT(DISTINCT sa.giver_id),
    COUNT(DISTINCT sa.receiver_id),
    COUNT(*) FILTER (WHERE sa.giver_id = sa.receiver_id)
  INTO
    v_pair_count,
    v_distinct_santa,
    v_distinct_recipient,
    v_self_matches
  FROM public.santa_assignments sa
  WHERE sa.event_id = p_event_id;

  IF v_approved_count < 2 OR v_pair_count <> v_approved_count
     OR v_distinct_santa <> v_approved_count
     OR v_distinct_recipient <> v_approved_count
     OR v_self_matches > 0 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Generate valid random pairs for all approved participants before locking allocation.'
    );
  END IF;

  -- Ensure every pair has an initialized progress row
  INSERT INTO public.santa_game_progress (event_id, santa_id, receiver_id)
  SELECT sa.event_id, sa.giver_id, sa.receiver_id
  FROM public.santa_assignments sa
  WHERE sa.event_id = p_event_id
  ON CONFLICT (event_id, receiver_id) DO NOTHING;

  UPDATE public.events
  SET allocation_locked = TRUE,
      allocation_locked_at = v_now,
      registration_open = FALSE,
      event_status = 'active',
      game_stage = 'ALLOCATION_LOCKED'
  WHERE id = p_event_id;

  RETURN jsonb_build_object(
    'ok', true,
    'already_locked', false,
    'allocation_locked_at', v_now,
    'message', 'Allocation locked! Challenge 1 (Find Your Secret Santa) is now live for all approved participants.'
  );
END;
$$;

-- 5d. Explicit Admin Reset Before Reveal (clears Challenge 1 guesses & unlocks pairs)
CREATE OR REPLACE FUNCTION public.admin_reset_allocation_lock(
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
  v_cleared_count INTEGER;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin privileges required.');
  END IF;

  IF NOT COALESCE(p_confirm, FALSE) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Explicit confirmation is required to reset Challenge 1 and unlock pairs.');
  END IF;

  SELECT * INTO v_event
  FROM public.events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF v_event.game_stage IN ('SANTA_REVEALED', 'COMPLETED') OR v_event.revealed_at IS NOT NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Cannot reset pairs after Secret Santas have already been revealed.'
    );
  END IF;

  UPDATE public.santa_game_progress
  SET guessed_santa_id = NULL,
      guess_message = NULL,
      guess_is_correct = NULL,
      guessed_at = NULL
  WHERE event_id = p_event_id
    AND guessed_at IS NOT NULL;

  GET DIAGNOSTICS v_cleared_count = ROW_COUNT;

  UPDATE public.events
  SET allocation_locked = FALSE,
      allocation_locked_at = NULL,
      event_status = 'allocation',
      game_stage = 'PAIRS_GENERATED'
  WHERE id = p_event_id;

  RETURN jsonb_build_object(
    'ok', true,
    'cleared_guesses', v_cleared_count,
    'message', 'Allocation unlocked and ' || v_cleared_count || ' Challenge 1 submission(s) cleared. You can now edit or reshuffle pairs.'
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. PARTICIPANT RECEIVER ACCESS (Only after allocation lock / global reveal)
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_my_assignment(UUID);
CREATE FUNCTION public.get_my_assignment(p_event_id UUID)
RETURNS TABLE (
  receiver_id UUID,
  display_name TEXT,
  avatar_url TEXT,
  department TEXT,
  wishlist TEXT,
  gift_preferences TEXT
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
    p.id AS receiver_id,
    p.display_name,
    p.avatar_url,
    p.department,
    p.wishlist,
    p.gift_preferences
  FROM public.santa_assignments sa
  JOIN public.events e ON e.id = sa.event_id
  JOIN public.profiles p ON p.id = sa.receiver_id
  WHERE sa.event_id = p_event_id
    AND sa.giver_id = auth.uid()
    AND (
      e.allocation_locked = TRUE
      OR e.event_status = ANY (ARRAY['active'::text, 'revealed'::text, 'completed'::text])
    )
  LIMIT 1;
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. ADMIN DIRECT ENROLLMENT & CANDIDATE LIST
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_enroll_participant(
  p_event_id UUID,
  p_user_id UUID,
  p_display_name TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_event RECORD;
  v_ep_id UUID;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin privileges required.');
  END IF;

  SELECT * INTO v_event
  FROM public.events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF COALESCE(v_event.allocation_locked, FALSE)
     OR v_event.event_status IN ('active', 'revealed', 'completed', 'cancelled')
     OR EXISTS (SELECT 1 FROM public.santa_assignments sa WHERE sa.event_id = p_event_id) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Cannot add participants after Secret Santa pairs have been generated.'
    );
  END IF;

  IF p_display_name IS NOT NULL AND char_length(trim(p_display_name)) >= 2 THEN
    UPDATE public.profiles
    SET display_name = trim(p_display_name)
    WHERE id = p_user_id;
  END IF;

  INSERT INTO public.event_participants (
    event_id,
    user_id,
    approval_status,
    approved_at
  )
  VALUES (
    p_event_id,
    p_user_id,
    'approved',
    pg_catalog.now()
  )
  ON CONFLICT ON CONSTRAINT event_participants_event_id_user_id_key DO UPDATE
  SET approval_status = 'approved',
      approved_at = COALESCE(public.event_participants.approved_at, pg_catalog.now())
  RETURNING id INTO v_ep_id;

  RETURN jsonb_build_object('ok', true, 'participant_id', v_ep_id);
END;
$$;

DROP FUNCTION IF EXISTS public.get_event_candidates_for_guess(UUID);
CREATE FUNCTION public.get_event_candidates_for_guess(p_event_id UUID)
RETURNS TABLE (
  user_id UUID,
  display_name TEXT,
  avatar_url TEXT,
  department TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT
    p.id AS user_id,
    p.display_name,
    p.avatar_url,
    p.department
  FROM public.event_participants ep
  JOIN public.profiles p ON p.id = ep.user_id
  WHERE ep.event_id = p_event_id
    AND ep.approval_status = 'approved'
    AND ep.user_id <> auth.uid()
    AND public.is_approved_member(p_event_id)
  ORDER BY p.display_name ASC;
$$;

-- ----------------------------------------------------------------------------
-- 8. CHALLENGE 1: FIND YOUR SECRET SANTA (NO auto-reveal!)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_santa_guess(
  p_event_id UUID,
  p_guessed_santa_id UUID,
  p_guess_message TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_event RECORD;
  v_assignment RECORD;
  v_progress RECORD;
  v_trimmed_msg TEXT := NULLIF(trim(COALESCE(p_guess_message, '')), '');
  v_is_correct BOOLEAN;
  v_now TIMESTAMPTZ := pg_catalog.now();
BEGIN
  IF v_user_id IS NULL OR NOT public.is_approved_member(p_event_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only approved event participants can submit Challenge 1.');
  END IF;

  SELECT * INTO v_event
  FROM public.events
  WHERE id = p_event_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF NOT COALESCE(v_event.allocation_locked, FALSE)
     OR v_event.game_stage <> 'ALLOCATION_LOCKED' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', CASE
        WHEN v_event.game_stage IN ('SANTA_REVEALED', 'COMPLETED') THEN 'Challenge 1 is closed because Secret Santas have already been revealed.'
        ELSE 'Challenge 1 opens once the Admin confirms and locks the Secret Santa allocation.'
      END
    );
  END IF;

  IF p_guessed_santa_id IS NULL OR p_guessed_santa_id = v_user_id THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Select another approved participant as your Secret Santa guess.');
  END IF;

  IF v_trimmed_msg IS NOT NULL AND char_length(v_trimmed_msg) > 1000 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Explanation message must be under 1000 characters.');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.event_participants ep
    WHERE ep.event_id = p_event_id
      AND ep.user_id = p_guessed_santa_id
      AND ep.approval_status = 'approved'
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Selected guess must be an approved participant in this event.');
  END IF;

  SELECT sa.giver_id, sa.receiver_id
  INTO v_assignment
  FROM public.santa_assignments sa
  WHERE sa.event_id = p_event_id
    AND sa.receiver_id = v_user_id
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Secret Santa pairings are not available yet.');
  END IF;

  INSERT INTO public.santa_game_progress (event_id, santa_id, receiver_id)
  VALUES (p_event_id, v_assignment.giver_id, v_user_id)
  ON CONFLICT (event_id, receiver_id) DO NOTHING;

  SELECT * INTO v_progress
  FROM public.santa_game_progress sgp
  WHERE sgp.event_id = p_event_id
    AND sgp.receiver_id = v_user_id
  FOR UPDATE;

  IF v_progress.guessed_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'You have already submitted Challenge 1 (Find Your Secret Santa).');
  END IF;

  v_is_correct := (p_guessed_santa_id = v_assignment.giver_id);

  UPDATE public.santa_game_progress
  SET santa_id = v_assignment.giver_id,
      guessed_santa_id = p_guessed_santa_id,
      guess_message = v_trimmed_msg,
      guess_is_correct = v_is_correct,
      guessed_at = v_now
  WHERE id = v_progress.id;

  -- CRITICAL: Never return santa_id or guess_is_correct before global reveal!
  RETURN jsonb_build_object(
    'ok', true,
    'submitted_at', v_now,
    'message', 'Your Secret Santa guess has been recorded! Your Santa will be revealed when the Admin initiates the official reveal.'
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 9. ADMIN CHALLENGE 1 PROGRESS DASHBOARD & ADMIN-CONTROLLED GLOBAL REVEAL
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.admin_get_challenge1_progress(UUID);
CREATE FUNCTION public.admin_get_challenge1_progress(p_event_id UUID)
RETURNS TABLE (
  user_id UUID,
  display_name TEXT,
  email TEXT,
  department TEXT,
  avatar_url TEXT,
  guess_status TEXT,
  submitted_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  RETURN QUERY
  SELECT
    ep.user_id,
    p.display_name,
    au.email::TEXT AS email,
    p.department,
    p.avatar_url,
    CASE
      WHEN sgp.guessed_at IS NOT NULL THEN 'completed'
      ELSE 'pending'
    END AS guess_status,
    sgp.guessed_at AS submitted_at
  FROM public.event_participants ep
  JOIN public.profiles p ON p.id = ep.user_id
  LEFT JOIN auth.users au ON au.id = ep.user_id
  LEFT JOIN public.santa_game_progress sgp
    ON sgp.event_id = ep.event_id
   AND sgp.receiver_id = ep.user_id
  WHERE ep.event_id = p_event_id
    AND ep.approval_status = 'approved'
  ORDER BY (sgp.guessed_at IS NOT NULL) ASC, p.display_name ASC;
END;
$$;

-- Admin-Controlled Global Reveal (Atomic, Idempotent, 100% Challenge 1 Gate)
CREATE OR REPLACE FUNCTION public.reveal_event_santa(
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
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only an admin can reveal all Secret Santas.');
  END IF;

  SELECT * INTO v_event
  FROM public.events
  WHERE id = p_event_id
  FOR UPDATE;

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

  IF v_approved_count < 2 OR v_completed_count < v_approved_count THEN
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

-- Only expose caller's own Secret Santa identity AFTER Admin global reveal
DROP FUNCTION IF EXISTS public.get_my_santa_identity(UUID);
CREATE FUNCTION public.get_my_santa_identity(p_event_id UUID)
RETURNS TABLE (
  santa_id UUID,
  display_name TEXT,
  avatar_url TEXT,
  department TEXT,
  revealed_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT
    p.id AS santa_id,
    p.display_name,
    p.avatar_url,
    p.department,
    e.revealed_at
  FROM public.santa_assignments sa
  JOIN public.events e ON e.id = sa.event_id
  JOIN public.profiles p ON p.id = sa.giver_id
  WHERE sa.event_id = p_event_id
    AND sa.receiver_id = auth.uid()
    AND e.game_stage IN ('SANTA_REVEALED', 'COMPLETED')
    AND e.event_status = ANY (ARRAY['revealed'::text, 'completed'::text])
    AND e.revealed_at IS NOT NULL
    AND public.is_approved_member(p_event_id)
  LIMIT 1;
$$;

-- ----------------------------------------------------------------------------
-- 10. CHALLENGE 2: GIVE A DARE (Santa -> Receiver -> Admin Review)
-- ----------------------------------------------------------------------------

-- 10a. Santa creates a dare for their Receiver (after SANTA_REVEALED)
CREATE OR REPLACE FUNCTION public.create_santa_dare(
  p_event_id UUID,
  p_dare_text TEXT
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
  v_trimmed TEXT := trim(COALESCE(p_dare_text, ''));
  v_now TIMESTAMPTZ := pg_catalog.now();
BEGIN
  IF v_user_id IS NULL OR NOT public.is_approved_member(p_event_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only approved event participants can create a dare.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id;
  IF NOT FOUND OR v_event.game_stage NOT IN ('SANTA_REVEALED', 'COMPLETED') OR v_event.revealed_at IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Challenge 2 (Give a Dare) unlocks only after the Admin reveals all Secret Santas.');
  END IF;

  IF char_length(v_trimmed) < 3 OR char_length(v_trimmed) > 600 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Dare must be between 3 and 600 characters.');
  END IF;

  SELECT * INTO v_progress
  FROM public.santa_game_progress sgp
  WHERE sgp.event_id = p_event_id
    AND sgp.santa_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Secret Santa assignment not found.');
  END IF;

  IF v_progress.dare_status NOT IN ('not_assigned', 'rejected') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'You have already sent a dare to your Receiver.');
  END IF;

  UPDATE public.santa_game_progress
  SET dare_text = v_trimmed,
      dare_given_at = v_now,
      dare_proof_text = NULL,
      dare_proof_url = NULL,
      dare_submitted_at = NULL,
      dare_status = 'assigned',
      dare_review_note = NULL,
      dare_reviewed_by = NULL,
      dare_reviewed_at = NULL
  WHERE id = v_progress.id;

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Dare sent to your Receiver! They have been notified to complete it.'
  );
END;
$$;

-- 10b. Receiver completes the dare and submits proof or confirmation
CREATE OR REPLACE FUNCTION public.submit_dare_proof(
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
  v_trimmed_proof TEXT := trim(COALESCE(p_proof_text, ''));
  v_trimmed_url TEXT := NULLIF(trim(COALESCE(p_proof_url, '')), '');
  v_now TIMESTAMPTZ := pg_catalog.now();
BEGIN
  IF v_user_id IS NULL OR NOT public.is_approved_member(p_event_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only approved event participants can submit dare proof.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id;
  IF NOT FOUND OR v_event.game_stage NOT IN ('SANTA_REVEALED', 'COMPLETED') OR v_event.revealed_at IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Challenge 2 unlocks only after the Admin reveals all Secret Santas.');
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

  IF v_progress.dare_status = 'approved' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Your Dare has already been approved by the Admin.');
  END IF;

  IF v_progress.dare_status = 'submitted' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Your Dare submission is already awaiting Admin review.');
  END IF;

  UPDATE public.santa_game_progress
  SET dare_proof_text = v_trimmed_proof,
      dare_proof_url = v_trimmed_url,
      dare_submitted_at = v_now,
      dare_status = 'submitted',
      dare_review_note = NULL,
      dare_reviewed_by = NULL,
      dare_reviewed_at = NULL
  WHERE id = v_progress.id;

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Dare proof submitted! Awaiting Admin approval before the Gift stage unlocks.'
  );
END;
$$;

-- 10c. Admin reviews Receiver's dare submission (Approve or Reject)
CREATE OR REPLACE FUNCTION public.admin_review_dare(
  p_event_id UUID,
  p_receiver_id UUID,
  p_decision TEXT,
  p_review_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_progress RECORD;
  v_note TEXT := NULLIF(trim(COALESCE(p_review_note, '')), '');
  v_now TIMESTAMPTZ := pg_catalog.now();
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin privileges required.');
  END IF;

  IF p_decision NOT IN ('approved', 'rejected') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Decision must be approved or rejected.');
  END IF;

  SELECT * INTO v_progress
  FROM public.santa_game_progress sgp
  WHERE sgp.event_id = p_event_id
    AND sgp.receiver_id = p_receiver_id
  FOR UPDATE;

  IF NOT FOUND OR v_progress.dare_status <> 'submitted' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'No submitted dare awaiting review for this participant.');
  END IF;

  UPDATE public.santa_game_progress
  SET dare_status = p_decision,
      dare_review_note = v_note,
      dare_reviewed_by = auth.uid(),
      dare_reviewed_at = v_now
  WHERE id = v_progress.id;

  RETURN jsonb_build_object(
    'ok', true,
    'decision', p_decision,
    'message', CASE
      WHEN p_decision = 'approved' THEN 'Dare approved! The Gift Delivery stage is now unlocked for this pair.'
      ELSE 'Dare submission rejected. The Receiver can submit updated proof.'
    END
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 11. GIFT RECEIVED CONFIRMATION (Requires Dare Approved + Gift Delivered)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mark_gift_received(
  p_event_id UUID,
  p_gift_received_note TEXT DEFAULT NULL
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
  v_gift_status TEXT;
  v_note TEXT := NULLIF(trim(COALESCE(p_gift_received_note, '')), '');
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_total_pairs INTEGER;
  v_received_pairs INTEGER;
BEGIN
  IF v_user_id IS NULL OR NOT public.is_approved_member(p_event_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only approved event participants can confirm gift receipt.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND OR v_event.game_stage NOT IN ('SANTA_REVEALED', 'COMPLETED') OR v_event.revealed_at IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Gift confirmation is available after Secret Santas are revealed.');
  END IF;

  SELECT * INTO v_progress
  FROM public.santa_game_progress sgp
  WHERE sgp.event_id = p_event_id
    AND sgp.receiver_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND OR v_progress.dare_status <> 'approved' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Your Dare must be completed and approved by the Admin before the gift stage unlocks.'
    );
  END IF;

  SELECT g.gift_status INTO v_gift_status
  FROM public.gifts g
  WHERE g.event_id = p_event_id
    AND g.santa_id = v_progress.santa_id;

  IF COALESCE(v_gift_status, 'planning') <> 'delivered' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'You can confirm receipt only after your Secret Santa marks the gift as Delivered.'
    );
  END IF;

  IF v_progress.gift_received THEN
    RETURN jsonb_build_object('ok', true, 'message', 'Gift receipt already confirmed.');
  END IF;

  UPDATE public.santa_game_progress
  SET gift_received = TRUE,
      gift_received_at = v_now,
      gift_received_note = v_note
  WHERE id = v_progress.id;

  SELECT COUNT(*), COUNT(*) FILTER (WHERE sgp.gift_received = TRUE)
  INTO v_total_pairs, v_received_pairs
  FROM public.santa_game_progress sgp
  WHERE sgp.event_id = p_event_id;

  IF v_total_pairs > 0 AND v_received_pairs = v_total_pairs THEN
    UPDATE public.events
    SET game_stage = 'COMPLETED'
    WHERE id = p_event_id;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'gift_received_at', v_now,
    'message', 'Gift receipt confirmed! The Admin dashboard has been updated.'
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 12. QUERY RPCs (Receiver, Santa Duty, Shared Board, Admin Monitor)
-- ----------------------------------------------------------------------------

-- Receiver-side state (strictly hides Santa identity & guess_is_correct before SANTA_REVEALED)
DROP FUNCTION IF EXISTS public.get_my_receiver_game_state(UUID);
CREATE FUNCTION public.get_my_receiver_game_state(p_event_id UUID)
RETURNS TABLE (
  has_assignment BOOLEAN,
  allocation_locked BOOLEAN,
  game_stage TEXT,
  santa_revealed BOOLEAN,
  santa_id UUID,
  santa_name TEXT,
  santa_avatar_url TEXT,
  santa_department TEXT,
  santa_revealed_at TIMESTAMPTZ,
  guessed_santa_id UUID,
  guessed_santa_name TEXT,
  guess_message TEXT,
  guess_is_correct BOOLEAN,
  guessed_at TIMESTAMPTZ,
  dare_text TEXT,
  dare_given_at TIMESTAMPTZ,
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
    CASE
      WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') AND e.revealed_at IS NOT NULL
      THEN sp.id ELSE NULL
    END AS santa_id,
    CASE
      WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') AND e.revealed_at IS NOT NULL
      THEN sp.display_name ELSE NULL
    END AS santa_name,
    CASE
      WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') AND e.revealed_at IS NOT NULL
      THEN sp.avatar_url ELSE NULL
    END AS santa_avatar_url,
    CASE
      WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') AND e.revealed_at IS NOT NULL
      THEN sp.department ELSE NULL
    END AS santa_department,
    CASE
      WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') AND e.revealed_at IS NOT NULL
      THEN e.revealed_at ELSE NULL
    END AS santa_revealed_at,
    sgp.guessed_santa_id,
    gp.display_name AS guessed_santa_name,
    sgp.guess_message,
    CASE
      WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') AND e.revealed_at IS NOT NULL
      THEN sgp.guess_is_correct ELSE NULL
    END AS guess_is_correct,
    sgp.guessed_at,
    CASE
      WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') AND e.revealed_at IS NOT NULL
      THEN sgp.dare_text ELSE NULL
    END AS dare_text,
    sgp.dare_given_at,
    sgp.dare_proof_text,
    sgp.dare_proof_url,
    sgp.dare_submitted_at,
    COALESCE(sgp.dare_status, 'not_assigned') AS dare_status,
    sgp.dare_review_note,
    sgp.dare_reviewed_at,
    CASE
      WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') AND COALESCE(sgp.dare_status, 'not_assigned') = 'approved'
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

-- Santa-duty side state (for their assigned Receiver)
DROP FUNCTION IF EXISTS public.get_my_santa_duty_state(UUID);
CREATE FUNCTION public.get_my_santa_duty_state(p_event_id UUID)
RETURNS TABLE (
  receiver_id UUID,
  receiver_name TEXT,
  receiver_avatar_url TEXT,
  receiver_department TEXT,
  game_stage TEXT,
  guessed_santa_name TEXT,
  guess_message TEXT,
  guess_is_correct BOOLEAN,
  guessed_at TIMESTAMPTZ,
  santa_revealed_at TIMESTAMPTZ,
  dare_text TEXT,
  dare_given_at TIMESTAMPTZ,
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
    sa.receiver_id,
    rp.display_name AS receiver_name,
    rp.avatar_url AS receiver_avatar_url,
    rp.department AS receiver_department,
    e.game_stage,
    CASE
      WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') THEN gp.display_name ELSE NULL
    END AS guessed_santa_name,
    CASE
      WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') THEN sgp.guess_message ELSE NULL
    END AS guess_message,
    CASE
      WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') THEN sgp.guess_is_correct ELSE NULL
    END AS guess_is_correct,
    sgp.guessed_at,
    sgp.santa_revealed_at,
    sgp.dare_text,
    sgp.dare_given_at,
    sgp.dare_proof_text,
    sgp.dare_proof_url,
    sgp.dare_submitted_at,
    COALESCE(sgp.dare_status, 'not_assigned') AS dare_status,
    sgp.dare_review_note,
    sgp.dare_reviewed_at,
    COALESCE(g.gift_status, 'planning') AS gift_status,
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

-- Shared Gift Received status board (never exposes santa_id)
DROP FUNCTION IF EXISTS public.get_event_gift_received_board(UUID);
CREATE FUNCTION public.get_event_gift_received_board(p_event_id UUID)
RETURNS TABLE (
  user_id UUID,
  display_name TEXT,
  avatar_url TEXT,
  department TEXT,
  guessed_at TIMESTAMPTZ,
  santa_revealed BOOLEAN,
  dare_status TEXT,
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
  IF auth.uid() IS NULL OR (NOT public.is_admin() AND NOT public.is_approved_member(p_event_id)) THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    ep.user_id,
    p.display_name,
    p.avatar_url,
    p.department,
    sgp.guessed_at,
    (e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') AND e.revealed_at IS NOT NULL) AS santa_revealed,
    COALESCE(sgp.dare_status, 'not_assigned') AS dare_status,
    COALESCE(sgp.gift_received, FALSE) AS gift_received,
    sgp.gift_received_at,
    sgp.gift_received_note
  FROM public.event_participants ep
  JOIN public.events e ON e.id = ep.event_id
  JOIN public.profiles p ON p.id = ep.user_id
  LEFT JOIN public.santa_game_progress sgp
    ON sgp.event_id = ep.event_id
   AND sgp.receiver_id = ep.user_id
  WHERE ep.event_id = p_event_id
    AND ep.approval_status = 'approved'
  ORDER BY COALESCE(sgp.gift_received, FALSE) DESC,
           sgp.gift_received_at DESC NULLS LAST,
           p.display_name ASC;
END;
$$;

-- Admin full pair + game flow monitor
DROP FUNCTION IF EXISTS public.admin_get_game_flow(UUID);
CREATE FUNCTION public.admin_get_game_flow(p_event_id UUID)
RETURNS TABLE (
  assignment_id UUID,
  santa_id UUID,
  santa_name TEXT,
  santa_email TEXT,
  santa_department TEXT,
  santa_avatar_url TEXT,
  recipient_id UUID,
  recipient_name TEXT,
  recipient_email TEXT,
  recipient_department TEXT,
  recipient_avatar_url TEXT,
  guessed_santa_name TEXT,
  guess_message TEXT,
  guess_is_correct BOOLEAN,
  guessed_at TIMESTAMPTZ,
  santa_revealed_at TIMESTAMPTZ,
  dare_text TEXT,
  dare_given_at TIMESTAMPTZ,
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
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  RETURN QUERY
  SELECT
    sa.id AS assignment_id,
    sa.giver_id AS santa_id,
    s.display_name AS santa_name,
    su.email::TEXT AS santa_email,
    s.department AS santa_department,
    s.avatar_url AS santa_avatar_url,
    sa.receiver_id AS recipient_id,
    r.display_name AS recipient_name,
    ru.email::TEXT AS recipient_email,
    r.department AS recipient_department,
    r.avatar_url AS recipient_avatar_url,
    gp.display_name AS guessed_santa_name,
    sgp.guess_message,
    sgp.guess_is_correct,
    sgp.guessed_at,
    sgp.santa_revealed_at,
    sgp.dare_text,
    sgp.dare_given_at,
    sgp.dare_proof_text,
    sgp.dare_proof_url,
    sgp.dare_submitted_at,
    COALESCE(sgp.dare_status, 'not_assigned') AS dare_status,
    sgp.dare_review_note,
    sgp.dare_reviewed_at,
    COALESCE(g.gift_status, 'planning') AS gift_status,
    COALESCE(sgp.gift_received, FALSE) AS gift_received,
    sgp.gift_received_at,
    sgp.gift_received_note
  FROM public.santa_assignments sa
  JOIN public.profiles s ON s.id = sa.giver_id
  JOIN public.profiles r ON r.id = sa.receiver_id
  LEFT JOIN auth.users su ON su.id = sa.giver_id
  LEFT JOIN auth.users ru ON ru.id = sa.receiver_id
  LEFT JOIN public.santa_game_progress sgp
    ON sgp.event_id = sa.event_id
   AND sgp.receiver_id = sa.receiver_id
  LEFT JOIN public.profiles gp ON gp.id = sgp.guessed_santa_id
  LEFT JOIN public.gifts g
    ON g.event_id = sa.event_id
   AND g.santa_id = sa.giver_id
  WHERE sa.event_id = p_event_id
  ORDER BY s.display_name ASC;
END;
$$;

-- Also update santa_messages policy so thank-you notes require global SANTA_REVEALED
DROP POLICY IF EXISTS "Santa sends message to assigned receiver" ON public.santa_messages;
CREATE POLICY "Santa sends message to assigned receiver"
  ON public.santa_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    sender_id = (SELECT auth.uid())
    AND (SELECT public.is_approved_member(santa_messages.event_id))
    AND (
      EXISTS (
        SELECT 1
        FROM public.santa_assignments a
        JOIN public.events e ON e.id = a.event_id
        WHERE a.event_id = santa_messages.event_id
          AND (e.allocation_locked = TRUE OR e.event_status IN ('active', 'revealed', 'completed'))
          AND a.giver_id = santa_messages.sender_id
          AND a.receiver_id = santa_messages.receiver_id
      )
      OR EXISTS (
        SELECT 1
        FROM public.santa_assignments a
        JOIN public.events e ON e.id = a.event_id
        WHERE a.event_id = santa_messages.event_id
          AND e.game_stage IN ('SANTA_REVEALED', 'COMPLETED')
          AND e.event_status = ANY (ARRAY['revealed'::text, 'completed'::text])
          AND e.revealed_at IS NOT NULL
          AND a.receiver_id = santa_messages.sender_id
          AND a.giver_id = santa_messages.receiver_id
      )
    )
  );

-- ----------------------------------------------------------------------------
-- 13. EXPLICIT FUNCTION EXECUTE PERMISSIONS
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.sync_game_progress_from_assignment() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.protect_gift_stage_until_dare_approved() FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.generate_secret_santa_assignments(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.generate_secret_santa_assignments(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_update_assignments(UUID, JSONB) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_update_assignments(UUID, JSONB) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_lock_allocation(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_lock_allocation(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_reset_allocation_lock(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_reset_allocation_lock(UUID, BOOLEAN) TO authenticated;

REVOKE ALL ON FUNCTION public.get_my_assignment(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_assignment(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_enroll_participant(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_enroll_participant(UUID, UUID, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.get_event_candidates_for_guess(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_event_candidates_for_guess(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.submit_santa_guess(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submit_santa_guess(UUID, UUID, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_get_challenge1_progress(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_get_challenge1_progress(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.reveal_event_santa(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reveal_event_santa(UUID, BOOLEAN) TO authenticated;

REVOKE ALL ON FUNCTION public.get_my_santa_identity(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_santa_identity(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.create_santa_dare(UUID, TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_santa_dare(UUID, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.submit_dare_proof(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submit_dare_proof(UUID, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_review_dare(UUID, UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_review_dare(UUID, UUID, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.mark_gift_received(UUID, TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mark_gift_received(UUID, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.get_my_receiver_game_state(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_receiver_game_state(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.get_my_santa_duty_state(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_santa_duty_state(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.get_event_gift_received_board(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_event_gift_received_board(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_get_game_flow(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_get_game_flow(UUID) TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
