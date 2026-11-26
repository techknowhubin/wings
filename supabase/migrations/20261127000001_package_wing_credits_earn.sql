-- Coupons offering Wing Credits on successful package booking + 10% max redemption cap

ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS reward_type TEXT NOT NULL DEFAULT 'discount'
  CHECK (reward_type IN ('discount', 'wing_credits'));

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

UPDATE public.wallet_settings
SET max_redemption_percentage = LEAST(COALESCE(max_redemption_percentage, 10), 10);

ALTER TABLE public.package_bookings
  ADD COLUMN IF NOT EXISTS wing_credits_earned NUMERIC(10,2) NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.award_package_booking_credits(p_booking_id UUID)
RETURNS NUMERIC AS $$
DECLARE
  v_user_id UUID;
  v_total_amount NUMERIC;
  v_payment_status TEXT;
  v_coupon_code TEXT;
  v_enabled BOOLEAN;
  v_coupon RECORD;
  v_earn_amount NUMERIC := 0;
BEGIN
  SELECT user_id, total_amount, payment_status::TEXT, coupon_code
  INTO v_user_id, v_total_amount, v_payment_status, v_coupon_code
  FROM public.package_bookings
  WHERE id = p_booking_id;

  IF NOT FOUND OR v_payment_status <> 'completed' OR v_user_id IS NULL OR v_coupon_code IS NULL THEN
    RETURN 0;
  END IF;

  SELECT program_enabled INTO v_enabled FROM public.wallet_settings LIMIT 1;
  IF NOT COALESCE(v_enabled, false) THEN
    RETURN 0;
  END IF;

  SELECT id, code, reward_type, type, value, max_discount_cap
  INTO v_coupon
  FROM public.coupons
  WHERE UPPER(code) = UPPER(v_coupon_code)
  LIMIT 1;

  IF NOT FOUND OR v_coupon.reward_type <> 'wing_credits' THEN
    RETURN 0;
  END IF;

  IF v_coupon.type = 'percent' THEN
    v_earn_amount := ROUND(COALESCE(v_total_amount, 0) * COALESCE(v_coupon.value, 0) / 100.0, 2);
    IF v_coupon.max_discount_cap IS NOT NULL AND v_coupon.max_discount_cap > 0 THEN
      v_earn_amount := LEAST(v_earn_amount, v_coupon.max_discount_cap);
    END IF;
  ELSE
    v_earn_amount := ROUND(COALESCE(v_coupon.value, 0), 2);
  END IF;

  IF v_earn_amount <= 0 THEN
    RETURN 0;
  END IF;

  PERFORM public.process_wallet_transaction(
    v_user_id,
    'promotional_credits',
    v_earn_amount,
    'coupon_wing_credits:' || v_coupon.code,
    p_booking_id::TEXT,
    'package_booking_earn:' || p_booking_id::TEXT
  );

  UPDATE public.package_bookings
  SET wing_credits_earned = v_earn_amount
  WHERE id = p_booking_id;

  RETURN v_earn_amount;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

REVOKE ALL ON FUNCTION public.award_package_booking_credits(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.award_package_booking_credits(UUID) TO service_role;
