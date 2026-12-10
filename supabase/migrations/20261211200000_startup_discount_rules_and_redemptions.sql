-- ============================================================================
-- XPLORWING STARTUP COMMUNITY — DISCOUNT RULES, REDEMPTIONS, 90-DAY PASS & MEMBER IDs
-- ============================================================================

-- 1. Digital Member IDs (e.g. XW-SC-00248)
CREATE SEQUENCE IF NOT EXISTS public.startup_member_code_seq START 1;

ALTER TABLE public.startup_members
  ADD COLUMN IF NOT EXISTS member_code TEXT UNIQUE;

UPDATE public.startup_members
SET member_code = 'XW-SC-' || LPAD(nextval('public.startup_member_code_seq')::text, 5, '0')
WHERE member_code IS NULL;

CREATE OR REPLACE FUNCTION public.assign_startup_member_code()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.member_code IS NULL OR NEW.member_code = '' THEN
    NEW.member_code := 'XW-SC-' || LPAD(nextval('public.startup_member_code_seq')::text, 5, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_assign_startup_member_code ON public.startup_members;
CREATE TRIGGER trg_assign_startup_member_code
BEFORE INSERT ON public.startup_members
FOR EACH ROW
EXECUTE FUNCTION public.assign_startup_member_code();

-- 2. Configurable 90-Day Intro Pass & Growth Employee Limit in Settings
ALTER TABLE public.startup_community_settings
  ADD COLUMN IF NOT EXISTS intro_pass_discount_ceiling NUMERIC(10, 2) NOT NULL DEFAULT 250,
  ADD COLUMN IF NOT EXISTS intro_pass_eligibility TEXT NOT NULL DEFAULT 'all_registrants'
    CHECK (intro_pass_eligibility IN ('all_registrants', 'founder_tier_only', 'first_100_startups')),
  ADD COLUMN IF NOT EXISTS growth_default_employee_limit INTEGER NOT NULL DEFAULT 25;

UPDATE public.startup_community_settings
SET intro_free_access_days = 90
WHERE id = 1 AND intro_free_access_days = 14;

UPDATE public.startup_membership_plans
SET trial_days = 90, updated_at = now()
WHERE trial_days = 14;

-- Set configurable employee limit on Growth plan (25 default instead of unlimited)
UPDATE public.startup_membership_plans
SET employee_limit = 25, updated_at = now()
WHERE code = 'GROWTH' AND employee_limit IS NULL;

-- 3. Configurable Discount Rules Engine (`startup_discount_rules`)
CREATE TABLE IF NOT EXISTS public.startup_discount_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES public.startup_membership_plans(id) ON DELETE CASCADE,
  service_category TEXT NOT NULL CHECK (
    service_category IN ('outstation_cabs', 'airport_transfers', 'local_rentals', 'packages', 'experiences')
  ),
  discount_type TEXT NOT NULL DEFAULT 'percentage' CHECK (
    discount_type IN ('percentage', 'fixed_amount', 'fixed_member_fare', 'free_addon', 'wing_credits_cashback', 'buy_more_save_more')
  ),
  discount_value NUMERIC(10, 2) NOT NULL DEFAULT 0,
  max_discount_amount NUMERIC(10, 2),
  min_booking_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  applicable_cities TEXT[] NOT NULL DEFAULT '{}',
  usage_limit_per_month INTEGER,
  allow_coupon_stacking BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT startup_discount_rule_unique_plan_service UNIQUE (plan_id, service_category)
);

-- Seed initial commercial discount matrix
INSERT INTO public.startup_discount_rules (
  plan_id, service_category, discount_type, discount_value, max_discount_amount, min_booking_amount, usage_limit_per_month, allow_coupon_stacking
)
SELECT p.id, v.service_category, 'percentage', v.pct, v.cap, v.min_amt, v.monthly_cap, false
FROM public.startup_membership_plans p
JOIN (
  VALUES
    ('FOUNDER_INDIVIDUAL', 'outstation_cabs', 5, 250, 1500, 4),
    ('FOUNDER_INDIVIDUAL', 'airport_transfers', 5, 150, 700, 4),
    ('FOUNDER_INDIVIDUAL', 'local_rentals', 5, 200, 1000, 4),
    ('FOUNDER_INDIVIDUAL', 'packages', 5, 500, 3000, 2),
    ('FOUNDER_INDIVIDUAL', 'experiences', 5, 300, 1000, 4),

    ('STARTUP_TEAM', 'outstation_cabs', 8, 500, 1500, 8),
    ('STARTUP_TEAM', 'airport_transfers', 8, 300, 700, 8),
    ('STARTUP_TEAM', 'local_rentals', 8, 350, 1000, 8),
    ('STARTUP_TEAM', 'packages', 10, 1000, 3000, 4),
    ('STARTUP_TEAM', 'experiences', 10, 600, 1000, 8),

    ('GROWTH', 'outstation_cabs', 10, 750, 1500, 20),
    ('GROWTH', 'airport_transfers', 10, 500, 700, 20),
    ('GROWTH', 'local_rentals', 10, 500, 1000, 20),
    ('GROWTH', 'packages', 12, 1500, 3000, 10),
    ('GROWTH', 'experiences', 12, 1000, 1000, 20)
) AS v(plan_code, service_category, pct, cap, min_amt, monthly_cap)
  ON p.code = v.plan_code
ON CONFLICT (plan_id, service_category) DO NOTHING;

-- 4. Booking & Redemption Tracking (`startup_redemptions`)
CREATE TABLE IF NOT EXISTS public.startup_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID REFERENCES public.startup_organisations(id) ON DELETE SET NULL,
  member_id UUID REFERENCES public.startup_members(id) ON DELETE SET NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan_id UUID REFERENCES public.startup_membership_plans(id) ON DELETE SET NULL,
  booking_id UUID,
  booking_ref TEXT,
  service_category TEXT NOT NULL,
  original_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  membership_discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  coupon_discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  final_amount_paid NUMERIC(10, 2) NOT NULL DEFAULT 0,
  booking_status TEXT NOT NULL DEFAULT 'confirmed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_startup_redemptions_user ON public.startup_redemptions(user_id);
CREATE INDEX IF NOT EXISTS idx_startup_redemptions_org ON public.startup_redemptions(organisation_id);

-- RLS Policies
ALTER TABLE public.startup_discount_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.startup_redemptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active startup discount rules"
  ON public.startup_discount_rules FOR SELECT
  USING (is_active = true OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins full access discount rules"
  ON public.startup_discount_rules FOR ALL
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users can view own or org redemptions"
  ON public.startup_redemptions FOR SELECT
  USING (
    public.has_role(auth.uid(), 'admin')
    OR user_id = auth.uid()
    OR (
      organisation_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.startup_members m
        WHERE m.user_id = auth.uid() AND m.organisation_id = startup_redemptions.organisation_id
      )
    )
  );

CREATE POLICY "Admins full access redemptions"
  ON public.startup_redemptions FOR ALL
  USING (public.has_role(auth.uid(), 'admin'));
