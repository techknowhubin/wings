-- Content Creator Program: Link-in-Bio Catalog + Customizable Trip Organizer Net-Margin Sharing

-- 1. Extend referral_partners for Content Creator Trip Organizer & Link-in-Bio options
ALTER TABLE public.referral_partners
  ADD COLUMN IF NOT EXISTS is_trip_organizer boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS organizer_net_share_pct numeric(5,2) NOT NULL DEFAULT 40.00,
  ADD COLUMN IF NOT EXISTS link_in_bio_slug text;

-- 2. Extend link_in_bio_pages for Creator 3-tier priority catalog & referral attribution
ALTER TABLE public.link_in_bio_pages
  ADD COLUMN IF NOT EXISTS creator_partner_id uuid REFERENCES public.referral_partners(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS referral_code text,
  ADD COLUMN IF NOT EXISTS featured_platform_items jsonb NOT NULL DEFAULT '{"ownTrips":[],"otherTrips":[],"services":[]}'::jsonb;

-- 3. Manual Trip P&L Ledger for Creator-led Trips (Net Margin after all expenses incl. organizer's)
CREATE TABLE IF NOT EXISTS public.creator_trip_ledgers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.referral_partners(id) ON DELETE CASCADE,
  trip_title text NOT NULL,
  trip_source text NOT NULL DEFAULT 'experience',
  departure_date date,
  traveller_count integer NOT NULL DEFAULT 0,
  gross_collected numeric(12,2) NOT NULL DEFAULT 0,
  gst_and_credits_deducted numeric(12,2) NOT NULL DEFAULT 0,
  trip_expenses numeric(12,2) NOT NULL DEFAULT 0,
  organizer_expenses numeric(12,2) NOT NULL DEFAULT 0,
  net_margin numeric(12,2) GENERATED ALWAYS AS (
    GREATEST(0, gross_collected - gst_and_credits_deducted - trip_expenses - organizer_expenses)
  ) STORED,
  share_pct numeric(5,2) NOT NULL DEFAULT 40.00,
  creator_share_amount numeric(12,2) GENERATED ALWAYS AS (
    ROUND(
      GREATEST(0, gross_collected - gst_and_credits_deducted - trip_expenses - organizer_expenses)
      * share_pct / 100.0,
      2
    )
  ) STORED,
  payout_status text NOT NULL DEFAULT 'pending',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_creator_trip_ledgers_partner_id ON public.creator_trip_ledgers(partner_id);

ALTER TABLE public.creator_trip_ledgers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage creator trip ledgers" ON public.creator_trip_ledgers;
CREATE POLICY "Admins manage creator trip ledgers"
  ON public.creator_trip_ledgers FOR ALL
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Creators view own trip ledgers" ON public.creator_trip_ledgers;
CREATE POLICY "Creators view own trip ledgers"
  ON public.creator_trip_ledgers FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.referral_partners rp
      WHERE rp.id = creator_trip_ledgers.partner_id
        AND rp.owner_user_id = auth.uid()
    )
  );
