-- Add payment_type (Advance, Full, Balance, Partial) and payment_date to package_bookings
ALTER TABLE public.package_bookings
  ADD COLUMN IF NOT EXISTS payment_type TEXT,
  ADD COLUMN IF NOT EXISTS payment_date DATE;
