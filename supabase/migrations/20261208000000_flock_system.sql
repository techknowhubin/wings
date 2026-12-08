-- ============================================================================
-- XPLORWING FLOCK SYSTEM (Small Flocks 3-8 & Led Flocks 15-25+)
-- Covers: Settings, Wing Pass verification, Organizers, Flocks, Proposals,
--         Members/Queue/Waitlist/Refunds, Organizer Locks, Post-trip Reports,
--         Settlements, Moderated Group Chat, and Core Lifecycle RPCs.
-- ============================================================================

-- 1. Global Flock Settings (singleton editable in /admin/flocks)
CREATE TABLE IF NOT EXISTS public.flock_settings (
  id UUID PRIMARY KEY DEFAULT '00000000-0000-0000-0000-000000000001'::uuid,
  -- Lifecycle & timing
  payment_window_hours INT NOT NULL DEFAULT 48,
  cutoff_days_before_departure INT NOT NULL DEFAULT 7,
  max_active_flocks_per_explorer INT NOT NULL DEFAULT 5,
  proposal_review_sla_days INT NOT NULL DEFAULT 3,
  post_trip_report_hours INT NOT NULL DEFAULT 48,
  organizer_withdrawal_penalty_hours INT NOT NULL DEFAULT 72,
  organizer_settlement_days INT NOT NULL DEFAULT 7,
  organizer_weekly_lock_limit INT NOT NULL DEFAULT 5,
  small_flock_min INT NOT NULL DEFAULT 3,
  small_flock_max INT NOT NULL DEFAULT 8,
  led_flock_min INT NOT NULL DEFAULT 15,
  led_flock_max INT NOT NULL DEFAULT 25,
  -- Cancellation refund slabs
  refund_15_plus_days_pct NUMERIC(5,2) NOT NULL DEFAULT 90,
  refund_7_to_14_days_pct NUMERIC(5,2) NOT NULL DEFAULT 50,
  refund_under_7_days_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  refund_processing_days INT NOT NULL DEFAULT 7,
  -- Tier-drop price difference handling
  tier_drop_refund_mode TEXT NOT NULL DEFAULT 'original_payment'
    CHECK (tier_drop_refund_mode IN ('original_payment', 'wing_credits')),
  -- Creator rewards (confirmation + completion)
  creator_confirm_reward_mode TEXT NOT NULL DEFAULT 'wing_credits'
    CHECK (creator_confirm_reward_mode IN ('wing_credits', 'discounted_seat', 'none')),
  creator_confirm_wing_credits_pct NUMERIC(5,2) NOT NULL DEFAULT 5,
  creator_confirm_discount_pct NUMERIC(5,2) NOT NULL DEFAULT 10,
  creator_complete_reward_mode TEXT NOT NULL DEFAULT 'wing_credits'
    CHECK (creator_complete_reward_mode IN ('wing_credits', 'discounted_seat', 'none')),
  creator_complete_wing_credits_pct NUMERIC(5,2) NOT NULL DEFAULT 5,
  creator_complete_discount_pct NUMERIC(5,2) NOT NULL DEFAULT 10,
  -- Organizer compensation
  organizer_fee_mode TEXT NOT NULL DEFAULT 'percentage'
    CHECK (organizer_fee_mode IN ('percentage', 'fixed_tier')),
  organizer_fee_pct NUMERIC(5,2) NOT NULL DEFAULT 25,
  organizer_fixed_tier_fees JSONB NOT NULL DEFAULT '{"small": 3500, "medium": 6000, "large": 9000}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

INSERT INTO public.flock_settings (id)
VALUES ('00000000-0000-0000-0000-000000000001'::uuid)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.flock_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read flock settings" ON public.flock_settings;
CREATE POLICY "Public can read flock settings"
  ON public.flock_settings FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins manage flock settings" ON public.flock_settings;
CREATE POLICY "Admins manage flock settings"
  ON public.flock_settings FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 2. Explorer Wing Pass Verification (Part A1 & A6)
CREATE TABLE IF NOT EXISTS public.flock_wing_pass (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  first_name TEXT NOT NULL,
  date_of_birth DATE NOT NULL,
  gender TEXT NOT NULL CHECK (gender IN ('woman', 'man', 'non_binary', 'prefer_not_to_say')),
  age_band TEXT NOT NULL CHECK (age_band IN ('18-24', '25-34', '35-44', '45+')),
  phone TEXT NOT NULL,
  phone_verified BOOLEAN NOT NULL DEFAULT false,
  govt_id_type TEXT NOT NULL CHECK (govt_id_type IN ('aadhaar', 'passport', 'driving_licence', 'voter_id')),
  govt_id_last4 TEXT NOT NULL,
  govt_id_doc_url TEXT,
  profile_photo_url TEXT,
  short_bio TEXT,
  emergency_contact_name TEXT NOT NULL,
  emergency_contact_phone TEXT NOT NULL,
  emergency_contact_relation TEXT,
  health_notes TEXT,
  verification_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  rejection_reason TEXT,
  verified_at TIMESTAMPTZ,
  verified_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.flock_wing_pass ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own wing pass" ON public.flock_wing_pass;
CREATE POLICY "Users read own wing pass"
  ON public.flock_wing_pass FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Users upsert own wing pass" ON public.flock_wing_pass;
CREATE POLICY "Users upsert own wing pass"
  ON public.flock_wing_pass FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own wing pass" ON public.flock_wing_pass;
CREATE POLICY "Users update own wing pass"
  ON public.flock_wing_pass FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

-- 3. Freelance Trip Organizers (Part B1-B3)
CREATE TABLE IF NOT EXISTS public.flock_organizers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  experience_years NUMERIC(4,1) NOT NULL DEFAULT 1.0,
  specialties TEXT,
  reference_details TEXT,
  training_completed BOOLEAN NOT NULL DEFAULT false,
  agreement_accepted BOOLEAN NOT NULL DEFAULT false,
  agreement_accepted_at TIMESTAMPTZ,
  onboarding_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (onboarding_status IN ('pending', 'approved', 'suspended', 'terminated')),
  rating NUMERIC(3,2) NOT NULL DEFAULT 5.00,
  completed_trips INT NOT NULL DEFAULT 0,
  penalty_points INT NOT NULL DEFAULT 0,
  withdrawal_notice_at TIMESTAMPTZ,
  admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.flock_organizers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Organizers and admins read organizers" ON public.flock_organizers;
CREATE POLICY "Organizers and admins read organizers"
  ON public.flock_organizers FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Users apply as organizer" ON public.flock_organizers;
CREATE POLICY "Users apply as organizer"
  ON public.flock_organizers FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users or admins update organizer" ON public.flock_organizers;
CREATE POLICY "Users or admins update organizer"
  ON public.flock_organizers FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

-- 4. Creator Flock Proposals (Part A5)
CREATE TABLE IF NOT EXISTS public.flock_proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  destination TEXT NOT NULL,
  origin_city TEXT NOT NULL DEFAULT 'Hyderabad',
  departure_date DATE NOT NULL,
  return_date DATE NOT NULL,
  preferred_group_size INT NOT NULL DEFAULT 6,
  flock_type TEXT NOT NULL DEFAULT 'small' CHECK (flock_type IN ('small', 'led')),
  women_only BOOLEAN NOT NULL DEFAULT false,
  age_band_restriction TEXT,
  itinerary_idea TEXT NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted', 'under_review', 'approved', 'rejected')),
  admin_notes TEXT,
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_flock_id UUID,
  creator_confirm_reward_issued BOOLEAN NOT NULL DEFAULT false,
  creator_complete_reward_issued BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.flock_proposals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Creators and admins read proposals" ON public.flock_proposals;
CREATE POLICY "Creators and admins read proposals"
  ON public.flock_proposals FOR SELECT
  TO authenticated
  USING (auth.uid() = creator_user_id OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Verified explorers create proposals" ON public.flock_proposals;
CREATE POLICY "Verified explorers create proposals"
  ON public.flock_proposals FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = creator_user_id);

DROP POLICY IF EXISTS "Admins manage proposals" ON public.flock_proposals;
CREATE POLICY "Admins manage proposals"
  ON public.flock_proposals FOR UPDATE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 5. Flocks Table (Small & Led Trips)
CREATE TABLE IF NOT EXISTS public.flocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  destination TEXT NOT NULL,
  origin_city TEXT NOT NULL DEFAULT 'Hyderabad',
  flock_type TEXT NOT NULL DEFAULT 'small' CHECK (flock_type IN ('small', 'led')),
  status TEXT NOT NULL DEFAULT 'forming'
    CHECK (status IN ('draft', 'forming', 'confirming', 'confirmed', 'in_progress', 'completed', 'cancelled')),
  departure_date DATE NOT NULL,
  return_date DATE NOT NULL,
  cutoff_at TIMESTAMPTZ NOT NULL,
  cutoff_extended BOOLEAN NOT NULL DEFAULT false,
  payment_window_opens_at TIMESTAMPTZ,
  payment_window_closes_at TIMESTAMPTZ,
  min_members INT NOT NULL DEFAULT 3,
  max_members INT NOT NULL DEFAULT 8,
  age_band_restriction TEXT,
  women_only BOOLEAN NOT NULL DEFAULT false,
  vehicle_type TEXT NOT NULL DEFAULT 'Outstation Sedan / SUV',
  stay_type TEXT NOT NULL DEFAULT 'Homestay / Boutique Stay',
  stay_occupancy TEXT NOT NULL DEFAULT 'Shared occupancy (twin/triple)',
  private_room_supplement NUMERIC(10,2) NOT NULL DEFAULT 0,
  vehicle_cost NUMERIC(10,2) NOT NULL DEFAULT 0,
  stay_cost NUMERIC(10,2) NOT NULL DEFAULT 0,
  platform_fee NUMERIC(10,2) NOT NULL DEFAULT 0,
  organizer_cost NUMERIC(10,2) NOT NULL DEFAULT 0,
  total_pool_cost NUMERIC(10,2) GENERATED ALWAYS AS (vehicle_cost + stay_cost + platform_fee + organizer_cost) STORED,
  per_person_max_price NUMERIC(10,2) NOT NULL DEFAULT 0,
  current_per_person_price NUMERIC(10,2) NOT NULL DEFAULT 0,
  inclusions JSONB NOT NULL DEFAULT '["Outstation cab / traveller matched to group size", "Shared accommodation"]'::jsonb,
  exclusions JSONB NOT NULL DEFAULT '["Food & meals", "Entry tickets & activities", "Personal expenses"]'::jsonb,
  itinerary JSONB NOT NULL DEFAULT '[]'::jsonb,
  cover_image TEXT,
  description TEXT,
  creator_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  credit_creator_name TEXT,
  proposal_id UUID REFERENCES public.flock_proposals(id) ON DELETE SET NULL,
  organizer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  organizer_lock_status TEXT NOT NULL DEFAULT 'unassigned'
    CHECK (organizer_lock_status IN ('unassigned', 'requested', 'locked')),
  organizer_locked_at TIMESTAMPTZ,
  terms_version TEXT NOT NULL DEFAULT 'v0.1',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.flocks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active flocks" ON public.flocks;
CREATE POLICY "Public can view active flocks"
  ON public.flocks FOR SELECT
  USING (status <> 'draft' OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins manage flocks" ON public.flocks;
CREATE POLICY "Admins manage flocks"
  ON public.flocks FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 6. Flock Members (Queue, Waitlist, Checkout, Tier-drop Refunds, Cancellations)
CREATE TABLE IF NOT EXISTS public.flock_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flock_id UUID NOT NULL REFERENCES public.flocks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'waitlisted', 'awaiting_payment', 'paid', 'cancelled', 'removed', 'expired')),
  queue_position INT NOT NULL DEFAULT 1,
  private_room BOOLEAN NOT NULL DEFAULT false,
  private_room_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  discount_applied NUMERIC(10,2) NOT NULL DEFAULT 0,
  amount_due NUMERIC(10,2) NOT NULL DEFAULT 0,
  amount_paid NUMERIC(10,2) NOT NULL DEFAULT 0,
  final_share_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  tier_drop_refund_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  tier_drop_refund_status TEXT NOT NULL DEFAULT 'none'
    CHECK (tier_drop_refund_status IN ('none', 'pending', 'processed')),
  cancellation_refund_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  cancellation_refund_status TEXT NOT NULL DEFAULT 'none'
    CHECK (cancellation_refund_status IN ('none', 'pending', 'processed')),
  razorpay_order_id TEXT,
  razorpay_payment_id TEXT,
  razorpay_refund_id TEXT,
  payment_due_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  cancellation_reason TEXT,
  replaced_by_member_id UUID,
  wing_credits_awarded NUMERIC(10,2) NOT NULL DEFAULT 0,
  terms_accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (flock_id, user_id)
);

ALTER TABLE public.flock_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members read own or same flock rows" ON public.flock_members;
CREATE POLICY "Members read own or same flock rows"
  ON public.flock_members FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    OR public.has_role(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.flocks f
      WHERE f.id = flock_members.flock_id AND f.organizer_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users insert own flock membership" ON public.flock_members;
CREATE POLICY "Users insert own flock membership"
  ON public.flock_members FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Members and admins update membership" ON public.flock_members;
CREATE POLICY "Members and admins update membership"
  ON public.flock_members FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

-- 7. Organizer Lock Requests & Handovers (Part B1 & B2)
CREATE TABLE IF NOT EXISTS public.flock_organizer_locks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flock_id UUID NOT NULL REFERENCES public.flocks(id) ON DELETE CASCADE,
  organizer_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'approved', 'rejected', 'withdrawn', 'released')),
  handover_notes TEXT,
  withdrawn_within_penalty_window BOOLEAN NOT NULL DEFAULT false,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ,
  decided_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE (flock_id, organizer_user_id)
);

ALTER TABLE public.flock_organizer_locks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Organizers and admins read locks" ON public.flock_organizer_locks;
CREATE POLICY "Organizers and admins read locks"
  ON public.flock_organizer_locks FOR SELECT
  TO authenticated
  USING (auth.uid() = organizer_user_id OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Organizers insert lock requests" ON public.flock_organizer_locks;
CREATE POLICY "Organizers insert lock requests"
  ON public.flock_organizer_locks FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = organizer_user_id);

DROP POLICY IF EXISTS "Organizers and admins update locks" ON public.flock_organizer_locks;
CREATE POLICY "Organizers and admins update locks"
  ON public.flock_organizer_locks FOR UPDATE
  TO authenticated
  USING (auth.uid() = organizer_user_id OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (auth.uid() = organizer_user_id OR public.has_role(auth.uid(), 'admin'));

-- 8. Post-Trip Reports & Organizer Settlements (Part B2 & B3)
CREATE TABLE IF NOT EXISTS public.flock_post_trip_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flock_id UUID NOT NULL UNIQUE REFERENCES public.flocks(id) ON DELETE CASCADE,
  organizer_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  summary TEXT NOT NULL,
  incidents_reported TEXT,
  feedback_score NUMERIC(3,2),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  within_48h_sla BOOLEAN NOT NULL DEFAULT true
);

ALTER TABLE public.flock_post_trip_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Organizers and admins read post trip reports" ON public.flock_post_trip_reports;
CREATE POLICY "Organizers and admins read post trip reports"
  ON public.flock_post_trip_reports FOR SELECT
  TO authenticated
  USING (auth.uid() = organizer_user_id OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Organizers submit post trip reports" ON public.flock_post_trip_reports;
CREATE POLICY "Organizers submit post trip reports"
  ON public.flock_post_trip_reports FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = organizer_user_id);

CREATE TABLE IF NOT EXISTS public.flock_payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flock_id UUID NOT NULL UNIQUE REFERENCES public.flocks(id) ON DELETE CASCADE,
  organizer_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  eligible_trip_contribution NUMERIC(10,2) NOT NULL DEFAULT 0,
  fee_mode TEXT NOT NULL DEFAULT 'percentage',
  fee_rate_pct NUMERIC(5,2) NOT NULL DEFAULT 25,
  payout_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'paid')),
  statement_notes TEXT,
  settlement_due_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.flock_payouts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Organizers and admins read payouts" ON public.flock_payouts;
CREATE POLICY "Organizers and admins read payouts"
  ON public.flock_payouts FOR SELECT
  TO authenticated
  USING (auth.uid() = organizer_user_id OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins manage payouts" ON public.flock_payouts;
CREATE POLICY "Admins manage payouts"
  ON public.flock_payouts FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 9. Flock Group Chat (Part A3 & A6 - opens only when Confirmed)
CREATE TABLE IF NOT EXISTS public.flock_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flock_id UUID NOT NULL REFERENCES public.flocks(id) ON DELETE CASCADE,
  sender_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sender_role TEXT NOT NULL DEFAULT 'explorer' CHECK (sender_role IN ('explorer', 'organizer', 'admin')),
  message TEXT NOT NULL,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  moderated_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.flock_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Confirmed flock participants read messages" ON public.flock_messages;
CREATE POLICY "Confirmed flock participants read messages"
  ON public.flock_messages FOR SELECT
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.flocks f
      WHERE f.id = flock_messages.flock_id
        AND f.status IN ('confirmed', 'in_progress', 'completed')
        AND (
          f.organizer_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.flock_members m
            WHERE m.flock_id = f.id AND m.user_id = auth.uid() AND m.status = 'paid'
          )
        )
    )
  );

DROP POLICY IF EXISTS "Confirmed flock participants send messages" ON public.flock_messages;
CREATE POLICY "Confirmed flock participants send messages"
  ON public.flock_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = sender_user_id
    AND (
      public.has_role(auth.uid(), 'admin')
      OR EXISTS (
        SELECT 1 FROM public.flocks f
        WHERE f.id = flock_messages.flock_id
          AND f.status IN ('confirmed', 'in_progress', 'completed')
          AND (
            f.organizer_id = auth.uid()
            OR EXISTS (
              SELECT 1 FROM public.flock_members m
              WHERE m.flock_id = f.id AND m.user_id = auth.uid() AND m.status = 'paid'
            )
          )
      )
    )
  );

DROP POLICY IF EXISTS "Admins moderate flock messages" ON public.flock_messages;
CREATE POLICY "Admins moderate flock messages"
  ON public.flock_messages FOR UPDATE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Enable realtime for group chat and flock updates (idempotent)
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.flock_messages;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.flocks;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.flock_members;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;

-- ============================================================================
-- CORE LIFECYCLE RPCs
-- ============================================================================

-- A. Privacy-safe public roster for a Flock (Part A6)
CREATE OR REPLACE FUNCTION public.get_flock_public_roster(p_flock_id UUID)
RETURNS TABLE (
  member_id UUID,
  user_id UUID,
  status TEXT,
  queue_position INT,
  first_name TEXT,
  age_band TEXT,
  profile_photo_url TEXT,
  short_bio TEXT
) LANGUAGE plpgsql SECURITY DEFINER STABLE AS $$
BEGIN
  RETURN QUERY
  SELECT
    m.id,
    m.user_id,
    m.status,
    m.queue_position,
    COALESCE(wp.first_name, 'Explorer'),
    COALESCE(wp.age_band, '25-34'),
    wp.profile_photo_url,
    wp.short_bio
  FROM public.flock_members m
  LEFT JOIN public.flock_wing_pass wp ON wp.user_id = m.user_id
  WHERE m.flock_id = p_flock_id
    AND m.status IN ('queued', 'waitlisted', 'awaiting_payment', 'paid')
  ORDER BY
    CASE m.status WHEN 'paid' THEN 1 WHEN 'awaiting_payment' THEN 2 WHEN 'queued' THEN 3 ELSE 4 END,
    m.queue_position ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_flock_public_roster(UUID) TO anon, authenticated;

-- B. Recalculate dynamic equal-split pricing & tier-drop refunds (Part A2)
CREATE OR REPLACE FUNCTION public.recalculate_flock_pricing(p_flock_id UUID)
RETURNS NUMERIC LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_flock RECORD;
  v_paid_count INT;
  v_effective_headcount INT;
  v_new_share NUMERIC(10,2);
BEGIN
  SELECT * INTO v_flock FROM public.flocks WHERE id = p_flock_id;
  IF NOT FOUND THEN RETURN 0; END IF;

  SELECT COUNT(*) INTO v_paid_count
  FROM public.flock_members
  WHERE flock_id = p_flock_id AND status = 'paid';

  v_effective_headcount := GREATEST(v_paid_count, v_flock.min_members, 1);
  v_new_share := LEAST(
    v_flock.per_person_max_price,
    ROUND(v_flock.total_pool_cost / v_effective_headcount, 2)
  );

  UPDATE public.flocks
  SET current_per_person_price = v_new_share,
      updated_at = NOW()
  WHERE id = p_flock_id;

  -- For paid members whose base paid amount exceeds the new share, track tier-drop difference
  UPDATE public.flock_members
  SET final_share_amount = v_new_share,
      tier_drop_refund_amount = GREATEST(0, ROUND((amount_paid - private_room_amount) - v_new_share, 2)),
      tier_drop_refund_status = CASE
        WHEN GREATEST(0, ROUND((amount_paid - private_room_amount) - v_new_share, 2)) > 0
             AND tier_drop_refund_status = 'none'
          THEN 'pending'
        ELSE tier_drop_refund_status
      END,
      updated_at = NOW()
  WHERE flock_id = p_flock_id AND status = 'paid';

  -- Update amount_due for awaiting_payment members
  UPDATE public.flock_members
  SET amount_due = GREATEST(0, ROUND(v_new_share + private_room_amount - discount_applied, 2)),
      updated_at = NOW()
  WHERE flock_id = p_flock_id AND status = 'awaiting_payment';

  RETURN v_new_share;
END;
$$;

-- C. Issue Creator Reward (Part A5 + Admin Settings)
CREATE OR REPLACE FUNCTION public.issue_creator_flock_reward(p_flock_id UUID, p_stage TEXT)
RETURNS NUMERIC LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_flock RECORD;
  v_settings RECORD;
  v_mode TEXT;
  v_pct NUMERIC;
  v_reward_amount NUMERIC := 0;
  v_already_issued BOOLEAN := false;
BEGIN
  SELECT * INTO v_flock FROM public.flocks WHERE id = p_flock_id;
  IF NOT FOUND OR v_flock.creator_user_id IS NULL THEN RETURN 0; END IF;

  SELECT * INTO v_settings FROM public.flock_settings LIMIT 1;

  IF p_stage = 'confirm' THEN
    v_mode := v_settings.creator_confirm_reward_mode;
    v_pct := v_settings.creator_confirm_wing_credits_pct;
  ELSIF p_stage = 'complete' THEN
    v_mode := v_settings.creator_complete_reward_mode;
    v_pct := v_settings.creator_complete_wing_credits_pct;
  ELSE
    RETURN 0;
  END IF;

  IF v_flock.proposal_id IS NOT NULL THEN
    IF p_stage = 'confirm' THEN
      SELECT creator_confirm_reward_issued INTO v_already_issued FROM public.flock_proposals WHERE id = v_flock.proposal_id;
    ELSE
      SELECT creator_complete_reward_issued INTO v_already_issued FROM public.flock_proposals WHERE id = v_flock.proposal_id;
    END IF;
    IF COALESCE(v_already_issued, false) THEN RETURN 0; END IF;
  END IF;

  IF v_mode = 'wing_credits' AND v_pct > 0 THEN
    v_reward_amount := ROUND(GREATEST(v_flock.current_per_person_price, v_flock.per_person_max_price) * v_pct / 100.0, 2);
    IF v_reward_amount > 0 THEN
      BEGIN
        PERFORM public.process_wallet_transaction(
          v_flock.creator_user_id,
          'promotional_credits',
          v_reward_amount,
          'flock_creator_' || p_stage || ':' || v_flock.slug,
          p_flock_id::TEXT,
          'flock_creator_' || p_stage || ':' || p_flock_id::TEXT
        );
      EXCEPTION WHEN OTHERS THEN
        -- Wallet system disabled or unavailable; skip silently without blocking lifecycle
        v_reward_amount := 0;
      END;
    END IF;
  END IF;

  IF v_flock.proposal_id IS NOT NULL THEN
    IF p_stage = 'confirm' THEN
      UPDATE public.flock_proposals SET creator_confirm_reward_issued = true WHERE id = v_flock.proposal_id;
    ELSE
      UPDATE public.flock_proposals SET creator_complete_reward_issued = true WHERE id = v_flock.proposal_id;
    END IF;
  END IF;

  RETURN v_reward_amount;
END;
$$;

-- D. Join a Flock (Part A1 & A3)
CREATE OR REPLACE FUNCTION public.join_flock(
  p_flock_id UUID,
  p_private_room BOOLEAN DEFAULT false
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_flock RECORD;
  v_settings RECORD;
  v_wp RECORD;
  v_age INT;
  v_active_count INT;
  v_overlap_count INT;
  v_existing RECORD;
  v_active_members INT;
  v_next_pos INT;
  v_new_status TEXT;
  v_priv_amt NUMERIC(10,2) := 0;
  v_due NUMERIC(10,2) := 0;
  v_payment_due TIMESTAMPTZ := NULL;
  v_discount NUMERIC(10,2) := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Please sign in to join a Flock.';
  END IF;

  SELECT * INTO v_flock FROM public.flocks WHERE id = p_flock_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Flock not found.';
  END IF;

  IF v_flock.status IN ('cancelled', 'completed', 'in_progress') THEN
    RAISE EXCEPTION 'This Flock is no longer accepting members.';
  END IF;

  SELECT * INTO v_settings FROM public.flock_settings LIMIT 1;

  -- Check Wing Pass verification + 18+ age
  SELECT * INTO v_wp FROM public.flock_wing_pass WHERE user_id = v_user_id;
  IF NOT FOUND OR v_wp.verification_status <> 'verified' THEN
    RAISE EXCEPTION 'Wing Pass verification is required before joining a Flock.';
  END IF;

  v_age := DATE_PART('year', AGE(CURRENT_DATE, v_wp.date_of_birth));
  IF v_age < 18 THEN
    RAISE EXCEPTION 'Explorers must be 18 or older to join a Flock.';
  END IF;

  IF v_flock.women_only AND v_wp.gender <> 'woman' THEN
    RAISE EXCEPTION 'This is a women-only Flock.';
  END IF;

  IF v_flock.age_band_restriction IS NOT NULL AND v_flock.age_band_restriction <> ''
     AND v_wp.age_band <> v_flock.age_band_restriction THEN
    RAISE EXCEPTION 'This Flock is restricted to age band %.', v_flock.age_band_restriction;
  END IF;

  -- Existing membership check
  SELECT * INTO v_existing FROM public.flock_members
  WHERE flock_id = p_flock_id AND user_id = v_user_id;
  IF FOUND AND v_existing.status IN ('queued', 'waitlisted', 'awaiting_payment', 'paid') THEN
    RETURN jsonb_build_object('status', v_existing.status, 'member_id', v_existing.id);
  END IF;

  -- Max active Flocks check (5)
  SELECT COUNT(*) INTO v_active_count
  FROM public.flock_members m
  JOIN public.flocks f ON f.id = m.flock_id
  WHERE m.user_id = v_user_id
    AND m.status IN ('queued', 'waitlisted', 'awaiting_payment', 'paid')
    AND f.status IN ('forming', 'confirming', 'confirmed', 'in_progress');

  IF v_active_count >= v_settings.max_active_flocks_per_explorer THEN
    RAISE EXCEPTION 'You can be in at most % active Flocks at once.', v_settings.max_active_flocks_per_explorer;
  END IF;

  -- Overlapping travel dates check
  SELECT COUNT(*) INTO v_overlap_count
  FROM public.flock_members m
  JOIN public.flocks f ON f.id = m.flock_id
  WHERE m.user_id = v_user_id
    AND m.status IN ('queued', 'awaiting_payment', 'paid')
    AND f.status IN ('forming', 'confirming', 'confirmed', 'in_progress')
    AND f.id <> p_flock_id
    AND daterange(f.departure_date, f.return_date, '[]') && daterange(v_flock.departure_date, v_flock.return_date, '[]');

  IF v_overlap_count > 0 THEN
    RAISE EXCEPTION 'You already have an active Flock with overlapping travel dates.';
  END IF;

  SELECT COUNT(*) INTO v_active_members
  FROM public.flock_members
  WHERE flock_id = p_flock_id AND status IN ('queued', 'awaiting_payment', 'paid');

  SELECT COALESCE(MAX(queue_position), 0) + 1 INTO v_next_pos
  FROM public.flock_members
  WHERE flock_id = p_flock_id;

  IF p_private_room THEN
    v_priv_amt := COALESCE(v_flock.private_room_supplement, 0);
  END IF;

  -- Apply Creator discounted_seat reward if applicable
  IF v_flock.creator_user_id = v_user_id AND v_settings.creator_confirm_reward_mode = 'discounted_seat' THEN
    v_discount := ROUND(v_flock.per_person_max_price * v_settings.creator_confirm_discount_pct / 100.0, 2);
  END IF;

  IF v_active_members >= v_flock.max_members THEN
    v_new_status := 'waitlisted';
  ELSIF v_flock.status IN ('confirming', 'confirmed') THEN
    v_new_status := 'awaiting_payment';
    v_payment_due := LEAST(
      v_flock.cutoff_at,
      NOW() + (v_settings.payment_window_hours || ' hours')::INTERVAL
    );
    v_due := GREATEST(0, ROUND(COALESCE(NULLIF(v_flock.current_per_person_price, 0), v_flock.per_person_max_price) + v_priv_amt - v_discount, 2));
  ELSE
    v_new_status := 'queued';
  END IF;

  INSERT INTO public.flock_members (
    flock_id, user_id, status, queue_position, private_room,
    private_room_amount, discount_applied, amount_due, payment_due_at, terms_accepted_at
  ) VALUES (
    p_flock_id, v_user_id, v_new_status, v_next_pos, p_private_room,
    v_priv_amt, v_discount, v_due, v_payment_due, NOW()
  )
  ON CONFLICT (flock_id, user_id) DO UPDATE SET
    status = EXCLUDED.status,
    queue_position = EXCLUDED.queue_position,
    private_room = EXCLUDED.private_room,
    private_room_amount = EXCLUDED.private_room_amount,
    discount_applied = EXCLUDED.discount_applied,
    amount_due = EXCLUDED.amount_due,
    payment_due_at = EXCLUDED.payment_due_at,
    cancelled_at = NULL,
    cancellation_reason = NULL,
    updated_at = NOW();

  -- If minimum headcount just reached in forming state, open payment window
  IF v_flock.status = 'forming' AND (v_active_members + 1) >= v_flock.min_members THEN
    v_payment_due := NOW() + (v_settings.payment_window_hours || ' hours')::INTERVAL;
    UPDATE public.flocks
    SET status = 'confirming',
        payment_window_opens_at = NOW(),
        payment_window_closes_at = v_payment_due,
        updated_at = NOW()
    WHERE id = p_flock_id;

    UPDATE public.flock_members
    SET status = 'awaiting_payment',
        payment_due_at = v_payment_due,
        amount_due = GREATEST(0, ROUND(COALESCE(NULLIF(v_flock.current_per_person_price, 0), v_flock.per_person_max_price) + private_room_amount - discount_applied, 2)),
        updated_at = NOW()
    WHERE flock_id = p_flock_id
      AND status = 'queued'
      AND queue_position <= (
        SELECT COALESCE(MAX(queue_position), v_flock.max_members)
        FROM (
          SELECT queue_position FROM public.flock_members
          WHERE flock_id = p_flock_id AND status IN ('queued', 'awaiting_payment', 'paid')
          ORDER BY queue_position ASC
          LIMIT v_flock.max_members
        ) sub
      );
    v_new_status := 'awaiting_payment';
  END IF;

  RETURN jsonb_build_object('status', v_new_status, 'queue_position', v_next_pos);
END;
$$;

GRANT EXECUTE ON FUNCTION public.join_flock(UUID, BOOLEAN) TO authenticated;

-- E. Leave or Cancel Flock Membership (Part A4)
CREATE OR REPLACE FUNCTION public.leave_or_cancel_flock(
  p_flock_id UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_flock RECORD;
  v_member RECORD;
  v_settings RECORD;
  v_days_before INT;
  v_refund_pct NUMERIC(5,2) := 0;
  v_refund_amt NUMERIC(10,2) := 0;
  v_next_waitlist RECORD;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_flock FROM public.flocks WHERE id = p_flock_id FOR UPDATE;
  SELECT * INTO v_member FROM public.flock_members
  WHERE flock_id = p_flock_id AND user_id = v_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Membership record not found.';
  END IF;

  SELECT * INTO v_settings FROM public.flock_settings LIMIT 1;

  IF v_member.status IN ('queued', 'waitlisted', 'awaiting_payment') THEN
    UPDATE public.flock_members
    SET status = 'cancelled',
        cancelled_at = NOW(),
        cancellation_reason = p_reason,
        updated_at = NOW()
    WHERE id = v_member.id;

    -- Promote next waitlisted member if an active spot freed
    IF v_member.status IN ('queued', 'awaiting_payment') THEN
      SELECT * INTO v_next_waitlist
      FROM public.flock_members
      WHERE flock_id = p_flock_id AND status = 'waitlisted'
      ORDER BY queue_position ASC
      LIMIT 1;

      IF FOUND THEN
        UPDATE public.flock_members
        SET status = CASE WHEN v_flock.status IN ('confirming', 'confirmed') THEN 'awaiting_payment' ELSE 'queued' END,
            payment_due_at = CASE WHEN v_flock.status IN ('confirming', 'confirmed')
              THEN NOW() + (v_settings.payment_window_hours || ' hours')::INTERVAL ELSE NULL END,
            amount_due = CASE WHEN v_flock.status IN ('confirming', 'confirmed')
              THEN GREATEST(0, ROUND(COALESCE(NULLIF(v_flock.current_per_person_price, 0), v_flock.per_person_max_price) + private_room_amount - discount_applied, 2))
              ELSE 0 END,
            updated_at = NOW()
        WHERE id = v_next_waitlist.id;
      END IF;
    END IF;

    RETURN jsonb_build_object('cancelled', true, 'refund_amount', 0);
  END IF;

  IF v_member.status = 'paid' THEN
    v_days_before := (v_flock.departure_date - CURRENT_DATE);
    IF v_days_before >= 15 THEN
      v_refund_pct := v_settings.refund_15_plus_days_pct;
    ELSIF v_days_before >= 7 THEN
      v_refund_pct := v_settings.refund_7_to_14_days_pct;
    ELSE
      v_refund_pct := v_settings.refund_under_7_days_pct;
    END IF;

    v_refund_amt := ROUND(v_member.amount_paid * v_refund_pct / 100.0, 2);

    UPDATE public.flock_members
    SET status = 'cancelled',
        cancelled_at = NOW(),
        cancellation_reason = p_reason,
        cancellation_refund_amount = v_refund_amt,
        cancellation_refund_status = CASE WHEN v_refund_amt > 0 THEN 'pending' ELSE 'none' END,
        updated_at = NOW()
    WHERE id = v_member.id;

    -- Promote next waitlisted member to fill seat (Part A4 replacement)
    SELECT * INTO v_next_waitlist
    FROM public.flock_members
    WHERE flock_id = p_flock_id AND status = 'waitlisted'
    ORDER BY queue_position ASC
    LIMIT 1;

    IF FOUND THEN
      UPDATE public.flock_members
      SET status = 'awaiting_payment',
          payment_due_at = NOW() + (v_settings.payment_window_hours || ' hours')::INTERVAL,
          amount_due = GREATEST(0, ROUND(COALESCE(NULLIF(v_flock.current_per_person_price, 0), v_flock.per_person_max_price) + private_room_amount - discount_applied, 2)),
          updated_at = NOW()
      WHERE id = v_next_waitlist.id;
    END IF;

    RETURN jsonb_build_object(
      'cancelled', true,
      'refund_pct', v_refund_pct,
      'refund_amount', v_refund_amt
    );
  END IF;

  RETURN jsonb_build_object('cancelled', false);
END;
$$;

GRANT EXECUTE ON FUNCTION public.leave_or_cancel_flock(UUID, TEXT) TO authenticated;

-- F. Process Deadlines (48h payment window expiry + 7-day cutoff evaluation)
CREATE OR REPLACE FUNCTION public.process_flock_deadlines()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_settings RECORD;
  v_expired_count INT := 0;
  v_confirmed_count INT := 0;
  v_cancelled_count INT := 0;
  v_flock RECORD;
  v_paid_count INT;
  v_waitlist_row RECORD;
BEGIN
  SELECT * INTO v_settings FROM public.flock_settings LIMIT 1;

  -- 1. Expire unpaid awaiting_payment members past payment_due_at & promote waitlist
  FOR v_waitlist_row IN
    SELECT id, flock_id FROM public.flock_members
    WHERE status = 'awaiting_payment' AND payment_due_at IS NOT NULL AND payment_due_at < NOW()
  LOOP
    UPDATE public.flock_members
    SET status = 'expired', updated_at = NOW()
    WHERE id = v_waitlist_row.id;
    v_expired_count := v_expired_count + 1;

    UPDATE public.flock_members m
    SET status = 'awaiting_payment',
        payment_due_at = NOW() + (v_settings.payment_window_hours || ' hours')::INTERVAL,
        amount_due = GREATEST(
          0,
          ROUND(
            COALESCE(NULLIF(f.current_per_person_price, 0), f.per_person_max_price)
            + m.private_room_amount - m.discount_applied,
            2
          )
        ),
        updated_at = NOW()
    FROM public.flocks f
    WHERE m.flock_id = f.id
      AND m.id = (
        SELECT id FROM public.flock_members
        WHERE flock_id = v_waitlist_row.flock_id AND status = 'waitlisted'
        ORDER BY queue_position ASC
        LIMIT 1
      );
  END LOOP;

  -- 2. Evaluate flocks past cutoff_at
  FOR v_flock IN
    SELECT * FROM public.flocks
    WHERE status IN ('forming', 'confirming') AND cutoff_at <= NOW()
  LOOP
    SELECT COUNT(*) INTO v_paid_count
    FROM public.flock_members WHERE flock_id = v_flock.id AND status = 'paid';

    IF v_paid_count >= v_flock.min_members THEN
      UPDATE public.flocks SET status = 'confirmed', updated_at = NOW() WHERE id = v_flock.id;
      PERFORM public.recalculate_flock_pricing(v_flock.id);
      PERFORM public.issue_creator_flock_reward(v_flock.id, 'confirm');
      v_confirmed_count := v_confirmed_count + 1;
    ELSE
      UPDATE public.flocks SET status = 'cancelled', updated_at = NOW() WHERE id = v_flock.id;
      UPDATE public.flock_members
      SET status = 'cancelled',
          cancelled_at = NOW(),
          cancellation_reason = 'Minimum headcount not met by cutoff',
          cancellation_refund_amount = amount_paid,
          cancellation_refund_status = CASE WHEN amount_paid > 0 THEN 'pending' ELSE 'none' END,
          updated_at = NOW()
      WHERE flock_id = v_flock.id AND status IN ('queued', 'waitlisted', 'awaiting_payment', 'paid');
      v_cancelled_count := v_cancelled_count + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'expired_members', v_expired_count,
    'confirmed_flocks', v_confirmed_count,
    'cancelled_flocks', v_cancelled_count
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.process_flock_deadlines() TO authenticated;
