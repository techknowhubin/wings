-- ============================================================================
-- Flock Departure Management (Independent Multi-Departure Support & Persistence)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.flock_departures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flock_id UUID NOT NULL REFERENCES public.flocks(id) ON DELETE CASCADE,
  itinerary_id TEXT,
  departure_date DATE NOT NULL,
  return_date DATE,
  max_capacity INT NOT NULL DEFAULT 7,
  joined_members INT NOT NULL DEFAULT 0,
  available_capacity INT GENERATED ALWAYS AS (GREATEST(max_capacity - joined_members, 0)) STORED,
  pricing NUMERIC(10,2) NOT NULL DEFAULT 0,
  departure_status TEXT NOT NULL DEFAULT 'Open'
    CHECK (departure_status IN ('Scheduled', 'Open', 'Full', 'Cancelled', 'Completed')),
  vehicle_allocation TEXT NOT NULL DEFAULT '1 × Dzire (Sedan)',
  booking_status TEXT NOT NULL DEFAULT 'open'
    CHECK (booking_status IN ('open', 'closing_soon', 'closed', 'paused')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (flock_id, departure_date)
);

CREATE INDEX IF NOT EXISTS idx_flock_departures_flock_id ON public.flock_departures(flock_id);
CREATE INDEX IF NOT EXISTS idx_flock_departures_date ON public.flock_departures(departure_date);

ALTER TABLE public.flock_members
  ADD COLUMN IF NOT EXISTS departure_id UUID REFERENCES public.flock_departures(id) ON DELETE SET NULL;

ALTER TABLE public.flock_departures ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view flock departures" ON public.flock_departures;
CREATE POLICY "Public can view flock departures"
  ON public.flock_departures FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins manage flock departures" ON public.flock_departures;
CREATE POLICY "Admins manage flock departures"
  ON public.flock_departures FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Creators manage own flock departures" ON public.flock_departures;
CREATE POLICY "Creators manage own flock departures"
  ON public.flock_departures FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.flocks f
      WHERE f.id = flock_departures.flock_id AND f.creator_user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.flocks f
      WHERE f.id = flock_departures.flock_id AND f.creator_user_id = auth.uid()
    )
  );

-- Atomic bulk upsert for a Flock's departure dates (single DB transaction)
CREATE OR REPLACE FUNCTION public.save_flock_departures_bulk(
  p_flock_id UUID,
  p_departures JSONB
)
RETURNS SETOF public.flock_departures
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item JSONB;
  v_dep_date DATE;
  v_ret_date DATE;
  v_max_cap INT;
  v_pricing NUMERIC(10,2);
  v_status TEXT;
  v_vehicle TEXT;
  v_booking_status TEXT;
  v_itinerary_id TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT (
    public.has_role(auth.uid(), 'admin')
    OR EXISTS (SELECT 1 FROM public.flocks WHERE id = p_flock_id AND creator_user_id = auth.uid())
  ) THEN
    RAISE EXCEPTION 'Not authorized to manage departures for this Flock.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.flocks WHERE id = p_flock_id) THEN
    RAISE EXCEPTION 'Invalid Flock ID.';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_departures, '[]'::jsonb))
  LOOP
    v_dep_date := (v_item->>'departure_date')::DATE;
    IF v_dep_date IS NULL THEN
      RAISE EXCEPTION 'Invalid departure date in payload.';
    END IF;
    v_ret_date := COALESCE(NULLIF(v_item->>'return_date', '')::DATE, v_dep_date);
    v_max_cap := GREATEST(1, COALESCE((v_item->>'max_capacity')::INT, 7));
    v_pricing := GREATEST(0, COALESCE((v_item->>'pricing')::NUMERIC, 0));
    v_status := COALESCE(NULLIF(v_item->>'departure_status', ''), 'Open');
    IF v_status NOT IN ('Scheduled', 'Open', 'Full', 'Cancelled', 'Completed') THEN
      RAISE EXCEPTION 'Invalid departure status: %', v_status;
    END IF;
    v_vehicle := COALESCE(NULLIF(v_item->>'vehicle_allocation', ''), 'Xplorwing Cab');
    v_booking_status := COALESCE(NULLIF(v_item->>'booking_status', ''), CASE WHEN v_status IN ('Full', 'Cancelled', 'Completed') THEN 'closed' ELSE 'open' END);
    v_itinerary_id := v_item->>'itinerary_id';

    INSERT INTO public.flock_departures (
      flock_id, itinerary_id, departure_date, return_date, max_capacity,
      joined_members, pricing, departure_status, vehicle_allocation, booking_status
    ) VALUES (
      p_flock_id, v_itinerary_id, v_dep_date, v_ret_date, v_max_cap,
      COALESCE((v_item->>'joined_members')::INT, 0), v_pricing, v_status, v_vehicle, v_booking_status
    )
    ON CONFLICT (flock_id, departure_date) DO UPDATE SET
      return_date = EXCLUDED.return_date,
      max_capacity = EXCLUDED.max_capacity,
      pricing = EXCLUDED.pricing,
      departure_status = EXCLUDED.departure_status,
      vehicle_allocation = EXCLUDED.vehicle_allocation,
      booking_status = EXCLUDED.booking_status,
      updated_at = NOW();
  END LOOP;

  RETURN QUERY
  SELECT * FROM public.flock_departures
  WHERE flock_id = p_flock_id
  ORDER BY departure_date ASC;
END;
$$;

-- Safe transactional delete (blocks deleting departures that already have joined/confirmed bookings)
CREATE OR REPLACE FUNCTION public.delete_flock_departures(
  p_flock_id UUID,
  p_departure_ids UUID[]
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booked_count INT;
  v_deleted INT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT (
    public.has_role(auth.uid(), 'admin')
    OR EXISTS (SELECT 1 FROM public.flocks WHERE id = p_flock_id AND creator_user_id = auth.uid())
  ) THEN
    RAISE EXCEPTION 'Not authorized to delete departures for this Flock.';
  END IF;

  SELECT COUNT(*) INTO v_booked_count
  FROM public.flock_departures
  WHERE flock_id = p_flock_id
    AND id = ANY(p_departure_ids)
    AND joined_members > 0;

  IF v_booked_count > 0 THEN
    RAISE EXCEPTION 'Cannot delete departures with active bookings (% departure(s) have joined members). Mark them Cancelled instead.', v_booked_count;
  END IF;

  DELETE FROM public.flock_departures
  WHERE flock_id = p_flock_id
    AND id = ANY(p_departure_ids);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  RETURN v_deleted;
END;
$$;
