-- ============================================================================
-- Package Marketing Upgrade: Coupons, Countdown Cutoff Rules, Urgency & Analytics
-- ============================================================================

-- 1. Global cutoff & urgency settings on platform_settings
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS package_booking_cutoff_days INTEGER NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS package_booking_cutoff_time TEXT NOT NULL DEFAULT '23:59',
  ADD COLUMN IF NOT EXISTS seats_urgency_threshold INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS filling_fast_percent INTEGER NOT NULL DEFAULT 70;

-- 2. Per-package cutoff & urgency overrides on tour_packages
ALTER TABLE public.tour_packages
  ADD COLUMN IF NOT EXISTS booking_cutoff_days INTEGER,
  ADD COLUMN IF NOT EXISTS booking_cutoff_time TEXT,
  ADD COLUMN IF NOT EXISTS seats_urgency_threshold INTEGER,
  ADD COLUMN IF NOT EXISTS filling_fast_percent INTEGER;

-- 3. Departure closing timestamp (UTC, computed from IST departure_date - cutoff_days at cutoff_time)
ALTER TABLE public.package_departures
  ADD COLUMN IF NOT EXISTS booking_closes_at TIMESTAMPTZ;

-- Function to compute booking_closes_at in UTC from IST (+05:30)
CREATE OR REPLACE FUNCTION public.compute_departure_cutoff(
  p_departure_date DATE,
  p_cutoff_days INTEGER,
  p_cutoff_time TEXT
) RETURNS TIMESTAMPTZ AS $$
DECLARE
  v_days INTEGER := COALESCE(p_cutoff_days, 2);
  v_time TEXT := COALESCE(NULLIF(trim(p_cutoff_time), ''), '23:59');
  v_cutoff_date DATE;
BEGIN
  v_cutoff_date := p_departure_date - v_days;
  -- Interpret cutoff date + time in Asia/Kolkata (+05:30) and return UTC timestamptz
  RETURN ((v_cutoff_date::text || ' ' || v_time || ':00')::timestamp AT TIME ZONE 'Asia/Kolkata');
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Trigger to auto-populate booking_closes_at on insert/update of package_departures
CREATE OR REPLACE FUNCTION public.trg_set_departure_cutoff()
RETURNS TRIGGER AS $$
DECLARE
  v_pkg_days INTEGER;
  v_pkg_time TEXT;
  v_global_days INTEGER;
  v_global_time TEXT;
BEGIN
  IF NEW.booking_closes_at IS NULL OR TG_OP = 'UPDATE' THEN
    SELECT booking_cutoff_days, booking_cutoff_time
      INTO v_pkg_days, v_pkg_time
      FROM public.tour_packages WHERE id = NEW.package_id;

    SELECT package_booking_cutoff_days, package_booking_cutoff_time
      INTO v_global_days, v_global_time
      FROM public.platform_settings LIMIT 1;

    NEW.booking_closes_at := public.compute_departure_cutoff(
      NEW.departure_date,
      COALESCE(v_pkg_days, v_global_days, 2),
      COALESCE(v_pkg_time, v_global_time, '23:59')
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS set_departure_cutoff_trigger ON public.package_departures;
CREATE TRIGGER set_departure_cutoff_trigger
  BEFORE INSERT OR UPDATE OF departure_date, package_id ON public.package_departures
  FOR EACH ROW EXECUTE FUNCTION public.trg_set_departure_cutoff();

-- Backfill existing departures
UPDATE public.package_departures d
SET booking_closes_at = public.compute_departure_cutoff(
  d.departure_date,
  COALESCE((SELECT booking_cutoff_days FROM public.tour_packages WHERE id = d.package_id), (SELECT package_booking_cutoff_days FROM public.platform_settings LIMIT 1), 2),
  COALESCE((SELECT booking_cutoff_time FROM public.tour_packages WHERE id = d.package_id), (SELECT package_booking_cutoff_time FROM public.platform_settings LIMIT 1), '23:59')
)
WHERE d.booking_closes_at IS NULL;

-- 4. Extend package_bookings for coupon tracking & admin manual override
ALTER TABLE public.package_bookings
  ADD COLUMN IF NOT EXISTS coupon_code TEXT,
  ADD COLUMN IF NOT EXISTS coupon_discount DECIMAL(10, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS admin_override BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS override_note TEXT;

-- 5. Server time RPC for tamper-resistant client countdowns
CREATE OR REPLACE FUNCTION public.get_server_time()
RETURNS TIMESTAMPTZ AS $$
  SELECT now();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- 6. Coupons Module Tables
CREATE TABLE IF NOT EXISTS public.coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  short_description TEXT,
  type TEXT NOT NULL CHECK (type IN ('percent', 'flat')),
  value DECIMAL(10, 2) NOT NULL CHECK (value > 0),
  max_discount_cap DECIMAL(10, 2),
  min_booking_amount DECIMAL(10, 2) DEFAULT 0,
  applies_to TEXT NOT NULL DEFAULT 'all' CHECK (applies_to IN ('all', 'specific', 'category', 'destination')),
  target_category TEXT,
  target_destination TEXT,
  booking_type TEXT NOT NULL DEFAULT 'both' CHECK (booking_type IN ('group', 'custom', 'both')),
  variant_filter TEXT NOT NULL DEFAULT 'any',
  valid_from TIMESTAMPTZ NOT NULL DEFAULT now(),
  valid_to TIMESTAMPTZ NOT NULL,
  total_usage_limit INTEGER,
  per_user_limit INTEGER DEFAULT 1,
  first_booking_only BOOLEAN DEFAULT false,
  auto_display BOOLEAN DEFAULT true,
  auto_apply BOOLEAN DEFAULT false,
  priority INTEGER DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused')),
  terms_text TEXT,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.coupon_packages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id UUID NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
  package_id UUID NOT NULL REFERENCES public.tour_packages(id) ON DELETE CASCADE,
  UNIQUE (coupon_id, package_id)
);

CREATE TABLE IF NOT EXISTS public.coupon_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id UUID NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
  booking_id UUID REFERENCES public.package_bookings(id) ON DELETE SET NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  customer_email TEXT,
  customer_phone TEXT,
  amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_coupons_code ON public.coupons(code);
CREATE INDEX IF NOT EXISTS idx_coupons_status_valid ON public.coupons(status, valid_from, valid_to);
CREATE INDEX IF NOT EXISTS idx_coupon_packages_coupon ON public.coupon_packages(coupon_id);
CREATE INDEX IF NOT EXISTS idx_coupon_packages_pkg ON public.coupon_packages(package_id);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_coupon ON public.coupon_redemptions(coupon_id);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_user ON public.coupon_redemptions(user_id);

-- Public-safe view (hides usage limits & internal fields)
CREATE OR REPLACE VIEW public.public_coupons AS
SELECT
  c.id,
  c.code,
  c.title,
  c.short_description,
  c.type,
  c.value,
  c.max_discount_cap,
  c.min_booking_amount,
  c.applies_to,
  c.target_category,
  c.target_destination,
  c.booking_type,
  c.variant_filter,
  c.valid_from,
  c.valid_to,
  c.first_booking_only,
  c.auto_display,
  c.auto_apply,
  c.priority,
  c.terms_text,
  COALESCE(
    (SELECT array_agg(cp.package_id) FROM public.coupon_packages cp WHERE cp.coupon_id = c.id),
    '{}'::uuid[]
  ) AS package_ids
FROM public.coupons c
WHERE c.status = 'active'
  AND c.auto_display = true
  AND c.valid_from <= now()
  AND c.valid_to >= now();

GRANT SELECT ON public.public_coupons TO anon, authenticated;

-- 7. RLS on coupons, coupon_packages, coupon_redemptions
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_redemptions ENABLE ROW LEVEL SECURITY;

-- Admin-only full access (never USING (true) on writes)
DROP POLICY IF EXISTS "Admins manage coupons" ON public.coupons;
CREATE POLICY "Admins manage coupons"
  ON public.coupons FOR ALL
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Public can read active, valid coupons (needed for manual code entry as well)
DROP POLICY IF EXISTS "Public read active valid coupons" ON public.coupons;
CREATE POLICY "Public read active valid coupons"
  ON public.coupons FOR SELECT
  USING (status = 'active' AND valid_from <= now() AND valid_to >= now());

DROP POLICY IF EXISTS "Admins manage coupon_packages" ON public.coupon_packages;
CREATE POLICY "Admins manage coupon_packages"
  ON public.coupon_packages FOR ALL
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Public read coupon_packages" ON public.coupon_packages;
CREATE POLICY "Public read coupon_packages"
  ON public.coupon_packages FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.coupons c
      WHERE c.id = coupon_packages.coupon_id AND c.status = 'active' AND c.valid_from <= now() AND c.valid_to >= now()
    )
  );

DROP POLICY IF EXISTS "Admins manage coupon_redemptions" ON public.coupon_redemptions;
CREATE POLICY "Admins manage coupon_redemptions"
  ON public.coupon_redemptions FOR ALL
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Users read own coupon_redemptions" ON public.coupon_redemptions;
CREATE POLICY "Users read own coupon_redemptions"
  ON public.coupon_redemptions FOR SELECT
  USING (auth.uid() = user_id);
