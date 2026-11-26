-- ============================================================================
-- Upgrade Packages Module (tour_packages + normalized child tables + RLS)
-- Preserves all existing tour_packages data and existing booking flow.
-- ============================================================================

-- 1. Extend tour_packages with new fields (nullable / safe defaults)
ALTER TABLE public.tour_packages
  ADD COLUMN IF NOT EXISTS slug TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS state TEXT,
  ADD COLUMN IF NOT EXISTS distance_km INTEGER,
  ADD COLUMN IF NOT EXISTS min_age INTEGER DEFAULT 5,
  ADD COLUMN IF NOT EXISTS tags TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS difficulty TEXT,
  ADD COLUMN IF NOT EXISTS best_time TEXT,
  ADD COLUMN IF NOT EXISTS enquiry_only BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS tagline TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS video_url TEXT,
  ADD COLUMN IF NOT EXISTS brochure_url TEXT,
  ADD COLUMN IF NOT EXISTS custom_enabled BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS custom_cab_inclusions JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS captain_name TEXT,
  ADD COLUMN IF NOT EXISTS captain_photo TEXT,
  ADD COLUMN IF NOT EXISTS captain_bio TEXT,
  ADD COLUMN IF NOT EXISTS cancellation_policy TEXT,
  ADD COLUMN IF NOT EXISTS refund_policy TEXT,
  ADD COLUMN IF NOT EXISTS terms_notes TEXT,
  ADD COLUMN IF NOT EXISTS why_xplorwing JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS meta_title TEXT,
  ADD COLUMN IF NOT EXISTS meta_description TEXT,
  ADD COLUMN IF NOT EXISTS og_image TEXT;

-- Default Bangalore start city where null
ALTER TABLE public.tour_packages
  ALTER COLUMN departure_city SET DEFAULT 'Bangalore';

-- Allow Day 0 in package_itinerary_days (already INTEGER, ensure sort_order exists)
ALTER TABLE public.package_itinerary_days
  ADD COLUMN IF NOT EXISTS sort_order INTEGER DEFAULT 0;

-- Extend package_gallery with sort_order
ALTER TABLE public.package_gallery
  ADD COLUMN IF NOT EXISTS sort_order INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS caption TEXT;

-- Extend package_departures with per-variant availability
ALTER TABLE public.package_departures
  ADD COLUMN IF NOT EXISTS variant_availability JSONB DEFAULT '{}'::jsonb;

-- Extend package_bookings with variant, vehicle, travel_date, pax_count, pickup_point, booking_mode
ALTER TABLE public.package_bookings
  ADD COLUMN IF NOT EXISTS variant_name TEXT,
  ADD COLUMN IF NOT EXISTS vehicle_type TEXT,
  ADD COLUMN IF NOT EXISTS travel_date DATE,
  ADD COLUMN IF NOT EXISTS pax_count INTEGER,
  ADD COLUMN IF NOT EXISTS pickup_point TEXT,
  ADD COLUMN IF NOT EXISTS booking_mode TEXT DEFAULT 'group';

-- 2. New normalized child tables
CREATE TABLE IF NOT EXISTS public.package_highlights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id UUID NOT NULL REFERENCES public.tour_packages(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.package_facts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id UUID NOT NULL REFERENCES public.tour_packages(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  value TEXT NOT NULL,
  icon TEXT DEFAULT 'info',
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.package_day_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  day_id UUID NOT NULL REFERENCES public.package_itinerary_days(id) ON DELETE CASCADE,
  time TEXT NOT NULL,
  text TEXT NOT NULL,
  self_sponsored BOOLEAN DEFAULT false,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.package_places (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  day_id UUID NOT NULL REFERENCES public.package_itinerary_days(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  image TEXT,
  note TEXT,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.package_inclusions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id UUID NOT NULL REFERENCES public.tour_packages(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('include', 'exclude')),
  text TEXT NOT NULL,
  icon TEXT DEFAULT 'check',
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.package_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id UUID NOT NULL REFERENCES public.tour_packages(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  has_meals BOOLEAN DEFAULT false,
  description TEXT,
  inclusions_override TEXT[] DEFAULT '{}',
  regular_price DECIMAL(10, 2) NOT NULL,
  discounted_price DECIMAL(10, 2),
  badge TEXT,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.package_custom_vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id UUID NOT NULL REFERENCES public.tour_packages(id) ON DELETE CASCADE,
  vehicle_type TEXT NOT NULL,
  capacity INTEGER NOT NULL,
  example_model TEXT,
  price DECIMAL(10, 2) NOT NULL,
  notes TEXT,
  enabled BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.package_pickups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id UUID NOT NULL REFERENCES public.tour_packages(id) ON DELETE CASCADE,
  point_type TEXT NOT NULL DEFAULT 'pickup' CHECK (point_type IN ('pickup', 'drop')),
  name TEXT NOT NULL,
  time TEXT,
  map_link TEXT,
  landmark TEXT,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.package_carry_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id UUID NOT NULL REFERENCES public.tour_packages(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.package_faqs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id UUID NOT NULL REFERENCES public.tour_packages(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.package_enquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id UUID REFERENCES public.tour_packages(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  travel_date DATE,
  group_size INTEGER DEFAULT 1,
  message TEXT,
  status TEXT DEFAULT 'new',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.package_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id UUID NOT NULL REFERENCES public.tour_packages(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT NOT NULL,
  photos TEXT[] DEFAULT '{}',
  verified_booking BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_tour_packages_slug ON public.tour_packages(slug);
CREATE INDEX IF NOT EXISTS idx_tour_packages_status ON public.tour_packages(status);
CREATE INDEX IF NOT EXISTS idx_package_highlights_pkg ON public.package_highlights(package_id);
CREATE INDEX IF NOT EXISTS idx_package_facts_pkg ON public.package_facts(package_id);
CREATE INDEX IF NOT EXISTS idx_package_day_items_day ON public.package_day_items(day_id);
CREATE INDEX IF NOT EXISTS idx_package_places_day ON public.package_places(day_id);
CREATE INDEX IF NOT EXISTS idx_package_inclusions_pkg ON public.package_inclusions(package_id);
CREATE INDEX IF NOT EXISTS idx_package_variants_pkg ON public.package_variants(package_id);
CREATE INDEX IF NOT EXISTS idx_package_custom_vehicles_pkg ON public.package_custom_vehicles(package_id);
CREATE INDEX IF NOT EXISTS idx_package_pickups_pkg ON public.package_pickups(package_id);
CREATE INDEX IF NOT EXISTS idx_package_carry_items_pkg ON public.package_carry_items(package_id);
CREATE INDEX IF NOT EXISTS idx_package_faqs_pkg ON public.package_faqs(package_id);
CREATE INDEX IF NOT EXISTS idx_package_reviews_pkg ON public.package_reviews(package_id);

-- 3. Enable RLS on all new tables
ALTER TABLE public.package_highlights ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.package_facts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.package_day_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.package_places ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.package_inclusions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.package_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.package_custom_vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.package_pickups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.package_carry_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.package_faqs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.package_enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.package_reviews ENABLE ROW LEVEL SECURITY;

-- 4. Hardened RLS Policies
-- Public SELECT only when parent tour_packages.status = 'published'; Admin full CRUD via has_role().

-- tour_packages public select policy: restrict to published (admin still sees all)
DROP POLICY IF EXISTS "Anyone can read tour packages" ON public.tour_packages;
DROP POLICY IF EXISTS "Public can read published tour packages" ON public.tour_packages;
CREATE POLICY "Public can read published tour packages"
  ON public.tour_packages FOR SELECT
  USING (status = 'published' OR public.has_role(auth.uid(), 'admin'));

-- Helper pattern for package_id child tables
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'package_highlights',
    'package_facts',
    'package_inclusions',
    'package_variants',
    'package_custom_vehicles',
    'package_pickups',
    'package_carry_items',
    'package_faqs'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Public can read published %1$s" ON public.%1$s;', tbl);
    EXECUTE format('
      CREATE POLICY "Public can read published %1$s"
        ON public.%1$s FOR SELECT
        USING (
          EXISTS (
            SELECT 1 FROM public.tour_packages tp
            WHERE tp.id = %1$s.package_id AND (tp.status = ''published'' OR public.has_role(auth.uid(), ''admin''))
          )
        );', tbl);

    EXECUTE format('DROP POLICY IF EXISTS "Admins can insert %1$s" ON public.%1$s;', tbl);
    EXECUTE format('
      CREATE POLICY "Admins can insert %1$s"
        ON public.%1$s FOR INSERT
        WITH CHECK (public.has_role(auth.uid(), ''admin''));', tbl);

    EXECUTE format('DROP POLICY IF EXISTS "Admins can update %1$s" ON public.%1$s;', tbl);
    EXECUTE format('
      CREATE POLICY "Admins can update %1$s"
        ON public.%1$s FOR UPDATE
        USING (public.has_role(auth.uid(), ''admin''))
        WITH CHECK (public.has_role(auth.uid(), ''admin''));', tbl);

    EXECUTE format('DROP POLICY IF EXISTS "Admins can delete %1$s" ON public.%1$s;', tbl);
    EXECUTE format('
      CREATE POLICY "Admins can delete %1$s"
        ON public.%1$s FOR DELETE
        USING (public.has_role(auth.uid(), ''admin''));', tbl);
  END LOOP;
END $$;

-- Day child tables (package_day_items, package_places) via package_itinerary_days -> tour_packages
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['package_day_items', 'package_places']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Public can read published %1$s" ON public.%1$s;', tbl);
    EXECUTE format('
      CREATE POLICY "Public can read published %1$s"
        ON public.%1$s FOR SELECT
        USING (
          EXISTS (
            SELECT 1 FROM public.package_itinerary_days d
            JOIN public.tour_packages tp ON tp.id = d.package_id
            WHERE d.id = %1$s.day_id AND (tp.status = ''published'' OR public.has_role(auth.uid(), ''admin''))
          )
        );', tbl);

    EXECUTE format('DROP POLICY IF EXISTS "Admins can insert %1$s" ON public.%1$s;', tbl);
    EXECUTE format('
      CREATE POLICY "Admins can insert %1$s"
        ON public.%1$s FOR INSERT
        WITH CHECK (public.has_role(auth.uid(), ''admin''));', tbl);

    EXECUTE format('DROP POLICY IF EXISTS "Admins can update %1$s" ON public.%1$s;', tbl);
    EXECUTE format('
      CREATE POLICY "Admins can update %1$s"
        ON public.%1$s FOR UPDATE
        USING (public.has_role(auth.uid(), ''admin''))
        WITH CHECK (public.has_role(auth.uid(), ''admin''));', tbl);

    EXECUTE format('DROP POLICY IF EXISTS "Admins can delete %1$s" ON public.%1$s;', tbl);
    EXECUTE format('
      CREATE POLICY "Admins can delete %1$s"
        ON public.%1$s FOR DELETE
        USING (public.has_role(auth.uid(), ''admin''));', tbl);
  END LOOP;
END $$;

-- package_enquiries: anyone can submit an enquiry, only admin can read/manage
DROP POLICY IF EXISTS "Public can submit package enquiries" ON public.package_enquiries;
CREATE POLICY "Public can submit package enquiries"
  ON public.package_enquiries FOR INSERT
  WITH CHECK (length(trim(name)) > 0 AND length(trim(phone)) >= 6);

DROP POLICY IF EXISTS "Admins can manage package enquiries" ON public.package_enquiries;
CREATE POLICY "Admins can manage package enquiries"
  ON public.package_enquiries FOR ALL
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- package_reviews: public read for published packages; authenticated users can insert; admin/owner can delete
DROP POLICY IF EXISTS "Public can read package reviews" ON public.package_reviews;
CREATE POLICY "Public can read package reviews"
  ON public.package_reviews FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.tour_packages tp
      WHERE tp.id = package_reviews.package_id AND (tp.status = 'published' OR public.has_role(auth.uid(), 'admin'))
    )
  );

DROP POLICY IF EXISTS "Authenticated users can add package reviews" ON public.package_reviews;
CREATE POLICY "Authenticated users can add package reviews"
  ON public.package_reviews FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins or authors can delete package reviews" ON public.package_reviews;
CREATE POLICY "Admins or authors can delete package reviews"
  ON public.package_reviews FOR DELETE
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
