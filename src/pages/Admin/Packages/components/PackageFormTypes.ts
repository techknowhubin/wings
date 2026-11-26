import {
  PackageCabInclusion,
  PackageCarryItem,
  PackageCustomVehicleItem,
  PackageDeparture,
  PackageFactItem,
  PackageFaqItem,
  PackageGroupDiscountTier,
  PackageHighlightItem,
  PackageInclusionItem,
  PackageItineraryDayFull,
  PackagePickupItem,
  PackageStatus,
  PackageVariantItem,
  WhyXplorwingItem,
} from "@/types/tour-packages";
import {
  DEFAULT_CAB_INCLUSIONS,
  DEFAULT_CANCELLATION_POLICY,
  DEFAULT_CUSTOM_VEHICLES,
  DEFAULT_REFUND_POLICY,
  DEFAULT_TERMS_NOTES,
  DEFAULT_VARIANTS,
  DEFAULT_WHY_XPLORWING,
} from "@/lib/package-helpers";

export interface PackageMediaItem {
  url: string;
  isCover: boolean;
  caption?: string;
}

export interface PackageFormState {
  // 1. Basics
  name: string;
  slug: string;
  destination: string;
  state: string;
  departure_city: string;
  duration: string;
  distance_km: string;
  min_age: string;
  category: string;
  tags: string[];
  difficulty: string;
  best_time: string;
  status: PackageStatus;
  enquiry_only: boolean;
  start_date: string;
  end_date: string;
  min_capacity: number;
  max_capacity: number;

  // 2. Media
  images: PackageMediaItem[];
  video_url: string;
  brochure_url: string;

  // 3. Overview & Highlights
  tagline: string;
  description: string;
  highlights: PackageHighlightItem[];
  facts: PackageFactItem[];

  // 4. Itinerary
  days: PackageItineraryDayFull[];

  // 5. Inclusions & Exclusions
  inclusions: PackageInclusionItem[];

  // 6. Pricing & Variants
  variants: PackageVariantItem[];
  group_discount_tiers: PackageGroupDiscountTier[];

  // 7. Departures & Cutoff Overrides
  departures: PackageDeparture[];
  booking_cutoff_days: string;
  booking_cutoff_time: string;
  seats_urgency_threshold: string;
  filling_fast_percent: string;

  // 8. Custom Package
  custom_enabled: boolean;
  custom_vehicles: PackageCustomVehicleItem[];
  custom_cab_inclusions: PackageCabInclusion[];

  // 9. Logistics
  pickups: PackagePickupItem[];
  carry_items: PackageCarryItem[];
  captain_name: string;
  captain_photo: string;
  captain_bio: string;

  // 10. Content & Policies
  faqs: PackageFaqItem[];
  cancellation_policy: string;
  refund_policy: string;
  terms_notes: string;
  why_xplorwing: WhyXplorwingItem[];

  // 11. SEO
  meta_title: string;
  meta_description: string;
  og_image: string;
}

export function createInitialPackageFormState(): PackageFormState {
  const today = new Date().toISOString().split("T")[0];
  return {
    name: "",
    slug: "",
    destination: "",
    state: "Karnataka",
    departure_city: "Bangalore",
    duration: "2 Days / 1 Night",
    distance_km: "",
    min_age: "5",
    category: "Weekend Getaway",
    tags: [],
    difficulty: "Easy",
    best_time: "October – March",
    status: "draft",
    enquiry_only: false,
    start_date: today,
    end_date: today,
    min_capacity: 1,
    max_capacity: 20,

    images: [],
    video_url: "",
    brochure_url: "",

    tagline: "",
    description: "",
    highlights: [{ text: "", sort_order: 0 }],
    facts: [
      { label: "Starting Point", value: "Bangalore", icon: "map", sort_order: 0 },
      { label: "Best For", value: "Solo, Friends & Couples", icon: "users", sort_order: 1 },
    ],

    days: [
      {
        day_number: 1,
        title: "Arrival & Exploration",
        description: "",
        images: [],
        items: [{ time: "06:00 AM", text: "", self_sponsored: false, sort_order: 0 }],
        places: [],
      },
    ],

    inclusions: [
      { type: "include", text: "Comfortable AC round-trip transport", icon: "transport", sort_order: 0 },
      { type: "include", text: "Experienced Xplorwing Trip Captain", icon: "guide", sort_order: 1 },
      { type: "exclude", text: "Personal expenses, tips & shopping", icon: "check", sort_order: 0 },
    ],

    variants: DEFAULT_VARIANTS.map((v) => ({ ...v })),
    group_discount_tiers: [],

    departures: [],
    booking_cutoff_days: "",
    booking_cutoff_time: "",
    seats_urgency_threshold: "",
    filling_fast_percent: "",

    custom_enabled: false,
    custom_vehicles: DEFAULT_CUSTOM_VEHICLES.map((v) => ({ ...v })),
    custom_cab_inclusions: DEFAULT_CAB_INCLUSIONS.map((c) => ({ ...c })),

    pickups: [
      { point_type: "pickup", name: "Hebbal Flyover", time: "06:00 AM", map_link: "", landmark: "Near Esteem Mall", sort_order: 0 },
    ],
    carry_items: [
      { text: "Original Government Photo ID", sort_order: 0 },
      { text: "Comfortable walking shoes & light jacket", sort_order: 1 },
    ],
    captain_name: "",
    captain_photo: "",
    captain_bio: "",

    faqs: [
      { question: "Is this trip suitable for solo travelers?", answer: "Yes! Most of our travelers join solo and make lifelong friends on the trip.", sort_order: 0 },
    ],
    cancellation_policy: DEFAULT_CANCELLATION_POLICY,
    refund_policy: DEFAULT_REFUND_POLICY,
    terms_notes: DEFAULT_TERMS_NOTES,
    why_xplorwing: DEFAULT_WHY_XPLORWING.map((w) => ({ ...w })),

    meta_title: "",
    meta_description: "",
    og_image: "",
  };
}
