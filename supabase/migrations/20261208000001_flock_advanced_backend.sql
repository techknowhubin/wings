-- ============================================================================
-- Flock System Upgrade: Advanced Backend Connectivity, Date+Time, Optional Stay,
-- Optional Private Room, Predefined Vehicle/Cab/Stay Linking & Outstation/Local Scope
-- ============================================================================

ALTER TABLE public.flocks
  ADD COLUMN IF NOT EXISTS trip_scope TEXT NOT NULL DEFAULT 'outstation'
    CHECK (trip_scope IN ('outstation', 'local', 'day_trip')),
  ADD COLUMN IF NOT EXISTS departure_time TEXT NOT NULL DEFAULT '06:00',
  ADD COLUMN IF NOT EXISTS return_time TEXT NOT NULL DEFAULT '21:00',
  ADD COLUMN IF NOT EXISTS vehicle_included BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS vehicle_source TEXT NOT NULL DEFAULT 'predefined_cab'
    CHECK (vehicle_source IN ('none', 'predefined_cab', 'outstation_route', 'car_listing', 'fleet_vehicle', 'custom')),
  ADD COLUMN IF NOT EXISTS vehicle_id UUID,
  ADD COLUMN IF NOT EXISTS vehicle_rate_mode TEXT NOT NULL DEFAULT 'per_day'
    CHECK (vehicle_rate_mode IN ('outstation_route', 'local_package', 'per_day', 'fixed')),
  ADD COLUMN IF NOT EXISTS vehicle_base_rate NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS stay_included BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS stay_source TEXT NOT NULL DEFAULT 'none'
    CHECK (stay_source IN ('none', 'stay_listing', 'hotel_listing', 'resort_listing', 'custom')),
  ADD COLUMN IF NOT EXISTS stay_listing_id UUID,
  ADD COLUMN IF NOT EXISTS private_room_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS distance_km NUMERIC(8,1);

-- Ensure private_room_amount is 0 unless stay_included AND private_room_enabled are both true
CREATE OR REPLACE FUNCTION public.join_flock(
  p_flock_id UUID,
  p_private_room BOOLEAN DEFAULT false
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user_id UUID := auth.uid();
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
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Please sign in to join a Flock.';
  END IF;

  SELECT * INTO v_flock FROM public.flocks WHERE id = p_flock_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Flock not found.';
  END IF;

  IF v_flock.status IN ('cancelled', 'completed', 'in_progress') THEN
    RAISE EXCEPTION 'This Flock is no longer accepting members.';
  END IF;

  SELECT * INTO v_settings FROM public.flock_settings LIMIT 1;

  SELECT * INTO v_wp FROM public.flock_wing_pass WHERE user_id = v_user_id;
  IF NOT FOUND OR v_wp.verification_status <> 'verified' THEN
    RAISE EXCEPTION 'Wing Pass verification is required before joining a Flock.';
  END IF;

  v_age := DATE_PART('year', AGE(CURRENT_DATE, v_wp.date_of_birth));
  IF v_age < 18 THEN
    RAISE EXCEPTION 'Explorers must be 18 or older to join a Flock.';
  END IF;

  IF v_flock.women_only AND v_wp.gender <> 'woman' THEN
    RAISE EXCEPTION 'This is a women-only Flock.';
  END IF;

  IF v_flock.age_band_restriction IS NOT NULL AND v_flock.age_band_restriction <> ''
     AND v_wp.age_band <> v_flock.age_band_restriction THEN
    RAISE EXCEPTION 'This Flock is restricted to age band %.', v_flock.age_band_restriction;
  END IF;

  SELECT * INTO v_existing FROM public.flock_members
  WHERE flock_id = p_flock_id AND user_id = v_user_id;
  IF FOUND AND v_existing.status IN ('queued', 'waitlisted', 'awaiting_payment', 'paid') THEN
    RETURN jsonb_build_object('status', v_existing.status, 'member_id', v_existing.id);
  END IF;

  SELECT COUNT(*) INTO v_active_count
  FROM public.flock_members m
  JOIN public.flocks f ON f.id = m.flock_id
  WHERE m.user_id = v_user_id
    AND m.status IN ('queued', 'waitlisted', 'awaiting_payment', 'paid')
    AND f.status IN ('forming', 'confirming', 'confirmed', 'in_progress');

  IF v_active_count >= v_settings.max_active_flocks_per_explorer THEN
    RAISE EXCEPTION 'You can be in at most % active Flocks at once.', v_settings.max_active_flocks_per_explorer;
  END IF;

  SELECT COUNT(*) INTO v_overlap_count
  FROM public.flock_members m
  JOIN public.flocks f ON f.id = m.flock_id
  WHERE m.user_id = v_user_id
    AND m.status IN ('queued', 'awaiting_payment', 'paid')
    AND f.status IN ('forming', 'confirming', 'confirmed', 'in_progress')
    AND f.id <> p_flock_id
    AND daterange(f.departure_date, f.return_date, '[]') && daterange(v_flock.departure_date, v_flock.return_date, '[]');

  IF v_overlap_count > 0 THEN
    RAISE EXCEPTION 'You already have an active Flock with overlapping travel dates.';
  END IF;

  SELECT COUNT(*) INTO v_active_members
  FROM public.flock_members
  WHERE flock_id = p_flock_id AND status IN ('queued', 'awaiting_payment', 'paid');

  SELECT COALESCE(MAX(queue_position), 0) + 1 INTO v_next_pos
  FROM public.flock_members
  WHERE flock_id = p_flock_id;

  IF p_private_room AND v_flock.stay_included AND v_flock.private_room_enabled THEN
    v_priv_requested := true;
    v_priv_amt := COALESCE(v_flock.private_room_supplement, 0);
  END IF;

  IF v_flock.creator_user_id = v_user_id AND v_settings.creator_confirm_reward_mode = 'discounted_seat' THEN
    v_discount := ROUND(v_flock.per_person_max_price * v_settings.creator_confirm_discount_pct / 100.0, 2);
  END IF;

  IF v_active_members >= v_flock.max_members THEN
    v_new_status := 'waitlisted';
  ELSIF v_flock.status IN ('confirming', 'confirmed') THEN
    v_new_status := 'awaiting_payment';
    v_payment_due := LEAST(
      v_flock.cutoff_at,
      NOW() + (v_settings.payment_window_hours || ' hours')::INTERVAL
    );
    v_due := GREATEST(0, ROUND(COALESCE(NULLIF(v_flock.current_per_person_price, 0), v_flock.per_person_max_price) + v_priv_amt - v_discount, 2));
  ELSE
    v_new_status := 'queued';
  END IF;

  INSERT INTO public.flock_members (
    flock_id, user_id, status, queue_position, private_room,
    private_room_amount, discount_applied, amount_due, payment_due_at, terms_accepted_at
  ) VALUES (
    p_flock_id, v_user_id, v_new_status, v_next_pos, v_priv_requested,
    v_priv_amt, v_discount, v_due, v_payment_due, NOW()
  )
  ON CONFLICT (flock_id, user_id) DO UPDATE SET
    status = EXCLUDED.status,
    queue_position = EXCLUDED.queue_position,
    private_room = EXCLUDED.private_room,
    private_room_amount = EXCLUDED.private_room_amount,
    discount_applied = EXCLUDED.discount_applied,
    amount_due = EXCLUDED.amount_due,
    payment_due_at = EXCLUDED.payment_due_at,
    cancelled_at = NULL,
    cancellation_reason = NULL,
    updated_at = NOW();

  IF v_flock.status = 'forming' AND (v_active_members + 1) >= v_flock.min_members THEN
    v_payment_due := NOW() + (v_settings.payment_window_hours || ' hours')::INTERVAL;
    UPDATE public.flocks
    SET status = 'confirming',
        payment_window_opens_at = NOW(),
        payment_window_closes_at = v_payment_due,
        updated_at = NOW()
    WHERE id = p_flock_id;

    UPDATE public.flock_members
    SET status = 'awaiting_payment',
        payment_due_at = v_payment_due,
        amount_due = GREATEST(0, ROUND(COALESCE(NULLIF(v_flock.current_per_person_price, 0), v_flock.per_person_max_price) + private_room_amount - discount_applied, 2)),
        updated_at = NOW()
    WHERE flock_id = p_flock_id
      AND status = 'queued'
      AND queue_position <= (
        SELECT COALESCE(MAX(queue_position), v_flock.max_members)
        FROM (
          SELECT queue_position FROM public.flock_members
          WHERE flock_id = p_flock_id AND status IN ('queued', 'awaiting_payment', 'paid')
          ORDER BY queue_position ASC
          LIMIT v_flock.max_members
        ) sub
      );
    v_new_status := 'awaiting_payment';
  END IF;

  RETURN jsonb_build_object('status', v_new_status, 'queue_position', v_next_pos);
END;
$$;
