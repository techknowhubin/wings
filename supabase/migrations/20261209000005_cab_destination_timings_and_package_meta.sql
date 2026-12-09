-- Add Best Time to Visit, Opening Timings, Highlights to Cab Destinations
-- and Highlights, Inclusions, Exclusions, Terms & Conditions to Cab Itinerary Packages

ALTER TABLE public.cab_destinations
  ADD COLUMN IF NOT EXISTS best_time_to_visit TEXT,
  ADD COLUMN IF NOT EXISTS opening_timings TEXT,
  ADD COLUMN IF NOT EXISTS highlights TEXT;

ALTER TABLE public.cab_itinerary_packages
  ADD COLUMN IF NOT EXISTS highlights TEXT[],
  ADD COLUMN IF NOT EXISTS inclusions TEXT[],
  ADD COLUMN IF NOT EXISTS exclusions TEXT[],
  ADD COLUMN IF NOT EXISTS terms_conditions TEXT;
