-- ============================================================================
-- Flock Visibility (Public / Private) & Invite-Only Access Control
-- ============================================================================

-- 1. Add visibility to flock_proposals (default 'private' for user-created trips)
ALTER TABLE public.flock_proposals
  ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'private'
  CHECK (visibility IN ('public', 'private'));

-- 2. Add visibility & invite_code to flocks
-- Existing admin-created / published flocks remain 'public' by default;
-- user-created flocks launched from proposals receive p.visibility ('private' by default).
ALTER TABLE public.flocks
  ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'public'
  CHECK (visibility IN ('public', 'private')),
  ADD COLUMN IF NOT EXISTS invite_code TEXT UNIQUE DEFAULT encode(gen_random_bytes(8), 'hex');

UPDATE public.flocks
SET invite_code = encode(gen_random_bytes(8), 'hex')
WHERE invite_code IS NULL;

-- 3. Authorized Invites table for Private Flocks
CREATE TABLE IF NOT EXISTS public.flock_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flock_id UUID NOT NULL REFERENCES public.flocks(id) ON DELETE CASCADE,
  invited_email TEXT,
  invited_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (flock_id, invited_email)
);

ALTER TABLE public.flock_invites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Creators and admins manage flock invites" ON public.flock_invites;
CREATE POLICY "Creators and admins manage flock invites"
  ON public.flock_invites FOR ALL
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.flocks f
      WHERE f.id = flock_invites.flock_id AND f.creator_user_id = auth.uid()
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.flocks f
      WHERE f.id = flock_invites.flock_id AND f.creator_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Invited users can view own flock invites" ON public.flock_invites;
CREATE POLICY "Invited users can view own flock invites"
  ON public.flock_invites FOR SELECT
  TO authenticated
  USING (
    invited_user_id = auth.uid()
    OR (
      invited_email IS NOT NULL
      AND lower(invited_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  );

-- 4. Tighten RLS on public.flocks so Private trips are never exposed in public listings/APIs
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
        OR EXISTS (
          SELECT 1 FROM public.flock_members fm
          WHERE fm.flock_id = flocks.id
            AND fm.user_id = auth.uid()
            AND fm.status IN ('queued', 'waitlisted', 'awaiting_payment', 'paid')
        )
        OR EXISTS (
          SELECT 1 FROM public.flock_invites fi
          WHERE fi.flock_id = flocks.id
            AND (
              fi.invited_user_id = auth.uid()
              OR (
                fi.invited_email IS NOT NULL
                AND lower(fi.invited_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
              )
            )
        )
      )
    )
  );

-- Allow creators to update their own Flocks (e.g., changing visibility via Edit Trip)
DROP POLICY IF EXISTS "Creators can update own flocks" ON public.flocks;
CREATE POLICY "Creators can update own flocks"
  ON public.flocks FOR UPDATE
  TO authenticated
  USING (creator_user_id = auth.uid())
  WITH CHECK (creator_user_id = auth.uid());

-- 5. RPC to fetch a private Flock ONLY when the caller provides the matching invite_code
CREATE OR REPLACE FUNCTION public.get_private_flock_by_invite(
  p_flock_id UUID,
  p_invite_code TEXT
)
RETURNS SETOF public.flocks
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Please sign in to access this private Flock.';
  END IF;

  RETURN QUERY
  SELECT f.*
  FROM public.flocks f
  WHERE f.id = p_flock_id
    AND f.status <> 'draft'
    AND (
      f.visibility = 'public'
      OR f.creator_user_id = auth.uid()
      OR public.has_role(auth.uid(), 'admin')
      OR (p_invite_code IS NOT NULL AND f.invite_code = p_invite_code)
    );
END;
$$;

-- 6. Enforce private-trip access inside join_flock API
CREATE OR REPLACE FUNCTION public.join_flock(
  p_flock_id UUID,
  p_private_room BOOLEAN DEFAULT false,
  p_invite_code TEXT DEFAULT NULL
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_user_email TEXT;
  v_flock RECORD;
  v_settings RECORD;
  v_wp RECORD;
  v_age INT;
  v_active_count INT;
  v_overlap_count INT;
  v_existing RECORD;
  v_active_members INT;
  v_next_pos INT;
  v_new_status TEXT;
  v_priv_requested BOOLEAN := false;
  v_priv_amt NUMERIC(10,2) := 0;
  v_due NUMERIC(10,2) := 0;
  v_payment_due TIMESTAMPTZ := NULL;
  v_discount NUMERIC(10,2) := 0;
  v_is_invited BOOLEAN := false;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Please sign in to join a Flock.';
  END IF;

  SELECT * INTO v_flock FROM public.flocks WHERE id = p_flock_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Flock not found.';
  END IF;

  -- Enforce Private Flock access control at the API level
  IF v_flock.visibility = 'private' AND v_flock.creator_user_id IS DISTINCT FROM v_user_id THEN
    SELECT email INTO v_user_email FROM auth.users WHERE id = v_user_id;
    SELECT EXISTS (
      SELECT 1 FROM public.flock_invites fi
      WHERE fi.flock_id = p_flock_id
        AND (
          fi.invited_user_id = v_user_id
          OR (fi.invited_email IS NOT NULL AND v_user_email IS NOT NULL AND lower(fi.invited_email) = lower(v_user_email))
        )
    ) INTO v_is_invited;

    IF NOT v_is_invited AND NOT (p_invite_code IS NOT NULL AND v_flock.invite_code = p_invite_code) AND NOT public.has_role(v_user_id, 'admin') THEN
      RAISE EXCEPTION 'This is a private trip. Only the creator and authorized invited members can join.';
    END IF;
  END IF;

  IF v_flock.status IN ('cancelled', 'completed', 'in_progress') THEN
    RAISE EXCEPTION 'This Flock is no longer accepting members.';
  END IF;

  IF NOW() > v_flock.cutoff_at AND v_flock.status = 'forming' THEN
    RAISE EXCEPTION 'The booking cutoff for this Flock has passed.';
  END IF;

  SELECT * INTO v_settings FROM public.flock_settings WHERE id = 1;

  IF v_settings.require_wing_pass THEN
    SELECT * INTO v_wp FROM public.flock_wing_pass WHERE user_id = v_user_id;
    IF NOT FOUND OR v_wp.verification_status <> 'verified' THEN
      RAISE EXCEPTION 'Wing Pass identity verification is required before joining a Flock.';
    END IF;
    IF v_flock.women_only AND lower(coalesce(v_wp.gender, '')) NOT IN ('female', 'woman', 'f') THEN
      RAISE EXCEPTION 'This Flock is restricted to Women-Only explorers.';
    END IF;
    IF v_flock.age_band_restriction IS NOT NULL AND v_wp.date_of_birth IS NOT NULL THEN
      v_age := date_part('year', age(CURRENT_DATE, v_wp.date_of_birth))::INT;
      IF v_flock.age_band_restriction = '18-24' AND (v_age < 18 OR v_age > 24) THEN
        RAISE EXCEPTION 'This Flock is restricted to explorers aged 18-24.';
      ELSIF v_flock.age_band_restriction = '25-34' AND (v_age < 25 OR v_age > 34) THEN
        RAISE EXCEPTION 'This Flock is restricted to explorers aged 25-34.';
      ELSIF v_flock.age_band_restriction = '35-45' AND (v_age < 35 OR v_age > 45) THEN
        RAISE EXCEPTION 'This Flock is restricted to explorers aged 35-45.';
      ELSIF v_flock.age_band_restriction = '45+' AND v_age < 45 THEN
        RAISE EXCEPTION 'This Flock is restricted to explorers aged 45+.';
      END IF;
    END IF;
  END IF;

  SELECT * INTO v_existing FROM public.flock_members
  WHERE flock_id = p_flock_id AND user_id = v_user_id;
  IF FOUND AND v_existing.status IN ('queued', 'waitlisted', 'awaiting_payment', 'paid') THEN
    RAISE EXCEPTION 'You have already joined this Flock.';
  END IF;

  SELECT COUNT(*) INTO v_active_count
  FROM public.flock_members fm
  JOIN public.flocks f ON f.id = fm.flock_id
  WHERE fm.user_id = v_user_id
    AND fm.flock_id <> p_flock_id
    AND fm.status IN ('queued', 'awaiting_payment', 'paid')
    AND f.status IN ('forming', 'confirming', 'confirmed', 'in_progress');
  IF v_active_count >= v_settings.max_active_flocks_per_user THEN
    RAISE EXCEPTION 'You can have at most % active Flocks at once.', v_settings.max_active_flocks_per_user;
  END IF;

  SELECT COUNT(*) INTO v_overlap_count
  FROM public.flock_members fm
  JOIN public.flocks f ON f.id = fm.flock_id
  WHERE fm.user_id = v_user_id
    AND fm.flock_id <> p_flock_id
    AND fm.status IN ('queued', 'awaiting_payment', 'paid')
    AND f.status IN ('forming', 'confirming', 'confirmed', 'in_progress')
    AND NOT (f.return_date < v_flock.departure_date OR f.departure_date > v_flock.return_date);
  IF v_overlap_count > 0 THEN
    RAISE EXCEPTION 'You already have another active Flock overlapping these dates.';
  END IF;

  SELECT COUNT(*) INTO v_active_members
  FROM public.flock_members
  WHERE flock_id = p_flock_id AND status IN ('queued', 'awaiting_payment', 'paid');

  SELECT COALESCE(MAX(queue_position), 0) + 1 INTO v_next_pos
  FROM public.flock_members WHERE flock_id = p_flock_id;

  IF v_active_members >= v_flock.max_members THEN
    v_new_status := 'waitlisted';
  ELSIF v_flock.status IN ('confirming', 'confirmed') THEN
    v_new_status := 'awaiting_payment';
    v_payment_due := LEAST(NOW() + (v_settings.payment_window_hours || ' hours')::INTERVAL, v_flock.cutoff_at);
  ELSE
    v_new_status := 'queued';
  END IF;

  v_priv_requested := COALESCE(p_private_room, false) AND COALESCE(v_flock.stay_included, true) AND COALESCE(v_flock.private_room_enabled, false);
  v_priv_amt := CASE WHEN v_priv_requested THEN COALESCE(v_flock.private_room_supplement, 0) ELSE 0 END;

  v_due := ROUND(v_flock.total_pool_cost / GREATEST(v_flock.min_members, 1), 2) + v_priv_amt;

  IF FOUND THEN
    UPDATE public.flock_members
    SET status = v_new_status,
        queue_position = v_next_pos,
        private_room = v_priv_requested,
        private_room_amount = v_priv_amt,
        discount_applied = v_discount,
        amount_due = v_due,
        amount_paid = 0,
        payment_due_at = v_payment_due,
        cancelled_at = NULL,
        cancellation_reason = NULL,
        terms_accepted_at = NOW(),
        updated_at = NOW()
    WHERE id = v_existing.id;
  ELSE
    INSERT INTO public.flock_members (
      flock_id, user_id, status, queue_position, private_room, private_room_amount,
      discount_applied, amount_due, payment_due_at
    ) VALUES (
      p_flock_id, v_user_id, v_new_status, v_next_pos, v_priv_requested, v_priv_amt,
      v_discount, v_due, v_payment_due
    );
  END IF;

  PERFORM public.recalculate_flock_state(p_flock_id);

  RETURN jsonb_build_object(
    'status', v_new_status,
    'queue_position', v_next_pos,
    'amount_due', v_due
  );
END;
$$;
