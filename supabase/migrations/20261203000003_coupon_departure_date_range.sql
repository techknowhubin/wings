-- Add optional departure date range eligibility to coupons and public_coupons view
ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS departure_date_from DATE,
  ADD COLUMN IF NOT EXISTS departure_date_to DATE;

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
  c.departure_date_from,
  c.departure_date_to,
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
