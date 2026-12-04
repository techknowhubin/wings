-- Add customizable City Selection modal style/appearance config to platform_settings
ALTER TABLE public.platform_settings
ADD COLUMN IF NOT EXISTS city_picker_config jsonb NOT NULL DEFAULT '{}'::jsonb;
