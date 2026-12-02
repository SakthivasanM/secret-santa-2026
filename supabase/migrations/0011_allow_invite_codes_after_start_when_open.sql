-- ============================================================================
-- Secret Santa 2026 - Allow Invite Code Generation When start_at Has Passed
-- ============================================================================
-- Keeps requiring p_expires_at < v_event_start while v_event_start is still
-- in the future, but allows generating invite codes with a future expiry when
-- registration remains explicitly open after start_at has passed.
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
       OR (
         v_event_start IS NOT NULL
         AND v_event_start > pg_catalog.now()
         AND p_expires_at >= v_event_start
       ) THEN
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

REVOKE ALL ON FUNCTION public.generate_invitation_codes(uuid, integer, timestamp with time zone)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.generate_invitation_codes(uuid, integer, timestamp with time zone)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
