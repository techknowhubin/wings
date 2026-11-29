-- Dynamic service cities management (add, remove, temporarily disable/enable)

CREATE TABLE IF NOT EXISTS public.service_cities (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug       TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL,
  tagline    TEXT,
  image_url  TEXT,
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.service_cities (slug, name, tagline, is_enabled, sort_order)
VALUES
  ('hyderabad', 'Hyderabad', 'City of Pearls', true, 1),
  ('bangalore', 'Bangalore', 'Garden City', true, 2)
ON CONFLICT (slug) DO NOTHING;

ALTER TABLE public.service_cities ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read service cities" ON public.service_cities;
CREATE POLICY "Public can read service cities"
  ON public.service_cities FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can manage service cities" ON public.service_cities;
CREATE POLICY "Admins can manage service cities"
  ON public.service_cities FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
