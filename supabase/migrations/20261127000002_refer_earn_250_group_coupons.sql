-- 1. Refer & Earn ₹250 defaults + editable admin settings
ALTER TABLE public.wallet_settings
  ADD COLUMN IF NOT EXISTS package_referral_referrer_bonus NUMERIC(10,2) NOT NULL DEFAULT 250.00,
  ADD COLUMN IF NOT EXISTS package_referral_referee_bonus  NUMERIC(10,2) NOT NULL DEFAULT 250.00;

UPDATE public.wallet_settings
SET
  package_referral_referrer_bonus = 250.00,
  package_referral_referee_bonus  = 250.00,
  max_redemption_percentage       = LEAST(COALESCE(max_redemption_percentage, 10), 10);

-- 2. Group discount tiers per package (Automatic vs Coupon Code)
CREATE TABLE IF NOT EXISTS public.package_group_discount_tiers (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id         UUID NOT NULL REFERENCES public.tour_packages(id) ON DELETE CASCADE,
  min_pax            INT NOT NULL CHECK (min_pax >= 2),
  discount_type      TEXT NOT NULL CHECK (discount_type IN ('percent', 'flat')),
  discount_value     NUMERIC(10,2) NOT NULL CHECK (discount_value > 0),
  pax_discount_basis TEXT NOT NULL DEFAULT 'total' CHECK (pax_discount_basis IN ('total', 'per_pax')),
  delivery_mode      TEXT NOT NULL DEFAULT 'automatic' CHECK (delivery_mode IN ('automatic', 'coupon')),
  coupon_code        TEXT,
  combinable         BOOLEAN NOT NULL DEFAULT false,
  is_active          BOOLEAN NOT NULL DEFAULT true,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pkg_group_tiers_pkg ON public.package_group_discount_tiers(package_id);

ALTER TABLE public.package_group_discount_tiers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read active group tiers" ON public.package_group_discount_tiers;
CREATE POLICY "Public can read active group tiers"
  ON public.package_group_discount_tiers FOR SELECT
  USING (is_active = true);

DROP POLICY IF EXISTS "Admins can manage group tiers" ON public.package_group_discount_tiers;
CREATE POLICY "Admins can manage group tiers"
  ON public.package_group_discount_tiers FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 3. Extend coupons for group coupons (min_pax + pax_discount_basis)
ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS min_pax            INT CHECK (min_pax IS NULL OR min_pax >= 1),
  ADD COLUMN IF NOT EXISTS pax_discount_basis TEXT NOT NULL DEFAULT 'total' CHECK (pax_discount_basis IN ('total', 'per_pax'));

DROP VIEW IF EXISTS public.public_coupons;
CREATE VIEW public.public_coupons AS
SELECT
  c.id,
  c.code,
  c.title,
  c.short_description,
  c.reward_type,
  c.type,
  c.value,
  c.max_discount_cap,
  c.min_booking_amount,
  c.min_pax,
  c.pax_discount_basis,
  c.applies_to,
  c.target_category,
  c.target_destination,
  c.booking_type,
  c.variant_filter,
  c.valid_from,
  c.valid_to,
  c.first_booking_only,
  c.auto_display,
  c.auto_apply,
  c.priority,
  c.terms_text,
  COALESCE(
    ARRAY_AGG(cp.package_id) FILTER (WHERE cp.package_id IS NOT NULL),
    '{}'::UUID[]
  ) AS package_ids
FROM public.coupons c
LEFT JOIN public.coupon_packages cp ON cp.coupon_id = c.id
WHERE c.status = 'active'
  AND c.auto_display = true
  AND NOW() BETWEEN c.valid_from AND c.valid_to
GROUP BY c.id;

GRANT SELECT ON public.public_coupons TO anon, authenticated;

-- 4. Track group discount on package_bookings
ALTER TABLE public.package_bookings
  ADD COLUMN IF NOT EXISTS group_discount NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS group_tier_id  UUID REFERENCES public.package_group_discount_tiers(id) ON DELETE SET NULL;

-- 5. Package Referral Reward (₹250 referrer + ₹250 referee, released when trip is completed)
CREATE OR REPLACE FUNCTION public.award_package_referral_credits(p_booking_id UUID)
RETURNS VOID AS $$
DECLARE
  v_booking RECORD;
  v_referrer_id UUID;
  v_enabled BOOLEAN;
  v_referrer_amt NUMERIC;
  v_referee_amt NUMERIC;
  v_has_prior BOOLEAN;
BEGIN
  SELECT id, user_id, booking_status::TEXT, payment_status::TEXT
  INTO v_booking
  FROM public.package_bookings
  WHERE id = p_booking_id;

  IF NOT FOUND OR v_booking.payment_status <> 'completed' OR v_booking.booking_status <> 'completed' THEN
    RETURN;
  END IF;

  SELECT program_enabled, package_referral_referrer_bonus, package_referral_referee_bonus
  INTO v_enabled, v_referrer_amt, v_referee_amt
  FROM public.wallet_settings
  LIMIT 1;

  IF NOT COALESCE(v_enabled, false) THEN
    RETURN;
  END IF;

  SELECT referred_by INTO v_referrer_id FROM public.profiles WHERE id = v_booking.user_id;
  IF v_referrer_id IS NULL OR v_referrer_id = v_booking.user_id THEN
    RETURN;
  END IF;

  -- Anti-abuse: only reward once per new referred user (on their first completed trip)
  SELECT EXISTS (
    SELECT 1 FROM public.package_bookings
    WHERE user_id = v_booking.user_id
      AND id <> p_booking_id
      AND booking_status = 'completed'
      AND payment_status = 'completed'
  ) OR EXISTS (
    SELECT 1 FROM public.wallet_transactions wt
    JOIN public.wallets w ON w.id = wt.wallet_id
    WHERE w.user_id = v_booking.user_id
      AND wt.source = 'package_referral_referee'
  ) INTO v_has_prior;

  IF v_has_prior THEN
    RETURN;
  END IF;

  IF COALESCE(v_referrer_amt, 250) > 0 THEN
    PERFORM public.process_wallet_transaction(
      v_referrer_id,
      'referral_reward',
      COALESCE(v_referrer_amt, 250),
      'package_referral_referrer',
      p_booking_id::TEXT,
      'pkg_ref_referrer:' || p_booking_id::TEXT
    );
  END IF;

  IF COALESCE(v_referee_amt, 250) > 0 THEN
    PERFORM public.process_wallet_transaction(
      v_booking.user_id,
      'referral_reward',
      COALESCE(v_referee_amt, 250),
      'package_referral_referee',
      p_booking_id::TEXT,
      'pkg_ref_referee:' || p_booking_id::TEXT
    );
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.reverse_package_referral_credits(p_booking_id UUID)
RETURNS VOID AS $$
DECLARE
  v_tx RECORD;
BEGIN
  FOR v_tx IN
    SELECT wt.id, wt.amount, w.user_id
    FROM public.wallet_transactions wt
    JOIN public.wallets w ON w.id = wt.wallet_id
    WHERE wt.reference_id = p_booking_id
      AND wt.source IN ('package_referral_referrer', 'package_referral_referee')
      AND wt.amount > 0
  LOOP
    PERFORM public.process_wallet_transaction(
      v_tx.user_id,
      'admin_deduction',
      -v_tx.amount,
      'package_referral_reversal',
      p_booking_id::TEXT,
      'pkg_ref_rev:' || v_tx.id::TEXT
    );
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

REVOKE ALL ON FUNCTION public.award_package_referral_credits(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.award_package_referral_credits(UUID) TO service_role;
REVOKE ALL ON FUNCTION public.reverse_package_referral_credits(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reverse_package_referral_credits(UUID) TO service_role;
