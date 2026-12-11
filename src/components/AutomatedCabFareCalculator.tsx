import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { addDays, differenceInCalendarDays, format } from "date-fns";
import {
  ArrowRight,
  ArrowUpDown,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Plane,
  Plus,
  Route,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { DatePickerPopover } from "@/components/ui/date-picker";
import { CabTimeSlotPicker } from "@/components/ui/cab-time-picker";
import LocationAutocomplete, { LocationData } from "@/components/LocationAutocomplete";
import {
  CabFareSettings,
  DEFAULT_CAB_FARE_SETTINGS,
  LocalCabCategory,
  LocalPackageKey,
  OutstationCabCategory,
  OlaRouteDistance,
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
import {
  CabFleetConfig,
  CAB_FLEET_UPDATED_EVENT,
  fetchCabFleetConfig,
  getCategoryModelMeta,
  readCachedCabFleetConfig,
} from "@/lib/cabFleetConfig";
import sedanImg from "@/assets/sedan.png";
import muvImg from "@/assets/muv.png";
import suvImg from "@/assets/suv.png";

export type CalculatorMode = "outstation" | "local" | "airport";

export interface CalculatorPrefillPayload {
  mode?: CalculatorMode;
  pickup?: LocationData | null;
  drop?: LocationData | null;
  travelDate?: string;
  pickupTime?: string;
  category?: OutstationCabCategory;
  airportSubType?: "drop" | "pickup";
  airportCode?: string;
  nonce: number;
}

interface AutomatedCabFareCalculatorProps {
  id?: string;
  defaultMode?: CalculatorMode;
  allowModeSwitch?: boolean;
  allowedModes?: CalculatorMode[];
  externalPrefill?: CalculatorPrefillPayload | null;
  title?: string;
  subtitle?: string;
}

const VEHICLE_META: Record<
  OutstationCabCategory,
  { img: string; seats: string; desc: string }
> = {
  Sedan: { img: sedanImg, seats: "4 Seats", desc: "Dzire / Etios / Amaze" },
  MUV: { img: muvImg, seats: "6 Seats", desc: "Ertiga / Carens" },
  SUV: { img: suvImg, seats: "7 Seats", desc: "Innova Crysta / Hycross" },
  "Tempo Traveller": {
    img: suvImg,
    seats: "12-17 Seats",
    desc: "AC Pushback Group Van",
  },
  Urbania: {
    img: suvImg,
    seats: "14-16 Seats",
    desc: "Force Urbania Luxury Van",
  },
};

const LOCAL_PACKAGES: Array<{ key: LocalPackageKey; label: string }> = [
  { key: "4h_40km", label: "4 Hrs / 40 KM" },
  { key: "8h_80km", label: "8 Hrs / 80 KM" },
  { key: "12h_120km", label: "12 Hrs / 120 KM" },
  { key: "point_to_point", label: "Point-to-Point" },
];

export default function AutomatedCabFareCalculator({
  id,
  defaultMode = "outstation",
  allowModeSwitch = true,
  allowedModes = ["outstation", "local", "airport"],
  externalPrefill,
  title,
  subtitle,
}: AutomatedCabFareCalculatorProps) {
  const navigate = useNavigate();
  const { selectedCity } = useCity();

  const [mode, setMode] = useState<CalculatorMode>(defaultMode);
  const [tripType, setTripType] = useState<"one_way" | "round_trip">("round_trip");
  const [localPkg, setLocalPkg] = useState<LocalPackageKey>("8h_80km");
  const [airportSubType, setAirportSubType] = useState<"drop" | "pickup">("drop");
  const [airportCode, setAirportCode] = useState<string>(() =>
    selectedCity === "bangalore" ? "BLR" : "HYD"
  );
  const [showGroupVans, setShowGroupVans] = useState(false);

  const selectedAirport = useMemo(
    () =>
      DEFAULT_AIRPORTS.find((a) => a.code === airportCode) ?? DEFAULT_AIRPORTS[0],
    [airportCode]
  );

  useEffect(() => {
    if (selectedCity === "bangalore") setAirportCode("BLR");
    else if (selectedCity === "hyderabad") setAirportCode("HYD");
  }, [selectedCity]);

  const [fareSettings, setFareSettings] = useState<CabFareSettings>(
    DEFAULT_CAB_FARE_SETTINGS
  );
  const [cabFleetConfig, setCabFleetConfig] = useState<CabFleetConfig>(() =>
    readCachedCabFleetConfig()
  );
  const [timingSettings, setTimingSettings] = useState<CabTimingSettings>(
    DEFAULT_CAB_TIMING_SETTINGS
  );
  const [adminHostId, setAdminHostId] = useState<string>("");

  const minDate = useMemo(() => getMinCabBookingDate(timingSettings), [timingSettings]);
  const [travelDate, setTravelDate] = useState<string>(
    format(addDays(new Date(), 1), "yyyy-MM-dd")
  );
  const [returnDate, setReturnDate] = useState<string>(
    format(addDays(new Date(), 2), "yyyy-MM-dd")
  );
  const [pickupTime, setPickupTime] = useState<string>("08:00");

  const [pickup, setPickup] = useState<LocationData | null>(null);
  const [drop, setDrop] = useState<LocationData | null>(null);
  const [pickupText, setPickupText] = useState("");
  const [dropText, setDropText] = useState("");

  useEffect(() => {
    if (!externalPrefill) return;
    if (externalPrefill.mode && allowedModes.includes(externalPrefill.mode)) {
      setMode(externalPrefill.mode);
    }
    if (externalPrefill.pickup) {
      setPickup(externalPrefill.pickup);
      setPickupText(externalPrefill.pickup.address);
    }
    if (externalPrefill.drop) {
      setDrop(externalPrefill.drop);
      setDropText(externalPrefill.drop.address);
    }
    if (externalPrefill.travelDate) {
      setTravelDate(externalPrefill.travelDate);
    }
    if (externalPrefill.pickupTime) {
      setPickupTime(externalPrefill.pickupTime);
    }
    if (externalPrefill.airportSubType) {
      setAirportSubType(externalPrefill.airportSubType);
    }
    if (externalPrefill.airportCode) {
      setAirportCode(externalPrefill.airportCode);
    }
    if (externalPrefill.category) {
      setSelectedCategory(externalPrefill.category);
      if (
        externalPrefill.category === "Tempo Traveller" ||
        externalPrefill.category === "Urbania"
      ) {
        setShowGroupVans(true);
      }
    }
  }, [externalPrefill, allowedModes]);
  const [stops, setStops] = useState<
    Array<{ id: string; text: string; data: LocationData | null }>
  >([]);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");

  const [routeInfo, setRouteInfo] = useState<OlaRouteDistance | null>(null);
  const [calculatingRoute, setCalculatingRoute] = useState(false);
  const [selectedCategory, setSelectedCategory] =
    useState<OutstationCabCategory>("Sedan");

  const resolvedWaypoints = useMemo(
    () =>
      mode === "outstation"
        ? stops
            .map((s) => s.data)
            .filter((d): d is LocationData => Boolean(d))
            .map((d) => ({ lat: d.lat, lng: d.lng, address: d.address }))
        : [],
    [mode, stops]
  );

  // Enforce global and per-vehicle one-way rules whenever settings or vehicle change
  useEffect(() => {
    if (!fareSettings.outstation_one_way_enabled && tripType === "one_way") {
      setTripType("round_trip");
    }
  }, [fareSettings.outstation_one_way_enabled, tripType]);

  useEffect(() => {
    setTravelDate((prev) => (prev < minDate ? minDate : prev));
    setReturnDate((prev) => (prev < minDate ? minDate : prev));
  }, [minDate]);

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

  const visibleLocalPackages = useMemo(() => {
    const bc = cabFleetConfig.bookingCard;
    return LOCAL_PACKAGES.filter((pkg) => {
      if (pkg.key === "point_to_point") return bc.enableP2P;
      if (pkg.key === "4h_40km") return bc.enableLocal4h;
      if (pkg.key === "8h_80km") return bc.enableLocal8h;
      if (pkg.key === "12h_120km") return bc.enableLocal12h;
      return true;
    });
  }, [cabFleetConfig]);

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

    supabase
      .from("cab_timing_settings")
      .select("same_day_restrictions_enabled, min_advance_hours, available_time_slots, blocked_time_slots")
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
        if (mounted && data?.user_id) {
          setAdminHostId(data.user_id);
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  const timeSlots = useMemo(
    () => getFilteredCabTimeSlots(travelDate, timingSettings),
    [travelDate, timingSettings]
  );

  useEffect(() => {
    if (timeSlots.length > 0 && !timeSlots.some((s) => s.value === pickupTime)) {
      setPickupTime(timeSlots[0].value);
    }
  }, [timeSlots, pickupTime]);

  const resolvedOrigin = useMemo<LocationData | null>(() => {
    if (mode === "airport" && airportSubType === "pickup") {
      return {
        address: selectedAirport.name,
        lat: selectedAirport.latitude,
        lng: selectedAirport.longitude,
        placeId: selectedAirport.place_id,
      };
    }
    return pickup;
  }, [mode, airportSubType, selectedAirport, pickup]);

  const resolvedDestination = useMemo<LocationData | null>(() => {
    if (mode === "airport" && airportSubType === "drop") {
      return {
        address: selectedAirport.name,
        lat: selectedAirport.latitude,
        lng: selectedAirport.longitude,
        placeId: selectedAirport.place_id,
      };
    }
    return drop;
  }, [mode, airportSubType, selectedAirport, drop]);

  // Automatic Ola Maps route distance calculation when pickup, stops, & drop change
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

  const hardMaxDays = tripType === "round_trip" ? 5 : 2;
  const tripDays = useMemo(() => {
    if (mode !== "outstation") return 1;
    const oneWayKm = routeInfo?.distanceKm ?? 0;
    const totalKm = tripType === "round_trip" ? oneWayKm * 2 : oneWayKm;
    const minReqDays = Math.min(hardMaxDays, Math.max(1, Math.ceil(totalKm / 400)));
    if (tripType === "one_way") return minReqDays;
    if (!travelDate || !returnDate) return minReqDays;
    const diff = differenceInCalendarDays(
      new Date(returnDate + "T00:00:00"),
      new Date(travelDate + "T00:00:00")
    );
    return Math.min(hardMaxDays, Math.max(minReqDays, diff + 1));
  }, [mode, tripType, travelDate, returnDate, routeInfo?.distanceKm, hardMaxDays]);

  const displayedOutstationCategories = useMemo<OutstationCabCategory[]>(
    () =>
      showGroupVans
        ? ["Sedan", "MUV", "SUV", "Tempo Traveller", "Urbania"]
        : ["Sedan", "MUV", "SUV"],
    [showGroupVans]
  );

  const localCategories = useMemo<LocalCabCategory[]>(
    () => ["Sedan", "MUV", "SUV"],
    []
  );

  const outstationQuotes = useMemo(() => {
    if (!routeInfo) return [];
    return displayedOutstationCategories.map((cat) =>
      calculateOutstationFare({
        oneWayDistanceKm: routeInfo.distanceKm,
        tripType,
        days: tripDays,
        pickupTime,
        category: cat,
        settings: fareSettings,
      })
    );
  }, [routeInfo, tripType, tripDays, pickupTime, fareSettings, displayedOutstationCategories]);

  const localQuotes = useMemo(() => {
    return localCategories.map((cat) =>
      calculateLocalFare({
        category: cat,
        packageKey: localPkg,
        distanceKm: routeInfo?.distanceKm ?? 0,
        pickupTime,
        settings: fareSettings,
      })
    );
  }, [localCategories, localPkg, routeInfo?.distanceKm, pickupTime, fareSettings]);

  const airportQuotes = useMemo(() => {
    return localCategories.map((cat) =>
      calculateAirportFare({
        category: cat,
        tripSubType: airportSubType,
        distanceKm: routeInfo?.distanceKm ?? 0,
        pickupTime,
        settings: fareSettings,
      })
    );
  }, [localCategories, airportSubType, routeInfo?.distanceKm, pickupTime, fareSettings]);

  const activeOutstationBreakdown =
    outstationQuotes.find((q) => q.category === selectedCategory) ??
    outstationQuotes[0];

  const activeLocalCategory: LocalCabCategory =
    selectedCategory === "Sedan" ||
    selectedCategory === "MUV" ||
    selectedCategory === "SUV"
      ? selectedCategory
      : "Sedan";

  const activeLocalBreakdown =
    localQuotes.find((q) => q.category === activeLocalCategory) ?? localQuotes[0];

  const activeAirportBreakdown =
    airportQuotes.find((q) => q.category === activeLocalCategory) ?? airportQuotes[0];

  const formatDuration = (mins: number) => {
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    if (hrs === 0) return `${rem} mins`;
    return `${hrs} hr${hrs > 1 ? "s" : ""} ${rem > 0 ? `${rem}m` : ""}`;
  };

  const effectiveTripType: "one_way" | "round_trip" =
    fareSettings.outstation_one_way_enabled ? tripType : "round_trip";

  const canBookOutstation = Boolean(
    pickup &&
      drop &&
      routeInfo &&
      travelDate &&
      activeOutstationBreakdown &&
      (effectiveTripType === "round_trip" || activeOutstationBreakdown.oneWayAllowed)
  );
  const canBookLocal = Boolean(
    pickup &&
      travelDate &&
      (localPkg !== "point_to_point" || (drop && routeInfo))
  );
  const canBookAirport = Boolean(
    resolvedOrigin && resolvedDestination && routeInfo && travelDate
  );

  const handleBookOnline = () => {
    if (mode === "airport") {
      if (!canBookAirport || !activeAirportBreakdown || !resolvedOrigin || !resolvedDestination) {
        return;
      }
      const fare = activeAirportBreakdown.totalFare;
      const platformFee = activeAirportBreakdown.platformFee;
      const grandTotal = activeAirportBreakdown.grandTotal;
      const bookingDetails = {
        listingType: "vehicle" as const,
        listingCouponType: "cabs" as const,
        hostId: adminHostId || "00000000-0000-0000-0000-000000000000",
        listingTitle: `${
          airportSubType === "pickup" ? "Airport Pickup" : "Airport Drop"
        } - ${activeAirportBreakdown.category}`,
        listingImage: VEHICLE_META[activeAirportBreakdown.category].img,
        currencySymbol: "₹",
        unitLabel: "Trip",
        unitPrice: fare,
        quantity: 1,
        startDate: new Date(travelDate + "T00:00:00").toISOString(),
        endDate: new Date(travelDate + "T00:00:00").toISOString(),
        description: `${resolvedOrigin.address} to ${resolvedDestination.address} • ${routeInfo?.distanceKm ?? 0} km`,
        subtotal: fare,
        discount: 0,
        serviceFee: platformFee,
        total: grandTotal,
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
          cab_type: activeAirportBreakdown.category,
          fare_amount: grandTotal,
          parking_charge: activeAirportBreakdown.parkingCharge,
          platform_fee: platformFee,
          state: selectedCity === "bangalore" ? "Karnataka" : "Telangana",
          distance_km: routeInfo?.distanceKm ?? 0,
          customer_name: customerName.trim() || undefined,
          customer_phone: customerPhone.trim() || undefined,
        },
      };
      navigate("/confirm-and-pay", { state: { booking: bookingDetails } });
      return;
    }

    if (mode === "outstation") {
      if (!canBookOutstation || !activeOutstationBreakdown || !pickup || !drop) return;
      const fare = activeOutstationBreakdown.totalFare;
      const platformFee = activeOutstationBreakdown.platformFee;
      const grandTotal = activeOutstationBreakdown.grandTotal;
      const stateStr = selectedCity === "bangalore" ? "Karnataka" : "Telangana";
      const stopsText =
        resolvedWaypoints.length > 0
          ? ` via ${resolvedWaypoints.map((w) => w.address).join(" -> ")}`
          : "";
      const bookingDetails = {
        listingType: "vehicle" as const,
        listingCouponType: "cabs" as const,
        hostId: adminHostId || "00000000-0000-0000-0000-000000000000",
        listingTitle: `Outstation Cab - ${activeOutstationBreakdown.category} (${
          effectiveTripType === "round_trip" ? "Round Trip" : "One Way"
        })`,
        listingImage: VEHICLE_META[activeOutstationBreakdown.category].img,
        currencySymbol: "₹",
        unitLabel: "Trip",
        unitPrice: fare,
        quantity: 1,
        startDate: new Date(travelDate + "T00:00:00").toISOString(),
        endDate: new Date(
          (effectiveTripType === "round_trip" ? returnDate : travelDate) + "T00:00:00"
        ).toISOString(),
        description: `${pickup.address}${stopsText} to ${drop.address} • ${routeInfo?.distanceKm ?? 0} km (${activeOutstationBreakdown.includedKmNote})`,
        subtotal: fare,
        discount: 0,
        serviceFee: platformFee,
        total: grandTotal,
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
          return_date: effectiveTripType === "round_trip" ? returnDate : undefined,
          return_location: effectiveTripType === "round_trip" ? pickup.address : undefined,
          cab_type: activeOutstationBreakdown.category,
          fare_amount: grandTotal,
          platform_fee: platformFee,
          state: stateStr,
          distance_km: activeOutstationBreakdown.effectiveBillableKm,
          customer_name: customerName.trim() || undefined,
          customer_phone: customerPhone.trim() || undefined,
        },
      };
      navigate("/confirm-and-pay", { state: { booking: bookingDetails } });
      return;
    }

    if (!canBookLocal || !activeLocalBreakdown || !pickup) return;
    const fare = activeLocalBreakdown.totalFare;
    const platformFee = activeLocalBreakdown.platformFee;
    const grandTotal = activeLocalBreakdown.grandTotal;
    const bookingDetails = {
      listingType: "vehicle" as const,
      listingCouponType: "cabs" as const,
      hostId: adminHostId || "00000000-0000-0000-0000-000000000000",
      listingTitle: `Local Cab (${activeLocalBreakdown.label}) - ${activeLocalBreakdown.category}`,
      listingImage: VEHICLE_META[activeLocalBreakdown.category].img,
      currencySymbol: "₹",
      unitLabel: "Trip",
      unitPrice: fare,
      quantity: 1,
      startDate: new Date(travelDate + "T00:00:00").toISOString(),
      endDate: new Date(travelDate + "T00:00:00").toISOString(),
      description: `${pickup.address}${drop ? ` to ${drop.address}` : ""} • ${activeLocalBreakdown.label}`,
      subtotal: fare,
      discount: 0,
      serviceFee: platformFee,
      total: grandTotal,
      cabDetails: {
        booking_source: "local_cab",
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
        cab_type: activeLocalBreakdown.category,
        fare_amount: grandTotal,
        platform_fee: platformFee,
        state: selectedCity === "bangalore" ? "Karnataka" : "Telangana",
        distance_km: routeInfo?.distanceKm ?? 0,
        customer_name: customerName.trim() || undefined,
        customer_phone: customerPhone.trim() || undefined,
      },
    };
    navigate("/confirm-and-pay", { state: { booking: bookingDetails } });
  };

  const handleBookWhatsApp = () => {
    const fare =
      mode === "outstation"
        ? activeOutstationBreakdown?.totalFare
        : mode === "airport"
        ? activeAirportBreakdown?.totalFare
        : activeLocalBreakdown?.totalFare;
    const platformFee =
      mode === "outstation"
        ? activeOutstationBreakdown?.platformFee ?? 0
        : mode === "airport"
        ? activeAirportBreakdown?.platformFee ?? 0
        : activeLocalBreakdown?.platformFee ?? 0;
    const grandTotal =
      mode === "outstation"
        ? activeOutstationBreakdown?.grandTotal
        : mode === "airport"
        ? activeAirportBreakdown?.grandTotal
        : activeLocalBreakdown?.grandTotal;
    const cab =
      mode === "outstation"
        ? activeOutstationBreakdown?.category
        : activeLocalCategory;
    const lines = [
      `Hi Xplorwing! I'd like to confirm an automated cab quote:`,
      `• Service: ${
        mode === "outstation"
          ? `Outstation (${effectiveTripType === "round_trip" ? "Round Trip" : "One Way"})`
          : mode === "airport"
          ? `Airport ${airportSubType === "pickup" ? "Pickup" : "Drop"}`
          : `Local (${activeLocalBreakdown.label})`
      }`,
      resolvedOrigin ? `• Pickup: ${resolvedOrigin.address}` : "",
      ...(resolvedWaypoints.length > 0
        ? resolvedWaypoints.map((w, idx) => `• Stop ${idx + 1}: ${w.address}`)
        : []),
      resolvedDestination ? `• Drop: ${resolvedDestination.address}` : "",
      routeInfo ? `• Route Distance: ${routeInfo.distanceKm} km (~${formatDuration(routeInfo.durationMins)})` : "",
      `• Date: ${travelDate} at ${pickupTime}`,
      mode === "outstation" && effectiveTripType === "round_trip"
        ? `• Return Date: ${returnDate} (${tripDays} days)${
            resolvedOrigin ? ` • Return to: ${resolvedOrigin.address}` : " • Back to Bangalore"
          }`
        : "",
      `• Cab: ${cab}`,
      fare ? `• Cab Fare: ₹${fare.toLocaleString("en-IN")}` : "",
      platformFee > 0 ? `• Platform Fee: ₹${platformFee.toLocaleString("en-IN")}` : "",
      grandTotal ? `• Total Estimated Fare: ₹${grandTotal.toLocaleString("en-IN")}` : "",
      customerName ? `• Name: ${customerName}` : "",
      customerPhone ? `• Phone: ${customerPhone}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    window.open(
      `https://wa.me/919492986413?text=${encodeURIComponent(lines)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const allowAirportMode =
    allowedModes.includes("airport") && cabFleetConfig.bookingCard.enableAirportTransfer;

  return (
    <Card
      id={id}
      className="overflow-hidden rounded-[28px] border border-[#005445]/15 bg-gradient-to-b from-[#005445] via-[#005445] to-[#003b30] p-3 sm:p-5 md:p-6 shadow-2xl mb-8 text-left scroll-mt-24"
    >
      {/* Top Header + Segmented Pill Switcher (Inspired by modern travel search UI) */}
      <div className="flex flex-col items-center text-center gap-3 mb-4 sm:mb-5 px-1">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-[#E5F76D] text-[11px] font-bold backdrop-blur-sm">
          <Sparkles className="h-3.5 w-3.5" />
          Xplorwing Instant Fare Engine
        </div>
        <div>
          <h3 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
            {title || cabFleetConfig.bookingCard.cardTitle ||
              (mode === "outstation"
                ? "Instant Outstation Taxi Fare Calculator"
                : mode === "airport"
                ? "Book Your Airport Transfer"
                : "Book Your Local Hourly Cab")}
          </h3>
          <p className="text-xs sm:text-sm text-white/80 mt-0.5 max-w-xl mx-auto">
            {subtitle || cabFleetConfig.bookingCard.cardSubtitle ||
              "Transparent automated fares with verified chauffeurs."}
          </p>
        </div>

        {allowModeSwitch && allowedModes.length > 1 && (
          <div className="w-full max-w-md mx-auto rounded-full bg-white/15 p-1 backdrop-blur-md border border-white/15 flex items-center gap-1">
            {allowedModes.includes("outstation") && (
              <button
                type="button"
                onClick={() => setMode("outstation")}
                className={`flex-1 py-2 px-3 rounded-full text-xs sm:text-sm font-bold transition-all ${
                  mode === "outstation"
                    ? "bg-[#E5F76D] text-[#005445] shadow-sm"
                    : "text-white/85 hover:text-white"
                }`}
              >
                Outstation
              </button>
            )}
            {allowedModes.includes("local") && visibleLocalPackages.length > 0 && (
              <button
                type="button"
                onClick={() => setMode("local")}
                className={`flex-1 py-2 px-3 rounded-full text-xs sm:text-sm font-bold transition-all ${
                  mode === "local"
                    ? "bg-[#E5F76D] text-[#005445] shadow-sm"
                    : "text-white/85 hover:text-white"
                }`}
              >
                Local Hourly
              </button>
            )}
            {allowAirportMode && (
              <button
                type="button"
                onClick={() => setMode("airport")}
                className={`flex-1 py-2 px-3 rounded-full text-xs sm:text-sm font-bold transition-all ${
                  mode === "airport"
                    ? "bg-[#E5F76D] text-[#005445] shadow-sm"
                    : "text-white/85 hover:text-white"
                }`}
              >
                Airport Transfer
              </button>
            )}
          </div>
        )}
      </div>

      {/* Inner White/Card Search Surface */}
      <div className="rounded-[24px] bg-card text-foreground p-4 sm:p-6 shadow-xl border border-white/20 space-y-5">
        {/* Mode Sub-options */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {mode === "outstation" ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTripType("round_trip")}
                className={`px-4 py-1.5 rounded-full text-xs font-bold border transition-all ${
                  effectiveTripType === "round_trip"
                    ? "bg-[#005445] text-white border-[#005445]"
                    : "bg-background text-foreground border-border hover:bg-muted"
                }`}
              >
                Round Trip
              </button>
              {fareSettings.outstation_one_way_enabled ? (
                <button
                  type="button"
                  onClick={() => {
                    setTripType("one_way");
                    if (!isVehicleOneWayAllowed(selectedCategory, fareSettings)) {
                      setSelectedCategory("Sedan");
                      toast.info(
                        `${selectedCategory} is Round Trip only. Switched vehicle selection to Sedan for One-Way.`
                      );
                    }
                  }}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold border transition-all ${
                    effectiveTripType === "one_way"
                      ? "bg-[#005445] text-white border-[#005445]"
                      : "bg-background text-foreground border-border hover:bg-muted"
                  }`}
                >
                  One Way Drop
                </button>
              ) : (
                <Badge variant="outline" className="text-[11px] font-semibold">
                  Round Trip Only (One-Way disabled)
                </Badge>
              )}
              <button
                type="button"
                onClick={() => setShowGroupVans((prev) => !prev)}
                className="px-3 py-1.5 rounded-full text-xs font-semibold border border-dashed border-[#005445]/40 text-[#005445] dark:text-[#E5F76D] hover:bg-[#005445]/5"
              >
                {showGroupVans ? "Hide Group Vans" : "+ Tempo / Urbania"}
              </button>
              {stops.length < 5 && (
                <button
                  type="button"
                  onClick={() =>
                    setStops((prev) => [
                      ...prev,
                      { id: `stop-${Date.now()}-${prev.length}`, text: "", data: null },
                    ])
                  }
                  className="px-3 py-1.5 rounded-full text-xs font-semibold border border-[#005445]/30 text-[#005445] dark:text-[#E5F76D] hover:bg-[#005445]/5 inline-flex items-center gap-1"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Stop
                </button>
              )}
            </div>
          ) : mode === "airport" ? (
            <div className="flex flex-wrap items-center gap-2 w-full justify-between">
              <div className="inline-flex rounded-full bg-muted p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setAirportSubType("drop")}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
                    airportSubType === "drop"
                      ? "bg-[#005445] text-white shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  ✈ Airport Drop
                </button>
                <button
                  type="button"
                  onClick={() => setAirportSubType("pickup")}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
                    airportSubType === "pickup"
                      ? "bg-[#005445] text-white shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  🛬 Airport Pickup
                </button>
              </div>
              <select
                value={airportCode}
                onChange={(e) => setAirportCode(e.target.value)}
                className="h-9 rounded-full border border-border bg-background px-3.5 text-xs font-semibold text-foreground"
              >
                {DEFAULT_AIRPORTS.map((a) => (
                  <option key={a.code} value={a.code}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {visibleLocalPackages.map((pkg) => (
                <button
                  key={pkg.key}
                  type="button"
                  onClick={() => setLocalPkg(pkg.key)}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold border transition-all ${
                    localPkg === pkg.key
                      ? "bg-[#005445] text-white border-[#005445] shadow-sm"
                      : "bg-background text-foreground border-border hover:bg-muted"
                  }`}
                >
                  {pkg.label}
                </button>
              ))}
            </div>
          )}

          {routeInfo && (
            <div className="flex items-center gap-2 flex-wrap">
              <Badge
                variant="secondary"
                className="bg-emerald-50 text-[#005445] border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800 gap-1.5 py-1 px-2.5 rounded-full"
              >
                <Route className="h-3.5 w-3.5" />
                {routeInfo.distanceKm} km one-way • {formatDuration(routeInfo.durationMins)}
              </Badge>
              <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                <Navigation className="h-3 w-3 text-[#005445]" />
                {routeInfo.provider === "ola_maps" || routeInfo.provider === "ola_cache"
                  ? "Verified Road Route"
                  : routeInfo.provider === "osrm"
                  ? "Road Route (Fallback)"
                  : "Estimated Route"}
              </span>
            </div>
          )}
        </div>

        {/* Stacked From / To Cards with Floating Swap Button (like reference UI) */}
        <div className="relative space-y-2.5">
          <div className="rounded-2xl border border-border/80 bg-background/70 px-3.5 py-2.5">
            {mode === "airport" && airportSubType === "pickup" ? (
              <div className="space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
                  From
                </span>
                <div className="flex items-center gap-2.5 h-9 text-sm font-semibold text-foreground">
                  <Plane className="h-4 w-4 text-[#005445] shrink-0" />
                  <span className="truncate">{selectedAirport.name}</span>
                </div>
              </div>
            ) : (
              <LocationAutocomplete
                label={mode === "outstation" ? "From (Bangalore Pickup) *" : "From (Pickup Location) *"}
                value={pickupText}
                placeholder={
                  mode === "outstation"
                    ? "Search Bangalore pickup address..."
                    : "Search pickup city, landmark, or address..."
                }
                restrictToCity={mode === "outstation" ? "bangalore" : selectedCity}
                showMap={false}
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
          </div>

          {mode === "airport" && (
            <button
              type="button"
              onClick={() => setAirportSubType((prev) => (prev === "drop" ? "pickup" : "drop"))}
              title="Swap Airport Pickup / Drop"
              aria-label="Swap Airport Pickup and Drop"
              className="absolute right-4 top-1/2 -translate-y-1/2 z-10 h-10 w-10 rounded-full bg-[#005445] text-white shadow-lg border-2 border-card flex items-center justify-center hover:scale-105 active:scale-95 transition-transform"
            >
              <ArrowUpDown className="h-4 w-4" />
            </button>
          )}

          <div className="rounded-2xl border border-border/80 bg-background/70 px-3.5 py-2.5">
            {mode === "airport" && airportSubType === "drop" ? (
              <div className="space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
                  To
                </span>
                <div className="flex items-center gap-2.5 h-9 text-sm font-semibold text-foreground">
                  <Plane className="h-4 w-4 text-[#005445] shrink-0" />
                  <span className="truncate">{selectedAirport.name}</span>
                </div>
              </div>
            ) : (
              <LocationAutocomplete
                label={
                  mode === "local" && localPkg !== "point_to_point"
                    ? "To (Primary Area — Optional for Hourly)"
                    : "To (Drop Destination) *"
                }
                value={dropText}
                placeholder="Search drop city, address, or landmark..."
                restrictToCity={mode === "outstation" ? null : selectedCity}
                showMap={false}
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
        </div>

        {/* Intermediate Stops (Outstation) */}
        {mode === "outstation" && stops.length > 0 && (
          <div className="space-y-3 p-3.5 rounded-2xl bg-muted/30 border border-dashed border-[#005445]/25">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#005445] uppercase tracking-wider">
                Intermediate Stops ({stops.length}/5)
              </span>
              {stops.length < 5 && (
                <button
                  type="button"
                  onClick={() =>
                    setStops((prev) => [
                      ...prev,
                      { id: `stop-${Date.now()}-${prev.length}`, text: "", data: null },
                    ])
                  }
                  className="text-xs font-semibold text-[#005445] hover:underline inline-flex items-center gap-1"
                >
                  <Plus className="h-3 w-3" /> Add Another Stop
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {stops.map((stop, idx) => (
                <div key={stop.id} className="relative flex items-end gap-2">
                  <div className="flex-1 min-w-0">
                    <LocationAutocomplete
                      label={`Stop ${idx + 1}`}
                      value={stop.text}
                      placeholder={`Search stopover ${idx + 1}...`}
                      restrictToCity={null}
                      showMap={false}
                      onQueryChange={(text) =>
                        setStops((prev) =>
                          prev.map((s) => (s.id === stop.id ? { ...s, text } : s))
                        )
                      }
                      onChange={(loc) =>
                        setStops((prev) =>
                          prev.map((s) =>
                            s.id === stop.id
                              ? { ...s, text: loc.address, data: loc }
                              : s
                          )
                        )
                      }
                    />
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-10 w-10 shrink-0 text-muted-foreground hover:text-destructive"
                    title="Remove stop"
                    onClick={() =>
                      setStops((prev) => prev.filter((s) => s.id !== stop.id))
                    }
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Pickup Date, Pickup Time & Traveller Info Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-border/80 bg-background/70 px-3.5 py-2.5 space-y-1">
            <Label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
              <Calendar className="h-3 w-3 text-[#005445]" />
              Pickup Date *
            </Label>
            <DatePickerPopover
              value={travelDate}
              onChange={(next) => {
                setTravelDate(next);
                if (returnDate < next) setReturnDate(next);
              }}
              minDate={new Date(minDate + "T00:00:00")}
              placeholder="Select pickup date"
            />
          </div>

          <div className="rounded-2xl border border-border/80 bg-background/70 px-3.5 py-2.5 space-y-1">
            <Label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
              <Clock className="h-3 w-3 text-[#005445]" />
              Pickup Time *
            </Label>
            <CabTimeSlotPicker
              value={pickupTime}
              onChange={setPickupTime}
              slots={timeSlots}
              placeholder="Select pickup time"
            />
          </div>

          {mode === "outstation" && tripType === "round_trip" ? (
            <div className="rounded-2xl border border-border/80 bg-background/70 px-3.5 py-2.5 space-y-1">
              <Label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                <Calendar className="h-3 w-3 text-[#005445]" />
                Return ({tripDays}d)
              </Label>
              <DatePickerPopover
                value={returnDate}
                onChange={setReturnDate}
                minDate={new Date(travelDate + "T00:00:00")}
                placeholder="Select return date"
              />
            </div>
          ) : (
            <div className="rounded-2xl border border-border/80 bg-background/70 px-3.5 py-2.5 space-y-1">
              <Label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                <User className="h-3 w-3 text-[#005445]" />
                Traveller Name
              </Label>
              <Input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Your name"
                className="h-9 rounded-xl border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
              />
            </div>
          )}

          <div className="rounded-2xl border border-border/80 bg-background/70 px-3.5 py-2.5 space-y-1">
            <Label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
              <Phone className="h-3 w-3 text-[#005445]" />
              Mobile Number
            </Label>
            <Input
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="10-digit WhatsApp number"
              className="h-9 rounded-xl border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            />
          </div>
        </div>

        {/* Live Quotes + Visual Cab Model Cards */}
        {calculatingRoute && (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-[#005445]" />
            Calculating live route distance &amp; fares...
          </div>
        )}

        {!calculatingRoute && (mode === "outstation" || mode === "airport") && !routeInfo && (
          <div className="rounded-2xl border border-dashed border-border bg-muted/30 p-5 text-center text-xs sm:text-sm text-muted-foreground">
            <MapPin className="h-5 w-5 mx-auto mb-1.5 text-[#005445]" />
            {mode === "airport"
              ? "Select your city location above to calculate exact airport transfer distance and total fare."
              : "Select both Pickup and Drop locations above to generate instant automated fares."}
          </div>
        )}

        {!calculatingRoute && (mode === "local" || routeInfo) && (
          <div className="space-y-4">
            <div
              className={`grid gap-3 ${
                mode === "outstation" && showGroupVans
                  ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-5"
                  : "grid-cols-1 sm:grid-cols-3"
              }`}
            >
              {mode === "outstation"
                ? outstationQuotes.map((quote) => {
                    const meta = getCategoryModelMeta(cabFleetConfig, quote.category);
                    const selected = selectedCategory === quote.category;
                    const oneWayBlocked =
                      effectiveTripType === "one_way" && !quote.oneWayAllowed;
                    return (
                      <button
                        key={quote.category}
                        type="button"
                        onClick={() => {
                          if (oneWayBlocked) {
                            setTripType("round_trip");
                            setSelectedCategory(quote.category);
                            toast.info(
                              `${quote.category} is available for Round Trip only. Switched to Round Trip.`
                            );
                            return;
                          }
                          setSelectedCategory(quote.category);
                        }}
                        className={`text-left rounded-2xl border-2 p-3.5 transition-all flex flex-col justify-between ${
                          oneWayBlocked
                            ? "border-dashed border-amber-300 bg-amber-50/40 dark:bg-amber-950/20 opacity-85"
                            : selected
                            ? "border-[#005445] bg-[#005445]/5 shadow-md ring-1 ring-[#005445]/20"
                            : "border-border bg-background hover:border-[#005445]/40"
                        }`}
                      >
                        <div>
                          <div className="rounded-xl bg-gradient-to-b from-white to-slate-50 p-2 mb-2.5 flex items-center justify-center relative border border-border/40">
                            <img
                              src={meta.img}
                              alt={meta.name}
                              className="h-14 w-auto object-contain"
                            />
                            {selected && !oneWayBlocked && (
                              <CheckCircle2 className="h-4 w-4 text-[#005445] absolute top-2 right-2" />
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <p className="font-bold text-sm text-foreground flex items-center gap-1.5 flex-wrap">
                              {quote.category}
                              {oneWayBlocked && (
                                <Badge variant="outline" className="text-[10px] border-amber-400 text-amber-700">
                                  Round Trip Only
                                </Badge>
                              )}
                            </p>
                            <span className="text-lg font-black text-[#005445] dark:text-[#E5F76D]">
                              ₹{quote.grandTotal.toLocaleString("en-IN")}
                            </span>
                          </div>
                          <p className="text-[11px] text-muted-foreground mb-2">
                            {meta.seats} • {meta.desc}
                          </p>
                        </div>

                        <div className="text-[11px] text-muted-foreground space-y-0.5 border-t border-border pt-2">
                          <div className="flex justify-between">
                            <span>
                              Cab ({quote.effectiveBillableKm} km × ₹{quote.perKmRate})
                            </span>
                            <span>₹{quote.distanceCharge.toLocaleString("en-IN")}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Driver Bata ({quote.days}d)</span>
                            <span>₹{quote.driverBataTotal.toLocaleString("en-IN")}</span>
                          </div>
                          {quote.nightCharge > 0 && (
                            <div className="flex justify-between text-amber-600 font-medium">
                              <span>Night Allowance</span>
                              <span>₹{quote.nightCharge.toLocaleString("en-IN")}</span>
                            </div>
                          )}
                          {quote.platformFee > 0 && (
                            <div className="flex justify-between font-medium text-foreground">
                              <span>Platform Fee</span>
                              <span>₹{quote.platformFee.toLocaleString("en-IN")}</span>
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })
                : mode === "airport"
                ? airportQuotes.map((quote) => {
                    const meta = getCategoryModelMeta(cabFleetConfig, quote.category);
                    const selected = activeLocalCategory === quote.category;
                    return (
                      <button
                        key={`airport-quote-${quote.category}`}
                        type="button"
                        onClick={() => setSelectedCategory(quote.category)}
                        className={`text-left rounded-2xl border-2 p-3.5 transition-all flex flex-col justify-between ${
                          selected
                            ? "border-[#005445] bg-[#005445]/5 shadow-md ring-1 ring-[#005445]/20"
                            : "border-border bg-background hover:border-[#005445]/40"
                        }`}
                      >
                        <div>
                          <div className="rounded-xl bg-gradient-to-b from-white to-slate-50 p-2 mb-2.5 flex items-center justify-center relative border border-border/40">
                            <img
                              src={meta.img}
                              alt={meta.name}
                              className="h-14 w-auto object-contain"
                            />
                            {selected && (
                              <CheckCircle2 className="h-4 w-4 text-[#005445] absolute top-2 right-2" />
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <p className="font-bold text-sm text-foreground">
                              {quote.category}
                            </p>
                            <span className="text-lg font-black text-[#005445] dark:text-[#E5F76D]">
                              ₹{quote.grandTotal.toLocaleString("en-IN")}
                            </span>
                          </div>
                          <p className="text-[11px] text-muted-foreground mb-2">
                            {meta.seats} • {meta.desc}
                          </p>
                        </div>

                        <div className="text-[11px] text-muted-foreground space-y-0.5 border-t border-border pt-2">
                          <div className="flex justify-between">
                            <span>Base Transfer ({quote.includedKm} km)</span>
                            <span>₹{quote.baseFare.toLocaleString("en-IN")}</span>
                          </div>
                          {quote.extraKmCharge > 0 && (
                            <div className="flex justify-between">
                              <span>Extra {quote.extraDistanceKm} km</span>
                              <span>₹{quote.extraKmCharge.toLocaleString("en-IN")}</span>
                            </div>
                          )}
                          {quote.parkingCharge > 0 && (
                            <div className="flex justify-between">
                              <span>Airport Pickup Parking</span>
                              <span>₹{quote.parkingCharge.toLocaleString("en-IN")}</span>
                            </div>
                          )}
                          {quote.nightCharge > 0 && (
                            <div className="flex justify-between text-amber-600 font-medium">
                              <span>Night Allowance</span>
                              <span>₹{quote.nightCharge.toLocaleString("en-IN")}</span>
                            </div>
                          )}
                          {quote.platformFee > 0 && (
                            <div className="flex justify-between font-medium text-foreground">
                              <span>Platform Fee</span>
                              <span>₹{quote.platformFee.toLocaleString("en-IN")}</span>
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })
                : localQuotes.map((quote) => {
                    const meta = getCategoryModelMeta(cabFleetConfig, quote.category);
                    const selected = activeLocalCategory === quote.category;
                    return (
                      <button
                        key={quote.category}
                        type="button"
                        onClick={() => setSelectedCategory(quote.category)}
                        className={`text-left rounded-2xl border-2 p-3.5 transition-all flex flex-col justify-between ${
                          selected
                            ? "border-[#005445] bg-[#005445]/5 shadow-md ring-1 ring-[#005445]/20"
                            : "border-border bg-background hover:border-[#005445]/40"
                        }`}
                      >
                        <div>
                          <div className="rounded-xl bg-gradient-to-b from-white to-slate-50 p-2 mb-2.5 flex items-center justify-center relative border border-border/40">
                            <img
                              src={meta.img}
                              alt={meta.name}
                              className="h-14 w-auto object-contain"
                            />
                            {selected && (
                              <CheckCircle2 className="h-4 w-4 text-[#005445] absolute top-2 right-2" />
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <p className="font-bold text-sm text-foreground">
                              {quote.category}
                            </p>
                            <span className="text-lg font-black text-[#005445] dark:text-[#E5F76D]">
                              ₹{quote.grandTotal.toLocaleString("en-IN")}
                            </span>
                          </div>
                          <p className="text-[11px] text-muted-foreground mb-2">
                            {meta.seats} • {meta.desc}
                          </p>
                        </div>

                        <div className="text-[11px] text-muted-foreground space-y-0.5 border-t border-border pt-2">
                          <div className="flex justify-between">
                            <span>{quote.label}</span>
                            <span>₹{quote.baseFare.toLocaleString("en-IN")}</span>
                          </div>
                          {quote.extraKmCharge > 0 && (
                            <div className="flex justify-between">
                              <span>Extra {quote.extraDistanceKm} km</span>
                              <span>₹{quote.extraKmCharge.toLocaleString("en-IN")}</span>
                            </div>
                          )}
                          {quote.nightCharge > 0 && (
                            <div className="flex justify-between text-amber-600 font-medium">
                              <span>Night Allowance</span>
                              <span>₹{quote.nightCharge.toLocaleString("en-IN")}</span>
                            </div>
                          )}
                          {quote.platformFee > 0 && (
                            <div className="flex justify-between font-medium text-foreground">
                              <span>Platform Fee</span>
                              <span>₹{quote.platformFee.toLocaleString("en-IN")}</span>
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-border">
              <div className="text-xs text-muted-foreground flex items-center gap-2">
                <Clock className="h-3.5 w-3.5 text-[#005445] shrink-0" />
                <span>
                  {mode === "outstation" && activeOutstationBreakdown
                    ? `${activeOutstationBreakdown.includedKmNote}. Tolls, state permit & parking extra at actuals.`
                    : "Tolls & parking extra at actuals. Transparent automated distance calculation."}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleBookWhatsApp}
                  disabled={
                    mode === "outstation"
                      ? !canBookOutstation
                      : mode === "airport"
                      ? !canBookAirport
                      : !canBookLocal
                  }
                  className="rounded-full h-11 px-5 border-[#005445]/30 text-[#005445] dark:text-[#E5F76D]"
                >
                  <MessageCircle className="h-4 w-4 mr-1.5" />
                  WhatsApp Quote
                </Button>
                <Button
                  type="button"
                  onClick={handleBookOnline}
                  disabled={
                    mode === "outstation"
                      ? !canBookOutstation
                      : mode === "airport"
                      ? !canBookAirport
                      : !canBookLocal
                  }
                  className="rounded-full h-11 px-6 bg-[#005445] hover:bg-[#004438] text-white font-bold shadow-md"
                >
                  <Car className="h-4 w-4 mr-1.5" />
                  Pay &amp; Book {mode === "outstation" ? selectedCategory : activeLocalCategory}
                  <ArrowRight className="h-4 w-4 ml-1.5" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
