-- Itinerary-Based Cab Package Fare Estimator Schema & Initial Seed
-- 5 relational tables: cab_destinations, cab_itinerary_packages, cab_package_stops,
-- cab_package_fare_components, cab_route_distance_overrides

CREATE TABLE IF NOT EXISTS public.cab_destinations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  city TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'Karnataka',
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  category TEXT NOT NULL DEFAULT 'Nature & Hills',
  image_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cab_itinerary_packages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  starting_location TEXT NOT NULL DEFAULT 'Bengaluru',
  starting_lat DOUBLE PRECISION NOT NULL DEFAULT 12.9716,
  starting_lng DOUBLE PRECISION NOT NULL DEFAULT 77.5946,
  category TEXT NOT NULL CHECK (category IN ('nearby_100km', 'popular_outstation', 'multi_destination')),
  description TEXT,
  duration_days INTEGER NOT NULL DEFAULT 1 CHECK (duration_days >= 1),
  duration_nights INTEGER NOT NULL DEFAULT 0 CHECK (duration_nights >= 0),
  duration_label TEXT NOT NULL DEFAULT '1 Day',
  image_url TEXT,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  display_order INTEGER NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cab_package_stops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id UUID NOT NULL REFERENCES public.cab_itinerary_packages(id) ON DELETE CASCADE,
  destination_id UUID NOT NULL REFERENCES public.cab_destinations(id) ON DELETE CASCADE,
  stop_sequence INTEGER NOT NULL CHECK (stop_sequence >= 1),
  suggested_halt_hours NUMERIC(4,1) NOT NULL DEFAULT 2.0,
  is_optional BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (package_id, stop_sequence)
);

CREATE TABLE IF NOT EXISTS public.cab_package_fare_components (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  component_key TEXT NOT NULL UNIQUE,
  component_name TEXT NOT NULL,
  charge_type TEXT NOT NULL CHECK (charge_type IN ('per_km', 'fixed', 'per_day', 'per_night', 'percentage')),
  amount NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  vehicle_category TEXT NOT NULL DEFAULT 'all' CHECK (vehicle_category IN ('all', 'Sedan', 'SUV', 'Premium SUV')),
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_core BOOLEAN NOT NULL DEFAULT FALSE,
  effective_date DATE,
  notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cab_route_distance_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  origin_destination_id UUID REFERENCES public.cab_destinations(id) ON DELETE SET NULL,
  destination_id UUID REFERENCES public.cab_destinations(id) ON DELETE SET NULL,
  origin_key TEXT NOT NULL,
  destination_key TEXT NOT NULL,
  manual_distance_km NUMERIC(8,2) NOT NULL CHECK (manual_distance_km > 0),
  distance_source TEXT NOT NULL DEFAULT 'manual' CHECK (distance_source IN ('manual', 'ola_maps')),
  updated_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (origin_key, destination_key)
);

CREATE INDEX IF NOT EXISTS idx_cab_package_stops_pkg ON public.cab_package_stops(package_id, stop_sequence);
CREATE INDEX IF NOT EXISTS idx_cab_packages_cat_order ON public.cab_itinerary_packages(category, display_order);
CREATE INDEX IF NOT EXISTS idx_cab_fare_components_key ON public.cab_package_fare_components(component_key);

ALTER TABLE public.cab_destinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cab_itinerary_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cab_package_stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cab_package_fare_components ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cab_route_distance_overrides ENABLE ROW LEVEL SECURITY;

-- Public read access for active estimator records
CREATE POLICY "Public read active cab destinations" ON public.cab_destinations
  FOR SELECT USING (is_active = TRUE OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Public read active cab packages" ON public.cab_itinerary_packages
  FOR SELECT USING (is_active = TRUE OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Public read cab package stops" ON public.cab_package_stops
  FOR SELECT USING (TRUE);

CREATE POLICY "Public read cab fare components" ON public.cab_package_fare_components
  FOR SELECT USING (TRUE);

CREATE POLICY "Public read cab route overrides" ON public.cab_route_distance_overrides
  FOR SELECT USING (TRUE);

-- Admin write access
CREATE POLICY "Admin manage cab destinations" ON public.cab_destinations
  FOR ALL USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admin manage cab packages" ON public.cab_itinerary_packages
  FOR ALL USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admin manage cab package stops" ON public.cab_package_stops
  FOR ALL USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admin manage cab fare components" ON public.cab_package_fare_components
  FOR ALL USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admin manage cab route overrides" ON public.cab_route_distance_overrides
  FOR ALL USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Initial configurable Rate Card components
INSERT INTO public.cab_package_fare_components
  (component_key, component_name, charge_type, amount, vehicle_category, is_enabled, is_core, notes, sort_order)
VALUES
  ('sedan_per_km', 'Sedan (Dzire) Per KM Rate', 'per_km', 12, 'Sedan', TRUE, TRUE, 'Base per-KM rate for 4-seater Sedan', 10),
  ('suv_per_km', 'SUV (Ertiga) Per KM Rate', 'per_km', 16, 'SUV', TRUE, TRUE, 'Base per-KM rate for 6-seater SUV', 20),
  ('premium_suv_per_km', 'Premium SUV (Innova) Per KM Rate', 'per_km', 22, 'Premium SUV', TRUE, TRUE, 'Base per-KM rate for 7-seater Premium SUV', 30),
  ('max_included_km_per_day', 'Max Included KM Per Day', 'fixed', 350, 'all', TRUE, TRUE, 'Included kilometres per booked day before extra KM applies', 40),
  ('extra_km_rate', 'Extra KM Charge', 'per_km', 12, 'all', TRUE, TRUE, 'Applied per KM beyond (Included KM/Day × Days)', 50),
  ('toll_parking_per_km', 'Tolls & Parking Inclusion Factor', 'per_km', 1.8, 'all', TRUE, TRUE, 'Included toll & parking allowance per KM', 60),
  ('driver_allowance', 'Driver Allowance', 'per_day', 400, 'all', TRUE, TRUE, 'Daily chauffeur allowance', 70),
  ('night_halt', 'Night Halt Charges', 'per_night', 300, 'all', TRUE, TRUE, 'Overnight chauffeur halt per night', 80),
  ('free_halt_hours_per_stop', 'Free Halt Hours Per Place', 'fixed', 2, 'all', TRUE, TRUE, 'Free sightseeing halt hours included per itinerary place', 85),
  ('extra_halt_hour_rate', 'Extra Halt Charge Per Hour', 'fixed', 150, 'all', TRUE, TRUE, 'Hourly waiting charge beyond free halt hours per place', 88),
  ('platform_fee', 'Platform Fee', 'fixed', 0, 'all', TRUE, TRUE, 'Configurable platform convenience fee', 90),
  ('gst_percentage', 'GST', 'percentage', 5, 'all', TRUE, TRUE, 'Goods & Services Tax percentage', 100)
ON CONFLICT (component_key) DO NOTHING;
