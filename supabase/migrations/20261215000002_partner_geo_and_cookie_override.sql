-- Add Google Maps coordinates, per-partner cookie window override, and secret portal access token
ALTER TABLE public.hub_partners
  ADD COLUMN IF NOT EXISTS latitude                        NUMERIC(10,7),
  ADD COLUMN IF NOT EXISTS longitude                       NUMERIC(10,7),
  ADD COLUMN IF NOT EXISTS attribution_window_days_override INTEGER,
  ADD COLUMN IF NOT EXISTS access_token                    TEXT;

UPDATE public.hub_partners
SET access_token = encode(gen_random_bytes(16), 'hex')
WHERE access_token IS NULL;

-- Update record_partner_attribution to respect per-partner cookie window override
CREATE OR REPLACE FUNCTION public.record_partner_attribution(
  p_code          TEXT,
  p_visitor_token TEXT,
  p_user_id       UUID DEFAULT NULL,
  p_landing_path  TEXT DEFAULT '/',
  p_count_scan    BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_code   TEXT := UPPER(TRIM(COALESCE(p_code, '')));
  v_partner      RECORD;
  v_window_days  INTEGER := 30;
  v_expires_at   TIMESTAMPTZ;
  v_existing     RECORD;
  v_attr_id      UUID;
BEGIN
  IF v_clean_code = '' OR COALESCE(p_visitor_token, '') = '' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_input');
  END IF;

  SELECT
    hp.*,
    COALESCE(hp.attribution_window_days_override, rcr.attribution_window_days, 30) AS effective_window_days
  INTO v_partner
  FROM public.hub_partners hp
  LEFT JOIN public.referral_commission_rules rcr ON rcr.partner_type = hp.hub_type
  WHERE (UPPER(hp.referral_id) = v_clean_code OR UPPER(hp.qr_tracking_id) = v_clean_code)
    AND hp.is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'partner_not_found');
  END IF;

  v_window_days := GREATEST(1, COALESCE(v_partner.effective_window_days, 30));
  v_expires_at  := now() + make_interval(days => v_window_days);

  SELECT id, partner_id, last_touch_at
  INTO v_existing
  FROM public.referral_attributions
  WHERE visitor_token = p_visitor_token;

  IF p_count_scan AND (
    v_existing.id IS NULL
    OR v_existing.partner_id <> v_partner.id
    OR v_existing.last_touch_at < (now() - interval '5 minutes')
  ) THEN
    UPDATE public.hub_partners
    SET qr_scans = COALESCE(qr_scans, 0) + 1
    WHERE id = v_partner.id;
  END IF;

  INSERT INTO public.referral_attributions (
    visitor_token, user_id, partner_id, referral_code, channel,
    landing_path, first_scanned_at, last_touch_at, expires_at, is_active, updated_at
  )
  VALUES (
    p_visitor_token, p_user_id, v_partner.id, COALESCE(v_partner.referral_id, v_clean_code),
    COALESCE(v_partner.channel, 'offline'), p_landing_path, now(), now(), v_expires_at, true, now()
  )
  ON CONFLICT (visitor_token) DO UPDATE SET
    user_id       = COALESCE(EXCLUDED.user_id, public.referral_attributions.user_id),
    partner_id    = EXCLUDED.partner_id,
    referral_code = EXCLUDED.referral_code,
    channel       = EXCLUDED.channel,
    landing_path  = COALESCE(EXCLUDED.landing_path, public.referral_attributions.landing_path),
    last_touch_at = now(),
    expires_at    = EXCLUDED.expires_at,
    is_active     = true,
    updated_at    = now()
  RETURNING id INTO v_attr_id;

  IF p_user_id IS NOT NULL THEN
    UPDATE public.profiles
    SET
      partner_referral_code       = COALESCE(v_partner.referral_id, v_clean_code),
      partner_referral_expires_at = v_expires_at
    WHERE id = p_user_id;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'attribution_id', v_attr_id,
    'partner_id', v_partner.id,
    'referral_code', COALESCE(v_partner.referral_id, v_clean_code),
    'window_days', v_window_days,
    'expires_at', v_expires_at
  );
END;
$$;

-- Cleanup removed partner types & rename local_spot -> public_spot
UPDATE public.hub_partners SET hub_type = 'restaurant' WHERE hub_type = 'high_street';
UPDATE public.hub_partners SET hub_type = 'public_spot' WHERE hub_type = 'local_spot';

DELETE FROM public.referral_commission_rules WHERE partner_type IN ('high_street', 'cab_driver', 'local_spot');

INSERT INTO public.referral_commission_rules
  (partner_type, display_name, channel, code_prefix, default_commission_rate, code_validity_days, attribution_window_days, show_registrations_to_partner)
VALUES
  ('public_spot', 'Public Spots', 'offline', 'SPOT', 2.00, 30, 30, false)
ON CONFLICT (partner_type) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  channel = EXCLUDED.channel,
  code_prefix = EXCLUDED.code_prefix;

-- Partner QR/referral codes are permanent once assigned (never expire for printed standees)
UPDATE public.hub_partners SET code_expires_at = NULL WHERE code_expires_at IS NOT NULL;

-- Support incomplete onboarding drafts in hub_partners
ALTER TABLE public.hub_partners
  ADD COLUMN IF NOT EXISTS onboarding_status TEXT NOT NULL DEFAULT 'completed'
    CHECK (onboarding_status IN ('draft', 'completed'));

ALTER TABLE public.hub_partners
  ALTER COLUMN partner_name  DROP NOT NULL,
  ALTER COLUMN partner_phone DROP NOT NULL,
  ALTER COLUMN address       DROP NOT NULL,
  ALTER COLUMN city          DROP NOT NULL,
  ALTER COLUMN state         DROP NOT NULL;

ALTER TABLE public.hub_partners
  ALTER COLUMN code_ttl_days DROP NOT NULL;

-- Update hub_partners_hub_type_check to allow all offline & online partner categories
ALTER TABLE public.hub_partners
  DROP CONSTRAINT IF EXISTS hub_partners_hub_type_check;

ALTER TABLE public.hub_partners
  ADD CONSTRAINT hub_partners_hub_type_check
  CHECK (hub_type IN ('food_court', 'restaurant', 'public_spot', 'hub', 'collaborator', 'franchise', 'content_creator'));
