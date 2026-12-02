-- Include participant email from auth.users in public.admin_get_participants(UUID) output.
BEGIN;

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
  LEFT JOIN auth.users au ON au.id = ep.user_id
  WHERE ep.event_id = p_event_id
  ORDER BY ep.joined_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_get_participants(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_get_participants(UUID) TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
