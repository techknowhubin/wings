-- Add 'cowork_space' offline space partner type to referral_partners & referral_commission_rules

DO $$
DECLARE
  v_con text;
BEGIN
  SELECT conname INTO v_con
  FROM pg_constraint
  WHERE conrelid = 'public.referral_partners'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%partner_type%';
  IF v_con IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.referral_partners DROP CONSTRAINT %I', v_con);
  END IF;
END $$;

ALTER TABLE public.referral_partners
  ADD CONSTRAINT referral_partners_partner_type_check
  CHECK (partner_type IN ('food_court', 'restaurant', 'public_spot', 'cowork_space', 'hub', 'collaborator', 'franchise', 'content_creator'));

INSERT INTO public.referral_commission_rules (
  partner_type,
  display_name,
  channel,
  code_prefix,
  default_commission_rate,
  attribution_window_days,
  show_registrations_to_partner,
  is_active
)
VALUES (
  'cowork_space',
  'Co-Work Spaces',
  'offline',
  'COWK',
  2.50,
  30,
  false,
  true
)
ON CONFLICT (partner_type) DO NOTHING;
