-- ============================================================================
-- Secret Santa 2026 - Row Level Security & Atomic Security Definer RPCs
-- ============================================================================

-- Helper functions for RLS
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_approved_participant(p_event_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.event_participants
    WHERE event_id = p_event_id
      AND user_id = auth.uid()
      AND status = 'approved'
  );
$$;

-- Enable RLS on every table
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitation_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.santa_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenge_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anonymous_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 1. PROFILES RLS
-- ----------------------------------------------------------------------------
-- Authenticated users can view minimal profile details ONLY for themselves,
-- admins, their assigned Secret Receiver, or (after reveal) their Secret Santa.
CREATE POLICY "profiles_select_authorized"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.santa_assignments sa
      WHERE sa.santa_id = auth.uid() AND sa.recipient_id = profiles.id
    )
    OR EXISTS (
      SELECT 1 FROM public.santa_assignments sa
      JOIN public.events e ON e.id = sa.event_id
      WHERE sa.recipient_id = auth.uid()
        AND sa.santa_id = profiles.id
        AND e.is_revealed = TRUE
    )
  );

CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- ----------------------------------------------------------------------------
-- 2. EVENTS RLS
-- ----------------------------------------------------------------------------
CREATE POLICY "events_select_authenticated"
  ON public.events FOR SELECT
  TO authenticated
  USING (is_active = TRUE OR public.is_admin());

CREATE POLICY "events_admin_insert"
  ON public.events FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "events_admin_update"
  ON public.events FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "events_admin_delete"
  ON public.events FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 3. INVITATION CODES RLS (Admin only; participants redeem via RPC)
-- ----------------------------------------------------------------------------
CREATE POLICY "invitation_codes_admin_all"
  ON public.invitation_codes FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- 4. EVENT PARTICIPANTS RLS
-- ----------------------------------------------------------------------------
CREATE POLICY "event_participants_select_own_or_admin"
  ON public.event_participants FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "event_participants_admin_update"
  ON public.event_participants FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- 5. SANTA ASSIGNMENTS RLS
-- CRITICAL SECURITY RULE:
-- - Only the assigned Santa can read their own outgoing assignment (santa_id = auth.uid()).
-- - Admin CANNOT read santa_assignments at all (unless they happen to be a participant reading their own santa_id).
-- - Recipient CANNOT read who their Santa is before reveal; after reveal, they use get_my_santa_identity().
-- ----------------------------------------------------------------------------
CREATE POLICY "santa_assignments_select_own_santa_only"
  ON public.santa_assignments FOR SELECT
  TO authenticated
  USING (santa_id = auth.uid());

-- No direct INSERT/UPDATE/DELETE policies for any authenticated user;
-- handled exclusively inside generate_secret_santa_assignments() SECURITY DEFINER RPC.

-- ----------------------------------------------------------------------------
-- 6. CHALLENGES RLS
-- ----------------------------------------------------------------------------
CREATE POLICY "challenges_select_participant_or_admin"
  ON public.challenges FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR (is_active = TRUE AND public.is_approved_participant(event_id))
  );

CREATE POLICY "challenges_admin_manage"
  ON public.challenges FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- 7. CHALLENGE SUBMISSIONS RLS
-- ----------------------------------------------------------------------------
CREATE POLICY "submissions_select_own_or_admin"
  ON public.challenge_submissions FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "submissions_insert_own_approved"
  ON public.challenge_submissions FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND public.is_approved_participant(event_id)
  );

CREATE POLICY "submissions_update_own_or_admin"
  ON public.challenge_submissions FOR UPDATE
  TO authenticated
  USING (
    (user_id = auth.uid() AND public.is_approved_participant(event_id))
    OR public.is_admin()
  )
  WITH CHECK (
    (user_id = auth.uid() AND public.is_approved_participant(event_id))
    OR public.is_admin()
  );

-- ----------------------------------------------------------------------------
-- 8. GIFTS RLS (private gift_title/notes visible strictly to Santa only)
-- ----------------------------------------------------------------------------
CREATE POLICY "gifts_select_own_only"
  ON public.gifts FOR SELECT
  TO authenticated
  USING (santa_id = auth.uid());

CREATE POLICY "gifts_insert_own_approved"
  ON public.gifts FOR INSERT
  TO authenticated
  WITH CHECK (
    santa_id = auth.uid()
    AND public.is_approved_participant(event_id)
  );

CREATE POLICY "gifts_update_own"
  ON public.gifts FOR UPDATE
  TO authenticated
  USING (santa_id = auth.uid() AND public.is_approved_participant(event_id))
  WITH CHECK (santa_id = auth.uid() AND public.is_approved_participant(event_id));

-- ----------------------------------------------------------------------------
-- 9. ANONYMOUS MESSAGES RLS
-- CRITICAL SECURITY RULE:
-- - Direct SELECT only allows sender_id = auth.uid().
-- - Receiver reads incoming messages via get_received_anonymous_messages() RPC
--   which NEVER selects or exposes sender_id!
-- ----------------------------------------------------------------------------
CREATE POLICY "anonymous_messages_select_sender_only"
  ON public.anonymous_messages FOR SELECT
  TO authenticated
  USING (sender_id = auth.uid());

CREATE POLICY "anonymous_messages_insert_assigned_santa"
  ON public.anonymous_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND public.is_approved_participant(event_id)
    AND (
      (
        message_type IN ('welcome', 'compliment', 'clue', 'general')
        AND EXISTS (
          SELECT 1 FROM public.santa_assignments sa
          WHERE sa.event_id = anonymous_messages.event_id
            AND sa.santa_id = auth.uid()
            AND sa.recipient_id = anonymous_messages.receiver_id
        )
      )
      OR (
        message_type = 'thank_you'
        AND EXISTS (
          SELECT 1 FROM public.santa_assignments sa
          JOIN public.events e ON e.id = sa.event_id
          WHERE sa.event_id = anonymous_messages.event_id
            AND e.is_revealed = TRUE
            AND sa.recipient_id = auth.uid()
            AND sa.santa_id = anonymous_messages.receiver_id
        )
      )
    )
  );

-- 10. RATE LIMITS RLS (No direct client access; RPC only)
CREATE POLICY "rate_limits_deny_all"
  ON public.rate_limits FOR ALL
  TO authenticated
  USING (FALSE)
  WITH CHECK (FALSE);

-- ============================================================================
-- SECURE DATABASE FUNCTIONS (SECURITY DEFINER)
-- ============================================================================

-- 1. Redeem Invitation Code atomically with DB-backed rate limiting
CREATE OR REPLACE FUNCTION public.redeem_invitation_code(p_code_hash TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_rate_key TEXT;
  v_attempts INTEGER;
  v_window_start TIMESTAMPTZ;
  v_code RECORD;
  v_event RECORD;
  v_existing RECORD;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Authentication required.');
  END IF;

  -- DB-level rate limit: max 8 attempts per 15 minutes per user
  v_rate_key := 'invite_redeem:' || v_user_id::TEXT;
  SELECT attempt_count, window_started_at INTO v_attempts, v_window_start
  FROM public.rate_limits WHERE key = v_rate_key FOR UPDATE;

  IF NOT FOUND OR v_window_start < (timezone('utc', now()) - INTERVAL '15 minutes') THEN
    INSERT INTO public.rate_limits (key, attempt_count, window_started_at)
    VALUES (v_rate_key, 1, timezone('utc', now()))
    ON CONFLICT (key) DO UPDATE
      SET attempt_count = 1, window_started_at = timezone('utc', now());
  ELSE
    IF v_attempts >= 8 THEN
      RETURN jsonb_build_object(
        'ok', false,
        'error', 'Too many invitation code attempts. Please wait 15 minutes and try again.'
      );
    END IF;
    UPDATE public.rate_limits SET attempt_count = attempt_count + 1 WHERE key = v_rate_key;
  END IF;

  -- Lock invitation code row
  SELECT * INTO v_code
  FROM public.invitation_codes
  WHERE code_hash = p_code_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid invitation code.');
  END IF;

  IF NOT v_code.is_enabled THEN
    RETURN jsonb_build_object('ok', false, 'error', 'This invitation code has been disabled.');
  END IF;

  IF v_code.expires_at IS NOT NULL AND v_code.expires_at < timezone('utc', now()) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'This invitation code has expired.');
  END IF;

  IF v_code.current_uses >= v_code.max_uses THEN
    RETURN jsonb_build_object('ok', false, 'error', 'This invitation code has reached its usage limit.');
  END IF;

  -- Check event state
  SELECT * INTO v_event FROM public.events WHERE id = v_code.event_id FOR SHARE;
  IF NOT FOUND OR NOT v_event.is_active THEN
    RETURN jsonb_build_object('ok', false, 'error', 'This Secret Santa event is not active.');
  END IF;

  IF v_event.participants_locked OR v_event.assignments_generated THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Registrations for this event are already locked.');
  END IF;

  -- Prevent duplicate registration
  SELECT * INTO v_existing
  FROM public.event_participants
  WHERE event_id = v_code.event_id AND user_id = v_user_id;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'You have already registered for this event (status: ' || v_existing.status || ').'
    );
  END IF;

  -- Create pending participant & increment code usage atomically
  INSERT INTO public.event_participants (event_id, user_id, status, invitation_code_id)
  VALUES (v_code.event_id, v_user_id, 'pending', v_code.id);

  UPDATE public.invitation_codes
  SET current_uses = current_uses + 1
  WHERE id = v_code.id;

  RETURN jsonb_build_object(
    'ok', true,
    'event_id', v_code.event_id,
    'event_title', v_event.title,
    'status', 'pending'
  );
END;
$$;

-- 2. Atomic Secret Santa Allocation (Single Hamiltonian Cycle Derangement)
CREATE OR REPLACE FUNCTION public.generate_secret_santa_assignments(p_event_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_event RECORD;
  v_participants UUID[];
  v_count INTEGER;
  v_i INTEGER;
BEGIN
  IF v_caller_id IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only an admin can generate Secret Santa assignments.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF v_event.assignments_generated THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Assignments have already been generated for this event.');
  END IF;

  IF NOT v_event.participants_locked THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Please lock the participant list before generating assignments.');
  END IF;

  -- Gather approved participants in cryptographically random order
  SELECT ARRAY(
    SELECT user_id
    FROM public.event_participants
    WHERE event_id = p_event_id AND status = 'approved'
    ORDER BY gen_random_uuid()
  ) INTO v_participants;

  v_count := COALESCE(array_length(v_participants, 1), 0);
  IF v_count < 2 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'At least 2 approved participants are required for allocation.');
  END IF;

  -- Insert cyclic derangement: p[i] -> p[(i % v_count) + 1]
  FOR v_i IN 1..v_count LOOP
    INSERT INTO public.santa_assignments (event_id, santa_id, recipient_id)
    VALUES (
      p_event_id,
      v_participants[v_i],
      v_participants[(v_i % v_count) + 1]
    );

    -- Initialize gift tracking record for every Santa
    INSERT INTO public.gifts (event_id, santa_id, status, budget_confirmed)
    VALUES (p_event_id, v_participants[v_i], 'preparing', TRUE)
    ON CONFLICT (event_id, santa_id) DO NOTHING;
  END LOOP;

  UPDATE public.events
  SET assignments_generated = TRUE,
      status = CASE WHEN status IN ('draft', 'registration_open', 'locked') THEN 'active' ELSE status END
  WHERE id = p_event_id;

  -- Return ONLY aggregate count, NEVER assignment rows!
  RETURN jsonb_build_object(
    'ok', true,
    'assigned_count', v_count,
    'message', 'Secret Santa assignments generated atomically for ' || v_count || ' approved participants.'
  );
END;
$$;

-- 3. Read received anonymous messages WITHOUT exposing sender_id
CREATE OR REPLACE FUNCTION public.get_received_anonymous_messages(p_event_id UUID)
RETURNS TABLE (
  id UUID,
  event_id UUID,
  message_type TEXT,
  message TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT am.id, am.event_id, am.message_type, am.message, am.created_at
  FROM public.anonymous_messages am
  WHERE am.event_id = p_event_id
    AND am.receiver_id = auth.uid()
    AND public.is_approved_participant(p_event_id)
  ORDER BY am.created_at DESC;
$$;

-- 4. Reveal Secret Santa atomically (idempotent; callable by service_role cron or admin after reveal_at)
CREATE OR REPLACE FUNCTION public.reveal_event_santa(
  p_event_id UUID,
  p_force BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event RECORD;
  v_assignment_count INTEGER;
  v_is_service_role BOOLEAN := (current_setting('request.jwt.claim.role', true) = 'service_role');
BEGIN
  IF NOT v_is_service_role AND NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Unauthorized reveal invocation.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF v_event.is_revealed THEN
    RETURN jsonb_build_object(
      'ok', true,
      'already_revealed', true,
      'revealed_at', v_event.revealed_at
    );
  END IF;

  IF NOT v_event.assignments_generated THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Cannot reveal before Secret Santa assignments are generated.');
  END IF;

  SELECT COUNT(*) INTO v_assignment_count
  FROM public.santa_assignments
  WHERE event_id = p_event_id;

  IF v_assignment_count < 2 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Valid Secret Santa assignments do not exist.');
  END IF;

  IF NOT p_force AND timezone('utc', now()) < v_event.reveal_at THEN
    RETURN jsonb_build_object(
      'ok', false,
      'not_yet_due', true,
      'reveal_at', v_event.reveal_at
    );
  END IF;

  UPDATE public.events
  SET is_revealed = TRUE,
      revealed_at = timezone('utc', now()),
      status = 'completed'
  WHERE id = p_event_id;

  RETURN jsonb_build_object(
    'ok', true,
    'already_revealed', false,
    'revealed_at', timezone('utc', now()),
    'assignment_count', v_assignment_count
  );
END;
$$;

-- 5. Participant fetches ONLY their own Secret Santa identity AFTER reveal
CREATE OR REPLACE FUNCTION public.get_my_santa_identity(p_event_id UUID)
RETURNS TABLE (
  santa_id UUID,
  santa_name TEXT,
  santa_avatar_url TEXT,
  santa_department TEXT,
  revealed_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.id AS santa_id,
    p.full_name AS santa_name,
    p.avatar_url AS santa_avatar_url,
    p.department AS santa_department,
    e.revealed_at
  FROM public.santa_assignments sa
  JOIN public.events e ON e.id = sa.event_id
  JOIN public.profiles p ON p.id = sa.santa_id
  WHERE sa.event_id = p_event_id
    AND sa.recipient_id = auth.uid()
    AND e.is_revealed = TRUE
    AND public.is_approved_participant(p_event_id)
  LIMIT 1;
$$;

-- 6. Admin aggregated statistics (zero assignment leakage)
CREATE OR REPLACE FUNCTION public.get_admin_event_stats(p_event_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_res JSONB;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  SELECT jsonb_build_object(
    'total_participants', (SELECT COUNT(*) FROM public.event_participants WHERE event_id = p_event_id),
    'pending_participants', (SELECT COUNT(*) FROM public.event_participants WHERE event_id = p_event_id AND status = 'pending'),
    'approved_participants', (SELECT COUNT(*) FROM public.event_participants WHERE event_id = p_event_id AND status = 'approved'),
    'rejected_participants', (SELECT COUNT(*) FROM public.event_participants WHERE event_id = p_event_id AND status = 'rejected'),
    'gifts_preparing', (SELECT COUNT(*) FROM public.gifts WHERE event_id = p_event_id AND status = 'preparing'),
    'gifts_ready', (SELECT COUNT(*) FROM public.gifts WHERE event_id = p_event_id AND status = 'ready'),
    'gifts_delivered', (SELECT COUNT(*) FROM public.gifts WHERE event_id = p_event_id AND status = 'delivered'),
    'total_challenges', (SELECT COUNT(*) FROM public.challenges WHERE event_id = p_event_id AND is_active = TRUE),
    'total_submissions', (SELECT COUNT(*) FROM public.challenge_submissions WHERE event_id = p_event_id)
  ) INTO v_res;

  RETURN v_res;
END;
$$;

-- 7. Admin gift readiness list (exposes ONLY status & Santa name, NEVER recipient_id or private gift notes)
CREATE OR REPLACE FUNCTION public.get_admin_gift_progress(p_event_id UUID)
RETURNS TABLE (
  id UUID,
  event_id UUID,
  santa_name TEXT,
  santa_department TEXT,
  status TEXT,
  budget_confirmed BOOLEAN,
  updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  RETURN QUERY
  SELECT
    g.id,
    g.event_id,
    p.full_name AS santa_name,
    p.department AS santa_department,
    g.status,
    g.budget_confirmed,
    g.updated_at
  FROM public.gifts g
  JOIN public.profiles p ON p.id = g.santa_id
  WHERE g.event_id = p_event_id
  ORDER BY g.updated_at DESC;
END;
$$;

-- Trigger to prevent participants from tampering with challenge submission points/status
CREATE OR REPLACE FUNCTION public.protect_challenge_submission_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_challenge_points INTEGER;
BEGIN
  IF public.is_admin()
     OR current_user IN ('postgres', 'supabase_admin', 'service_role')
     OR current_setting('request.jwt.claim.role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  SELECT points INTO v_challenge_points
  FROM public.challenges
  WHERE id = NEW.challenge_id AND event_id = NEW.event_id AND is_active = TRUE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Challenge is not active for this event.';
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.status := 'approved';
    NEW.points_awarded := v_challenge_points;
    NEW.reviewed_by := NULL;
    NEW.reviewed_at := NULL;
  ELSE
    IF OLD.status = 'flagged' THEN
      RAISE EXCEPTION 'Flagged submissions can only be updated by an admin.';
    END IF;
    NEW.status := OLD.status;
    NEW.points_awarded := OLD.points_awarded;
    NEW.reviewed_by := OLD.reviewed_by;
    NEW.reviewed_at := OLD.reviewed_at;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_challenge_submission_fields ON public.challenge_submissions;
CREATE TRIGGER trg_protect_challenge_submission_fields
  BEFORE INSERT OR UPDATE ON public.challenge_submissions
  FOR EACH ROW EXECUTE FUNCTION public.protect_challenge_submission_fields();

-- Explicit schema & table grants (RLS policies below still enforce row-level security)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO service_role;

GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.events TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.invitation_codes TO authenticated;
GRANT SELECT, UPDATE ON public.event_participants TO authenticated;
GRANT SELECT ON public.santa_assignments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.challenges TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.challenge_submissions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.gifts TO authenticated;
GRANT SELECT, INSERT ON public.anonymous_messages TO authenticated;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_approved_participant(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_approved_participant(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_admin_gift_progress(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_gift_progress(UUID) TO authenticated;

-- Grant execution of RPCs to authenticated users (functions enforce role checks internally)
REVOKE ALL ON FUNCTION public.redeem_invitation_code(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.redeem_invitation_code(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.generate_secret_santa_assignments(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.generate_secret_santa_assignments(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.get_received_anonymous_messages(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_received_anonymous_messages(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.reveal_event_santa(UUID, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reveal_event_santa(UUID, BOOLEAN) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_my_santa_identity(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_santa_identity(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.get_admin_event_stats(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_event_stats(UUID) TO authenticated;
