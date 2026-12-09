ALTER TABLE public.platform_settings
ADD COLUMN IF NOT EXISTS destination_images jsonb NOT NULL DEFAULT '{}'::jsonb;
