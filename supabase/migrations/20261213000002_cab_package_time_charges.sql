-- Seed the three pickup time-window driver charges for Cab Packages:
-- 1) early_morning_charge: 6:00 AM to 8:00 AM
-- 2) evening_night_charge: 6:00 PM to 9:00 PM
-- 3) late_night_charge:    9:00 PM to 6:00 AM

INSERT INTO public.cab_package_fare_components (
  component_key,
  component_name,
  charge_type,
  amount,
  vehicle_category,
  is_enabled,
  is_core,
  notes,
  sort_order
)
VALUES
  (
    'early_morning_charge',
    'Early Morning Driver Charge (6 AM–8 AM)',
    'fixed',
    150,
    'all',
    true,
    true,
    'Driver allowance for pickups between 6:00 AM and 8:00 AM',
    81
  ),
  (
    'evening_night_charge',
    'Evening Driver Charge (6 PM–9 PM)',
    'fixed',
    150,
    'all',
    true,
    true,
    'Driver allowance for pickups between 6:00 PM and 9:00 PM',
    82
  ),
  (
    'late_night_charge',
    'Night Pickup Driver Charge (9 PM–6 AM)',
    'fixed',
    300,
    'all',
    true,
    true,
    'Driver allowance for pickups between 9:00 PM and 6:00 AM',
    83
  )
ON CONFLICT (component_key) DO NOTHING;
