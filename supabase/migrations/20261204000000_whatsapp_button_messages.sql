-- Add configurable per-page WhatsApp button messages to platform_settings
ALTER TABLE public.platform_settings
ADD COLUMN IF NOT EXISTS whatsapp_button_messages jsonb NOT NULL DEFAULT '{}'::jsonb;
