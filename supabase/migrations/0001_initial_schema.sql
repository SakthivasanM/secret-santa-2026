-- ============================================================================
-- Secret Santa 2026 - Initial Database Schema, Constraints, Indexes & Triggers
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. PROFILES
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  avatar_url TEXT,
  department TEXT DEFAULT 'Engineering',
  wishlist TEXT,
  gift_preferences TEXT,
  role TEXT NOT NULL DEFAULT 'participant' CHECK (role IN ('admin', 'participant')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);

-- 2. EVENTS
CREATE TABLE IF NOT EXISTS public.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 3),
  description TEXT,
  min_budget_inr INTEGER NOT NULL DEFAULT 300 CHECK (min_budget_inr >= 0),
  max_budget_inr INTEGER NOT NULL DEFAULT 500 CHECK (max_budget_inr >= min_budget_inr),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL CHECK (end_date >= start_date),
  reveal_at TIMESTAMPTZ NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  status TEXT NOT NULL DEFAULT 'registration_open'
    CHECK (status IN ('draft', 'registration_open', 'locked', 'active', 'completed')),
  participants_locked BOOLEAN NOT NULL DEFAULT FALSE,
  assignments_generated BOOLEAN NOT NULL DEFAULT FALSE,
  is_revealed BOOLEAN NOT NULL DEFAULT FALSE,
  revealed_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_events_active_reveal ON public.events(is_active, is_revealed, reveal_at);

-- 3. INVITATION CODES (only hashes stored, never plaintext codes)
CREATE TABLE IF NOT EXISTS public.invitation_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  label TEXT NOT NULL CHECK (char_length(trim(label)) >= 2),
  code_prefix TEXT NOT NULL,
  code_hash TEXT NOT NULL UNIQUE,
  max_uses INTEGER NOT NULL DEFAULT 30 CHECK (max_uses > 0),
  current_uses INTEGER NOT NULL DEFAULT 0 CHECK (current_uses >= 0 AND current_uses <= max_uses),
  expires_at TIMESTAMPTZ,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_invitation_codes_event ON public.invitation_codes(event_id);
CREATE INDEX IF NOT EXISTS idx_invitation_codes_hash ON public.invitation_codes(code_hash);

-- 4. EVENT PARTICIPANTS
CREATE TABLE IF NOT EXISTS public.event_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  invitation_code_id UUID REFERENCES public.invitation_codes(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  rejected_reason TEXT,
  total_points INTEGER NOT NULL DEFAULT 0 CHECK (total_points >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (event_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_event_participants_event_status ON public.event_participants(event_id, status);
CREATE INDEX IF NOT EXISTS idx_event_participants_user ON public.event_participants(user_id);

-- 5. SANTA ASSIGNMENTS (strictly protected; admin & receivers cannot query mapping)
CREATE TABLE IF NOT EXISTS public.santa_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  santa_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CHECK (santa_id <> recipient_id),
  UNIQUE (event_id, santa_id),
  UNIQUE (event_id, recipient_id)
);

CREATE INDEX IF NOT EXISTS idx_santa_assignments_event_santa ON public.santa_assignments(event_id, santa_id);
CREATE INDEX IF NOT EXISTS idx_santa_assignments_event_recipient ON public.santa_assignments(event_id, recipient_id);

-- 6. CHALLENGES
CREATE TABLE IF NOT EXISTS public.challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  day_number INTEGER NOT NULL CHECK (day_number >= 1 AND day_number <= 30),
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 3),
  description TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 20 CHECK (points >= 0),
  due_date DATE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (event_id, day_number)
);

CREATE INDEX IF NOT EXISTS idx_challenges_event_day ON public.challenges(event_id, day_number);

-- 7. CHALLENGE SUBMISSIONS
CREATE TABLE IF NOT EXISTS public.challenge_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id UUID NOT NULL REFERENCES public.challenges(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  submission_text TEXT NOT NULL CHECK (char_length(trim(submission_text)) >= 5),
  clue_text TEXT,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('submitted', 'approved', 'flagged')),
  points_awarded INTEGER NOT NULL DEFAULT 0 CHECK (points_awarded >= 0),
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (challenge_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_challenge_submissions_user ON public.challenge_submissions(event_id, user_id);

-- 8. GIFTS (tracks Santa's gift readiness without exposing recipient_id to admin)
CREATE TABLE IF NOT EXISTS public.gifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  santa_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'preparing' CHECK (status IN ('preparing', 'ready', 'delivered')),
  gift_title TEXT,
  notes TEXT,
  budget_confirmed BOOLEAN NOT NULL DEFAULT TRUE,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (event_id, santa_id)
);

CREATE INDEX IF NOT EXISTS idx_gifts_event_status ON public.gifts(event_id, status);

-- 9. ANONYMOUS MESSAGES
CREATE TABLE IF NOT EXISTS public.anonymous_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  message_type TEXT NOT NULL DEFAULT 'general'
    CHECK (message_type IN ('welcome', 'compliment', 'clue', 'general', 'thank_you')),
  message TEXT NOT NULL CHECK (char_length(trim(message)) BETWEEN 1 AND 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CHECK (sender_id <> receiver_id)
);

CREATE INDEX IF NOT EXISTS idx_anonymous_messages_receiver ON public.anonymous_messages(event_id, receiver_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_anonymous_messages_sender ON public.anonymous_messages(event_id, sender_id, created_at DESC);

-- 10. DB-BACKED RATE LIMITS (for invitation redemption)
CREATE TABLE IF NOT EXISTS public.rate_limits (
  key TEXT PRIMARY KEY,
  attempt_count INTEGER NOT NULL DEFAULT 1,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- ============================================================================
-- TRIGGERS
-- ============================================================================

-- Generic updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_events_updated_at BEFORE UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_invitation_codes_updated_at BEFORE UPDATE ON public.invitation_codes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_event_participants_updated_at BEFORE UPDATE ON public.event_participants
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_challenges_updated_at BEFORE UPDATE ON public.challenges
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_challenge_submissions_updated_at BEFORE UPDATE ON public.challenge_submissions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_gifts_updated_at BEFORE UPDATE ON public.gifts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create participant profile on auth.users signup (never allows role from client metadata)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), split_part(COALESCE(NEW.email, 'Member'), '@', 1)),
    NEW.raw_user_meta_data ->> 'avatar_url',
    'participant'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Prevent privilege escalation on profiles.role via client updates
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

DROP TRIGGER IF EXISTS trg_protect_profile_role ON public.profiles;
CREATE TRIGGER trg_protect_profile_role
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_role();

-- Prevent modifying participants once locked or allocated
CREATE OR REPLACE FUNCTION public.prevent_participant_changes_when_locked()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_locked BOOLEAN;
  v_allocated BOOLEAN;
BEGIN
  SELECT participants_locked, assignments_generated
    INTO v_locked, v_allocated
  FROM public.events
  WHERE id = COALESCE(NEW.event_id, OLD.event_id);

  IF COALESCE(v_allocated, FALSE) THEN
    IF TG_OP = 'UPDATE' AND NEW.status = OLD.status AND NEW.user_id = OLD.user_id THEN
      -- Allow updating total_points on approved participants after allocation
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Participants cannot be added or modified after Secret Santa assignments are generated.';
  END IF;

  IF COALESCE(v_locked, FALSE) THEN
    IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status) THEN
      RAISE EXCEPTION 'Participant list is currently locked by the admin.';
    END IF;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_lock_participants ON public.event_participants;
CREATE TRIGGER trg_lock_participants
  BEFORE INSERT OR UPDATE OR DELETE ON public.event_participants
  FOR EACH ROW EXECUTE FUNCTION public.prevent_participant_changes_when_locked();

-- Seed 5 default daily challenges whenever a new event is created
CREATE OR REPLACE FUNCTION public.seed_default_challenges()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.challenges (event_id, day_number, title, description, points, due_date, is_active)
  VALUES
    (
      NEW.id,
      1,
      'Day 1: Anonymous Welcome Note',
      'Send a warm, festive anonymous welcome message to your Secret Receiver without giving away your identity!',
      20,
      NEW.start_date,
      TRUE
    ),
    (
      NEW.id,
      2,
      'Day 2: Dev Team Compliment',
      'Send one genuine compliment to your assigned receiver about their code, teamwork, or personality this year.',
      25,
      (NEW.start_date + INTERVAL '1 day')::DATE,
      TRUE
    ),
    (
      NEW.id,
      3,
      'Day 3: Mystery Identity Clue',
      'Share a fun, clever mystery clue about who you are (without making it too obvious!).',
      25,
      (NEW.start_date + INTERVAL '2 days')::DATE,
      TRUE
    ),
    (
      NEW.id,
      4,
      'Day 4: Prepare Your Christmas Gift',
      'Pick and wrap a thoughtful gift within ₹300–₹500 and update your gift status to Ready.',
      30,
      (NEW.start_date + INTERVAL '3 days')::DATE,
      TRUE
    ),
    (
      NEW.id,
      5,
      'Day 5: Gift Exchange & Santa Guess',
      'Mark your gift as Delivered and share your best guess for who your own Secret Santa is before the big reveal!',
      50,
      NEW.end_date,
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

-- Recalculate participant total_points when a submission is inserted/updated
CREATE OR REPLACE FUNCTION public.sync_participant_points()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.event_participants ep
  SET total_points = COALESCE((
    SELECT SUM(cs.points_awarded)
    FROM public.challenge_submissions cs
    WHERE cs.event_id = ep.event_id
      AND cs.user_id = ep.user_id
      AND cs.status = 'approved'
  ), 0)
  WHERE ep.event_id = COALESCE(NEW.event_id, OLD.event_id)
    AND ep.user_id = COALESCE(NEW.user_id, OLD.user_id);

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_participant_points ON public.challenge_submissions;
CREATE TRIGGER trg_sync_participant_points
  AFTER INSERT OR UPDATE OR DELETE ON public.challenge_submissions
  FOR EACH ROW EXECUTE FUNCTION public.sync_participant_points();
