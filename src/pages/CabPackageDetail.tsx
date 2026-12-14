import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { addDays, differenceInCalendarDays, format } from "date-fns";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  FileText,
  Info,
  Loader2,
  MapPin,
  MessageCircle,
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
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Marquee from "@/components/Marquee";
import SEOHead from "@/components/SEOHead";
import CabCircuitMap, { CircuitMapPoint } from "@/components/CabCircuitMap";
import LocationAutocomplete, { LocationData } from "@/components/LocationAutocomplete";
import { DatePickerPopover } from "@/components/ui/date-picker";
import { CabTimeSlotPicker } from "@/components/ui/cab-time-picker";
import { Popover, PopoverArrow, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DEFAULT_CAB_TIMING_SETTINGS,
  getFilteredCabTimeSlots,
  getMinCabBookingDate,
} from "@/lib/cabTiming";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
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
import sedanImg from "@/assets/sedan.png";
import muvImg from "@/assets/muv.png";
import suvImg from "@/assets/suv.png";
import fallbackImg from "@/assets/destinations/bangalore.jpg";
import CabPackageSplitCover from "@/components/CabPackageSplitCover";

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

const PACKAGE_TIME_SLOTS: CabTimeSlot[] = Array.from({ length: 48 }, (_, i) => {
  const totalMins = i * 30;
  const h24 = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  const value = `${String(h24).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const ampm = h24 < 12 ? "AM" : "PM";
  const label = `${String(h12).padStart(2, "0")}:${String(mins).padStart(2, "0")} ${ampm}`;
  return { value, label };
});

export default function CabPackageDetail() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [fareBreakdownOpen, setFareBreakdownOpen] = useState(false);
  const [pkg, setPkg] = useState<CabItineraryPackage | null>(null);
  const [allDestinations, setAllDestinations] = useState<CabDestination[]>([]);
  const [fareComponents, setFareComponents] = useState<CabPackageFareComponent[]>(
    DEFAULT_FARE_COMPONENTS
  );
  const [overrides, setOverrides] = useState<CabRouteDistanceOverride[]>([]);
  const [adminHostId, setAdminHostId] = useState("");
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

  // Customizable trip state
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
    getMinCabBookingDate(DEFAULT_CAB_TIMING_SETTINGS)
  );
  const availableTimeSlots = useMemo(
    () => getFilteredCabTimeSlots(travelDate, DEFAULT_CAB_TIMING_SETTINGS),
    [travelDate]
  );
  const [pickupTime, setPickupTime] = useState<string>(() => {
    const initialDate = getMinCabBookingDate(DEFAULT_CAB_TIMING_SETTINGS);
    const slots = getFilteredCabTimeSlots(initialDate, DEFAULT_CAB_TIMING_SETTINGS);
    return slots.find((s) => s.value === "07:00")?.value || slots[0]?.value || "07:00";
  });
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
  const [days, setDays] = useState<number>(1);
  const [travellers, setTravellers] = useState<number>(4);
  const [selectedVehicle, setSelectedVehicle] = useState<PackageVehicleCategory>("Sedan");
  const [manualLegEdits, setManualLegEdits] = useState<Record<string, number | null>>({});

  // Add stop state
  const [addDestId, setAddDestId] = useState<string>("");
  const [extendDestId, setExtendDestId] = useState<string>("");
  const [addSpotOpen, setAddSpotOpen] = useState(false);
  const [extendSpotOpen, setExtendSpotOpen] = useState(false);
  const [customStopText, setCustomStopText] = useState("");

  // Calculated legs
  const [legs, setLegs] = useState<CalculatedRouteLeg[]>([]);
  const [calculatingLegs, setCalculatingLegs] = useState(false);
  const [copiedQuote, setCopiedQuote] = useState(false);
  const [openNodes, setOpenNodes] = useState<Record<string, boolean>>({
    "pickup-node": true,
  });

  const toggleNode = (key: string) =>
    setOpenNodes((prev) => ({ ...prev, [key]: !(prev[key] ?? true) }));

  const resetToOriginal = (targetPkg: CabItineraryPackage) => {
    setPickup({
      address: targetPkg.starting_location || "Bengaluru, Karnataka",
      lat: targetPkg.starting_lat || 12.9716,
      lng: targetPkg.starting_lng || 77.5946,
    });
    setPickupText(targetPkg.starting_location || "Bengaluru, Karnataka");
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
    setDays(Math.max(1, targetPkg.duration_days || 1));
    setManualLegEdits({});
  };

  useEffect(() => {
    let active = true;
    const load = () => {
      fetchCabPackageCatalog(false)
        .then((res) => {
          if (!active) return;
          setAllDestinations(res.destinations);
          setFareComponents(res.fareComponents);
          setOverrides(res.overrides);
          const found = res.packages.find((p) => p.slug === slug) ?? null;
          setPkg(found);
          if (found) {
            resetToOriginal(found);
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    load();
    window.addEventListener(CAB_PACKAGES_UPDATED_EVENT, load);

    supabase
      .from("user_roles")
      .select("user_id")
      .eq("role", "admin")
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (active && data?.user_id) setAdminHostId(data.user_id);
      });

    return () => {
      active = false;
      window.removeEventListener(CAB_PACKAGES_UPDATED_EVENT, load);
    };
  }, [slug]);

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
      toast.info(
        `Adjusted trip to ${minRequiredDays} ${
          minRequiredDays === 1 ? "day" : "days"
        } (${maxIncludedKmPerDay} km/day + 50 km buffer = ${maxDriverKmPerDay} km/day driver limit).`
      );
    }
  }, [totalDistanceKm, minRequiredDays, days, maxIncludedKmPerDay, maxDriverKmPerDay]);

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
    () => pkg?.starting_location?.split(",")[0]?.trim() || "Bengaluru",
    [pkg]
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

  const nights = useMemo(
    () => (returnToPickup ? Math.max(0, days - 1) : Math.max(0, days - 1)),
    [days, returnToPickup]
  );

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
    const overnightStayMins = Math.max(0, nights) * 10 * 60; // ~10h overnight rest per night
    const totalTripMins = totalDriveMins + totalHaltMins + overnightStayMins;
    const start = new Date(`${travelDate}T${pickupTime}:00`);
    if (Number.isNaN(start.getTime())) return null;
    let returnDt = new Date(start.getTime() + totalTripMins * 60_000);

    // Ensure multi-day packages never display a return date earlier than Day `days`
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

      // For multi-day trips, insert an overnight stay break instead of scheduling midnight sightseeing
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

  // Main destination cities active in this package (e.g. ["Mysuru"] or ["Mysuru", "Coorg", "Madikeri"])
  const activeDestinationCities = useMemo(() => {
    const citySet = new Set<string>();
    for (const s of stops) {
      if (s.city) citySet.add(s.city.trim().toLowerCase());
    }
    if (pkg) {
      for (const s of pkg.stops) {
        if (s.destination?.city) citySet.add(s.destination.city.trim().toLowerCase());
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

  // Sub-itinerary sightseeing places scoped to this package's destination(s)
  const scopedSightseeingDestinations = useMemo(() => {
    const existingNames = new Set(stops.map((s) => s.name.toLowerCase()));
    return allDestinations.filter(
      (d) =>
        activeDestinationCities.includes(d.city.trim().toLowerCase()) &&
        !existingNames.has(d.name.toLowerCase())
    );
  }, [allDestinations, activeDestinationCities, stops]);

  // Other destination cities (for extending the trip beyond the main destination)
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
          travellers,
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

  const selectedBreakdown = useMemo(
    () =>
      vehicleComparisons.find((c) => c.meta.category === selectedVehicle)?.breakdown ??
      vehicleComparisons[0]?.breakdown,
    [vehicleComparisons, selectedVehicle]
  );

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
    setAddDestId("");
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
    const shareTitle = `${pkg.name} | Xplorwing Cab Package`;
    const shareText = selectedBreakdown
      ? `${pkg.name} (${formatDurationLabel(days, nights)} · ${selectedBreakdown.totalDistanceKm} km) — ₹${selectedBreakdown.totalFare.toLocaleString("en-IN")} total (₹${selectedBreakdown.perPersonFare.toLocaleString("en-IN")}/person)`
      : pkg.name;

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: shareTitle, text: shareText, url });
        return;
      } catch (err: any) {
        if (err?.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(`${shareText}\n${url}`);
      toast.success("Package link copied! Share it with your friends.");
    } catch {
      toast.error("Could not share package link.");
    }
  };

  const handleBookPackage = () => {
    if (!pkg || !selectedBreakdown || stops.length === 0) {
      toast.error("Please ensure at least one destination stop is selected.");
      return;
    }
    if (hasUnavailableLegs || totalDistanceKm <= 0) {
      toast.error("Please enter manual distance (KM) for any route leg marked unavailable.");
      return;
    }

    const pickupAddr = pickup.address || pickupText;
    const finalStop = stops[stops.length - 1];
    const dropAddr = returnToPickup
      ? `${finalStop.name} (Return to ${pickupAddr.split(",")[0]})`
      : `${finalStop.name}, ${finalStop.state}`;
    const returnDateStr = format(
      addDays(new Date(travelDate + "T00:00:00"), Math.max(0, days - 1)),
      "yyyy-MM-dd"
    );
    const routeSummary = routePoints.map((p) => p.name).join(" → ");

    navigate("/confirm-and-pay", {
      state: {
        booking: {
          listingType: "vehicle" as const,
          listingCouponType: "cabs" as const,
          hostId: adminHostId || "00000000-0000-0000-0000-000000000000",
          listingTitle: `${pkg.name} · ${selectedBreakdown.vehiclesRequired} × ${selectedBreakdown.vehicleModel} (${selectedBreakdown.vehicleCategory})`,
          listingImage: pkg.image_url || VEHICLE_IMAGES[selectedVehicle],
          currencySymbol: "₹",
          unitLabel: formatDurationLabel(days, nights),
          unitPrice: selectedBreakdown.subtotalBeforeFees,
          quantity: 1,
          startDate: new Date(travelDate + "T00:00:00").toISOString(),
          endDate: new Date(returnDateStr + "T00:00:00").toISOString(),
          description: `${routeSummary} (${totalDistanceKm} km, ${travellers} travellers)`,
          subtotal: selectedBreakdown.subtotalBeforeFees,
          discount: 0,
          serviceFee: selectedBreakdown.platformFee + selectedBreakdown.gstAmount,
          total: selectedBreakdown.totalFare,
          bookingSource: "outstation_cab" as const,
          cabDetails: {
            booking_source: "outstation_cab",
            package_id: pkg.id,
            package_name: pkg.name,
            package_slug: pkg.slug,
            pickup_location: pickupAddr,
            drop_location: dropAddr,
            pickup_latitude: pickup.lat,
            pickup_longitude: pickup.lng,
            pickup_place_id: pickup.placeId,
            drop_latitude: finalStop.lat,
            drop_longitude: finalStop.lng,
            stops: stops.map((s) => ({
              name: s.name,
              city: s.city,
              state: s.state,
              lat: s.lat,
              lng: s.lng,
            })),
            travel_date: travelDate,
            pickup_time: pickupTime,
            return_date: returnToPickup ? returnDateStr : undefined,
            return_location: returnToPickup ? pickupAddr : undefined,
            days,
            nights,
            travellers,
            vehicles_required: selectedBreakdown.vehiclesRequired,
            cab_type: selectedVehicle,
            trip_type: returnToPickup ? "Round Trip" : "One Way",
            distance_km: totalDistanceKm,
            included_km: selectedBreakdown.includedDistanceKm,
            extra_km: selectedBreakdown.extraDistanceKm,
            fare_breakdown: selectedBreakdown,
            fare_amount: selectedBreakdown.totalFare,
            platform_fee: selectedBreakdown.platformFee,
            gst_amount: selectedBreakdown.gstAmount,
            state: finalStop.state || "Karnataka",
          },
        },
      },
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Marquee />
        <Header />
        <div className="flex-1 flex items-center justify-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-[#005445]" />
        </div>
        <Footer />
      </div>
    );
  }

  if (!pkg) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Marquee />
        <Header />
        <div className="flex-1 max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
          <h1 className="text-2xl font-bold">Cab Package Not Found</h1>
          <p className="text-sm text-muted-foreground">
            This itinerary package may have been removed or deactivated.
          </p>
          <Link to="/cab-packages">
            <Button className="rounded-full bg-[#005445] text-white">
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              Back to Explore Cab Packages
            </Button>
          </Link>
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SEOHead
        title={`${pkg.name} — Cab Package Fare Estimator | Xplorwing`}
        description={pkg.description}
        url={`/cab-packages/${pkg.slug}`}
      />
      <Marquee />
      <Header />

      {/* Top Visual Circuit Hero Banner (Option A: Clean Top Utility Bar + Minimal Bottom Overlay) */}
      <section className="pt-4 sm:pt-6 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto space-y-2.5">
          {/* Utility Bar Above Hero Image (never overlaps vertical place names) */}
          <div className="flex items-center justify-between gap-2">
            <Link
              to="/cab-packages"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#005445] dark:text-[#E5F76D] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All Cab Packages
            </Link>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                resetToOriginal(pkg);
                toast.info("Reset to original predefined itinerary.");
              }}
              className="h-7 px-3 rounded-full border-[#005445]/25 text-[#005445] dark:text-[#E5F76D] hover:bg-[#005445]/5 text-[11px] font-bold shrink-0"
            >
              <RotateCcw className="h-3 w-3 mr-1.5" />
              Reset Original Circuit
            </Button>
          </div>

          <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden shadow-xl border border-border/60 min-h-[260px] sm:min-h-[340px] lg:min-h-[420px] xl:min-h-[450px] flex flex-col justify-end bg-[#003b30] text-white">
            {/* Full-bleed interactive split destination collage */}
            <div className="absolute inset-0 z-0">
              <CabPackageSplitCover
                places={stops.map((s) => ({
                  id: s.uid,
                  name: s.name,
                  imageUrl: s.imageUrl,
                  subtitle: s.city ? `${s.city}${s.state ? `, ${s.state}` : ""}` : null,
                  bestTime: s.bestTimeToVisit || null,
                }))}
                fallbackImage={pkg.image_url || fallbackImg}
                packageName={pkg.name}
                interactive={true}
              />
            </div>

            {/* Bottom-only readability gradient so upper photography stays bright & unobstructed */}
            <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

            {/* Minimal Bottom Overlay: 1 Compact Pill + Title + 1-Line Subtitle */}
            <div className="pointer-events-none relative z-20 p-4 sm:p-6 space-y-1.5">
              <Badge className="bg-[#E5F76D] text-[#005445] border-0 text-[10px] font-bold rounded-full">
                {formatDurationLabel(days, nights)} · {stops.length} Stops · {totalDistanceKm} KM
              </Badge>
              <h1 className="font-['Public_Sans','Plus_Jakarta_Sans',sans-serif] text-xl sm:text-3xl font-extrabold tracking-tight drop-shadow-sm">
                {pkg.name}
              </h1>
              <p className="text-xs sm:text-sm text-white/90 max-w-2xl line-clamp-1 sm:line-clamp-2 drop-shadow-xs">
                {pkg.description}
              </p>
            </div>
          </div>
        </div>
      </section>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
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
                              setExtendDestId("");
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
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-bold text-base flex items-center gap-2">
                  <Navigation className="h-4 w-4 text-[#005445] dark:text-[#E5F76D] shrink-0" />
                  <span>1. Journey Circuit &amp; Distances ({totalDistanceKm.toLocaleString("en-IN")} KM)</span>
                </h2>
                <p className="text-[11px] text-muted-foreground">
                  Expand any destination to view connected places, timings &amp; road distances.
                </p>
              </div>
              <div className="flex items-center justify-end gap-1.5 flex-wrap shrink-0 ml-auto">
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

            {/* Single Unified Vertical Rail: + Solid -> - Dashed/Dotted, Mid-Segment KM, Full-Width Place Cards */}
            {(() => {
              const renderRingDot = () => (
                <span className="h-4 w-4 rounded-full bg-[#005445]/15 dark:bg-[#E5F76D]/20 border-2 border-[#005445] dark:border-[#E5F76D] flex items-center justify-center shrink-0 z-10">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#005445] dark:bg-[#E5F76D]" />
                </span>
              );

              // Renders the vertical line segment + KM centered vertically at the exact middle between two dots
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

              // Horizontal split place card (Left = Image, Right = Details) aligned flush with destination text
              const renderInnerPlaceCard = (
                s: CustomStopItem,
                idx: number,
                legIndex: number,
                _isLastInGroup: boolean,
                showLegAbove: boolean
              ) => {
                const leg = legs[legIndex];
                const freeHrs = selectedBreakdown?.freeHaltHoursPerStop ?? 2;
                const extraHrsForStop = Math.max(0, s.haltHours - freeHrs);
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
                    <div className="w-full">
                      <div className="rounded-xl border border-border/80 bg-background overflow-hidden shadow-xs flex flex-col sm:flex-row sm:h-[148px]">
                          {/* Left Side: Featured Place Image */}
                          <div className="relative w-full sm:w-36 md:w-40 h-32 sm:h-full shrink-0 bg-muted overflow-hidden">
                            <img
                              src={s.imageUrl || pkg.image_url || fallbackImg}
                              alt={s.name}
                              className="w-full h-full object-cover object-center"
                            />
                            <span className="absolute top-2 left-2 h-6 w-6 rounded-full bg-[#005445] text-[#E5F76D] text-[11px] font-extrabold flex items-center justify-center shadow">
                              {idx + 1}
                            </span>
                          </div>

                          {/* Right Side: Name, Location, Category, Best Time, Timings & Halt */}
                          <div className="flex-1 min-w-0 p-2.5 flex flex-col justify-between gap-1 overflow-hidden">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-nowrap">
                                  <p className="text-xs sm:text-sm font-extrabold leading-tight truncate">
                                    {s.name}
                                  </p>
                                  <span className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-[9px] font-semibold shrink-0">
                                    {s.category}
                                  </span>
                                </div>
                                <p className="text-[10.5px] text-muted-foreground truncate mt-0.5">
                                  {s.city}, {s.state}
                                </p>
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
                                    if (!slotsForCurrent.some((sl) => sl.value === targetTime)) {
                                      const nextDay = format(
                                        addDays(new Date(`${travelDate}T00:00:00`), 1),
                                        "yyyy-MM-dd"
                                      );
                                      setTravelDate(nextDay);
                                    }
                                    setPickupTime(targetTime);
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
                                  {extraHrsForStop > 0 ? "" : ""}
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
                  {/* NODE 1: PICKUP CITY (BENGALURU + ANY LEADING LOCAL STOPS) */}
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

                    {/* Unified Vertical Rail: Ring-Dots for Pickup & Leading Places */}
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

                  {/* DESTINATION ACCORDIONS (E.G. MYSURU, COORG, CHIKKABALLAPUR...) */}
                  {groupedDestinationStops.groups.map((grp, gIdx) => {
                    const nodeId = `dest-${grp.key}`;
                    const isOpen = openNodes[nodeId] ?? true;
                    const firstStopIdx = grp.items[0].globalIdx;
                    const lastStopIdx = grp.items[grp.items.length - 1].globalIdx;
                    const hasNextNode =
                      gIdx < groupedDestinationStops.groups.length - 1 || returnToPickup;

                    return (
                      <div key={grp.key}>
                        {/* Connector from previous node/stop to this destination */}
                        {renderMidRailConnector(
                          firstStopIdx,
                          isOpen || (gIdx === 0 && isPickupOpen) ? "dashed" : "solid"
                        )}

                        <div className="flex items-stretch gap-2">
                          {/* Left KM Column: Shows inter-place distances next to the dashed rail when expanded */}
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

                          {/* Unified Vertical Rail: Ring-Dots for Destination AND Every Place Inside */}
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

                            {/* Place Cards Seated Directly INSIDE the Destination Card */}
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

                  {/* FINAL NODE: RETURN / DROP AT BENGALURU (CIRCUIT CLOSED) */}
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

          {/* Interactive Circuit Map (Placed below Section 1, above Circuit Highlights) */}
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
            <CabCircuitMap
              points={circuitMapPoints}
              routeCoordinates={circuitRouteCoordinates}
            />
          </div>

          {/* 2. Trip Highlights, Inclusions & Exclusions, Terms & Conditions (Experience-Style) */}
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
                  {(pkg.exclusions?.length ? pkg.exclusions : DEFAULT_PACKAGE_EXCLUSIONS).map((exc, i) => (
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

        {/* Right Column: Compact Screen-Fit Sticky Fare Summary (First below hero on mobile) */}
        <div className="lg:col-span-5 order-1 lg:order-2 lg:sticky lg:top-32 self-start z-10">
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
                {/* Unified Compact Pickup, Date, Time, Days & Pax Bar */}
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
                  {/* Pickup Location (flex-1) + Fixed-Width Days */}
                  <div className="flex items-center gap-1.5">
                    <div className="flex-1 min-w-0 h-9 flex items-center [&>div]:w-full rounded-md border border-border px-2 bg-background">
                      <LocationAutocomplete
                        label=""
                        value={pickupText}
                        selectedCoords={pickup}
                        allowMapModal
                        showMap={false}
                        compact
                        placeholder="Pickup address in Bengaluru..."
                        onQueryChange={setPickupText}
                        onChange={(loc) => {
                          setPickup(loc);
                          setPickupText(loc.address);
                        }}
                      />
                    </div>
                    <div className="w-[104px] shrink-0">
                      <div className="flex items-center justify-between h-9 px-1.5 rounded-md border border-border bg-background gap-1">
                        <button
                          type="button"
                          disabled={days <= minRequiredDays}
                          onClick={() => {
                            setCustomReturnTime(null);
                            setDays((d) => Math.max(minRequiredDays, d - 1));
                          }}
                          className="h-6 w-6 rounded-full bg-[#005445]/10 hover:bg-[#005445] text-[#005445] hover:text-[#E5F76D] dark:bg-white/10 dark:text-[#E5F76D] dark:hover:bg-[#E5F76D] dark:hover:text-[#005445] flex items-center justify-center transition-colors disabled:opacity-35 shrink-0"
                          title={
                            days <= minRequiredDays
                              ? `Minimum ${minRequiredDays}D required (max ${maxDriverKmPerDay} km/day)`
                              : "Decrease days"
                          }
                          aria-label="Decrease days"
                        >
                          <Minus className="h-3.5 w-3.5 stroke-[2.5]" />
                        </button>
                        <span className="flex-1 text-center text-sm font-extrabold text-foreground tabular-nums">
                          {days}D
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setCustomReturnTime(null);
                            setDays((d) => Math.min(15, d + 1));
                          }}
                          className="h-6 w-6 rounded-full bg-[#005445]/10 hover:bg-[#005445] text-[#005445] hover:text-[#E5F76D] dark:bg-white/10 dark:text-[#E5F76D] dark:hover:bg-[#E5F76D] dark:hover:text-[#005445] flex items-center justify-center transition-colors shrink-0"
                          title="Increase days"
                          aria-label="Increase days"
                        >
                          <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Optimized Pickup Date (flex-1), Pickup Time (flex-1) & Fixed-Width Pax */}
                  <div className="flex items-end gap-1.5 pt-0.5">
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <span className="block text-[10px] font-bold text-muted-foreground leading-none">
                        Pickup Date
                      </span>
                      <DatePickerPopover
                        value={travelDate}
                        onChange={(d) => {
                          setCustomReturnTime(null);
                          setTravelDate(d);
                        }}
                        minDate={minCabBookingDateObj}
                        placeholder="Date"
                        className="h-9 text-xs sm:text-sm font-extrabold px-1.5 sm:px-2 rounded-md"
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <span className="block text-[10px] font-bold text-muted-foreground leading-none">
                        Pickup Time
                      </span>
                      <div className="h-9 px-1.5 sm:px-2 rounded-md border border-border bg-background flex items-center [&_button]:text-xs [&_button]:sm:text-sm [&_button]:font-extrabold [&_input]:text-xs [&_input]:sm:text-sm [&_input]:font-extrabold">
                        <CabTimeSlotPicker
                          value={pickupTime}
                          onChange={(t) => {
                            setCustomReturnTime(null);
                            setPickupTime(t);
                          }}
                          slots={availableTimeSlots}
                          placeholder="Time"
                          compact={true}
                        />
                      </div>
                    </div>
                    <div className="w-[104px] shrink-0 space-y-0.5">
                      <span className="block text-[10px] font-bold text-muted-foreground leading-none">
                        Pax
                      </span>
                      <div className="flex items-center justify-between h-9 px-1.5 rounded-md border border-border bg-background gap-1">
                        <button
                          type="button"
                          onClick={() => setTravellers((t) => Math.max(1, t - 1))}
                          className="h-6 w-6 rounded-full bg-[#005445]/10 hover:bg-[#005445] text-[#005445] hover:text-[#E5F76D] dark:bg-white/10 dark:text-[#E5F76D] dark:hover:bg-[#E5F76D] dark:hover:text-[#005445] flex items-center justify-center transition-colors shrink-0"
                          aria-label="Decrease passengers"
                        >
                          <Minus className="h-3.5 w-3.5 stroke-[2.5]" />
                        </button>
                        <span className="flex-1 text-center text-sm font-extrabold text-foreground tabular-nums">
                          {travellers}
                        </span>
                        <button
                          type="button"
                          onClick={() => setTravellers((t) => Math.min(25, t + 1))}
                          className="h-6 w-6 rounded-full bg-[#005445]/10 hover:bg-[#005445] text-[#005445] hover:text-[#E5F76D] dark:bg-white/10 dark:text-[#E5F76D] dark:hover:bg-[#E5F76D] dark:hover:text-[#005445] flex items-center justify-center transition-colors shrink-0"
                          aria-label="Increase passengers"
                        >
                          <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Return Pickup Date & Editable Return Time Row */}
                  {estimatedReturnInfo && (
                    <div className="grid grid-cols-12 gap-1.5 items-end pt-0.5">
                      <div className="col-span-7 space-y-0.5">
                        <span className="block text-[10px] font-bold text-muted-foreground leading-none">
                          Return Date ({days}D / {nights}N)
                        </span>
                        <DatePickerPopover
                          value={estimatedReturnInfo.returnDateStr}
                          minDate={new Date(`${travelDate}T00:00:00`)}
                          onChange={(newRetDate) => {
                            const start = new Date(`${travelDate}T00:00:00`);
                            const end = new Date(`${newRetDate}T00:00:00`);
                            if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
                              const diffDays = differenceInCalendarDays(end, start) + 1;
                              setCustomReturnTime(null);
                              setDays(Math.max(minRequiredDays, Math.min(15, diffDays)));
                            }
                          }}
                          placeholder="Return Date"
                          className="h-9 text-xs sm:text-sm font-extrabold px-2 rounded-md"
                        />
                      </div>
                      <div className="col-span-5 space-y-0.5">
                        <span className="block text-[10px] font-bold text-muted-foreground leading-none">
                          Return Time
                        </span>
                        <div className="h-9 px-2 rounded-md border border-border bg-background flex items-center [&_button]:text-xs [&_button]:sm:text-sm [&_button]:font-extrabold [&_input]:text-xs [&_input]:sm:text-sm [&_input]:font-extrabold">
                          <CabTimeSlotPicker
                            value={customReturnTime || estimatedReturnInfo.returnTime24}
                            onChange={setCustomReturnTime}
                            slots={getFilteredCabTimeSlots(
                              estimatedReturnInfo.returnDateStr,
                              DEFAULT_CAB_TIMING_SETTINGS
                            )}
                            placeholder="Return Time"
                            compact={true}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Side-by-Side Car Cards — Exact Premium Cabs Card Style */}
                <div className="grid grid-cols-3 gap-2">
                  {vehicleComparisons.map(({ meta, breakdown }) => {
                    const active = selectedVehicle === meta.category;
                    const fleetKey =
                      meta.category === "Sedan"
                        ? "Sedan"
                        : meta.category === "SUV"
                        ? "MUV"
                        : "SUV";
                    const fleetMeta = getCategoryModelMeta(cabFleetConfig, fleetKey);
                    const seatCount = fleetMeta.seats.replace(/\s*Seats?/i, "") || String(meta.seats);
                    return (
                      <button
                        key={meta.category}
                        type="button"
                        onClick={() => setSelectedVehicle(meta.category)}
                        className={`flex flex-col items-center justify-center py-2.5 px-1.5 rounded-2xl text-center transition-all ${
                          active
                            ? "bg-[#E5F76D]/35 dark:bg-[#005445]/35 ring-1 ring-[#005445]/40 shadow-sm"
                            : "bg-slate-50 hover:bg-slate-100 dark:bg-zinc-900/50 dark:hover:bg-zinc-800/70 border border-slate-200/70 dark:border-white/10"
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
                          {fleetKey} · {seatCount}-seater
                        </span>
                        {fleetMeta.colorVariants.length > 0 && (
                          <div
                            className="flex items-center justify-center gap-1 mt-1.5"
                            aria-label={`${fleetKey} available color variants`}
                          >
                            {fleetMeta.colorVariants.slice(0, 5).map((hex, idx) => (
                              <span
                                key={`${fleetKey}-color-${idx}`}
                                className="h-2.5 w-2.5 rounded-full border border-black/15 dark:border-white/25 shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                        )}
                      </button>
                    );
                  })}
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
                                <p className="text-xs font-extrabold text-[#005445] dark:text-[#E5F76D]">
                                  ₹{selectedBreakdown.perPersonFare.toLocaleString("en-IN")}/pax ({travellers} pax)
                                </p>
                              </div>
                              <p className="text-lg font-black text-[#005445] dark:text-[#E5F76D]">
                                ₹{selectedBreakdown.totalFare.toLocaleString("en-IN")}
                              </p>
                            </div>
                          </PopoverContent>
                        </div>
                      </Popover>
                    </div>
                    <p className="text-xs sm:text-sm font-extrabold text-[#005445] dark:text-[#E5F76D] leading-tight mt-0.5">
                      ₹{selectedBreakdown.perPersonFare.toLocaleString("en-IN")}/pax
                      <span className="text-[11px] font-semibold text-muted-foreground ml-1">
                        ({travellers} pax)
                      </span>
                    </p>
                  </div>
                  <p className="text-xl font-black text-[#005445] dark:text-[#E5F76D]">
                    ₹{selectedBreakdown.totalFare.toLocaleString("en-IN")}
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
                    onClick={handleBookPackage}
                    className="h-8 shrink-0 rounded-full bg-[#005445] hover:bg-[#004438] text-white font-bold text-[10.5px] sm:text-[11px] px-2.5 sm:px-3 whitespace-nowrap"
                  >
                    Book This Package
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
