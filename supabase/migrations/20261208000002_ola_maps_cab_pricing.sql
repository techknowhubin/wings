-- ============================================================================
-- Ola Maps Integration & Automated Outstation / Local Cab Fare Engine
-- ============================================================================

-- 1. Publicly readable, Admin-editable Cab Fare Settings (rates & behavior)
CREATE TABLE IF NOT EXISTS public.cab_fare_settings (
  id UUID PRIMARY KEY DEFAULT '00000000-0000-0000-0000-000000000001'::uuid,
  ola_maps_enabled BOOLEAN NOT NULL DEFAULT true,
  prefer_automated_outstation_fares BOOLEAN NOT NULL DEFAULT true,
  outstation_one_way_enabled BOOLEAN NOT NULL DEFAULT true,
  platform_fee_enabled BOOLEAN NOT NULL DEFAULT true,
  platform_fee_mode TEXT NOT NULL DEFAULT 'percent',
  platform_fee_value NUMERIC(10,2) NOT NULL DEFAULT 5,
  platform_fee_outstation BOOLEAN NOT NULL DEFAULT true,
  platform_fee_local BOOLEAN NOT NULL DEFAULT true,
  platform_fee_airport BOOLEAN NOT NULL DEFAULT true,
  platform_fees JSONB NOT NULL DEFAULT '{
    "outstation": { "enabled": true, "mode": "percent", "value": 5 },
    "local": { "enabled": true, "mode": "percent", "value": 5 },
    "airport": { "enabled": true, "mode": "percent", "value": 5 }
  }'::jsonb,
  min_km_per_day INT NOT NULL DEFAULT 250,
  driver_bata_per_day NUMERIC(10,2) NOT NULL DEFAULT 400,
  night_charge NUMERIC(10,2) NOT NULL DEFAULT 300,
  night_start_hour INT NOT NULL DEFAULT 22,
  night_end_hour INT NOT NULL DEFAULT 6,
  outstation_buffer_km INT NOT NULL DEFAULT 25,
  -- Per-km and minimum fares by vehicle class
  outstation_rates JSONB NOT NULL DEFAULT '{
    "Sedan": { "round_trip_per_km": 13, "one_way_per_km": 18, "base_min_fare": 1600, "one_way_enabled": true },
    "MUV": { "round_trip_per_km": 17, "one_way_per_km": 23, "base_min_fare": 2200, "one_way_enabled": true },
    "SUV": { "round_trip_per_km": 21, "one_way_per_km": 28, "base_min_fare": 2800, "one_way_enabled": true },
    "Tempo Traveller": { "round_trip_per_km": 28, "one_way_per_km": 36, "base_min_fare": 4500, "one_way_enabled": false },
    "Urbania": { "round_trip_per_km": 36, "one_way_per_km": 46, "base_min_fare": 6500, "one_way_enabled": false }
  }'::jsonb,
  -- Local hourly packages & point-to-point rates by vehicle class
  local_rates JSONB NOT NULL DEFAULT '{
    "Sedan": { "pkg_4h_40km": 1399, "pkg_8h_80km": 2399, "pkg_12h_120km": 3299, "extra_km_rate": 14, "extra_hr_rate": 180, "p2p_base": 499, "p2p_included_km": 10, "p2p_per_km": 16 },
    "MUV": { "pkg_4h_40km": 1899, "pkg_8h_80km": 2899, "pkg_12h_120km": 3999, "extra_km_rate": 18, "extra_hr_rate": 240, "p2p_base": 699, "p2p_included_km": 10, "p2p_per_km": 20 },
    "SUV": { "pkg_4h_40km": 2499, "pkg_8h_80km": 3499, "pkg_12h_120km": 4799, "extra_km_rate": 24, "extra_hr_rate": 300, "p2p_base": 899, "p2p_included_km": 10, "p2p_per_km": 25 }
  }'::jsonb,
  -- Airport transfer base fares, included distance & pickup parking charge
  airport_rates JSONB NOT NULL DEFAULT '{
    "included_distance_km": 35,
    "pickup_parking_charge": 350,
    "rates": {
      "Sedan": { "base_fare": 1099, "extra_km_rate": 14 },
      "MUV": { "base_fare": 1699, "extra_km_rate": 18 },
      "SUV": { "base_fare": 2299, "extra_km_rate": 24 }
    }
  }'::jsonb,
  premium_cabs_slider JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

INSERT INTO public.cab_fare_settings (id)
VALUES ('00000000-0000-0000-0000-000000000001'::uuid)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.cab_fare_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read cab fare settings" ON public.cab_fare_settings;
CREATE POLICY "Public can read cab fare settings"
  ON public.cab_fare_settings FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins manage cab fare settings" ON public.cab_fare_settings;
CREATE POLICY "Admins manage cab fare settings"
  ON public.cab_fare_settings FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 2. Private server-side Ola Maps credentials (never readable by anon/regular users)
CREATE TABLE IF NOT EXISTS public.ola_maps_credentials (
  id UUID PRIMARY KEY DEFAULT '00000000-0000-0000-0000-000000000001'::uuid,
  api_key TEXT,
  client_id TEXT,
  client_secret TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.ola_maps_credentials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage ola maps credentials" ON public.ola_maps_credentials;
CREATE POLICY "Admins manage ola maps credentials"
  ON public.ola_maps_credentials FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 3. Distance Matrix Cache (saves Ola Maps API quota and speeds up repeat quotes)
CREATE TABLE IF NOT EXISTS public.ola_distance_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  origin_key TEXT NOT NULL,
  dest_key TEXT NOT NULL,
  distance_km NUMERIC(8,1) NOT NULL,
  duration_mins INT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'ola_maps',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (origin_key, dest_key)
);

ALTER TABLE public.ola_distance_cache ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read ola distance cache" ON public.ola_distance_cache;
CREATE POLICY "Public read ola distance cache"
  ON public.ola_distance_cache FOR SELECT
  USING (true);
