-- Add journey-anchored Joining Cutoff (default 3 days) and Payment Cutoff (default 2 days)
ALTER TABLE public.flock_settings
  ADD COLUMN IF NOT EXISTS payment_cutoff_days_before INTEGER NOT NULL DEFAULT 2;

ALTER TABLE public.flock_settings
  ALTER COLUMN cutoff_days_before_departure SET DEFAULT 3;

UPDATE public.flock_settings
SET
  cutoff_days_before_departure = CASE WHEN cutoff_days_before_departure = 7 THEN 3 ELSE cutoff_days_before_departure END,
  payment_cutoff_days_before = COALESCE(payment_cutoff_days_before, 2);

-- Per-flock customizable overrides (both Admin-created & Customer-created)
ALTER TABLE public.flocks
  ADD COLUMN IF NOT EXISTS join_cutoff_days_before    INTEGER,
  ADD COLUMN IF NOT EXISTS payment_cutoff_days_before INTEGER;
