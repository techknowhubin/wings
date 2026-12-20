-- ============================================================================
-- Flock Departure & Booking Logic Enhancement
-- Independent departures, concurrency-safe reservations, audit logs,
-- departure-scoped roster, and configurable refund slabs.
-- ============================================================================

-- 1. Enhance flock_departures with min_capacity, cutoff_at, other_expenses & 'Filling' status
ALTER TABLE public.flock_departures
  ADD COLUMN IF NOT EXISTS min_capacity INT NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS cutoff_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS other_expenses NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_window_hours INT NOT NULL DEFAULT 48;

ALTER TABLE public.flock_departures
  DROP CONSTRAINT IF EXISTS flock_departures_departure_status_check;

ALTER TABLE public.flock_departures
  ADD CONSTRAINT flock_departures_departure_status_check
  CHECK (departure_status IN ('Scheduled', 'Open', 'Filling', 'Full', 'Cancelled', 'Completed'));

-- 2. Enhance flock_members with departure_id, booking_reference, policy_version, locked_price
ALTER TABLE public.flock_members
  ADD COLUMN IF NOT EXISTS departure_id UUID REFERENCES public.flock_departures(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS booking_reference TEXT,
  ADD COLUMN IF NOT EXISTS policy_version TEXT DEFAULT 'v0.1',
  ADD COLUMN IF NOT EXISTS locked_price NUMERIC(10,2);

CREATE UNIQUE INDEX IF NOT EXISTS idx_flock_members_booking_ref
  ON public.flock_members(booking_reference)
  WHERE booking_reference IS NOT NULL;

-- Replace flock-wide unique constraint with per-departure unique constraint
-- so a user can join different departures while preventing duplicate bookings per departure.
ALTER TABLE public.flock_members
  DROP CONSTRAINT IF EXISTS flock_members_flock_id_user_id_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_flock_members_unique_per_departure
  ON public.flock_members(flock_id, departure_id, user_id)
  WHERE departure_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_flock_members_unique_legacy_no_dep
  ON public.flock_members(flock_id, user_id)
  WHERE departure_id IS NULL;

-- 3. Audit Log table for critical booking & departure state transitions
CREATE TABLE IF NOT EXISTS public.flock_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flock_id UUID REFERENCES public.flocks(id) ON DELETE CASCADE,
  departure_id UUID REFERENCES public.flock_departures(id) ON DELETE SET NULL,
  member_id UUID REFERENCES public.flock_members(id) ON DELETE SET NULL,
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  previous_state TEXT,
  new_state TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_flock_audit_logs_flock ON public.flock_audit_logs(flock_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_flock_audit_logs_dep ON public.flock_audit_logs(departure_id, created_at DESC);

ALTER TABLE public.flock_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read all flock audit logs" ON public.flock_audit_logs;
CREATE POLICY "Admins read all flock audit logs"
  ON public.flock_audit_logs FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Users read own flock audit logs" ON public.flock_audit_logs;
CREATE POLICY "Users read own flock audit logs"
  ON public.flock_audit_logs FOR SELECT TO authenticated
  USING (actor_user_id = auth.uid());

-- 4. Helper: Recalculate a departure's joined count & status (Open / Filling / Full)
CREATE OR REPLACE FUNCTION public.recalculate_departure_state(p_departure_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dep RECORD;
  v_active INT;
  v_next_status TEXT;
BEGIN
  IF p_departure_id IS NULL THEN
    RETURN;
  END IF;

  SELECT * INTO v_dep FROM public.flock_departures WHERE id = p_departure_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  SELECT COUNT(*) INTO v_active
  FROM public.flock_members
  WHERE departure_id = p_departure_id
    AND status IN ('queued', 'awaiting_payment', 'paid');

  IF v_dep.departure_status IN ('Cancelled', 'Completed') THEN
    v_next_status := v_dep.departure_status;
  ELSIF v_active >= v_dep.max_capacity THEN
    v_next_status := 'Full';
  ELSIF v_active > 0 THEN
    v_next_status := 'Filling';
  ELSE
    v_next_status := 'Open';
  END IF;

  UPDATE public.flock_departures
  SET joined_members = v_active,
      departure_status = v_next_status,
      booking_status = CASE WHEN v_next_status IN ('Full', 'Cancelled', 'Completed') THEN 'closed' ELSE 'open' END,
      updated_at = NOW()
  WHERE id = p_departure_id;
END;
$$;

-- 5. Release expired reservations automatically (48h payment deadline)
CREATE OR REPLACE FUNCTION public.expire_stale_flock_reservations()
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec RECORD;
  v_count INT := 0;
BEGIN
  FOR v_rec IN
    SELECT id, flock_id, departure_id, user_id, status
    FROM public.flock_members
    WHERE status = 'awaiting_payment'
      AND payment_due_at IS NOT NULL
      AND payment_due_at < NOW()
    FOR UPDATE
  LOOP
    UPDATE public.flock_members
    SET status = 'expired',
        updated_at = NOW()
    WHERE id = v_rec.id;

    INSERT INTO public.flock_audit_logs (
      flock_id, departure_id, member_id, actor_user_id, action, previous_state, new_state
    ) VALUES (
      v_rec.flock_id, v_rec.departure_id, v_rec.id, v_rec.user_id, 'RESERVATION_EXPIRED', v_rec.status, 'expired'
    );

    PERFORM public.recalculate_departure_state(v_rec.departure_id);
    PERFORM public.recalculate_flock_state(v_rec.flock_id);
    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

-- 6. Privacy-safe public roster scoped by optional p_departure_id (never exposes contact/payment info)
CREATE OR REPLACE FUNCTION public.get_flock_public_roster(
  p_flock_id UUID,
  p_departure_id UUID DEFAULT NULL
)
RETURNS TABLE (
  member_id UUID,
  user_id UUID,
  departure_id UUID,
  status TEXT,
  queue_position INT,
  first_name TEXT,
  age_band TEXT,
  profile_photo_url TEXT,
  short_bio TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    fm.id AS member_id,
    fm.user_id,
    fm.departure_id,
    fm.status,
    fm.queue_position,
    COALESCE(
      NULLIF(split_part(wp.full_name, ' ', 1), ''),
      NULLIF(split_part(p.full_name, ' ', 1), ''),
      'Explorer'
    ) AS first_name,
    COALESCE(wp.age_band, '25-34') AS age_band,
    COALESCE(NULLIF(wp.profile_photo_url, ''), NULLIF(p.profile_image, '')) AS profile_photo_url,
    wp.short_bio
  FROM public.flock_members fm
  LEFT JOIN public.flock_wing_pass wp ON wp.user_id = fm.user_id
  LEFT JOIN public.profiles p ON p.id = fm.user_id
  WHERE fm.flock_id = p_flock_id
    AND (p_departure_id IS NULL OR fm.departure_id = p_departure_id OR fm.departure_id IS NULL)
    AND fm.status IN ('queued', 'waitlisted', 'awaiting_payment', 'paid')
  ORDER BY fm.queue_position ASC, fm.created_at ASC;
$$;

-- 7. Concurrency-safe join_flock supporting independent p_departure_id & booking_reference
CREATE OR REPLACE FUNCTION public.join_flock(
  p_flock_id UUID,
  p_private_room BOOLEAN DEFAULT false,
  p_invite_code TEXT DEFAULT NULL,
  p_departure_id UUID DEFAULT NULL
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_user_email TEXT;
  v_flock RECORD;
  v_dep RECORD;
  v_settings RECORD;
  v_wp RECORD;
  v_age INT;
  v_active_count INT;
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
  v_max_cap INT;
  v_min_cap INT;
  v_dep_date DATE;
  v_cutoff TIMESTAMPTZ;
  v_booking_ref TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Please sign in to join a Flock.';
  END IF;

  -- Release expired reservations first so seats are freed accurately
  PERFORM public.expire_stale_flock_reservations();

  SELECT * INTO v_flock FROM public.flocks WHERE id = p_flock_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Flock not found.';
  END IF;

  -- Enforce Private Flock access control
  IF COALESCE(v_flock.visibility, 'public') = 'private' AND v_flock.creator_user_id IS DISTINCT FROM v_user_id THEN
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

  IF p_departure_id IS NOT NULL THEN
    SELECT * INTO v_dep FROM public.flock_departures WHERE id = p_departure_id AND flock_id = p_flock_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected departure was not found for this Flock.';
    END IF;
    IF v_dep.departure_status IN ('Cancelled', 'Completed') OR v_dep.booking_status = 'closed' THEN
      RAISE EXCEPTION 'This departure is closed and no longer accepting members.';
    END IF;
    v_max_cap := v_dep.max_capacity;
    v_min_cap := COALESCE(v_dep.min_capacity, v_flock.min_members);
    v_dep_date := v_dep.departure_date;
    v_cutoff := COALESCE(v_dep.cutoff_at, v_flock.cutoff_at);
  ELSE
    v_max_cap := v_flock.max_members;
    v_min_cap := v_flock.min_members;
    v_dep_date := v_flock.departure_date;
    v_cutoff := v_flock.cutoff_at;
  END IF;

  IF v_flock.status IN ('cancelled', 'completed', 'in_progress') THEN
    RAISE EXCEPTION 'This Flock is no longer accepting members.';
  END IF;

  IF NOW() > v_cutoff AND v_flock.status = 'forming' THEN
    RAISE EXCEPTION 'The booking cutoff for this departure has passed.';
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

  -- Prevent duplicate booking for same user + departure
  SELECT * INTO v_existing FROM public.flock_members
  WHERE flock_id = p_flock_id
    AND user_id = v_user_id
    AND ((p_departure_id IS NULL AND departure_id IS NULL) OR departure_id = p_departure_id);
  IF FOUND AND v_existing.status IN ('queued', 'waitlisted', 'awaiting_payment', 'paid') THEN
    RAISE EXCEPTION 'You have already joined this departure.';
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

  IF p_departure_id IS NOT NULL THEN
    SELECT COUNT(*) INTO v_active_members
    FROM public.flock_members
    WHERE departure_id = p_departure_id AND status IN ('queued', 'awaiting_payment', 'paid');

    SELECT COALESCE(MAX(queue_position), 0) + 1 INTO v_next_pos
    FROM public.flock_members WHERE departure_id = p_departure_id;
  ELSE
    SELECT COUNT(*) INTO v_active_members
    FROM public.flock_members
    WHERE flock_id = p_flock_id AND status IN ('queued', 'awaiting_payment', 'paid');

    SELECT COALESCE(MAX(queue_position), 0) + 1 INTO v_next_pos
    FROM public.flock_members WHERE flock_id = p_flock_id;
  END IF;

  IF v_active_members >= v_max_cap THEN
    v_new_status := 'waitlisted';
  ELSIF v_flock.status IN ('confirming', 'confirmed') OR (v_active_members + 1) >= v_min_cap THEN
    v_new_status := 'awaiting_payment';
    v_payment_due := LEAST(NOW() + (COALESCE(v_settings.payment_window_hours, 48) || ' hours')::INTERVAL, v_cutoff);
  ELSE
    v_new_status := 'queued';
  END IF;

  v_priv_requested := COALESCE(p_private_room, false) AND COALESCE(v_flock.stay_included, true) AND COALESCE(v_flock.private_room_enabled, false);
  v_priv_amt := CASE WHEN v_priv_requested THEN COALESCE(v_flock.private_room_supplement, 0) ELSE 0 END;

  v_due := ROUND(v_flock.total_pool_cost / GREATEST(v_min_cap, 1), 2) + v_priv_amt;
  v_booking_ref := 'FLK-' || to_char(CURRENT_DATE, 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::TEXT, '-', ''), 1, 6));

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
        booking_reference = COALESCE(booking_reference, v_booking_ref),
        policy_version = COALESCE(v_flock.terms_version, 'v0.1'),
        cancelled_at = NULL,
        cancellation_reason = NULL,
        terms_accepted_at = NOW(),
        updated_at = NOW()
    WHERE id = v_existing.id;
  ELSE
    INSERT INTO public.flock_members (
      flock_id, departure_id, user_id, status, queue_position, private_room, private_room_amount,
      discount_applied, amount_due, payment_due_at, booking_reference, policy_version
    ) VALUES (
      p_flock_id, p_departure_id, v_user_id, v_new_status, v_next_pos, v_priv_requested, v_priv_amt,
      v_discount, v_due, v_payment_due, v_booking_ref, COALESCE(v_flock.terms_version, 'v0.1')
    );
  END IF;

  INSERT INTO public.flock_audit_logs (
    flock_id, departure_id, actor_user_id, action, new_state, metadata
  ) VALUES (
    p_flock_id, p_departure_id, v_user_id, 'JOIN_DEPARTURE', v_new_status,
    jsonb_build_object('booking_reference', v_booking_ref, 'queue_position', v_next_pos, 'amount_due', v_due)
  );

  PERFORM public.recalculate_departure_state(p_departure_id);
  PERFORM public.recalculate_flock_state(p_flock_id);

  RETURN jsonb_build_object(
    'status', v_new_status,
    'queue_position', v_next_pos,
    'amount_due', v_due,
    'booking_reference', v_booking_ref
  );
END;
$$;
