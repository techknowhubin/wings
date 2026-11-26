import bangaloreImg from "@/assets/destinations/bangalore.jpg";
import heroXplorwing from "@/assets/hero-xplorwing.jpg";
import experienceFeatured from "@/assets/experience-featured.jpg";

export interface ExperienceData {
  id: string;
  title: string;
  location: string;
  category: string;
  price_per_person: number;
  currency: string;
  duration: string;
  group_size: number;
  host_id: string;
  host_name: string;
  rating: number;
  total_reviews: number;
  images: string[];
  description: string;
  inclusions: string[];
  exclusions: string[];
  itinerary?: {
    time: string;
    stop: string;
    notes: string;
  }[];
  availability_status: boolean;
  marketplace_visible: boolean;
  approval_status: string;
  featured: boolean;
  slug: string;
}

export const NANDI_HILLS_EXPERIENCE: ExperienceData = {
  id: "nandi-hills-isha-day-trip",
  slug: "nandi-hills-isha-day-trip",
  title: "Nandi Hills Sunrise & Isha Chikkaballapur Day Trip",
  location: "Bangalore, Karnataka",
  category: "Adventure & Culture",
  price_per_person: 2500,
  currency: "INR",
  duration: "18 Hours (4:00 AM – 10:00 PM)",
  group_size: 30,
  host_id: "eb4e7434-b227-40cc-be96-6602448568e2",
  host_name: "Ram Chandra",
  rating: 4.9,
  total_reviews: 28,
  images: [bangaloreImg, heroXplorwing, experienceFeatured],
  description: `A curated one-day Saturday trip from Bangalore covering 6 stops in one complete loop:

• Nandi Hills Sunrise: Catch the 6:15 AM dawn panorama, explore Tipu's Drop, Nandi Fort, and the Yoga Nandeeshwara temple on the hill.
• Muddenahalli Museum: Visit the historic birthplace and museum of visionary engineer Sir M. Visvesvaraya.
• Bhoga Nandeeshwara Temple: Marvel at the intricate 1,000-year-old Dravidian architecture of this ancient Shiva temple.
• Afternoon Lawn / Farm Stay Rest Block: A relaxed 2.5-hour buffer for lunch, networking games, photo challenges, or a story circle. (Includes an optional startup-community variant featuring fireside failure circles & problem swaps).
• Isha Chikkaballapur & Laser Show: Witness the 112-ft Adiyogi statue at dusk and settle in for the captivating 7:00 PM Divya Darshanam laser and light spectacle.

Timing: 4:00 AM Hebbal pickup (plus 1-2 city boarding points), returning to Bangalore around 10:00 PM.
Transport: AC Mini Bus (25–30 travellers) or 20-seat Tempo Traveller.`,
  inclusions: [
    "AC Mini Bus / Tempo Traveller round-trip transport from Bangalore",
    "Breakfast near Nandi base, authentic local lunch, and refreshments",
    "Entry tickets to Nandi Hills and Sir M. Visvesvaraya Museum",
    "Access to Bhoga Nandeeshwara Temple & Isha Adiyogi laser show grounds",
    "Local guide & trip coordinator for historical context",
    "Drinking water bottles, first-aid kit, and group activity materials",
    "Curated community networking / story circle session",
  ],
  exclusions: [
    "Optional paragliding at Nandi Hills (₹1,500 – ₹2,500)",
    "Personal purchases, souvenirs & extra cafe orders",
    "Footwear locker fees / special darshan passes if any",
  ],
  itinerary: [
    { time: "4:00 AM", stop: "Pickup in Bangalore", notes: "Hebbal main point plus 1-2 city stops; icebreakers on the bus" },
    { time: "5:30 AM", stop: "Nandi Hills Base Gate", notes: "Gates open at 6:00 AM; morning mist walk to sunrise point" },
    { time: "6:15 AM", stop: "Sunrise & Hill Exploration", notes: "Tipu's Drop, Nandi Fort, and Yoga Nandeeshwara temple" },
    { time: "8:00 AM", stop: "Breakfast", notes: "Local South Indian breakfast near Nandi base" },
    { time: "9:30 AM", stop: "Muddenahalli Museum", notes: "Birthplace and museum of Bharat Ratna Sir M. Visvesvaraya" },
    { time: "11:00 AM", stop: "Bhoga Nandeeshwara Temple", notes: "Ancient 9th-century temple complex at the base of Nandi Hills" },
    { time: "12:30 PM", stop: "Lunch", notes: "Nandi Upachar / local traditional restaurant" },
    { time: "2:00 PM", stop: "Rest & Activity Block", notes: "Farmstay lawn rest, games, storytelling, or founder failure circles" },
    { time: "4:45 PM", stop: "Drive to Isha Chikkaballapur", notes: "Scenic 25-minute drive past rural foothills" },
    { time: "5:30 PM", stop: "Adiyogi Statue & Gardens", notes: "Explore Naga Mantapa with Nandi Hills backdrop" },
    { time: "7:00 PM", stop: "Adiyogi Divya Darshanam", notes: "Spectacular 15-minute 3D laser & light show" },
    { time: "8:00 PM", stop: "Depart for Bangalore", notes: "Arrive back in Bangalore around 10:00 PM" },
  ],
  availability_status: true,
  marketplace_visible: true,
  approval_status: "approved",
  featured: true,
};

export const DEFAULT_EXPERIENCES: ExperienceData[] = [
  NANDI_HILLS_EXPERIENCE,
];

