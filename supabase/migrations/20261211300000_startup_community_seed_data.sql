-- ============================================================================
-- XPLORWING STARTUP COMMUNITY — SAMPLE SEED DATA
-- Inserts initial organisations, member benefits, and community activities.
-- ============================================================================

-- 1. Sample Organisations
INSERT INTO public.startup_organisations (
  name, org_identifier, organisation_type, industry, startup_stage,
  team_size, website, location, registration_status, membership_plan_id,
  verification_status, account_status
)
SELECT
  'TechKnowHub Ecosystem',
  'techknowhub-ecosystem',
  'ecosystem_enabler',
  'Startup Ecosystem & Venture Building',
  'Series A+',
  15,
  'https://techknowhub.in',
  'Bengaluru',
  'registered',
  (SELECT id FROM public.startup_membership_plans WHERE code = 'GROWTH' LIMIT 1),
  'approved',
  'active'
ON CONFLICT (org_identifier) DO NOTHING;

INSERT INTO public.startup_organisations (
  name, org_identifier, organisation_type, industry, startup_stage,
  team_size, website, location, registration_status, membership_plan_id,
  verification_status, account_status
)
SELECT
  'Apex AI Labs',
  'apex-ai-labs',
  'startup',
  'Artificial Intelligence / SaaS',
  'Seed',
  6,
  'https://apexailabs.example.com',
  'Bengaluru',
  'registered',
  (SELECT id FROM public.startup_membership_plans WHERE code = 'STARTUP_TEAM' LIMIT 1),
  'approved',
  'active'
ON CONFLICT (org_identifier) DO NOTHING;

-- 2. Sample Member Benefits (Non-coupon privileges across tiers)
INSERT INTO public.startup_member_benefits (
  benefit_kind, title, description, privilege_category,
  eligible_plan_ids, eligible_services, eligibility_conditions, is_active
)
SELECT
  'privilege',
  'Priority Founder & Team Booking Support',
  '24x7 priority WhatsApp & concierge support for airport pickups, outstation cabs, and team offsites.',
  'Priority booking support',
  ARRAY(SELECT id FROM public.startup_membership_plans WHERE status = 'active'),
  ARRAY['cabs', 'cab_packages', 'stays', 'experiences'],
  'Available for all verified Founder, Startup Team & Growth members',
  true
WHERE NOT EXISTS (
  SELECT 1 FROM public.startup_member_benefits WHERE title = 'Priority Founder & Team Booking Support'
);

INSERT INTO public.startup_member_benefits (
  benefit_kind, title, description, privilege_category,
  eligible_plan_ids, eligible_services, eligibility_conditions, is_active
)
SELECT
  'privilege',
  'Corporate & Team Offsite Itinerary Assistance',
  'Custom multi-day team retreat & corporate travel planning with negotiated group cab & stay rates.',
  'Custom itinerary assistance',
  ARRAY(SELECT id FROM public.startup_membership_plans WHERE code IN ('STARTUP_TEAM', 'GROWTH')),
  ARRAY['cab_packages', 'stays', 'hotels', 'experiences'],
  'Available for Startup Team (2-10) and Growth (11+) plans',
  true
WHERE NOT EXISTS (
  SELECT 1 FROM public.startup_member_benefits WHERE title = 'Corporate & Team Offsite Itinerary Assistance'
);

-- 3. Sample Community Activities
INSERT INTO public.startup_community_activities (
  title, activity_type, description, location, event_date, capacity,
  eligible_plan_ids, requires_travel_booking, status
)
SELECT
  'Bengaluru Founders, Mentors & VC Mixer',
  'founder_meetup',
  'Curated evening networking session connecting early-stage founders, independent mentors, and seed investors.',
  'Indiranagar, Bengaluru',
  now() + interval '14 days',
  60,
  ARRAY(SELECT id FROM public.startup_membership_plans WHERE status = 'active'),
  false,
  'open'
WHERE NOT EXISTS (
  SELECT 1 FROM public.startup_community_activities WHERE title = 'Bengaluru Founders, Mentors & VC Mixer'
);

INSERT INTO public.startup_community_activities (
  title, activity_type, description, location, event_date, capacity,
  eligible_plan_ids, requires_travel_booking, status
)
SELECT
  'Startup Leadership Nandi Hills Sunrise Retreat',
  'team_outing',
  'Morning founder & team networking drive to Nandi Hills + breakfast roundtable.',
  'Nandi Hills, Karnataka',
  now() + interval '25 days',
  40,
  ARRAY(SELECT id FROM public.startup_membership_plans WHERE status = 'active'),
  true,
  'upcoming'
WHERE NOT EXISTS (
  SELECT 1 FROM public.startup_community_activities WHERE title = 'Startup Leadership Nandi Hills Sunrise Retreat'
);
