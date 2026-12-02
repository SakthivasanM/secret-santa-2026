-- Fix PostgreSQL 42702 ("column reference \"event_id\" is ambiguous") inside public.redeem_invitation(text).
-- Cause: RETURNS TABLE(..., event_id uuid, ...) exposes an implicit PL/pgSQL OUT variable named event_id,
-- which collides with ON CONFLICT (event_id, user_id).
-- Fix: Enable `#variable_conflict use_column` and target the explicit unique constraint
-- `event_participants_event_id_user_id_key`.

BEGIN;

CREATE OR REPLACE FUNCTION public.redeem_invitation(p_code text)
RETURNS TABLE(participant_id uuid, event_id uuid, approval_status text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
#variable_conflict use_column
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
    ON CONFLICT ON CONSTRAINT event_participants_event_id_user_id_key DO NOTHING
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

REVOKE ALL ON FUNCTION public.redeem_invitation(text)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.redeem_invitation(text)
    TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
