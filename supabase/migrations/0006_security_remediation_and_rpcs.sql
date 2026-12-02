-- ============================================================================
-- Secret Santa 2026 - Security Remediation, RLS Fixes & Missing RPCs
-- ============================================================================
-- Targets the EXISTING 9-table public schema without dropping/recreating tables
-- or inserting any events/challenges data.
--
-- IMPORTANT: Review this file completely before executing in Supabase SQL Editor.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ADDITIVE SCHEMA ALIGNMENT (Non-destructive; keeps events/challenges empty)
-- ----------------------------------------------------------------------------

-- Required by ProfileForm and My Secret Receiver wishlist/team cards
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS department TEXT DEFAULT 'Engineering',
  ADD COLUMN IF NOT EXISTS wishlist TEXT,
  ADD COLUMN IF NOT EXISTS gift_preferences TEXT;

-- Align default budget to ₹300–₹500 for future events created via /admin/events
ALTER TABLE public.events
  ALTER COLUMN gift_budget_min SET DEFAULT 300,
  ALTER COLUMN gift_budget_max SET DEFAULT 500;

-- ----------------------------------------------------------------------------
-- 2. LEAST-PRIVILEGE GRANTS (Revoke excessive privileges; scope service_role)
-- ----------------------------------------------------------------------------

REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE TRUNCATE ON ALL TABLES IN SCHEMA public FROM service_role;

-- service_role only needs read access to events for /api/cron/reveal discovery;
-- the reveal mutation itself executes inside reveal_event_santa() SECURITY DEFINER.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM service_role;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON public.events TO service_role;

-- Authenticated table privileges (row access enforced by RLS + triggers)
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (display_name, avatar_url, department, wishlist, gift_preferences)
  ON public.profiles TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.events TO authenticated;
GRANT SELECT ON public.invitation_codes TO authenticated;
GRANT SELECT ON public.event_participants TO authenticated;
GRANT SELECT ON public.santa_assignments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.challenges TO authenticated;
GRANT SELECT, INSERT ON public.challenge_submissions TO authenticated;
GRANT UPDATE (status, points_awarded, reviewed_at)
  ON public.challenge_submissions TO authenticated;
GRANT SELECT, INSERT ON public.gifts TO authenticated;
GRANT UPDATE (gift_description, gift_status, purchased_at, delivered_at)
  ON public.gifts TO authenticated;
GRANT SELECT, INSERT ON public.santa_messages TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. SECURITY TRIGGERS (Role escalation guard, submission integrity, challenges)
-- ----------------------------------------------------------------------------

-- Generic updated_at helper (used on profiles)
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path TO ''
AS $$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- SECURITY INVOKER so current_user reflects the actual caller ('authenticated' vs 'postgres')
CREATE OR REPLACE FUNCTION public.protect_profile_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF current_user NOT IN ('postgres', 'supabase_admin', 'service_role') THEN
      RAISE EXCEPTION 'Role modification is restricted to server-side administration.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_role ON public.profiles;
CREATE TRIGGER trg_protect_profile_role
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_role();

-- Enforce participant challenge submissions start as 'submitted' with 0 points,
-- and only admins can approve/reject/award points.
CREATE OR REPLACE FUNCTION public.protect_challenge_submission_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $$
BEGIN
  IF current_user IN ('postgres', 'supabase_admin', 'service_role')
     OR public.is_admin() THEN
    IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
      NEW.reviewed_at := pg_catalog.now();
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.status := 'submitted';
    NEW.points_awarded := 0;
    NEW.reviewed_at := NULL;
    NEW.submitted_at := pg_catalog.now();
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Only admins can review or update challenge submissions.';
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_challenge_submission_fields ON public.challenge_submissions;
CREATE TRIGGER trg_protect_challenge_submission_fields
  BEFORE INSERT OR UPDATE ON public.challenge_submissions
  FOR EACH ROW EXECUTE FUNCTION public.protect_challenge_submission_fields();

-- Auto-seed the 5 default daily challenges whenever an admin creates a new event
CREATE OR REPLACE FUNCTION public.seed_default_challenges()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  INSERT INTO public.challenges (event_id, day_number, title, description, points, is_active)
  VALUES
    (
      NEW.id,
      1,
      'Day 1: Anonymous Welcome Note',
      'Send a warm, festive anonymous welcome message to your Secret Receiver without giving away your identity!',
      20,
      TRUE
    ),
    (
      NEW.id,
      2,
      'Day 2: Dev Team Compliment',
      'Send one genuine compliment to your assigned receiver about their code, teamwork, or personality this year.',
      25,
      TRUE
    ),
    (
      NEW.id,
      3,
      'Day 3: Mystery Identity Clue',
      'Share a fun, clever mystery clue about who you are (without making it too obvious!).',
      25,
      TRUE
    ),
    (
      NEW.id,
      4,
      'Day 4: Prepare Your Christmas Gift',
      'Pick and wrap a thoughtful gift within ₹300–₹500 and update your gift status to Wrapped.',
      30,
      TRUE
    ),
    (
      NEW.id,
      5,
      'Day 5: Gift Exchange & Santa Guess',
      'Mark your gift as Delivered and celebrate the big Secret Santa reveal!',
      50,
      TRUE
    )
  ON CONFLICT (event_id, day_number) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_seed_default_challenges ON public.events;
CREATE TRIGGER trg_seed_default_challenges
  AFTER INSERT ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.seed_default_challenges();

-- ----------------------------------------------------------------------------
-- 4. FIX INSECURE RLS POLICIES
-- ----------------------------------------------------------------------------

-- 4a. events: authenticated users can view non-cancelled events so /join-event works
DROP POLICY IF EXISTS "Approved members and admins view events" ON public.events;
DROP POLICY IF EXISTS "Authenticated users view active events" ON public.events;
CREATE POLICY "Authenticated users view active events"
  ON public.events FOR SELECT
  TO authenticated
  USING (
    (SELECT public.is_admin())
    OR (event_status = ANY (ARRAY['registration'::text, 'allocation'::text, 'active'::text, 'revealed'::text, 'completed'::text]))
  );

-- 4b. invitation_codes: admins can view code metadata; participants redeem via RPC only
DROP POLICY IF EXISTS "Admins view invitation codes" ON public.invitation_codes;
CREATE POLICY "Admins view invitation codes"
  ON public.invitation_codes FOR SELECT
  TO authenticated
  USING ((SELECT public.is_admin()));

-- 4c. challenges: hide inactive challenges from non-admin participants
DROP POLICY IF EXISTS "Members view challenges" ON public.challenges;
CREATE POLICY "Members view challenges"
  ON public.challenges FOR SELECT
  TO authenticated
  USING (
    (SELECT public.is_admin())
    OR (is_active = TRUE AND (SELECT public.is_approved_member(challenges.event_id)))
  );

-- 4d. gifts: fix self-referencing join bug (a.event_id = a.event_id / a.receiver_id = a.receiver_id)
-- and prevent receivers/admins from reading private gift descriptions.
DROP POLICY IF EXISTS "Santa creates own gift record" ON public.gifts;
DROP POLICY IF EXISTS "Santa updates own gift progress" ON public.gifts;
DROP POLICY IF EXISTS "Santa views own gift record" ON public.gifts;

CREATE POLICY "Santa views own gift record"
  ON public.gifts FOR SELECT
  TO authenticated
  USING (santa_id = (SELECT auth.uid()));

CREATE POLICY "Santa creates own gift record"
  ON public.gifts FOR INSERT
  TO authenticated
  WITH CHECK (
    santa_id = (SELECT auth.uid())
    AND (SELECT public.is_approved_member(gifts.event_id))
    AND EXISTS (
      SELECT 1
      FROM public.santa_assignments a
      WHERE a.event_id = gifts.event_id
        AND a.giver_id = gifts.santa_id
        AND a.receiver_id = gifts.receiver_id
    )
  );

CREATE POLICY "Santa updates own gift progress"
  ON public.gifts FOR UPDATE
  TO authenticated
  USING (
    santa_id = (SELECT auth.uid())
    AND (SELECT public.is_approved_member(gifts.event_id))
  )
  WITH CHECK (
    santa_id = (SELECT auth.uid())
    AND (SELECT public.is_approved_member(gifts.event_id))
    AND EXISTS (
      SELECT 1
      FROM public.santa_assignments a
      WHERE a.event_id = gifts.event_id
        AND a.giver_id = gifts.santa_id
        AND a.receiver_id = gifts.receiver_id
    )
  );

-- 4e. santa_messages: prevent receiver_id from querying sender_id via direct SELECT,
-- and fix self-referencing join bug in INSERT policy.
DROP POLICY IF EXISTS "Message sender and receiver can view" ON public.santa_messages;
DROP POLICY IF EXISTS "Santa sends message to assigned receiver" ON public.santa_messages;

CREATE POLICY "Message sender views own sent messages"
  ON public.santa_messages FOR SELECT
  TO authenticated
  USING (sender_id = (SELECT auth.uid()));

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
        WHERE a.event_id = santa_messages.event_id
          AND a.giver_id = santa_messages.sender_id
          AND a.receiver_id = santa_messages.receiver_id
      )
      OR EXISTS (
        SELECT 1
        FROM public.santa_assignments a
        JOIN public.events e ON e.id = a.event_id
        WHERE a.event_id = santa_messages.event_id
          AND e.event_status = ANY (ARRAY['revealed'::text, 'completed'::text])
          AND e.revealed_at IS NOT NULL
          AND a.receiver_id = santa_messages.sender_id
          AND a.giver_id = santa_messages.receiver_id
      )
    )
  );

-- ----------------------------------------------------------------------------
-- 5. SECURITY DEFINER RPCs (All SET search_path TO '' + explicit EXECUTE grants)
-- ----------------------------------------------------------------------------

-- 5a. Admin updates participant approval_status safely
CREATE OR REPLACE FUNCTION public.admin_update_participant_status(
  p_participant_id UUID,
  p_status TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_ep RECORD;
  v_event_status TEXT;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin privileges required.');
  END IF;

  IF p_status NOT IN ('approved', 'rejected') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid approval status.');
  END IF;

  SELECT * INTO v_ep
  FROM public.event_participants
  WHERE id = p_participant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Participant record not found.');
  END IF;

  SELECT e.event_status INTO v_event_status
  FROM public.events e
  WHERE e.id = v_ep.event_id;

  IF v_event_status IN ('active', 'revealed', 'completed')
     OR EXISTS (SELECT 1 FROM public.santa_assignments sa WHERE sa.event_id = v_ep.event_id) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Cannot modify participant approvals after assignments are generated.'
    );
  END IF;

  UPDATE public.event_participants
  SET approval_status = p_status,
      approved_at = CASE
        WHEN p_status = 'approved' THEN pg_catalog.now()
        ELSE NULL
      END
  WHERE id = p_participant_id;

  RETURN jsonb_build_object('ok', true, 'status', p_status);
END;
$$;

-- 5b. Admin toggles invitation code active state
CREATE OR REPLACE FUNCTION public.admin_toggle_invitation_code(
  p_code_id UUID,
  p_is_active BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin privileges required.');
  END IF;

  UPDATE public.invitation_codes
  SET is_active = COALESCE(p_is_active, FALSE)
  WHERE id = p_code_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invitation code not found.');
  END IF;

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 5c. Admin lists invitation code metadata without exposing code_hash
CREATE OR REPLACE FUNCTION public.admin_get_invitation_codes(p_event_id UUID)
RETURNS TABLE (
  id UUID,
  event_id UUID,
  max_uses INTEGER,
  used_count INTEGER,
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN,
  created_at TIMESTAMPTZ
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
    ic.id,
    ic.event_id,
    ic.max_uses,
    ic.used_count,
    ic.expires_at,
    ic.is_active,
    ic.created_at
  FROM public.invitation_codes ic
  WHERE ic.event_id = p_event_id
  ORDER BY ic.created_at DESC;
END;
$$;

-- 5d. Admin lists participants with profile summary & earned challenge points
CREATE OR REPLACE FUNCTION public.admin_get_participants(p_event_id UUID)
RETURNS TABLE (
  id UUID,
  event_id UUID,
  user_id UUID,
  approval_status TEXT,
  joined_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  display_name TEXT,
  avatar_url TEXT,
  department TEXT,
  total_points BIGINT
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
    ep.id,
    ep.event_id,
    ep.user_id,
    ep.approval_status,
    ep.joined_at,
    ep.approved_at,
    p.display_name,
    p.avatar_url,
    p.department,
    COALESCE((
      SELECT SUM(cs.points_awarded)::BIGINT
      FROM public.challenge_submissions cs
      JOIN public.challenges ch ON ch.id = cs.challenge_id
      WHERE ch.event_id = ep.event_id
        AND cs.user_id = ep.user_id
        AND cs.status = 'approved'
    ), 0::BIGINT) AS total_points
  FROM public.event_participants ep
  JOIN public.profiles p ON p.id = ep.user_id
  WHERE ep.event_id = p_event_id
  ORDER BY ep.joined_at DESC;
END;
$$;

-- 5e. Admin lists challenge submissions for review
CREATE OR REPLACE FUNCTION public.admin_get_challenge_submissions(p_event_id UUID)
RETURNS TABLE (
  id UUID,
  challenge_id UUID,
  user_id UUID,
  display_name TEXT,
  day_number INTEGER,
  challenge_title TEXT,
  challenge_points INTEGER,
  submission_text TEXT,
  submission_url TEXT,
  status TEXT,
  points_awarded INTEGER,
  submitted_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ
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
    cs.id,
    cs.challenge_id,
    cs.user_id,
    p.display_name,
    ch.day_number,
    ch.title AS challenge_title,
    ch.points AS challenge_points,
    cs.submission_text,
    cs.submission_url,
    cs.status,
    cs.points_awarded,
    cs.submitted_at,
    cs.reviewed_at
  FROM public.challenge_submissions cs
  JOIN public.challenges ch ON ch.id = cs.challenge_id
  JOIN public.profiles p ON p.id = cs.user_id
  WHERE ch.event_id = p_event_id
  ORDER BY cs.submitted_at DESC;
END;
$$;

-- 5f. Atomic Secret Santa allocation (single Hamiltonian cycle; zero row leakage)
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
    RETURN jsonb_build_object('ok', false, 'error', 'Only an admin can generate Secret Santa assignments.');
  END IF;

  SELECT * INTO v_event
  FROM public.events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF v_event.event_status IN ('active', 'revealed', 'completed', 'cancelled')
     OR EXISTS (SELECT 1 FROM public.santa_assignments sa WHERE sa.event_id = p_event_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Assignments have already been generated or event is closed.');
  END IF;

  IF v_event.registration_open THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Close registration before generating assignments.');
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
    RETURN jsonb_build_object('ok', false, 'error', 'At least 2 approved participants are required for allocation.');
  END IF;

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
  SET event_status = 'active',
      registration_open = FALSE
  WHERE id = p_event_id;

  RETURN jsonb_build_object(
    'ok', true,
    'assigned_count', v_count,
    'message', 'Secret Santa assignments generated atomically for ' || v_count || ' approved participants.'
  );
END;
$$;

-- 5g. Approved Santa fetches ONLY their own assigned Secret Receiver profile
CREATE OR REPLACE FUNCTION public.get_my_assignment(p_event_id UUID)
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
  JOIN public.profiles p ON p.id = sa.receiver_id
  WHERE sa.event_id = p_event_id
    AND sa.giver_id = auth.uid()
  LIMIT 1;
END;
$$;

-- 5h. Approved receiver reads incoming anonymous messages WITHOUT sender_id
CREATE OR REPLACE FUNCTION public.get_received_santa_messages(p_event_id UUID)
RETURNS TABLE (
  id UUID,
  event_id UUID,
  message TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT sm.id, sm.event_id, sm.message, sm.created_at
  FROM public.santa_messages sm
  WHERE sm.event_id = p_event_id
    AND sm.receiver_id = auth.uid()
    AND public.is_approved_member(p_event_id)
  ORDER BY sm.created_at DESC;
$$;

-- 5i. Participant approved challenge points for an event
CREATE OR REPLACE FUNCTION public.get_my_participant_points(p_event_id UUID)
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT COALESCE(SUM(cs.points_awarded), 0)::INTEGER
  FROM public.challenge_submissions cs
  JOIN public.challenges ch ON ch.id = cs.challenge_id
  WHERE ch.event_id = p_event_id
    AND cs.user_id = auth.uid()
    AND cs.status = 'approved'
    AND public.is_approved_member(p_event_id);
$$;

-- 5j. Idempotent reveal RPC (callable by service_role cron or admin backup trigger)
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
  v_assignment_count INTEGER;
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_is_service_role BOOLEAN := (
    current_user = 'service_role'
    OR pg_catalog.current_setting('request.jwt.claim.role', true) = 'service_role'
  );
BEGIN
  IF NOT v_is_service_role AND (auth.uid() IS NULL OR NOT public.is_admin()) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Unauthorized reveal invocation.');
  END IF;

  SELECT * INTO v_event
  FROM public.events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF v_event.event_status IN ('revealed', 'completed') OR v_event.revealed_at IS NOT NULL THEN
    RETURN jsonb_build_object(
      'ok', true,
      'already_revealed', true,
      'revealed_at', v_event.revealed_at
    );
  END IF;

  IF v_event.event_status = 'cancelled' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Cannot reveal a cancelled event.');
  END IF;

  SELECT COUNT(*) INTO v_assignment_count
  FROM public.santa_assignments sa
  WHERE sa.event_id = p_event_id;

  IF v_assignment_count < 2 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Valid Secret Santa assignments do not exist yet.');
  END IF;

  IF NOT COALESCE(p_force, FALSE) AND (v_event.reveal_at IS NULL OR v_now < v_event.reveal_at) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'not_yet_due', true,
      'reveal_at', v_event.reveal_at
    );
  END IF;

  UPDATE public.events
  SET event_status = 'revealed',
      revealed_at = v_now,
      registration_open = FALSE
  WHERE id = p_event_id;

  RETURN jsonb_build_object(
    'ok', true,
    'already_revealed', false,
    'revealed_at', v_now,
    'assignment_count', v_assignment_count
  );
END;
$$;

-- 5k. Participant fetches ONLY their own Secret Santa identity AFTER reveal
CREATE OR REPLACE FUNCTION public.get_my_santa_identity(p_event_id UUID)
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
    AND e.event_status = ANY (ARRAY['revealed'::text, 'completed'::text])
    AND e.revealed_at IS NOT NULL
    AND public.is_approved_member(p_event_id)
  LIMIT 1;
$$;

-- 5l. Admin aggregate statistics (zero assignment leakage)
CREATE OR REPLACE FUNCTION public.get_admin_event_stats(p_event_id UUID)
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
    'gifts_delivered', (SELECT COUNT(*) FROM public.gifts g WHERE g.event_id = p_event_id AND g.gift_status = 'delivered'),
    'total_challenges', (SELECT COUNT(*) FROM public.challenges c WHERE c.event_id = p_event_id AND c.is_active = TRUE),
    'total_submissions', (
      SELECT COUNT(*)
      FROM public.challenge_submissions cs
      JOIN public.challenges c ON c.id = cs.challenge_id
      WHERE c.event_id = p_event_id
    )
  ) INTO v_res;

  RETURN v_res;
END;
$$;

-- 5m. Admin gift readiness list (Santa name & gift_status ONLY; NEVER receiver_id or gift_description)
CREATE OR REPLACE FUNCTION public.get_admin_gift_progress(p_event_id UUID)
RETURNS TABLE (
  id UUID,
  event_id UUID,
  santa_name TEXT,
  santa_department TEXT,
  gift_status TEXT,
  purchased_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ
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
    g.id,
    g.event_id,
    p.display_name AS santa_name,
    p.department AS santa_department,
    g.gift_status,
    g.purchased_at,
    g.delivered_at,
    g.created_at
  FROM public.gifts g
  JOIN public.profiles p ON p.id = g.santa_id
  WHERE g.event_id = p_event_id
  ORDER BY g.created_at DESC;
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. EXPLICIT FUNCTION EXECUTE PERMISSIONS
-- ----------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.protect_profile_role() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.protect_challenge_submission_fields() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.seed_default_challenges() FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_approved_member(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_approved_member(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.generate_invitation_codes(UUID, INTEGER, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.generate_invitation_codes(UUID, INTEGER, TIMESTAMPTZ) TO authenticated;

REVOKE ALL ON FUNCTION public.redeem_invitation(TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.redeem_invitation(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_update_participant_status(UUID, TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_update_participant_status(UUID, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_toggle_invitation_code(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_toggle_invitation_code(UUID, BOOLEAN) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_get_invitation_codes(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_get_invitation_codes(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_get_participants(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_get_participants(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_get_challenge_submissions(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_get_challenge_submissions(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.generate_secret_santa_assignments(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.generate_secret_santa_assignments(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.get_my_assignment(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_assignment(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.get_received_santa_messages(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_received_santa_messages(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.get_my_participant_points(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_participant_points(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.reveal_event_santa(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reveal_event_santa(UUID, BOOLEAN) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_my_santa_identity(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_santa_identity(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.get_admin_event_stats(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_admin_event_stats(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.get_admin_gift_progress(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_admin_gift_progress(UUID) TO authenticated;

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
