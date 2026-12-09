ALTER TABLE public.platform_settings
ADD COLUMN IF NOT EXISTS cab_fleet_settings jsonb NOT NULL DEFAULT '{}'::jsonb;
