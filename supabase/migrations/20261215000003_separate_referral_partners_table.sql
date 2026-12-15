-- ============================================================================
-- SEPARATE REFERRAL PARTNERS TABLE (public.referral_partners)
-- Decouples Referral Partners (offline spaces + online creators) from hub_partners
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.referral_partners (
  id                              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_name                   TEXT NOT NULL,
  partner_name                    TEXT,
  partner_phone                   TEXT,
  partner_email                   TEXT,
  address                         TEXT,
  city                            TEXT,
  state                           TEXT,
  pincode                         TEXT,
  latitude                        NUMERIC(10,7),
  longitude                       NUMERIC(10,7),
  maps_url                        TEXT,
  partner_type                    TEXT NOT NULL DEFAULT 'restaurant'
    CHECK (partner_type IN ('food_court', 'restaurant', 'public_spot', 'hub', 'collaborator', 'franchise', 'content_creator')),
  channel                         TEXT NOT NULL DEFAULT 'offline' CHECK (channel IN ('offline', 'online')),
  placement_type                  TEXT,
  standee_count                   INTEGER DEFAULT 1,
  creator_platform                TEXT,
  creator_handle                  TEXT,
  referral_id                     TEXT UNIQUE,
  qr_tracking_id                  TEXT UNIQUE,
  referral_link                   TEXT,
  commission_rate                 NUMERIC(5,2) NOT NULL DEFAULT 2.50,
  attribution_window_days_override INTEGER,
  upi_id                          TEXT,
  bank_account_name               TEXT,
  bank_account_number             TEXT,
  bank_ifsc                       TEXT,
  owner_user_id                   UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  show_registrations_override     BOOLEAN,
  onboarding_status               TEXT NOT NULL DEFAULT 'completed'
    CHECK (onboarding_status IN ('draft', 'completed')),
  is_active                       BOOLEAN NOT NULL DEFAULT true,
  qr_scans                        INTEGER NOT NULL DEFAULT 0,
  total_referrals                 INTEGER NOT NULL DEFAULT 0,
  total_revenue                   NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_commission                NUMERIC(12,2) NOT NULL DEFAULT 0,
  access_token                    TEXT DEFAULT encode(gen_random_bytes(16), 'hex'),
  created_by                      UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at                      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_referral_partners_ref_id ON public.referral_partners(referral_id);
CREATE INDEX IF NOT EXISTS idx_referral_partners_qr_id  ON public.referral_partners(qr_tracking_id);
CREATE INDEX IF NOT EXISTS idx_referral_partners_type   ON public.referral_partners(partner_type);

-- Migrate any existing rows from hub_partners into referral_partners (idempotent)
INSERT INTO public.referral_partners (
  id, business_name, partner_name, partner_phone, partner_email,
  address, city, state, pincode, latitude, longitude, maps_url,
  partner_type, channel, placement_type, standee_count,
  creator_platform, creator_handle, referral_id, qr_tracking_id, referral_link,
  commission_rate, attribution_window_days_override,
  upi_id, bank_account_name, bank_account_number, bank_ifsc,
  owner_user_id, show_registrations_override, onboarding_status, is_active,
  qr_scans, total_referrals, total_revenue, total_commission, access_token,
  created_by, created_at, updated_at
)
SELECT
  id,
  business_name,
  partner_name,
  partner_phone,
  partner_email,
  address,
  city,
  state,
  pincode,
  latitude,
  longitude,
  maps_url,
  CASE
    WHEN hub_type = 'high_street' THEN 'restaurant'
    WHEN hub_type = 'local_spot' THEN 'public_spot'
    WHEN hub_type IN ('food_court', 'restaurant', 'public_spot', 'hub', 'collaborator', 'franchise', 'content_creator') THEN hub_type
    ELSE 'restaurant'
  END,
  COALESCE(channel, 'offline'),
  placement_type,
  standee_count,
  creator_platform,
  creator_handle,
  COALESCE(referral_id, qr_tracking_id),
  COALESCE(qr_tracking_id, referral_id),
  referral_link,
  COALESCE(commission_rate, 2.50),
  attribution_window_days_override,
  upi_id,
  bank_account_name,
  bank_account_number,
  bank_ifsc,
  owner_user_id,
  show_registrations_override,
  COALESCE(onboarding_status, 'completed'),
  COALESCE(is_active, true),
  COALESCE(qr_scans, 0),
  COALESCE(total_referrals, 0),
  COALESCE(total_revenue, 0),
  COALESCE(total_commission, 0),
  COALESCE(access_token, encode(gen_random_bytes(16), 'hex')),
  created_by,
  COALESCE(created_at, now()),
  COALESCE(updated_at, now())
FROM public.hub_partners
ON CONFLICT (id) DO NOTHING;

-- Re-point foreign keys on referral tables to public.referral_partners(id)
ALTER TABLE public.referral_attributions
  DROP CONSTRAINT IF EXISTS referral_attributions_partner_id_fkey;
ALTER TABLE public.referral_attributions
  ADD CONSTRAINT referral_attributions_partner_id_fkey
  FOREIGN KEY (partner_id) REFERENCES public.referral_partners(id) ON DELETE CASCADE;

ALTER TABLE public.partner_registrations
  DROP CONSTRAINT IF EXISTS partner_registrations_partner_id_fkey;
ALTER TABLE public.partner_registrations
  ADD CONSTRAINT partner_registrations_partner_id_fkey
  FOREIGN KEY (partner_id) REFERENCES public.referral_partners(id) ON DELETE CASCADE;

ALTER TABLE public.referral_transactions
  DROP CONSTRAINT IF EXISTS referral_transactions_partner_id_fkey;
ALTER TABLE public.referral_transactions
  ADD CONSTRAINT referral_transactions_partner_id_fkey
  FOREIGN KEY (partner_id) REFERENCES public.referral_partners(id) ON DELETE SET NULL;

ALTER TABLE public.partner_payout_batches
  DROP CONSTRAINT IF EXISTS partner_payout_batches_partner_id_fkey;
ALTER TABLE public.partner_payout_batches
  ADD CONSTRAINT partner_payout_batches_partner_id_fkey
  FOREIGN KEY (partner_id) REFERENCES public.referral_partners(id) ON DELETE CASCADE;

ALTER TABLE public.referral_fraud_flags
  DROP CONSTRAINT IF EXISTS referral_fraud_flags_partner_id_fkey;
ALTER TABLE public.referral_fraud_flags
  ADD CONSTRAINT referral_fraud_flags_partner_id_fkey
  FOREIGN KEY (partner_id) REFERENCES public.referral_partners(id) ON DELETE CASCADE;

-- RLS Policies for referral_partners
ALTER TABLE public.referral_partners ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admin_manage_referral_partners" ON public.referral_partners;
CREATE POLICY "admin_manage_referral_partners" ON public.referral_partners
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('admin', 'moderator'))
  );

DROP POLICY IF EXISTS "public_read_active_referral_partners" ON public.referral_partners;
CREATE POLICY "public_read_active_referral_partners" ON public.referral_partners
  FOR SELECT USING (is_active = true);

-- Update referral_transactions & payout_batches public read policies to reference referral_partners
DROP POLICY IF EXISTS "public_read_referral_tx_by_partner" ON public.referral_transactions;
CREATE POLICY "public_read_referral_tx_by_partner" ON public.referral_transactions
  FOR SELECT USING (
    partner_id IN (SELECT id FROM public.referral_partners WHERE is_active = true)
  );

DROP POLICY IF EXISTS "public_read_partner_payout_batches" ON public.partner_payout_batches;
CREATE POLICY "public_read_partner_payout_batches" ON public.partner_payout_batches
  FOR SELECT USING (
    partner_id IN (SELECT id FROM public.referral_partners WHERE is_active = true)
  );

-- Update RPCs to target public.referral_partners
CREATE OR REPLACE FUNCTION public.increment_partner_qr_scans_by_code(ref_code text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.referral_partners
  SET qr_scans = COALESCE(qr_scans, 0) + 1
  WHERE (UPPER(referral_id) = UPPER(ref_code) OR UPPER(qr_tracking_id) = UPPER(ref_code))
    AND is_active = true;
END;
$$;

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
    rp.*,
    COALESCE(rp.attribution_window_days_override, rcr.attribution_window_days, 30) AS effective_window_days
  INTO v_partner
  FROM public.referral_partners rp
  LEFT JOIN public.referral_commission_rules rcr ON rcr.partner_type = rp.partner_type
  WHERE (UPPER(rp.referral_id) = v_clean_code OR UPPER(rp.qr_tracking_id) = v_clean_code)
    AND rp.is_active = true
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
    UPDATE public.referral_partners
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

CREATE OR REPLACE FUNCTION public.reverse_referral_commission(
  p_tx_id  UUID,
  p_reason TEXT DEFAULT 'Booking refunded / cancelled'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx RECORD;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('admin', 'moderator')) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_tx FROM public.referral_transactions WHERE id = p_tx_id;
  IF NOT FOUND OR v_tx.approval_status = 'reversed' THEN
    RETURN;
  END IF;

  UPDATE public.referral_transactions
  SET
    approval_status = 'reversed',
    payment_status  = 'refunded',
    reversed_at     = now(),
    reversal_reason = p_reason
  WHERE id = p_tx_id;

  UPDATE public.referral_partners
  SET
    total_referrals  = GREATEST(0, COALESCE(total_referrals, 0) - 1),
    total_revenue    = GREATEST(0, COALESCE(total_revenue, 0) - COALESCE(v_tx.booking_amount, 0)),
    total_commission = GREATEST(0, COALESCE(total_commission, 0) - COALESCE(v_tx.commission_amount, 0)),
    updated_at       = now()
  WHERE id = v_tx.partner_id;
END;
$$;
