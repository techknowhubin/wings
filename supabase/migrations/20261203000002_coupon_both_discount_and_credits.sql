-- Allow experience coupons to provide BOTH instant discount AND bonus Wing Credits
DO $$
DECLARE
  con_name TEXT;
BEGIN
  SELECT c.conname INTO con_name
  FROM pg_constraint c
  JOIN pg_class t ON c.conrelid = t.oid
  WHERE t.relname = 'coupons'
    AND c.contype = 'c'
    AND pg_get_constraintdef(c.oid) ILIKE '%reward_type%';
  IF con_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.coupons DROP CONSTRAINT %I', con_name);
  END IF;
END $$;

ALTER TABLE public.coupons
  ADD CONSTRAINT coupons_reward_type_check
  CHECK (reward_type IN ('discount', 'wing_credits', 'both'));

ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS bonus_wing_credits NUMERIC(10,2) NOT NULL DEFAULT 0;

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
  c.bonus_wing_credits,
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
  c.is_featured,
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
