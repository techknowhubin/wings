-- Add exclusive_features JSONB column to platform_settings for mobile-only feature configs
ALTER TABLE public.platform_settings
ADD COLUMN IF NOT EXISTS exclusive_features jsonb NOT NULL DEFAULT '{}'::jsonb;
