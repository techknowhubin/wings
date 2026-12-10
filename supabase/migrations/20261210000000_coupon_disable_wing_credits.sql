-- Allow coupons to disable Wing Credits redemption at checkout to prevent double-discount loss
ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS disable_wing_credits BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.host_coupons
  ADD COLUMN IF NOT EXISTS disable_wing_credits BOOLEAN NOT NULL DEFAULT false;
