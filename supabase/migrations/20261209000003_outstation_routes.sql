ALTER TABLE public.platform_settings
ADD COLUMN IF NOT EXISTS outstation_routes jsonb NOT NULL DEFAULT '[]'::jsonb;
