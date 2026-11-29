-- Add is_featured flag to both package coupons (coupons + public_coupons view) and platform/VIP coupons (host_coupons)

ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.host_coupons
  ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT false;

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
