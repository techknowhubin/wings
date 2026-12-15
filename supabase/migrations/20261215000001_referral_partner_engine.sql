-- ============================================================================
-- FULL-FLEDGED REFERRAL PARTNER ENGINE (OFFLINE SPACES + CONTENT CREATORS)
-- 1. Partner types & configurable commission rules (2-3% default, 30-day TTL)
-- 2. Server-side 30-day last-touch attribution (cross-device via user_id)
-- 3. Registrations & booking conversion funnel (admin-visible, partner-toggleable)
-- 4. Commission lifecycle (pending -> approved -> paid / reversed on refund)
-- 5. Fraud flags (self-referral, rapid duplicates) + Wing Credits OTP gate
-- ============================================================================

-- 1. Commission rules per partner type
CREATE TABLE IF NOT EXISTS public.referral_commission_rules (
  partner_type                TEXT PRIMARY KEY,
  display_name                TEXT NOT NULL,
  channel                     TEXT NOT NULL DEFAULT 'offline' CHECK (channel IN ('offline', 'online')),
  code_prefix                 TEXT NOT NULL,
  default_commission_rate     NUMERIC(5,2) NOT NULL DEFAULT 2.50,
  code_validity_days          INTEGER NOT NULL DEFAULT 30,
  attribution_window_days     INTEGER NOT NULL DEFAULT 30,
  show_registrations_to_partner BOOLEAN NOT NULL DEFAULT false,
  is_active                   BOOLEAN NOT NULL DEFAULT true,
  updated_at                  TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.referral_commission_rules
  (partner_type, display_name, channel, code_prefix, default_commission_rate, code_validity_days, attribution_window_days, show_registrations_to_partner)
VALUES
  ('food_court',      'Food Court / Food Park',      'offline', 'FOOD', 2.50, 30, 30, false),
  ('restaurant',      'Cafe / Restaurant / Chai Point','offline', 'CAFE', 2.50, 30, 30, false),
  ('public_spot',     'Public Spots',                'offline', 'SPOT', 2.00, 30, 30, false),
  ('hub',             'Hub Partner',                 'offline', 'HUB',  2.50, 30, 30, false),
  ('franchise',       'Franchise',                   'offline', 'FRAN', 3.00, 30, 30, false),
  ('content_creator', 'Content Creator / Influencer','online',  'CRTR', 3.00, 30, 30, false)
ON CONFLICT (partner_type) DO NOTHING;

-- 2. Extend hub_partners with offline space, creator, expiry, and payout fields
ALTER TABLE public.hub_partners
  ADD COLUMN IF NOT EXISTS channel                    TEXT NOT NULL DEFAULT 'offline',
  ADD COLUMN IF NOT EXISTS code_expires_at            TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS code_ttl_days              INTEGER NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS maps_url                   TEXT,
  ADD COLUMN IF NOT EXISTS standee_count              INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS placement_type             TEXT,
  ADD COLUMN IF NOT EXISTS creator_platform           TEXT,
  ADD COLUMN IF NOT EXISTS creator_handle             TEXT,
  ADD COLUMN IF NOT EXISTS upi_id                     TEXT,
  ADD COLUMN IF NOT EXISTS bank_account_name          TEXT,
  ADD COLUMN IF NOT EXISTS bank_account_number        TEXT,
  ADD COLUMN IF NOT EXISTS bank_ifsc                  TEXT,
  ADD COLUMN IF NOT EXISTS owner_user_id              UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS show_registrations_override BOOLEAN;

-- Backfill code_expires_at for existing active partners (30 days from now if unset)
UPDATE public.hub_partners
SET code_expires_at = now() + interval '30 days'
WHERE code_expires_at IS NULL;

-- 3. Server-side 30-day last-touch attribution table
CREATE TABLE IF NOT EXISTS public.referral_attributions (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_token             TEXT NOT NULL,
  user_id                   UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  partner_id                UUID NOT NULL REFERENCES public.hub_partners(id) ON DELETE CASCADE,
  referral_code             TEXT NOT NULL,
  channel                   TEXT NOT NULL DEFAULT 'offline',
  landing_path              TEXT,
  first_scanned_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_touch_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at                TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '30 days'),
  converted_registration_at TIMESTAMPTZ,
  converted_booking_id      UUID,
  converted_booking_at      TIMESTAMPTZ,
  is_active                 BOOLEAN NOT NULL DEFAULT true,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (visitor_token)
);

CREATE INDEX IF NOT EXISTS idx_ref_attr_user    ON public.referral_attributions(user_id);
CREATE INDEX IF NOT EXISTS idx_ref_attr_partner ON public.referral_attributions(partner_id);
CREATE INDEX IF NOT EXISTS idx_ref_attr_expires ON public.referral_attributions(expires_at);

-- 4. Partner registrations funnel (tracked in DB & Admin; hidden from partner dashboard by default)
CREATE TABLE IF NOT EXISTS public.partner_registrations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id      UUID NOT NULL REFERENCES public.hub_partners(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referral_code   TEXT NOT NULL,
  attribution_id  UUID REFERENCES public.referral_attributions(id) ON DELETE SET NULL,
  registered_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  has_booked      BOOLEAN NOT NULL DEFAULT false,
  first_booking_id UUID,
  first_booked_at TIMESTAMPTZ,
  reward_amount   NUMERIC(12,2) NOT NULL DEFAULT 0,
  reward_status   TEXT NOT NULL DEFAULT 'not_applicable'
                  CHECK (reward_status IN ('not_applicable', 'pending', 'paid')),
  UNIQUE (user_id)
);

CREATE INDEX IF NOT EXISTS idx_partner_reg_partner ON public.partner_registrations(partner_id);

-- Store partner attribution on profiles for cross-device persistence
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS partner_referral_code       TEXT,
  ADD COLUMN IF NOT EXISTS partner_referral_expires_at TIMESTAMPTZ;

-- 5. Extend referral_transactions for approval, payout, refund reversal, and fraud flags
ALTER TABLE public.referral_transactions
  ADD COLUMN IF NOT EXISTS approval_status  TEXT NOT NULL DEFAULT 'pending'
    CHECK (approval_status IN ('pending', 'approved', 'paid', 'reversed')),
  ADD COLUMN IF NOT EXISTS trip_completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS approved_at       TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS approved_by       UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS paid_at           TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payout_batch_id   UUID,
  ADD COLUMN IF NOT EXISTS reversed_at       TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reversal_reason   TEXT,
  ADD COLUMN IF NOT EXISTS fraud_flag        BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS fraud_reason      TEXT,
  ADD COLUMN IF NOT EXISTS booking_source    TEXT DEFAULT 'bookings';

-- 6. Partner payout batches
CREATE TABLE IF NOT EXISTS public.partner_payout_batches (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id        UUID NOT NULL REFERENCES public.hub_partners(id) ON DELETE CASCADE,
  amount            NUMERIC(12,2) NOT NULL,
  transaction_count INTEGER NOT NULL DEFAULT 0,
  payout_method     TEXT NOT NULL DEFAULT 'upi',
  payout_reference  TEXT,
  notes             TEXT,
  status            TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('approved', 'paid')),
  approved_by       UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  paid_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Fraud flags table
CREATE TABLE IF NOT EXISTS public.referral_fraud_flags (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id        UUID REFERENCES public.hub_partners(id) ON DELETE CASCADE,
  transaction_id    UUID REFERENCES public.referral_transactions(id) ON DELETE CASCADE,
  user_id           UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  flag_type         TEXT NOT NULL CHECK (flag_type IN ('self_referral', 'duplicate_device', 'rapid_burst', 'unverified_signup', 'other')),
  severity          TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high')),
  details           TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'dismissed', 'confirmed_fraud')),
  resolved_by       UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved_at       TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ref_fraud_status ON public.referral_fraud_flags(status);

-- 8. RLS Policies
ALTER TABLE public.referral_commission_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_attributions     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_registrations     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_payout_batches    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_fraud_flags      ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_commission_rules" ON public.referral_commission_rules;
CREATE POLICY "public_read_commission_rules" ON public.referral_commission_rules
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "admin_manage_commission_rules" ON public.referral_commission_rules;
CREATE POLICY "admin_manage_commission_rules" ON public.referral_commission_rules
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('admin', 'moderator'))
  );

DROP POLICY IF EXISTS "user_read_own_attribution" ON public.referral_attributions;
CREATE POLICY "user_read_own_attribution" ON public.referral_attributions
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "admin_manage_attributions" ON public.referral_attributions;
CREATE POLICY "admin_manage_attributions" ON public.referral_attributions
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('admin', 'moderator'))
  );

DROP POLICY IF EXISTS "admin_manage_partner_registrations" ON public.partner_registrations;
CREATE POLICY "admin_manage_partner_registrations" ON public.partner_registrations
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('admin', 'moderator'))
  );

DROP POLICY IF EXISTS "admin_manage_payout_batches" ON public.partner_payout_batches;
CREATE POLICY "admin_manage_payout_batches" ON public.partner_payout_batches
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('admin', 'moderator'))
  );

DROP POLICY IF EXISTS "public_read_partner_payout_batches" ON public.partner_payout_batches;
CREATE POLICY "public_read_partner_payout_batches" ON public.partner_payout_batches
  FOR SELECT USING (
    partner_id IN (SELECT id FROM public.hub_partners WHERE is_active = true)
  );

DROP POLICY IF EXISTS "admin_manage_fraud_flags" ON public.referral_fraud_flags;
CREATE POLICY "admin_manage_fraud_flags" ON public.referral_fraud_flags
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('admin', 'moderator'))
  );

-- 9. RPC: Record last-touch 30-day partner attribution & deduplicated QR scan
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

  SELECT hp.*, COALESCE(rcr.attribution_window_days, 30) AS rule_window_days
  INTO v_partner
  FROM public.hub_partners hp
  LEFT JOIN public.referral_commission_rules rcr ON rcr.partner_type = hp.hub_type
  WHERE (UPPER(hp.referral_id) = v_clean_code OR UPPER(hp.qr_tracking_id) = v_clean_code)
    AND hp.is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'partner_not_found');
  END IF;

  IF v_partner.code_expires_at IS NOT NULL AND v_partner.code_expires_at < now() THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'code_expired');
  END IF;

  v_window_days := COALESCE(v_partner.rule_window_days, 30);
  v_expires_at  := now() + make_interval(days => v_window_days);

  SELECT id, partner_id, last_touch_at
  INTO v_existing
  FROM public.referral_attributions
  WHERE visitor_token = p_visitor_token;

  -- Increment QR scans if requested and not scanned for the same partner in last 5 minutes
  IF p_count_scan AND (
    v_existing.id IS NULL
    OR v_existing.partner_id <> v_partner.id
    OR v_existing.last_touch_at < (now() - interval '5 minutes')
  ) THEN
    UPDATE public.hub_partners
    SET qr_scans = COALESCE(qr_scans, 0) + 1
    WHERE id = v_partner.id;
  END IF;

  -- Last-touch attribution upsert (overwrites previous partner within 30 days)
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

  -- Cross-device sync on user profile if logged in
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
    'expires_at', v_expires_at
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_partner_attribution(TEXT, TEXT, UUID, TEXT, BOOLEAN) TO anon, authenticated, service_role;

-- 10. RPC: Bind visitor attribution to user on login/signup (cross-device) + record registration
CREATE OR REPLACE FUNCTION public.bind_partner_attribution_to_user(
  p_visitor_token     TEXT,
  p_user_id           UUID,
  p_is_new_signup     BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_attr        RECORD;
  v_partner_code TEXT;
  v_expires_at  TIMESTAMPTZ;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN jsonb_build_object('ok', false);
  END IF;

  -- Find active unexpired attribution for visitor_token
  IF COALESCE(p_visitor_token, '') <> '' THEN
    SELECT * INTO v_attr
    FROM public.referral_attributions
    WHERE visitor_token = p_visitor_token
      AND is_active = true
      AND expires_at > now()
    LIMIT 1;
  END IF;

  IF v_attr.id IS NOT NULL THEN
    -- Bind user_id onto attribution
    UPDATE public.referral_attributions
    SET user_id = p_user_id, updated_at = now()
    WHERE id = v_attr.id;

    UPDATE public.profiles
    SET
      partner_referral_code       = v_attr.referral_code,
      partner_referral_expires_at = v_attr.expires_at
    WHERE id = p_user_id;

    IF p_is_new_signup THEN
      UPDATE public.referral_attributions
      SET converted_registration_at = COALESCE(converted_registration_at, now())
      WHERE id = v_attr.id;

      INSERT INTO public.partner_registrations (partner_id, user_id, referral_code, attribution_id)
      VALUES (v_attr.partner_id, p_user_id, v_attr.referral_code, v_attr.id)
      ON CONFLICT (user_id) DO NOTHING;
    END IF;

    RETURN jsonb_build_object(
      'ok', true,
      'referral_code', v_attr.referral_code,
      'expires_at', v_attr.expires_at
    );
  END IF;

  -- Otherwise check if user already has an active cross-device attribution on profile
  SELECT partner_referral_code, partner_referral_expires_at
  INTO v_partner_code, v_expires_at
  FROM public.profiles
  WHERE id = p_user_id;

  IF v_partner_code IS NOT NULL AND v_expires_at IS NOT NULL AND v_expires_at > now() THEN
    RETURN jsonb_build_object(
      'ok', true,
      'referral_code', v_partner_code,
      'expires_at', v_expires_at,
      'cross_device', true
    );
  END IF;

  RETURN jsonb_build_object('ok', false);
END;
$$;

GRANT EXECUTE ON FUNCTION public.bind_partner_attribution_to_user(TEXT, UUID, BOOLEAN) TO authenticated, service_role;

-- 11. Admin RPCs: Approve commissions, Create payout batch, Reverse commission, Renew code
CREATE OR REPLACE FUNCTION public.approve_referral_commissions(p_tx_ids UUID[])
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('admin', 'moderator')) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  UPDATE public.referral_transactions
  SET
    approval_status = 'approved',
    approved_at     = now(),
    approved_by     = auth.uid()
  WHERE id = ANY(p_tx_ids)
    AND approval_status = 'pending'
    AND payment_status <> 'refunded';

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_partner_payout(
  p_partner_id  UUID,
  p_tx_ids      UUID[],
  p_method      TEXT DEFAULT 'upi',
  p_reference   TEXT DEFAULT NULL,
  p_notes       TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total    NUMERIC(12,2);
  v_cnt      INTEGER;
  v_batch_id UUID;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('admin', 'moderator')) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT COALESCE(SUM(commission_amount), 0), COUNT(*)
  INTO v_total, v_cnt
  FROM public.referral_transactions
  WHERE id = ANY(p_tx_ids)
    AND partner_id = p_partner_id
    AND approval_status IN ('pending', 'approved')
    AND payment_status <> 'refunded';

  IF v_cnt = 0 OR v_total <= 0 THEN
    RAISE EXCEPTION 'No eligible transactions selected for payout';
  END IF;

  INSERT INTO public.partner_payout_batches (
    partner_id, amount, transaction_count, payout_method, payout_reference, notes, status, approved_by, paid_at
  )
  VALUES (
    p_partner_id, v_total, v_cnt, COALESCE(p_method, 'upi'), p_reference, p_notes, 'paid', auth.uid(), now()
  )
  RETURNING id INTO v_batch_id;

  UPDATE public.referral_transactions
  SET
    approval_status = 'paid',
    approved_at     = COALESCE(approved_at, now()),
    approved_by     = COALESCE(approved_by, auth.uid()),
    paid_at         = now(),
    payout_batch_id = v_batch_id
  WHERE id = ANY(p_tx_ids)
    AND partner_id = p_partner_id
    AND approval_status IN ('pending', 'approved')
    AND payment_status <> 'refunded';

  RETURN v_batch_id;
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

  UPDATE public.hub_partners
  SET
    total_referrals  = GREATEST(0, COALESCE(total_referrals, 0) - 1),
    total_revenue    = GREATEST(0, COALESCE(total_revenue, 0) - COALESCE(v_tx.booking_amount, 0)),
    total_commission = GREATEST(0, COALESCE(total_commission, 0) - COALESCE(v_tx.commission_amount, 0)),
    updated_at       = now()
  WHERE id = v_tx.partner_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.renew_partner_code(
  p_partner_id UUID,
  p_days       INTEGER DEFAULT 30,
  p_new_code   TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('admin', 'moderator')) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  UPDATE public.hub_partners
  SET
    code_expires_at = now() + make_interval(days => GREATEST(1, COALESCE(p_days, 30))),
    code_ttl_days   = GREATEST(1, COALESCE(p_days, 30)),
    referral_id     = COALESCE(NULLIF(TRIM(p_new_code), ''), referral_id),
    qr_tracking_id  = COALESCE(NULLIF(TRIM(p_new_code), ''), qr_tracking_id),
    referral_link   = CASE
                        WHEN NULLIF(TRIM(p_new_code), '') IS NOT NULL
                        THEN 'https://xplorwing.com?ref=' || UPPER(TRIM(p_new_code))
                        ELSE referral_link
                      END,
    updated_at      = now()
  WHERE id = p_partner_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.approve_referral_commissions(UUID[]) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_partner_payout(UUID, UUID[], TEXT, TEXT, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reverse_referral_commission(UUID, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.renew_partner_code(UUID, INTEGER, TEXT) TO authenticated, service_role;

-- 12. Fix Wing Credits signup referral capture + WhatsApp OTP fraud gate
ALTER TABLE public.wallet_settings
  ADD COLUMN IF NOT EXISTS require_phone_for_referral BOOLEAN NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.handle_new_user_wallet() RETURNS TRIGGER AS $$
DECLARE
  v_referral_code   TEXT;
  v_signup_bonus    NUMERIC;
  v_referral_bonus  NUMERIC;
  v_program_enabled BOOLEAN;
  v_require_phone   BOOLEAN;
  v_referral_source TEXT;
  v_referrer_id     UUID;
  v_rows_inserted   INT;
BEGIN
  v_referral_code := generate_referral_code(NEW.id);
  UPDATE profiles SET referral_code = v_referral_code WHERE id = NEW.id;

  INSERT INTO wallets (user_id, balance) VALUES (NEW.id, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT signup_bonus, referral_bonus, program_enabled, COALESCE(require_phone_for_referral, true)
  INTO v_signup_bonus, v_referral_bonus, v_program_enabled, v_require_phone
  FROM wallet_settings LIMIT 1;

  IF v_program_enabled AND v_signup_bonus > 0 THEN
    PERFORM process_wallet_transaction(
      NEW.id, 'signup_bonus', v_signup_bonus, 'system', NULL
    );
  END IF;

  IF v_program_enabled AND v_referral_bonus > 0 THEN
    v_referral_source := COALESCE(NEW.referral_source, (SELECT referral_source FROM profiles WHERE id = NEW.id));

    -- Signup fraud gate: require verified phone (or phone present) when enabled
    IF v_require_phone AND (NEW.phone IS NULL OR TRIM(NEW.phone) = '') THEN
      RETURN NEW;
    END IF;

    IF v_referral_source IS NOT NULL AND v_referral_source ~ '^WING[A-Z0-9]{6,}$' THEN
      SELECT id INTO v_referrer_id
      FROM profiles
      WHERE referral_code = v_referral_source
        AND id <> NEW.id
      LIMIT 1;

      IF v_referrer_id IS NOT NULL THEN
        INSERT INTO referrals (referrer_id, referred_user_id, referral_code, reward_amount, status)
        VALUES (v_referrer_id, NEW.id, v_referral_source, v_referral_bonus, 'completed')
        ON CONFLICT (referred_user_id) DO NOTHING;

        GET DIAGNOSTICS v_rows_inserted = ROW_COUNT;
        IF v_rows_inserted > 0 THEN
          PERFORM process_wallet_transaction(
            v_referrer_id, 'referral_reward', v_referral_bonus, 'referral_system', NULL
          );
        END IF;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
