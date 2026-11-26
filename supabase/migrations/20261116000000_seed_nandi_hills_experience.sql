-- Migration: Seed Nandi Hills + Isha Day Trip Experience by Ram Chandra (@Ram Chandra)
-- Host ID: eb4e7434-b227-40cc-be96-6602448568e2 (Chandra Murthy Jakka / Ram Chandra)

INSERT INTO public.experiences (
  id,
  title,
  description,
  category,
  location,
  price_per_person,
  currency,
  duration,
  group_size,
  host_id,
  images,
  inclusions,
  exclusions,
  itinerary,
  rating,
  total_reviews,
  availability_status,
  marketplace_visible,
  approval_status,
  featured,
  slug
) VALUES (
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d',
  'Nandi Hills Sunrise & Isha Chikkaballapur Day Trip',
  'A curated one-day Saturday trip from Bangalore covering 6 stops in one complete loop: Nandi Hills Sunrise, Muddenahalli Museum, Bhoga Nandeeshwara Temple, Afternoon Lawn Rest Block, and Isha Chikkaballapur Adiyogi Laser Show. 4:00 AM pickup, back in Bangalore around 10:00 PM.',
  'Adventure & Culture',
  'Bangalore, Karnataka',
  2500,
  'INR',
  '18 Hours (4:00 AM – 10:00 PM)',
  30,
  'eb4e7434-b227-40cc-be96-6602448568e2',
  ARRAY[
    'https://images.unsplash.com/photo-1596176530529-78163a4f7af2?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1600100397608-f010f443b793?auto=format&fit=crop&w=1200&q=80'
  ],
  ARRAY[
    'AC Mini Bus / Tempo Traveller round-trip transport from Bangalore',
    'Breakfast near Nandi base, authentic local lunch, and refreshments',
    'Entry tickets to Nandi Hills and Sir M. Visvesvaraya Museum',
    'Access to Bhoga Nandeeshwara Temple & Isha Adiyogi laser show grounds',
    'Local guide & trip coordinator for historical context',
    'Drinking water bottles, first-aid kit, and group activity materials',
    'Curated community networking / story circle session'
  ],
  ARRAY[
    'Optional paragliding at Nandi Hills (₹1,500 – ₹2,500)',
    'Personal purchases, souvenirs & extra cafe orders',
    'Footwear locker fees / special darshan passes if any'
  ],
  '[
    {"time": "4:00 AM", "stop": "Pickup in Bangalore", "notes": "Hebbal main point plus 1-2 city stops; icebreakers on the bus"},
    {"time": "5:30 AM", "stop": "Nandi Hills Base Gate", "notes": "Gates open at 6:00 AM; morning mist walk to sunrise point"},
    {"time": "6:15 AM", "stop": "Sunrise & Hill Exploration", "notes": "Tipu''s Drop, Nandi Fort, and Yoga Nandeeshwara temple"},
    {"time": "8:00 AM", "stop": "Breakfast", "notes": "Local South Indian breakfast near Nandi base"},
    {"time": "9:30 AM", "stop": "Muddenahalli Museum", "notes": "Birthplace and museum of Bharat Ratna Sir M. Visvesvaraya"},
    {"time": "11:00 AM", "stop": "Bhoga Nandeeshwara Temple", "notes": "Ancient 9th-century temple complex at the base of Nandi Hills"},
    {"time": "12:30 PM", "stop": "Lunch", "notes": "Nandi Upachar / local traditional restaurant"},
    {"time": "2:00 PM", "stop": "Rest & Activity Block", "notes": "Farmstay lawn rest, games, storytelling, or founder failure circles"},
    {"time": "4:45 PM", "stop": "Drive to Isha Chikkaballapur", "notes": "Scenic 25-minute drive past rural foothills"},
    {"time": "5:30 PM", "stop": "Adiyogi Statue & Gardens", "notes": "Explore Naga Mantapa with Nandi Hills backdrop"},
    {"time": "7:00 PM", "stop": "Adiyogi Divya Darshanam", "notes": "Spectacular 15-minute 3D laser & light show"},
    {"time": "8:00 PM", "stop": "Depart for Bangalore", "notes": "Arrive back in Bangalore around 10:00 PM"}
  ]'::jsonb,
  4.9,
  28,
  true,
  true,
  'approved',
  true,
  'nandi-hills-isha-day-trip'
)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  price_per_person = EXCLUDED.price_per_person,
  duration = EXCLUDED.duration,
  group_size = EXCLUDED.group_size,
  itinerary = EXCLUDED.itinerary,
  inclusions = EXCLUDED.inclusions,
  exclusions = EXCLUDED.exclusions,
  availability_status = true,
  marketplace_visible = true,
  approval_status = 'approved';

