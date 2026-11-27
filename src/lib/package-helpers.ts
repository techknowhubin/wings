import {
  Utensils,
  Coffee,
  Bus,
  BedDouble,
  UserCheck,
  FileCheck2,
  Flame,
  Camera,
  ShieldCheck,
  Compass,
  Check,
  Clock,
  Mountain,
  MapPin,
  Users,
  Calendar,
  Info,
  Sparkles,
} from "lucide-react";
import {
  PackageCabInclusion,
  PackageCustomVehicleItem,
  PackageDayTimelineItem,
  PackageVariantItem,
  WhyXplorwingItem,
} from "@/types/tour-packages";

export const INCLUSION_ICON_OPTIONS = [
  { key: "breakfast", label: "Breakfast Only", Icon: Coffee },
  { key: "meal", label: "Meals (Lunch / Dinner)", Icon: Utensils },
  { key: "transport", label: "Transport", Icon: Bus },
  { key: "stay", label: "Stay", Icon: BedDouble },
  { key: "guide", label: "Trip Captain / Guide", Icon: UserCheck },
  { key: "permit", label: "Permits & Entry", Icon: FileCheck2 },
  { key: "campfire", label: "Campfire", Icon: Flame },
  { key: "sightseeing", label: "Sightseeing", Icon: Compass },
  { key: "camera", label: "Photography", Icon: Camera },
  { key: "safety", label: "First Aid / Safety", Icon: ShieldCheck },
  { key: "check", label: "General", Icon: Check },
] as const;

export function getInclusionIcon(key?: string) {
  const found = INCLUSION_ICON_OPTIONS.find((o) => o.key === key);
  return found ? found.Icon : Check;
}

export const FACT_ICON_OPTIONS = [
  { key: "calendar", label: "Calendar", Icon: Calendar },
  { key: "clock", label: "Duration", Icon: Clock },
  { key: "map", label: "Distance / Route", Icon: MapPin },
  { key: "mountain", label: "Altitude / Difficulty", Icon: Mountain },
  { key: "users", label: "Group Size", Icon: Users },
  { key: "sparkles", label: "Highlight", Icon: Sparkles },
  { key: "info", label: "Info", Icon: Info },
] as const;

export function getFactIcon(key?: string, label?: string) {
  if (key && key !== "info") {
    const found = FACT_ICON_OPTIONS.find((o) => o.key === key);
    if (found) return found.Icon;
  }
  const l = (label || "").toLowerCase();
  if (/(starting\s*day|date|day|best\s*time|season|schedule)/.test(l)) return Calendar;
  if (/(group|size|capacity|pax|best\s*for|traveler|traveller)/.test(l)) return Users;
  if (/(stay|accommodation|hotel|resort|homestay|camp|room)/.test(l)) return BedDouble;
  if (/(distance|route|point|pickup|start|location|destination)/.test(l)) return MapPin;
  if (/(duration|time|hours|night)/.test(l)) return Clock;
  if (/(altitude|elevation|difficulty|trek|height|peak)/.test(l)) return Mountain;
  if (/(meal|food|breakfast|lunch|dinner)/.test(l)) return Utensils;
  if (/(transport|vehicle|bus|cab|car|travel)/.test(l)) return Bus;
  if (/(age)/.test(l)) return UserCheck;
  return Sparkles;
}

export function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function normalizeTime12(rawTime: string): string {
  const m = rawTime
    .trim()
    .replace(/\./g, ":")
    .replace(/\s+/g, " ")
    .match(/^(\d{1,2})(?::(\d{2}))?\s*([APap]\.?[Mm]\.?)?$/);
  if (!m) return rawTime.trim().toUpperCase();

  let h = parseInt(m[1], 10);
  const min = m[2] ? Math.min(59, parseInt(m[2], 10)) : 0;
  let period = m[3] ? m[3].replace(/\./g, "").toUpperCase() : "";

  if (!period) {
    period = h >= 12 ? "PM" : "AM";
    if (h === 0) h = 12;
    else if (h > 12) h -= 12;
  } else {
    if (h === 0) h = 12;
    if (h > 12) h = ((h - 1) % 12) + 1;
  }
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")} ${period}`;
}

/**
 * Rule-based (regex, no AI) itinerary parser.
 * Splits lines in formats like:
 *   "07:00 PM - Pickup from Hebbal"
 *   "6:15 AM – Sunrise at Nandi Hills"
 *   "08:30: Breakfast"
 *   "7 PM - Dinner"
 */
export function parseItineraryPaste(raw: string): PackageDayTimelineItem[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const timeWithSepRegex =
    /^(\d{1,2}(?:[:.]\d{2})?\s*(?:[APap]\.?[Mm]\.?)?)\s*[-–—:|]\s*(.+)$/;
  const timeAmPmSpaceRegex =
    /^(\d{1,2}(?:[:.]\d{2})?\s*[APap]\.?[Mm]\.?)\s+(.+)$/;

  const items: PackageDayTimelineItem[] = [];

  lines.forEach((line, idx) => {
    const match = line.match(timeWithSepRegex) || line.match(timeAmPmSpaceRegex);
    if (match) {
      const time = normalizeTime12(match[1]);
      const rawText = match[2].trim();
      const selfSponsored = /\bself[- ]?sponsored\b/i.test(rawText);
      const cleanText = rawText.replace(/\((?:self[- ]?sponsored)\)/gi, "").trim();
      items.push({
        time,
        text: cleanText || rawText,
        self_sponsored: selfSponsored,
        sort_order: idx,
      });
    } else {
      items.push({
        time: "",
        text: line,
        self_sponsored: /\bself[- ]?sponsored\b/i.test(line),
        sort_order: idx,
      });
    }
  });

  return items;
}

export function computeDiscountPercent(regularPrice: number, discountedPrice?: number | null): number {
  if (!regularPrice || !discountedPrice || discountedPrice >= regularPrice || discountedPrice <= 0) {
    return 0;
  }
  return Math.round(((regularPrice - discountedPrice) / regularPrice) * 100);
}

export const DEFAULT_VARIANTS: PackageVariantItem[] = [
  {
    name: "Standard (without food)",
    has_meals: false,
    description: "Transport, stays, sightseeing & trip captain included. Meals on your own.",
    inclusions_override: [],
    regular_price: 0,
    discounted_price: null,
    badge: "",
    sort_order: 0,
  },
  {
    name: "Premium (with food)",
    has_meals: true,
    description: "Includes everything in Standard plus curated local meals.",
    inclusions_override: [],
    regular_price: 0,
    discounted_price: null,
    badge: "",
    sort_order: 1,
  },
];

export const DEFAULT_CUSTOM_VEHICLES: PackageCustomVehicleItem[] = [
  {
    vehicle_type: "Sedan",
    capacity: 3,
    example_model: "Swift Dzire / Etios",
    price: 0,
    notes: "Includes fuel & driver. Tolls, parking & state permit as per actuals or specified below.",
    enabled: true,
  },
  {
    vehicle_type: "MUV",
    capacity: 5,
    example_model: "Ertiga / Carens",
    price: 0,
    notes: "Includes fuel & driver. Spacious boot for weekend luggage.",
    enabled: true,
  },
  {
    vehicle_type: "SUV",
    capacity: 7,
    example_model: "Innova Crysta / Hycross",
    price: 0,
    notes: "Includes fuel & driver. Premium highway comfort for larger groups.",
    enabled: true,
  },
];

export const DEFAULT_CAB_INCLUSIONS: PackageCabInclusion[] = [
  { text: "Fuel charges", included: true },
  { text: "Experienced chauffeur & driver allowance", included: true },
  { text: "Toll & interstate permit", included: false },
  { text: "Parking & monument entry fees", included: false },
];

export const DEFAULT_CANCELLATION_POLICY = `• 15+ days before departure: 100% refund (minus payment gateway fee) or free date reschedule.
• 7 to 14 days before departure: 50% refund or 100% credit note valid for 6 months.
• Less than 7 days before departure: No cash refund; seat transfer to a friend is allowed free of charge.
• No-show at pickup point: Non-refundable.`;

export const DEFAULT_REFUND_POLICY = `• Approved refunds are processed back to the original payment method within 5–7 business days.
• If Xplorwing cancels a departure due to weather, safety, or minimum group size not met, you receive a 100% full refund or an instant switch to the next departure date.`;

export const DEFAULT_TERMS_NOTES = `• Participants must carry a valid government photo ID (Aadhaar / Passport / Driving License).
• Itinerary timings are indicative and may adjust slightly due to traffic or weather conditions.
• Consumption of alcohol or prohibited substances inside the vehicle is strictly not permitted.`;

export const DEFAULT_WHY_XPLORWING: WhyXplorwingItem[] = [
  {
    title: "Experienced Trip Captains",
    description: "Every group departure is led by a vetted, trained organizer who handles logistics end-to-end.",
  },
  {
    title: "Verified Stays & Vehicles",
    description: "Inspected accommodations and well-maintained AC transport with zero last-minute surprises.",
  },
  {
    title: "Transparent Pricing",
    description: "Clear inclusions & exclusions upfront — no hidden charges or surprise add-ons.",
  },
  {
    title: "24/7 On-Trip Support",
    description: "Dedicated WhatsApp & phone support from booking until you return home safely.",
  },
];

export const PACKAGE_CATEGORIES = [
  "Trek",
  "Sightseeing",
  "Spiritual",
  "Camping",
  "Weekend Getaway",
  "Adventure & Culture",
  "Beach & Coastal",
  "Heritage Trail",
  "Wildlife & Nature",
];

export const DIFFICULTY_LEVELS = ["Easy", "Easy to Moderate", "Moderate", "Challenging"];
