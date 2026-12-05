-- Add theme_settings JSONB column to platform_settings for advanced light/dark theme & font config
ALTER TABLE public.platform_settings
ADD COLUMN IF NOT EXISTS theme_settings jsonb NOT NULL DEFAULT '{}'::jsonb;
