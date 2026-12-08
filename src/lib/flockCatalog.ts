import { flockDb } from "@/lib/flock";

export interface CatalogCity {
  slug: string;
  name: string;
}

export interface CatalogCarListing {
  id: string;
  title: string;
  location: string;
  price_per_day: number;
  vehicle_type: string | null;
  seating_capacity: number | null;
  images: string[] | null;
}

export interface CatalogFleetVehicle {
  id: string;
  vehicle_number: string;
  vehicle_type: string;
  vehicle_brand: string | null;
  vehicle_model: string | null;
  seating_capacity: number | null;
  status: string | null;
}

export interface CatalogStayListing {
  id: string;
  source: "stay_listing" | "hotel_listing" | "resort_listing";
  title: string;
  location: string;
  price_per_night: number;
  max_guests: number;
  property_type: string | null;
  images: string[] | null;
}

export interface PredefinedCabService {
  id: string;
  label: string;
  scope: "outstation" | "local" | "day_trip";
  vehicleType: string;
  rateMode: "per_day" | "local_package" | "fixed";
  baseRate: number;
  suggestedMin: number;
  suggestedMax: number;
  note: string;
}

export const PREDEFINED_CAB_SERVICES: PredefinedCabService[] = [
  {
    id: "outstation-sedan",
    label: "Outstation Sedan (4-Seater)",
    scope: "outstation",
    vehicleType: "Xplorwing Outstation Sedan (Dzire / Etios)",
    rateMode: "per_day",
    baseRate: 3500,
    suggestedMin: 3,
    suggestedMax: 4,
    note: "₹3,500/day base · Best for 3–4 explorers",
  },
  {
    id: "outstation-muv",
    label: "Outstation MUV (Ertiga · 6-Seater)",
    scope: "outstation",
    vehicleType: "Xplorwing Outstation MUV (Ertiga)",
    rateMode: "per_day",
    baseRate: 4800,
    suggestedMin: 4,
    suggestedMax: 6,
    note: "₹4,800/day base · Best for 4–6 explorers",
  },
  {
    id: "outstation-suv",
    label: "Outstation SUV (Innova Crysta · 7-Seater)",
    scope: "outstation",
    vehicleType: "Xplorwing Outstation SUV (Innova Crysta)",
    rateMode: "per_day",
    baseRate: 6000,
    suggestedMin: 4,
    suggestedMax: 7,
    note: "₹6,000/day base · Best for 4–7 explorers",
  },
  {
    id: "tempo-12",
    label: "Tempo Traveller (12-Seater)",
    scope: "outstation",
    vehicleType: "Xplorwing Tempo Traveller 12-Seater",
    rateMode: "per_day",
    baseRate: 8500,
    suggestedMin: 6,
    suggestedMax: 12,
    note: "₹8,500/day base · Best for 6–12 explorers",
  },
  {
    id: "urbania-16",
    label: "Force Urbania (16-Seater Premium)",
    scope: "outstation",
    vehicleType: "Xplorwing Force Urbania 16-Seater",
    rateMode: "per_day",
    baseRate: 12500,
    suggestedMin: 12,
    suggestedMax: 16,
    note: "₹12,500/day base · Led Flock 12–16 explorers",
  },
  {
    id: "tempo-20",
    label: "Tempo Traveller (20-Seater)",
    scope: "outstation",
    vehicleType: "Xplorwing Tempo Traveller 20-Seater",
    rateMode: "per_day",
    baseRate: 13500,
    suggestedMin: 15,
    suggestedMax: 20,
    note: "₹13,500/day base · Led Flock 15–20 explorers",
  },
  {
    id: "coach-25",
    label: "Mini Coach / Urbania (25-Seater)",
    scope: "outstation",
    vehicleType: "Xplorwing Luxury Mini Coach 25-Seater",
    rateMode: "per_day",
    baseRate: 17000,
    suggestedMin: 15,
    suggestedMax: 25,
    note: "₹17,000/day base · Led Flock 15–25+ explorers",
  },
  {
    id: "local-4hr-sedan",
    label: "Local 4 Hrs / 40 KM — Sedan",
    scope: "local",
    vehicleType: "Local Sedan (4 Hrs / 40 KM)",
    rateMode: "local_package",
    baseRate: 1399,
    suggestedMin: 3,
    suggestedMax: 4,
    note: "Fixed ₹1,399 local package",
  },
  {
    id: "local-4hr-muv",
    label: "Local 4 Hrs / 40 KM — MUV",
    scope: "local",
    vehicleType: "Local MUV (4 Hrs / 40 KM)",
    rateMode: "local_package",
    baseRate: 1899,
    suggestedMin: 4,
    suggestedMax: 6,
    note: "Fixed ₹1,899 local package",
  },
  {
    id: "local-4hr-suv",
    label: "Local 4 Hrs / 40 KM — SUV",
    scope: "local",
    vehicleType: "Local SUV (4 Hrs / 40 KM)",
    rateMode: "local_package",
    baseRate: 2499,
    suggestedMin: 4,
    suggestedMax: 7,
    note: "Fixed ₹2,499 local package",
  },
  {
    id: "local-8hr-sedan",
    label: "Local 8 Hrs / 80 KM — Sedan",
    scope: "local",
    vehicleType: "Local Sedan (8 Hrs / 80 KM)",
    rateMode: "local_package",
    baseRate: 2399,
    suggestedMin: 3,
    suggestedMax: 4,
    note: "Fixed ₹2,399 local package",
  },
  {
    id: "local-8hr-muv",
    label: "Local 8 Hrs / 80 KM — MUV",
    scope: "local",
    vehicleType: "Local MUV (8 Hrs / 80 KM)",
    rateMode: "local_package",
    baseRate: 2899,
    suggestedMin: 4,
    suggestedMax: 6,
    note: "Fixed ₹2,899 local package",
  },
  {
    id: "local-8hr-suv",
    label: "Local 8 Hrs / 80 KM — SUV",
    scope: "local",
    vehicleType: "Local SUV (8 Hrs / 80 KM)",
    rateMode: "local_package",
    baseRate: 3499,
    suggestedMin: 4,
    suggestedMax: 7,
    note: "Fixed ₹3,499 local package",
  },
  {
    id: "local-day-tempo-12",
    label: "Local Day Trip — Tempo 12-Seater",
    scope: "day_trip",
    vehicleType: "Local Day Trip Tempo 12-Seater",
    rateMode: "local_package",
    baseRate: 5500,
    suggestedMin: 6,
    suggestedMax: 12,
    note: "Fixed ₹5,500 local day package",
  },
  {
    id: "local-day-urbania-16",
    label: "Local Day Trip — Urbania 16-Seater",
    scope: "day_trip",
    vehicleType: "Local Day Trip Force Urbania 16-Seater",
    rateMode: "local_package",
    baseRate: 8500,
    suggestedMin: 12,
    suggestedMax: 16,
    note: "Fixed ₹8,500 local day package",
  },
];

export interface FlockBackendCatalog {
  cities: CatalogCity[];
  cars: CatalogCarListing[];
  fleetVehicles: CatalogFleetVehicle[];
  stays: CatalogStayListing[];
}

export async function fetchFlockBackendCatalog(): Promise<FlockBackendCatalog> {
  const [citiesRes, carsRes, fleetRes, staysRes, hotelsRes, resortsRes] = await Promise.all([
    flockDb
      .from<CatalogCity[]>("service_cities")
      .select("slug, name")
      .eq("is_enabled", true)
      .order("sort_order", { ascending: true }),
    flockDb
      .from<CatalogCarListing[]>("cars")
      .select("id, title, location, price_per_day, vehicle_type, seating_capacity, images")
      .eq("availability_status", true)
      .order("title", { ascending: true }),
    flockDb
      .from<CatalogFleetVehicle[]>("vehicles")
      .select("id, vehicle_number, vehicle_type, vehicle_brand, vehicle_model, seating_capacity, status")
      .order("vehicle_type", { ascending: true }),
    flockDb
      .from<Array<Omit<CatalogStayListing, "source">>>("stays")
      .select("id, title, location, price_per_night, max_guests, property_type, images")
      .eq("availability_status", true)
      .order("title", { ascending: true }),
    flockDb
      .from<Array<Omit<CatalogStayListing, "source">>>("hotels")
      .select("id, title, location, price_per_night, max_guests, property_type, images")
      .eq("availability_status", true)
      .order("title", { ascending: true }),
    flockDb
      .from<Array<Omit<CatalogStayListing, "source">>>("resorts")
      .select("id, title, location, price_per_night, max_guests, property_type, images")
      .eq("availability_status", true)
      .order("title", { ascending: true }),
  ]);

  const fallbackCities: CatalogCity[] = [
    { slug: "hyderabad", name: "Hyderabad" },
    { slug: "bangalore", name: "Bangalore" },
  ];

  const stays: CatalogStayListing[] = [
    ...(staysRes.data ?? []).map((s) => ({ ...s, source: "stay_listing" as const })),
    ...(hotelsRes.data ?? []).map((h) => ({ ...h, source: "hotel_listing" as const })),
    ...(resortsRes.data ?? []).map((r) => ({ ...r, source: "resort_listing" as const })),
  ];

  return {
    cities: citiesRes.data && citiesRes.data.length > 0 ? citiesRes.data : fallbackCities,
    cars: carsRes.data ?? [],
    fleetVehicles: fleetRes.data ?? [],
    stays,
  };
}

export function computeTripDays(departureDate: string, returnDate: string): number {
  if (!departureDate || !returnDate) return 1;
  const start = new Date(`${departureDate}T00:00:00`);
  const end = new Date(`${returnDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1;
  const diffDays = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(1, diffDays + 1);
}

export function computeStayNights(departureDate: string, returnDate: string): number {
  if (!departureDate || !returnDate) return 0;
  const start = new Date(`${departureDate}T00:00:00`);
  const end = new Date(`${returnDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
}

export function computeAutoVehicleCost(
  rateMode: "outstation_route" | "local_package" | "per_day" | "fixed",
  baseRate: number,
  tripDays: number
): number {
  const safeBase = Math.max(0, Number(baseRate) || 0);
  if (rateMode === "per_day") {
    return Math.round(safeBase * Math.max(1, tripDays));
  }
  return Math.round(safeBase);
}

export function computeAutoStayCost(
  pricePerNight: number,
  nights: number,
  maxMembers: number,
  maxGuestsPerUnit: number
): number {
  const safeNights = Math.max(1, nights);
  const safeGuests = Math.max(1, maxGuestsPerUnit || 2);
  const unitsNeeded = Math.max(1, Math.ceil(Math.max(1, maxMembers) / safeGuests));
  return Math.round(Math.max(0, Number(pricePerNight) || 0) * safeNights * unitsNeeded);
}
