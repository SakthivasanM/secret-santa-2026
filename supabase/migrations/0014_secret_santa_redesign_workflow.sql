-- ============================================================================
-- Secret Santa 2026 - Complete Workflow Redesign Migration
-- ============================================================================
-- Consolidates & extends the sequential game flow safely and idempotently on
-- top of migrations 0001..0012 (and optionally 0013 if previously applied):
--   * Profile designation + Event registration window columns
--   * Gift lifecycle (planning -> purchased -> wrapped -> delivered -> received)
--   * Challenge 1 (Find Your Secret Santa) + Santa Guess Notification
--   * Admin-only 100%-gated Global Reveal
--   * Challenge 2 (Give a Dare with Title + Description, Change Request, Proof,
--     Admin Approval/Rejection)
--   * In-app Notifications system (13 event types + Admin announcements)
--   * Game Audit Logs
--   * Disables legacy auto-seeding of 5-day default challenges
--
-- Data Preservation Policy:
--   - Zero DROP TABLE / TRUNCATE / DELETE of user or event records.
--   - Preserves auth.users, profiles, events, event_participants, invitations,
--     santa_assignments, and gifts.
--   - Explicit DROP FUNCTION IF EXISTS before every CREATE FUNCTION to prevent
--     PostgreSQL ERROR 42P13 when OUT parameter columns expand.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. ADDITIVE COLUMNS ON EXISTING TABLES
-- ----------------------------------------------------------------------------

-- 1a. Profiles: optional designation (e.g. "Senior Backend Engineer")
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS designation TEXT;

-- 1b. Events: registration window + sequential workflow state columns
ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS registration_start_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS registration_end_at TIMESTAMPTZ,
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
      ELSE COALESCE(e.allocation_locked, FALSE)
    END,
    allocation_locked_at = CASE
      WHEN (e.revealed_at IS NOT NULL OR e.event_status IN ('active', 'revealed', 'completed'))
           AND e.allocation_locked_at IS NULL
      THEN COALESCE(e.revealed_at, pg_catalog.now())
      ELSE e.allocation_locked_at
    END,
    game_stage = CASE
      WHEN e.game_stage = 'COMPLETED' OR e.event_status = 'completed' THEN 'COMPLETED'
      WHEN e.revealed_at IS NOT NULL OR e.event_status = 'revealed' THEN 'SANTA_REVEALED'
      WHEN e.event_status = 'active' THEN 'ALLOCATION_LOCKED'
      WHEN EXISTS (SELECT 1 FROM public.santa_assignments sa WHERE sa.event_id = e.id) THEN 'PAIRS_GENERATED'
      ELSE 'SETUP'
    END;

-- 1c. Gifts: wrapped_at, received_at, confirmed_by, and 'received' status
ALTER TABLE public.gifts
  ADD COLUMN IF NOT EXISTS wrapped_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS received_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS confirmed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- Drop any existing gift_status CHECK constraint safely regardless of auto-generated name
DO $$
DECLARE
  v_constraint_name TEXT;
BEGIN
  FOR v_constraint_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'gifts'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%gift_status%'
  LOOP
    EXECUTE format('ALTER TABLE public.gifts DROP CONSTRAINT %I', v_constraint_name);
  END LOOP;
END;
$$;

ALTER TABLE public.gifts
  ADD CONSTRAINT gifts_gift_status_check
  CHECK (gift_status IN ('planning', 'purchased', 'wrapped', 'delivered', 'received'));

-- ----------------------------------------------------------------------------
-- 2. DISABLE AUTOMATIC LEGACY 5-DAY CHALLENGE SEEDING ON NEW EVENTS
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_seed_default_challenges ON public.events;

CREATE OR REPLACE FUNCTION public.seed_default_challenges()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  -- Obsolete 5-day default challenges are intentionally no longer seeded.
  -- The authoritative game uses Find Your Secret Santa -> Global Reveal -> Give a Dare -> Gift Delivery -> Gift Received.
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. GAME PROGRESS TABLE (Per-Pair Sequential Game State)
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
  -- Challenge 2: Give a Dare (Santa creates -> Receiver completes or requests change -> Admin approves/rejects)
  dare_title TEXT,
  dare_text TEXT,
  dare_given_at TIMESTAMPTZ,
  dare_change_requested_at TIMESTAMPTZ,
  dare_change_reason TEXT,
  dare_proof_text TEXT,
  dare_proof_url TEXT,
  dare_submitted_at TIMESTAMPTZ,
  dare_status TEXT NOT NULL DEFAULT 'not_assigned',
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

ALTER TABLE public.santa_game_progress
  ADD COLUMN IF NOT EXISTS dare_title TEXT,
  ADD COLUMN IF NOT EXISTS dare_change_requested_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS dare_change_reason TEXT,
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
  CHECK (dare_status IN ('not_assigned', 'assigned', 'change_requested', 'submitted', 'approved', 'rejected'));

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

-- Strict RLS: Receiver CANNOT read their progress row before global reveal!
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
-- 4. NOTIFICATIONS & AUDIT LOG TABLES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID REFERENCES public.events(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  action_url TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created
  ON public.notifications(recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread
  ON public.notifications(recipient_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_event_created
  ON public.notifications(event_id, created_at DESC);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.notifications FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, UPDATE ON TABLE public.notifications TO authenticated;

DROP POLICY IF EXISTS "Notifications select own" ON public.notifications;
CREATE POLICY "Notifications select own"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (recipient_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Notifications update own read status" ON public.notifications;
CREATE POLICY "Notifications update own read status"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (recipient_id = (SELECT auth.uid()))
  WITH CHECK (recipient_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.game_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID REFERENCES public.events(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_game_audit_logs_event_created
  ON public.game_audit_logs(event_id, created_at DESC);

ALTER TABLE public.game_audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.game_audit_logs FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.game_audit_logs TO authenticated;

DROP POLICY IF EXISTS "Admins select game audit logs" ON public.game_audit_logs;
CREATE POLICY "Admins select game audit logs"
  ON public.game_audit_logs FOR SELECT
  TO authenticated
  USING ((SELECT public.is_admin()));

-- Internal notification & audit helpers (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.create_game_notification(
  p_event_id UUID,
  p_recipient_id UUID,
  p_type TEXT,
  p_title TEXT,
  p_message TEXT,
  p_action_url TEXT DEFAULT NULL,
  p_actor_id UUID DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  IF p_recipient_id IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.notifications (
    event_id,
    recipient_id,
    actor_id,
    type,
    title,
    message,
    action_url,
    metadata
  )
  VALUES (
    p_event_id,
    p_recipient_id,
    p_actor_id,
    p_type,
    p_title,
    p_message,
    p_action_url,
    COALESCE(p_metadata, '{}'::jsonb)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.log_game_audit(
  p_event_id UUID,
  p_action TEXT,
  p_target_id UUID DEFAULT NULL,
  p_details JSONB DEFAULT '{}'::jsonb,
  p_actor_id UUID DEFAULT auth.uid()
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  INSERT INTO public.game_audit_logs (
    event_id,
    actor_id,
    action,
    target_id,
    details
  )
  VALUES (
    p_event_id,
    p_actor_id,
    p_action,
    p_target_id,
    COALESCE(p_details, '{}'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_game_notification(UUID, UUID, TEXT, TEXT, TEXT, TEXT, UUID, JSONB)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.log_game_audit(UUID, TEXT, UUID, JSONB, UUID)
  FROM PUBLIC, anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 5. SYNC TRIGGERS (Assignments -> Progress, Gift Stage Lock & Gift Notifications)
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
      dare_title = CASE
        WHEN public.santa_game_progress.santa_id IS DISTINCT FROM EXCLUDED.santa_id THEN NULL
        ELSE public.santa_game_progress.dare_title
      END,
      dare_text = CASE
        WHEN public.santa_game_progress.santa_id IS DISTINCT FROM EXCLUDED.santa_id THEN NULL
        ELSE public.santa_game_progress.dare_text
      END,
      dare_given_at = CASE
        WHEN public.santa_game_progress.santa_id IS DISTINCT FROM EXCLUDED.santa_id THEN NULL
        ELSE public.santa_game_progress.dare_given_at
      END,
      dare_change_requested_at = CASE
        WHEN public.santa_game_progress.santa_id IS DISTINCT FROM EXCLUDED.santa_id THEN NULL
        ELSE public.santa_game_progress.dare_change_requested_at
      END,
      dare_change_reason = CASE
        WHEN public.santa_game_progress.santa_id IS DISTINCT FROM EXCLUDED.santa_id THEN NULL
        ELSE public.santa_game_progress.dare_change_reason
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

-- Backfill progress rows for existing assignments
INSERT INTO public.santa_game_progress (event_id, santa_id, receiver_id)
SELECT sa.event_id, sa.giver_id, sa.receiver_id
FROM public.santa_assignments sa
ON CONFLICT (event_id, receiver_id) DO NOTHING;

-- Gift Stage Security Trigger + Timestamp Management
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
  IF NEW.gift_status = 'purchased' AND NEW.purchased_at IS NULL THEN
    NEW.purchased_at := pg_catalog.now();
  ELSIF NEW.gift_status = 'wrapped' AND NEW.wrapped_at IS NULL THEN
    NEW.wrapped_at := pg_catalog.now();
  ELSIF NEW.gift_status = 'delivered' AND NEW.delivered_at IS NULL THEN
    NEW.delivered_at := pg_catalog.now();
  ELSIF NEW.gift_status = 'received' AND NEW.received_at IS NULL THEN
    NEW.received_at := pg_catalog.now();
  END IF;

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
  BEFORE INSERT OR UPDATE ON public.gifts
  FOR EACH ROW EXECUTE FUNCTION public.protect_gift_stage_until_dare_approved();

-- Automatically notify receiver on Purchased / Wrapped / Delivered
CREATE OR REPLACE FUNCTION public.notify_on_gift_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.gift_status = 'planning' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.gift_status IS NOT DISTINCT FROM OLD.gift_status THEN
    RETURN NEW;
  END IF;

  IF NEW.gift_status = 'purchased' THEN
    PERFORM public.create_game_notification(
      NEW.event_id,
      NEW.receiver_id,
      'gift_purchased',
      'Your Secret Santa purchased your gift!',
      'Your Secret Santa has picked out a gift for you within the ₹300–₹500 budget.',
      '/gift-received',
      NULL,
      jsonb_build_object('gift_status', 'purchased')
    );
  ELSIF NEW.gift_status = 'wrapped' THEN
    PERFORM public.create_game_notification(
      NEW.event_id,
      NEW.receiver_id,
      'gift_wrapped',
      'Your gift is wrapped!',
      'Your Secret Santa has wrapped your gift and is getting it ready for delivery.',
      '/gift-received',
      NULL,
      jsonb_build_object('gift_status', 'wrapped')
    );
  ELSIF NEW.gift_status = 'delivered' THEN
    PERFORM public.create_game_notification(
      NEW.event_id,
      NEW.receiver_id,
      'gift_delivered',
      'Your Secret Santa gift has been delivered!',
      'Open Gift Received to confirm once your gift is in your hands.',
      '/gift-received',
      NULL,
      jsonb_build_object('gift_status', 'delivered')
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_gift_status_change ON public.gifts;
CREATE TRIGGER trg_notify_on_gift_status_change
  AFTER INSERT OR UPDATE ON public.gifts
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_gift_status_change();

REVOKE ALL ON FUNCTION public.sync_game_progress_from_assignment() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.protect_gift_stage_until_dare_approved() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.notify_on_gift_status_change() FROM PUBLIC, anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 6. ADMIN EVENT & PARTICIPANT MANAGEMENT RPCs
-- ----------------------------------------------------------------------------

-- 6a. Edit event details safely
DROP FUNCTION IF EXISTS public.admin_update_event(UUID, TEXT, TEXT, INTEGER, INTEGER, TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN);
CREATE FUNCTION public.admin_update_event(
  p_event_id UUID,
  p_name TEXT,
  p_description TEXT,
  p_gift_budget_min INTEGER,
  p_gift_budget_max INTEGER,
  p_registration_start_at TIMESTAMPTZ,
  p_registration_end_at TIMESTAMPTZ,
  p_start_at TIMESTAMPTZ,
  p_reveal_at TIMESTAMPTZ,
  p_registration_open BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_event RECORD;
  v_name TEXT := trim(COALESCE(p_name, ''));
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin privileges required.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF char_length(v_name) < 3 OR char_length(v_name) > 120 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event name must be between 3 and 120 characters.');
  END IF;

  IF p_gift_budget_min < 0 OR p_gift_budget_max < p_gift_budget_min THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Maximum budget must be greater than or equal to minimum budget.');
  END IF;

  IF p_registration_start_at IS NOT NULL AND p_registration_end_at IS NOT NULL AND p_registration_end_at < p_registration_start_at THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Registration close time must be after registration start time.');
  END IF;

  UPDATE public.events
  SET name = v_name,
      description = NULLIF(trim(COALESCE(p_description, '')), ''),
      gift_budget_min = p_gift_budget_min,
      gift_budget_max = p_gift_budget_max,
      registration_start_at = p_registration_start_at,
      registration_end_at = p_registration_end_at,
      start_at = p_start_at,
      reveal_at = p_reveal_at,
      registration_open = CASE
        WHEN COALESCE(v_event.allocation_locked, FALSE) THEN FALSE
        ELSE COALESCE(p_registration_open, v_event.registration_open)
      END
  WHERE id = p_event_id;

  PERFORM public.log_game_audit(
    p_event_id,
    'event_updated',
    p_event_id,
    jsonb_build_object('name', v_name, 'min_budget', p_gift_budget_min, 'max_budget', p_gift_budget_max)
  );

  RETURN jsonb_build_object('ok', true, 'message', 'Event settings updated successfully.');
END;
$$;

-- 6b. Admin get participants (includes designation + email + points)
DROP FUNCTION IF EXISTS public.admin_get_participants(UUID);
CREATE FUNCTION public.admin_get_participants(p_event_id UUID)
RETURNS TABLE (
  id UUID,
  event_id UUID,
  user_id UUID,
  approval_status TEXT,
  joined_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  display_name TEXT,
  email TEXT,
  avatar_url TEXT,
  department TEXT,
  designation TEXT,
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
    au.email::TEXT AS email,
    p.avatar_url,
    p.department,
    p.designation,
    0::BIGINT AS total_points
  FROM public.event_participants ep
  JOIN public.profiles p ON p.id = ep.user_id
  LEFT JOIN auth.users au ON au.id = ep.user_id
  WHERE ep.event_id = p_event_id
  ORDER BY ep.joined_at DESC;
END;
$$;

-- 6c. Admin approve/reject participant (with automatic notification + audit log)
DROP FUNCTION IF EXISTS public.admin_update_participant_status(UUID, TEXT);
CREATE FUNCTION public.admin_update_participant_status(
  p_participant_id UUID,
  p_status TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_row RECORD;
  v_event_name TEXT;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  IF p_status NOT IN ('pending', 'approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid approval status: %', p_status;
  END IF;

  SELECT ep.*, e.allocation_locked, e.name AS event_name
    INTO v_row
  FROM public.event_participants ep
  JOIN public.events e ON e.id = ep.event_id
  WHERE ep.id = p_participant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Participant record not found.';
  END IF;

  IF COALESCE(v_row.allocation_locked, FALSE) AND p_status <> v_row.approval_status THEN
    RAISE EXCEPTION 'Cannot change participant approval status after Secret Santa allocation is locked.';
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
      'Welcome to Secret Santa 2026. Update your profile preferences while pairs are prepared.',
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
    jsonb_build_object('participant_id', p_participant_id, 'previous_status', v_row.approval_status, 'new_status', p_status)
  );
END;
$$;

-- 6d. Admin edit participant profile (display_name, department, designation)
DROP FUNCTION IF EXISTS public.admin_update_participant_profile(UUID, UUID, TEXT, TEXT, TEXT);
CREATE FUNCTION public.admin_update_participant_profile(
  p_event_id UUID,
  p_user_id UUID,
  p_display_name TEXT,
  p_department TEXT DEFAULT NULL,
  p_designation TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_name TEXT := trim(COALESCE(p_display_name, ''));
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin privileges required.');
  END IF;

  IF char_length(v_name) < 2 OR char_length(v_name) > 80 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Display name must be between 2 and 80 characters.');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.event_participants ep
    WHERE ep.event_id = p_event_id AND ep.user_id = p_user_id
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Participant does not belong to this event.');
  END IF;

  UPDATE public.profiles
  SET display_name = v_name,
      department = NULLIF(trim(COALESCE(p_department, '')), ''),
      designation = NULLIF(trim(COALESCE(p_designation, '')), '')
  WHERE id = p_user_id;

  PERFORM public.log_game_audit(
    p_event_id,
    'participant_profile_updated',
    p_user_id,
    jsonb_build_object('display_name', v_name, 'department', p_department, 'designation', p_designation)
  );

  RETURN jsonb_build_object('ok', true, 'message', 'Participant profile updated.');
END;
$$;

-- 6e. Admin remove participant (only BEFORE allocation lock)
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
      'error', 'Cannot remove participants after Secret Santa allocation has been confirmed and locked.'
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

  IF EXISTS (SELECT 1 FROM public.santa_assignments sa WHERE sa.event_id = p_event_id) THEN
    DELETE FROM public.santa_assignments WHERE event_id = p_event_id;
    DELETE FROM public.santa_game_progress WHERE event_id = p_event_id;
  END IF;

  UPDATE public.events
  SET game_stage = 'SETUP',
      event_status = CASE WHEN event_status = 'cancelled' THEN 'cancelled' ELSE 'registration' END
  WHERE id = p_event_id;

  PERFORM public.log_game_audit(
    p_event_id,
    'participant_removed',
    p_user_id,
    '{}'::jsonb
  );

  RETURN jsonb_build_object('ok', true, 'message', 'Participant removed from this event.');
END;
$$;

-- 6f. Admin enroll participant (existing/invited user)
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
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin privileges required.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF COALESCE(v_event.allocation_locked, FALSE) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Cannot add participants after allocation is locked.');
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

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. ALLOCATION, EDIT, LOCK, AND PRE-REVEAL RESET RPCs
-- ----------------------------------------------------------------------------

-- 7a. Generate Random Secret Santa Pairs (Derangement)
DROP FUNCTION IF EXISTS public.generate_secret_santa_assignments(UUID);
CREATE FUNCTION public.generate_secret_santa_assignments(p_event_id UUID)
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

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF v_event.event_status = 'cancelled' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Cannot generate pairs for a cancelled event.');
  END IF;

  IF COALESCE(v_event.allocation_locked, FALSE) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Allocation is already locked for Challenge 1. Use Reset Before Reveal only if you need to re-allocate before reveals start.'
    );
  END IF;

  SELECT ARRAY_AGG(ep.user_id ORDER BY random())
  INTO v_participants
  FROM public.event_participants ep
  WHERE ep.event_id = p_event_id
    AND ep.approval_status = 'approved';

  v_count := COALESCE(array_length(v_participants, 1), 0);
  IF v_count < 2 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'At least 2 approved participants are required to generate pairs.');
  END IF;

  DELETE FROM public.santa_assignments WHERE event_id = p_event_id;
  DELETE FROM public.santa_game_progress WHERE event_id = p_event_id;
  DELETE FROM public.gifts WHERE event_id = p_event_id;

  FOR v_i IN 1..v_count LOOP
    INSERT INTO public.santa_assignments (event_id, giver_id, receiver_id)
    VALUES (
      p_event_id,
      v_participants[v_i],
      v_participants[CASE WHEN v_i = v_count THEN 1 ELSE v_i + 1 END]
    );
  END LOOP;

  INSERT INTO public.gifts (event_id, santa_id, receiver_id, gift_status)
  SELECT a.event_id, a.giver_id, a.receiver_id, 'planning'
  FROM public.santa_assignments a
  WHERE a.event_id = p_event_id
  ON CONFLICT DO NOTHING;

  UPDATE public.events
  SET event_status = 'allocation',
      game_stage = 'PAIRS_GENERATED',
      allocation_locked = FALSE,
      allocation_locked_at = NULL
  WHERE id = p_event_id;

  PERFORM public.log_game_audit(
    p_event_id,
    'pairs_generated',
    p_event_id,
    jsonb_build_object('participant_count', v_count)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'assigned_count', v_count,
    'game_stage', 'PAIRS_GENERATED',
    'message', 'Random Secret Santa pairs generated! Review or edit pairs, then confirm & lock before Challenge 1.'
  );
END;
$$;

-- 7b. Admin save manual assignment edits / swaps (only before allocation lock)
DROP FUNCTION IF EXISTS public.admin_update_assignments(UUID, JSONB);
CREATE FUNCTION public.admin_update_assignments(
  p_event_id UUID,
  p_assignments JSONB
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
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only an admin can edit Secret Santa assignments.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF COALESCE(v_event.allocation_locked, FALSE) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Assignments are locked because Challenge 1 has started.'
    );
  END IF;

  IF v_event.revealed_at IS NOT NULL OR v_event.game_stage IN ('SANTA_REVEALED', 'COMPLETED') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Assignments cannot be modified after Secret Santas have been revealed.');
  END IF;

  IF p_assignments IS NULL OR jsonb_typeof(p_assignments) <> 'array' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid assignments payload.');
  END IF;

  CREATE TEMP TABLE _tmp_edited_pairs ON COMMIT DROP AS
  SELECT
    (item->>'santa_id')::UUID AS santa_id,
    (item->>'recipient_id')::UUID AS recipient_id
  FROM jsonb_array_elements(p_assignments) AS item;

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

  DELETE FROM public.santa_assignments WHERE event_id = p_event_id;
  DELETE FROM public.santa_game_progress WHERE event_id = p_event_id;
  DELETE FROM public.gifts WHERE event_id = p_event_id;

  INSERT INTO public.santa_assignments (event_id, giver_id, receiver_id)
  SELECT p_event_id, tp.santa_id, tp.recipient_id
  FROM _tmp_edited_pairs tp;

  INSERT INTO public.gifts (event_id, santa_id, receiver_id, gift_status)
  SELECT a.event_id, a.giver_id, a.receiver_id, 'planning'
  FROM public.santa_assignments a
  WHERE a.event_id = p_event_id
  ON CONFLICT DO NOTHING;

  UPDATE public.events
  SET event_status = 'allocation',
      game_stage = 'PAIRS_GENERATED'
  WHERE id = p_event_id;

  PERFORM public.log_game_audit(
    p_event_id,
    'pairs_manually_updated',
    p_event_id,
    jsonb_build_object('pair_count', v_input_count)
  );

  RETURN jsonb_build_object('ok', true, 'assigned_count', v_input_count);
END;
$$;

-- 7c. Lock Allocation & Open Challenge 1 + Notify All Approved Participants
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
      'error', 'Invalid allocation state. Generate or validate random pairs for all approved participants before locking.'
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

  -- Notify every approved participant that Challenge 1 (Find Your Secret Santa) is now open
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
    jsonb_build_object('pair_count', v_assignment_count)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'already_locked', false,
    'locked_at', v_now,
    'message', 'Allocation locked! Challenge 1 (Find Your Secret Santa) is now active for all approved participants.'
  );
END;
$$;

-- 7d. Explicit Admin Game Reset Before Reveal
DROP FUNCTION IF EXISTS public.admin_reset_allocation_lock(UUID, BOOLEAN);
CREATE FUNCTION public.admin_reset_allocation_lock(
  p_event_id UUID,
  p_clear_guesses BOOLEAN DEFAULT TRUE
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
    RETURN jsonb_build_object('ok', false, 'error', 'Admin privileges required.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF v_event.revealed_at IS NOT NULL OR v_event.game_stage IN ('SANTA_REVEALED', 'COMPLETED') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Cannot reset allocation after Secret Santas have been revealed.');
  END IF;

  IF p_clear_guesses THEN
    UPDATE public.santa_game_progress
    SET guessed_santa_id = NULL,
        guess_message = NULL,
        guess_is_correct = NULL,
        guessed_at = NULL
    WHERE event_id = p_event_id;
  END IF;

  UPDATE public.events
  SET allocation_locked = FALSE,
      allocation_locked_at = NULL,
      event_status = 'allocation',
      game_stage = 'PAIRS_GENERATED'
  WHERE id = p_event_id;

  PERFORM public.log_game_audit(
    p_event_id,
    'allocation_reset_before_reveal',
    p_event_id,
    jsonb_build_object('cleared_guesses', p_clear_guesses)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Allocation unlocked for editing. Any existing Challenge 1 guesses were cleared cleanly.'
  );
END;
$$;

-- 7e. Assigned receiver lookup (post-lock only)
DROP FUNCTION IF EXISTS public.get_my_assignment(UUID);
CREATE FUNCTION public.get_my_assignment(p_event_id UUID)
RETURNS TABLE (
  receiver_id UUID,
  display_name TEXT,
  avatar_url TEXT,
  department TEXT,
  designation TEXT,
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
    p.designation,
    p.wishlist,
    p.gift_preferences
  FROM public.santa_assignments a
  JOIN public.events e ON e.id = a.event_id
  JOIN public.profiles p ON p.id = a.receiver_id
  WHERE a.event_id = p_event_id
    AND a.giver_id = auth.uid()
    AND (
      COALESCE(e.allocation_locked, FALSE) = TRUE
      OR e.event_status = ANY (ARRAY['active'::text, 'revealed'::text, 'completed'::text])
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. CHALLENGE 1: FIND YOUR SECRET SANTA & ADMIN MONITORING
-- ----------------------------------------------------------------------------

-- 8a. Candidate list for guessing (approved members except caller)
DROP FUNCTION IF EXISTS public.get_event_candidates_for_guess(UUID);
CREATE FUNCTION public.get_event_candidates_for_guess(p_event_id UUID)
RETURNS TABLE (
  user_id UUID,
  display_name TEXT,
  avatar_url TEXT,
  department TEXT,
  designation TEXT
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
    ep.user_id,
    p.display_name,
    p.avatar_url,
    p.department,
    p.designation
  FROM public.event_participants ep
  JOIN public.profiles p ON p.id = ep.user_id
  WHERE ep.event_id = p_event_id
    AND ep.approval_status = 'approved'
    AND ep.user_id <> auth.uid()
  ORDER BY p.display_name ASC;
END;
$$;

-- 8b. Submit Challenge 1 guess (single final submission + private Santa notification)
DROP FUNCTION IF EXISTS public.submit_santa_guess(UUID, UUID, TEXT);
CREATE FUNCTION public.submit_santa_guess(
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
  v_receiver_name TEXT;
  v_trimmed_msg TEXT := NULLIF(trim(COALESCE(p_guess_message, '')), '');
  v_is_correct BOOLEAN;
  v_now TIMESTAMPTZ := pg_catalog.now();
BEGIN
  IF v_user_id IS NULL OR NOT public.is_approved_member(p_event_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only approved event participants can submit Challenge 1.');
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id;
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

  SELECT display_name INTO v_receiver_name FROM public.profiles WHERE id = v_user_id;

  -- Privately notify ONLY the receiver's true Secret Santa that their receiver submitted a guess
  -- (does not expose guess correctness or reveal Santa to the receiver)
  PERFORM public.create_game_notification(
    p_event_id,
    v_assignment.giver_id,
    'santa_guess_submitted',
    'Your receiver submitted their Secret Santa guess!',
    COALESCE(v_receiver_name, 'Your receiver') || ' submitted a guess in Find Your Secret Santa. You will see it once the official reveal goes live.',
    '/my-secret-santa',
    NULL
  );

  PERFORM public.log_game_audit(
    p_event_id,
    'challenge1_guess_submitted',
    v_user_id,
    jsonb_build_object('submitted_at', v_now)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'submitted_at', v_now,
    'message', 'Your Secret Santa guess has been recorded! Your Santa will be revealed when the Admin initiates the official reveal.'
  );
END;
$$;

-- 8c. Admin Challenge 1 progress table
DROP FUNCTION IF EXISTS public.admin_get_challenge1_progress(UUID);
CREATE FUNCTION public.admin_get_challenge1_progress(p_event_id UUID)
RETURNS TABLE (
  user_id UUID,
  display_name TEXT,
  email TEXT,
  department TEXT,
  designation TEXT,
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
    p.designation,
    p.avatar_url,
    CASE WHEN sgp.guessed_at IS NOT NULL THEN 'completed' ELSE 'pending' END AS guess_status,
    sgp.guessed_at AS submitted_at
  FROM public.event_participants ep
  JOIN public.profiles p ON p.id = ep.user_id
  LEFT JOIN auth.users au ON au.id = ep.user_id
  LEFT JOIN public.santa_game_progress sgp
    ON sgp.event_id = ep.event_id
   AND sgp.receiver_id = ep.user_id
  WHERE ep.event_id = p_event_id
    AND ep.approval_status = 'approved'
  ORDER BY (sgp.guessed_at IS NULL) DESC, p.display_name ASC;
END;
$$;

-- ----------------------------------------------------------------------------
-- 9. ADMIN-CONTROLLED GLOBAL REVEAL (Atomic, Idempotent, 100% Completion Gate)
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

  -- Notify all approved participants simultaneously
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
    jsonb_build_object('revealed_at', v_now, 'assignment_count', v_assignment_count)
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

DROP FUNCTION IF EXISTS public.get_my_santa_identity(UUID);
CREATE FUNCTION public.get_my_santa_identity(p_event_id UUID)
RETURNS TABLE (
  santa_id UUID,
  display_name TEXT,
  avatar_url TEXT,
  department TEXT,
  designation TEXT,
  revealed_at TIMESTAMPTZ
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
    p.id AS santa_id,
    p.display_name,
    p.avatar_url,
    p.department,
    p.designation,
    e.revealed_at
  FROM public.santa_assignments a
  JOIN public.events e ON e.id = a.event_id
  JOIN public.profiles p ON p.id = a.giver_id
  WHERE a.event_id = p_event_id
    AND a.receiver_id = auth.uid()
    AND e.game_stage IN ('SANTA_REVEALED', 'COMPLETED')
    AND e.event_status = ANY (ARRAY['revealed'::text, 'completed'::text])
    AND e.revealed_at IS NOT NULL;
END;
$$;

-- ----------------------------------------------------------------------------
-- 10. CHALLENGE 2: GIVE A DARE (Title + Description, Change Request, Proof, Review)
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.create_santa_dare(UUID, TEXT);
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
  IF NOT FOUND OR v_event.game_stage NOT IN ('SANTA_REVEALED', 'COMPLETED') OR v_event.revealed_at IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Challenge 2 (Give a Dare) unlocks only after the Admin reveals all Secret Santas.');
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
  IF NOT FOUND OR v_event.game_stage NOT IN ('SANTA_REVEALED', 'COMPLETED') THEN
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
    COALESCE(v_receiver_name, 'Your Receiver') || ' requested a different dare',
    'Reason: ' || v_reason || '. Please update their Dare Challenge.',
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

  IF v_progress.dare_status = 'change_requested' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Waiting for your Secret Santa to assign an updated Dare.');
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

  SELECT display_name INTO v_receiver_name FROM public.profiles WHERE id = v_user_id;

  -- Notify Admins for dare approval
  FOR v_admin_id IN
    SELECT p.id FROM public.profiles p WHERE p.role = 'admin'
  LOOP
    PERFORM public.create_game_notification(
      p_event_id,
      v_admin_id,
      'dare_completed',
      'Dare proof awaiting review: ' || COALESCE(v_receiver_name, 'Participant'),
      COALESCE(v_receiver_name, 'A participant') || ' completed their dare ("' || COALESCE(v_progress.dare_title, 'Secret Santa Dare') || '"). Review in Dare Management.',
      '/admin/dares',
      v_user_id
    );
  END LOOP;

  PERFORM public.log_game_audit(
    p_event_id,
    'dare_proof_submitted',
    v_user_id,
    jsonb_build_object('dare_title', v_progress.dare_title)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Dare proof submitted! Awaiting Admin approval before the Gift stage unlocks.'
  );
END;
$$;

DROP FUNCTION IF EXISTS public.admin_review_dare(UUID, UUID, TEXT, TEXT);
CREATE FUNCTION public.admin_review_dare(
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
  v_receiver_name TEXT;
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

  SELECT display_name INTO v_receiver_name FROM public.profiles WHERE id = p_receiver_id;

  IF p_decision = 'approved' THEN
    PERFORM public.create_game_notification(
      p_event_id,
      p_receiver_id,
      'dare_approved',
      'Your Dare was approved!',
      'Your dare completion has been approved! Your Secret Santa can now prepare and deliver your gift.',
      '/gift-received',
      auth.uid()
    );
    PERFORM public.create_game_notification(
      p_event_id,
      v_progress.santa_id,
      'dare_approved',
      COALESCE(v_receiver_name, 'Your Receiver') || '''s Dare is approved!',
      'Gift delivery is now unlocked for ' || COALESCE(v_receiver_name, 'your Receiver') || ' (budget ₹300–₹500).',
      '/my-gift',
      auth.uid()
    );
  ELSE
    PERFORM public.create_game_notification(
      p_event_id,
      p_receiver_id,
      'dare_rejected',
      'Dare submission needs an update',
      COALESCE('Review note: ' || v_note, 'Please resubmit updated dare proof for review.'),
      '/dare-challenge',
      auth.uid()
    );
  END IF;

  PERFORM public.log_game_audit(
    p_event_id,
    'dare_' || p_decision,
    p_receiver_id,
    jsonb_build_object('review_note', v_note)
  );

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
DROP FUNCTION IF EXISTS public.mark_gift_received(UUID, TEXT);
CREATE FUNCTION public.mark_gift_received(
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
  v_gift RECORD;
  v_receiver_name TEXT;
  v_note TEXT := NULLIF(trim(COALESCE(p_gift_received_note, '')), '');
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_total_pairs INTEGER;
  v_received_pairs INTEGER;
  v_admin_id UUID;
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

  SELECT * INTO v_gift
  FROM public.gifts g
  WHERE g.event_id = p_event_id
    AND g.santa_id = v_progress.santa_id
  FOR UPDATE;

  IF COALESCE(v_gift.gift_status, 'planning') NOT IN ('delivered', 'received') THEN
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

  IF v_gift.id IS NOT NULL THEN
    UPDATE public.gifts
    SET gift_status = 'received',
        received_at = v_now,
        confirmed_by = v_user_id
    WHERE id = v_gift.id;
  END IF;

  SELECT display_name INTO v_receiver_name FROM public.profiles WHERE id = v_user_id;

  -- Notify Secret Santa and Admins
  PERFORM public.create_game_notification(
    p_event_id,
    v_progress.santa_id,
    'gift_received',
    COALESCE(v_receiver_name, 'Your Receiver') || ' confirmed Gift Received!',
    COALESCE(v_note, 'Thank you for making Secret Santa 2026 special!'),
    '/my-gift',
    v_user_id
  );

  FOR v_admin_id IN
    SELECT p.id FROM public.profiles p WHERE p.role = 'admin'
  LOOP
    PERFORM public.create_game_notification(
      p_event_id,
      v_admin_id,
      'gift_received',
      'Gift Received confirmed by ' || COALESCE(v_receiver_name, 'Participant'),
      COALESCE(v_receiver_name, 'A participant') || ' clicked "I Received My Gift".',
      '/admin/gifts',
      v_user_id
    );
  END LOOP;

  SELECT COUNT(*), COUNT(*) FILTER (WHERE sgp.gift_received = TRUE)
  INTO v_total_pairs, v_received_pairs
  FROM public.santa_game_progress sgp
  WHERE sgp.event_id = p_event_id;

  IF v_total_pairs > 0 AND v_received_pairs = v_total_pairs THEN
    UPDATE public.events
    SET game_stage = 'COMPLETED',
        event_status = 'completed'
    WHERE id = p_event_id;
  END IF;

  PERFORM public.log_game_audit(
    p_event_id,
    'gift_received_confirmed',
    v_user_id,
    jsonb_build_object('received_at', v_now, 'all_completed', v_total_pairs > 0 AND v_received_pairs = v_total_pairs)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'gift_received_at', v_now,
    'message', 'Gift receipt confirmed! Your Secret Santa and Admin have been notified.'
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 12. QUERY RPCs (Receiver, Santa Duty, Admin Monitor, Gift Progress, Notifications)
-- ----------------------------------------------------------------------------

-- Update get_admin_gift_progress to include received status & wrapped/received counts cleanly
DROP FUNCTION IF EXISTS public.get_admin_gift_progress(UUID);
CREATE FUNCTION public.get_admin_gift_progress(p_event_id UUID)
RETURNS TABLE (
  santa_id UUID,
  display_name TEXT,
  avatar_url TEXT,
  department TEXT,
  designation TEXT,
  gift_status TEXT,
  purchased_at TIMESTAMPTZ,
  wrapped_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ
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
    ep.user_id AS santa_id,
    p.display_name,
    p.avatar_url,
    p.department,
    p.designation,
    COALESCE(g.gift_status, 'planning') AS gift_status,
    g.purchased_at,
    g.wrapped_at,
    g.delivered_at,
    COALESCE(g.received_at, sgp.gift_received_at) AS received_at
  FROM public.event_participants ep
  JOIN public.profiles p ON p.id = ep.user_id
  LEFT JOIN public.gifts g ON g.event_id = ep.event_id AND g.santa_id = ep.user_id
  LEFT JOIN public.santa_game_progress sgp ON sgp.event_id = ep.event_id AND sgp.santa_id = ep.user_id
  WHERE ep.event_id = p_event_id
    AND ep.approval_status = 'approved'
  ORDER BY p.display_name ASC;
END;
$$;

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
    CASE WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') AND e.revealed_at IS NOT NULL THEN sgp.dare_title ELSE NULL END AS dare_title,
    CASE WHEN e.game_stage IN ('SANTA_REVEALED', 'COMPLETED') AND e.revealed_at IS NOT NULL THEN sgp.dare_text ELSE NULL END AS dare_text,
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

DROP FUNCTION IF EXISTS public.get_my_santa_duty_state(UUID);
CREATE FUNCTION public.get_my_santa_duty_state(p_event_id UUID)
RETURNS TABLE (
  receiver_id UUID,
  receiver_name TEXT,
  receiver_avatar_url TEXT,
  receiver_department TEXT,
  receiver_designation TEXT,
  game_stage TEXT,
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

DROP FUNCTION IF EXISTS public.get_event_gift_received_board(UUID);
CREATE FUNCTION public.get_event_gift_received_board(p_event_id UUID)
RETURNS TABLE (
  user_id UUID,
  display_name TEXT,
  avatar_url TEXT,
  department TEXT,
  designation TEXT,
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
    p.designation,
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

DROP FUNCTION IF EXISTS public.admin_get_game_flow(UUID);
CREATE FUNCTION public.admin_get_game_flow(p_event_id UUID)
RETURNS TABLE (
  assignment_id UUID,
  santa_id UUID,
  santa_name TEXT,
  santa_email TEXT,
  santa_department TEXT,
  santa_designation TEXT,
  santa_avatar_url TEXT,
  recipient_id UUID,
  recipient_name TEXT,
  recipient_email TEXT,
  recipient_department TEXT,
  recipient_designation TEXT,
  recipient_avatar_url TEXT,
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
    s.designation AS santa_designation,
    s.avatar_url AS santa_avatar_url,
    sa.receiver_id AS recipient_id,
    r.display_name AS recipient_name,
    ru.email::TEXT AS recipient_email,
    r.department AS recipient_department,
    r.designation AS recipient_designation,
    r.avatar_url AS recipient_avatar_url,
    gp.display_name AS guessed_santa_name,
    sgp.guess_message,
    sgp.guess_is_correct,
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

-- ----------------------------------------------------------------------------
-- 13. NOTIFICATION & AUDIT LOG RPCs
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_my_notifications(UUID, INTEGER);
CREATE FUNCTION public.get_my_notifications(
  p_event_id UUID DEFAULT NULL,
  p_limit INTEGER DEFAULT 50
)
RETURNS TABLE (
  id UUID,
  event_id UUID,
  type TEXT,
  title TEXT,
  message TEXT,
  action_url TEXT,
  is_read BOOLEAN,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    n.id,
    n.event_id,
    n.type,
    n.title,
    n.message,
    n.action_url,
    n.is_read,
    n.read_at,
    n.created_at
  FROM public.notifications n
  WHERE n.recipient_id = auth.uid()
    AND (p_event_id IS NULL OR n.event_id = p_event_id)
  ORDER BY n.created_at DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 50), 200));
END;
$$;

DROP FUNCTION IF EXISTS public.get_unread_notification_count(UUID);
CREATE FUNCTION public.get_unread_notification_count(p_event_id UUID DEFAULT NULL)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN 0;
  END IF;

  SELECT COUNT(*)::INTEGER INTO v_count
  FROM public.notifications n
  WHERE n.recipient_id = auth.uid()
    AND n.is_read = FALSE
    AND (p_event_id IS NULL OR n.event_id = p_event_id);

  RETURN COALESCE(v_count, 0);
END;
$$;

DROP FUNCTION IF EXISTS public.mark_notification_read(UUID);
CREATE FUNCTION public.mark_notification_read(p_notification_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.notifications
  SET is_read = TRUE,
      read_at = COALESCE(read_at, pg_catalog.now())
  WHERE id = p_notification_id
    AND recipient_id = auth.uid();
END;
$$;

DROP FUNCTION IF EXISTS public.mark_all_notifications_read(UUID);
CREATE FUNCTION public.mark_all_notifications_read(p_event_id UUID DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.notifications
  SET is_read = TRUE,
      read_at = COALESCE(read_at, pg_catalog.now())
  WHERE recipient_id = auth.uid()
    AND is_read = FALSE
    AND (p_event_id IS NULL OR event_id = p_event_id);
END;
$$;

DROP FUNCTION IF EXISTS public.admin_send_notification(UUID, TEXT, TEXT, UUID[], TEXT);
CREATE FUNCTION public.admin_send_notification(
  p_event_id UUID,
  p_title TEXT,
  p_message TEXT,
  p_recipient_ids UUID[] DEFAULT NULL,
  p_action_url TEXT DEFAULT '/notifications'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_title TEXT := trim(COALESCE(p_title, ''));
  v_msg TEXT := trim(COALESCE(p_message, ''));
  v_member UUID;
  v_sent INTEGER := 0;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin privileges required.');
  END IF;

  IF char_length(v_title) < 2 OR char_length(v_title) > 120 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Title must be between 2 and 120 characters.');
  END IF;

  IF char_length(v_msg) < 2 OR char_length(v_msg) > 1000 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Message must be between 2 and 1000 characters.');
  END IF;

  IF p_recipient_ids IS NOT NULL AND array_length(p_recipient_ids, 1) > 0 THEN
    FOREACH v_member IN ARRAY p_recipient_ids LOOP
      PERFORM public.create_game_notification(
        p_event_id,
        v_member,
        'admin_announcement',
        v_title,
        v_msg,
        COALESCE(NULLIF(trim(COALESCE(p_action_url, '')), ''), '/notifications'),
        auth.uid()
      );
      v_sent := v_sent + 1;
    END LOOP;
  ELSE
    FOR v_member IN
      SELECT ep.user_id FROM public.event_participants ep
      WHERE ep.event_id = p_event_id AND ep.approval_status = 'approved'
    LOOP
      PERFORM public.create_game_notification(
        p_event_id,
        v_member,
        'admin_announcement',
        v_title,
        v_msg,
        COALESCE(NULLIF(trim(COALESCE(p_action_url, '')), ''), '/notifications'),
        auth.uid()
      );
      v_sent := v_sent + 1;
    END LOOP;
  END IF;

  PERFORM public.log_game_audit(
    p_event_id,
    'admin_announcement_sent',
    p_event_id,
    jsonb_build_object('title', v_title, 'recipient_count', v_sent)
  );

  RETURN jsonb_build_object('ok', true, 'sent_count', v_sent);
END;
$$;

DROP FUNCTION IF EXISTS public.admin_get_audit_logs(UUID, INTEGER);
CREATE FUNCTION public.admin_get_audit_logs(
  p_event_id UUID,
  p_limit INTEGER DEFAULT 100
)
RETURNS TABLE (
  id UUID,
  event_id UUID,
  actor_id UUID,
  actor_name TEXT,
  action TEXT,
  target_id UUID,
  details JSONB,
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
    l.id,
    l.event_id,
    l.actor_id,
    p.display_name AS actor_name,
    l.action,
    l.target_id,
    l.details,
    l.created_at
  FROM public.game_audit_logs l
  LEFT JOIN public.profiles p ON p.id = l.actor_id
  WHERE l.event_id = p_event_id
  ORDER BY l.created_at DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 100), 300));
END;
$$;

DROP FUNCTION IF EXISTS public.admin_get_notification_overview(UUID, INTEGER);
CREATE FUNCTION public.admin_get_notification_overview(
  p_event_id UUID,
  p_limit INTEGER DEFAULT 100
)
RETURNS TABLE (
  id UUID,
  recipient_id UUID,
  recipient_name TEXT,
  type TEXT,
  title TEXT,
  message TEXT,
  is_read BOOLEAN,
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
    n.id,
    n.recipient_id,
    p.display_name AS recipient_name,
    n.type,
    n.title,
    n.message,
    n.is_read,
    n.created_at
  FROM public.notifications n
  LEFT JOIN public.profiles p ON p.id = n.recipient_id
  WHERE n.event_id = p_event_id
  ORDER BY n.created_at DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 100), 300));
END;
$$;

-- ----------------------------------------------------------------------------
-- 14. SANTA MESSAGES POLICY (No thank-you before Global SANTA_REVEALED)
-- ----------------------------------------------------------------------------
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
-- 15. EXPLICIT FUNCTION EXECUTE PERMISSIONS
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.admin_update_event(UUID, TEXT, TEXT, INTEGER, INTEGER, TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_update_event(UUID, TEXT, TEXT, INTEGER, INTEGER, TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_get_participants(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_get_participants(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_update_participant_status(UUID, TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_update_participant_status(UUID, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_update_participant_profile(UUID, UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_update_participant_profile(UUID, UUID, TEXT, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_remove_participant(UUID, UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_remove_participant(UUID, UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_enroll_participant(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_enroll_participant(UUID, UUID, TEXT) TO authenticated;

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

REVOKE ALL ON FUNCTION public.create_santa_dare(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_santa_dare(UUID, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.request_different_dare(UUID, TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.request_different_dare(UUID, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.submit_dare_proof(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submit_dare_proof(UUID, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_review_dare(UUID, UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_review_dare(UUID, UUID, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.mark_gift_received(UUID, TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mark_gift_received(UUID, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.get_admin_gift_progress(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_admin_gift_progress(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.get_my_receiver_game_state(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_receiver_game_state(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.get_my_santa_duty_state(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_santa_duty_state(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.get_event_gift_received_board(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_event_gift_received_board(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_get_game_flow(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_get_game_flow(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.get_my_notifications(UUID, INTEGER) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_notifications(UUID, INTEGER) TO authenticated;

REVOKE ALL ON FUNCTION public.get_unread_notification_count(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_unread_notification_count(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.mark_notification_read(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mark_notification_read(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.mark_all_notifications_read(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_send_notification(UUID, TEXT, TEXT, UUID[], TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_send_notification(UUID, TEXT, TEXT, UUID[], TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_get_audit_logs(UUID, INTEGER) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_get_audit_logs(UUID, INTEGER) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_get_notification_overview(UUID, INTEGER) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_get_notification_overview(UUID, INTEGER) TO authenticated;

COMMIT;
