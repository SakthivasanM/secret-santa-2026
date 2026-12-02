-- ============================================================================
-- Secret Santa 2026 - Fix public.digest() in Invitation RPCs
-- ============================================================================
-- Replaces public.digest(text, 'sha256') with PostgreSQL's built-in
-- pg_catalog.sha256(pg_catalog.convert_to(..., 'UTF8')) so invitation code
-- generation and redemption work regardless of pgcrypto schema placement.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.generate_invitation_codes(
  p_event_id uuid,
  p_count integer,
  p_expires_at timestamp with time zone
)
RETURNS TABLE(invitation_code text, expires_at timestamp with time zone)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_code text;
    v_event_start timestamptz;
    v_registration_open boolean;
    v_event_status text;
    v_i integer;
BEGIN
    IF auth.uid() IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'Not authorized';
    END IF;

    IF p_count IS NULL OR p_count < 1 OR p_count > 30 THEN
        RAISE EXCEPTION 'Generate between 1 and 30 codes';
    END IF;

    SELECT e.start_at, e.registration_open, e.event_status
    INTO v_event_start, v_registration_open, v_event_status
    FROM public.events e
    WHERE e.id = p_event_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Event unavailable';
    END IF;

    IF NOT v_registration_open OR v_event_status <> 'registration' THEN
        RAISE EXCEPTION 'Registration is closed';
    END IF;

    IF p_expires_at IS NULL OR p_expires_at <= pg_catalog.now()
       OR (v_event_start IS NOT NULL AND p_expires_at >= v_event_start) THEN
        RAISE EXCEPTION 'Invalid invitation expiry date';
    END IF;

    FOR v_i IN 1..p_count LOOP
        v_code := 'SS26-' ||
            upper(substr(replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 12));

        INSERT INTO public.invitation_codes (
            event_id,
            code_hash,
            max_uses,
            used_count,
            expires_at,
            is_active,
            created_by
        )
        VALUES (
            p_event_id,
            pg_catalog.encode(
                pg_catalog.sha256(pg_catalog.convert_to(upper(trim(v_code)), 'UTF8')),
                'hex'
            ),
            1,
            0,
            p_expires_at,
            true,
            auth.uid()
        );

        invitation_code := v_code;
        expires_at := p_expires_at;
        RETURN NEXT;
    END LOOP;
END;
$function$;

CREATE OR REPLACE FUNCTION public.redeem_invitation(p_code text)
RETURNS TABLE(participant_id uuid, event_id uuid, approval_status text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_event_id uuid;
    v_participant_id uuid;
    v_code_hash text;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    IF p_code IS NULL OR char_length(trim(p_code)) < 8
       OR char_length(trim(p_code)) > 40 THEN
        RAISE EXCEPTION 'Invalid or unavailable invitation code';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
    ) THEN
        RAISE EXCEPTION 'User profile unavailable';
    END IF;

    v_code_hash := pg_catalog.encode(
        pg_catalog.sha256(pg_catalog.convert_to(upper(trim(p_code)), 'UTF8')),
        'hex'
    );

    IF EXISTS (
        SELECT 1
        FROM public.event_participants ep
        JOIN public.invitation_codes ic
          ON ic.event_id = ep.event_id
        WHERE ep.user_id = auth.uid()
          AND ic.code_hash = v_code_hash
    ) THEN
        RAISE EXCEPTION 'Already registered';
    END IF;

    -- Atomically validate and consume the invitation.
    UPDATE public.invitation_codes AS ic
    SET used_count = ic.used_count + 1
    FROM public.events AS e
    WHERE ic.event_id = e.id
      AND ic.code_hash = v_code_hash
      AND ic.is_active = true
      AND ic.used_count < ic.max_uses
      AND (ic.expires_at IS NULL OR ic.expires_at > pg_catalog.now())
      AND e.registration_open = true
      AND e.event_status = 'registration'
    RETURNING ic.event_id INTO v_event_id;

    IF v_event_id IS NULL THEN
        RAISE EXCEPTION 'Invalid or unavailable invitation code';
    END IF;

    INSERT INTO public.event_participants (
        event_id,
        user_id,
        approval_status
    )
    VALUES (
        v_event_id,
        auth.uid(),
        'pending'
    )
    ON CONFLICT (event_id, user_id) DO NOTHING
    RETURNING id INTO v_participant_id;

    IF v_participant_id IS NULL THEN
        RAISE EXCEPTION 'Already registered';
    END IF;

    RETURN QUERY
    SELECT
        ep.id,
        ep.event_id,
        ep.approval_status
    FROM public.event_participants ep
    WHERE ep.id = v_participant_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.generate_invitation_codes(uuid, integer, timestamp with time zone)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.generate_invitation_codes(uuid, integer, timestamp with time zone)
  TO authenticated;

REVOKE ALL ON FUNCTION public.redeem_invitation(text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.redeem_invitation(text)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
