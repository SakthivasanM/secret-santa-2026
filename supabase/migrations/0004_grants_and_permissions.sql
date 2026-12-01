-- ============================================================================
-- Secret Santa 2026 - Grants, Tightened Policies & Security Hardening
-- ============================================================================
-- Safe & idempotent to run in Supabase SQL Editor on existing databases.

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Service role (used strictly server-side by protected Cron/admin scripts)
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- Authenticated users (every operation is still gated by RLS policies)
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.events TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.invitation_codes TO authenticated;
GRANT SELECT, UPDATE ON public.event_participants TO authenticated;
GRANT SELECT ON public.santa_assignments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.challenges TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.challenge_submissions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.gifts TO authenticated;
GRANT SELECT, INSERT ON public.anonymous_messages TO authenticated;

-- Helper & RPC functions
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_approved_participant(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_approved_participant(UUID) TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.redeem_invitation_code(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.generate_secret_santa_assignments(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_received_anonymous_messages(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reveal_event_santa(UUID, BOOLEAN) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_santa_identity(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_event_stats(UUID) TO authenticated;

-- Allow SQL Editor promotion while blocking client-side profile role escalation
CREATE OR REPLACE FUNCTION public.protect_profile_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF current_user NOT IN ('postgres', 'supabase_admin', 'service_role')
       AND current_setting('request.jwt.claim.role', true) IS DISTINCT FROM 'service_role' THEN
      RAISE EXCEPTION 'Role modification is restricted to server-side administration.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Tighten gifts SELECT so admins cannot read private Santa gift titles/notes
DROP POLICY IF EXISTS "gifts_select_own_or_admin" ON public.gifts;
DROP POLICY IF EXISTS "gifts_select_own_only" ON public.gifts;
CREATE POLICY "gifts_select_own_only"
  ON public.gifts FOR SELECT
  TO authenticated
  USING (santa_id = auth.uid());

DROP POLICY IF EXISTS "gifts_update_own" ON public.gifts;
CREATE POLICY "gifts_update_own"
  ON public.gifts FOR UPDATE
  TO authenticated
  USING (santa_id = auth.uid() AND public.is_approved_participant(event_id))
  WITH CHECK (santa_id = auth.uid() AND public.is_approved_participant(event_id));

DROP POLICY IF EXISTS "submissions_update_own_or_admin" ON public.challenge_submissions;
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

-- Safe admin gift progress RPC (excludes recipient_id, gift_title, and private notes)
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

REVOKE ALL ON FUNCTION public.get_admin_gift_progress(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_gift_progress(UUID) TO authenticated;

-- Prevent participants from tampering with points_awarded / review status on challenge_submissions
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
