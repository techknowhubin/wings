import { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { addDays, differenceInCalendarDays, format } from "date-fns";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpDown,
  BadgeCheck,
  Car,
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
import { BANGALORE_BBOX } from "@/lib/googleMaps";
import {
  CabFareSettings,
  CabSliderServiceKey,
  DEFAULT_CAB_FARE_SETTINGS,
  DEFAULT_PREMIUM_CABS_SLIDER,
  LocalCabCategory,
  LocalPackageKey,
  OutstationCabCategory,
  OlaRouteDistance,
  PremiumCabSlideItem,
  calculateAirportFare,
  calculateLocalFare,
  calculateOutstationFare,
  fetchCabFareSettings,
  isVehicleOneWayAllowed,
  olaRouteDistance,
} from "@/lib/olaMaps";
import { DEFAULT_AIRPORTS } from "@/lib/googleMaps";
import {
  CabTimingSettings,
  DEFAULT_CAB_TIMING_SETTINGS,
  getFilteredCabTimeSlots,
  getMinCabBookingDate,
} from "@/lib/cabTiming";
import { useCity } from "@/contexts/CityContext";
import { supabase } from "@/integrations/supabase/client";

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
  { id: "airport", label: "Airport", icon: Plane },
  { id: "outstation", label: "Outstation", icon: Compass },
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
}

export default function PremiumCabsSplitShowcase({
  rightColumnExtra,
}: PremiumCabsSplitShowcaseProps = {}) {
  const navigate = useNavigate();
  const { selectedCity } = useCity();

  const [activeTab, setActiveTab] = useState<ServiceTab>("airport");
  const [slideIdx, setSlideIdx] = useState(0);

  // Touch / mouse swipe refs for mobile-style left card service switcher
  const swipeStartX = useRef<number | null>(null);

  const [fareSettings, setFareSettings] = useState<CabFareSettings>(
    DEFAULT_CAB_FARE_SETTINGS
  );
  const [timingSettings, setTimingSettings] = useState<CabTimingSettings>(
    DEFAULT_CAB_TIMING_SETTINGS
  );
  const [adminHostId, setAdminHostId] = useState("");

  // Trip controls inside Left Card
  const [outstationTripType, setOutstationTripType] = useState<"round_trip" | "one_way">(
    "round_trip"
  );
  const [airportSubType, setAirportSubType] = useState<"drop" | "pickup">("drop");
  const [airportCode, setAirportCode] = useState<string>(() =>
    selectedCity === "bangalore" ? "BLR" : "HYD"
  );
  const [localPkg, setLocalPkg] = useState<Exclude<LocalPackageKey, "point_to_point">>(
    "8h_80km"
  );
  const [selectedCategory, setSelectedCategory] =
    useState<OutstationCabCategory>("Sedan");

  const minDate = useMemo(() => getMinCabBookingDate(timingSettings), [timingSettings]);
  const [travelDate, setTravelDate] = useState<string>(
    format(addDays(new Date(), 1), "yyyy-MM-dd")
  );
  const [returnDate, setReturnDate] = useState<string>(
    format(addDays(new Date(), 2), "yyyy-MM-dd")
  );
  const [pickupTime, setPickupTime] = useState<string>("08:00");
  const [returnTime, setReturnTime] = useState<string>("21:00");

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
    const enabled = (sliderCfg.slides ?? []).filter((s) => s.enabled !== false);
    const source = enabled.length > 0 ? enabled : DEFAULT_PREMIUM_CABS_SLIDER.slides;
    return source.map((s) => ({
      ...s,
      src:
        s.imageUrl?.trim() ||
        FALLBACK_SLIDE_BY_ID[s.id] ||
        FALLBACK_SLIDE_BY_SERVICE[s.service] ||
        airportCabsOriginalImg,
    }));
  }, [sliderCfg.slides]);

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
    if (selectedCity === "bangalore") setAirportCode("BLR");
    else if (selectedCity === "hyderabad") setAirportCode("HYD");
  }, [selectedCity]);

  useEffect(() => {
    let mounted = true;
    fetchCabFareSettings().then((s) => {
      if (mounted) setFareSettings(s);
    });

    supabase
      .from("cab_timing_settings")
      .select(
        "same_day_restrictions_enabled, min_advance_hours, available_time_slots, blocked_time_slots"
      )
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (mounted && data) {
          setTimingSettings({
            same_day_restrictions_enabled:
              data.same_day_restrictions_enabled ?? true,
            min_advance_hours: data.min_advance_hours ?? 15,
            available_time_slots: Array.isArray(data.available_time_slots)
              ? (data.available_time_slots as string[])
              : [],
            blocked_time_slots: Array.isArray(data.blocked_time_slots)
              ? (data.blocked_time_slots as string[])
              : [],
          });
        }
      });

    supabase
      .from("user_roles")
      .select("user_id")
      .eq("role", "admin")
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (mounted && data?.user_id) setAdminHostId(data.user_id);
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

  // Automatic Ola Maps distance matrix calculation
  useEffect(() => {
    if (!resolvedOrigin || !resolvedDestination) {
      setRouteInfo(null);
      return;
    }
    let active = true;
    setCalculatingRoute(true);
    olaRouteDistance(
      { lat: resolvedOrigin.lat, lng: resolvedOrigin.lng },
      { lat: resolvedDestination.lat, lng: resolvedDestination.lng },
      resolvedWaypoints.map((w) => ({ lat: w.lat, lng: w.lng }))
    )
      .then((res) => {
        if (active) setRouteInfo(res);
      })
      .catch(() => {
        if (active) setRouteInfo(null);
      })
      .finally(() => {
        if (active) setCalculatingRoute(false);
      });

    return () => {
      active = false;
    };
  }, [resolvedOrigin, resolvedDestination, resolvedWaypoints]);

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

  const handleSwipeStart = (clientX: number) => {
    swipeStartX.current = clientX;
  };

  const handleSwipeEnd = (clientX: number) => {
    if (swipeStartX.current === null) return;
    const diff = swipeStartX.current - clientX;
    swipeStartX.current = null;
    if (Math.abs(diff) < 48) return;
    const curIndex = SERVICE_TABS.findIndex((t) => t.id === activeTab);
    if (diff > 0 && curIndex < SERVICE_TABS.length - 1) {
      selectService(SERVICE_TABS[curIndex + 1].id);
    } else if (diff < 0 && curIndex > 0) {
      selectService(SERVICE_TABS[curIndex - 1].id);
    }
  };

  const tripDays = useMemo(() => {
    if (activeTab !== "outstation" || outstationTripType === "one_way") return 1;
    if (!travelDate || !returnDate) return 1;
    const diff = differenceInCalendarDays(
      new Date(returnDate + "T00:00:00"),
      new Date(travelDate + "T00:00:00")
    );
    return Math.max(1, diff + 1);
  }, [activeTab, outstationTripType, travelDate, returnDate]);

  const effectiveOutstationTripType: "one_way" | "round_trip" =
    fareSettings.outstation_one_way_enabled ? outstationTripType : "round_trip";

  const localCat: LocalCabCategory =
    selectedCategory === "Sedan" ||
    selectedCategory === "MUV" ||
    selectedCategory === "SUV"
      ? selectedCategory
      : "Sedan";

  const outstationBreakdown = useMemo(
    () =>
      calculateOutstationFare({
        oneWayDistanceKm: routeInfo?.distanceKm ?? Math.max(100, fareSettings.min_km_per_day),
        tripType: effectiveOutstationTripType,
        days: tripDays,
        pickupTime,
        category: selectedCategory,
        settings: fareSettings,
      }),
    [
      routeInfo?.distanceKm,
      effectiveOutstationTripType,
      tripDays,
      pickupTime,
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
        needsRoute: !routeInfo,
      };
    }
    if (activeTab === "outstation") {
      return {
        labelLine1: `${outstationBreakdown.effectiveBillableKm} km × ₹${outstationBreakdown.perKmRate}`,
        val1: outstationBreakdown.distanceCharge,
        extraLabel: `Driver Bata (${outstationBreakdown.days}d)`,
        extraVal: outstationBreakdown.driverBataTotal,
        secondaryLabel: null,
        secondaryVal: 0,
        nightCharge: outstationBreakdown.nightCharge,
        platformFee: outstationBreakdown.platformFee,
        subtotal: outstationBreakdown.totalFare,
        grandTotal: outstationBreakdown.grandTotal,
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

  const handleBookWhatsApp = () => {
    const lines = [
      `Hi Xplorwing! I'd like to book a Premium Cab:`,
      `• Service: ${
        activeTab === "airport"
          ? `Airport ${airportSubType === "pickup" ? "Pickup" : "Drop"}`
          : activeTab === "outstation"
          ? `Outstation (${effectiveOutstationTripType === "round_trip" ? "Round Trip" : "One Way"})`
          : activeTab === "local"
          ? `Local Hourly (${localHourlyBreakdown.label})`
          : "Point-to-Point"
      }`,
      resolvedOrigin ? `• Pickup: ${resolvedOrigin.address}` : "",
      ...(resolvedWaypoints.length > 0
        ? resolvedWaypoints.map((w, i) => `• Stop ${i + 1}: ${w.address}`)
        : []),
      resolvedDestination ? `• Drop: ${resolvedDestination.address}` : "",
      routeInfo ? `• Distance: ${routeInfo.distanceKm} km (~${routeInfo.durationMins} mins)` : "",
      `• Date: ${travelDate} at ${pickupTime}`,
      activeTab === "outstation" && effectiveOutstationTripType === "round_trip"
        ? `• Return: ${returnDate} at ${returnTime} (${tripDays} day${tripDays > 1 ? "s" : ""})${
            resolvedOrigin ? ` • Return to: ${resolvedOrigin.address}` : " • Back to Bangalore"
          }`
        : "",
      `• Cab Class: ${activeTab === "outstation" ? selectedCategory : localCat}`,
      `• Estimated Total: ₹${activeFareInfo.grandTotal.toLocaleString("en-IN")}`,
    ]
      .filter(Boolean)
      .join("\n");

    window.open(
      `https://wa.me/918555079414?text=${encodeURIComponent(lines)}`,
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
      return calculateOutstationFare({
        oneWayDistanceKm: routeInfo?.distanceKm ?? Math.max(100, fareSettings.min_km_per_day),
        tripType: effectiveOutstationTripType,
        days: tripDays,
        pickupTime,
        category: cat,
        settings: fareSettings,
      }).grandTotal;
    }
    const lc: LocalCabCategory =
      cat === "Sedan" || cat === "MUV" || cat === "SUV" ? cat : "Sedan";
    if (activeTab === "airport") {
      return calculateAirportFare({
        category: lc,
        tripSubType: airportSubType,
        distanceKm: routeInfo?.distanceKm ?? 0,
        pickupTime,
        settings: fareSettings,
      }).grandTotal;
    }
    return calculateLocalFare({
      category: lc,
      packageKey: activeTab === "p2p" ? "point_to_point" : localPkg,
      distanceKm: routeInfo?.distanceKm ?? 0,
      pickupTime,
      settings: fareSettings,
    }).grandTotal;
  };

  const handleSwapLocations = () => {
    setPickup(drop);
    setDrop(pickup);
    setPickupText(dropText);
    setDropText(pickupText);
  };

  return (
    <section className="w-full pt-8 pb-8 md:pt-10 md:pb-12">
      <div className="container mx-auto px-3 sm:px-4 max-w-7xl">
        <div className="grid grid-cols-1 lg:grid-cols-[390px_minmax(0,1fr)] xl:grid-cols-[415px_minmax(0,1fr)] gap-6 lg:gap-8 items-start">
          {/* ═══════════════════════════════════════════════════════════════
              LEFT COLUMN: STICKY COMPACT BOOKING CARD (NO INTERNAL SCROLLBAR)
             ═══════════════════════════════════════════════════════════════ */}
          <div
            className="w-full max-w-md mx-auto lg:max-w-none lg:sticky lg:top-[116px] xl:top-[120px] rounded-2xl md:rounded-[24px] bg-card border border-[#005445]/15 shadow-[0_18px_45px_-16px_rgba(0,84,69,0.22)] overflow-hidden"
            onTouchStart={(e) => handleSwipeStart(e.touches[0].clientX)}
            onTouchEnd={(e) => handleSwipeEnd(e.changedTouches[0].clientX)}
          >
            {/* Subtle top accent gradient bar */}
            <div className="h-1 w-full bg-gradient-to-r from-[#005445] via-[#0c7a64] to-[#E5F76D]" />

            <div className="p-3.5 sm:p-4 space-y-3">
              {/* Compact Header */}
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-['Public_Sans','Plus_Jakarta_Sans',sans-serif] text-lg font-extrabold tracking-tight text-foreground">
                  Reserve Your Cab
                </h2>
                <Badge
                  variant="secondary"
                  className="bg-[#005445]/10 text-[#005445] dark:bg-[#E5F76D]/15 dark:text-[#E5F76D] border-0 text-[10px] font-bold px-2 py-0.5 shrink-0"
                >
                  Instant Quote
                </Badge>
              </div>

              {/* Compact Click & Swipe Service Selector Tabs */}
              <div
                className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-muted/70 border border-border/70 select-none cursor-grab active:cursor-grabbing"
                onMouseDown={(e) => handleSwipeStart(e.clientX)}
                onMouseUp={(e) => handleSwipeEnd(e.clientX)}
              >
                {SERVICE_TABS.map((tab) => {
                  const active = activeTab === tab.id;
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => selectService(tab.id)}
                      className={`flex items-center justify-center gap-1 py-1.5 px-1 rounded-lg text-[11px] font-bold transition-all ${
                        active
                          ? "bg-[#005445] text-[#E5F76D] shadow-sm"
                          : "text-muted-foreground hover:text-foreground hover:bg-background/50"
                      }`}
                    >
                      <Icon className="h-3 w-3 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

            {/* Mode-Specific Controls */}
            {activeTab === "airport" && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAirportSubType("drop")}
                    className={`py-1.5 rounded-lg text-xs font-bold border transition ${
                      airportSubType === "drop"
                        ? "bg-[#005445] text-white border-[#005445]"
                        : "bg-background text-foreground border-border"
                    }`}
                  >
                    ✈ Airport Drop
                  </button>
                  <button
                    type="button"
                    onClick={() => setAirportSubType("pickup")}
                    className={`py-1.5 rounded-lg text-xs font-bold border transition ${
                      airportSubType === "pickup"
                        ? "bg-[#005445] text-white border-[#005445]"
                        : "bg-background text-foreground border-border"
                    }`}
                  >
                    🛬 Airport Pickup
                  </button>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-semibold text-[#005445] dark:text-[#E5F76D]">
                    Airport Terminal
                  </Label>
                  <select
                    value={airportCode}
                    onChange={(e) => setAirportCode(e.target.value)}
                    className="w-full h-10 rounded-xl border border-input bg-background px-3 text-xs font-medium text-foreground"
                  >
                    {DEFAULT_AIRPORTS.map((a) => (
                      <option key={a.code} value={a.code}>
                        {a.code} — {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {activeTab === "outstation" && (
              <div className="flex items-center justify-between gap-2">
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOutstationTripType("round_trip")}
                    className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                      effectiveOutstationTripType === "round_trip"
                        ? "bg-[#005445] text-white border-[#005445]"
                        : "bg-background text-foreground border-border"
                    }`}
                  >
                    Round Trip
                  </button>
                  {fareSettings.outstation_one_way_enabled ? (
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
                      className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                        effectiveOutstationTripType === "one_way"
                          ? "bg-[#005445] text-white border-[#005445]"
                          : "bg-background text-foreground border-border"
                      }`}
                    >
                      One Way
                    </button>
                  ) : (
                    <Badge variant="outline" className="text-[10px]">
                      Round Trip Only
                    </Badge>
                  )}
                </div>

                {stops.length < 5 && (
                  <button
                    type="button"
                    onClick={() =>
                      setStops((prev) => [
                        ...prev,
                        { id: `split-stop-${Date.now()}-${prev.length}`, text: "", data: null },
                      ])
                    }
                    className="text-[11px] font-bold text-[#005445] dark:text-[#E5F76D] hover:underline inline-flex items-center gap-0.5"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Stop
                  </button>
                )}
              </div>
            )}

            {activeTab === "local" && (
              <div className="grid grid-cols-3 gap-1.5">
                {LOCAL_HOURLY_PKGS.map((pkg) => (
                  <button
                    key={pkg.key}
                    type="button"
                    onClick={() => setLocalPkg(pkg.key)}
                    className={`py-1.5 rounded-lg text-[11px] font-bold border transition ${
                      localPkg === pkg.key
                        ? "bg-[#005445] text-white border-[#005445]"
                        : "bg-background text-foreground border-border"
                    }`}
                  >
                    {pkg.label}
                  </button>
                ))}
              </div>
            )}

            {/* Pickup / Stops / Drop Inputs (Search OR Visual Map Picker) */}
            <div className="space-y-2.5">
              {!(activeTab === "airport" && airportSubType === "pickup") && (
                <LocationAutocomplete
                  label={
                    activeTab === "airport"
                      ? "Pickup Address *"
                      : activeTab === "outstation"
                      ? "Pickup Location (Bangalore) *"
                      : "Pickup Location *"
                  }
                  value={pickupText}
                  placeholder={
                    activeTab === "outstation"
                      ? "Search Bangalore pickup or tap Pick on Map..."
                      : "Type address or tap Pick on Map..."
                  }
                  restrictToCity={activeTab === "outstation" ? "bangalore" : selectedCity}
                  showMap={false}
                  allowMapModal={true}
                  onClear={() => {
                    setPickup(null);
                    setPickupText("");
                  }}
                  onChange={(loc) => {
                    setPickup(loc);
                    setPickupText(loc.address);
                  }}
                />
              )}

              {activeTab === "p2p" && (
                <div className="flex justify-center -my-1">
                  <button
                    type="button"
                    onClick={handleSwapLocations}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-border bg-muted/50 hover:bg-muted text-[10px] font-semibold text-muted-foreground hover:text-foreground transition-colors"
                    title="Swap Pickup & Destination"
                  >
                    <ArrowUpDown className="h-3 w-3 text-[#005445] dark:text-[#E5F76D]" />
                    Swap Route
                  </button>
                </div>
              )}

              {activeTab === "outstation" && stops.length > 0 && (
                <div className="space-y-2 pl-2 border-l-2 border-dashed border-[#005445]/30">
                  {stops.map((s, idx) => (
                    <div key={s.id} className="flex items-end gap-1">
                      <div className="flex-1 min-w-0">
                        <LocationAutocomplete
                          label={`Stop ${idx + 1}`}
                          value={s.text}
                          placeholder={`Type or pick stop ${idx + 1}...`}
                          restrictToCity={null}
                          showMap={false}
                          allowMapModal={true}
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
                        className="h-9 w-8 shrink-0 text-muted-foreground hover:text-destructive"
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

              {activeTab !== "local" &&
                !(activeTab === "airport" && airportSubType === "drop") && (
                  <LocationAutocomplete
                    label={
                      activeTab === "airport"
                        ? "Drop Address *"
                        : "Destination *"
                    }
                    value={dropText}
                    placeholder="Type destination or tap Pick on Map..."
                    restrictToCity={activeTab === "outstation" ? null : selectedCity}
                    showMap={false}
                    allowMapModal={true}
                    onClear={() => {
                      setDrop(null);
                      setDropText("");
                    }}
                    onChange={(loc) => {
                      setDrop(loc);
                      setDropText(loc.address);
                    }}
                  />
                )}
            </div>

            {/* Date & Time Grid (matching screenshot's Check In -> Check Out layout) */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-foreground">
                  Pickup Date
                </Label>
                <DatePickerPopover
                  value={travelDate}
                  onChange={(next) => {
                    setTravelDate(next);
                    if (returnDate < next) setReturnDate(next);
                  }}
                  minDate={new Date(minDate + "T00:00:00")}
                  placeholder="Select date"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-foreground">
                  Pickup Time
                </Label>
                <CabTimeSlotPicker
                  value={pickupTime}
                  onChange={setPickupTime}
                  slots={timeSlots}
                  placeholder="Select time"
                />
              </div>
            </div>

            {activeTab === "outstation" &&
              effectiveOutstationTripType === "round_trip" && (
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold text-foreground">
                      Return Date ({tripDays}d)
                    </Label>
                    <DatePickerPopover
                      value={returnDate}
                      onChange={setReturnDate}
                      minDate={new Date(travelDate + "T00:00:00")}
                      placeholder="Return date"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold text-foreground">
                      Return Time
                    </Label>
                    <CabTimeSlotPicker
                      value={returnTime}
                      onChange={setReturnTime}
                      slots={returnTimeSlots}
                      placeholder="Return time"
                    />
                  </div>
                  <div className="col-span-2 flex items-center gap-1.5 rounded-lg bg-[#005445]/5 border border-[#005445]/15 px-2.5 py-1 text-[11px] text-foreground">
                    <Navigation className="h-3 w-3 shrink-0 text-[#005445]" />
                    <span className="truncate">
                      <span className="font-semibold text-[#005445] dark:text-[#E5F76D]">
                        Return to Bangalore:
                      </span>{" "}
                      {pickup ? pickup.address : "Same Bangalore pickup point"}
                    </span>
                  </div>
                </div>
              )}

            {/* Compact Visual Vehicle Tier Selector */}
            <div className="space-y-1.5">
              <div className="grid grid-cols-3 gap-1.5">
                {(["Sedan", "MUV", "SUV"] as const).map((cat) => {
                  const active = (activeTab === "outstation" ? selectedCategory : localCat) === cat;
                  const meta = VEHICLE_TIER_INFO[cat];
                  const tierPrice = getQuickCategoryPrice(cat);
                  return (
                    <button
                      key={`tier-${cat}`}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`flex flex-col items-center py-1.5 px-1.5 rounded-xl border-2 text-center transition-all ${
                        active
                          ? "border-[#005445] bg-[#005445]/6 shadow-sm"
                          : "border-border bg-background hover:border-[#005445]/35"
                      }`}
                    >
                      <img src={meta.img} alt={cat} className="h-6 w-10 object-contain" />
                      <span className="text-[11px] font-bold text-foreground leading-tight mt-0.5">
                        {cat} <span className="font-normal text-muted-foreground">· {meta.seats}</span>
                      </span>
                      <span className="text-[11px] font-extrabold text-[#005445] dark:text-[#E5F76D]">
                        ₹{tierPrice.toLocaleString("en-IN")}
                      </span>
                    </button>
                  );
                })}
              </div>

              {activeTab === "outstation" && (
                <div className="grid grid-cols-2 gap-1.5">
                  {(["Tempo Traveller", "Urbania"] as const).map((cat) => {
                    const active = selectedCategory === cat;
                    const oneWayBlocked =
                      effectiveOutstationTripType === "one_way" &&
                      !isVehicleOneWayAllowed(cat, fareSettings);
                    const tierPrice = getQuickCategoryPrice(cat);
                    return (
                      <button
                        key={`tier-${cat}`}
                        type="button"
                        onClick={() => {
                          if (oneWayBlocked) {
                            setOutstationTripType("round_trip");
                            toast.info(
                              `${cat} is Round Trip only. Switched to Round Trip.`
                            );
                          }
                          setSelectedCategory(cat);
                        }}
                        className={`flex items-center justify-between px-2 py-1.5 rounded-xl border text-left transition-all ${
                          active
                            ? "border-[#005445] bg-[#005445]/8 shadow-sm"
                            : "border-border bg-background hover:border-[#005445]/35"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold text-foreground truncate">{cat}</p>
                          <p className="text-[9px] text-muted-foreground">
                            {VEHICLE_TIER_INFO[cat].seats}
                            {oneWayBlocked ? " · RT" : ""}
                          </p>
                        </div>
                        <span className="text-[10px] font-extrabold text-[#005445] dark:text-[#E5F76D] shrink-0">
                          ₹{tierPrice.toLocaleString("en-IN")}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Compact Route Distance Pill */}
            {(calculatingRoute || routeInfo) && (
              <div className="flex items-center justify-between text-[11px] px-2.5 py-1.5 rounded-lg bg-muted/50 border border-border/70">
                {calculatingRoute ? (
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    <Loader2 className="h-3 w-3 animate-spin text-[#005445]" />
                    Calculating route distance...
                  </span>
                ) : routeInfo ? (
                  <>
                    <span className="font-semibold text-[#005445] dark:text-[#E5F76D] flex items-center gap-1">
                      <Navigation className="h-3 w-3" />
                      {routeInfo.distanceKm} km • ~{routeInfo.durationMins} mins
                    </span>
                    <span className="text-muted-foreground">
                      {routeInfo.provider === "ola_maps" ||
                      routeInfo.provider === "ola_cache"
                        ? "Live Route"
                        : "Road Est."}
                    </span>
                  </>
                ) : null}
              </div>
            )}

            {/* Streamlined Fare Total & Fees Line */}
            <div className="pt-2 border-t border-border/80 space-y-1 text-xs">
              <div className="flex justify-between items-center text-[11px] text-muted-foreground">
                <span>
                  {activeFareInfo.labelLine1}
                  {activeFareInfo.platformFee > 0
                    ? ` + ₹${activeFareInfo.platformFee} fee`
                    : ""}
                </span>
                <span className="font-medium text-foreground">
                  {activeFareInfo.extraVal > 0 || activeFareInfo.secondaryVal > 0 || activeFareInfo.nightCharge > 0
                    ? `Base ₹${activeFareInfo.subtotal.toLocaleString("en-IN")}`
                    : `₹${activeFareInfo.subtotal.toLocaleString("en-IN")}`}
                </span>
              </div>
              <div className="flex justify-between items-baseline">
                <span className="font-bold text-sm text-foreground">
                  {activeFareInfo.needsRoute ? "Est. Total" : "Total Payable"}
                </span>
                <span className="font-black text-lg text-[#005445] dark:text-[#E5F76D]">
                  ₹{activeFareInfo.grandTotal.toLocaleString("en-IN")}
                </span>
              </div>
            </div>

            {/* Single-Row Compact Checkout + WhatsApp Actions */}
            <div className="flex items-center gap-2 pt-0.5">
              <Button
                type="button"
                variant="outline"
                onClick={handleBookWhatsApp}
                className="h-10 px-3.5 rounded-full border-[#005445]/30 text-[#005445] dark:text-[#E5F76D] text-xs font-bold shrink-0"
                title="Get Instant Quote on WhatsApp"
              >
                <MessageCircle className="h-4 w-4 mr-1" />
                WhatsApp
              </Button>
              <Button
                type="button"
                onClick={handleProceedCheckout}
                className="flex-1 h-10 rounded-full bg-[#005445] hover:bg-[#004438] text-white font-bold text-xs sm:text-sm shadow-sm"
              >
                <Car className="h-4 w-4 mr-1.5 text-[#E5F76D]" />
                Checkout
              </Button>
            </div>
            </div>
          </div>

          {/* ═══════════════════════════════════════════════════════════════
              RIGHT COLUMN: CORNER-ROUNDED SLIDESHOW (DESKTOP ONLY)
                            + SERVICE DETAILS, CAB FEATURES & BOOKING RULES
             ═══════════════════════════════════════════════════════════════ */}
          <div className="space-y-6 min-w-0">
            {/* Corner-Rounded Image Slideshow — HIDDEN ON MOBILE DEVICES (< lg) */}
            <div className="hidden lg:block relative rounded-3xl overflow-hidden border border-border/60 shadow-medium h-[420px] xl:h-[460px] bg-muted">
              <AnimatePresence mode="sync">
                <motion.img
                  key={activeSlide.id}
                  src={activeSlide.src}
                  alt={activeSlide.alt}
                  initial={{ opacity: 0, scale: 1.03 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.7, ease: "easeOut" }}
                  className="absolute inset-0 w-full h-full object-cover object-center"
                />
              </AnimatePresence>

              {/* Soft vignette for crisp foreground pills */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent pointer-events-none" />

              {/* Bottom-Left Service Pill Buttons & Optional Custom Slide CTA */}
              {(sliderCfg.show_service_pills || Boolean(activeSlide.ctaLabel?.trim())) && (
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
              {sliderCfg.show_thumbnails && activeSlides.length > 1 && (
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

            {/* Service Headline & Overview directly below slideshow */}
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
                    Outstation minimum: {fareSettings.min_km_per_day} km/day + ₹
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
                    Night allowance (₹{fareSettings.night_charge}) applies between{" "}
                    {fareSettings.night_start_hour}:00 and {fareSettings.night_end_hour}:00 hrs
                  </span>
                </div>
              </div>
            </div>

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
