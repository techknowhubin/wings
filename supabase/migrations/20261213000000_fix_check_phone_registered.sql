-- Upgrade check_phone_registered to normalize digits (last 10 digits)
-- and check phone_auth_users, profiles, and auth.users safely via SECURITY DEFINER.

CREATE OR REPLACE FUNCTION public.check_phone_registered(check_phone text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  digits text;
  last10 text;
  is_registered boolean := false;
BEGIN
  digits := regexp_replace(coalesce(check_phone, ''), '\D', '', 'g');
  IF length(digits) < 10 THEN
    RETURN false;
  END IF;
  last10 := right(digits, 10);

  SELECT (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 10) = last10
    )
    OR EXISTS (
      SELECT 1
      FROM public.phone_auth_users pau
      WHERE right(regexp_replace(coalesce(pau.phone, ''), '\D', '', 'g'), 10) = last10
    )
    OR EXISTS (
      SELECT 1
      FROM auth.users u
      WHERE right(regexp_replace(coalesce(u.phone, ''), '\D', '', 'g'), 10) = last10
        AND (u.deleted_at IS NULL OR u.deleted_at > now())
    )
  ) INTO is_registered;

  RETURN coalesce(is_registered, false);
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_phone_registered(text) TO anon, authenticated;
