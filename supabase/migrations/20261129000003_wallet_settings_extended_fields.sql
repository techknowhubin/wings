-- Add extended Wing Credits settings fields to wallet_settings
ALTER TABLE wallet_settings
  ADD COLUMN IF NOT EXISTS welcome_package_bonus NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS referral_expiry_days INTEGER DEFAULT 90,
  ADD COLUMN IF NOT EXISTS max_redemption_cap NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS min_booking_value NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS max_referrals_per_user INTEGER DEFAULT 0;
