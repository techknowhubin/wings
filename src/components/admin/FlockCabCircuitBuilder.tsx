import { useEffect, useMemo, useRef, useState } from "react";
import { addDays, differenceInCalendarDays, format } from "date-fns";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  FileText,
  GripVertical,
  Info,
  Loader2,
  Minus,
  MinusCircle,
  Navigation,
  Plus,
  PlusCircle,
  RotateCcw,
  Route,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  MessageCircle,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import CabCircuitMap, { CircuitMapPoint } from "@/components/CabCircuitMap";
import LocationAutocomplete, { LocationData } from "@/components/LocationAutocomplete";
import { Popover, PopoverArrow, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  DEFAULT_CAB_TIMING_SETTINGS,
  getFilteredCabTimeSlots,
  getMinCabBookingDate,
} from "@/lib/cabTiming";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  CabFleetConfig,
  CAB_FLEET_UPDATED_EVENT,
  fetchCabFleetConfig,
  getCategoryModelMeta,
  readCachedCabFleetConfig,
} from "@/lib/cabFleetConfig";
import { useTransparentCarSrc } from "@/lib/transparentCarImage";
import {
  CabDestination,
  CabItineraryPackage,
  CabPackageFareComponent,
  CabRouteDistanceOverride,
  DEFAULT_FARE_COMPONENTS,
  DEFAULT_PACKAGE_EXCLUSIONS,
  DEFAULT_PACKAGE_INCLUSIONS,
  DEFAULT_PACKAGE_TERMS,
  PACKAGE_VEHICLES,
  PackageVehicleCategory,
  calculateCabPackageFare,
  evaluateStopTiming,
  formatDurationLabel,
  generateWhatsAppPackageQuote,
  optimizeCircuitStops,
  parseTimeWindowMinutes,
} from "@/lib/cabPackageEstimator";
import {
  BENGALURU_PICKUP_PRESETS,
  CAB_PACKAGES_UPDATED_EVENT,
  CalculatedRouteLeg,
  RouteLegPoint,
  fetchCabPackageCatalog,
  resolveLegDistances,
} from "@/lib/cabPackageStorage";
import sedanImg from "@/assets/sedan-dzire.jpeg";
import muvImg from "@/assets/MUV-Ertiga.jpeg";
import suvImg from "@/assets/SUV-Innova.jpeg";

const fallbackImg = "/cab-spots/fallback-bangalore.jpg";

export interface FlockCircuitSyncPayload {
  originCity?: string;
  originCoords?: { lat: number; lng: number };
  destination?: string;
  distanceKm?: number;
  departureDate?: string;
  departureTime?: string; // 12h format e.g. "07:00 AM"
  returnDate?: string;
  returnTime?: string; // 12h format e.g. "09:00 PM"
  maxMembers?: number;
  vehicleCost?: number;
  vehicleType?: string;
  vehicleTierCosts?: { sedan: number; muv: number; suv: number; mode?: "fixed" | "dynamic" };
  coverImage?: string;
  itinerary?: Array<{ day: number; title: string; details: string }>;
}

export interface FlockCabCircuitBuilderProps {
  isActiveStep: boolean;
  presetSlug?: string;
  flockTitle: string;
  flockDescription: string;
  originCity: string;
  originCoords: { lat: number; lng: number } | null;
  destination: string;
  departureDate: string;
  departureTime: string;
  returnDate: string;
  returnTime: string;
  minMembers: number;
  maxMembers: number;
  onSync: (patch: FlockCircuitSyncPayload, showToast?: boolean) => void;
}

interface CustomStopItem {
  uid: string;
  name: string;
  city: string;
  state: string;
  lat: number;
  lng: number;
  category: string;
  haltHours: number;
  imageUrl?: string | null;
  bestTimeToVisit?: string | null;
  openingTimings?: string | null;
}

const VEHICLE_IMAGES: Record<PackageVehicleCategory, string> = {
  Sedan: sedanImg,
  SUV: muvImg,
  "Premium SUV": suvImg,
};

function PackageTransparentCarImg({
  src,
  fallbackSrc,
  alt,
  className,
}: {
  src: string;
  fallbackSrc: string;
  alt: string;
  className?: string;
}) {
  const { resolvedSrc, hadCorsFallback } = useTransparentCarSrc(src);
  return (
    <img
      src={resolvedSrc || src || fallbackSrc}
      alt={alt}
      loading="eager"
      className={`${className || ""} ${hadCorsFallback ? "mix-blend-multiply dark:mix-blend-normal" : ""}`}
      onError={(e) => {
        if (src && e.currentTarget.src !== src) {
          e.currentTarget.src = src;
        } else if (fallbackSrc && e.currentTarget.src !== fallbackSrc) {
          e.currentTarget.src = fallbackSrc;
        }
      }}
    />
  );
}

function to24hSlot(timeStr: string): string {
  const m = (timeStr || "").trim().match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!m) return "07:00";
  let h = Number(m[1]);
  const mins = Number(m[2]);
  const period = m[3]?.toUpperCase();
  if (period) {
    h = h % 12;
    if (period === "PM") h += 12;
  }
  const totalMins = h * 60 + mins;
  const snapped = Math.round(totalMins / 30) * 30;
  const sh = Math.floor(snapped / 60) % 24;
  const sm = snapped % 60;
  return `${String(sh).padStart(2, "0")}:${String(sm).padStart(2, "0")}`;
}

function to12hDisplay(hhmm: string): string {
  const m = (hhmm || "").trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return hhmm || "07:00 AM";
  const h24 = Number(m[1]) % 24;
  const mins = Number(m[2]);
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const ampm = h24 < 12 ? "AM" : "PM";
  return `${String(h12).padStart(2, "0")}:${String(mins).padStart(2, "0")} ${ampm}`;
}

function expandCityAliases(token: string): string[] {
  const t = token.trim().toLowerCase();
  if (!t) return [];
  const aliasMap: Record<string, string[]> = {
    coorg: ["coorg", "kodagu", "madikeri", "bylakuppe"],
    ooty: ["ooty", "nilgiris", "coonoor", "kotagiri"],
    chikmagalur: ["chikmagalur", "chikkamagaluru", "belur", "sringeri"],
    wayanad: ["wayanad", "kalpetta"],
    hampi: ["hampi", "vijayanagara"],
    gokarna: ["gokarna", "uttara kannada", "murudeshwar"],
    kodaikanal: ["kodaikanal", "dindigul"],
    yercaud: ["yercaud", "salem"],
    "nandi hills": ["chikkaballapur", "nandi village", "devanahalli"],
    chikkaballapur: ["chikkaballapur", "nandi village", "devanahalli"],
  };
  const out = new Set<string>([t]);
  Object.entries(aliasMap).forEach(([key, aliases]) => {
    if (t.includes(key) || aliases.some((a) => t.includes(a))) {
      aliases.forEach((a) => out.add(a));
      out.add(key);
    }
  });
  return Array.from(out);
}

const EXTRA_FALLBACK_DESTINATIONS: CabDestination[] = [
  {
    id: "extra-goa-baga",
    name: "Baga Beach",
    slug: "goa-baga-beach",
    city: "Goa",
    state: "Goa",
    latitude: 15.5553,
    longitude: 73.7517,
    category: "Beach & Nightlife",
    best_time_to_visit: "4:30 PM – 8:00 PM · Nov–Feb",
    opening_timings: "Open 24 Hours",
    is_active: true,
  },
  {
    id: "extra-goa-aguada",
    name: "Fort Aguada",
    slug: "goa-fort-aguada",
    city: "Goa",
    state: "Goa",
    latitude: 15.492,
    longitude: 73.7737,
    category: "Heritage & Sea View",
    best_time_to_visit: "9:30 AM – 11:30 AM, 4:30 PM – 6:00 PM",
    opening_timings: "9:30 AM – 6:00 PM Daily",
    is_active: true,
  },
  {
    id: "extra-goa-dudhsagar",
    name: "Dudhsagar Falls",
    slug: "goa-dudhsagar-falls",
    city: "Goa",
    state: "Goa",
    latitude: 15.3144,
    longitude: 74.3143,
    category: "Waterfalls & Nature",
    best_time_to_visit: "8:00 AM – 12:00 PM · Oct–Jan",
    opening_timings: "7:00 AM – 5:00 PM Daily",
    is_active: true,
  },
  {
    id: "extra-goa-basilica",
    name: "Basilica of Bom Jesus",
    slug: "goa-basilica-bom-jesus",
    city: "Goa",
    state: "Goa",
    latitude: 15.5009,
    longitude: 73.9116,
    category: "Heritage & Church",
    best_time_to_visit: "10:00 AM – 1:00 PM",
    opening_timings: "9:00 AM – 6:30 PM Daily",
    is_active: true,
  },
  {
    id: "extra-munnar-eravikulam",
    name: "Eravikulam National Park",
    slug: "munnar-eravikulam",
    city: "Munnar",
    state: "Kerala",
    latitude: 10.1977,
    longitude: 77.058,
    category: "Wildlife & Hills",
    best_time_to_visit: "7:30 AM – 11:00 AM · Sep–May",
    opening_timings: "7:30 AM – 4:00 PM Daily",
    is_active: true,
  },
  {
    id: "extra-munnar-mattupetty",
    name: "Mattupetty Dam",
    slug: "munnar-mattupetty-dam",
    city: "Munnar",
    state: "Kerala",
    latitude: 10.1066,
    longitude: 77.1237,
    category: "Lake & Boating",
    best_time_to_visit: "10:00 AM – 4:00 PM",
    opening_timings: "9:30 AM – 5:00 PM Daily",
    is_active: true,
  },
  {
    id: "extra-munnar-tea-museum",
    name: "Tea Museum",
    slug: "munnar-tea-museum",
    city: "Munnar",
    state: "Kerala",
    latitude: 10.0972,
    longitude: 77.0525,
    category: "Museum & Heritage",
    best_time_to_visit: "10:00 AM – 3:00 PM",
    opening_timings: "9:00 AM – 5:00 PM (Closed Mon)",
    is_active: true,
  },
  {
    id: "extra-munnar-top-station",
    name: "Top Station",
    slug: "munnar-top-station",
    city: "Munnar",
    state: "Kerala",
    latitude: 10.1252,
    longitude: 77.245,
    category: "Viewpoint & Hills",
    best_time_to_visit: "6:00 AM – 9:30 AM",
    opening_timings: "6:00 AM – 6:00 PM Daily",
    is_active: true,
  },
  {
    id: "extra-varkala-cliff",
    name: "Varkala Cliff",
    slug: "varkala-cliff",
    city: "Varkala",
    state: "Kerala",
    latitude: 8.7356,
    longitude: 76.7032,
    category: "Beach & Cliff",
    best_time_to_visit: "4:30 PM – 7:00 PM",
    opening_timings: "Open 24 Hours",
    is_active: true,
  },
  {
    id: "extra-varkala-papanasam",
    name: "Papanasam Beach",
    slug: "varkala-papanasam-beach",
    city: "Varkala",
    state: "Kerala",
    latitude: 8.7335,
    longitude: 76.7044,
    category: "Beach",
    best_time_to_visit: "6:30 AM – 9:00 AM, 4:30 PM – 6:30 PM",
    opening_timings: "Open 24 Hours",
    is_active: true,
  },
  {
    id: "extra-varkala-kappil",
    name: "Kappil Beach",
    slug: "varkala-kappil-beach",
    city: "Varkala",
    state: "Kerala",
    latitude: 8.7805,
    longitude: 76.6789,
    category: "Beach & Backwaters",
    best_time_to_visit: "4:00 PM – 6:30 PM",
    opening_timings: "Open 24 Hours",
    is_active: true,
  },
  {
    id: "extra-alleppey-backwaters",
    name: "Alleppey Backwaters",
    slug: "alleppey-backwaters",
    city: "Alleppey",
    state: "Kerala",
    latitude: 9.4981,
    longitude: 76.3388,
    category: "Backwaters & Boating",
    best_time_to_visit: "9:00 AM – 5:00 PM · Nov–Feb",
    opening_timings: "6:00 AM – 6:00 PM Daily",
    is_active: true,
  },
  {
    id: "extra-alleppey-marari",
    name: "Marari Beach",
    slug: "alleppey-marari-beach",
    city: "Alleppey",
    state: "Kerala",
    latitude: 9.6004,
    longitude: 76.2981,
    category: "Beach",
    best_time_to_visit: "4:30 PM – 6:30 PM",
    opening_timings: "Open 24 Hours",
    is_active: true,
  },
  {
    id: "extra-kochi-fort",
    name: "Fort Kochi",
    slug: "kochi-fort-kochi",
    city: "Kochi",
    state: "Kerala",
    latitude: 9.9658,
    longitude: 76.2421,
    category: "Heritage & Coastal",
    best_time_to_visit: "9:00 AM – 12:00 PM, 4:00 PM – 6:30 PM",
    opening_timings: "Open 24 Hours",
    is_active: true,
  },
  {
    id: "extra-kochi-mattancherry",
    name: "Mattancherry Palace",
    slug: "kochi-mattancherry-palace",
    city: "Kochi",
    state: "Kerala",
    latitude: 9.9577,
    longitude: 76.2594,
    category: "Heritage & Palace",
    best_time_to_visit: "10:00 AM – 4:00 PM",
    opening_timings: "10:00 AM – 5:00 PM (Closed Fri)",
    is_active: true,
  },
  {
    id: "extra-pondy-promenade",
    name: "Promenade Beach",
    slug: "pondicherry-promenade-beach",
    city: "Pondicherry",
    state: "Puducherry",
    latitude: 11.9338,
    longitude: 79.8359,
    category: "Beach & Promenade",
    best_time_to_visit: "5:30 AM – 8:00 AM, 5:00 PM – 8:30 PM",
    opening_timings: "Open 24 Hours",
    is_active: true,
  },
  {
    id: "extra-pondy-auroville",
    name: "Auroville",
    slug: "pondicherry-auroville",
    city: "Pondicherry",
    state: "Puducherry",
    latitude: 12.0069,
    longitude: 79.8106,
    category: "Spiritual & Architecture",
    best_time_to_visit: "9:00 AM – 12:30 PM",
    opening_timings: "9:00 AM – 4:30 PM Daily",
    is_active: true,
  },
  {
    id: "extra-pondy-french",
    name: "French Quarter",
    slug: "pondicherry-french-quarter",
    city: "Pondicherry",
    state: "Puducherry",
    latitude: 11.9317,
    longitude: 79.8328,
    category: "Heritage Walk",
    best_time_to_visit: "8:00 AM – 11:00 AM, 4:00 PM – 7:00 PM",
    opening_timings: "Open 24 Hours",
    is_active: true,
  },
  {
    id: "extra-araku-borra",
    name: "Borra Caves",
    slug: "araku-borra-caves",
    city: "Araku Valley",
    state: "Andhra Pradesh",
    latitude: 18.2804,
    longitude: 83.0394,
    category: "Caves & Nature",
    best_time_to_visit: "10:00 AM – 3:00 PM · Oct–Feb",
    opening_timings: "10:00 AM – 5:00 PM Daily",
    is_active: true,
  },
  {
    id: "extra-araku-katiki",
    name: "Katiki Waterfalls",
    slug: "araku-katiki-waterfalls",
    city: "Araku Valley",
    state: "Andhra Pradesh",
    latitude: 18.295,
    longitude: 83.0155,
    category: "Waterfalls",
    best_time_to_visit: "8:30 AM – 2:00 PM · Aug–Jan",
    opening_timings: "7:00 AM – 5:00 PM Daily",
    is_active: true,
  },
  {
    id: "extra-araku-padmapuram",
    name: "Padmapuram Gardens",
    slug: "araku-padmapuram-gardens",
    city: "Araku Valley",
    state: "Andhra Pradesh",
    latitude: 18.3347,
    longitude: 82.8744,
    category: "Botanical Garden",
    best_time_to_visit: "9:30 AM – 4:30 PM",
    opening_timings: "9:00 AM – 5:30 PM Daily",
    is_active: true,
  },
  {
    id: "extra-hyd-charminar",
    name: "Charminar",
    slug: "hyderabad-charminar",
    city: "Hyderabad",
    state: "Telangana",
    latitude: 17.3616,
    longitude: 78.4747,
    category: "Heritage Monument",
    best_time_to_visit: "9:30 AM – 11:30 AM, 5:00 PM – 8:00 PM",
    opening_timings: "9:30 AM – 5:30 PM Daily",
    is_active: true,
  },
  {
    id: "extra-hyd-golconda",
    name: "Golconda Fort",
    slug: "hyderabad-golconda-fort",
    city: "Hyderabad",
    state: "Telangana",
    latitude: 17.3833,
    longitude: 78.4011,
    category: "Fort & Heritage",
    best_time_to_visit: "9:00 AM – 12:00 PM, 4:00 PM – 6:30 PM",
    opening_timings: "9:00 AM – 5:30 PM Daily",
    is_active: true,
  },
  {
    id: "extra-hyd-ramoji",
    name: "Ramoji Film City",
    slug: "hyderabad-ramoji-film-city",
    city: "Hyderabad",
    state: "Telangana",
    latitude: 17.2543,
    longitude: 78.6808,
    category: "Theme Park & Studio",
    best_time_to_visit: "9:00 AM – 5:30 PM",
    opening_timings: "9:00 AM – 5:30 PM Daily",
    is_active: true,
  },
];

export default function FlockCabCircuitBuilder({
  isActiveStep,
  presetSlug,
  flockTitle,
  flockDescription,
  originCity,
  originCoords,
  destination,
  departureDate,
  departureTime,
  returnDate,
  returnTime,
  minMembers,
  maxMembers,
  onSync,
}: FlockCabCircuitBuilderProps) {
  const [loading, setLoading] = useState(true);
  const [fareBreakdownOpen, setFareBreakdownOpen] = useState(false);
  const [packages, setPackages] = useState<CabItineraryPackage[]>([]);
  const [pkg, setPkg] = useState<CabItineraryPackage | null>(null);
  const [selectedPresetSlug, setSelectedPresetSlug] = useState<string>("");
  const [allDestinations, setAllDestinations] = useState<CabDestination[]>([]);
  const [fareComponents, setFareComponents] = useState<CabPackageFareComponent[]>(
    DEFAULT_FARE_COMPONENTS
  );
  const [overrides, setOverrides] = useState<CabRouteDistanceOverride[]>([]);
  const [cabFleetConfig, setCabFleetConfig] = useState<CabFleetConfig>(() =>
    readCachedCabFleetConfig()
  );

  useEffect(() => {
    let active = true;
    const loadFleet = () => {
      fetchCabFleetConfig()
        .then((res) => {
          if (active && res?.config) setCabFleetConfig(res.config);
        })
        .catch(() => {});
    };
    const handleFleetEvent = (e: Event) => {
      const detail = (e as CustomEvent<CabFleetConfig>).detail;
      if (detail?.models) {
        setCabFleetConfig(detail);
      } else {
        loadFleet();
      }
    };
    loadFleet();
    window.addEventListener(CAB_FLEET_UPDATED_EVENT, handleFleetEvent);
    return () => {
      active = false;
      window.removeEventListener(CAB_FLEET_UPDATED_EVENT, handleFleetEvent);
    };
  }, []);

  // Customizable trip state (identical to CabPackageDetail)
  const [pickup, setPickup] = useState<LocationData>({
    address: BENGALURU_PICKUP_PRESETS[0].address,
    lat: BENGALURU_PICKUP_PRESETS[0].lat,
    lng: BENGALURU_PICKUP_PRESETS[0].lng,
  });
  const [pickupText, setPickupText] = useState(BENGALURU_PICKUP_PRESETS[0].address);
  const [stops, setStops] = useState<CustomStopItem[]>([]);
  const [returnToPickup, setReturnToPickup] = useState(true);

  const minCabBookingDateStr = useMemo(
    () => getMinCabBookingDate(DEFAULT_CAB_TIMING_SETTINGS),
    []
  );
  const minCabBookingDateObj = useMemo(
    () => new Date(`${minCabBookingDateStr}T00:00:00`),
    [minCabBookingDateStr]
  );

  const [travelDate, setTravelDate] = useState<string>(() =>
    departureDate || getMinCabBookingDate(DEFAULT_CAB_TIMING_SETTINGS)
  );
  const availableTimeSlots = useMemo(
    () => getFilteredCabTimeSlots(travelDate, DEFAULT_CAB_TIMING_SETTINGS),
    [travelDate]
  );
  const [pickupTime, setPickupTime] = useState<string>(() =>
    departureTime ? to24hSlot(departureTime) : "07:00"
  );
  const [customReturnTime, setCustomReturnTime] = useState<string | null>(null);

  useEffect(() => {
    if (availableTimeSlots.length === 0) {
      const nextDay = format(addDays(new Date(`${travelDate}T00:00:00`), 1), "yyyy-MM-dd");
      setTravelDate(nextDay);
      return;
    }
    if (!availableTimeSlots.some((s) => s.value === pickupTime)) {
      setPickupTime(availableTimeSlots[0].value);
    }
  }, [availableTimeSlots, pickupTime, travelDate]);

  const computeDaysFromDates = (dep?: string, ret?: string): number => {
    if (!dep || !ret) return 1;
    const start = new Date(`${dep}T00:00:00`);
    const end = new Date(`${ret}T00:00:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1;
    return Math.max(1, Math.min(15, differenceInCalendarDays(end, start) + 1));
  };

  const [days, setDays] = useState<number>(() =>
    computeDaysFromDates(departureDate, returnDate)
  );
  const [travellers, setTravellers] = useState<number>(() => Math.max(1, maxMembers || 4));
  const [selectedVehicle, setSelectedVehicle] = useState<PackageVehicleCategory>("Sedan");
  const vehicleMode: "fixed" | "dynamic" = (maxMembers || travellers) <= 7 ? "dynamic" : "fixed";
  const [manualLegEdits, setManualLegEdits] = useState<Record<string, number | null>>({});

  // Add stop state
  const [addSpotOpen, setAddSpotOpen] = useState(false);
  const [extendSpotOpen, setExtendSpotOpen] = useState(false);
  const [customStopText, setCustomStopText] = useState("");
  const [draggedStopIdx, setDraggedStopIdx] = useState<number | null>(null);
  const [dragOverStopIdx, setDragOverStopIdx] = useState<number | null>(null);
  const [showStopPhotos, setShowStopPhotos] = useState(true);

  // Calculated legs
  const [legs, setLegs] = useState<CalculatedRouteLeg[]>([]);
  const [calculatingLegs, setCalculatingLegs] = useState(false);
  const [copiedQuote, setCopiedQuote] = useState(false);
  const [openNodes, setOpenNodes] = useState<Record<string, boolean>>({
    "pickup-node": true,
  });

  const toggleNode = (key: string) =>
    setOpenNodes((prev) => ({ ...prev, [key]: !(prev[key] ?? true) }));

  const isBengaluruAddress = (addr?: string) =>
    Boolean(addr && /bengaluru|bangalore/i.test(addr));

  const resetToOriginal = (targetPkg: CabItineraryPackage) => {
    const startAddr = isBengaluruAddress(targetPkg.starting_location)
      ? targetPkg.starting_location
      : "Bengaluru, Karnataka";
    const startLat = isBengaluruAddress(targetPkg.starting_location)
      ? targetPkg.starting_lat || 12.9716
      : 12.9716;
    const startLng = isBengaluruAddress(targetPkg.starting_location)
      ? targetPkg.starting_lng || 77.5946
      : 77.5946;
    setPickup({
      address: startAddr,
      lat: startLat,
      lng: startLng,
    });
    setPickupText(startAddr);
    setStops(
      targetPkg.stops
        .filter((s) => Boolean(s.destination))
        .map((s, idx) => ({
          uid: `${s.destination_id}-${idx}`,
          name: s.destination!.name,
          city: s.destination!.city,
          state: s.destination!.state,
          lat: s.destination!.latitude,
          lng: s.destination!.longitude,
          category: s.destination!.category,
          haltHours: Number(s.suggested_halt_hours ?? 2),
          imageUrl: s.destination!.image_url || null,
          bestTimeToVisit: s.destination!.best_time_to_visit || null,
          openingTimings: s.destination!.opening_timings || null,
        }))
    );
    setReturnToPickup(true);
    const scheduleDays =
      departureDate && returnDate
        ? computeDaysFromDates(departureDate, returnDate)
        : Math.max(1, targetPkg.duration_days || 1);
    setDays(scheduleDays);
    setManualLegEdits({});
    setCustomReturnTime(null);
  };

  useEffect(() => {
    let active = true;
    const load = () => {
      fetchCabPackageCatalog(false)
        .then((res) => {
          if (!active) return;
          const existingSlugs = new Set(res.destinations.map((d) => d.slug));
          const mergedDestinations = [
            ...res.destinations,
            ...EXTRA_FALLBACK_DESTINATIONS.filter((d) => !existingSlugs.has(d.slug)),
          ];
          setAllDestinations(mergedDestinations);
          setFareComponents(res.fareComponents);
          setOverrides(res.overrides);
          setPackages(res.packages);
          const defaultPkg =
            res.packages.find((p) => p.slug === "nandi-hills-bhoga-nandeeshwara") ||
            res.packages[0] ||
            null;
          setPkg((prev) => prev ?? defaultPkg);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    load();
    window.addEventListener(CAB_PACKAGES_UPDATED_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(CAB_PACKAGES_UPDATED_EVENT, load);
    };
  }, []);

  const buildStopsForDestinations = (
    destNames: string[],
    destCatalog: CabDestination[],
    pickupLat: number,
    pickupLng: number,
    pTime: string
  ): CustomStopItem[] => {
    const picked: CustomStopItem[] = [];
    const seenIds = new Set<string>();
    destNames.forEach((rawName) => {
      const aliases = expandCityAliases(rawName);
      const matches = destCatalog.filter((d) => {
        const c = d.city.trim().toLowerCase();
        const n = d.name.trim().toLowerCase();
        return aliases.some((a) => c.includes(a) || n.includes(a));
      });
      matches.slice(0, 4).forEach((d, idx) => {
        if (seenIds.has(d.id)) return;
        seenIds.add(d.id);
        picked.push({
          uid: `${d.id}-${Date.now()}-${idx}`,
          name: d.name,
          city: d.city,
          state: d.state,
          lat: d.latitude,
          lng: d.longitude,
          category: d.category,
          haltHours: 2,
          imageUrl: d.image_url || null,
          bestTimeToVisit: d.best_time_to_visit || null,
          openingTimings: d.opening_timings || null,
        });
      });
    });
    if (picked.length < 2) return picked;
    const optimized = optimizeCircuitStops(
      pickupLat,
      pickupLng,
      picked.map((s) => ({
        ...s,
        destination: {
          latitude: s.lat,
          longitude: s.lng,
          best_time_to_visit: s.bestTimeToVisit,
          opening_timings: s.openingTimings,
        },
      })),
      true,
      { pickupTime: pTime }
    );
    return optimized.map(({ destination: _d, ...rest }) => rest);
  };

  // Sync external Cab Circuit Preset selection from Step 1 (Basic Info)
  const prevPresetSlugRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (presetSlug === undefined || presetSlug === prevPresetSlugRef.current) return;
    if (packages.length === 0) return;
    prevPresetSlugRef.current = presetSlug;
    if (!presetSlug || presetSlug === "__none__") {
      setSelectedPresetSlug("");
      setStops([]);
      setManualLegEdits({});
      setCustomReturnTime(null);
      return;
    }
    const chosen = packages.find((p) => p.slug === presetSlug);
    if (chosen) {
      setSelectedPresetSlug(chosen.slug);
      setPkg(chosen);
      resetToOriginal(chosen);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetSlug, packages]);

  // Sync Step 1 destination / catalog initialization into pkg & stops cleanly
  const lastDestSyncKeyRef = useRef<string>("");
  useEffect(() => {
    if (!pkg || allDestinations.length === 0) return;
    const trimmedDest = (destination || "").trim();
    const syncKey = `${pkg.slug}::${trimmedDest}`;
    if (lastDestSyncKeyRef.current === syncKey) return;

    if (!trimmedDest) {
      if (stops.length === 0) {
        lastDestSyncKeyRef.current = syncKey;
        resetToOriginal(pkg);
      }
      return;
    }

    const destNames = trimmedDest
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (destNames.length === 1) {
      const token = destNames[0].toLowerCase();
      const matchedPkg =
        packages.find((p) => {
          const slug = p.slug.toLowerCase();
          const name = p.name.toLowerCase();
          if (token.includes("nandi") || token.includes("chikkaballapur")) {
            return slug === "nandi-hills-bhoga-nandeeshwara";
          }
          return slug.includes(token) || name.includes(token);
        }) || null;

      if (matchedPkg) {
        lastDestSyncKeyRef.current = `${matchedPkg.slug}::${trimmedDest}`;
        setPkg(matchedPkg);
        resetToOriginal(matchedPkg);
        if (originCoords && originCity && isBengaluruAddress(originCity)) {
          setPickup({ address: originCity, lat: originCoords.lat, lng: originCoords.lng });
          setPickupText(originCity);
        }
        return;
      }
    }

    const pLat =
      originCoords && isBengaluruAddress(originCity) ? originCoords.lat : pickup.lat || 12.9716;
    const pLng =
      originCoords && isBengaluruAddress(originCity) ? originCoords.lng : pickup.lng || 77.5946;
    const generated = buildStopsForDestinations(destNames, allDestinations, pLat, pLng, pickupTime);
    if (generated.length > 0) {
      lastDestSyncKeyRef.current = syncKey;
      if (originCoords && originCity && isBengaluruAddress(originCity)) {
        setPickup({ address: originCity, lat: originCoords.lat, lng: originCoords.lng });
        setPickupText(originCity);
      }
      setStops(generated);
      setManualLegEdits({});
    } else if (stops.length === 0) {
      lastDestSyncKeyRef.current = syncKey;
      resetToOriginal(pkg);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destination, pkg, allDestinations]);

  // Sync external Step 1 / Step 2 prop edits downward when they actually change
  const prevOriginRef = useRef(originCity);
  useEffect(() => {
    if (
      originCity &&
      originCity !== prevOriginRef.current &&
      originCoords &&
      isBengaluruAddress(originCity)
    ) {
      prevOriginRef.current = originCity;
      setPickup({ address: originCity, lat: originCoords.lat, lng: originCoords.lng });
      setPickupText(originCity);
    }
  }, [originCity, originCoords]);

  useEffect(() => {
    if (departureDate) {
      setTravelDate(departureDate);
    }
    if (departureDate && returnDate) {
      const diff = computeDaysFromDates(departureDate, returnDate);
      setDays((prev) => (prev === diff ? prev : diff));
    }
  }, [departureDate, returnDate]);

  // Auto-allocate single appropriate vehicle by group size:
  // 1-3 pax -> Sedan (Dzire), 4-5 pax -> MUV (Ertiga), 6-7+ pax -> SUV (Innova)
  useEffect(() => {
    if (travellers <= 3) {
      setSelectedVehicle("Sedan");
    } else if (travellers <= 5) {
      setSelectedVehicle("SUV");
    } else {
      setSelectedVehicle("Premium SUV");
    }
  }, [travellers]);

  const prevDepTimeRef = useRef(departureTime);
  useEffect(() => {
    if (departureTime && departureTime !== prevDepTimeRef.current) {
      prevDepTimeRef.current = departureTime;
      setPickupTime(to24hSlot(departureTime));
    }
  }, [departureTime]);

  const prevRetTimeRef = useRef(returnTime);
  useEffect(() => {
    if (returnTime && returnTime !== prevRetTimeRef.current) {
      prevRetTimeRef.current = returnTime;
      setCustomReturnTime(to24hSlot(returnTime));
    }
  }, [returnTime]);

  const prevMaxMembersRef = useRef(maxMembers);
  useEffect(() => {
    if (maxMembers && maxMembers !== prevMaxMembersRef.current) {
      prevMaxMembersRef.current = maxMembers;
      setTravellers(Math.max(1, maxMembers));
    }
  }, [maxMembers]);

  const handleResetCircuit = () => {
    const trimmedDest = (destination || "").trim();
    if (trimmedDest) {
      const destNames = trimmedDest
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const token = destNames[0]?.toLowerCase() || "";
      const matchedPkg =
        destNames.length === 1
          ? packages.find(
              (p) =>
                (token.includes("nandi") || token.includes("chikkaballapur")
                  ? p.slug === "nandi-hills-bhoga-nandeeshwara"
                  : p.slug.toLowerCase().includes(token) || p.name.toLowerCase().includes(token))
            ) || null
          : null;
      if (matchedPkg) {
        setPkg(matchedPkg);
        resetToOriginal(matchedPkg);
        if (originCoords && originCity && isBengaluruAddress(originCity)) {
          setPickup({ address: originCity, lat: originCoords.lat, lng: originCoords.lng });
          setPickupText(originCity);
        }
        toast.info("Reset to original circuit.");
        return;
      }
      const pLat =
        originCoords && isBengaluruAddress(originCity) ? originCoords.lat : pickup.lat || 12.9716;
      const pLng =
        originCoords && isBengaluruAddress(originCity) ? originCoords.lng : pickup.lng || 77.5946;
      const generated = buildStopsForDestinations(destNames, allDestinations, pLat, pLng, pickupTime);
      if (generated.length > 0) {
        setStops(generated);
        setManualLegEdits({});
        setCustomReturnTime(null);
        toast.info("Reset circuit stops.");
        return;
      }
    }
    if (pkg) {
      resetToOriginal(pkg);
      toast.info("Reset to original predefined itinerary.");
    }
  };

  const routePoints = useMemo<RouteLegPoint[]>(() => {
    if (stops.length === 0) return [];
    const pickupPoint: RouteLegPoint = {
      key: "pickup",
      name: pickup.address.split(",")[0]?.trim() || "Bengaluru",
      lat: pickup.lat,
      lng: pickup.lng,
    };
    const stopPoints: RouteLegPoint[] = stops.map((s) => ({
      key: s.uid,
      name: s.name,
      lat: s.lat,
      lng: s.lng,
    }));
    return returnToPickup
      ? [pickupPoint, ...stopPoints, { ...pickupPoint, key: "return-pickup" }]
      : [pickupPoint, ...stopPoints];
  }, [pickup, stops, returnToPickup]);

  useEffect(() => {
    if (routePoints.length < 2) {
      setLegs([]);
      return;
    }
    let active = true;
    setCalculatingLegs(true);
    resolveLegDistances(routePoints, overrides, manualLegEdits)
      .then((res) => {
        if (active) setLegs(res);
      })
      .finally(() => {
        if (active) setCalculatingLegs(false);
      });
    return () => {
      active = false;
    };
  }, [routePoints, overrides, manualLegEdits]);

  const totalDistanceKm = useMemo(
    () =>
      Math.round(
        legs.reduce((sum, l) => sum + (Number(l.effectiveDistanceKm) || 0), 0) * 10
      ) / 10,
    [legs]
  );

  // Sync calculated Ola Maps road distance upward without loops
  const lastSyncedKmRef = useRef<number>(0);
  useEffect(() => {
    const rounded = Math.round(totalDistanceKm);
    if (rounded > 0 && rounded !== lastSyncedKmRef.current) {
      lastSyncedKmRef.current = rounded;
      onSync({ distanceKm: rounded });
    }
  }, [totalDistanceKm, onSync]);

  // Driver daily limit: 350 km base + 50 km buffer = 400 km max per day
  const maxIncludedKmPerDay = useMemo(() => {
    const comp = fareComponents.find(
      (c) => c.component_key === "max_included_km_per_day" && c.is_enabled
    );
    return comp ? Math.max(0, Number(comp.amount) || 0) : 350;
  }, [fareComponents]);
  const maxDriverKmPerDay = maxIncludedKmPerDay > 0 ? maxIncludedKmPerDay + 50 : 0;
  const minRequiredDays =
    maxDriverKmPerDay > 0 && totalDistanceKm > 0
      ? Math.max(1, Math.ceil(totalDistanceKm / maxDriverKmPerDay))
      : 1;

  useEffect(() => {
    if (totalDistanceKm > 0 && days < minRequiredDays) {
      setDays(minRequiredDays);
      if (travelDate) {
        const baseStart = new Date(`${travelDate}T00:00:00`);
        if (!Number.isNaN(baseStart.getTime())) {
          const bumpedReturn = format(addDays(baseStart, minRequiredDays - 1), "yyyy-MM-dd");
          onSync({ returnDate: bumpedReturn });
        }
      }
      toast.info(
        `Adjusted trip to ${minRequiredDays} ${
          minRequiredDays === 1 ? "day" : "days"
        } (${maxIncludedKmPerDay} km/day + 50 km buffer = ${maxDriverKmPerDay} km/day driver limit).`
      );
    }
  }, [totalDistanceKm, minRequiredDays, days, maxIncludedKmPerDay, maxDriverKmPerDay, travelDate, onSync]);

  const circuitMapPoints = useMemo<CircuitMapPoint[]>(() => {
    const pts: CircuitMapPoint[] = [
      {
        label: pickup.address.split(",")[0] || "Bengaluru Pickup",
        sublabel: "Starting Point",
        lat: pickup.lat,
        lng: pickup.lng,
        kind: "pickup",
      },
      ...stops.map((s, idx) => ({
        label: s.name,
        sublabel: `${s.city}, ${s.state}`,
        lat: s.lat,
        lng: s.lng,
        kind: "stop" as const,
        sequence: idx + 1,
      })),
    ];
    if (returnToPickup && stops.length > 0) {
      pts.push({
        label: `${pickup.address.split(",")[0] || "Bengaluru"} (Drop)`,
        sublabel: "Circuit Closed",
        lat: pickup.lat,
        lng: pickup.lng,
        kind: "drop",
      });
    }
    return pts;
  }, [pickup, stops, returnToPickup]);

  const pickupCityLabel = useMemo(
    () => pickup.address.split(",")[0]?.trim() || pkg?.starting_location?.split(",")[0]?.trim() || "Bengaluru",
    [pickup.address, pkg]
  );

  const groupedDestinationStops = useMemo(() => {
    const pickupCityKey = pickupCityLabel.toLowerCase();
    const leadingLocalStops: Array<{ stop: CustomStopItem; globalIdx: number }> = [];
    const remaining: Array<{ stop: CustomStopItem; globalIdx: number }> = [];
    let leftPickupCity = false;

    stops.forEach((stop, globalIdx) => {
      const isPickupCity = stop.city.trim().toLowerCase() === pickupCityKey;
      if (!leftPickupCity && isPickupCity) {
        leadingLocalStops.push({ stop, globalIdx });
      } else {
        leftPickupCity = true;
        remaining.push({ stop, globalIdx });
      }
    });

    const groups: Array<{
      key: string;
      city: string;
      state: string;
      items: Array<{ stop: CustomStopItem; globalIdx: number }>;
    }> = [];

    for (const item of remaining) {
      const last = groups[groups.length - 1];
      if (last && last.city.toLowerCase() === item.stop.city.trim().toLowerCase()) {
        last.items.push(item);
      } else {
        groups.push({
          key: `${item.stop.city}-${groups.length}`,
          city: item.stop.city,
          state: item.stop.state,
          items: [item],
        });
      }
    }

    return { leadingLocalStops, groups };
  }, [stops, pickupCityLabel]);

  const hasUnavailableLegs = useMemo(
    () => legs.some((l) => l.source === "unavailable" && l.effectiveDistanceKm <= 0),
    [legs]
  );

  const nights = useMemo(() => Math.max(0, days - 1), [days]);

  const totalHaltHours = useMemo(
    () => stops.reduce((sum, s) => sum + Math.max(0, Number(s.haltHours) || 0), 0),
    [stops]
  );

  const circuitRouteCoordinates = useMemo<[number, number][]>(() => {
    const coords: [number, number][] = [];
    for (const leg of legs) {
      const seg: [number, number][] =
        leg.polylineCoords && leg.polylineCoords.length > 1
          ? leg.polylineCoords
          : [
              [leg.from.lng, leg.from.lat],
              [leg.to.lng, leg.to.lat],
            ];
      for (const pt of seg) {
        const last = coords[coords.length - 1];
        if (!last || last[0] !== pt[0] || last[1] !== pt[1]) {
          coords.push(pt);
        }
      }
    }
    return coords;
  }, [legs]);

  const estimatedReturnInfo = useMemo(() => {
    const totalDriveMins = legs.reduce((sum, l) => sum + Math.max(0, Number(l.durationMins) || 0), 0);
    if (totalDriveMins <= 0 || !travelDate || !pickupTime) return null;
    const totalHaltMins = Math.round(totalHaltHours * 60);
    const overnightStayMins = Math.max(0, nights) * 10 * 60;
    const totalTripMins = totalDriveMins + totalHaltMins + overnightStayMins;
    const start = new Date(`${travelDate}T${pickupTime}:00`);
    if (Number.isNaN(start.getTime())) return null;
    let returnDt = new Date(start.getTime() + totalTripMins * 60_000);

    if (days > 1) {
      const startDay = new Date(start);
      startDay.setHours(0, 0, 0, 0);
      const minReturnDay = addDays(startDay, days - 1);
      const returnDay = new Date(returnDt);
      returnDay.setHours(0, 0, 0, 0);
      if (returnDay.getTime() < minReturnDay.getTime()) {
        returnDt = new Date(
          minReturnDay.getTime() +
            returnDt.getHours() * 3_600_000 +
            returnDt.getMinutes() * 60_000
        );
      }
    }

    const driveHrs = Math.floor(totalDriveMins / 60);
    const driveRemMins = totalDriveMins % 60;
    const driveLabel = driveHrs > 0 ? `${driveHrs}h ${driveRemMins}m` : `${driveRemMins}m`;
    const mins = returnDt.getHours() * 60 + returnDt.getMinutes();
    const snappedMins = Math.round(mins / 30) * 30;
    const snappedH = Math.floor(snappedMins / 60) % 24;
    const snappedM = snappedMins % 60;
    const returnTime24 = `${String(snappedH).padStart(2, "0")}:${String(snappedM).padStart(2, "0")}`;

    return {
      returnLabel: format(returnDt, "EEE, dd MMM · hh:mm a"),
      returnDateStr: format(returnDt, "yyyy-MM-dd"),
      returnTimeLabel: format(returnDt, "hh:mm a"),
      returnTime24,
      returnMs: returnDt.getTime(),
      driveLabel,
      haltHours: totalHaltHours,
      nights,
    };
  }, [legs, travelDate, pickupTime, totalHaltHours, days, nights]);

  const itinerarySchedule = useMemo(() => {
    if (!travelDate || !pickupTime) {
      return { pickupStartDt: null, stopTimings: [], returnArrivalDt: null };
    }
    const startDt = new Date(`${travelDate}T${pickupTime}:00`);
    if (Number.isNaN(startDt.getTime())) {
      return { pickupStartDt: null, stopTimings: [], returnArrivalDt: null };
    }

    const startDayMidnight = new Date(startDt);
    startDayMidnight.setHours(0, 0, 0, 0);

    let cursorMs = startDt.getTime();
    let overnightsRemaining = Math.max(0, nights);
    const stopTimings = stops.map((s, idx) => {
      const driveMins = Math.max(0, Number(legs[idx]?.durationMins) || 0);
      cursorMs += driveMins * 60_000;
      let arrivalDt = new Date(cursorMs);

      if (overnightsRemaining > 0 && idx > 0) {
        const arrMins = arrivalDt.getHours() * 60 + arrivalDt.getMinutes();
        const isLateEveningOrMidnight = arrMins >= 20 * 60 + 30 || arrMins < 5 * 60 + 30;
        const prevCity = (stops[idx - 1]?.city || "").trim().toLowerCase();
        const curCity = (s.city || "").trim().toLowerCase();
        const changedCityInEvening = Boolean(prevCity && curCity && prevCity !== curCity && arrMins >= 17 * 60 + 30);

        if (isLateEveningOrMidnight || changedCityInEvening) {
          const nextMorning = new Date(arrivalDt);
          if (arrMins >= 17 * 60 + 30) {
            nextMorning.setDate(nextMorning.getDate() + 1);
          }
          const bestW = parseTimeWindowMinutes(s.bestTimeToVisit);
          const morningStartHour = bestW && bestW.startMin < 8 * 60 ? 6 : 8;
          nextMorning.setHours(morningStartHour, 0, 0, 0);
          cursorMs = nextMorning.getTime();
          arrivalDt = nextMorning;
          overnightsRemaining -= 1;
        }
      }

      const haltMins = Math.round(Math.max(0, Number(s.haltHours) || 0) * 60);
      cursorMs += haltMins * 60_000;
      const departureDt = new Date(cursorMs);

      const arrDayMidnight = new Date(arrivalDt);
      arrDayMidnight.setHours(0, 0, 0, 0);
      const dayNum =
        Math.round((arrDayMidnight.getTime() - startDayMidnight.getTime()) / 86_400_000) + 1;
      const dayPrefix = dayNum > 1 ? `Day ${dayNum} · ` : "";
      const timeRangeLabel = `${dayPrefix}${format(arrivalDt, "hh:mm a")} – ${format(
        departureDt,
        "hh:mm a"
      )}`;
      const arrivalLabel = `${dayPrefix}${format(arrivalDt, "hh:mm a")}`;

      const { match, bestWindow } = evaluateStopTiming({
        arrivalDt,
        departureDt,
        bestTimeToVisit: s.bestTimeToVisit,
        openingTimings: s.openingTimings,
      });

      let suggestedPickupHHmm: string | null = null;
      let suggestedPickupLabel: string | null = null;
      if (idx === 0 && match === "mismatch" && bestWindow && driveMins > 0) {
        let targetMin = Math.max(0, Math.min(23 * 60 + 30, bestWindow.startMin - driveMins));
        targetMin = Math.round(targetMin / 30) * 30;
        const hh = Math.floor(targetMin / 60);
        const mm = targetMin % 60;
        suggestedPickupHHmm = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
        const dummy = new Date(startDayMidnight.getTime() + targetMin * 60_000);
        suggestedPickupLabel = format(dummy, "hh:mm a");
      }

      return {
        arrivalDt,
        departureDt,
        timeRangeLabel,
        arrivalLabel,
        timingMatch: match,
        suggestedPickupHHmm,
        suggestedPickupLabel,
      };
    });

    const returnLegMins = returnToPickup
      ? Math.max(0, Number(legs[stops.length]?.durationMins) || 0)
      : 0;
    const returnArrivalDt =
      returnToPickup && stops.length > 0 && returnLegMins > 0
        ? new Date(cursorMs + returnLegMins * 60_000)
        : null;

    return { pickupStartDt: startDt, stopTimings, returnArrivalDt };
  }, [travelDate, pickupTime, stops, legs, returnToPickup, nights]);

  // Active destination cities (expanded with aliases)
  const activeDestinationCities = useMemo(() => {
    const citySet = new Set<string>();
    for (const s of stops) {
      if (s.city) {
        expandCityAliases(s.city).forEach((a) => citySet.add(a));
      }
    }
    if (stops.length === 0 && pkg) {
      for (const s of pkg.stops) {
        if (s.destination?.city) {
          expandCityAliases(s.destination.city).forEach((a) => citySet.add(a));
        }
      }
    }
    return Array.from(citySet);
  }, [stops, pkg]);

  const primaryDestinationLabel = useMemo(() => {
    const activeCities = stops
      .map((s) => s.city?.trim())
      .filter((c): c is string => Boolean(c));
    const fallbackCities = (pkg?.stops || [])
      .map((s) => s.destination?.city?.trim())
      .filter((c): c is string => Boolean(c));
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const c of activeCities.length > 0 ? activeCities : fallbackCities) {
      const key = c.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(c);
      }
    }
    return unique.length > 0 ? unique.join(" & ") : pkg?.name || "Destination";
  }, [stops, pkg]);

  const scopedSightseeingDestinations = useMemo(() => {
    const existingNames = new Set(stops.map((s) => s.name.toLowerCase()));
    return allDestinations.filter(
      (d) =>
        activeDestinationCities.includes(d.city.trim().toLowerCase()) &&
        !existingNames.has(d.name.toLowerCase())
    );
  }, [allDestinations, activeDestinationCities, stops]);

  const otherDestinationCities = useMemo(() => {
    const seen = new Set<string>();
    return allDestinations.filter((d) => {
      const c = d.city.trim().toLowerCase();
      if (activeDestinationCities.includes(c) || seen.has(c)) return false;
      seen.add(c);
      return true;
    });
  }, [allDestinations, activeDestinationCities]);

  const extraReturnWaitHours = useMemo(() => {
    if (!customReturnTime || !estimatedReturnInfo) return 0;
    const customDt = new Date(`${estimatedReturnInfo.returnDateStr}T${customReturnTime}:00`);
    if (Number.isNaN(customDt.getTime())) return 0;
    const diffHours = (customDt.getTime() - estimatedReturnInfo.returnMs) / 3_600_000;
    return diffHours > 0 ? Math.round(diffHours * 10) / 10 : 0;
  }, [customReturnTime, estimatedReturnInfo]);

  const effectiveTotalHaltHours = useMemo(
    () => Math.round((totalHaltHours + extraReturnWaitHours) * 10) / 10,
    [totalHaltHours, extraReturnWaitHours]
  );

  const vehicleComparisons = useMemo(
    () =>
      PACKAGE_VEHICLES.map((v) => ({
        meta: v,
        breakdown: calculateCabPackageFare({
          totalDistanceKm,
          days,
          nights,
          // Keep each card to 1 vehicle capped at its seat limit (never 2 × Dzire)
          travellers: Math.min(Math.max(1, travellers), v.seats),
          stopsCount: stops.length,
          totalHaltHours: effectiveTotalHaltHours,
          pickupTime,
          vehicleCategory: v.category,
          fareComponents,
        }),
      })),
    [
      totalDistanceKm,
      days,
      nights,
      travellers,
      stops.length,
      effectiveTotalHaltHours,
      pickupTime,
      fareComponents,
    ]
  );

  const vehicleTierCosts = useMemo(
    () => ({
      sedan: vehicleComparisons.find((c) => c.meta.category === "Sedan")?.breakdown.totalFare ?? 0,
      muv: vehicleComparisons.find((c) => c.meta.category === "SUV")?.breakdown.totalFare ?? 0,
      suv: vehicleComparisons.find((c) => c.meta.category === "Premium SUV")?.breakdown.totalFare ?? 0,
      mode: vehicleMode,
    }),
    [vehicleComparisons, vehicleMode]
  );

  const selectedBreakdown = useMemo(
    () =>
      vehicleComparisons.find((c) => c.meta.category === selectedVehicle)?.breakdown ??
      vehicleComparisons[0]?.breakdown,
    [vehicleComparisons, selectedVehicle]
  );

  const selectedVehicleSeatLimit = useMemo(() => {
    const found = vehicleComparisons.find((c) => c.meta.category === selectedVehicle);
    return found?.meta.seats ?? 4;
  }, [vehicleComparisons, selectedVehicle]);
  const effectiveFarePax = Math.min(Math.max(1, travellers), selectedVehicleSeatLimit);

  const builtCircuitItinerary = useMemo(() => {
    if (stops.length === 0) return [];
    const uniqueStopCities = Array.from(
      new Set(stops.map((s) => s.city?.trim()).filter((c): c is string => Boolean(c)))
    );
    const totalDays = Math.max(1, days);
    const dayMap = new Map<number, { lines: string[]; cities: string[] }>();
    const ensureDay = (d: number) => {
      let entry = dayMap.get(d);
      if (!entry) {
        entry = { lines: [], cities: [] };
        dayMap.set(d, entry);
      }
      return entry;
    };

    // Start Day 1 with the Pickup Point
    ensureDay(1).lines.push(
      `${to12hDisplay(pickupTime)} | Pickup Point: ${pickup.address}`
    );

    // Add each circuit stop in order
    stops.forEach((s, idx) => {
      const timing = itinerarySchedule.stopTimings[idx];
      let dayNum = 1;
      if (timing?.arrivalDt && travelDate) {
        const startMid = new Date(`${travelDate}T00:00:00`);
        const arrMid = new Date(timing.arrivalDt);
        arrMid.setHours(0, 0, 0, 0);
        dayNum = Math.max(1, Math.min(totalDays, differenceInCalendarDays(arrMid, startMid) + 1));
      }
      const timeLabel = timing
        ? timing.timeRangeLabel.replace(/^Day \d+\s*·\s*/, "")
        : `Stop ${idx + 1}`;
      const entry = ensureDay(dayNum);
      entry.lines.push(`${timeLabel} | ${s.name} (${s.city}) · Halt ${s.haltHours}h`);
      if (s.city && !entry.cities.includes(s.city)) {
        entry.cities.push(s.city);
      }
    });

    // End the last day with the Return Drop (Circuit Closed)
    if (returnToPickup) {
      const returnTimeDisplay = itinerarySchedule.returnArrivalDt
        ? format(itinerarySchedule.returnArrivalDt, "hh:mm a")
        : to12hDisplay(customReturnTime || estimatedReturnInfo?.returnTime24 || returnTime || "21:00");
      ensureDay(totalDays).lines.push(
        `${returnTimeDisplay} | Drop at ${pickup.address} (Circuit Closed)`
      );
    }

    return Array.from({ length: totalDays }, (_, i) => {
      const day = i + 1;
      const entry = dayMap.get(day);
      const dayCitiesLabel =
        (entry?.cities.length ? entry.cities : uniqueStopCities).join(" → ") || "Circuit";
      const title =
        day === 1 && totalDays === 1
          ? `${pickupCityLabel} → ${dayCitiesLabel}${returnToPickup ? ` → ${pickupCityLabel}` : ""}`
          : day === 1
          ? `${pickupCityLabel} → ${dayCitiesLabel}`
          : day === totalDays && returnToPickup
          ? `${dayCitiesLabel} → ${pickupCityLabel}`
          : dayCitiesLabel;
      return {
        day,
        title,
        details:
          entry && entry.lines.length > 0
            ? entry.lines.join("\n")
            : "Sightseeing & travel as per circuit schedule.",
      };
    });
  }, [
    stops,
    days,
    pickup.address,
    pickupCityLabel,
    pickupTime,
    itinerarySchedule,
    travelDate,
    returnToPickup,
    customReturnTime,
    estimatedReturnInfo,
    returnTime,
  ]);

  // Auto-sync live fare + circuit itinerary to AdminFlocks
  const lastSyncedFareKeyRef = useRef<string>("");
  useEffect(() => {
    if (!selectedBreakdown || totalDistanceKm <= 0) return;
    const roundedKm = Math.round(totalDistanceKm);
    const vehicleLabel =
      vehicleMode === "dynamic"
        ? "Dynamic (Sedan ≤3 / MUV ≤5 / SUV ≤7)"
        : `${selectedBreakdown.vehiclesRequired} × ${selectedBreakdown.vehicleModel} (${selectedBreakdown.vehicleCategory})`;
    const itinSig = builtCircuitItinerary.map((d) => `${d.day}:${d.title}:${d.details}`).join("||");
    const syncKey = `${roundedKm}::${selectedBreakdown.totalFare}::${vehicleLabel}::${vehicleMode}::${itinSig}`;
    if (lastSyncedFareKeyRef.current === syncKey) return;
    lastSyncedFareKeyRef.current = syncKey;
    onSync({
      distanceKm: roundedKm,
      vehicleCost: selectedBreakdown.totalFare,
      vehicleType: vehicleLabel,
      vehicleTierCosts,
      itinerary: builtCircuitItinerary,
    });
  }, [selectedBreakdown, totalDistanceKm, builtCircuitItinerary, onSync, vehicleMode, vehicleTierCosts]);

  const moveStop = (idx: number, dir: -1 | 1) => {
    setStops((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const reorderStops = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx) return;
    setStops((prev) => {
      if (fromIdx < 0 || toIdx < 0 || fromIdx >= prev.length || toIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, item);
      return copy;
    });
  };

  const appendStopOptimized = (newStop: CustomStopItem) => {
    setStops((prev) => {
      const next = [...prev, newStop];
      const optimized = optimizeCircuitStops(
        pickup.lat,
        pickup.lng,
        next.map((s) => ({
          ...s,
          destination: {
            latitude: s.lat,
            longitude: s.lng,
            best_time_to_visit: s.bestTimeToVisit,
            opening_timings: s.openingTimings,
          },
        })),
        returnToPickup,
        { pickupTime }
      );
      return optimized.map(({ destination: _d, ...rest }) => rest);
    });
  };

  const handleAddFromCatalog = (destId: string) => {
    const dest = allDestinations.find((d) => d.id === destId);
    if (!dest) return;
    appendStopOptimized({
      uid: `${dest.id}-${Date.now()}`,
      name: dest.name,
      city: dest.city,
      state: dest.state,
      lat: dest.latitude,
      lng: dest.longitude,
      category: dest.category,
      haltHours: selectedBreakdown?.freeHaltHoursPerStop ?? 2,
      imageUrl: dest.image_url || null,
      bestTimeToVisit: dest.best_time_to_visit || null,
      openingTimings: dest.opening_timings || null,
    });
    toast.success(`Added ${dest.name} and organized circuit for shortest distance.`);
  };

  const handleOptimizeCircuit = () => {
    if (stops.length < 2) return;
    const optimized = optimizeCircuitStops(
      pickup.lat,
      pickup.lng,
      stops.map((s) => ({
        ...s,
        destination: {
          latitude: s.lat,
          longitude: s.lng,
          best_time_to_visit: s.bestTimeToVisit,
          opening_timings: s.openingTimings,
        },
      })),
      returnToPickup,
      { pickupTime }
    );
    setStops(optimized.map(({ destination: _d, ...rest }) => rest));
    toast.success("Circuit optimized for shortest route and best visiting times.");
  };

  const handleCopyQuote = async () => {
    if (!selectedBreakdown || routePoints.length < 2) return;
    const text = generateWhatsAppPackageQuote({
      routeNames: routePoints.map((p) => p.name),
      days,
      nights,
      breakdown: selectedBreakdown,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopiedQuote(true);
      toast.success("WhatsApp quotation copied to clipboard!");
      setTimeout(() => setCopiedQuote(false), 2500);
    } catch {
      toast.error("Could not copy quotation.");
    }
  };

  const handleWhatsAppChat = () => {
    if (!selectedBreakdown || routePoints.length < 2) return;
    const text = generateWhatsAppPackageQuote({
      routeNames: routePoints.map((p) => p.name),
      days,
      nights,
      breakdown: selectedBreakdown,
    });
    const url = typeof window !== "undefined" ? window.location.href : "";
    const msg = `${text}${url ? `\n\nPackage Link: ${url}` : ""}`;
    window.open(
      `https://wa.me/919492986413?text=${encodeURIComponent(msg)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const handleSharePackage = async () => {
    if (!pkg) return;
    const url = typeof window !== "undefined" ? window.location.href : "";
    const shareTitle = `${flockTitle.trim() || pkg.name} | Xplorwing Cab Package`;
    const shareText = selectedBreakdown
      ? `${flockTitle.trim() || pkg.name} (${formatDurationLabel(days, nights)} · ${selectedBreakdown.totalDistanceKm} km) — ₹${selectedBreakdown.totalFare.toLocaleString("en-IN")} total (₹${selectedBreakdown.perPersonFare.toLocaleString("en-IN")}/person)`
      : flockTitle.trim() || pkg.name;

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: shareTitle, text: shareText, url });
        return;
      } catch (err: unknown) {
        if (
          (err instanceof DOMException && err.name === "AbortError") ||
          (err instanceof Error && err.name === "AbortError")
        ) {
          return;
        }
      }
    }

    try {
      await navigator.clipboard.writeText(`${shareText}\n${url}`);
      toast.success("Package link copied! Share it with your friends.");
    } catch {
      toast.error("Could not share package link.");
    }
  };

  const handleApplyToFlock = () => {
    if (!selectedBreakdown || stops.length === 0) {
      toast.error("Please ensure at least one destination stop is selected.");
      return;
    }
    if (hasUnavailableLegs || totalDistanceKm <= 0) {
      toast.error("Please enter manual distance (KM) for any route leg marked unavailable.");
      return;
    }

    const uniqueStopCities = Array.from(
      new Set(stops.map((s) => s.city?.trim()).filter((c): c is string => Boolean(c)))
    );

    onSync(
      {
        originCity: pickup.address,
        originCoords: { lat: pickup.lat, lng: pickup.lng },
        destination: uniqueStopCities.join(", "),
        distanceKm: Math.round(totalDistanceKm),
        departureDate: travelDate,
        departureTime: to12hDisplay(pickupTime),
        returnDate: estimatedReturnInfo?.returnDateStr || travelDate,
        returnTime: to12hDisplay(customReturnTime || estimatedReturnInfo?.returnTime24 || "21:00"),
        maxMembers: Math.max(minMembers, travellers),
        vehicleCost: selectedBreakdown.totalFare,
        vehicleType:
          vehicleMode === "dynamic"
            ? "Dynamic (Sedan ≤3 / MUV ≤5 / SUV ≤7)"
            : `${selectedBreakdown.vehiclesRequired} × ${selectedBreakdown.vehicleModel} (${selectedBreakdown.vehicleCategory})`,
        vehicleTierCosts,
        coverImage: stops[0]?.imageUrl || pkg?.image_url || undefined,
        itinerary: builtCircuitItinerary,
      },
      true
    );
  };

  if (loading || !pkg) {
    return (
      <div className="flex items-center justify-center py-12 border-t border-border">
        <Loader2 className="h-6 w-6 animate-spin text-[#005445]" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pt-4 border-t border-border">
      <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Customize Circuit, Journey Circuit, Route Map & Highlights */}
        <div className="lg:col-span-7 order-2 lg:order-1 space-y-5">
          {/* Standalone Customize Your Circuit Card */}
          <div className="rounded-2xl border-2 border-[#005445]/25 dark:border-[#E5F76D]/25 bg-card overflow-hidden shadow-md">
            <div className="bg-gradient-to-r from-[#005445] to-[#003d32] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-white">
              <div className="flex items-center gap-2">
                <span className="h-7 w-7 rounded-full bg-[#E5F76D] text-[#005445] flex items-center justify-center shrink-0">
                  <Plus className="h-4 w-4 stroke-[2.5]" />
                </span>
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold leading-tight">
                    Customize Your Circuit
                  </h2>
                  <p className="text-[11px] text-white/80 leading-tight">
                    Add sightseeing spots, custom stops, or combine another destination
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/15 text-[#E5F76D] border border-white/15">
                Auto-sorted for shortest route
              </span>
            </div>

            <div className="p-4 space-y-3 bg-[#005445]/[0.02] dark:bg-[#005445]/10">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* 1. Curated Spots in Main Destination */}
                <div className="rounded-xl border border-border bg-card p-3 space-y-1.5 shadow-xs">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Add Spot in {primaryDestinationLabel}
                  </span>
                  <Popover open={addSpotOpen} onOpenChange={setAddSpotOpen}>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        disabled={scopedSightseeingDestinations.length === 0}
                        className="w-full h-9 px-2.5 text-xs rounded-lg border border-border/80 bg-background hover:border-[#005445]/40 text-foreground flex items-center justify-between gap-2 transition-colors disabled:opacity-60"
                      >
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <Plus className="h-3.5 w-3.5 text-[#005445] dark:text-[#E5F76D] shrink-0" />
                          <span className="truncate font-semibold">
                            {scopedSightseeingDestinations.length > 0
                              ? `Choose ${primaryDestinationLabel} spot...`
                              : `All ${primaryDestinationLabel} spots added`}
                          </span>
                        </span>
                        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent
                      align="start"
                      className="w-80 p-1.5 rounded-2xl border border-[#005445]/20 shadow-xl bg-card"
                    >
                      <div className="max-h-64 overflow-y-auto space-y-1 no-scrollbar">
                        {scopedSightseeingDestinations.map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => {
                              handleAddFromCatalog(d.id);
                              setAddSpotOpen(false);
                            }}
                            className="w-full text-left p-2 rounded-xl hover:bg-[#005445]/10 dark:hover:bg-[#E5F76D]/10 transition-colors flex items-center justify-between gap-2.5"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img
                                src={d.image_url || pkg.image_url || fallbackImg}
                                alt={d.name}
                                className="h-9 w-11 rounded-lg object-cover border border-border shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-bold truncate">{d.name}</p>
                                <p className="text-[10px] text-muted-foreground truncate">
                                  {d.category} · {d.city}
                                </p>
                              </div>
                            </div>
                            <span className="h-6 w-6 rounded-full bg-[#005445] text-[#E5F76D] flex items-center justify-center shrink-0">
                              <Plus className="h-3.5 w-3.5" />
                            </span>
                          </button>
                        ))}
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>

                {/* 2. Custom Spot on Ola Maps */}
                <div className="rounded-xl border border-border bg-card p-3 space-y-1.5 shadow-xs">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Add Custom Place ({primaryDestinationLabel})
                  </span>
                  <div className="h-9 px-2 rounded-lg border border-border/80 bg-background flex items-center">
                    <div className="w-full">
                      <LocationAutocomplete
                        label=""
                        value={customStopText}
                        allowMapModal
                        showMap={false}
                        compact
                        placeholder={`Search spot in ${primaryDestinationLabel}...`}
                        onQueryChange={setCustomStopText}
                        onChange={(loc) => {
                          const refStops = stops.length > 0 ? stops : [];
                          const toRad = (deg: number) => (deg * Math.PI) / 180;
                          const withinDestination =
                            refStops.length === 0 ||
                            refStops.some((st) => {
                              const dLat = toRad(loc.lat - st.lat);
                              const dLng = toRad(loc.lng - st.lng);
                              const a =
                                Math.sin(dLat / 2) ** 2 +
                                Math.cos(toRad(st.lat)) *
                                  Math.cos(toRad(loc.lat)) *
                                  Math.sin(dLng / 2) ** 2;
                              const km = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                              return km <= 75;
                            });
                          if (!withinDestination) {
                            toast.error(
                              `Please pick a sightseeing spot within ${primaryDestinationLabel}, or use "Extend to Another Destination" below.`
                            );
                            return;
                          }
                          const shortName = loc.address.split(",")[0]?.trim() || loc.address;
                          appendStopOptimized({
                            uid: `custom-${Date.now()}`,
                            name: shortName,
                            city: primaryDestinationLabel,
                            state: stops[0]?.state || "South India",
                            lat: loc.lat,
                            lng: loc.lng,
                            category: "Custom Spot",
                            haltHours: selectedBreakdown?.freeHaltHoursPerStop ?? 2,
                          });
                          setCustomStopText("");
                          toast.success(`Added ${shortName} and organized circuit for shortest distance.`);
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. Extend Trip to Another Destination */}
              {otherDestinationCities.length > 0 && (
                <div className="rounded-xl border border-border bg-card px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
                  <div className="min-w-0">
                    <p className="text-xs font-bold">Extend Trip to Another Destination</p>
                    <p className="text-[10.5px] text-muted-foreground">
                      Combine another South India city into this circuit
                    </p>
                  </div>
                  <Popover open={extendSpotOpen} onOpenChange={setExtendSpotOpen}>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        className="w-full sm:w-60 h-9 px-2.5 text-xs rounded-lg border border-[#005445]/25 bg-background hover:bg-[#005445]/5 text-foreground flex items-center justify-between gap-2 transition-colors shrink-0"
                      >
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <Plus className="h-3.5 w-3.5 text-[#005445] dark:text-[#E5F76D] shrink-0" />
                          <span className="truncate font-semibold">Add another destination...</span>
                        </span>
                        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent
                      align="end"
                      className="w-80 p-1.5 rounded-2xl border border-[#005445]/20 shadow-xl bg-card"
                    >
                      <div className="max-h-64 overflow-y-auto space-y-1 no-scrollbar">
                        {otherDestinationCities.map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => {
                              handleAddFromCatalog(d.id);
                              setExtendSpotOpen(false);
                            }}
                            className="w-full text-left p-2 rounded-xl hover:bg-[#005445]/10 dark:hover:bg-[#E5F76D]/10 transition-colors flex items-center justify-between gap-2.5"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img
                                src={d.image_url || fallbackImg}
                                alt={d.city}
                                className="h-9 w-11 rounded-lg object-cover border border-border shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-bold truncate">{d.city}</p>
                                <p className="text-[10px] text-muted-foreground truncate">
                                  {d.name} · {d.state}
                                </p>
                              </div>
                            </div>
                            <span className="h-6 w-6 rounded-full bg-[#005445] text-[#E5F76D] flex items-center justify-center shrink-0">
                              <Plus className="h-3.5 w-3.5" />
                            </span>
                          </button>
                        ))}
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>
              )}
            </div>
          </div>

          {/* 1. Combined Visual Destination-Accordion & Dotted Circuit Timeline */}
          <div className="bg-card border border-border rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
            <div className="flex flex-col gap-2.5">
              <div className="min-w-0">
                <h2 className="font-bold text-base flex items-center gap-2">
                  <Navigation className="h-4 w-4 text-[#005445] dark:text-[#E5F76D] shrink-0" />
                  <span>1. Journey Circuit &amp; Distances ({totalDistanceKm.toLocaleString("en-IN")} KM)</span>
                </h2>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Expand any destination to view connected places, timings &amp; road distances.
                </p>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {calculatingLegs && (
                  <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                    <Loader2 className="h-3 w-3 animate-spin text-[#005445]" />
                    Routing...
                  </span>
                )}
                {stops.length >= 2 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleOptimizeCircuit}
                    className="h-7 px-2.5 text-[11px] font-bold rounded-full border-[#005445]/30 text-[#005445] dark:text-[#E5F76D]"
                  >
                    <Route className="h-3 w-3 mr-1" />
                    Optimize Circuit
                  </Button>
                )}
                {(() => {
                  const nodeKeys = [
                    "pickup-node",
                    ...groupedDestinationStops.groups.map((g) => `dest-${g.key}`),
                    ...(returnToPickup && stops.length > 0 ? ["drop-node"] : []),
                  ];
                  const isAnyOpen = nodeKeys.some((k) =>
                    k === "drop-node" ? (openNodes[k] ?? false) : (openNodes[k] ?? true)
                  );
                  return (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const nextState: Record<string, boolean> = {};
                        for (const k of nodeKeys) nextState[k] = !isAnyOpen;
                        setOpenNodes(nextState);
                      }}
                      className="h-7 px-2.5 text-[11px] font-bold rounded-full border-border"
                    >
                      {isAnyOpen ? (
                        <>
                          <MinusCircle className="h-3 w-3 mr-1" />
                          Collapse All
                        </>
                      ) : (
                        <>
                          <PlusCircle className="h-3 w-3 mr-1" />
                          Expand All
                        </>
                      )}
                    </Button>
                  );
                })()}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleResetCircuit}
                  className="h-7 px-2.5 text-[11px] font-bold rounded-full border-[#005445]/30 text-[#005445] dark:text-[#E5F76D]"
                >
                  <RotateCcw className="h-3 w-3 mr-1" />
                  Reset Circuit
                </Button>
                <label className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-full border border-border bg-background text-[11px] font-bold cursor-pointer select-none">
                  <span>Photos</span>
                  <Switch
                    checked={showStopPhotos}
                    onCheckedChange={setShowStopPhotos}
                    className="scale-75"
                  />
                </label>
              </div>
            </div>

            {hasUnavailableLegs && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                <div>
                  <p className="font-bold">Manual distance needed for one or more legs</p>
                  <p className="mt-0.5">
                    Expand the destination below and enter the road KM next to the dotted connector.
                  </p>
                </div>
              </div>
            )}

            {/* Single Unified Vertical Rail */}
            {(() => {
              const renderRingDot = () => (
                <span className="h-4 w-4 rounded-full bg-[#005445]/15 dark:bg-[#E5F76D]/20 border-2 border-[#005445] dark:border-[#E5F76D] flex items-center justify-center shrink-0 z-10">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#005445] dark:bg-[#E5F76D]" />
                </span>
              );

              const renderMidRailConnector = (
                legIndex: number,
                lineStyle: "solid" | "dashed" | "dotted"
              ) => {
                const leg = legs[legIndex];
                const lineCls =
                  lineStyle === "solid"
                    ? "w-[2px] bg-[#005445]/35 dark:bg-[#E5F76D]/35"
                    : lineStyle === "dashed"
                    ? "w-0 border-l-2 border-dashed border-[#005445]/50 dark:border-[#E5F76D]/50"
                    : "w-0 border-l-2 border-dotted border-[#005445]/55 dark:border-[#E5F76D]/55";

                return (
                  <div className="flex items-center gap-2">
                    <div className="w-11 sm:w-14 flex items-center justify-end shrink-0">
                      {leg ? (
                        leg.source === "unavailable" ? (
                          <Input
                            type="number"
                            min={1}
                            step="0.5"
                            value={leg.effectiveDistanceKm || ""}
                            placeholder="KM"
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setManualLegEdits((prev) => ({
                                ...prev,
                                [leg.id]: val > 0 ? val : null,
                              }));
                            }}
                            className="h-5 w-12 px-1 text-[10px] font-bold text-right border-amber-500 bg-amber-500/10"
                          />
                        ) : (
                          <span className="text-[10.5px] font-bold text-foreground tabular-nums">
                            {leg.effectiveDistanceKm > 0 ? `${leg.effectiveDistanceKm} km` : "—"}
                          </span>
                        )
                      ) : null}
                    </div>
                    <div className="w-5 flex justify-center shrink-0">
                      <div className={`h-8 ${lineCls}`} />
                    </div>
                    <div className="flex-1 text-[10px] text-muted-foreground min-w-0 truncate">
                      {leg?.durationMins ? `~${Math.round(leg.durationMins)} min` : ""}
                    </div>
                  </div>
                );
              };

              const renderInnerPlaceCard = (
                s: CustomStopItem,
                idx: number,
                legIndex: number,
                _isLastInGroup: boolean,
                showLegAbove: boolean
              ) => {
                const leg = legs[legIndex];
                return (
                  <div key={s.uid}>
                    {leg && showLegAbove && (
                      <div className="flex items-center gap-2 py-1 pl-1">
                        <div className="h-4 w-0 border-l-2 border-dotted border-[#005445]/55 dark:border-[#E5F76D]/55" />
                        <span className="text-[10.5px] font-bold text-foreground tabular-nums">
                          {leg.effectiveDistanceKm > 0 ? `${leg.effectiveDistanceKm} km` : "—"}
                        </span>
                        {leg.durationMins ? (
                          <span className="text-[10px] text-muted-foreground">
                            · ~{Math.round(leg.durationMins)} min
                          </span>
                        ) : null}
                      </div>
                    )}
                    <div
                      className="w-full"
                      draggable
                      onDragStart={(e) => {
                        setDraggedStopIdx(idx);
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverStopIdx !== idx) setDragOverStopIdx(idx);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (draggedStopIdx !== null && draggedStopIdx !== idx) {
                          reorderStops(draggedStopIdx, idx);
                        }
                        setDraggedStopIdx(null);
                        setDragOverStopIdx(null);
                      }}
                      onDragEnd={() => {
                        setDraggedStopIdx(null);
                        setDragOverStopIdx(null);
                      }}
                    >
                      <div
                        className={`rounded-xl border bg-background overflow-hidden shadow-xs flex flex-col sm:flex-row transition-all cursor-grab active:cursor-grabbing ${
                          showStopPhotos ? "sm:min-h-[148px]" : ""
                        } ${
                          dragOverStopIdx === idx && draggedStopIdx !== idx
                            ? "border-[#005445] ring-2 ring-[#005445]/40"
                            : "border-border/80"
                        } ${draggedStopIdx === idx ? "opacity-60" : ""}`}
                      >
                        {showStopPhotos && (
                          <div className="relative w-full sm:w-32 md:w-36 h-32 sm:h-auto sm:self-stretch shrink-0 bg-muted overflow-hidden">
                            <img
                              src={s.imageUrl || pkg.image_url || fallbackImg}
                              alt={s.name}
                              className="w-full h-full object-cover object-center"
                            />
                            <span className="absolute top-2 left-2 h-6 w-6 rounded-full bg-[#005445] text-[#E5F76D] text-[11px] font-extrabold flex items-center justify-center shadow">
                              {idx + 1}
                            </span>
                          </div>
                        )}

                        <div className="flex-1 min-w-0 p-2.5 flex flex-col justify-between gap-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-1.5 min-w-0 flex-1">
                              <GripVertical className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5 cursor-grab" />
                              {!showStopPhotos && (
                                <span className="h-5 w-5 rounded-full bg-[#005445] text-[#E5F76D] text-[10px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                                  {idx + 1}
                                </span>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="text-xs sm:text-sm font-extrabold leading-tight">
                                    {s.name}
                                  </p>
                                  <span className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-[9px] font-semibold shrink-0">
                                    {s.category}
                                  </span>
                                </div>
                                <p className="text-[10.5px] text-muted-foreground mt-0.5">
                                  {s.city}, {s.state}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6"
                                disabled={idx === 0}
                                onClick={() => moveStop(idx, -1)}
                                title="Move up"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6"
                                disabled={idx === stops.length - 1}
                                onClick={() => moveStop(idx, 1)}
                                title="Move down"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 text-destructive hover:text-destructive"
                                disabled={stops.length <= 1}
                                onClick={() =>
                                  setStops((prev) => prev.filter((item) => item.uid !== s.uid))
                                }
                                title="Remove stop"
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                            {itinerarySchedule.stopTimings[idx] && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#005445]/10 dark:bg-[#E5F76D]/15 text-[#005445] dark:text-[#E5F76D] font-bold">
                                <Clock className="h-3 w-3 shrink-0" />
                                {itinerarySchedule.stopTimings[idx].timeRangeLabel}
                              </span>
                            )}
                            {itinerarySchedule.stopTimings[idx]?.timingMatch === "ideal" && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold">
                                <CheckCircle2 className="h-3 w-3 shrink-0" />
                                Ideal time
                              </span>
                            )}
                            {itinerarySchedule.stopTimings[idx]?.timingMatch === "mismatch" && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 font-semibold">
                                <AlertTriangle className="h-3 w-3 shrink-0" />
                                Outside best time
                              </span>
                            )}
                            {itinerarySchedule.stopTimings[idx]?.suggestedPickupHHmm && (
                              <button
                                type="button"
                                onClick={() => {
                                  const targetTime =
                                    itinerarySchedule.stopTimings[idx].suggestedPickupHHmm!;
                                  const slotsForCurrent = getFilteredCabTimeSlots(
                                    travelDate,
                                    DEFAULT_CAB_TIMING_SETTINGS
                                  );
                                  let nextDate = travelDate;
                                  if (!slotsForCurrent.some((sl) => sl.value === targetTime)) {
                                    nextDate = format(
                                      addDays(new Date(`${travelDate}T00:00:00`), 1),
                                      "yyyy-MM-dd"
                                    );
                                    setTravelDate(nextDate);
                                  }
                                  setPickupTime(targetTime);
                                  onSync({
                                    departureDate: nextDate,
                                    departureTime: to12hDisplay(targetTime),
                                  });
                                }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#005445]/30 bg-background hover:bg-[#005445] hover:text-[#E5F76D] text-[#005445] dark:text-[#E5F76D] font-bold transition-colors"
                              >
                                Set {itinerarySchedule.stopTimings[idx].suggestedPickupLabel} pickup
                              </button>
                            )}
                            {s.bestTimeToVisit && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-800 dark:text-amber-300 text-[9px] leading-tight font-medium max-w-full">
                                <Sun className="h-2.5 w-2.5 shrink-0" />
                                <span className="truncate">Best: {s.bestTimeToVisit}</span>
                              </span>
                            )}
                            {s.openingTimings && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 text-[9px] leading-tight font-medium max-w-full">
                                <Clock className="h-2.5 w-2.5 shrink-0" />
                                <span className="truncate">{s.openingTimings}</span>
                              </span>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/50 text-[10.5px]">
                            <span className="text-[10px] text-muted-foreground font-mono truncate">
                              {s.lat.toFixed(4)}, {s.lng.toFixed(4)}
                            </span>
                            <div className="inline-flex items-center border rounded-lg bg-background px-1.5 py-0.5 text-[10.5px] shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setStops((prev) =>
                                    prev.map((item) =>
                                      item.uid === s.uid
                                        ? { ...item, haltHours: Math.max(0.5, item.haltHours - 0.5) }
                                        : item
                                    )
                                  )
                                }
                                className="px-1 font-bold hover:text-[#005445]"
                              >
                                -
                              </button>
                              <span className="px-1 font-semibold whitespace-nowrap">
                                Halt: {s.haltHours}h
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setStops((prev) =>
                                    prev.map((item) =>
                                      item.uid === s.uid
                                        ? { ...item, haltHours: Math.min(24, item.haltHours + 0.5) }
                                        : item
                                    )
                                  )
                                }
                                className="px-1 font-bold hover:text-[#005445]"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              };

              const isPickupOpen = openNodes["pickup-node"] ?? true;
              const isDropOpen = openNodes["drop-node"] ?? false;

              return (
                <div className="space-y-0">
                  {/* NODE 1: PICKUP CITY */}
                  <div className="flex items-stretch gap-2">
                    <div className="w-11 sm:w-14 flex flex-col justify-between shrink-0">
                      <span className="h-12" />
                      {isPickupOpen &&
                        groupedDestinationStops.leadingLocalStops.map(({ globalIdx }, i) => {
                          const leg = legs[globalIdx];
                          return (
                            <div key={`lkm-${globalIdx}`} className="flex-1 flex flex-col justify-center items-end">
                              {i > 0 && leg ? (
                                <span className="text-[10px] font-bold text-foreground tabular-nums">
                                  {leg.effectiveDistanceKm > 0 ? `${leg.effectiveDistanceKm} km` : "—"}
                                </span>
                              ) : null}
                            </div>
                          );
                        })}
                    </div>

                    <div className="w-5 flex flex-col items-center shrink-0">
                      <span className="mt-4">{renderRingDot()}</span>
                      {isPickupOpen && groupedDestinationStops.leadingLocalStops.length > 0 ? (
                        <div className="flex-1 flex flex-col items-center w-full">
                          {groupedDestinationStops.leadingLocalStops.map(({ stop }) => (
                            <div key={`ldot-${stop.uid}`} className="flex-1 flex flex-col items-center w-full">
                              <div className="flex-1 w-0 border-l-2 border-dashed border-[#005445]/50 dark:border-[#E5F76D]/50" />
                              {renderRingDot()}
                            </div>
                          ))}
                          <div className="h-4 w-0 border-l-2 border-dashed border-[#005445]/50 dark:border-[#E5F76D]/50" />
                        </div>
                      ) : stops.length > 0 ? (
                        <div
                          className={`flex-1 ${
                            isPickupOpen
                              ? "w-0 border-l-2 border-dashed border-[#005445]/50 dark:border-[#E5F76D]/50"
                              : "w-[2px] bg-[#005445]/35 dark:bg-[#E5F76D]/35"
                          }`}
                        />
                      ) : null}
                    </div>

                    <div className="flex-1 min-w-0 rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
                      <button
                        type="button"
                        onClick={() => toggleNode("pickup-node")}
                        className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-muted/25 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-xs sm:text-sm font-extrabold truncate">
                              {pickupCityLabel}
                            </p>
                            <span className="text-[10px] font-semibold text-muted-foreground px-2 py-0.5 rounded-full bg-muted">
                              Pickup
                            </span>
                            {itinerarySchedule.pickupStartDt && (
                              <span className="text-[10px] font-bold text-[#005445] dark:text-[#E5F76D] px-2 py-0.5 rounded-full bg-[#005445]/10 dark:bg-[#E5F76D]/15">
                                Departs {format(itinerarySchedule.pickupStartDt, "hh:mm a")}
                              </span>
                            )}
                          </div>
                          <p className="text-[10.5px] text-muted-foreground truncate mt-0.5">
                            {pickup.address}
                          </p>
                        </div>
                        <motion.span
                          animate={{ rotate: isPickupOpen ? 180 : 0, scale: isPickupOpen ? 1.05 : 1 }}
                          transition={{ type: "spring", stiffness: 320, damping: 24 }}
                          className="shrink-0"
                        >
                          {isPickupOpen ? (
                            <MinusCircle className="h-5 w-5 text-[#005445] dark:text-[#E5F76D]" />
                          ) : (
                            <PlusCircle className="h-5 w-5 text-muted-foreground" />
                          )}
                        </motion.span>
                      </button>

                      <AnimatePresence initial={false}>
                        {isPickupOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                            className="overflow-hidden"
                          >
                            <div className="px-3.5 pb-3 pt-2 border-t border-border/50 bg-muted/15 space-y-2 text-xs text-muted-foreground">
                              <div>
                                <span className="font-bold text-foreground">Pickup Point: </span>
                                {pickup.address}
                              </div>
                              {groupedDestinationStops.leadingLocalStops.map(({ stop, globalIdx }, i) =>
                                renderInnerPlaceCard(
                                  stop,
                                  globalIdx,
                                  globalIdx,
                                  i === groupedDestinationStops.leadingLocalStops.length - 1,
                                  false
                                )
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>

                  {/* DESTINATION ACCORDIONS */}
                  {groupedDestinationStops.groups.map((grp, gIdx) => {
                    const nodeId = `dest-${grp.key}`;
                    const isOpen = openNodes[nodeId] ?? true;
                    const firstStopIdx = grp.items[0].globalIdx;
                    const lastStopIdx = grp.items[grp.items.length - 1].globalIdx;
                    const hasNextNode =
                      gIdx < groupedDestinationStops.groups.length - 1 || returnToPickup;

                    return (
                      <div key={grp.key}>
                        {renderMidRailConnector(
                          firstStopIdx,
                          isOpen || (gIdx === 0 && isPickupOpen) ? "dashed" : "solid"
                        )}

                        <div className="flex items-stretch gap-2">
                          <div className="w-11 sm:w-14 flex flex-col shrink-0">
                            <div className="h-[58px] shrink-0" />
                            {isOpen &&
                              grp.items.map(({ globalIdx }, itemIdx) => {
                                const leg = legs[globalIdx];
                                return (
                                  <div
                                    key={`km-slot-${globalIdx}`}
                                    className="flex-1 flex flex-col justify-between items-end py-1"
                                  >
                                    {itemIdx > 0 && leg ? (
                                      <span className="text-[10px] font-bold text-foreground tabular-nums -mt-3">
                                        {leg.effectiveDistanceKm > 0
                                          ? `${leg.effectiveDistanceKm} km`
                                          : "—"}
                                      </span>
                                    ) : (
                                      <span />
                                    )}
                                    <span />
                                  </div>
                                );
                              })}
                          </div>

                          <div className="w-5 flex flex-col items-center shrink-0">
                            <span className="mt-4">{renderRingDot()}</span>
                            {isOpen ? (
                              <div className="flex-1 flex flex-col items-center w-full">
                                {grp.items.map(({ stop }) => (
                                  <div
                                    key={`rail-dot-${stop.uid}`}
                                    className="flex-1 flex flex-col items-center w-full"
                                  >
                                    <div className="flex-1 w-0 border-l-2 border-dashed border-[#005445]/50 dark:border-[#E5F76D]/50" />
                                    {renderRingDot()}
                                    <div className="flex-1 w-0 border-l-2 border-dashed border-[#005445]/50 dark:border-[#E5F76D]/50" />
                                  </div>
                                ))}
                              </div>
                            ) : hasNextNode ? (
                              <div className="flex-1 w-[2px] bg-[#005445]/35 dark:bg-[#E5F76D]/35" />
                            ) : null}
                          </div>

                          <div className="flex-1 min-w-0 rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
                            <button
                              type="button"
                              onClick={() => toggleNode(nodeId)}
                              className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-muted/25 transition-colors"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="text-xs sm:text-sm font-extrabold truncate">
                                    {grp.city}
                                  </p>
                                  <span className="text-[10px] font-semibold text-muted-foreground px-2 py-0.5 rounded-full bg-muted">
                                    {grp.items.length}{" "}
                                    {grp.items.length === 1 ? "Place" : "Places"}
                                  </span>
                                </div>
                                <p className="text-[10.5px] text-muted-foreground truncate mt-0.5">
                                  {grp.state}
                                </p>
                              </div>
                              <motion.span
                                animate={{ rotate: isOpen ? 180 : 0, scale: isOpen ? 1.05 : 1 }}
                                transition={{ type: "spring", stiffness: 320, damping: 24 }}
                                className="shrink-0"
                              >
                                {isOpen ? (
                                  <MinusCircle className="h-5 w-5 text-[#005445] dark:text-[#E5F76D]" />
                                ) : (
                                  <PlusCircle className="h-5 w-5 text-muted-foreground" />
                                )}
                              </motion.span>
                            </button>

                            <AnimatePresence initial={false}>
                              {isOpen && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: "auto", opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                                  className="overflow-hidden"
                                >
                                  <div className="px-3.5 pb-3.5 pt-2.5 border-t border-border/50 bg-muted/15 space-y-2.5">
                                    {grp.items.map(({ stop, globalIdx }, itemIdx) =>
                                      renderInnerPlaceCard(
                                        stop,
                                        globalIdx,
                                        globalIdx,
                                        itemIdx === grp.items.length - 1,
                                        false
                                      )
                                    )}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        </div>

                        {gIdx === groupedDestinationStops.groups.length - 1 &&
                          returnToPickup &&
                          renderMidRailConnector(lastStopIdx + 1, isOpen ? "dashed" : "solid")}
                      </div>
                    );
                  })}

                  {/* FINAL NODE: RETURN / DROP */}
                  {returnToPickup && stops.length > 0 && (
                    <div className="flex items-stretch gap-2">
                      <div className="w-11 sm:w-14 shrink-0" />
                      <div className="w-5 flex flex-col items-center shrink-0">
                        <span className="mt-4">{renderRingDot()}</span>
                      </div>

                      <div className="flex-1 min-w-0 rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
                        <button
                          type="button"
                          onClick={() => toggleNode("drop-node")}
                          className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-muted/25 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-xs sm:text-sm font-extrabold truncate">
                                {pickupCityLabel}
                              </p>
                              <span className="text-[10px] font-semibold text-muted-foreground px-2 py-0.5 rounded-full bg-muted">
                                Circuit Closed
                              </span>
                              {itinerarySchedule.returnArrivalDt && (
                                <span className="text-[10px] font-bold text-[#005445] dark:text-[#E5F76D] px-2 py-0.5 rounded-full bg-[#005445]/10 dark:bg-[#E5F76D]/15">
                                  Arrives {format(itinerarySchedule.returnArrivalDt, "EEE, dd MMM · hh:mm a")}
                                </span>
                              )}
                            </div>
                            <p className="text-[10.5px] text-muted-foreground truncate mt-0.5">
                              Drop at {pickup.address}
                            </p>
                          </div>
                          <motion.span
                            animate={{ rotate: isDropOpen ? 180 : 0, scale: isDropOpen ? 1.05 : 1 }}
                            transition={{ type: "spring", stiffness: 320, damping: 24 }}
                            className="shrink-0"
                          >
                            {isDropOpen ? (
                              <MinusCircle className="h-5 w-5 text-[#005445] dark:text-[#E5F76D]" />
                            ) : (
                              <PlusCircle className="h-5 w-5 text-muted-foreground" />
                            )}
                          </motion.span>
                        </button>

                        <AnimatePresence initial={false}>
                          {isDropOpen && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: "auto", opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                              className="overflow-hidden"
                            >
                              <div className="px-3.5 pb-3 pt-2 border-t border-border/50 text-xs text-muted-foreground">
                                <span className="font-bold text-foreground">Return Drop: </span>
                                {pickup.address}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Interactive Circuit Map (mounted only when Step 2 is active so MapLibre gets real bounds) */}
          <div className="bg-card border border-border rounded-2xl p-3 sm:p-4 space-y-2.5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold text-sm sm:text-base flex items-center gap-2">
                <Route className="h-4 w-4 text-[#005445] dark:text-[#E5F76D]" />
                Circuit Route Map ({stops.length} Connected Places)
              </h2>
              <Badge variant="outline" className="text-[10px] font-bold">
                {totalDistanceKm.toLocaleString("en-IN")} KM Total
              </Badge>
            </div>
            {isActiveStep ? (
              <CabCircuitMap
                points={circuitMapPoints}
                routeCoordinates={circuitRouteCoordinates}
              />
            ) : (
              <div className="h-[280px] rounded-2xl bg-muted/30 border border-border" />
            )}
          </div>

          {/* 2. Trip Highlights, Inclusions & Exclusions, Terms & Conditions */}
          <div className="bg-card border border-border rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
            <h2 className="font-bold text-base flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#005445] dark:text-[#E5F76D]" />
              2. Circuit Highlights, Inclusions &amp; Terms
            </h2>

            {(pkg.highlights?.length ?? 0) > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {pkg.highlights!.map((hl, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2 rounded-xl border border-border bg-background/60 p-2.5 text-xs"
                  >
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span className="font-medium">{hl}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3 space-y-2">
                <p className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  What&apos;s Included
                </p>
                <ul className="space-y-1.5 text-[11px] text-foreground/90">
                  {(pkg.inclusions?.length ? pkg.inclusions : DEFAULT_PACKAGE_INCLUSIONS).map((inc, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <Check className="h-3 w-3 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{inc}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-border bg-muted/25 p-3 space-y-2">
                <p className="text-xs font-extrabold text-muted-foreground flex items-center gap-1.5">
                  <XCircle className="h-3.5 w-3.5" />
                  What&apos;s Excluded
                </p>
                <ul className="space-y-1.5 text-[11px] text-muted-foreground">
                  {(pkg.exclusions?.length ? pkg.exclusions : DEFAULT_PACKAGE_EXCLUSIONS)
                    .filter((exc) => !/toll,\s*parking,\s*or state permit charges beyond/i.test(exc))
                    .map((exc, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span className="font-bold shrink-0">•</span>
                      <span>{exc}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-background/70 p-3 space-y-1.5">
              <p className="text-xs font-extrabold flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-[#005445] dark:text-[#E5F76D]" />
                Terms &amp; Conditions (Any-Day Private Circuit)
              </p>
              <p className="text-[11px] text-muted-foreground whitespace-pre-line leading-relaxed">
                {pkg.terms_conditions || DEFAULT_PACKAGE_TERMS}
              </p>
            </div>
          </div>
        </div>

        {/* Right Column: Compact Screen-Fit Sticky Fare Summary */}
        <div className="lg:col-span-5 order-1 lg:order-2 lg:sticky lg:top-20 self-start z-10">
          {selectedBreakdown && (
            <div className="rounded-[20px] bg-gradient-to-b from-[#005445] via-[#005445] to-[#003b30] p-1.5 shadow-xl lg:max-h-[calc(100vh-6.5rem)] lg:overflow-y-auto no-scrollbar">
              <div className="px-2.5 pt-0.5 pb-1 flex items-center justify-between">
                <span className="text-xs sm:text-sm font-extrabold text-white">Fare Summary</span>
                <div className="flex items-center gap-1.5">
                  <Badge className="bg-white/15 text-white border-0 text-[10px] font-semibold">
                    Round Trip
                  </Badge>
                  <Badge className="bg-[#E5F76D] text-[#005445] border-0 text-[10px] font-bold">
                    {selectedBreakdown.vehiclesRequired} × {selectedBreakdown.vehicleModel}
                  </Badge>
                </div>
              </div>

              <div className="rounded-[15px] bg-card text-foreground p-2.5 space-y-1.5">
                <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-zinc-900/60 p-2.5 space-y-2">
                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                    {BENGALURU_PICKUP_PRESETS.map((preset) => {
                      const active = pickup.address === preset.address;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setPickup({
                              address: preset.address,
                              lat: preset.lat,
                              lng: preset.lng,
                            });
                            setPickupText(preset.address);
                            onSync({
                              originCity: preset.address,
                              originCoords: { lat: preset.lat, lng: preset.lng },
                            });
                          }}
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap shrink-0 transition-colors ${
                            active
                              ? "bg-[#005445] text-[#E5F76D] border-[#005445] shadow-2xs"
                              : "bg-background hover:bg-[#E5F76D]/30 border-border text-foreground"
                          }`}
                        >
                          {preset.label.split("/")[0].replace(" (Center)", "").trim()}
                        </button>
                      );
                    })}
                  </div>

                  {/* Pickup Location */}
                  <div className="flex items-center gap-1.5">
                    <div className="flex-1 min-w-0 h-9 flex items-center [&>div]:w-full rounded-md border border-border px-2 bg-background">
                      <LocationAutocomplete
                        label=""
                        value={pickupText}
                        selectedCoords={pickup}
                        allowMapModal
                        showMap={false}
                        compact
                        placeholder="Pickup address..."
                        onQueryChange={setPickupText}
                        onChange={(loc) => {
                          setPickup(loc);
                          setPickupText(loc.address);
                          onSync({
                            originCity: loc.address,
                            originCoords: { lat: loc.lat, lng: loc.lng },
                          });
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Auto-Assigned Vehicle Tiers Preview (no manual selection needed when <= 7 pax) */}
                <div className="space-y-1.5">
                  {vehicleMode === "dynamic" && (
                    <div className="flex items-center justify-between text-[11px] px-1">
                      <span className="font-semibold text-[#005445] dark:text-[#E5F76D]">
                        Auto-assigned by joined count (up to {maxMembers || travellers} pax)
                      </span>
                      <span className="text-muted-foreground">Sedan ≤3 · MUV ≤5 · SUV ≤7</span>
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-2">
                    {vehicleComparisons.map(({ meta, breakdown }) => {
                      const active = vehicleMode === "fixed" && selectedVehicle === meta.category;
                      const fleetKey =
                        meta.category === "Sedan"
                          ? "Sedan"
                          : meta.category === "SUV"
                          ? "MUV"
                          : "SUV";
                      const fleetMeta = getCategoryModelMeta(cabFleetConfig, fleetKey);
                      const seatCount =
                        meta.category === "Sedan" ? "3" : meta.category === "SUV" ? "5" : "7";
                      return (
                        <div
                          key={meta.category}
                          className={`flex flex-col items-center justify-center py-2.5 px-1.5 rounded-2xl text-center transition-all ${
                            active || vehicleMode === "dynamic"
                              ? "bg-[#E5F76D]/25 dark:bg-[#005445]/25 border border-[#005445]/25"
                              : "bg-slate-50 dark:bg-zinc-900/50 border border-slate-200/70 dark:border-white/10"
                          }`}
                        >
                          <PackageTransparentCarImg
                            src={fleetMeta.img}
                            fallbackSrc={VEHICLE_IMAGES[meta.category]}
                            alt={fleetMeta.name || meta.displayName}
                            className="h-9 sm:h-10 w-16 sm:w-20 object-contain mb-1.5 drop-shadow-sm"
                          />
                          <span className="text-sm sm:text-[15px] font-black text-foreground leading-tight">
                            ₹{breakdown.totalFare.toLocaleString("en-IN")}
                          </span>
                          <span className="text-[11px] font-bold text-muted-foreground leading-tight mt-0.5 truncate w-full">
                            {fleetKey} · up to {seatCount} pax
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {vehicleMode === "dynamic" && (() => {
                    const effectiveMax = maxMembers || travellers || 7;
                    const sedanPerPax = Math.round((vehicleTierCosts.sedan || 0) / 3);
                    const maxTierDivisor = effectiveMax >= 6 ? 7 : effectiveMax >= 4 ? 5 : 3;
                    const maxTierTotal =
                      maxTierDivisor === 7
                        ? vehicleTierCosts.suv
                        : maxTierDivisor === 5
                          ? vehicleTierCosts.muv
                          : vehicleTierCosts.sedan;
                    const maxTierPerPax = Math.round((maxTierTotal || 0) / maxTierDivisor);
                    const minShare = Math.min(sedanPerPax, maxTierPerPax);
                    const maxShare = Math.max(sedanPerPax, maxTierPerPax);
                    return (
                      <div className="rounded-xl bg-[#005445]/5 border border-[#005445]/20 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-muted-foreground">
                          Cab Share Range ({maxTierDivisor === 7 ? "SUV ÷ 7" : maxTierDivisor === 5 ? "MUV ÷ 5" : "Sedan ÷ 3"} to Sedan ÷ 3)
                        </span>
                        <span className="font-black text-[#005445] dark:text-[#E5F76D] shrink-0">
                          ₹{minShare.toLocaleString("en-IN")} – ₹{maxShare.toLocaleString("en-IN")} / person
                        </span>
                      </div>
                    );
                  })()}
                </div>

                {selectedBreakdown.recommendExtraDay && (
                  <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                    <AlertTriangle className="h-3 w-3 shrink-0 text-amber-600" />
                    <span className="truncate">
                      Exceeds {selectedBreakdown.maxAllowedDistanceKm} km driver limit ({days}d).
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-1 text-center bg-[#005445] border border-[#003d32] rounded-xl py-1.5 px-2 text-[10.5px] shadow-xs">
                  <div>
                    <span className="text-white/80">Route </span>
                    <strong className="text-[#E5F76D] font-extrabold">{selectedBreakdown.totalDistanceKm} km</strong>
                  </div>
                  <div>
                    <span className="text-white/80">Incl. </span>
                    <strong className="text-[#E5F76D] font-extrabold">{selectedBreakdown.includedDistanceKm} km</strong>
                  </div>
                  <div>
                    <strong className="text-[#E5F76D] font-extrabold">
                      {`${days}D`}{nights > 0 ? `/${nights}N` : ""}
                    </strong>
                  </div>
                </div>

                {estimatedReturnInfo && (
                  <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-zinc-900/60 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="flex items-center gap-1.5 font-semibold text-[#005445] dark:text-[#E5F76D]">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      Est. Journey Time
                    </span>
                    <span className="font-bold text-foreground">
                      Drive {estimatedReturnInfo.driveLabel} + {estimatedReturnInfo.haltHours}h halt
                      {estimatedReturnInfo.nights > 0 ? ` + ${estimatedReturnInfo.nights}N stay` : ""}
                    </span>
                  </div>
                )}

                <div className="pt-1.5 border-t border-border flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-bold">Total Fare</p>
                      <Popover open={fareBreakdownOpen} onOpenChange={setFareBreakdownOpen}>
                        <div
                          className="inline-flex items-center"
                          onPointerEnter={(e) => {
                            if (e.pointerType === "mouse") setFareBreakdownOpen(true);
                          }}
                          onPointerLeave={(e) => {
                            if (e.pointerType === "mouse") setFareBreakdownOpen(false);
                          }}
                        >
                          <PopoverTrigger asChild>
                            <button
                              type="button"
                              onClick={() => setFareBreakdownOpen((v) => !v)}
                              aria-label="View fare breakdown"
                              title="View fare breakdown"
                              className="h-4 w-4 rounded-full bg-[#005445]/10 hover:bg-[#005445]/20 dark:bg-[#E5F76D]/15 dark:hover:bg-[#E5F76D]/25 text-[#005445] dark:text-[#E5F76D] inline-flex items-center justify-center transition-colors"
                            >
                              <Info className="h-2.5 w-2.5" />
                            </button>
                          </PopoverTrigger>
                          <PopoverContent
                            side="top"
                            align="center"
                            sideOffset={12}
                            collisionPadding={12}
                            onOpenAutoFocus={(e) => e.preventDefault()}
                            className="w-[min(86vw,320px)] rounded-2xl p-3.5 shadow-2xl border border-[#005445]/25 dark:border-[#E5F76D]/30 bg-card text-foreground z-50 space-y-2.5"
                          >
                            <PopoverArrow asChild width={26} height={13}>
                              <svg
                                width="26"
                                height="13"
                                viewBox="0 0 26 13"
                                className="block -mt-[1px] drop-shadow-[0_2px_3px_rgba(0,0,0,0.06)]"
                              >
                                <polygon points="0,0 13,12 26,0" className="fill-card" />
                                <polyline
                                  points="1,0 13,11.5 25,0"
                                  fill="none"
                                  className="stroke-[#005445]/25 dark:stroke-[#E5F76D]/30"
                                  strokeWidth="1.5"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            </PopoverArrow>
                            <div>
                              <p className="text-xs font-extrabold flex items-center gap-1.5 text-foreground">
                                <FileText className="h-3.5 w-3.5 text-[#005445] dark:text-[#E5F76D]" />
                                Fare Breakdown
                              </p>
                              <p className="text-[10.5px] text-muted-foreground mt-0.5">
                                {selectedBreakdown.vehiclesRequired} × {selectedBreakdown.vehicleModel} · {formatDurationLabel(days, nights)} · {selectedBreakdown.includedDistanceKm} km incl.
                              </p>
                            </div>

                            <div className="space-y-1 text-[11px] leading-tight border-y border-border/70 py-2">
                              <div className="flex justify-between gap-2">
                                <span className="text-muted-foreground">
                                  Cab ({selectedBreakdown.vehiclesRequired}x · {selectedBreakdown.billableBaseKm} km × ₹{selectedBreakdown.perKmRate})
                                  {selectedBreakdown.minimumDistanceKm > selectedBreakdown.totalDistanceKm
                                    ? ` · Min ${selectedBreakdown.minKmPerDay}/d`
                                    : ""}
                                </span>
                                <span className="font-semibold shrink-0">
                                  ₹{selectedBreakdown.vehicleCharges.toLocaleString("en-IN")}
                                </span>
                              </div>
                              <div className="flex justify-between gap-2">
                                <span className="text-muted-foreground">Driver Allowance ({days}d)</span>
                                <span className="font-semibold shrink-0">
                                  ₹{selectedBreakdown.driverAllowance.toLocaleString("en-IN")}
                                </span>
                              </div>
                              {selectedBreakdown.nightHalt > 0 && (
                                <div className="flex justify-between gap-2">
                                  <span className="text-muted-foreground">Night Halt ({nights}n)</span>
                                  <span className="font-semibold shrink-0">
                                    ₹{selectedBreakdown.nightHalt.toLocaleString("en-IN")}
                                  </span>
                                </div>
                              )}
                              {selectedBreakdown.pickupTimeCharge > 0 && (
                                <div className="flex justify-between gap-2">
                                  <span className="text-muted-foreground">
                                    {selectedBreakdown.pickupTimeChargeLabel || "Pickup Time Allowance"}
                                  </span>
                                  <span className="font-semibold shrink-0">
                                    ₹{selectedBreakdown.pickupTimeCharge.toLocaleString("en-IN")}
                                  </span>
                                </div>
                              )}
                              <div className="flex justify-between gap-2">
                                <span className="text-muted-foreground">Tolls, Parking &amp; State Permits Incl.</span>
                                <span className="font-semibold shrink-0">
                                  ₹{selectedBreakdown.tollsAndParkingIncluded.toLocaleString("en-IN")}
                                </span>
                              </div>
                              <div className="flex justify-between gap-2">
                                <span className="text-muted-foreground">
                                  Total Free Halt ({stops.length} × {selectedBreakdown.freeHaltHoursPerStop}h)
                                </span>
                                <span className="font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                                  {selectedBreakdown.freeHaltHoursTotal}h Incl. ({selectedBreakdown.totalHaltHours}h used)
                                </span>
                              </div>
                              {selectedBreakdown.extraHaltCharges > 0 && (
                                <div className="flex justify-between gap-2 text-amber-700 dark:text-amber-300">
                                  <span>
                                    Extra Waiting ({selectedBreakdown.extraHaltHours}h × ₹{selectedBreakdown.extraHaltHourRate})
                                  </span>
                                  <span className="font-bold shrink-0">
                                    ₹{selectedBreakdown.extraHaltCharges.toLocaleString("en-IN")}
                                  </span>
                                </div>
                              )}
                              {selectedBreakdown.extraKmCharges > 0 && (
                                <div className="flex justify-between gap-2 text-amber-700 dark:text-amber-300">
                                  <span>Extra KM ({selectedBreakdown.extraDistanceKm} km)</span>
                                  <span className="font-bold shrink-0">
                                    ₹{selectedBreakdown.extraKmCharges.toLocaleString("en-IN")}
                                  </span>
                                </div>
                              )}
                              {selectedBreakdown.customComponents.map((c) => (
                                <div key={c.key} className="flex justify-between gap-2">
                                  <span className="text-muted-foreground">{c.name}</span>
                                  <span className="font-semibold shrink-0">₹{c.amount.toLocaleString("en-IN")}</span>
                                </div>
                              ))}
                              {selectedBreakdown.platformFee > 0 && (
                                <div className="flex justify-between gap-2">
                                  <span className="text-muted-foreground">Platform Fee</span>
                                  <span className="font-semibold shrink-0">
                                    ₹{selectedBreakdown.platformFee.toLocaleString("en-IN")}
                                  </span>
                                </div>
                              )}
                              {selectedBreakdown.gstAmount > 0 && (
                                <div className="flex justify-between gap-2">
                                  <span className="text-muted-foreground">
                                    GST ({selectedBreakdown.gstPercentage}%)
                                  </span>
                                  <span className="font-semibold shrink-0">
                                    ₹{selectedBreakdown.gstAmount.toLocaleString("en-IN")}
                                  </span>
                                </div>
                              )}
                            </div>

                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <p className="text-[11px] font-bold">Total Fare</p>
                                {vehicleMode === "dynamic" ? (
                                  <p className="text-xs font-extrabold text-[#005445] dark:text-[#E5F76D]">
                                    ₹{Math.min(Math.round((vehicleTierCosts.sedan || 0) / 3), Math.round((vehicleTierCosts.suv || 0) / 7)).toLocaleString("en-IN")} – ₹{Math.max(Math.round((vehicleTierCosts.sedan || 0) / 3), Math.round((vehicleTierCosts.suv || 0) / 7)).toLocaleString("en-IN")}/pax
                                  </p>
                                ) : (
                                  <p className="text-xs font-extrabold text-[#005445] dark:text-[#E5F76D]">
                                    ₹{selectedBreakdown.perPersonFare.toLocaleString("en-IN")}/pax ({effectiveFarePax} pax)
                                  </p>
                                )}
                              </div>
                              <p className="text-base sm:text-lg font-black text-[#005445] dark:text-[#E5F76D] text-right">
                                {vehicleMode === "dynamic"
                                  ? `₹${Math.min(vehicleTierCosts.sedan || selectedBreakdown.totalFare, vehicleTierCosts.suv || selectedBreakdown.totalFare).toLocaleString("en-IN")} – ₹${Math.max(vehicleTierCosts.sedan || selectedBreakdown.totalFare, vehicleTierCosts.suv || selectedBreakdown.totalFare).toLocaleString("en-IN")}`
                                  : `₹${selectedBreakdown.totalFare.toLocaleString("en-IN")}`}
                              </p>
                            </div>
                          </PopoverContent>
                        </div>
                      </Popover>
                    </div>
                    {vehicleMode === "dynamic" ? (
                      <p className="text-xs sm:text-sm font-extrabold text-[#005445] dark:text-[#E5F76D] leading-tight mt-0.5">
                        ₹{Math.min(Math.round((vehicleTierCosts.sedan || 0) / 3), Math.round((vehicleTierCosts.suv || 0) / 7)).toLocaleString("en-IN")} – ₹{Math.max(Math.round((vehicleTierCosts.sedan || 0) / 3), Math.round((vehicleTierCosts.suv || 0) / 7)).toLocaleString("en-IN")}/pax
                        <span className="text-[11px] font-semibold text-muted-foreground ml-1">
                          (Sedan ÷ 3 to SUV ÷ 7)
                        </span>
                      </p>
                    ) : (
                      <p className="text-xs sm:text-sm font-extrabold text-[#005445] dark:text-[#E5F76D] leading-tight mt-0.5">
                        ₹{selectedBreakdown.perPersonFare.toLocaleString("en-IN")}/pax
                        <span className="text-[11px] font-semibold text-muted-foreground ml-1">
                          ({effectiveFarePax} pax)
                        </span>
                      </p>
                    )}
                  </div>
                  <p className="text-base sm:text-lg font-black text-[#005445] dark:text-[#E5F76D] text-right">
                    {vehicleMode === "dynamic"
                      ? `₹${Math.min(vehicleTierCosts.sedan || selectedBreakdown.totalFare, vehicleTierCosts.suv || selectedBreakdown.totalFare).toLocaleString("en-IN")} – ₹${Math.max(vehicleTierCosts.sedan || selectedBreakdown.totalFare, vehicleTierCosts.suv || selectedBreakdown.totalFare).toLocaleString("en-IN")}`
                      : `₹${selectedBreakdown.totalFare.toLocaleString("en-IN")}`}
                  </p>
                </div>

                <p className="text-[9.5px] text-muted-foreground bg-slate-50 dark:bg-zinc-900/60 border border-slate-200/80 dark:border-white/10 rounded-lg px-2 py-1 leading-snug flex items-center gap-1.5">
                  <ShieldCheck className="h-3 w-3 text-[#005445] shrink-0" />
                  <span className="truncate">
                    Tolls, parking &amp; state permits included up to ₹
                    {selectedBreakdown.tollsAndParkingIncluded.toLocaleString("en-IN")}; excess at actuals.
                  </span>
                </p>

                <div className="flex items-center gap-1 sm:gap-1.5 w-full min-w-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={handleCopyQuote}
                    title={copiedQuote ? "Quote Copied" : "Copy Quote"}
                    aria-label={copiedQuote ? "Quote Copied" : "Copy Quote"}
                    className="h-8 w-7 sm:w-8 rounded-full shrink-0 border-[#005445]/30 text-[#005445] dark:text-[#E5F76D]"
                  >
                    {copiedQuote ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={handleSharePackage}
                    title="Share Package"
                    aria-label="Share Package"
                    className="h-8 w-7 sm:w-8 rounded-full shrink-0 border-border text-foreground"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleWhatsAppChat}
                    title="Chat on WhatsApp"
                    aria-label="Chat on WhatsApp"
                    className="h-8 min-w-0 flex-1 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white border border-[#25D366] font-bold text-[10.5px] sm:text-[11px] px-2 sm:px-3 shadow-xs"
                  >
                    <MessageCircle className="h-3.5 w-3.5 mr-1 shrink-0" />
                    <span className="truncate">WhatsApp</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleApplyToFlock}
                    className="h-8 shrink-0 rounded-full bg-[#005445] hover:bg-[#004438] text-[#E5F76D] font-bold text-[10.5px] sm:text-[11px] px-2.5 sm:px-3 whitespace-nowrap"
                  >
                    Apply to Flock
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
