-- ============================================================================
-- XPLORWING STARTUP COMMUNITY MODULE
-- Integrates with existing profiles, host_coupons, public_coupons, coupons,
-- bookings, package_bookings, and Razorpay transactions without duplication.
-- ============================================================================

-- 1. Membership Plans
CREATE TABLE IF NOT EXISTS public.startup_membership_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  code TEXT UNIQUE NOT NULL,
  description TEXT,
  eligibility TEXT,
  min_team_size INTEGER NOT NULL DEFAULT 1,
  max_team_size INTEGER,
  monthly_price NUMERIC(10, 2),
  annual_price NUMERIC(10, 2) NOT NULL DEFAULT 0,
  employee_limit INTEGER,
  duration_days INTEGER NOT NULL DEFAULT 365,
  trial_eligible BOOLEAN NOT NULL DEFAULT true,
  trial_days INTEGER NOT NULL DEFAULT 14,
  included_benefits JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'archived')),
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed initial plans
INSERT INTO public.startup_membership_plans (
  name, code, description, eligibility, min_team_size, max_team_size,
  monthly_price, annual_price, employee_limit, duration_days,
  trial_eligible, trial_days, included_benefits, status, display_order
)
VALUES
  (
    'Founder – Individual',
    'FOUNDER_INDIVIDUAL',
    'Designed for solo founders, indie builders, and early-stage entrepreneurs.',
    'Individual founders (no company incorporation required)',
    1, 1,
    NULL, 999, 1, 365,
    true, 14,
    '["Verified Founder badge & perks","Member-exclusive travel & stay offers","Founder meetup invitations","Priority booking support"]'::jsonb,
    'active', 1
  ),
  (
    'Startup Team',
    'STARTUP_TEAM',
    'Built for growing startup teams of 2 to 10 members coordinating offsites and travel.',
    'Startups with 2 to 10 team members',
    2, 10,
    1000, 10000, 10, 30,
    true, 14,
    '["Up to 10 linked team members","Organisation admin dashboard","Team cab & offsite coordination","All Founder perks + team discounts"]'::jsonb,
    'active', 2
  ),
  (
    'Growth',
    'GROWTH',
    'Full-scale mobility, stays, and community privileges for startups with 10+ members.',
    'Scale-ups & organisations with more than 10 members',
    11, NULL,
    2500, 25000, NULL, 30,
    true, 14,
    '["Unlimited team members","Dedicated booking assistance","Corporate travel coordination","Custom itinerary assistance","Priority event access"]'::jsonb,
    'active', 3
  )
ON CONFLICT (code) DO NOTHING;

-- 2. Startup Organisations
CREATE TABLE IF NOT EXISTS public.startup_organisations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  org_identifier TEXT UNIQUE NOT NULL,
  founder_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  industry TEXT,
  startup_stage TEXT,
  team_size INTEGER NOT NULL DEFAULT 1,
  website TEXT,
  location TEXT,
  incorporation_number TEXT,
  registration_status TEXT NOT NULL DEFAULT 'registered' CHECK (registration_status IN ('registered', 'pending', 'incomplete')),
  membership_plan_id UUID REFERENCES public.startup_membership_plans(id) ON DELETE SET NULL,
  verification_status TEXT NOT NULL DEFAULT 'submitted' CHECK (verification_status IN ('submitted', 'under_review', 'info_required', 'approved', 'rejected')),
  account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'suspended', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Startup Members (reuses existing Xplorwing profiles.id)
CREATE TABLE IF NOT EXISTS public.startup_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  organisation_id UUID REFERENCES public.startup_organisations(id) ON DELETE SET NULL,
  plan_id UUID REFERENCES public.startup_membership_plans(id) ON DELETE SET NULL,
  member_role TEXT NOT NULL DEFAULT 'founder' CHECK (member_role IN ('founder', 'org_admin', 'member')),
  membership_tier TEXT,
  verification_status TEXT NOT NULL DEFAULT 'submitted' CHECK (verification_status IN ('submitted', 'under_review', 'info_required', 'approved', 'rejected')),
  membership_status TEXT NOT NULL DEFAULT 'pending' CHECK (membership_status IN ('active', 'trial', 'expired', 'suspended', 'pending')),
  invited_email TEXT,
  invite_status TEXT NOT NULL DEFAULT 'accepted' CHECK (invite_status IN ('accepted', 'invited', 'removed')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT startup_members_unique_user UNIQUE (user_id)
);

-- 4. Startup Subscriptions (references Razorpay payments & existing users/orgs)
CREATE TABLE IF NOT EXISTS public.startup_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID REFERENCES public.startup_members(id) ON DELETE CASCADE,
  organisation_id UUID REFERENCES public.startup_organisations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  plan_id UUID NOT NULL REFERENCES public.startup_membership_plans(id) ON DELETE RESTRICT,
  billing_cycle TEXT NOT NULL DEFAULT 'annual' CHECK (billing_cycle IN ('monthly', 'annual', 'trial')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('trial', 'active', 'grace', 'expired', 'cancelled', 'pending')),
  amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'INR',
  razorpay_order_id TEXT,
  razorpay_payment_id TEXT,
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded', 'free_trial')),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  renewal_date TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  trial_ends_at TIMESTAMPTZ,
  grace_ends_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Startup Verifications
CREATE TABLE IF NOT EXISTS public.startup_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID REFERENCES public.startup_organisations(id) ON DELETE CASCADE,
  member_id UUID REFERENCES public.startup_members(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  applicant_type TEXT NOT NULL DEFAULT 'individual_founder' CHECK (applicant_type IN ('individual_founder', 'organisation')),
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'under_review', 'info_required', 'approved', 'rejected')),
  company_name TEXT,
  website_or_linkedin TEXT,
  pitch_or_proof_url TEXT,
  supporting_notes TEXT,
  admin_notes TEXT,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Member Benefits (maps existing Offers/Coupons or non-coupon privileges to plans)
CREATE TABLE IF NOT EXISTS public.startup_member_benefits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  benefit_kind TEXT NOT NULL DEFAULT 'coupon_offer' CHECK (benefit_kind IN ('coupon_offer', 'privilege')),
  source_table TEXT CHECK (source_table IN ('host_coupons', 'public_coupons', 'coupons')),
  source_coupon_id UUID,
  title TEXT NOT NULL,
  description TEXT,
  privilege_category TEXT,
  eligible_plan_ids UUID[] NOT NULL DEFAULT '{}',
  eligible_services TEXT[] NOT NULL DEFAULT '{}',
  eligibility_conditions TEXT,
  tier_restrictions TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Team Association History
CREATE TABLE IF NOT EXISTS public.startup_team_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.startup_organisations(id) ON DELETE CASCADE,
  member_id UUID REFERENCES public.startup_members(id) ON DELETE SET NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  performed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. Community Activities & Registrations
CREATE TABLE IF NOT EXISTS public.startup_community_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  activity_type TEXT NOT NULL DEFAULT 'founder_meetup' CHECK (activity_type IN ('founder_meetup', 'networking', 'community_gathering', 'team_outing', 'founder_travel')),
  description TEXT,
  location TEXT,
  event_date TIMESTAMPTZ,
  capacity INTEGER,
  eligible_plan_ids UUID[] NOT NULL DEFAULT '{}',
  requires_travel_booking BOOLEAN NOT NULL DEFAULT false,
  linked_package_id UUID,
  status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'open', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.startup_activity_registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id UUID NOT NULL REFERENCES public.startup_community_activities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  organisation_id UUID REFERENCES public.startup_organisations(id) ON DELETE SET NULL,
  booking_id UUID,
  status TEXT NOT NULL DEFAULT 'registered' CHECK (status IN ('registered', 'attended', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT startup_activity_reg_unique UNIQUE (activity_id, user_id)
);

-- 9. Community Configuration (Singleton)
CREATE TABLE IF NOT EXISTS public.startup_community_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  intro_free_access_days INTEGER NOT NULL DEFAULT 14,
  trial_enabled BOOLEAN NOT NULL DEFAULT true,
  default_plan_id UUID REFERENCES public.startup_membership_plans(id) ON DELETE SET NULL,
  require_verification_for_benefits BOOLEAN NOT NULL DEFAULT false,
  allow_individual_founder_without_incorporation BOOLEAN NOT NULL DEFAULT true,
  enforce_team_size_limits BOOLEAN NOT NULL DEFAULT true,
  renewal_reminder_days INTEGER NOT NULL DEFAULT 7,
  membership_policies TEXT DEFAULT 'Startup Community memberships grant verified founders and startup teams access to curated travel, stay, and mobility benefits across Xplorwing.',
  access_rules JSONB NOT NULL DEFAULT '{"allowSelfRegistration": true, "autoApproveTrial": true}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.startup_community_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- 10. Audit Logs
CREATE TABLE IF NOT EXISTS public.startup_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL,
  entity_id UUID,
  action TEXT NOT NULL,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Helpful Indexes
CREATE INDEX IF NOT EXISTS idx_startup_members_org ON public.startup_members(organisation_id);
CREATE INDEX IF NOT EXISTS idx_startup_members_user ON public.startup_members(user_id);
CREATE INDEX IF NOT EXISTS idx_startup_subs_user ON public.startup_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_startup_subs_org ON public.startup_subscriptions(organisation_id);
CREATE INDEX IF NOT EXISTS idx_startup_subs_status ON public.startup_subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_startup_verif_status ON public.startup_verifications(status);
CREATE INDEX IF NOT EXISTS idx_startup_audit_entity ON public.startup_audit_logs(entity_type, entity_id);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
ALTER TABLE public.startup_membership_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.startup_organisations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.startup_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.startup_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.startup_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.startup_member_benefits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.startup_team_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.startup_community_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.startup_activity_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.startup_community_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.startup_audit_logs ENABLE ROW LEVEL SECURITY;

-- Public/Member Read Policies
CREATE POLICY "Anyone can view active startup plans"
  ON public.startup_membership_plans FOR SELECT
  USING (status = 'active' OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Anyone can view active startup benefits"
  ON public.startup_member_benefits FOR SELECT
  USING (is_active = true OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Anyone can view startup activities"
  ON public.startup_community_activities FOR SELECT
  USING (status IN ('upcoming', 'open', 'completed') OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Anyone can view startup community settings"
  ON public.startup_community_settings FOR SELECT
  USING (true);

-- Organisation Isolation (members can view only their own org)
CREATE POLICY "Users can view their own organisations"
  ON public.startup_organisations FOR SELECT
  USING (
    public.has_role(auth.uid(), 'admin')
    OR founder_user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.startup_members m
      WHERE m.organisation_id = startup_organisations.id
        AND m.user_id = auth.uid()
        AND m.invite_status = 'accepted'
    )
  );

CREATE POLICY "Authenticated users can register an organisation"
  ON public.startup_organisations FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND (founder_user_id = auth.uid() OR public.has_role(auth.uid(), 'admin')));

CREATE POLICY "Founders or admins can update their organisation"
  ON public.startup_organisations FOR UPDATE
  USING (public.has_role(auth.uid(), 'admin') OR founder_user_id = auth.uid());

-- Members Policies
CREATE POLICY "Users can view own membership or same-org teammates"
  ON public.startup_members FOR SELECT
  USING (
    public.has_role(auth.uid(), 'admin')
    OR user_id = auth.uid()
    OR (
      organisation_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.startup_members self_m
        WHERE self_m.user_id = auth.uid()
          AND self_m.organisation_id = startup_members.organisation_id
          AND self_m.invite_status = 'accepted'
      )
    )
  );

CREATE POLICY "Authenticated users can create own membership"
  ON public.startup_members FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin')));

CREATE POLICY "Admins or org admins can update memberships"
  ON public.startup_members FOR UPDATE
  USING (
    public.has_role(auth.uid(), 'admin')
    OR user_id = auth.uid()
    OR (
      organisation_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.startup_members self_m
        WHERE self_m.user_id = auth.uid()
          AND self_m.organisation_id = startup_members.organisation_id
          AND self_m.member_role IN ('founder', 'org_admin')
      )
    )
  );

-- Subscriptions Policies
CREATE POLICY "Users can view own or org subscriptions"
  ON public.startup_subscriptions FOR SELECT
  USING (
    public.has_role(auth.uid(), 'admin')
    OR user_id = auth.uid()
    OR (
      organisation_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.startup_members m
        WHERE m.user_id = auth.uid() AND m.organisation_id = startup_subscriptions.organisation_id
      )
    )
  );

CREATE POLICY "Authenticated users can create own subscription"
  ON public.startup_subscriptions FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin')));

-- Verifications Policies
CREATE POLICY "Users can view own verifications"
  ON public.startup_verifications FOR SELECT
  USING (public.has_role(auth.uid(), 'admin') OR user_id = auth.uid());

CREATE POLICY "Users can submit own verification"
  ON public.startup_verifications FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin')));

-- Activity Registrations Policies
CREATE POLICY "Users can view own activity registrations"
  ON public.startup_activity_registrations FOR SELECT
  USING (public.has_role(auth.uid(), 'admin') OR user_id = auth.uid());

CREATE POLICY "Users can register for activities"
  ON public.startup_activity_registrations FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND user_id = auth.uid());

-- Team History & Audit Logs
CREATE POLICY "Org members can view their team history"
  ON public.startup_team_history FOR SELECT
  USING (
    public.has_role(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.startup_members m
      WHERE m.user_id = auth.uid() AND m.organisation_id = startup_team_history.organisation_id
    )
  );

-- Full Admin Access on all Startup Community tables
CREATE POLICY "Admins full access plans" ON public.startup_membership_plans FOR ALL USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins full access orgs" ON public.startup_organisations FOR ALL USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins full access members" ON public.startup_members FOR ALL USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins full access subs" ON public.startup_subscriptions FOR ALL USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins full access verifs" ON public.startup_verifications FOR ALL USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins full access benefits" ON public.startup_member_benefits FOR ALL USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins full access team history" ON public.startup_team_history FOR ALL USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins full access activities" ON public.startup_community_activities FOR ALL USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins full access activity regs" ON public.startup_activity_registrations FOR ALL USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins full access settings" ON public.startup_community_settings FOR ALL USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins full access audit logs" ON public.startup_audit_logs FOR ALL USING (public.has_role(auth.uid(), 'admin'));
