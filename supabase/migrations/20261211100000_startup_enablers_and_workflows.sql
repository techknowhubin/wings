-- ============================================================================
-- XPLORWING STARTUP COMMUNITY — ECOSYSTEM ENABLERS & WORKFLOW EXTENSIONS
-- Adds Tier 1 (Mentors, Angel Investors, Advisors, Solo Founders) &
-- Tier 2 (VC Firms, Micro-VCs, Incubators, Accelerators, Enablers) support.
-- ============================================================================

ALTER TABLE public.startup_organisations
  ADD COLUMN IF NOT EXISTS organisation_type TEXT NOT NULL DEFAULT 'startup'
    CHECK (organisation_type IN ('startup', 'vc_firm', 'angel_network', 'incubator_accelerator', 'ecosystem_enabler'));

ALTER TABLE public.startup_members
  ADD COLUMN IF NOT EXISTS persona_type TEXT NOT NULL DEFAULT 'founder'
    CHECK (persona_type IN ('founder', 'mentor', 'angel_investor', 'advisor', 'fractional_cxo', 'vc_partner', 'enabler_team', 'startup_team'));

ALTER TABLE public.startup_verifications
  ADD COLUMN IF NOT EXISTS enabler_category TEXT;

-- Refresh Tier 1 & Tier 2 descriptions/eligibility to explicitly cover ecosystem enablers
UPDATE public.startup_membership_plans
SET
  description = 'For solo founders, independent mentors, angel investors, advisors, and ecosystem operators.',
  eligibility = 'Individual founders, mentors, angel investors & advisors (no incorporation required)',
  updated_at = now()
WHERE code = 'FOUNDER_INDIVIDUAL';

UPDATE public.startup_membership_plans
SET
  description = 'For startup teams, VC firms, micro-VCs, angel networks, incubators, and community enablers (2–10 members).',
  eligibility = 'Startups, VC firms & ecosystem enablers with 2 to 10 team members',
  updated_at = now()
WHERE code = 'STARTUP_TEAM';

UPDATE public.startup_membership_plans
SET
  description = 'Full-scale mobility, stays, and community privileges for scale-ups, multi-fund VCs, and national ecosystem orgs (10+ members).',
  eligibility = 'Growth startups, VC firms & ecosystem organisations with more than 10 members',
  updated_at = now()
WHERE code = 'GROWTH';
