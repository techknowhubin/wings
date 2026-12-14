-- Ensure single role per user and resilient admin_change_user_role / admin_assign_super_admin RPCs

-- 1. Deduplicate user_roles keeping highest-priority role (admin > host > hub_partner > driver_partner > moderator > user)
WITH ranked AS (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY user_id
           ORDER BY CASE role::text
             WHEN 'admin' THEN 1
             WHEN 'host' THEN 2
             WHEN 'hub_partner' THEN 3
             WHEN 'driver_partner' THEN 4
             WHEN 'moderator' THEN 5
             WHEN 'user' THEN 6
             ELSE 7
           END ASC,
           created_at DESC
         ) AS rn
  FROM public.user_roles
)
DELETE FROM public.user_roles
WHERE id IN (SELECT id FROM ranked WHERE rn > 1);

-- Ensure unique constraint on user_id exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.user_roles'::regclass
      AND conname = 'user_roles_user_id_unique'
  ) THEN
    ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_user_id_unique UNIQUE (user_id);
  END IF;
END $$;

-- 2. Redefine admin_change_user_role using delete+insert so it never fails on constraint name differences
CREATE OR REPLACE FUNCTION public.admin_change_user_role(
  p_target_user_id uuid,
  p_new_role       public.app_role,
  p_reason         text DEFAULT NULL,
  p_actor_id       uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old_role public.app_role;
BEGIN
  IF auth.role() <> 'service_role' AND NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Unauthorized: admin only';
  END IF;

  IF p_target_user_id = COALESCE(p_actor_id, auth.uid()) THEN
    RAISE EXCEPTION 'Admins cannot change their own role via this function';
  END IF;

  SELECT role INTO v_old_role
  FROM public.user_roles
  WHERE user_id = p_target_user_id
  LIMIT 1;

  IF v_old_role = p_new_role THEN
    RETURN jsonb_build_object('success', false, 'message', 'User already has this role');
  END IF;

  DELETE FROM public.user_roles WHERE user_id = p_target_user_id;
  INSERT INTO public.user_roles (user_id, role) VALUES (p_target_user_id, p_new_role);

  UPDATE public.profiles SET role = p_new_role WHERE id = p_target_user_id;
  UPDATE public.users SET role = p_new_role WHERE id = p_target_user_id;

  PERFORM public.log_audit_event(
    p_target_user_id,
    COALESCE(p_actor_id, auth.uid()),
    'admin_role_change',
    'user',
    p_target_user_id::text,
    NULL,
    jsonb_build_object('role', v_old_role),
    jsonb_build_object('role', p_new_role),
    jsonb_build_object('reason', p_reason)
  );

  RETURN jsonb_build_object('success', true, 'old_role', v_old_role, 'new_role', p_new_role);
END;
$$;

-- 3. Redefine admin_assign_super_admin safely as well
CREATE OR REPLACE FUNCTION public.admin_assign_super_admin(
  p_user_id  uuid,
  p_actor_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() <> 'service_role' AND NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Unauthorized: admin only';
  END IF;

  DELETE FROM public.user_roles WHERE user_id = p_user_id;
  INSERT INTO public.user_roles (user_id, role) VALUES (p_user_id, 'admin');

  UPDATE public.profiles SET role = 'admin' WHERE id = p_user_id;
  UPDATE public.users SET role = 'admin' WHERE id = p_user_id;

  PERFORM public.log_audit_event(
    p_user_id,
    COALESCE(p_actor_id, auth.uid()),
    'super_admin_assigned',
    'user',
    p_user_id::text,
    NULL,
    NULL,
    jsonb_build_object('role', 'admin'),
    NULL
  );

  RETURN jsonb_build_object('success', true);
END;
$$;
