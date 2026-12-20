-- ============================================================================
-- Fix Infinite Recursion in RLS Policies for public.flocks
-- ============================================================================
-- Breaks both circular policy loops for authenticated users:
--   1. public.flocks <-> public.flock_invites
--   2. public.flocks <-> public.flock_members
--
-- SECURITY DEFINER helpers run with definer privileges (bypassing RLS inside
-- the predicate) so policy evaluation terminates cleanly without weakening
-- public/private visibility rules.
-- ============================================================================

-- 1. SECURITY DEFINER helpers
CREATE OR REPLACE FUNCTION public.is_flock_creator(p_flock_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_user_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.flocks f
    WHERE f.id = p_flock_id AND f.creator_user_id = p_user_id
  );
$$;

CREATE OR REPLACE FUNCTION public.is_flock_organizer(p_flock_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_user_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.flocks f
    WHERE f.id = p_flock_id AND f.organizer_id = p_user_id
  );
$$;

CREATE OR REPLACE FUNCTION public.is_flock_active_member(p_flock_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_user_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.flock_members fm
    WHERE fm.flock_id = p_flock_id
      AND fm.user_id = p_user_id
      AND fm.status IN ('queued', 'waitlisted', 'awaiting_payment', 'paid')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_flock_invited_user(
  p_flock_id UUID,
  p_user_id UUID,
  p_email TEXT
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (p_user_id IS NOT NULL OR coalesce(p_email, '') <> '') AND EXISTS (
    SELECT 1 FROM public.flock_invites fi
    WHERE fi.flock_id = p_flock_id
      AND (
        (p_user_id IS NOT NULL AND fi.invited_user_id = p_user_id)
        OR (
          fi.invited_email IS NOT NULL
          AND coalesce(p_email, '') <> ''
          AND lower(fi.invited_email) = lower(p_email)
        )
      )
  );
$$;

-- Restrict execute only where appropriate; RLS predicates run as calling role
REVOKE ALL ON FUNCTION public.is_flock_creator(UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_flock_organizer(UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_flock_active_member(UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_flock_invited_user(UUID, UUID, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.is_flock_creator(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_flock_organizer(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_flock_active_member(UUID, UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_flock_invited_user(UUID, UUID, TEXT) TO anon, authenticated;

-- 2. Rewrite public.flocks SELECT policy without direct subqueries
DROP POLICY IF EXISTS "Public can view active flocks" ON public.flocks;
CREATE POLICY "Public can view active flocks"
  ON public.flocks FOR SELECT
  USING (
    public.has_role(auth.uid(), 'admin')
    OR (
      status <> 'draft'
      AND (
        visibility = 'public'
        OR creator_user_id = auth.uid()
        OR public.is_flock_active_member(id, auth.uid())
        OR public.is_flock_invited_user(id, auth.uid(), auth.jwt() ->> 'email')
      )
    )
  );

-- 3. Rewrite public.flock_invites ALL policy without querying public.flocks directly
DROP POLICY IF EXISTS "Creators and admins manage flock invites" ON public.flock_invites;
CREATE POLICY "Creators and admins manage flock invites"
  ON public.flock_invites FOR ALL
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR public.is_flock_creator(flock_id, auth.uid())
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'admin')
    OR public.is_flock_creator(flock_id, auth.uid())
  );

-- 4. Rewrite public.flock_members SELECT policy without querying public.flocks directly
DROP POLICY IF EXISTS "Members read own or same flock rows" ON public.flock_members;
CREATE POLICY "Members read own or same flock rows"
  ON public.flock_members FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    OR public.has_role(auth.uid(), 'admin')
    OR public.is_flock_organizer(flock_id, auth.uid())
  );
