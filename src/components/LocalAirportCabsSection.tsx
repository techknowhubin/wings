import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import PremiumCabsSplitShowcase from "@/components/PremiumCabsSplitShowcase";
import { BrandedModalShell } from "@/components/ui/BrandedModalShell";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { format, addDays } from "date-fns";
import sedanImg from "@/assets/sedan.png";
import muvImg from "@/assets/muv.png";
import suvImg from "@/assets/suv.png";
import airportCabsImg from "@/assets/airport-cabs1.png";
import airportCabsOriginalImg from "@/assets/airport-cabs.png";
import outstationCabsCardImg from "@/assets/hero-outstation-cabs-1.jpg";
import { useAuth } from "@/hooks/useAuth";
import { Loader2, ChevronRight } from "lucide-react";
import LocationAutocomplete, { LocationData } from "@/components/LocationAutocomplete";
import { getGoogleRouteDistance, haversineDistance, DEFAULT_AIRPORTS, AirportConfig } from "@/lib/googleMaps";
import { useCity } from "@/contexts/CityContext";
import {
  CabTimingSettings,
  DEFAULT_CAB_TIMING_SETTINGS,
  getFilteredCabTimeSlots,
  getMinCabBookingDate,
} from "@/lib/cabTiming";
import { DatePickerPopover } from "@/components/ui/date-picker";
import { CabTimeSlotPicker } from "@/components/ui/cab-time-picker";
import AutomatedCabFareCalculator, {
  CalculatorMode,
  CalculatorPrefillPayload,
} from "@/components/AutomatedCabFareCalculator";
import { CabFareSettings, DEFAULT_CAB_FARE_SETTINGS, calculateCabPlatformFee, fetchCabFareSettings } from "@/lib/olaMaps";


type BookingType = "Airport Transfer" | "4 Hours Local" | "8 Hours Local";

const PRICING: Record<BookingType, { distance: string; prices: Record<string, number>; img: string; badge: string; vehicleBadge: string }> = {
  "Airport Transfer": {
    distance: "35 KM",
    prices: { Sedan: 1099, MUV: 1699, SUV: 2299 },
    img: sedanImg,
    badge: "✈ AIRPORT",
    vehicleBadge: "SEDAN",
  },
  "4 Hours Local": {
    distance: "40 KM",
    prices: { Sedan: 1399, MUV: 1899, SUV: 2499 },
    img: muvImg,
    badge: "🕒 4HRS LOCAL",
    vehicleBadge: "MUV",
  },
  "8 Hours Local": {
    distance: "80 KM",
    prices: { Sedan: 2399, MUV: 2899, SUV: 3499 },
    img: suvImg,
    badge: "🕒 8HRS LOCAL",
    vehicleBadge: "SUV",
  },
};

const VEHICLES = [
  { type: "Sedan" as const, img: sedanImg, desc: "4 seats · Comfortable" },
  { type: "MUV" as const, img: muvImg, desc: "6 seats · Spacious" },
  { type: "SUV" as const, img: suvImg, desc: "7 seats · Premium" },
];

interface LocalAirportCabsSectionProps {
  externalPrefill?: CalculatorPrefillPayload | null;
  calculatorAllowedModes?: CalculatorMode[];
  showAutomatedCalculator?: boolean;
  hideBookButtons?: boolean;
  showOutstationCard?: boolean;
}

export default function LocalAirportCabsSection({
  externalPrefill = null,
  calculatorAllowedModes = ["local", "airport"],
  showAutomatedCalculator = true,
  hideBookButtons = false,
  showOutstationCard = false,
}: LocalAirportCabsSectionProps = {}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { selectedCity } = useCity();

  // Airports configuration
  const [airports, setAirports] = useState<AirportConfig[]>(DEFAULT_AIRPORTS);
  const [detectedAirport, setDetectedAirport] = useState<AirportConfig | null>(null);
  const [airportParkingCharge, setAirportParkingCharge] = useState<number>(350);
  const [fareSettings, setFareSettings] = useState<CabFareSettings>(DEFAULT_CAB_FARE_SETTINGS);

  useEffect(() => {
    fetchCabFareSettings().then(setFareSettings);
  }, []);

  // Returns the airport that matches the traveller's selected city.
  // Falls back to HYD for Hyderabad or when no city is set.
  const getCityAirport = (): AirportConfig => {
    const list = airports.length > 0 ? airports : DEFAULT_AIRPORTS;
    const targetCode = selectedCity === 'bangalore' ? 'BLR' : 'HYD';
    return list.find((a) => a.code === targetCode) ?? list[0];
  };

  // Booking states
  const [splitModalOpen, setSplitModalOpen] = useState(false);
  const [splitInitialTab, setSplitInitialTab] = useState<"airport" | "local">("airport");
  const [splitInitialLocalPkg, setSplitInitialLocalPkg] = useState<"4h_40km" | "8h_80km">("8h_80km");
  const [activeBookingType, setActiveBookingType] = useState<BookingType | null>(null);
  const [isVehicleSelectOpen, setIsVehicleSelectOpen] = useState(false);
  const [pickedVehicle, setPickedVehicle] = useState<"Sedan" | "MUV" | "SUV" | null>(null);
  const [tripSubType, setTripSubType] = useState<"drop" | "pickup">("drop");

  const [travelTime, setTravelTime] = useState("08:00");
  const [travelDate, setTravelDate] = useState(format(addDays(new Date(), 1), "yyyy-MM-dd"));
  const [timeSettings, setTimeSettings] = useState<CabTimingSettings>(DEFAULT_CAB_TIMING_SETTINGS);
  const minBookingDate = getMinCabBookingDate(timeSettings);

  // Locations details
  const [pickupAddress, setPickupAddress] = useState("");
  const [pickupCoords, setPickupCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [pickupPlaceId, setPickupPlaceId] = useState("");

  const [dropAddress, setDropAddress] = useState("");
  const [dropCoords, setDropCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [dropPlaceId, setDropPlaceId] = useState("");

  const [isAirportPickup, setIsAirportPickup] = useState(false);
  const [areaValidationError, setAreaValidationError] = useState<string | null>(null);

  // Route distance states
  const [distanceKm, setDistanceKm] = useState<number | null>(null);
  const [durationMins, setDurationMins] = useState<number | null>(null);
  const [isCalculatingDistance, setIsCalculatingDistance] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  const [specialInstructions, setSpecialInstructions] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [adminHostId, setAdminHostId] = useState<string>("");

  // Fetch customizable airports list from Supabase
  useEffect(() => {
    const fetchAirports = async () => {
      try {
        const { data, error } = await supabase
          .from("airports")
          .select("*");
        if (!error && data && data.length > 0) {
          const parsed = data.map((item: any) => ({
            ...item,
            base_fares: typeof item.base_fares === 'string' ? JSON.parse(item.base_fares) : item.base_fares,
            extra_km_rates: typeof item.extra_km_rates === 'string' ? JSON.parse(item.extra_km_rates) : item.extra_km_rates,
          }));
          setAirports(parsed);
          console.log("Configured airports fetched:", parsed);
        }
      } catch (err) {
        console.warn("Error loading airports from database. Falling back to default list.", err);
      }
    };
    fetchAirports();
  }, []);

  useEffect(() => {
    const fetchSettings = async () => {
      const [adminRes, settingsRes] = await Promise.all([
        supabase.from("user_roles").select("user_id").eq("role", "admin").limit(1).maybeSingle(),
        supabase
          .from("platform_settings" as any)
          .select("airport_parking_charge, same_day_restrictions_enabled, min_advance_hours, available_time_slots, blocked_time_slots")
          .limit(1)
          .maybeSingle()
      ]);
      if (adminRes.data) setAdminHostId(adminRes.data.user_id);
      if (settingsRes.data) {
        const d: any = settingsRes.data;
        setAirportParkingCharge(Number(d.airport_parking_charge ?? 350));
        setTimeSettings({
          same_day_restrictions_enabled: d.same_day_restrictions_enabled !== false,
          min_advance_hours: Number(d.min_advance_hours ?? 15),
          available_time_slots: Array.isArray(d.available_time_slots) ? d.available_time_slots : [],
          blocked_time_slots: Array.isArray(d.blocked_time_slots) ? d.blocked_time_slots : [],
        });
      }
    };
    fetchSettings();
  }, []);

  useEffect(() => {
    const prefillProfile = async () => {
      if (!user) return;
      try {
        const { data: profile } = await supabase
          .from("profiles")
          .select("full_name, phone")
          .eq("id", user.id)
          .maybeSingle();
        if (profile) {
          setCustomerName(profile.full_name || "");
          setCustomerPhone(profile.phone || (user as any).phone || "");
        }
      } catch { }
    };
    prefillProfile();
  }, [user]);

  const openBookingFor = (type: BookingType) => {
    if (type === "Airport Transfer") {
      setSplitInitialTab("airport");
    } else {
      setSplitInitialTab("local");
      setSplitInitialLocalPkg(type === "4 Hours Local" ? "4h_40km" : "8h_80km");
    }
    setSplitModalOpen(true);
  };

  const handleTripSubTypeChange = (type: "drop" | "pickup") => {
    setTripSubType(type);
    setPickupAddress("");
    setPickupCoords(null);
    setPickupPlaceId("");
    setDropAddress("");
    setDropCoords(null);
    setDropPlaceId("");
    setIsAirportPickup(false);
    setDistanceKm(null);
    setDurationMins(null);
    setRouteError(null);

    setAreaValidationError(null);

    if (type === "pickup") {
      const airport = getCityAirport();
      setPickupAddress(airport.name);
      setPickupCoords({ lat: airport.latitude, lng: airport.longitude });
      setPickupPlaceId(airport.place_id);
      setDetectedAirport(airport);
    } else {
      setDetectedAirport(null);
    }
  };

  // Helper: Geofence and Place ID Airport Detector
  const detectAirport = (coords: { lat: number; lng: number }, placeId?: string): AirportConfig | null => {
    for (const airport of airports) {
      if (placeId && placeId === airport.place_id) {
        return airport;
      }
      const distanceMeters = haversineDistance(coords, { lat: airport.latitude, lng: airport.longitude });
      if (distanceMeters <= (airport.geofence_radius_meters || 3000)) {
        return airport;
      }
    }
    return null;
  };

  const handlePickupChange = (data: LocationData) => {
    setPickupAddress(data.address);
    setPickupCoords({ lat: data.lat, lng: data.lng });
    setPickupPlaceId(data.placeId || "");
    setRouteError(null);

    if (activeBookingType === "Airport Transfer") {
      const airport = detectAirport({ lat: data.lat, lng: data.lng }, data.placeId);
      if (airport) {
        // Scenario B: Selected Pickup IS an Airport
        setIsAirportPickup(true);
        setDetectedAirport(airport);

        // Reset drop so the user can search destination manually
        setDropAddress("");
        setDropCoords(null);
        setDropPlaceId("");
        setDistanceKm(null);
        setDurationMins(null);
      } else {
        // Scenario A: Selected Pickup is NOT an Airport
        setIsAirportPickup(false);

        // Find closest airport based on straight-line distance
        const airportsList = airports.length > 0 ? airports : DEFAULT_AIRPORTS;
        let closest = airportsList[0];
        let minDistance = Infinity;
        for (const ap of airportsList) {
          const dist = haversineDistance({ lat: data.lat, lng: data.lng }, { lat: ap.latitude, lng: ap.longitude });
          if (dist < minDistance) {
            minDistance = dist;
            closest = ap;
          }
        }

        setDetectedAirport(closest);
        setDropAddress(closest.name);
        setDropCoords({ lat: closest.latitude, lng: closest.longitude });
        setDropPlaceId(closest.place_id);
      }
    } else {
      // Local Rental: Drop matches pickup
      setDropAddress(data.address);
      setDropCoords({ lat: data.lat, lng: data.lng });
      setDropPlaceId(data.placeId || "");
    }
  };

  const handleDropChange = (data: LocationData) => {
    setDropAddress(data.address);
    setDropCoords({ lat: data.lat, lng: data.lng });
    setDropPlaceId(data.placeId || "");
    setRouteError(null);
  };

  // Perform route distance matrix calculation dynamically on coordinate changes
  useEffect(() => {
    if (!pickupCoords || !dropCoords) {
      setDistanceKm(null);
      setDurationMins(null);
      return;
    }

    if (activeBookingType !== "Airport Transfer") {
      setDistanceKm(null);
      setDurationMins(null);
      return;
    }

    setIsCalculatingDistance(true);
    setRouteError(null);

    getGoogleRouteDistance(pickupCoords, dropCoords)
      .then((info) => {
        setDistanceKm(info.distanceKm);
        setDurationMins(info.durationMins);
      })
      .catch((err) => {
        console.error("Distance Matrix error:", err);
        setRouteError("Unable to calculate road route. Please verify addresses.");
        setDistanceKm(null);
        setDurationMins(null);
      })
      .finally(() => {
        setIsCalculatingDistance(false);
      });
  }, [pickupCoords, dropCoords, activeBookingType]);

  // Pricing calculations (synced with unified cab_fare_settings.airport_rates)
  const getAirportFares = (vehicle: "Sedan" | "MUV" | "SUV") => {
    const airport = detectedAirport || airports[0] || DEFAULT_AIRPORTS[0];
    const airportRates = fareSettings.airport_rates;
    const baseFare =
      airportRates?.rates?.[vehicle]?.base_fare ??
      airport.base_fares[vehicle] ??
      (vehicle === "Sedan" ? 1099 : vehicle === "MUV" ? 1699 : 2299);
    const includedDistance =
      airportRates?.included_distance_km ?? airport.included_distance_km ?? 35;
    const perKmRate =
      airportRates?.rates?.[vehicle]?.extra_km_rate ??
      airport.extra_km_rates[vehicle] ??
      (vehicle === "Sedan" ? 14 : vehicle === "MUV" ? 18 : 24);

    const actualDistance = distanceKm || 0;
    let extraDistance = 0;
    let extraCharges = 0;

    if (actualDistance > includedDistance) {
      extraDistance = Number((actualDistance - includedDistance).toFixed(1));
      extraCharges = parseFloat((extraDistance * perKmRate).toFixed(2));
    }

    const parkingCharge =
      tripSubType === "pickup"
        ? (airportRates?.pickup_parking_charge ?? airportParkingCharge)
        : 0;
    const totalFare = parseFloat((baseFare + extraCharges + parkingCharge).toFixed(2));

    return {
      baseFare,
      includedDistance,
      actualDistance,
      extraDistance,
      extraCharges,
      parkingCharge,
      totalFare,
    };
  };

  const getLocalHourlyPrice = (bookingType: BookingType, vehicle: "Sedan" | "MUV" | "SUV") => {
    const rate = fareSettings.local_rates?.[vehicle];
    if (bookingType === "4 Hours Local" && rate?.pkg_4h_40km) {
      return rate.pkg_4h_40km;
    }
    if (bookingType === "8 Hours Local" && rate?.pkg_8h_80km) {
      return rate.pkg_8h_80km;
    }
    return PRICING[bookingType].prices[vehicle];
  };

  const getBookingFare = (vehicle: "Sedan" | "MUV" | "SUV") => {
    const isAirport = activeBookingType === "Airport Transfer";
    const baseFare = isAirport
      ? getAirportFares(vehicle).totalFare
      : getLocalHourlyPrice(activeBookingType!, vehicle);
    const fee = calculateCabPlatformFee(baseFare, fareSettings, isAirport ? "airport" : "local");
    return baseFare + fee;
  };

  const buildWhatsAppUrl = () => {
    if (!pickedVehicle || !activeBookingType) return "";
    const isAirport = activeBookingType === "Airport Transfer";
    const baseFare = isAirport ? getAirportFares(pickedVehicle).totalFare : getLocalHourlyPrice(activeBookingType, pickedVehicle);
    const platformFee = calculateCabPlatformFee(baseFare, fareSettings, isAirport ? "airport" : "local");
    const fare = baseFare + platformFee;
    const formattedDate = travelDate ? format(new Date(travelDate), "dd MMM yyyy") : "—";

    const tripTypeLabel = isAirport
      ? (tripSubType === "pickup" ? "Airport Pickup" : "Airport Drop")
      : undefined;

    let message = `Hi Xplorwing! I would like to book a Cab.\n\n` +
      `🚗 *Booking Details:*\n` +
      (customerName ? `• *Customer Name:* ${customerName.trim()}\n` : "") +
      (customerPhone ? `• *Mobile Number:* ${customerPhone.trim()}\n` : "") +
      `• *Booking Type:* ${activeBookingType}\n` +
      (tripTypeLabel ? `• *Trip Type:* ${tripTypeLabel}\n` : "") +
      `• *Pickup Location:* ${pickupAddress}\n` +
      `• *Drop Location:* ${dropAddress}\n` +
      (isAirport && distanceKm ? `• *Estimated Distance:* ${distanceKm} KM\n` : "") +
      (isAirport && durationMins ? `• *Estimated Duration:* ${durationMins} mins\n` : "") +
      `• *Date:* ${formattedDate}\n` +
      `• *Time:* ${travelTime}\n` +
      `• *Vehicle Type:* ${pickedVehicle}\n` +
      (specialInstructions ? `• *Special Instructions:* ${specialInstructions}\n` : "") +
      (isAirport && tripSubType === "pickup" ? `• *Parking Charges:* ₹${airportParkingCharge}\n` : "") +
      (platformFee > 0 ? `• *Platform Fee:* ₹${platformFee.toLocaleString()}\n` : "") +
      `• *Total Fare:* ₹${fare.toLocaleString()}*\n\n` +
      `Please confirm availability. Thank you!`;

    return `https://wa.me/919492986413?text=${encodeURIComponent(message)}`;
  };

  const handleOnlinePayment = () => {
    if (!travelDate || !pickedVehicle || !activeBookingType || !pickupAddress) return;

    const isAirport = activeBookingType === "Airport Transfer";
    const baseFare = isAirport ? getAirportFares(pickedVehicle).totalFare : getLocalHourlyPrice(activeBookingType, pickedVehicle);
    const platformFee = calculateCabPlatformFee(baseFare, fareSettings, isAirport ? "airport" : "local");
    const fare = baseFare + platformFee;
    const distanceIncluded = isAirport ? `${getAirportFares(pickedVehicle).includedDistance} KM` : PRICING[activeBookingType].distance;

    const bookingSourceMap: Record<BookingType, 'airport_transfer' | 'local_4hrs' | 'local_8hrs'> = {
      "Airport Transfer": "airport_transfer",
      "4 Hours Local": "local_4hrs",
      "8 Hours Local": "local_8hrs",
    };
    const bookingSource = bookingSourceMap[activeBookingType];

    const bookingDetails = {
      listingType: "vehicle" as const,
      listingCouponType: "cabs" as const,
      hostId: adminHostId || "00000000-0000-0000-0000-000000000000",
      listingTitle: isAirport
        ? `${tripSubType === "pickup" ? "Airport Pickup" : "Airport Drop"} - ${pickedVehicle}`
        : `${activeBookingType} - ${pickedVehicle}`,
      listingImage:
        pickedVehicle === "Sedan" ? sedanImg : pickedVehicle === "MUV" ? muvImg : suvImg,
      currencySymbol: "₹",
      unitLabel: "Trip",
      unitPrice: baseFare,
      quantity: 1,
      startDate: new Date(travelDate).toISOString(),
      endDate: new Date(travelDate).toISOString(),
      description: `${pickupAddress} → ${dropAddress} · ${distanceIncluded}`,
      subtotal: baseFare,
      discount: 0,
      serviceFee: platformFee,
      total: fare,
      bookingSource,
      cabDetails: {
        pickup_location: pickupAddress,
        drop_location: dropAddress,
        travel_date: travelDate,
        pickup_time: travelTime,
        cab_type: pickedVehicle,
        fare_amount: fare,
        state: "Local",
        distance_km: isAirport ? distanceKm : parseInt(distanceIncluded),
        special_instructions: specialInstructions,
        booking_source: bookingSource,
        trip_type: isAirport ? tripSubType : undefined,
        pickup_latitude: pickupCoords?.lat,
        pickup_longitude: pickupCoords?.lng,
        pickup_place_id: pickupPlaceId,
        drop_latitude: dropCoords?.lat,
        drop_longitude: dropCoords?.lng,
        drop_place_id: dropPlaceId,
        parking_charge: isAirport && tripSubType === "pickup" ? getAirportFares(pickedVehicle).parkingCharge : 0,
      },
    };

    navigate("/confirm-and-pay", { state: { booking: bookingDetails } });
  };

  const getFilteredTimeSlots = () => getFilteredCabTimeSlots(travelDate, timeSettings);

  useEffect(() => {
    if (travelDate && travelDate < minBookingDate) {
      setTravelDate(minBookingDate);
      return;
    }
    const slots = getFilteredTimeSlots();
    if (slots.length > 0 && !slots.some((s) => s.value === travelTime)) {
      setTravelTime(slots[0].value);
    }
  }, [travelDate, timeSettings, minBookingDate]);

  // Button disabled status checker
  const isAirport = activeBookingType === "Airport Transfer";
  const isDistanceLoading = isAirport && isCalculatingDistance;
  const hasRouteError = isAirport && !!routeError;
  const isLocationEmpty = isAirport
    ? (tripSubType === "pickup" ? !dropAddress : !pickupAddress)
    : !pickupAddress;
  const isBookDisabled = isDistanceLoading || hasRouteError || isLocationEmpty || !pickedVehicle || !!areaValidationError;

  const vehicleSelectDialog = (
    <Dialog
      open={isVehicleSelectOpen}
      onOpenChange={(open) => {
        setIsVehicleSelectOpen(open);
        if (!open) setPickedVehicle(null);
      }}
    >
      <BrandedModalShell
        title={activeBookingType === "Airport Transfer" ? "Airport Transfer Booking" : "Local Rental Booking"}
        badge={activeBookingType === "Airport Transfer" ? "Airport Cab" : "Local Cab"}
        onClose={() => {
          setIsVehicleSelectOpen(false);
          setPickedVehicle(null);
        }}
        maxWidthClass="sm:max-w-xl"
      >
        <p className="text-xs text-muted-foreground mb-2">
          Select a vehicle and fill in your details to proceed.
        </p>

        {/* Toggle for Airport Transfer: Drop / Pickup */}
        {activeBookingType === "Airport Transfer" && (
          <div className="flex justify-center gap-2 pt-2 pb-1">
            <button
              type="button"
              className={`px-4 md:px-5 py-1.5 md:py-2 rounded-full text-xs md:text-sm font-bold transition-all ${tripSubType === "drop"
                ? "bg-[#005445] text-white shadow-md"
                : "bg-muted text-muted-foreground hover:bg-muted/80"
                }`}
              onClick={() => handleTripSubTypeChange("drop")}
            >
              ✈ Airport Drop
            </button>
            <button
              type="button"
              className={`px-4 md:px-5 py-1.5 md:py-2 rounded-full text-xs md:text-sm font-bold transition-all ${tripSubType === "pickup"
                ? "bg-[#005445] text-white shadow-md"
                : "bg-muted text-muted-foreground hover:bg-muted/80"
                }`}
              onClick={() => handleTripSubTypeChange("pickup")}
            >
              🛬 Airport Pickup
            </button>
          </div>
        )}

        {/* Toggle for Local Rentals */}
        {(activeBookingType === "4 Hours Local" || activeBookingType === "8 Hours Local") && (
          <div className="flex justify-center gap-2 pt-2 pb-1">
            <button
              type="button"
              className={`px-4 md:px-5 py-1.5 md:py-2 rounded-full text-xs md:text-sm font-bold transition-all ${activeBookingType === "4 Hours Local"
                ? "bg-[#005445] text-white shadow-md"
                : "bg-muted text-muted-foreground hover:bg-muted/80"
                }`}
              onClick={() => setActiveBookingType("4 Hours Local")}
            >
              4 Hours Local
            </button>
            <button
              type="button"
              className={`px-4 md:px-5 py-1.5 md:py-2 rounded-full text-xs md:text-sm font-bold transition-all ${activeBookingType === "8 Hours Local"
                ? "bg-[#005445] text-white shadow-md"
                : "bg-muted text-muted-foreground hover:bg-muted/80"
                }`}
              onClick={() => setActiveBookingType("8 Hours Local")}
            >
              8 Hours Local
            </button>
          </div>
        )}

        {/* Vehicle Selection */}
        {activeBookingType && (
          <div className="grid grid-cols-3 gap-2 md:gap-3 pt-2">
            {VEHICLES.map(({ type, img, desc }) => {
              const isSelected = pickedVehicle === type;
              const fare = getBookingFare(type);
              return (
                <button
                  key={type}
                  onClick={() => setPickedVehicle(type)}
                  className={`flex flex-col items-center gap-1 p-2 md:p-3 rounded-xl md:rounded-2xl border-2 transition-all text-center ${isSelected
                    ? "border-[#064e3b] bg-[#f0fdf4] shadow-md"
                    : "border-border hover:border-[#064e3b]/40 hover:bg-muted/40"
                    }`}
                >
                  <img
                    src={img}
                    alt={type}
                    className={`h-11 md:h-14 w-full object-contain mix-blend-multiply dark:mix-blend-normal transition-transform ${type === 'MUV' || type === 'SUV' ? 'scale-[1.3] md:scale-[1.4] mt-0.5 md:mt-1' : ''}`}
                  />
                  <p className={`font-bold text-xs md:text-sm ${isSelected ? "text-[#064e3b]" : "text-foreground"}`}>{type}</p>
                  <p className="font-bold text-[#064e3b] text-xs md:text-sm">₹{fare}</p>
                  <p className="text-[10px] text-muted-foreground hidden md:block">{desc}</p>
                  {isSelected && <span className="text-[9px] font-bold text-[#064e3b] mt-1">✓ Selected</span>}
                </button>
              );
            })}
          </div>
        )}

        {/* Form Details */}
        <AnimatePresence>
          {pickedVehicle && activeBookingType && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.3 }}
              className="mt-2 md:mt-4 space-y-3 md:space-y-4 overflow-hidden"
            >
              {/* Pickup Location */}
              <div className="space-y-1.5">
                {isAirport && tripSubType === "pickup" ? (
                  <>
                    <Label className="text-sm font-semibold text-[#005445]">✈ Pickup Location</Label>
                    <div className="flex items-center gap-2 px-3 h-10 rounded-xl border border-[#e2e8f0] bg-muted/50 text-sm text-muted-foreground font-medium">
                      ✈ {pickupAddress || getCityAirport().name}
                    </div>
                  </>
                ) : (
                  <LocationAutocomplete
                    label="Pickup Location *"
                    value={pickupAddress}
                    placeholder="Search for pickup address..."
                    onChange={handlePickupChange}
                    restrictToCity={selectedCity}
                    onError={setAreaValidationError}
                  />
                )}
              </div>

              {/* Destination */}
              <div className="space-y-1.5">
                {activeBookingType === "Airport Transfer" ? (
                  tripSubType === "pickup" ? (
                    <LocationAutocomplete
                      label="Destination *"
                      value={dropAddress}
                      placeholder="Search for drop address..."
                      onChange={handleDropChange}
                      restrictToCity={selectedCity}
                      onError={setAreaValidationError}
                    />
                  ) : (
                    <>
                      <Label className="text-sm font-semibold text-[#005445]">✈ Destination</Label>
                      <div className="flex items-center gap-2 px-3 h-10 rounded-xl border border-[#e2e8f0] bg-muted/50 text-sm text-muted-foreground font-medium">
                        ✈ {dropAddress || getCityAirport().name}
                      </div>
                    </>
                  )
                ) : (
                  <>
                    <Label className="text-sm font-semibold text-[#005445]">
                      {activeBookingType === "4 Hours Local" ? "🔄 Round Trip Local Rental" : "📅 Full Day Local Rental"}
                    </Label>
                    <div className="flex items-center gap-2 px-3 h-10 rounded-xl border border-[#e2e8f0] bg-muted/50 text-sm text-muted-foreground font-medium">
                      📍 Same as Pickup Location
                    </div>
                  </>
                )}
              </div>

              {/* Date & Time */}
              <div className="grid grid-cols-2 gap-2 md:gap-4">
                <div className="space-y-1 md:space-y-1.5">
                  <Label className="text-xs md:text-sm font-semibold text-[#005445]">
                    {activeBookingType === "Airport Transfer" ? "Pickup Date *" : "Date *"}
                  </Label>
                  <DatePickerPopover
                    value={travelDate}
                    onChange={setTravelDate}
                    minDate={new Date(minBookingDate + "T00:00:00")}
                    placeholder="Select date"
                    portalled={false}
                  />
                </div>
                <div className="space-y-1 md:space-y-1.5">
                  <Label className="text-xs md:text-sm font-semibold text-[#005445]">
                    {activeBookingType === "Airport Transfer" ? "Pickup Time *" : "Start Time *"}
                  </Label>
                  <CabTimeSlotPicker
                    value={travelTime}
                    onChange={setTravelTime}
                    slots={getFilteredTimeSlots()}
                    placeholder="Select time"
                    portalled={false}
                  />
                </div>
              </div>

              {/* Traveller Details */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 md:gap-4">
                <div className="space-y-1 md:space-y-1.5">
                  <Label className="text-xs md:text-sm font-semibold text-[#005445]">Traveller Name</Label>
                  <Input
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Name"
                    className="h-10 text-xs md:text-sm rounded-xl border-[#e2e8f0]"
                  />
                </div>
                <div className="space-y-1 md:space-y-1.5">
                  <Label className="text-xs md:text-sm font-semibold text-[#005445]">Mobile Number</Label>
                  <Input
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Phone"
                    className="h-10 text-xs md:text-sm rounded-xl border-[#e2e8f0]"
                  />
                </div>
              </div>

              <div className="space-y-1 md:space-y-1.5">
                <Label className="text-xs md:text-sm font-semibold text-[#005445]">Special Instructions (Optional)</Label>
                <Input
                  value={specialInstructions}
                  onChange={(e) => setSpecialInstructions(e.target.value)}
                  placeholder="Any specific requirements?"
                  className="h-10 text-xs md:text-sm rounded-xl border-[#e2e8f0]"
                />
              </div>

              {/* Price & Fare Summary UI */}
              {activeBookingType === "Airport Transfer" ? (
                <div className="rounded-xl md:rounded-2xl border border-border p-3 md:p-4 bg-muted/20 space-y-1.5 md:space-y-2 text-xs md:text-sm shadow-sm">
                  <p className="font-bold text-[#005445] dark:text-[#E5F76D] mb-1">Fare Breakdown</p>

                  {isCalculatingDistance ? (
                    <div className="flex items-center justify-center py-4 gap-2 text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin text-[#005445]" />
                      <span>Calculating distance and fares...</span>
                    </div>
                  ) : routeError ? (
                    <p className="text-sm font-semibold text-destructive text-center py-2">
                      ⚠️ {routeError}
                    </p>
                  ) : !pickupCoords ? (
                    <p className="text-xs text-muted-foreground text-center py-2">
                      Search and select pickup address to load fares.
                    </p>
                  ) : (
                    <>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Base Fare</span>
                        <span className="font-semibold text-[#005445]">
                          ₹{getAirportFares(pickedVehicle).baseFare}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Included Distance</span>
                        <span className="font-semibold text-[#005445]">
                          {getAirportFares(pickedVehicle).includedDistance} km
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Actual Distance</span>
                        <span className="font-semibold text-[#005445]">
                          {getAirportFares(pickedVehicle).actualDistance} km
                        </span>
                      </div>
                      <div className="flex justify-between text-amber-800 bg-amber-50 px-2 py-0.5 rounded text-xs font-semibold">
                        <span>Extra Distance</span>
                        <span>{getAirportFares(pickedVehicle).extraDistance} km</span>
                      </div>
                      <div className="flex justify-between text-amber-800 bg-amber-50 px-2 py-0.5 rounded text-xs font-semibold">
                        <span>Extra Charges</span>
                        <span>₹{getAirportFares(pickedVehicle).extraCharges}</span>
                      </div>
                      {getAirportFares(pickedVehicle).parkingCharge > 0 && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Parking Charges</span>
                          <span className="font-semibold text-[#005445]">
                            ₹{getAirportFares(pickedVehicle).parkingCharge}
                          </span>
                        </div>
                      )}
                      {durationMins && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Estimated Duration</span>
                          <span className="font-semibold text-[#005445]">{durationMins} mins</span>
                        </div>
                      )}
                      {calculateCabPlatformFee(getAirportFares(pickedVehicle).totalFare, fareSettings, "airport") > 0 && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Platform Fee</span>
                          <span className="font-semibold text-[#005445]">
                            ₹{calculateCabPlatformFee(getAirportFares(pickedVehicle).totalFare, fareSettings, "airport")}
                          </span>
                        </div>
                      )}

                      <div className="flex justify-between border-t border-[#e2e8f0] pt-2 mt-1 bg-gradient-to-r from-emerald-50/50 to-teal-50/50 px-2 py-1 rounded">
                        <span className="font-bold text-sm md:text-base text-[#005445]">Total Payable</span>
                        <span className="font-bold text-lg md:text-xl text-[#005445]">
                          ₹{getBookingFare(pickedVehicle)}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="rounded-xl md:rounded-2xl border border-[#e2e8f0] p-3 md:p-4 bg-muted/20 space-y-2 md:space-y-2.5 text-xs md:text-sm shadow-sm">
                  <p className="font-bold text-[#005445] mb-1">Price Summary</p>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Booking Type</span>
                    <span className="font-semibold text-right text-[#005445]">{activeBookingType}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Vehicle</span>
                    <span className="font-semibold text-[#005445]">{pickedVehicle}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Included Distance</span>
                    <span className="font-semibold text-[#005445]">{PRICING[activeBookingType].distance}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Base Fare</span>
                    <span className="font-semibold text-[#005445]">₹{getLocalHourlyPrice(activeBookingType, pickedVehicle)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Extra KM</span>
                    <span className="text-xs text-amber-600 font-semibold">Additional charges apply</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Extra Waiting</span>
                    <span className="text-xs text-amber-600 font-semibold">Additional charges apply Rs. 100/Hour</span>
                  </div>
                  {calculateCabPlatformFee(getLocalHourlyPrice(activeBookingType, pickedVehicle), fareSettings, "local") > 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Platform Fee</span>
                      <span className="font-semibold text-[#005445]">
                        ₹{calculateCabPlatformFee(getLocalHourlyPrice(activeBookingType, pickedVehicle), fareSettings, "local")}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-[#e2e8f0] pt-2 mt-1">
                    <span className="font-bold text-sm md:text-base text-[#005445]">Estimated Total</span>
                    <span className="font-bold text-lg md:text-xl text-[#005445]">
                      ₹{getBookingFare(pickedVehicle)}
                    </span>
                  </div>
                </div>
              )}

              {/* Verification & route helper warnings */}
              {routeError && (
                <p className="text-xs font-semibold text-center text-red-600 mt-1">
                  ⚠️ {routeError}
                </p>
              )}

              {/* Action Buttons */}
              <div className="flex gap-2 md:gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isBookDisabled}
                  className="flex-1 h-10 md:h-12 text-xs md:text-sm font-bold border-[#25D366] text-[#25D366] rounded-xl hover:bg-[#25D366]/10 hover:text-[#25D366] disabled:opacity-50 disabled:pointer-events-none"
                  onClick={() => {
                    window.open(buildWhatsAppUrl(), "_blank");
                    setIsVehicleSelectOpen(false);
                  }}
                >
                  <span className="hidden md:inline">Book via WhatsApp</span>
                  <span className="md:hidden">WhatsApp</span>
                </Button>
                <Button
                  type="button"
                  disabled={isBookDisabled}
                  className="flex-1 h-10 md:h-12 text-xs md:text-sm font-bold bg-[#005445] text-white dark:bg-[#E5F76D] dark:text-[#005445] rounded-xl hover:bg-[#005445]/90 dark:hover:bg-[#d6ea5c] shadow-md disabled:opacity-50 disabled:pointer-events-none"
                  onClick={() => {
                    setIsVehicleSelectOpen(false);
                    handleOnlinePayment();
                  }}
                >
                  Book Now (Pay Online)
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </BrandedModalShell>
    </Dialog>
  );

  return (
    <section id="book-a-cab" className="py-6 md:py-10 px-4 scroll-mt-24">
      <div className={`w-full md:w-[90%] ${showOutstationCard ? "max-w-6xl" : "max-w-5xl"} mx-auto`}>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="text-center mb-5 md:mb-7"
        >
          <h2 className="text-2xl md:text-3xl font-bold text-foreground mb-2">
            {showOutstationCard ? "Airport, Local & Outstation Cabs" : "Local & Airport Transfer"}
          </h2>
          <p className="text-sm md:text-base text-muted-foreground max-w-xl mx-auto">
            {showOutstationCard
              ? "Seamless airport pickups, flexible local hourly rentals, and verified intercity outstation rides."
              : "Hassle-free airport drops, pickups, and local hourly rentals. Choose your vehicle and book instantly."}
          </p>
        </motion.div>

        <Dialog open={splitModalOpen} onOpenChange={setSplitModalOpen}>
          <DialogContent className="w-[94vw] max-w-[460px] max-h-[94dvh] overflow-y-auto p-0 bg-transparent border-0 shadow-none [&>button]:hidden">
            <PremiumCabsSplitShowcase
              modalOnly={true}
              initialTab={splitInitialTab}
              initialLocalPkg={splitInitialLocalPkg}
              onCloseModal={() => setSplitModalOpen(false)}
            />
          </DialogContent>
        </Dialog>

        {/* Clean responsive grid */}
        <div
          className={`grid grid-cols-1 ${
            showOutstationCard ? "md:grid-cols-3" : "md:grid-cols-2"
          } gap-4 md:gap-6`}
        >
          {/* Airport Transfer card */}
          <div className="w-full">
            <div className="relative w-full h-[220px] sm:h-[230px] md:h-[235px] rounded-2xl overflow-hidden shadow-md hover:shadow-lg hover:-translate-y-1 hover:scale-[1.02] active:scale-[0.98] transition-all duration-300 dark:border dark:border-white/10 dark:ring-1 dark:ring-white/5 group">
              <img src={airportCabsOriginalImg} alt="Airport Transfer Cabs" className="w-full h-full object-cover object-center block group-hover:scale-105 transition-transform duration-500" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
              <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/90 text-[#005445] text-[11px] font-bold shadow-sm">
                ✈ Airport Pickup & Drop
              </span>
              <div className="absolute inset-x-3.5 bottom-3.5 flex items-end justify-between gap-2">
                <div className="text-white flex items-end gap-1">
                  <span className="text-[7.5px] sm:text-[9px] font-medium leading-[1.05] text-white/90 drop-shadow-sm shrink-0 pb-[2px] sm:pb-[3px]">
                    Starting<br />from
                  </span>
                  <p className="text-[27px] sm:text-[32px] font-black leading-none tracking-tight text-[#E5F76D] drop-shadow-sm">
                    ₹{(fareSettings.airport_rates?.rates?.Sedan?.base_fare || 1099).toLocaleString("en-IN")}
                  </p>
                </div>
                {!hideBookButtons && (
                  <button
                    onClick={() => openBookingFor("Airport Transfer")}
                    className="inline-flex items-center justify-center gap-1 bg-white/25 hover:bg-white/35 group-hover:bg-white/35 rounded-lg px-3 py-1.5 text-white text-[11px] sm:text-xs font-medium transition-colors shrink-0"
                  >
                    <span>Book Airport Transfer</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Local Rental card */}
          <div className="w-full">
            <div className="relative w-full h-[220px] sm:h-[230px] md:h-[235px] rounded-2xl overflow-hidden shadow-md hover:shadow-lg hover:-translate-y-1 hover:scale-[1.02] active:scale-[0.98] transition-all duration-300 dark:border dark:border-white/10 dark:ring-1 dark:ring-white/5 group">
              <img src={airportCabsImg} alt="Local Cabs (4hrs & 8hrs)" className="w-full h-full object-cover object-center block group-hover:scale-105 transition-transform duration-500" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
              <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/90 text-[#005445] text-[11px] font-bold shadow-sm">
                🕒 4 Hrs & 8 Hrs Local
              </span>
              <div className="absolute inset-x-3.5 bottom-3.5 flex items-end justify-between gap-2">
                <div className="text-white flex items-end gap-1">
                  <span className="text-[7.5px] sm:text-[9px] font-medium leading-[1.05] text-white/90 drop-shadow-sm shrink-0 pb-[2px] sm:pb-[3px]">
                    Starting<br />from
                  </span>
                  <p className="text-[27px] sm:text-[32px] font-black leading-none tracking-tight text-[#E5F76D] drop-shadow-sm">
                    ₹{(fareSettings.local_rates?.Sedan?.pkg_4h_40km || 1399).toLocaleString("en-IN")}
                  </p>
                </div>
                {!hideBookButtons && (
                  <button
                    onClick={() => openBookingFor("4 Hours Local")}
                    className="inline-flex items-center justify-center gap-1 bg-white/25 hover:bg-white/35 group-hover:bg-white/35 rounded-lg px-3 py-1.5 text-white text-[11px] sm:text-xs font-medium transition-colors shrink-0"
                  >
                    <span>Book Local Rental</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Outstation Cabs card (Startup Community & multi-service showcase) */}
          {showOutstationCard && (
            <div className="w-full">
              <div className="relative w-full h-[220px] sm:h-[230px] md:h-[235px] rounded-2xl overflow-hidden shadow-md hover:shadow-lg hover:-translate-y-1 hover:scale-[1.02] active:scale-[0.98] transition-all duration-300 dark:border dark:border-white/10 dark:ring-1 dark:ring-white/5 group">
                <img
                  src={outstationCabsCardImg}
                  alt="Outstation Intercity Cabs"
                  className="w-full h-full object-cover object-center block group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/90 text-[#005445] text-[11px] font-bold shadow-sm">
                  🛣️ Outstation Intercity
                </span>
                <div className="absolute inset-x-3.5 bottom-3.5 flex items-end justify-between gap-2">
                  <div className="text-white flex items-end gap-1">
                    <span className="text-[7.5px] sm:text-[9px] font-medium leading-[1.05] text-white/90 drop-shadow-sm shrink-0 pb-[2px] sm:pb-[3px]">
                      Starting<br />from
                    </span>
                    <p className="text-[27px] sm:text-[32px] font-black leading-none tracking-tight text-[#E5F76D] drop-shadow-sm">
                      ₹{(fareSettings.outstation_rates?.Sedan?.round_trip_per_km || 13).toLocaleString("en-IN")}
                      <span className="text-xs sm:text-sm font-bold text-white/90 ml-0.5">/km</span>
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {showAutomatedCalculator && (
          <div className="mt-8">
            <AutomatedCabFareCalculator
              id="cab-instant-quote"
              defaultMode="local"
              allowModeSwitch={true}
              allowedModes={calculatorAllowedModes}
              externalPrefill={externalPrefill}
            />
          </div>
        )}
      </div>
    </section>
  );
}

