-- Add three driver time-window charges to airport_rates, local_time_charges, and outstation_time_charges inside cab_fare_settings:
-- 1) early_morning_charge: 6:00 AM to 8:00 AM (06:00 - 07:59)
-- 2) evening_night_charge: 6:00 PM to 9:00 PM (18:00 - 20:59)
-- 3) late_night_charge:    9:00 PM to 6:00 AM (21:00 - 05:59)

ALTER TABLE public.cab_fare_settings
  ADD COLUMN IF NOT EXISTS local_time_charges JSONB NOT NULL DEFAULT '{
    "early_morning_charge": 150,
    "evening_night_charge": 150,
    "late_night_charge": 300
  }'::jsonb,
  ADD COLUMN IF NOT EXISTS outstation_time_charges JSONB NOT NULL DEFAULT '{
    "early_morning_charge": 150,
    "evening_night_charge": 150,
    "late_night_charge": 300
  }'::jsonb;

UPDATE public.cab_fare_settings
SET airport_rates = jsonb_build_object(
      'early_morning_charge', 150,
      'evening_night_charge', 150,
      'late_night_charge', 300
    ) || COALESCE(airport_rates, '{}'::jsonb),
    local_time_charges = jsonb_build_object(
      'early_morning_charge', 150,
      'evening_night_charge', 150,
      'late_night_charge', 300
    ) || COALESCE(local_time_charges, '{}'::jsonb),
    outstation_time_charges = jsonb_build_object(
      'early_morning_charge', 150,
      'evening_night_charge', 150,
      'late_night_charge', 300
    ) || COALESCE(outstation_time_charges, '{}'::jsonb),
    updated_at = NOW();
