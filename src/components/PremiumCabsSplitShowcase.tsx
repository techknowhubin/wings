import { ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { addDays, differenceInCalendarDays, format } from "date-fns";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpDown,
  BadgeCheck,
  Car,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  FileText,
  Headphones,
  Loader2,
  MapPin,
  MessageCircle,
  Navigation,
  Plane,
  Plus,
  Route,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { DatePickerPopover } from "@/components/ui/date-picker";
import { CabTimeSlotPicker } from "@/components/ui/cab-time-picker";
import LocationAutocomplete, { LocationData } from "@/components/LocationAutocomplete";
import CabFareBreakdownBubble, { FareBreakdownBubbleRow } from "@/components/CabFareBreakdownBubble";
import { BANGALORE_BBOX } from "@/lib/googleMaps";
import {
  CabFareSettings,
  CabGstRates,
  CabSliderServiceKey,
  DEFAULT_CAB_FARE_SETTINGS,
  DEFAULT_CAB_GST_RATES,
  DEFAULT_PREMIUM_CABS_SLIDER,
  LocalCabCategory,
  LocalPackageKey,
  OutstationCabCategory,
  OlaRouteDistance,
  PremiumCabSlideItem,
  calculateAirportFare,
  calculateLocalFare,
  calculateOutstationFare,
  computeCabDisplayGst,
  fetchCabFareSettings,
  fetchCabGstRates,
  isVehicleOneWayAllowed,
  olaRouteDistance,
} from "@/lib/olaMaps";
import { DEFAULT_AIRPORTS } from "@/lib/googleMaps";
import {
  CabTimingSettings,
  DEFAULT_CAB_TIMING_SETTINGS,
  fetchAdminHostId,
  fetchCabTimingSettings,
  getFilteredCabTimeSlots,
  getMinCabBookingDate,
} from "@/lib/cabTiming";
import { useCity } from "@/contexts/CityContext";
import { supabase } from "@/integrations/supabase/client";
import {
  CabFleetConfig,
  CAB_FLEET_UPDATED_EVENT,
  fetchCabFleetConfig,
  getCategoryModelMeta,
  readCachedCabFleetConfig,
} from "@/lib/cabFleetConfig";
import { useTransparentCarSrc } from "@/lib/transparentCarImage";

// Current homepage images for the right-side rounded slideshow
import heroXplorwing from "@/assets/hero-xplorwing.jpg";
import heroOutstationCabs1 from "@/assets/hero-outstation-cabs-1.jpg";
import heroPlaces from "@/assets/hero-places-235345345.jpg";
import airportCabsOriginalImg from "@/assets/airport-cabs.png";
import airportCabsImg from "@/assets/airport-cabs1.png";
import sedanImg from "@/assets/sedan.png";
import muvImg from "@/assets/muv.png";
import suvImg from "@/assets/suv.png";

export type ServiceTab = "airport" | "outstation" | "local" | "p2p";

interface ResolvedSlideItem extends PremiumCabSlideItem {
  src: string;
}

const FALLBACK_SLIDE_BY_ID: Record<string, string> = {
  "slide-airport": airportCabsOriginalImg,
  "slide-outstation": heroOutstationCabs1,
  "slide-local": airportCabsImg,
  "slide-p2p": heroPlaces,
  "slide-exec": heroXplorwing,
};

const FALLBACK_SLIDE_BY_SERVICE: Record<CabSliderServiceKey, string> = {
  airport: airportCabsOriginalImg,
  outstation: heroOutstationCabs1,
  local: airportCabsImg,
  p2p: heroPlaces,
};

const SERVICE_TABS: Array<{ id: ServiceTab; label: string; icon: typeof Plane }> = [
  { id: "outstation", label: "Outstation", icon: Compass },
  { id: "airport", label: "Airport", icon: Plane },
  { id: "local", label: "Local", icon: Clock },
  { id: "p2p", label: "P2P", icon: Route },
];

const VEHICLE_TIER_INFO: Record<
  OutstationCabCategory,
  { img: string; seats: string; maxPax: number }
> = {
  Sedan: { img: sedanImg, seats: "4 Pax", maxPax: 4 },
  MUV: { img: muvImg, seats: "6 Pax", maxPax: 6 },
  SUV: { img: suvImg, seats: "7 Pax", maxPax: 7 },
  "Tempo Traveller": { img: suvImg, seats: "12–17 Pax", maxPax: 17 },
  Urbania: { img: suvImg, seats: "14–16 Pax", maxPax: 16 },
};

const LOCAL_HOURLY_PKGS: Array<{ key: Exclude<LocalPackageKey, "point_to_point">; label: string }> = [
  { key: "4h_40km", label: "4h / 40km" },
  { key: "8h_80km", label: "8h / 80km" },
  { key: "12h_120km", label: "12h / 120km" },
];

const CAB_FEATURES = [
  { icon: ShieldCheck, label: "Police-Verified Chauffeurs" },
  { icon: Plane, label: "Live Flight Arrival Tracking" },
  { icon: Route, label: "Precision Road Distance Routing" },
  { icon: Sparkles, label: "2023+ Sanitized AC Vehicles" },
  { icon: MapPin, label: "Multi-Stop Intercity Support" },
  { icon: Headphones, label: "24×7 Live Dispatch Helpline" },
  { icon: Clock, label: "Flexible 4h / 8h / 12h Slabs" },
  { icon: BadgeCheck, label: "Zero Peak Surge Pricing" },
  { icon: FileText, label: "Instant GST-Ready Invoices" },
];

interface PremiumCabsSplitShowcaseProps {
  rightColumnExtra?: ReactNode;
  customSlides?: PremiumCabSlideItem[];
  rightColumnBelowSlider?: ReactNode;
  showRightFeaturesAndRules?: boolean;
  showSlideshowOnMobile?: boolean;
  stickyLeftCard?: boolean;
  cardBadgeText?: string;
  fullWidthDesktop?: boolean;
  cardOnRight?: boolean;
  preserveSlideAspectRatio?: boolean;
  customHeroSlider?: ReactNode;
  hideSlideCopy?: boolean;
  containerClassName?: string;
  modalOnly?: boolean;
  initialTab?: ServiceTab;
  initialLocalPkg?: Exclude<LocalPackageKey, "point_to_point">;
  onCloseModal?: () => void;
  layoutVariant?: "split" | "floating";
}

function TransparentCarImg({
  src,
  fallbackSrc,
  alt,
  className,
}: {
  src: string;
  fallbackSrc?: string;
  alt: string;
  className?: string;
}) {
  const { resolvedSrc, hadCorsFallback } = useTransparentCarSrc(src);
  return (
    <img
      src={resolvedSrc || src || fallbackSrc}
      alt={alt}
      loading="eager"
      onError={(e) => {
        if (src && e.currentTarget.src !== src) {
          e.currentTarget.src = src;
        } else if (fallbackSrc && e.currentTarget.src !== fallbackSrc) {
          e.currentTarget.src = fallbackSrc;
        }
      }}
      className={`${className || ""} ${hadCorsFallback ? "mix-blend-multiply dark:mix-blend-normal" : ""}`}
    />
  );
}

export default function PremiumCabsSplitShowcase({
  rightColumnExtra,
  customSlides,
  rightColumnBelowSlider,
  showRightFeaturesAndRules = true,
  showSlideshowOnMobile = false,
  stickyLeftCard = true,
  cardBadgeText = "Instant Quote",
  fullWidthDesktop = false,
  cardOnRight = false,
  preserveSlideAspectRatio = false,
  customHeroSlider,
  hideSlideCopy = false,
  containerClassName,
  modalOnly = false,
  initialTab,
  initialLocalPkg,
  onCloseModal,
  layoutVariant = "split",
}: PremiumCabsSplitShowcaseProps = {}) {
  const navigate = useNavigate();
  const tabLayoutId = useId();
  const { selectedCity: _contextCity } = useCity();
  const selectedCity = "bangalore" as const;

  const [activeTab, setActiveTab] = useState<ServiceTab>(() => {
    if (initialTab) return initialTab;
    if (typeof window !== "undefined") {
      const param = new URLSearchParams(window.location.search).get("tab");
      if (param === "airport" || param === "local" || param === "p2p" || param === "outstation") {
        return param;
      }
    }
    return "outstation";
  });
  const [slideIdx, setSlideIdx] = useState(0);
  const vehicleRowRef = useRef<HTMLDivElement>(null);

  const [cabFleetConfig, setCabFleetConfig] = useState<CabFleetConfig>(() =>
    readCachedCabFleetConfig()
  );

  const [fareSettings, setFareSettings] = useState<CabFareSettings>(
    DEFAULT_CAB_FARE_SETTINGS
  );
  const [gstRates, setGstRates] = useState<CabGstRates>(DEFAULT_CAB_GST_RATES);
  const [timingSettings, setTimingSettings] = useState<CabTimingSettings>(
    DEFAULT_CAB_TIMING_SETTINGS
  );
  const [adminHostId, setAdminHostId] = useState("");

  // Trip controls inside Left Card
  const [outstationTripType, setOutstationTripType] = useState<"round_trip" | "one_way">(
    "round_trip"
  );
  const [airportSubType, setAirportSubType] = useState<"drop" | "pickup">("drop");
  const [airportCode, setAirportCode] = useState<string>("BLR");
  const [localPkg, setLocalPkg] = useState<Exclude<LocalPackageKey, "point_to_point">>(
    initialLocalPkg || "8h_80km"
  );
  const [selectedCategory, setSelectedCategory] =
    useState<OutstationCabCategory>("Sedan");

  const minDate = useMemo(() => getMinCabBookingDate(timingSettings), [timingSettings]);
  const [travelDate, setTravelDate] = useState<string>(
    format(addDays(new Date(), 1), "yyyy-MM-dd")
  );
  const [returnDate, setReturnDate] = useState<string>(
    format(addDays(new Date(), 1), "yyyy-MM-dd")
  );
  const [pickupTime, setPickupTime] = useState<string>("08:00");
  const [returnTime, setReturnTime] = useState<string>("17:00");

  // Locations & Stops
  const [pickup, setPickup] = useState<LocationData | null>(null);
  const [drop, setDrop] = useState<LocationData | null>(null);
  const [pickupText, setPickupText] = useState("");
  const [dropText, setDropText] = useState("");
  const [stops, setStops] = useState<
    Array<{ id: string; text: string; data: LocationData | null }>
  >([]);

  const [routeInfo, setRouteInfo] = useState<OlaRouteDistance | null>(null);
  const [calculatingRoute, setCalculatingRoute] = useState(false);

  const sliderCfg = fareSettings.premium_cabs_slider ?? DEFAULT_PREMIUM_CABS_SLIDER;

  const activeSlides = useMemo<ResolvedSlideItem[]>(() => {
    const source =
      customSlides && customSlides.length > 0
        ? customSlides.filter((s) => s.enabled !== false)
        : (() => {
            const enabled = (sliderCfg.slides ?? []).filter((s) => s.enabled !== false);
            return enabled.length > 0 ? enabled : DEFAULT_PREMIUM_CABS_SLIDER.slides;
          })();
    return source.map((s) => ({
      ...s,
      src:
        s.imageUrl?.trim() ||
        FALLBACK_SLIDE_BY_ID[s.id] ||
        FALLBACK_SLIDE_BY_SERVICE[s.service] ||
        airportCabsOriginalImg,
    }));
  }, [customSlides, sliderCfg.slides]);

  // Auto-advance desktop slideshow using configured interval
  useEffect(() => {
    if (!sliderCfg.autoplay_enabled || activeSlides.length <= 1) return;
    const ms = Math.max(2000, Math.round((sliderCfg.autoplay_interval_sec || 5.5) * 1000));
    const id = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % activeSlides.length);
    }, ms);
    return () => window.clearInterval(id);
  }, [sliderCfg.autoplay_enabled, sliderCfg.autoplay_interval_sec, activeSlides.length]);

  useEffect(() => {
    if (slideIdx >= activeSlides.length) {
      setSlideIdx(0);
    }
  }, [slideIdx, activeSlides.length]);

  useEffect(() => {
    setAirportCode("BLR");
  }, [selectedCity]);

  useEffect(() => {
    let mounted = true;
    fetchCabFleetConfig().then(({ config }) => {
      if (mounted) setCabFleetConfig(config);
    });
    const onFleetUpdate = (e: Event) => {
      const detail = (e as CustomEvent<CabFleetConfig>).detail;
      if (detail) setCabFleetConfig(detail);
    };
    window.addEventListener(CAB_FLEET_UPDATED_EVENT, onFleetUpdate);
    return () => {
      mounted = false;
      window.removeEventListener(CAB_FLEET_UPDATED_EVENT, onFleetUpdate);
    };
  }, []);

  const visibleServiceTabs = useMemo(() => {
    const bc = cabFleetConfig.bookingCard;
    return SERVICE_TABS.filter((t) => {
      if (t.id === "p2p") return bc.enableP2P;
      if (t.id === "airport") return bc.enableAirportTransfer;
      return true;
    });
  }, [cabFleetConfig]);

  const visibleLocalPackages = useMemo(() => {
    const bc = cabFleetConfig.bookingCard;
    return LOCAL_HOURLY_PKGS.filter((pkg) => {
      if (pkg.key === "4h_40km") return bc.enableLocal4h;
      if (pkg.key === "8h_80km") return bc.enableLocal8h;
      if (pkg.key === "12h_120km") return bc.enableLocal12h;
      return true;
    });
  }, [cabFleetConfig]);

  useEffect(() => {
    if (
      visibleServiceTabs.length > 0 &&
      !visibleServiceTabs.some((t) => t.id === activeTab)
    ) {
      setActiveTab(visibleServiceTabs[0].id);
    }
  }, [visibleServiceTabs, activeTab]);

  useEffect(() => {
    if (
      visibleLocalPackages.length > 0 &&
      !visibleLocalPackages.some((p) => p.key === localPkg)
    ) {
      setLocalPkg(visibleLocalPackages[0].key);
    }
  }, [visibleLocalPackages, localPkg]);

  useEffect(() => {
    let mounted = true;
    fetchCabFareSettings().then((s) => {
      if (mounted) setFareSettings(s);
    });
    fetchCabGstRates().then((g) => {
      if (mounted) setGstRates(g);
    });

    fetchCabTimingSettings().then((s) => {
      if (mounted) setTimingSettings(s);
    });

    fetchAdminHostId().then((id) => {
      if (mounted && id) setAdminHostId(id);
    });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    setTravelDate((prev) => (prev < minDate ? minDate : prev));
    setReturnDate((prev) => (prev < minDate ? minDate : prev));
  }, [minDate]);

  useEffect(() => {
    if (!fareSettings.outstation_one_way_enabled && outstationTripType === "one_way") {
      setOutstationTripType("round_trip");
    }
  }, [fareSettings.outstation_one_way_enabled, outstationTripType]);

  // Reset non-outstation category safely if group van selected and tab changes
  useEffect(() => {
    if (
      activeTab !== "outstation" &&
      selectedCategory !== "Sedan" &&
      selectedCategory !== "MUV" &&
      selectedCategory !== "SUV"
    ) {
      setSelectedCategory("Sedan");
    }
  }, [activeTab, selectedCategory]);

  const timeSlots = useMemo(
    () => getFilteredCabTimeSlots(travelDate, timingSettings),
    [travelDate, timingSettings]
  );
  const returnTimeSlots = useMemo(
    () => getFilteredCabTimeSlots(returnDate, timingSettings),
    [returnDate, timingSettings]
  );

  useEffect(() => {
    if (timeSlots.length > 0 && !timeSlots.some((s) => s.value === pickupTime)) {
      setPickupTime(timeSlots[0].value);
    }
  }, [timeSlots, pickupTime]);

  useEffect(() => {
    if (returnTimeSlots.length > 0 && !returnTimeSlots.some((s) => s.value === returnTime)) {
      setReturnTime(returnTimeSlots[0].value);
    }
  }, [returnTimeSlots, returnTime]);

  const selectedAirport = useMemo(
    () =>
      DEFAULT_AIRPORTS.find((a) => a.code === airportCode) ?? DEFAULT_AIRPORTS[0],
    [airportCode]
  );

  const resolvedOrigin = useMemo<LocationData | null>(() => {
    if (activeTab === "airport" && airportSubType === "pickup") {
      return {
        address: selectedAirport.name,
        lat: selectedAirport.latitude,
        lng: selectedAirport.longitude,
        placeId: selectedAirport.place_id,
      };
    }
    return pickup;
  }, [activeTab, airportSubType, selectedAirport, pickup]);

  const resolvedDestination = useMemo<LocationData | null>(() => {
    if (activeTab === "airport" && airportSubType === "drop") {
      return {
        address: selectedAirport.name,
        lat: selectedAirport.latitude,
        lng: selectedAirport.longitude,
        placeId: selectedAirport.place_id,
      };
    }
    return drop;
  }, [activeTab, airportSubType, selectedAirport, drop]);

  const resolvedWaypoints = useMemo(
    () =>
      activeTab === "outstation"
        ? stops
            .map((s) => s.data)
            .filter((d): d is LocationData => Boolean(d))
            .map((d) => ({ lat: d.lat, lng: d.lng, address: d.address }))
        : [],
    [activeTab, stops]
  );

  const routeCacheRef = useRef<Map<string, OlaRouteDistance>>(new Map());
  const lastRouteKeyRef = useRef<string>("");

  const routeKey = useMemo(() => {
    if (!resolvedOrigin || !resolvedDestination) return "";
    const wpKey = resolvedWaypoints
      .map((w) => `${w.lat.toFixed(5)},${w.lng.toFixed(5)}`)
      .join(";");
    return `${resolvedOrigin.lat.toFixed(5)},${resolvedOrigin.lng.toFixed(5)}->${resolvedDestination.lat.toFixed(5)},${resolvedDestination.lng.toFixed(5)}|${wpKey}`;
  }, [resolvedOrigin, resolvedDestination, resolvedWaypoints]);

  // Automatic Ola Maps distance matrix calculation (debounced + cached by coordinates)
  useEffect(() => {
    if (!routeKey || !resolvedOrigin || !resolvedDestination) {
      if (lastRouteKeyRef.current !== "") {
        lastRouteKeyRef.current = "";
        setRouteInfo(null);
      }
      setCalculatingRoute(false);
      return;
    }

    const cached = routeCacheRef.current.get(routeKey);
    if (cached) {
      if (lastRouteKeyRef.current !== routeKey) {
        lastRouteKeyRef.current = routeKey;
        setRouteInfo(cached);
      }
      setCalculatingRoute(false);
      return;
    }

    if (lastRouteKeyRef.current === routeKey) {
      setCalculatingRoute(false);
      return;
    }

    let active = true;
    const originSnapshot = { lat: resolvedOrigin.lat, lng: resolvedOrigin.lng };
    const destSnapshot = { lat: resolvedDestination.lat, lng: resolvedDestination.lng };
    const wpSnapshot = resolvedWaypoints.map((w) => ({ lat: w.lat, lng: w.lng }));

    const timer = window.setTimeout(() => {
      if (!active) return;
      setCalculatingRoute(true);
      olaRouteDistance(originSnapshot, destSnapshot, wpSnapshot)
        .then((res) => {
          if (!active) return;
          lastRouteKeyRef.current = routeKey;
          routeCacheRef.current.set(routeKey, res);
          setRouteInfo(res);
        })
        .catch(() => {
          if (active) setRouteInfo(null);
        })
        .finally(() => {
          if (active) setCalculatingRoute(false);
        });
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
    // routeKey encodes exact origin, destination, and waypoint coordinates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);

  const selectService = (tab: ServiceTab) => {
    setActiveTab(tab);
    if (tab === "outstation" && pickup) {
      const inBangalore =
        pickup.lat >= BANGALORE_BBOX.latMin &&
        pickup.lat <= BANGALORE_BBOX.latMax &&
        pickup.lng >= BANGALORE_BBOX.lngMin &&
        pickup.lng <= BANGALORE_BBOX.lngMax;
      if (!inBangalore) {
        setPickup(null);
        setPickupText("");
      }
    }
  };

  const effectiveOutstationTripType: "one_way" | "round_trip" =
    fareSettings.outstation_one_way_enabled ? outstationTripType : "round_trip";

  // Standard baseline preview: 125 km one-way (2 x 125 = 250 km round trip), or 150 km one-way
  const standardRoundTripKm = Math.max(100, fareSettings.min_outstation_round_trip_km || 250);
  const standardOneWayKm = Math.max(100, fareSettings.min_outstation_one_way_km || 150);
  const defaultOutstationOneWayKm =
    effectiveOutstationTripType === "one_way"
      ? standardOneWayKm
      : Math.round(standardRoundTripKm / 2);

  // Per-day outstation limit (400 km/day) + hard max trip caps (5d Round Trip, 2d One-Way)
  const MAX_OUTSTATION_KM_PER_DAY = 400;
  const hardMaxDays = effectiveOutstationTripType === "round_trip" ? 5 : 2;
  const activeOutstationOneWayKm = routeInfo?.distanceKm ?? defaultOutstationOneWayKm;
  const totalOutstationTripKm =
    effectiveOutstationTripType === "round_trip"
      ? activeOutstationOneWayKm * 2
      : activeOutstationOneWayKm;
  const minRequiredDays =
    activeTab === "outstation"
      ? Math.min(hardMaxDays, Math.max(1, Math.ceil(totalOutstationTripKm / MAX_OUTSTATION_KM_PER_DAY)))
      : 1;

  const minReturnDate = useMemo(() => {
    const base = travelDate || minDate;
    return format(
      addDays(new Date(base + "T00:00:00"), Math.max(0, minRequiredDays - 1)),
      "yyyy-MM-dd"
    );
  }, [travelDate, minDate, minRequiredDays]);

  const maxReturnDate = useMemo(() => {
    const base = travelDate || minDate;
    return format(
      addDays(new Date(base + "T00:00:00"), Math.max(0, hardMaxDays - 1)),
      "yyyy-MM-dd"
    );
  }, [travelDate, minDate, hardMaxDays]);

  useEffect(() => {
    if (activeTab === "outstation" && effectiveOutstationTripType === "round_trip") {
      if (returnDate < minReturnDate) {
        setReturnDate(minReturnDate);
      } else if (returnDate > maxReturnDate) {
        setReturnDate(maxReturnDate);
      }
    }
  }, [activeTab, effectiveOutstationTripType, minReturnDate, maxReturnDate, returnDate]);

  const tripDays = useMemo(() => {
    if (activeTab !== "outstation") return 1;
    if (effectiveOutstationTripType === "one_way") return minRequiredDays;
    if (!travelDate || !returnDate) return minRequiredDays;
    const diff = differenceInCalendarDays(
      new Date(returnDate + "T00:00:00"),
      new Date(travelDate + "T00:00:00")
    );
    return Math.min(hardMaxDays, Math.max(minRequiredDays, diff + 1));
  }, [activeTab, effectiveOutstationTripType, travelDate, returnDate, minRequiredDays, hardMaxDays]);

  const localCat: LocalCabCategory =
    selectedCategory === "Sedan" ||
    selectedCategory === "MUV" ||
    selectedCategory === "SUV"
      ? selectedCategory
      : "Sedan";

  const outstationBreakdown = useMemo(
    () =>
      calculateOutstationFare({
        oneWayDistanceKm: routeInfo?.distanceKm ?? defaultOutstationOneWayKm,
        tripType: effectiveOutstationTripType,
        days: tripDays,
        pickupTime,
        travelDate,
        returnDate,
        returnTime,
        oneWayDurationMins: routeInfo?.durationMins,
        category: selectedCategory,
        settings: fareSettings,
      }),
    [
      routeInfo?.distanceKm,
      routeInfo?.durationMins,
      defaultOutstationOneWayKm,
      effectiveOutstationTripType,
      tripDays,
      pickupTime,
      travelDate,
      returnDate,
      returnTime,
      selectedCategory,
      fareSettings,
    ]
  );

  const localHourlyBreakdown = useMemo(
    () =>
      calculateLocalFare({
        category: localCat,
        packageKey: localPkg,
        distanceKm: routeInfo?.distanceKm ?? 0,
        pickupTime,
        settings: fareSettings,
      }),
    [localCat, localPkg, routeInfo?.distanceKm, pickupTime, fareSettings]
  );

  const p2pBreakdown = useMemo(
    () =>
      calculateLocalFare({
        category: localCat,
        packageKey: "point_to_point",
        distanceKm: routeInfo?.distanceKm ?? 0,
        pickupTime,
        settings: fareSettings,
      }),
    [localCat, routeInfo?.distanceKm, pickupTime, fareSettings]
  );

  const airportBreakdown = useMemo(
    () =>
      calculateAirportFare({
        category: localCat,
        tripSubType: airportSubType,
        distanceKm: routeInfo?.distanceKm ?? 0,
        pickupTime,
        settings: fareSettings,
      }),
    [localCat, airportSubType, routeInfo?.distanceKm, pickupTime, fareSettings]
  );

  const activeFareInfo = useMemo(() => {
    if (activeTab === "airport") {
      return {
        labelLine1: `Base Transfer (${airportBreakdown.includedKm} km)`,
        val1: airportBreakdown.baseFare,
        extraLabel:
          airportBreakdown.extraKmCharge > 0
            ? `Extra ${airportBreakdown.extraDistanceKm} km`
            : null,
        extraVal: airportBreakdown.extraKmCharge,
        secondaryLabel:
          airportBreakdown.parkingCharge > 0 ? "Airport Pickup Parking" : null,
        secondaryVal: airportBreakdown.parkingCharge,
        nightCharge: airportBreakdown.nightCharge,
        platformFee: airportBreakdown.platformFee,
        subtotal: airportBreakdown.totalFare,
        grandTotal: airportBreakdown.grandTotal,
        discountAmount: 0,
        needsRoute: !routeInfo,
      };
    }
    if (activeTab === "outstation") {
      return {
        labelLine1:
          outstationBreakdown.unusedKmDiscount > 0
            ? `${Math.round(outstationBreakdown.actualTripKm)} km Trip`
            : `${outstationBreakdown.effectiveBillableKm} km × ₹${outstationBreakdown.perKmRate}`,
        val1: outstationBreakdown.distanceCharge,
        extraLabel: `Driver Bata (${outstationBreakdown.days}d)`,
        extraVal: outstationBreakdown.driverBataTotal,
        secondaryLabel:
          outstationBreakdown.extraHourCharge > 0
            ? `Extra (${outstationBreakdown.extraHours}h)`
            : null,
        secondaryVal: outstationBreakdown.extraHourCharge,
        nightCharge: outstationBreakdown.nightCharge,
        platformFee: outstationBreakdown.platformFee,
        subtotal: outstationBreakdown.totalFare,
        grandTotal: outstationBreakdown.grandTotal,
        discountAmount:
          outstationBreakdown.unusedKmDiscount + outstationBreakdown.rateDiscountSavings,
        needsRoute: !routeInfo,
      };
    }
    if (activeTab === "local") {
      return {
        labelLine1: localHourlyBreakdown.label,
        val1: localHourlyBreakdown.baseFare,
        extraLabel: null,
        extraVal: 0,
        secondaryLabel: null,
        secondaryVal: 0,
        nightCharge: localHourlyBreakdown.nightCharge,
        platformFee: localHourlyBreakdown.platformFee,
        subtotal: localHourlyBreakdown.totalFare,
        grandTotal: localHourlyBreakdown.grandTotal,
        discountAmount: 0,
        needsRoute: false,
      };
    }
    // P2P
    return {
      labelLine1: p2pBreakdown.label,
      val1: p2pBreakdown.baseFare,
      extraLabel:
        p2pBreakdown.extraKmCharge > 0
          ? `Extra ${p2pBreakdown.extraDistanceKm} km`
          : null,
      extraVal: p2pBreakdown.extraKmCharge,
      secondaryLabel: null,
      secondaryVal: 0,
      nightCharge: p2pBreakdown.nightCharge,
      platformFee: p2pBreakdown.platformFee,
      subtotal: p2pBreakdown.totalFare,
      grandTotal: p2pBreakdown.grandTotal,
      discountAmount: 0,
      needsRoute: !routeInfo,
    };
  }, [
    activeTab,
    airportBreakdown,
    outstationBreakdown,
    localHourlyBreakdown,
    p2pBreakdown,
    routeInfo,
  ]);

  const activeGstRule =
    activeTab === "outstation" ? gstRates.outstation_cabs : gstRates.airport_cabs;
  const activeDisplayGst = computeCabDisplayGst(
    activeFareInfo.grandTotal,
    activeGstRule
  );
  const displayGrandTotal = activeFareInfo.grandTotal + activeDisplayGst;

  const canCheckout = useMemo(() => {
    if (!travelDate) return false;
    if (activeTab === "local") return Boolean(pickup);
    if (activeTab === "outstation") {
      return Boolean(
        pickup &&
          drop &&
          routeInfo &&
          (effectiveOutstationTripType === "round_trip" ||
            outstationBreakdown.oneWayAllowed)
      );
    }
    return Boolean(resolvedOrigin && resolvedDestination && routeInfo);
  }, [
    travelDate,
    activeTab,
    pickup,
    drop,
    routeInfo,
    effectiveOutstationTripType,
    outstationBreakdown.oneWayAllowed,
    resolvedOrigin,
    resolvedDestination,
  ]);

  const handleProceedCheckout = () => {
    if (!canCheckout) {
      toast.error(
        activeTab === "local"
          ? "Please select a Pickup Location first."
          : "Please select your Pickup & Drop locations first."
      );
      return;
    }

    const catImg =
      selectedCategory === "Sedan"
        ? sedanImg
        : selectedCategory === "MUV"
        ? muvImg
        : suvImg;
    const stateStr =
      activeTab === "outstation" || selectedCity === "bangalore" ? "Karnataka" : "Telangana";

    if (activeTab === "airport" && resolvedOrigin && resolvedDestination) {
      navigate("/confirm-and-pay", {
        state: {
          booking: {
            listingType: "vehicle" as const,
            listingCouponType: "cabs" as const,
            hostId: adminHostId || "00000000-0000-0000-0000-000000000000",
            listingTitle: `${
              airportSubType === "pickup" ? "Airport Pickup" : "Airport Drop"
            } - ${localCat}`,
            listingImage: catImg,
            currencySymbol: "₹",
            unitLabel: "Trip",
            unitPrice: activeFareInfo.subtotal,
            quantity: 1,
            startDate: new Date(travelDate + "T00:00:00").toISOString(),
            endDate: new Date(travelDate + "T00:00:00").toISOString(),
            description: `${resolvedOrigin.address} to ${resolvedDestination.address} • ${routeInfo?.distanceKm ?? 0} km`,
            subtotal: activeFareInfo.subtotal,
            discount: 0,
            serviceFee: activeFareInfo.platformFee,
            total: activeFareInfo.grandTotal,
            bookingSource: "airport_transfer" as const,
            cabDetails: {
              booking_source: "airport_transfer",
              trip_type: airportSubType,
              pickup_location: resolvedOrigin.address,
              drop_location: resolvedDestination.address,
              pickup_latitude: resolvedOrigin.lat,
              pickup_longitude: resolvedOrigin.lng,
              pickup_place_id: resolvedOrigin.placeId,
              drop_latitude: resolvedDestination.lat,
              drop_longitude: resolvedDestination.lng,
              drop_place_id: resolvedDestination.placeId,
              travel_date: travelDate,
              pickup_time: pickupTime,
              cab_type: localCat,
              fare_amount: activeFareInfo.grandTotal,
              parking_charge: airportBreakdown.parkingCharge,
              platform_fee: activeFareInfo.platformFee,
              state: stateStr,
              distance_km: routeInfo?.distanceKm ?? 0,
            },
          },
        },
      });
      return;
    }

    if (activeTab === "outstation" && pickup && drop) {
      const stopsText =
        resolvedWaypoints.length > 0
          ? ` via ${resolvedWaypoints.map((w) => w.address).join(" -> ")}`
          : "";
      navigate("/confirm-and-pay", {
        state: {
          booking: {
            listingType: "vehicle" as const,
            listingCouponType: "cabs" as const,
            hostId: adminHostId || "00000000-0000-0000-0000-000000000000",
            listingTitle: `Outstation Cab - ${selectedCategory} (${
              effectiveOutstationTripType === "round_trip" ? "Round Trip" : "One Way"
            })`,
            listingImage: catImg,
            currencySymbol: "₹",
            unitLabel: "Trip",
            unitPrice: activeFareInfo.subtotal,
            quantity: 1,
            startDate: new Date(travelDate + "T00:00:00").toISOString(),
            endDate: new Date(
              (effectiveOutstationTripType === "round_trip" ? returnDate : travelDate) +
                "T00:00:00"
            ).toISOString(),
            description: `${pickup.address}${stopsText} to ${drop.address} • ${routeInfo?.distanceKm ?? 0} km`,
            subtotal: activeFareInfo.subtotal,
            discount: 0,
            serviceFee: activeFareInfo.platformFee,
            total: activeFareInfo.grandTotal,
            bookingSource: "outstation_cab" as const,
            cabDetails: {
              booking_source: "outstation_cab",
              pickup_location: pickup.address,
              drop_location: drop.address,
              stops: resolvedWaypoints.map((w) => w.address),
              pickup_latitude: pickup.lat,
              pickup_longitude: pickup.lng,
              pickup_place_id: pickup.placeId,
              drop_latitude: drop.lat,
              drop_longitude: drop.lng,
              drop_place_id: drop.placeId,
              travel_date: travelDate,
              pickup_time: pickupTime,
              return_date:
                effectiveOutstationTripType === "round_trip" ? returnDate : undefined,
              return_time:
                effectiveOutstationTripType === "round_trip" ? returnTime : undefined,
              return_location:
                effectiveOutstationTripType === "round_trip" ? pickup.address : undefined,
              cab_type: selectedCategory,
              fare_amount: activeFareInfo.grandTotal,
              platform_fee: activeFareInfo.platformFee,
              state: stateStr,
              distance_km: outstationBreakdown.effectiveBillableKm,
            },
          },
        },
      });
      return;
    }

    if (pickup) {
      const isHourly = activeTab === "local";
      const src =
        isHourly && localPkg === "4h_40km"
          ? "local_4hrs"
          : isHourly && localPkg === "8h_80km"
          ? "local_8hrs"
          : "local_cab";
      navigate("/confirm-and-pay", {
        state: {
          booking: {
            listingType: "vehicle" as const,
            listingCouponType: "cabs" as const,
            hostId: adminHostId || "00000000-0000-0000-0000-000000000000",
            listingTitle: `${isHourly ? localHourlyBreakdown.label : "Point-to-Point"} - ${localCat}`,
            listingImage: catImg,
            currencySymbol: "₹",
            unitLabel: "Trip",
            unitPrice: activeFareInfo.subtotal,
            quantity: 1,
            startDate: new Date(travelDate + "T00:00:00").toISOString(),
            endDate: new Date(travelDate + "T00:00:00").toISOString(),
            description: `${pickup.address}${drop ? ` to ${drop.address}` : ""}`,
            subtotal: activeFareInfo.subtotal,
            discount: 0,
            serviceFee: activeFareInfo.platformFee,
            total: activeFareInfo.grandTotal,
            bookingSource: src as "local_4hrs" | "local_8hrs",
            cabDetails: {
              booking_source: src,
              pickup_location: pickup.address,
              drop_location: drop?.address || pickup.address,
              pickup_latitude: pickup.lat,
              pickup_longitude: pickup.lng,
              pickup_place_id: pickup.placeId,
              drop_latitude: drop?.lat ?? pickup.lat,
              drop_longitude: drop?.lng ?? pickup.lng,
              drop_place_id: drop?.placeId,
              travel_date: travelDate,
              pickup_time: pickupTime,
              cab_type: localCat,
              fare_amount: activeFareInfo.grandTotal,
              platform_fee: activeFareInfo.platformFee,
              state: stateStr,
              distance_km: routeInfo?.distanceKm ?? 0,
            },
          },
        },
      });
    }
  };

  const isFleetCategoryEnabled = (cat: OutstationCabCategory) => {
    const modelsForCat = (cabFleetConfig?.models || []).filter((m) => m.category === cat);
    if (modelsForCat.length === 0) return false;
    return modelsForCat.some((m) => m.active);
  };

  const visibleCoreCategories = useMemo(() => {
    const enabled = (["Sedan", "MUV", "SUV"] as const).filter((c) => {
      const modelsForCat = (cabFleetConfig?.models || []).filter((m) => m.category === c);
      if (modelsForCat.length === 0) return true;
      return modelsForCat.some((m) => m.active);
    });
    return enabled.length > 0 ? enabled : (["Sedan", "MUV", "SUV"] as const);
  }, [cabFleetConfig]);

  const visibleLargeCategories = useMemo(
    () => (["Tempo Traveller", "Urbania"] as const).filter(isFleetCategoryEnabled),
    [cabFleetConfig]
  );

  useEffect(() => {
    const allEnabled: OutstationCabCategory[] = [...visibleCoreCategories, ...visibleLargeCategories];
    if (!allEnabled.includes(selectedCategory)) {
      setSelectedCategory(visibleCoreCategories[0] || "Sedan");
    }
  }, [visibleCoreCategories, visibleLargeCategories, selectedCategory]);

  const handleBookWhatsApp = () => {
    const gstPct =
      activeTab === "airport"
        ? gstRates.airport_cabs
        : activeTab === "local" || activeTab === "p2p"
        ? gstRates.local_cabs
        : gstRates.outstation_cabs;
    const totalWithGst =
      activeFareInfo.grandTotal + computeCabDisplayGst(activeFareInfo.grandTotal, gstPct);

    const serviceLabel =
      activeTab === "airport"
        ? `Airport ${airportSubType === "pickup" ? "Pickup" : "Drop"}`
        : activeTab === "outstation"
        ? `Outstation (${effectiveOutstationTripType === "round_trip" ? "Round Trip" : "One Way"})`
        : activeTab === "local"
        ? `Local Hourly (${localHourlyBreakdown.label})`
        : "Point-to-Point Transfer";

    const lines = [
      `*XPLORWING CAB QUOTE*`,
      ``,
      `Service: ${serviceLabel}`,
      `Cab Class: ${activeTab === "outstation" ? selectedCategory : localCat}`,
      resolvedOrigin ? `Pickup: ${resolvedOrigin.address}` : "",
      ...(resolvedWaypoints.length > 0
        ? resolvedWaypoints.map((w, i) => `Stop ${i + 1}: ${w.address}`)
        : []),
      resolvedDestination ? `Drop: ${resolvedDestination.address}` : "",
      routeInfo ? `Distance: ${routeInfo.distanceKm} km (~${routeInfo.durationMins} mins)` : "",
      `Date & Time: ${travelDate} at ${pickupTime}`,
      activeTab === "outstation" && effectiveOutstationTripType === "round_trip"
        ? `Return: ${returnDate} at ${returnTime} (${tripDays} day${tripDays > 1 ? "s" : ""})${
            resolvedOrigin ? ` · Back to ${resolvedOrigin.address}` : ""
          }`
        : "",
      ``,
      `*Total Estimated Fare: ₹${totalWithGst.toLocaleString("en-IN")}* (incl. GST)`,
      activeTab === "outstation"
        ? `Includes cab, driver allowance & GST. Tolls, parking & state permits payable as per actuals.`
        : activeTab === "airport"
        ? `Includes cab, toll, parking & GST.`
        : `Includes cab & GST. Parking/tolls payable as per actuals if applicable.`,
    ]
      .filter((line, idx, arr) => !(line === "" && arr[idx - 1] === ""))
      .join("\n");

    window.open(
      `https://wa.me/919492986413?text=${encodeURIComponent(lines)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const activeSlide = activeSlides[slideIdx] ?? activeSlides[0];

  const handleSlideCtaClick = (slide: ResolvedSlideItem) => {
    const target = slide.ctaLink?.trim() || "";
    if (!target) {
      return;
    }
    if (target.startsWith("#")) {
      document.querySelector(target)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (/^https?:\/\//i.test(target)) {
      window.open(target, "_blank", "noopener,noreferrer");
      return;
    }
    navigate(target);
  };

  const getQuickCategoryPrice = (cat: OutstationCabCategory): number => {
    if (activeTab === "outstation") {
      const base = calculateOutstationFare({
        oneWayDistanceKm: routeInfo?.distanceKm ?? defaultOutstationOneWayKm,
        tripType: effectiveOutstationTripType,
        days: tripDays,
        pickupTime,
        travelDate,
        returnDate,
        returnTime,
        oneWayDurationMins: routeInfo?.durationMins,
        category: cat,
        settings: fareSettings,
      }).grandTotal;
      return base + computeCabDisplayGst(base, gstRates.outstation_cabs);
    }
    const lc: LocalCabCategory =
      cat === "Sedan" || cat === "MUV" || cat === "SUV" ? cat : "Sedan";
    if (activeTab === "airport") {
      const base = calculateAirportFare({
        category: lc,
        tripSubType: airportSubType,
        distanceKm: routeInfo?.distanceKm ?? 0,
        pickupTime,
        settings: fareSettings,
      }).grandTotal;
      return base + computeCabDisplayGst(base, gstRates.airport_cabs);
    }
    const base = calculateLocalFare({
      category: lc,
      packageKey: activeTab === "p2p" ? "point_to_point" : localPkg,
      distanceKm: routeInfo?.distanceKm ?? 0,
      pickupTime,
      settings: fareSettings,
    }).grandTotal;
    return base + computeCabDisplayGst(base, gstRates.airport_cabs);
  };

  const handleSwapLocations = () => {
    setPickup(drop);
    setDrop(pickup);
    setPickupText(dropText);
    setDropText(pickupText);
  };

  const bookingCardNode = (
    <div
      className={`w-full ${modalOnly ? "" : layoutVariant === "floating" ? "max-w-md md:max-w-none mx-auto" : "max-w-md mx-auto lg:max-w-none"} ${layoutVariant === "floating" ? "rounded-[22px] p-1.5 bg-gradient-to-b from-[#005445]/90 via-[#004438]/90 to-[#003329]/95 md:from-white/35 md:via-[#005445]/75 md:to-[#003b30]/95 backdrop-blur-xl backdrop-saturate-150 border border-[#005445]/25 md:border-0 shadow-[0_20px_44px_-14px_rgba(0,45,36,0.35)] overflow-hidden" : "rounded-[22px] p-2 bg-gradient-to-b from-[#005445] via-[#005445] to-[#003b30] shadow-[0_20px_44px_-16px_rgba(0,84,69,0.45)]"} ${
        !modalOnly && cardOnRight ? "order-2 lg:order-2" : ""
      } ${
        !modalOnly && stickyLeftCard
          ? "lg:sticky lg:top-[104px] xl:top-[108px] lg:max-h-[calc(100dvh-116px)] lg:overflow-y-auto hide-scrollbar"
          : ""
      }`}
    >
            {/* Header + Segmented Pill Switcher */}
            <div className={`px-1 pt-0.5 pb-1.5 ${layoutVariant === "floating" ? "space-y-1.5 md:space-y-0 md:flex md:items-center md:justify-between md:gap-3" : "space-y-1.5"}`}>
              <div className={`flex items-center justify-between gap-2 ${layoutVariant === "floating" ? "md:order-2" : ""}`}>
                <h2 className={`font-['Public_Sans','Plus_Jakarta_Sans',sans-serif] ${layoutVariant === "floating" ? "text-[13px] sm:text-sm md:whitespace-nowrap text-white md:text-[#005445]" : "text-[15px] sm:text-base text-white"} font-extrabold tracking-tight`}>
                  {layoutVariant === "floating" ? "Book Your Premium Cab" : (cabFleetConfig.bookingCard.cardTitle || "Reserve Your Cab")}
                </h2>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Badge
                    variant="secondary"
                    className={`${layoutVariant === "floating" ? "bg-white/15 text-[#E5F76D] md:bg-[#005445] md:text-[#E5F76D]" : "bg-white/15 text-[#E5F76D]"} border-0 text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0`}
                  >
                    {cardBadgeText}
                  </Badge>
                  {onCloseModal && (
                    <button
                      type="button"
                      onClick={onCloseModal}
                      aria-label="Close booking popup"
                      className={`h-6 w-6 rounded-full ${layoutVariant === "floating" ? "bg-white/15 hover:bg-white/25 text-white md:bg-[#005445]/15 md:hover:bg-[#005445]/25 md:text-[#005445]" : "bg-white/15 hover:bg-white/25 text-white"} flex items-center justify-center transition-colors`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Clean Segmented Pill Service Selector Tabs with Buttery Spring Indicator */}
              <div className={`flex items-center gap-1 p-0.5 rounded-full backdrop-blur-md ${layoutVariant === "floating" ? "bg-white/15 border border-white/20 md:bg-[#005445]/10 md:border-white/30 md:order-1 md:min-w-[300px] lg:min-w-[350px]" : "bg-white/15 border border-white/20"}`}>
                {visibleServiceTabs.map((tab) => {
                  const active = activeTab === tab.id;
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => selectService(tab.id)}
                      className={`relative flex-1 flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-full text-[11px] font-bold transition-colors ${
                        layoutVariant === "floating"
                          ? active
                            ? "text-[#005445] md:text-[#E5F76D]"
                            : "text-white/90 hover:text-white md:text-[#005445]/85 md:hover:text-[#005445]"
                          : active
                            ? "text-[#005445]"
                            : "text-white/90 hover:text-white"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId={`${tabLayoutId}-service-pill`}
                          transition={{ type: "spring", stiffness: 420, damping: 32 }}
                          className={`absolute inset-0 rounded-full shadow-sm ${
                            layoutVariant === "floating" ? "bg-[#E5F76D] md:bg-[#005445]" : "bg-[#E5F76D]"
                          }`}
                        />
                      )}
                      <Icon className="relative z-10 h-3 w-3 shrink-0" />
                      <span className="relative z-10 truncate">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Inner Rounded Card Search Surface */}
            <div className={`rounded-[16px] text-foreground ${layoutVariant === "floating" ? "bg-card shadow-lg p-2 md:p-2.5 space-y-1.5 md:space-y-0 md:grid md:grid-cols-[1.02fr_1fr] md:gap-2.5 lg:gap-3 md:items-center" : "bg-card shadow-xl p-2 sm:p-2.5 space-y-1.5"}`}>
              <div className="space-y-1.5 min-w-0">
              {/* Persistent Full-Width Capsule Track with Seamless Horizontal Pill & Crossfade */}
              <div className="p-0.5 rounded-full bg-muted/70 border border-border/60 overflow-hidden">
                <AnimatePresence mode="popLayout" initial={false}>
                  {activeTab === "airport" && (
                    <motion.div
                      key="mode-airport"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.14, ease: "easeOut" }}
                      className="grid grid-cols-2 gap-1"
                    >
                      <button
                        type="button"
                        onClick={() => setAirportSubType("drop")}
                        className={`relative py-1 rounded-full text-[11px] font-bold transition-colors ${
                          airportSubType === "drop"
                            ? "text-white"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {airportSubType === "drop" && (
                          <motion.span
                            layoutId={`${tabLayoutId}-sub-capsule`}
                            transition={{ type: "spring", stiffness: 460, damping: 34 }}
                            className="absolute inset-0 rounded-full bg-[#005445] shadow-sm"
                          />
                        )}
                        <span className="relative z-10">✈ Airport Drop</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAirportSubType("pickup")}
                        className={`relative py-1 rounded-full text-[11px] font-bold transition-colors ${
                          airportSubType === "pickup"
                            ? "text-white"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {airportSubType === "pickup" && (
                          <motion.span
                            layoutId={`${tabLayoutId}-sub-capsule`}
                            transition={{ type: "spring", stiffness: 460, damping: 34 }}
                            className="absolute inset-0 rounded-full bg-[#005445] shadow-sm"
                          />
                        )}
                        <span className="relative z-10">🛬 Airport Pickup</span>
                      </button>
                    </motion.div>
                  )}

                  {activeTab === "outstation" && (
                    <motion.div
                      key="mode-outstation"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.14, ease: "easeOut" }}
                      className="w-full"
                    >
                      {fareSettings.outstation_one_way_enabled ? (
                        <div className="grid grid-cols-2 gap-1">
                          <button
                            type="button"
                            onClick={() => setOutstationTripType("round_trip")}
                            className={`relative py-1 rounded-full text-[11px] font-bold transition-colors ${
                              effectiveOutstationTripType === "round_trip"
                                ? "text-white"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {effectiveOutstationTripType === "round_trip" && (
                              <motion.span
                                layoutId={`${tabLayoutId}-sub-capsule`}
                                transition={{ type: "spring", stiffness: 460, damping: 34 }}
                                className="absolute inset-0 rounded-full bg-[#005445] shadow-sm"
                              />
                            )}
                            <span className="relative z-10">Round Trip</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOutstationTripType("one_way");
                              if (!isVehicleOneWayAllowed(selectedCategory, fareSettings)) {
                                setSelectedCategory("Sedan");
                                toast.info(
                                  `${selectedCategory} is Round Trip only. Switched to Sedan for One Way.`
                                );
                              }
                            }}
                            className={`relative py-1 rounded-full text-[11px] font-bold transition-colors ${
                              effectiveOutstationTripType === "one_way"
                                ? "text-white"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {effectiveOutstationTripType === "one_way" && (
                              <motion.span
                                layoutId={`${tabLayoutId}-sub-capsule`}
                                transition={{ type: "spring", stiffness: 460, damping: 34 }}
                                className="absolute inset-0 rounded-full bg-[#005445] shadow-sm"
                              />
                            )}
                            <span className="relative z-10">One Way</span>
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1">
                          <div className="relative py-1 rounded-full text-[11px] font-bold text-white text-center">
                            <motion.span
                              layoutId={`${tabLayoutId}-sub-capsule`}
                              transition={{ type: "spring", stiffness: 460, damping: 34 }}
                              className="absolute inset-0 rounded-full bg-[#005445] shadow-sm"
                            />
                            <span className="relative z-10">Round Trip Only</span>
                          </div>
                        </div>
                      )}
                    </motion.div>
                  )}

                  {activeTab === "local" && visibleLocalPackages.length > 0 && (
                    <motion.div
                      key="mode-local"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.14, ease: "easeOut" }}
                      className={`grid gap-1 ${
                        visibleLocalPackages.length === 1
                          ? "grid-cols-1"
                          : visibleLocalPackages.length === 2
                          ? "grid-cols-2"
                          : "grid-cols-3"
                      }`}
                    >
                      {visibleLocalPackages.map((pkg) => {
                        const active = localPkg === pkg.key;
                        return (
                          <button
                            key={pkg.key}
                            type="button"
                            onClick={() => setLocalPkg(pkg.key)}
                            className={`relative py-1 rounded-full text-[11px] font-bold transition-colors ${
                              active
                                ? "text-white"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId={`${tabLayoutId}-sub-capsule`}
                                transition={{ type: "spring", stiffness: 460, damping: 34 }}
                                className="absolute inset-0 rounded-full bg-[#005445] shadow-sm"
                              />
                            )}
                            <span className="relative z-10">{pkg.label}</span>
                          </button>
                        );
                      })}
                    </motion.div>
                  )}

                  {activeTab === "p2p" && (
                    <motion.div
                      key="mode-p2p"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.14, ease: "easeOut" }}
                      className="grid grid-cols-1"
                    >
                      <div className="relative py-1 rounded-full text-[11px] font-bold text-white text-center">
                        <motion.span
                          layoutId={`${tabLayoutId}-sub-capsule`}
                          transition={{ type: "spring", stiffness: 460, damping: 34 }}
                          className="absolute inset-0 rounded-full bg-[#005445] shadow-sm"
                        />
                        <span className="relative z-10">Point-to-Point City Transfer</span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Stacked From / To Field Boxes with Floating Swap Button (compact 46px fields) */}
              <div className="space-y-1">
                <div className="relative space-y-1">
                  {!(activeTab === "airport" && airportSubType === "pickup") ? (
                    <div className="h-[46px] flex flex-col justify-center rounded-xl border border-border/80 bg-muted/25 dark:bg-background/70 hover:border-[#005445]/35 transition-colors px-2.5">
                      <LocationAutocomplete
                        label="From (Pickup) *"
                        value={pickupText}
                        selectedCoords={pickup}
                        placeholder={
                          activeTab === "outstation"
                            ? "Search Bangalore pickup..."
                            : "Type pickup address..."
                        }
                        restrictToCity={activeTab === "outstation" ? "bangalore" : selectedCity}
                        showMap={false}
                        allowMapModal={true}
                        compact={true}
                        onClear={() => {
                          setPickup(null);
                          setPickupText("");
                        }}
                        onChange={(loc) => {
                          setPickup(loc);
                          setPickupText(loc.address);
                        }}
                      />
                    </div>
                  ) : (
                    <div className="h-[46px] flex flex-col justify-center rounded-xl border border-border/80 bg-muted/25 dark:bg-background/70 px-2.5 space-y-0.5">
                      <span className="text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground leading-none block">
                        From (Airport)
                      </span>
                      <div className="flex items-center gap-2 h-6 text-[11px] font-bold text-foreground">
                        <Plane className="h-3.5 w-3.5 text-[#005445] dark:text-[#E5F76D] shrink-0" />
                        <span className="truncate">{selectedAirport.name}</span>
                      </div>
                    </div>
                  )}

                  {(activeTab === "airport" || activeTab === "p2p") && (
                    <button
                      type="button"
                      onClick={() => {
                        if (activeTab === "airport") {
                          setAirportSubType((prev) => (prev === "drop" ? "pickup" : "drop"));
                        } else {
                          handleSwapLocations();
                        }
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 h-7 w-7 rounded-full bg-[#005445] text-white shadow-md border-2 border-card flex items-center justify-center hover:scale-105 active:scale-95 transition-transform"
                      title="Swap Pickup & Destination"
                      aria-label="Swap Pickup and Destination"
                    >
                      <ArrowUpDown className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {activeTab === "outstation" && stops.length > 0 && (
                    <div className="space-y-1.5 pl-2 border-l-2 border-dashed border-[#005445]/30">
                      {stops.map((s, idx) => (
                        <div key={s.id} className="flex items-end gap-1">
                          <div className="flex-1 min-w-0 h-[46px] flex flex-col justify-center rounded-xl border border-border/80 bg-muted/25 dark:bg-background/70 px-2.5">
                            <LocationAutocomplete
                              label={`Stop ${idx + 1}`}
                              value={s.text}
                              placeholder={`Type stop ${idx + 1}...`}
                              restrictToCity={null}
                              showMap={false}
                              allowMapModal={true}
                              compact={true}
                              selectedCoords={s.data}
                              onChange={(loc) =>
                                setStops((prev) =>
                                  prev.map((item) =>
                                    item.id === s.id
                                      ? { ...item, text: loc.address, data: loc }
                                      : item
                                  )
                                )
                              }
                            />
                          </div>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                            onClick={() =>
                              setStops((prev) => prev.filter((item) => item.id !== s.id))
                            }
                          >
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeTab === "local" ? (
                    <div className="h-[46px] flex flex-col justify-center rounded-xl border border-border/80 bg-muted/25 dark:bg-background/70 px-2.5 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground leading-none">
                          City Coverage
                        </span>
                        <span className="font-bold text-white bg-[#005445] rounded-md text-[9px] px-1.5 py-0.5 leading-none">
                          Bangalore
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 h-6 text-[11px] font-semibold text-foreground">
                        <span className="flex items-center gap-1.5 truncate">
                          <MapPin className="h-3.5 w-3.5 text-[#005445] dark:text-[#E5F76D] shrink-0" />
                          <span className="truncate">Multiple stops · {localHourlyBreakdown.label}</span>
                        </span>
                        <span className="text-[10px] font-bold text-[#005445] dark:text-[#E5F76D] shrink-0">
                          AC Cab
                        </span>
                      </div>
                    </div>
                  ) : !(activeTab === "airport" && airportSubType === "drop") ? (
                    <div className="h-[46px] flex flex-col justify-center rounded-xl border border-border/80 bg-muted/25 dark:bg-background/70 hover:border-[#005445]/35 transition-colors px-2.5">
                      <LocationAutocomplete
                        label={
                          activeTab === "airport"
                            ? "To (Drop) *"
                            : "To (Destination) *"
                        }
                        value={dropText}
                        selectedCoords={drop}
                        placeholder="Type drop destination..."
                        restrictToCity={activeTab === "outstation" ? null : selectedCity}
                        showMap={false}
                        allowMapModal={true}
                        compact={true}
                        onClear={() => {
                          setDrop(null);
                          setDropText("");
                        }}
                        onChange={(loc) => {
                          setDrop(loc);
                          setDropText(loc.address);
                        }}
                      />
                    </div>
                  ) : (
                    <div className="h-[46px] flex flex-col justify-center rounded-xl border border-border/80 bg-muted/25 dark:bg-background/70 px-2.5 space-y-0.5">
                      <span className="text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground leading-none block">
                        To (Airport)
                      </span>
                      <div className="flex items-center gap-2 h-6 text-[11px] font-bold text-foreground">
                        <Plane className="h-3.5 w-3.5 text-[#005445] dark:text-[#E5F76D] shrink-0" />
                        <span className="truncate">{selectedAirport.name}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Consistent 20px action/highlight bar below Destination across all tabs */}
                <div className="h-5 flex items-center justify-between gap-2">
                  {activeTab === "outstation" ? (
                    <>
                      <span className="text-[10px] font-semibold text-muted-foreground truncate">
                        {minRequiredDays > 1
                          ? `${Math.round(totalOutstationTripKm)} km ${
                              effectiveOutstationTripType === "round_trip"
                                ? "round trip"
                                : "one-way"
                            } · ${minRequiredDays}d (400 km/day)`
                          : effectiveOutstationTripType === "one_way"
                          ? `${standardOneWayKm} km standard one-way quote`
                          : `${standardRoundTripKm} km standard round-trip quote`}
                      </span>
                      {stops.length < 5 && (
                        <button
                          type="button"
                          onClick={() =>
                            setStops((prev) => [
                              ...prev,
                              { id: `split-stop-${Date.now()}-${prev.length}`, text: "", data: null },
                            ])
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold text-[#005445] dark:text-[#E5F76D] bg-[#005445]/8 hover:bg-[#005445]/15 transition-colors shrink-0"
                        >
                          <Plus className="h-3 w-3" /> Add Stop
                        </button>
                      )}
                    </>
                  ) : activeTab === "airport" ? (
                    <span className="text-[10.5px] font-semibold text-muted-foreground flex items-center gap-1 truncate">
                      <Plane className="h-3 w-3 text-[#005445] dark:text-[#E5F76D] shrink-0" />
                      {airportSubType === "pickup"
                        ? "Flight-tracked arrival pickup · Parking included"
                        : "On-time BLR terminal drop · Zero peak surge"}
                    </span>
                  ) : activeTab === "local" ? (
                    <span className="text-[10.5px] font-semibold text-muted-foreground flex items-center gap-1 truncate">
                      <Clock className="h-3 w-3 text-[#005445] dark:text-[#E5F76D] shrink-0" />
                      Doorstep city rental · Extra km/hr billed only beyond slab
                    </span>
                  ) : (
                    <span className="text-[10.5px] font-semibold text-muted-foreground flex items-center gap-1 truncate">
                      <Route className="h-3 w-3 text-[#005445] dark:text-[#E5F76D] shrink-0" />
                      Direct city transfer · Transparent fixed pricing
                    </span>
                  )}
                </div>
              </div>

              {/* Merged Pickup & Return / Info Row — Compact 44px Boxes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <div className="h-[44px] flex flex-col justify-center rounded-xl border border-border/80 bg-muted/25 dark:bg-background/70 hover:border-[#005445]/35 transition-colors px-2.5 space-y-0.5">
                  <Label className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground block leading-none">
                    Pickup Date &amp; Time
                  </Label>
                  <div className="flex items-center justify-between gap-1.5 min-w-0 h-5">
                    <DatePickerPopover
                      value={travelDate}
                      onChange={(next) => {
                        setTravelDate(next);
                        const nextMinReturn = format(
                          addDays(new Date(next + "T00:00:00"), Math.max(0, minRequiredDays - 1)),
                          "yyyy-MM-dd"
                        );
                        if (returnDate < nextMinReturn) setReturnDate(nextMinReturn);
                      }}
                      minDate={new Date(minDate + "T00:00:00")}
                      placeholder="Date"
                      compact={true}
                    />
                    <span className="h-3.5 w-px bg-border shrink-0" />
                    <CabTimeSlotPicker
                      value={pickupTime}
                      onChange={setPickupTime}
                      slots={timeSlots}
                      placeholder="Time"
                      compact={true}
                    />
                  </div>
                </div>

                {activeTab === "outstation" &&
                effectiveOutstationTripType === "round_trip" ? (
                  <div className="h-[44px] flex flex-col justify-center rounded-xl border border-border/80 bg-muted/25 dark:bg-background/70 hover:border-[#005445]/35 transition-colors px-2.5 space-y-0.5">
                    <Label className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground block leading-none">
                      Return Date &amp; Time ({tripDays}d)
                    </Label>
                    <div className="flex items-center justify-between gap-1.5 min-w-0 h-5">
                      <DatePickerPopover
                        value={returnDate}
                        onChange={setReturnDate}
                        minDate={new Date(minReturnDate + "T00:00:00")}
                        maxDate={new Date(maxReturnDate + "T00:00:00")}
                        placeholder="Date"
                        compact={true}
                      />
                      <span className="h-3.5 w-px bg-border shrink-0" />
                      <CabTimeSlotPicker
                        value={returnTime}
                        onChange={setReturnTime}
                        slots={returnTimeSlots}
                        placeholder="Time"
                        compact={true}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="h-[44px] flex flex-col justify-center rounded-xl border border-border/80 bg-muted/25 dark:bg-background/70 px-2.5 space-y-0.5">
                    <Label className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground block leading-none">
                      {activeTab === "airport"
                        ? "Airport Service"
                        : activeTab === "local"
                        ? "Package Slab"
                        : activeTab === "outstation"
                        ? "Trip Mode"
                        : "Transfer Type"}
                    </Label>
                    <div className="flex items-center justify-between gap-1.5 h-5 text-xs font-bold text-foreground">
                      <span className="truncate text-[#005445] dark:text-[#E5F76D]">
                        {activeTab === "airport"
                          ? airportSubType === "pickup"
                            ? "BLR Arrival Pickup"
                            : "BLR Terminal Drop"
                          : activeTab === "local"
                          ? localHourlyBreakdown.label
                          : activeTab === "outstation"
                          ? `One-Way Drop${tripDays > 1 ? ` · ${tripDays}d` : ""}`
                          : "Direct City Ride"}
                      </span>
                      <BadgeCheck className="h-3.5 w-3.5 text-[#005445] dark:text-[#E5F76D] shrink-0" />
                    </div>
                  </div>
                )}
              </div>
              </div>

              <div className={`${layoutVariant === "floating" ? "space-y-1.5" : "space-y-2"} min-w-0`}>

              {/* Visual Vehicle Tier Selector — Single-Row (3 visible; horizontal scroll with arrows if >3) */}
              {(() => {
                const displayedVehicleCategories =
                  activeTab === "outstation"
                    ? [...visibleCoreCategories, ...visibleLargeCategories]
                    : visibleCoreCategories;
                const needsScroll = displayedVehicleCategories.length > 3;

                const renderVehicleCard = (cat: OutstationCabCategory) => {
                  const active = (activeTab === "outstation" ? selectedCategory : localCat) === cat;
                  const meta = getCategoryModelMeta(cabFleetConfig, cat);
                  const tierPrice = getQuickCategoryPrice(cat);
                  const seatCount = meta.seats.replace(/\s*Seats?/i, "");
                  const oneWayBlocked =
                    activeTab === "outstation" &&
                    effectiveOutstationTripType === "one_way" &&
                    !isVehicleOneWayAllowed(cat, fareSettings);

                  return (
                    <motion.button
                      key={`tier-${cat}`}
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={() => {
                        if (oneWayBlocked) {
                          setOutstationTripType("round_trip");
                          toast.info(
                            `${cat} is Round Trip only. Switched to Round Trip.`
                          );
                        }
                        setSelectedCategory(cat);
                      }}
                      className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-center transition-all duration-200 ${
                        needsScroll ? "w-[calc((100%-16px)/3)] shrink-0 snap-start" : ""
                      } ${
                        active
                          ? "bg-[#E5F76D]/45 dark:bg-[#005445]/35 ring-1 ring-[#005445]/35 shadow-sm"
                          : "bg-muted/55 hover:bg-muted/85"
                      }`}
                    >
                      <TransparentCarImg
                        src={meta.img}
                        fallbackSrc={VEHICLE_TIER_INFO[cat]?.img || sedanImg}
                        alt={meta.name}
                        className="h-8 sm:h-9 w-14 sm:w-16 object-contain mb-1 drop-shadow-sm"
                      />
                      <span className="text-[13px] sm:text-sm font-black text-foreground leading-tight">
                        ₹{tierPrice.toLocaleString("en-IN")}
                      </span>
                      <span className="text-[10px] lg:text-[11px] font-bold text-muted-foreground leading-tight mt-0.5 truncate max-w-full">
                        {cat} · {seatCount}-seater
                      </span>
                      {meta.colorVariants.length > 0 && (
                        <div
                          className="flex items-center justify-center gap-1 mt-1"
                          aria-label={`${cat} available color variants`}
                        >
                          {meta.colorVariants.slice(0, 5).map((hex, idx) => (
                            <span
                              key={`${cat}-color-${idx}`}
                              className="h-2 w-2 rounded-full border border-black/15 dark:border-white/25 shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      )}
                    </motion.button>
                  );
                };

                if (needsScroll) {
                  const scrollVehicles = (dir: -1 | 1) => {
                    const el = vehicleRowRef.current;
                    if (!el) return;
                    el.scrollBy({
                      left: dir * Math.max(160, el.clientWidth * 0.68),
                      behavior: "smooth",
                    });
                  };
                  return (
                    <div className="relative group/veh">
                      <button
                        type="button"
                        aria-label="Scroll vehicles left"
                        onClick={() => scrollVehicles(-1)}
                        className="absolute -left-2 top-1/2 -translate-y-1/2 z-10 h-7 w-7 rounded-full bg-background/95 border border-border shadow-md flex items-center justify-center text-foreground hover:bg-muted transition-colors"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <div
                        ref={vehicleRowRef}
                        className="flex gap-2 overflow-x-auto snap-x snap-mandatory scroll-smooth hide-scrollbar px-0.5"
                      >
                        {displayedVehicleCategories.map(renderVehicleCard)}
                      </div>
                      <button
                        type="button"
                        aria-label="Scroll vehicles right"
                        onClick={() => scrollVehicles(1)}
                        className="absolute -right-2 top-1/2 -translate-y-1/2 z-10 h-7 w-7 rounded-full bg-background/95 border border-border shadow-md flex items-center justify-center text-foreground hover:bg-muted transition-colors"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  );
                }

                return (
                  <div
                    className={`grid gap-2 ${
                      displayedVehicleCategories.length === 1
                        ? "grid-cols-1"
                        : displayedVehicleCategories.length === 2
                        ? "grid-cols-2"
                        : "grid-cols-3"
                    }`}
                  >
                    {displayedVehicleCategories.map(renderVehicleCard)}
                  </div>
                );
              })()}

              {/* Compact Route Distance Pill (always rendered to prevent layout shift across tabs) */}
              <div className="flex items-center justify-between text-[11px] px-2.5 py-1 rounded-full bg-muted/60 border border-border/70">
                {calculatingRoute ? (
                  <span className="flex items-center gap-1.5 text-muted-foreground font-semibold">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#005445]" />
                    Calculating route distance...
                  </span>
                ) : routeInfo ? (
                  <>
                    <span className="font-extrabold text-[#005445] dark:text-[#E5F76D] flex items-center gap-1.5">
                      <Navigation className="h-3.5 w-3.5" />
                      {routeInfo.distanceKm} km • ~{routeInfo.durationMins} mins
                    </span>
                    <span className="text-[11px] font-bold text-muted-foreground">
                      {routeInfo.provider === "ola_maps" ||
                      routeInfo.provider === "ola_cache"
                        ? "Live Route"
                        : "Road Est."}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="font-extrabold text-[#005445] dark:text-[#E5F76D] flex items-center gap-1.5">
                      <Navigation className="h-3.5 w-3.5" />
                      {activeTab === "local"
                        ? localPkg === "8h_80km"
                          ? "80 km • ~480 mins"
                          : localPkg === "12h_120km"
                          ? "120 km • ~720 mins"
                          : "40 km • ~240 mins"
                        : activeTab === "airport"
                        ? `${airportBreakdown.includedKm} km • ~55 mins`
                        : `${activeOutstationOneWayKm} km • ~${Math.round((activeOutstationOneWayKm / 50) * 60)} mins`}
                    </span>
                    <span className="text-[11px] font-bold text-muted-foreground">
                      Live Route
                    </span>
                  </>
                )}
              </div>

              {/* Highlighted Kilometers + Bold Estimated Total */}
              <div className="pt-1.5 border-t border-border/80 flex items-center justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-extrabold text-xs sm:text-sm text-foreground leading-tight">
                      {activeFareInfo.needsRoute ? "Est. Total" : "Total Payable"}
                    </span>
                    <CabFareBreakdownBubble
                      title="Fare Breakdown"
                      subtitle={`${activeTab === "outstation" ? selectedCategory : localCat} · ${
                        activeTab === "outstation"
                          ? effectiveOutstationTripType === "round_trip"
                            ? `Round Trip (${outstationBreakdown.days}D)`
                            : "One Way"
                          : activeTab === "airport"
                          ? `Airport ${airportSubType === "pickup" ? "Pickup" : "Drop"}`
                          : activeTab === "local"
                          ? localHourlyBreakdown.label
                          : p2pBreakdown.label
                      }`}
                      rows={(() => {
                        const rows: FareBreakdownBubbleRow[] = [
                          {
                            label: activeFareInfo.labelLine1,
                            value: `₹${activeFareInfo.val1.toLocaleString("en-IN")}`,
                          },
                        ];
                        if (activeFareInfo.extraLabel && activeFareInfo.extraVal > 0) {
                          rows.push({
                            label: activeFareInfo.extraLabel,
                            value: `₹${activeFareInfo.extraVal.toLocaleString("en-IN")}`,
                          });
                        }
                        if (activeFareInfo.secondaryLabel && activeFareInfo.secondaryVal > 0) {
                          rows.push({
                            label: activeFareInfo.secondaryLabel,
                            value: `₹${activeFareInfo.secondaryVal.toLocaleString("en-IN")}`,
                          });
                        }
                        if (activeFareInfo.nightCharge > 0) {
                          rows.push({
                            label:
                              activeTab === "airport"
                                ? airportBreakdown.nightChargeLabel || "Night / Time Allowance"
                                : activeTab === "local"
                                ? localHourlyBreakdown.nightChargeLabel || "Night / Time Allowance"
                                : "Night / Time Allowance",
                            value: `₹${activeFareInfo.nightCharge.toLocaleString("en-IN")}`,
                          });
                        }
                        if (activeFareInfo.platformFee > 0) {
                          rows.push({
                            label: "Platform Fee",
                            value: `₹${activeFareInfo.platformFee.toLocaleString("en-IN")}`,
                          });
                        }
                        if (activeDisplayGst > 0) {
                          rows.push({
                            label: `GST (${activeGstRule.gst_percentage || 5}%)`,
                            value: `₹${activeDisplayGst.toLocaleString("en-IN")}`,
                          });
                        }
                        if (activeFareInfo.discountAmount > 0) {
                          rows.push({
                            label: "Savings Applied",
                            value: `-₹${activeFareInfo.discountAmount.toLocaleString("en-IN")}`,
                            tone: "green",
                          });
                        }
                        return rows;
                      })()}
                      totalLabel={activeFareInfo.needsRoute ? "Est. Total" : "Total Payable"}
                      totalValue={`₹${displayGrandTotal.toLocaleString("en-IN")}`}
                      totalSubtext={
                        activeTab === "airport"
                          ? "Incl. toll, parking & GST"
                          : activeTab === "outstation"
                          ? "Excl. toll, parking & state permits"
                          : "Excl. toll & parking"
                      }
                    />
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#E5F76D]/55 dark:bg-[#005445]/60 text-[#005445] dark:text-[#E5F76D] text-[11px] sm:text-xs font-extrabold tracking-tight">
                      {activeTab === "outstation"
                        ? `${
                            outstationBreakdown.unusedKmDiscount > 0
                              ? Math.round(outstationBreakdown.actualTripKm)
                              : outstationBreakdown.effectiveBillableKm
                          } km / ${outstationBreakdown.includedHours} hrs Included`
                        : activeTab === "local"
                        ? localHourlyBreakdown.label
                        : activeTab === "airport"
                        ? `${airportBreakdown.includedKm} km Slab`
                        : routeInfo
                        ? `${routeInfo.distanceKm} km Route`
                        : p2pBreakdown.label}
                    </span>
                  </div>
                  <div className="text-[10.5px] font-semibold leading-snug space-y-0.5">
                    <p className="text-[#005445] dark:text-[#E5F76D]">
                      {activeTab === "outstation"
                        ? "Incl. driver allowance, night allowance & GST"
                        : activeTab === "airport"
                        ? "Incl. toll, parking & GST"
                        : "Incl. GST"}
                    </p>
                    <p className="text-rose-500/80 dark:text-rose-300/80">
                      {activeTab === "airport"
                        ? "Book early for Bengaluru traffic to reach on time."
                        : activeTab === "outstation"
                        ? "Excl. toll, parking & state permits"
                        : "Excl. toll & parking"}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col items-end shrink-0">
                  {activeFareInfo.discountAmount > 0 && (
                    <span className="text-xs font-bold text-muted-foreground line-through leading-none">
                      ₹{(displayGrandTotal + activeFareInfo.discountAmount).toLocaleString("en-IN")}
                    </span>
                  )}
                  <span className="font-black text-xl sm:text-2xl tracking-tight text-[#005445] dark:text-[#E5F76D] leading-tight">
                    ₹{displayGrandTotal.toLocaleString("en-IN")}
                  </span>
                </div>
              </div>

              {/* Single-Row Compact Checkout + WhatsApp Actions */}
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleBookWhatsApp}
                  className="h-8 px-3 rounded-full border-[#005445]/30 text-[#005445] dark:text-[#E5F76D] text-xs font-bold shrink-0"
                  title="Get Instant Quote on WhatsApp"
                >
                  <MessageCircle className="h-3.5 w-3.5 mr-1" />
                  WhatsApp
                </Button>
                <Button
                  type="button"
                  onClick={handleProceedCheckout}
                  className="flex-1 h-8 rounded-full bg-[#005445] hover:bg-[#004438] text-white font-bold text-xs sm:text-sm shadow-sm"
                >
                  <Car className="h-3.5 w-3.5 mr-1.5 text-[#E5F76D]" />
                  Checkout
                </Button>
              </div>
              </div>
            </div>
          </div>
  );

  if (modalOnly) {
    return bookingCardNode;
  }

  if (layoutVariant === "floating") {
    return (
      <section className="w-full pt-3 pb-6 md:pt-4 md:pb-8">
        <div
          className={
            containerClassName
              ? containerClassName
              : "w-[96%] max-w-[1620px] mx-auto px-2 sm:px-4"
          }
        >
          {customHeroSlider && (
            <div className="hidden md:block">
              {customHeroSlider}
            </div>
          )}
          <div className="max-w-[940px] mx-auto md:-mt-16 relative z-20 px-0 md:px-4">
            {bookingCardNode}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="w-full pt-4 pb-6 md:pt-6 md:pb-10">
      <div
        className={
          containerClassName
            ? containerClassName
            : fullWidthDesktop
            ? "w-[94%] sm:w-[92%] lg:w-[90%] max-w-[1640px] mx-auto"
            : "container mx-auto px-3 sm:px-4 max-w-7xl"
        }
      >
        <div
          className={`grid grid-cols-1 ${
            cardOnRight
              ? "lg:grid-cols-[minmax(0,1fr)_385px] xl:grid-cols-[minmax(0,1fr)_410px]"
              : "lg:grid-cols-[385px_minmax(0,1fr)] xl:grid-cols-[405px_minmax(0,1fr)]"
          } gap-5 lg:gap-7 items-start`}
        >
          {bookingCardNode}

          {/* ═══════════════════════════════════════════════════════════════
              SLIDESHOW & DETAILS COLUMN (RIGHT BY DEFAULT, LEFT WHEN cardOnRight=true)
             ═══════════════════════════════════════════════════════════════ */}
          <div
            className={`space-y-5 min-w-0 ${cardOnRight ? "order-1 lg:order-1" : ""} ${
              customHeroSlider && hideSlideCopy ? "hidden md:block" : ""
            }`}
          >
            {customHeroSlider ? (
              customHeroSlider
            ) : (
            <div
              className={`${
                showSlideshowOnMobile ? "block" : "hidden lg:block"
              } relative w-full ${
                preserveSlideAspectRatio
                  ? "rounded-2xl overflow-hidden border border-border/50 shadow-medium bg-muted"
                  : `rounded-3xl overflow-hidden border border-border/60 shadow-medium ${
                      fullWidthDesktop
                        ? "h-[240px] sm:h-[340px] lg:h-[470px] xl:h-[520px]"
                        : showSlideshowOnMobile
                        ? "h-[240px] sm:h-[320px] lg:h-[400px] xl:h-[430px]"
                        : "h-[420px] xl:h-[460px]"
                    } bg-muted`
              }`}
            >
              {preserveSlideAspectRatio && (
                <img
                  src={activeSlide.src}
                  alt=""
                  aria-hidden="true"
                  className="w-full h-auto block opacity-0 pointer-events-none select-none"
                />
              )}

              <AnimatePresence mode="sync">
                <motion.img
                  key={activeSlide.id}
                  src={activeSlide.src}
                  alt={activeSlide.alt}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.7, ease: "easeOut" }}
                  className={`absolute inset-0 w-full h-full ${
                    preserveSlideAspectRatio ? "object-fill" : "object-cover object-center"
                  }`}
                />
              </AnimatePresence>

              {/* Soft vignette for foreground pills (skipped on full-banner natural-aspect slider) */}
              {!preserveSlideAspectRatio && (
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent pointer-events-none" />
              )}

              {activeSlides.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setSlideIdx((prev) => (prev - 1 + activeSlides.length) % activeSlides.length)
                    }
                    aria-label="Previous slide"
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 z-10 bg-black/30 hover:bg-black/50 text-white rounded-full p-2 backdrop-blur-sm transition-all"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSlideIdx((prev) => (prev + 1) % activeSlides.length)}
                    aria-label="Next slide"
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 z-10 bg-black/30 hover:bg-black/50 text-white rounded-full p-2 backdrop-blur-sm transition-all"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}

              {/* Subtle bottom-center dots on natural-aspect banner slider */}
              {preserveSlideAspectRatio && activeSlides.length > 1 && (
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex gap-2">
                  {activeSlides.map((slide, idx) => (
                    <button
                      key={`dot-${slide.id}`}
                      type="button"
                      onClick={() => setSlideIdx(idx)}
                      aria-label={`Go to slide ${idx + 1}`}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        idx === slideIdx ? "w-6 bg-white" : "w-2 bg-white/50 hover:bg-white/75"
                      }`}
                    />
                  ))}
                </div>
              )}

              {/* Bottom-Left Service Pill Buttons & Optional Custom Slide CTA */}
              {!preserveSlideAspectRatio &&
                (sliderCfg.show_service_pills || Boolean(activeSlide.ctaLabel?.trim())) && (
                <div className="absolute left-5 bottom-5 flex flex-wrap items-center gap-2 z-10 max-w-[60%]">
                  {sliderCfg.show_service_pills &&
                    activeSlides.map((slide, idx) => {
                      const isActive = slideIdx === idx;
                      return (
                        <button
                          key={`hero-pill-${slide.id}`}
                          type="button"
                          onClick={() => setSlideIdx(idx)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold backdrop-blur-md transition-all border ${
                            isActive
                              ? "bg-[#E5F76D] text-[#005445] border-[#E5F76D] shadow-sm"
                              : "bg-black/35 text-white border-white/25 hover:bg-black/50"
                          }`}
                        >
                          {slide.pill || slide.service}
                        </button>
                      );
                    })}

                  {activeSlide.ctaLabel?.trim() && (
                    <button
                      type="button"
                      onClick={() => handleSlideCtaClick(activeSlide)}
                      className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#005445] text-[#E5F76D] border border-[#E5F76D]/50 shadow-md hover:bg-[#004438] transition-all"
                    >
                      {activeSlide.ctaLabel}
                    </button>
                  )}
                </div>
              )}

              {/* Bottom-Right Frosted Thumbnail Carousel Dock */}
              {!preserveSlideAspectRatio && sliderCfg.show_thumbnails && activeSlides.length > 1 && (
                <div className="absolute right-5 bottom-5 z-10 rounded-2xl bg-black/35 backdrop-blur-md border border-white/25 p-1.5 flex items-center gap-1.5 shadow-lg">
                  {activeSlides.slice(0, 5).map((slide, idx) => {
                    const active = idx === slideIdx;
                    return (
                      <button
                        key={slide.id}
                        type="button"
                        onClick={() => setSlideIdx(idx)}
                        title={slide.pill}
                        className={`relative w-14 h-10 rounded-xl overflow-hidden transition-all ${
                          active
                            ? "ring-2 ring-[#E5F76D] scale-105 opacity-100"
                            : "opacity-75 hover:opacity-100"
                        }`}
                      >
                        <img
                          src={slide.src}
                          alt={slide.alt || slide.pill}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            )}

            {/* Service Headline & Overview directly below slideshow */}
            {!hideSlideCopy && (
              <div className="space-y-3">
                <h1 className="font-['Public_Sans','Plus_Jakarta_Sans',sans-serif] text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-foreground">
                  {activeSlide.headline}
                </h1>
                <p className="text-xs sm:text-sm font-medium text-muted-foreground">
                  {activeSlide.subline}
                </p>
                <p className="text-sm sm:text-base text-foreground/85 leading-relaxed max-w-3xl">
                  {activeSlide.description}
                </p>
              </div>
            )}

            {rightColumnBelowSlider}

            {showRightFeaturesAndRules && (
              <>
                {/* Cab Features 3-Column Icon Grid (matching screenshot's Hotel Feature section) */}
                <div className="pt-4 border-t border-border/80 space-y-4">
                  <h2 className="text-base sm:text-lg font-bold text-foreground">
                    Cab Features
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-y-4 gap-x-6">
                    {CAB_FEATURES.map((feat) => (
                      <div key={feat.label} className="flex items-center gap-2.5 text-sm text-foreground/90">
                        <feat.icon className="h-4 w-4 text-[#005445] dark:text-[#E5F76D] shrink-0" />
                        <span className="font-medium text-xs sm:text-sm">{feat.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Booking Rules Section (matching screenshot's Booking Rules footer row) */}
                <div className="pt-4 border-t border-border/80 space-y-3">
                  <h2 className="text-base sm:text-lg font-bold text-foreground">
                    Booking Rules &amp; Terms
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm text-muted-foreground">
                    <div className="flex items-start gap-2">
                      <Clock className="h-4 w-4 text-[#005445] dark:text-[#E5F76D] mt-0.5 shrink-0" />
                      <span>
                        Minimum advance notice: {timingSettings.min_advance_hours} hours prior to pickup
                      </span>
                    </div>
                    <div className="flex items-start gap-2">
                      <Route className="h-4 w-4 text-[#005445] dark:text-[#E5F76D] mt-0.5 shrink-0" />
                      <span>
                        Outstation minimum: {standardRoundTripKm} km/day + ₹
                        {fareSettings.driver_bata_per_day}/day driver allowance
                      </span>
                    </div>
                    <div className="flex items-start gap-2">
                      <Plane className="h-4 w-4 text-[#005445] dark:text-[#E5F76D] mt-0.5 shrink-0" />
                      <span>
                        Airport pickup parking (₹
                        {fareSettings.airport_rates.pickup_parking_charge}) included for arrival pickups
                      </span>
                    </div>
                    <div className="flex items-start gap-2">
                      <ShieldCheck className="h-4 w-4 text-[#005445] dark:text-[#E5F76D] mt-0.5 shrink-0" />
                      <span>
                        Outstation night allowance (₹{fareSettings.night_charge}/night) applies automatically for multi-day &amp; &gt;400 km/day trips; Local/Airport night charge applies {fareSettings.night_start_hour}:00–{fareSettings.night_end_hour}:00 hrs
                      </span>
                    </div>
                  </div>
                </div>
              </>
            )}

            {rightColumnExtra && (
              <div className="pt-4 space-y-10 border-t border-border/70">
                {rightColumnExtra}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
