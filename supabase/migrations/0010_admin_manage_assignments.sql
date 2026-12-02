-- Admin viewing and updating Secret Santa assignments atomically.
BEGIN;

DROP FUNCTION IF EXISTS public.admin_get_assignments(UUID);

CREATE FUNCTION public.admin_get_assignments(p_event_id UUID)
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
  recipient_avatar_url TEXT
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
    r.avatar_url AS recipient_avatar_url
  FROM public.santa_assignments sa
  JOIN public.profiles s ON s.id = sa.giver_id
  JOIN public.profiles r ON r.id = sa.receiver_id
  LEFT JOIN auth.users su ON su.id = sa.giver_id
  LEFT JOIN auth.users ru ON ru.id = sa.receiver_id
  WHERE sa.event_id = p_event_id
  ORDER BY s.display_name ASC;
END;
$$;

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
    RETURN jsonb_build_object('ok', false, 'error', 'Every approved participant must be assigned exactly one Santa and one Receiver.');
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

  DELETE FROM public.santa_assignments
  WHERE event_id = p_event_id;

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
    'message', 'Secret Santa assignments updated for ' || v_pair_count || ' participants.'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_get_assignments(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_get_assignments(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_update_assignments(UUID, JSONB) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_update_assignments(UUID, JSONB) TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
