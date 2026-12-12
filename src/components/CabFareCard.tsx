import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { BrandedModalShell } from "@/components/ui/BrandedModalShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { format, addDays } from "date-fns";
import carIcon from "@/assets/car-icon-5436.png";
import sedanImg from "@/assets/sedan.png";
import muvImg from "@/assets/muv.png";
import suvImg from "@/assets/suv.png";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import {
  CabTimingSettings,
  DEFAULT_CAB_TIMING_SETTINGS,
  getFilteredCabTimeSlots,
  getMinCabBookingDate,
} from "@/lib/cabTiming";
import { DatePickerPopover } from "@/components/ui/date-picker";
import { CabTimeSlotPicker } from "@/components/ui/cab-time-picker";
import {
  CabFareSettings,
  CabGstRates,
  DEFAULT_CAB_FARE_SETTINGS,
  DEFAULT_CAB_GST_RATES,
  calculateCabPlatformFee,
  calculateOutstationFare,
  computeCabDisplayGst,
  fetchCabGstRates,
  olaAutocomplete,
  olaRouteDistance,
} from "@/lib/olaMaps";
import { MapPin } from "lucide-react";
import { DestinationImagesMap, resolveDestinationImage } from "@/lib/destinationImagesConfig";
import OutstationBookingModalCard from "./OutstationBookingModalCard";
import "./CabFareCard.css";

// Import local destination images for the ticket design
import goaImg from "@/assets/destinations/goa.jpg";
import manaliImg from "@/assets/destinations/manali.jpg";
import jaipurImg from "@/assets/destinations/jaipur.jpg";
import udaipurImg from "@/assets/destinations/udaipur.jpg";
import munnarImg from "@/assets/destinations/munnar.jpg";
import rishikeshImg from "@/assets/destinations/rishikesh.jpg";
import lonavalaImg from "@/assets/destinations/lonavala.jpg";
import mahabaleshwarImg from "@/assets/destinations/mahabaleshwar.jpg";
import hyderabadImg from "@/assets/destinations/hyderabad.jpg";
import warangalImg from "@/assets/destinations/warangal.jpg";
import visakhapatnamImg from "@/assets/destinations/visakhapatnam.jpg";
import tirupatiImg from "@/assets/destinations/tirupati.jpg";
import arakuImg from "@/assets/destinations/araku.jpg";
import nagarjunasagarImg from "@/assets/destinations/nagarjunasagar.jpg";
import coorgImg from "@/assets/destinations/coorg.jpg";
import wayanadImg from "@/assets/destinations/wayanad.jpg";
import bangaloreImg from "@/assets/destinations/bangalore.jpg";

interface CabFareCardProps {
  fromCode: string;
  fromCity: string;
  toCode: string;
  toCity: string;
  distance: string;
  sedanPrice: number;
  sedanDiscountedPrice?: number;
  suvPrice: number;
  suvDiscountedPrice?: number;
  muvPrice?: number;
  muvDiscountedPrice?: number;
  oneWaySedanPrice?: number;
  oneWaySedanDiscountedPrice?: number;
  oneWaySuvPrice?: number;
  oneWaySuvDiscountedPrice?: number;
  imageUrl?: string;
  delay?: number;
  variant?: "previous" | "ticket" | "split";
  oneWayBufferKm?: number;
  roundTripBufferKm?: number;
  placeType?: string;
  dropLat?: number;
  dropLng?: number;
  dropPlaceId?: string;
  fareSettings?: CabFareSettings;
  destinationImages?: DestinationImagesMap;
  useLiveCalculator?: boolean;
}

// Map destination codes to high-quality images for the ticket layout
const destinationImages: Record<string, string> = {
  WGL: warangalImg,
  KHM: nagarjunasagarImg,
  NZB: arakuImg,
  KRM: warangalImg,
  MHB: nagarjunasagarImg,
  SDD: nagarjunasagarImg,
  ADL: arakuImg,
  NLG: nagarjunasagarImg,
  VJA: visakhapatnamImg,
  VSK: visakhapatnamImg,
  TPT: tirupatiImg,
  GNT: visakhapatnamImg,
  NEL: visakhapatnamImg,
  KDP: tirupatiImg,
  RJM: visakhapatnamImg,
  KNL: tirupatiImg,
  HYD: hyderabadImg,
  BLR: bangaloreImg,
  MYS: coorgImg,
  HBL: coorgImg,
  BGM: coorgImg,
  MNG: coorgImg,
  GLP: coorgImg,
  DVG: coorgImg,
  BDR: coorgImg,
  GOA: goaImg,
  MNL: manaliImg,
  JAI: jaipurImg,
  UDP: udaipurImg,
  MNR: munnarImg,
  RSH: rishikeshImg,
  LNV: lonavalaImg,
  MHB_M: mahabaleshwarImg,
  WYD: wayanadImg,
};

const getDestinationImage = (code: string) => {
  return destinationImages[code.toUpperCase()] || hyderabadImg;
};

const extractDriveId = (url: string) => {
  const fileMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch) return fileMatch[1];
  const idMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch && url.includes("drive.google.com")) return idMatch[1];
  return null;
};

const resolveImageUrl = (url: string) => {
  if (!url) return "";
  const driveId = extractDriveId(url);
  if (driveId) {
    return `https://drive.google.com/thumbnail?id=${driveId}&sz=w600`;
  }
  return url;
};

const CabFareCard = ({
  fromCode,
  fromCity,
  toCode,
  toCity,
  distance,
  sedanPrice,
  sedanDiscountedPrice,
  suvPrice,
  suvDiscountedPrice,
  muvPrice: muvPriceProp,
  muvDiscountedPrice: muvDiscountedPriceProp,
  oneWaySedanPrice,
  oneWaySedanDiscountedPrice,
  oneWaySuvPrice,
  oneWaySuvDiscountedPrice,
  imageUrl,
  delay = 0,
  variant = "previous",
  oneWayBufferKm,
  roundTripBufferKm,
  placeType,
  dropLat,
  dropLng,
  dropPlaceId,
  fareSettings: fareSettingsProp,
  destinationImages,
  useLiveCalculator = false,
}: CabFareCardProps) => {
  const effectiveLiveCalculator = Boolean(useLiveCalculator || variant === "split");
  const effectiveFareSettings = fareSettingsProp ?? DEFAULT_CAB_FARE_SETTINGS;
  const oneWayAllowed = effectiveFareSettings.outstation_one_way_enabled;
  const navigate = useNavigate();
  const { user } = useAuth();
  const [isBookModalOpen, setIsBookModalOpen] = useState(false);
  const [isVehicleSelectOpen, setIsVehicleSelectOpen] = useState(false);
  const [isSplitBookingOpen, setIsSplitBookingOpen] = useState(false);
  const [isSplitMapExpanded, setIsSplitMapExpanded] = useState(false);
  const [selectedCabType, setSelectedCabType] = useState<"Sedan" | "MUV" | "SUV">("Sedan");
  const [pickedVehicle, setPickedVehicle] = useState<"Sedan" | "MUV" | "SUV" | null>(null);
  const [travelTime, setTravelTime] = useState("06:00");
  const [selectedTripType, setSelectedTripType] = useState<"One Way" | "Round Trip">(
    oneWayAllowed ? "Round Trip" : "Round Trip"
  );

  useEffect(() => {
    if (!oneWayAllowed && selectedTripType === "One Way") {
      setSelectedTripType("Round Trip");
    }
  }, [oneWayAllowed, selectedTripType]);
  const [travelDate, setTravelDate] = useState(format(addDays(new Date(), 1), "yyyy-MM-dd"));
  const [returnDate, setReturnDate] = useState(format(addDays(new Date(), 2), "yyyy-MM-dd"));
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [adminHostId, setAdminHostId] = useState<string>("");
  const [isOpen, setIsOpen] = useState(false);
  const [autoDistanceKm, setAutoDistanceKm] = useState<number | null>(null);
  const [gstRates, setGstRates] = useState<CabGstRates>(DEFAULT_CAB_GST_RATES);

  useEffect(() => {
    let active = true;
    fetchCabGstRates().then((g) => {
      if (active) setGstRates(g);
    });
    return () => {
      active = false;
    };
  }, []);

  const [timeSettings, setTimeSettings] = useState<CabTimingSettings>(DEFAULT_CAB_TIMING_SETTINGS);
  const minBookingDate = getMinCabBookingDate(timeSettings);

  useEffect(() => {
    // Fetch an admin user ID to act as the host for outstation cabs
    const fetchAdminId = async () => {
      const { data } = await supabase
        .from("user_roles")
        .select("user_id")
        .eq("role", "admin")
        .limit(1)
        .maybeSingle();
      if (data) setAdminHostId(data.user_id);
    };
    fetchAdminId();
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
          setCustomerPhone(profile.phone || user.phone || "");
        }
      } catch (err) {
        console.error("Prefill error:", err);
      }
    };
    prefillProfile();
  }, [user]);

  useEffect(() => {
    const fetchTimeSettings = async () => {
      try {
        const { data, error } = await supabase
          .from('platform_settings' as any)
          .select('same_day_restrictions_enabled, min_advance_hours, available_time_slots, blocked_time_slots')
          .limit(1)
          .maybeSingle();
        if (data && !error) {
          setTimeSettings({
            same_day_restrictions_enabled: data.same_day_restrictions_enabled !== false,
            min_advance_hours: Number(data.min_advance_hours ?? 1),
            available_time_slots: Array.isArray(data.available_time_slots) ? data.available_time_slots : [],
            blocked_time_slots: Array.isArray(data.blocked_time_slots) ? data.blocked_time_slots : [],
          });
        }
      } catch (err) {
        console.error("Failed to fetch platform settings for cab timing:", err);
      }
    };
    fetchTimeSettings();
  }, []);

  useEffect(() => {
    if (isVehicleSelectOpen || isBookModalOpen) {
      document.body.classList.add('hide-wa-btn');
    } else {
      document.body.classList.remove('hide-wa-btn');
    }
    return () => document.body.classList.remove('hide-wa-btn');
  }, [isVehicleSelectOpen, isBookModalOpen]);

  useEffect(() => {
    if (travelDate && returnDate && returnDate < travelDate) {
      setReturnDate(travelDate);
    }
  }, [travelDate, returnDate]);

  const getFilteredTimeSlots = () => getFilteredCabTimeSlots(travelDate, timeSettings);

  useEffect(() => {
    if (travelDate && travelDate < minBookingDate) {
      setTravelDate(minBookingDate);
      return;
    }
    const slots = getFilteredTimeSlots();
    if (slots.length > 0) {
      const currentStillValid = slots.some((s) => s.value === travelTime);
      if (!currentStillValid) {
        setTravelTime(slots[0].value);
      }
    }
  }, [travelDate, timeSettings, minBookingDate]);

  useEffect(() => {
    if (!effectiveLiveCalculator || !fromCity || !toCity) {
      return;
    }
    const hasCoords = Number.isFinite(dropLat) && Number.isFinite(dropLng);
    const cacheKey = hasCoords
      ? `wings_route_dist_v2_${fromCity.toLowerCase().trim()}_${toCity.toLowerCase().trim()}_${dropLat}_${dropLng}`
      : `wings_route_dist_v2_${fromCity.toLowerCase().trim()}_${toCity.toLowerCase().trim()}`;
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed?.km > 0 && Date.now() - (parsed.ts || 0) < 7 * 24 * 60 * 60 * 1000) {
          setAutoDistanceKm(Math.round(parsed.km));
          return;
        }
      }
    } catch {
      // ignore storage errors
    }

    let active = true;
    (async () => {
      try {
        const originFallback: Record<string, { lat: number; lng: number }> = {
          bangalore: { lat: 12.9716, lng: 77.5946 },
          bengaluru: { lat: 12.9716, lng: 77.5946 },
          hyderabad: { lat: 17.385, lng: 78.4867 },
        };
        let origCoords = originFallback[fromCity.toLowerCase().trim()] ?? null;
        if (!origCoords) {
          const fromRes = await olaAutocomplete(fromCity);
          const orig = fromRes?.predictions?.find((m) => Number.isFinite(m.lat) && Number.isFinite(m.lng));
          if (orig) origCoords = { lat: orig.lat!, lng: orig.lng! };
        }

        let destCoords = hasCoords ? { lat: dropLat as number, lng: dropLng as number } : null;
        if (!destCoords) {
          const normalizedTo = toCity.split("/")[0]?.split("&")[0]?.trim() || toCity;
          const toRes = await olaAutocomplete(normalizedTo);
          const dest = toRes?.predictions?.find((m) => Number.isFinite(m.lat) && Number.isFinite(m.lng));
          if (dest) destCoords = { lat: dest.lat!, lng: dest.lng! };
        }

        if (!origCoords || !destCoords || !active) return;
        const route = await olaRouteDistance(origCoords, destCoords);
        if (active && route.distanceKm > 0) {
          const roundedKm = Math.round(route.distanceKm);
          setAutoDistanceKm(roundedKm);
          try {
            localStorage.setItem(cacheKey, JSON.stringify({ km: roundedKm, ts: Date.now() }));
          } catch {
            // ignore
          }
        }
      } catch {
        // fall back to sheet distance
      }
    })();

    return () => {
      active = false;
    };
  }, [effectiveLiveCalculator, fromCity, toCity, dropLat, dropLng]);

  // Distance values — auto-calculated live road distance when live calculator active, falling back to sheet KM
  const numericDistance = autoDistanceKm ?? (parseInt(distance) || 300);
  const roundTripDistance = numericDistance * 2;             // round trip = one-way × 2
  const minRoundTripDays = Math.max(1, Math.ceil(roundTripDistance / 400));
  const minOneWayDays = Math.max(1, Math.ceil(numericDistance / 400));

  useEffect(() => {
    if (travelDate) {
      const minRet = format(
        addDays(new Date(travelDate + "T00:00:00"), Math.max(0, minRoundTripDays - 1)),
        "yyyy-MM-dd"
      );
      if (!returnDate || returnDate < minRet) {
        setReturnDate(minRet);
      }
    }
  }, [travelDate, returnDate, minRoundTripDays]);
  const oneWayDistance = numericDistance;                    // one-way = as-is from sheet
  const bufferDistance = roundTripBufferKm && roundTripBufferKm > 0 ? roundTripBufferKm : 50;
  const oneWayBuffer = oneWayBufferKm && oneWayBufferKm > 0 ? oneWayBufferKm : bufferDistance;
  const totalCovered = roundTripDistance + bufferDistance;
  const minToll = Math.max(150, Math.round((numericDistance * 0.5) / 50) * 50);
  const maxToll = minToll + 150;

  // Use real-time automated fare calculation on /premium-cabs, live calculator mode, or whenever automated fares are primary
  const useAutomatedFares =
    effectiveLiveCalculator || effectiveFareSettings.prefer_automated_outstation_fares;

  const autoBreakdown = (
    cat: "Sedan" | "MUV" | "SUV",
    trip: "round_trip" | "one_way"
  ) =>
    calculateOutstationFare({
      oneWayDistanceKm: numericDistance,
      tripType: trip,
      days: trip === "round_trip" ? minRoundTripDays : minOneWayDays,
      pickupTime: travelTime || "08:00",
      category: cat,
      settings: effectiveFareSettings,
    });

  const autoFare = (
    cat: "Sedan" | "MUV" | "SUV",
    trip: "round_trip" | "one_way"
  ) => {
    const baseGrand = autoBreakdown(cat, trip).grandTotal;
    return baseGrand + computeCabDisplayGst(baseGrand, gstRates.outstation_cabs);
  };

  const autoStandardFare = (
    cat: "Sedan" | "MUV" | "SUV",
    trip: "round_trip" | "one_way"
  ) => {
    const stdGrand = autoBreakdown(cat, trip).standardGrandTotal;
    return stdGrand + computeCabDisplayGst(stdGrand, gstRates.outstation_cabs);
  };

  // ── Shared pricing variables (needed by both variants and the Dialog) ──
  // Standard (strike-through) fare is always strictly higher than the displayed discounted fare
  const computeStandardPrice = (discounted: number, sheetOriginal?: number, autoStd?: number) => {
    if (useAutomatedFares && autoStd && autoStd > discounted) {
      return autoStd;
    }
    if (!useAutomatedFares && sheetOriginal && sheetOriginal > discounted) {
      return sheetOriginal;
    }
    return Math.max(discounted + 100, Math.round((discounted * 1.15) / 10) * 10);
  };

  const manualSedanRound =
    sedanDiscountedPrice && sedanDiscountedPrice > 0 && sedanDiscountedPrice < sedanPrice
      ? sedanDiscountedPrice
      : sedanPrice;
  const effectiveSedanRound = useAutomatedFares
    ? autoFare("Sedan", "round_trip")
    : manualSedanRound;
  const displaySedanRoundOriginal = computeStandardPrice(
    effectiveSedanRound,
    sedanPrice,
    autoStandardFare("Sedan", "round_trip")
  );

  const manualSuvRound =
    suvDiscountedPrice && suvDiscountedPrice > 0 && suvDiscountedPrice < suvPrice
      ? suvDiscountedPrice
      : suvPrice;
  const effectiveSuvRound = useAutomatedFares
    ? autoFare("SUV", "round_trip")
    : manualSuvRound;
  const displaySuvRoundOriginal = computeStandardPrice(
    effectiveSuvRound,
    suvPrice,
    autoStandardFare("SUV", "round_trip")
  );

  const manualSedanOneWay =
    oneWaySedanDiscountedPrice && oneWaySedanDiscountedPrice > 0
      ? oneWaySedanDiscountedPrice
      : oneWaySedanPrice && oneWaySedanPrice > 0
        ? oneWaySedanPrice
        : Math.round((manualSedanRound * 0.7) / 10) * 10;
  const effectiveSedanOneWay = useAutomatedFares
    ? autoFare("Sedan", "one_way")
    : manualSedanOneWay;
  const displaySedanOneWayOriginal = computeStandardPrice(
    effectiveSedanOneWay,
    oneWaySedanPrice,
    autoStandardFare("Sedan", "one_way")
  );

  const manualSuvOneWay =
    oneWaySuvDiscountedPrice && oneWaySuvDiscountedPrice > 0
      ? oneWaySuvDiscountedPrice
      : oneWaySuvPrice && oneWaySuvPrice > 0
        ? oneWaySuvPrice
        : Math.round((manualSuvRound * 0.7) / 10) * 10;
  const effectiveSuvOneWay = useAutomatedFares
    ? autoFare("SUV", "one_way")
    : manualSuvOneWay;
  const displaySuvOneWayOriginal = computeStandardPrice(
    effectiveSuvOneWay,
    oneWaySuvPrice,
    autoStandardFare("SUV", "one_way")
  );

  // MUV pricing — automated on /premium-cabs, else sheet value or Sedan × (16/12) ratio
  const muvRatio = 16 / 12;
  const sheetMuvRound = muvPriceProp && muvPriceProp > 0 ? muvPriceProp
    : muvDiscountedPriceProp && muvDiscountedPriceProp > 0 ? muvDiscountedPriceProp
      : 0;
  const effectiveMuvRound = useAutomatedFares
    ? autoFare("MUV", "round_trip")
    : sheetMuvRound > 0
    ? sheetMuvRound
    : Math.round((effectiveSedanRound * muvRatio) / 10) * 10;
  const effectiveMuvOneWay = useAutomatedFares
    ? autoFare("MUV", "one_way")
    : Math.round((effectiveMuvRound * 0.7) / 10) * 10;
  const displayMuvRoundOrig = computeStandardPrice(
    effectiveMuvRound,
    muvPriceProp,
    autoStandardFare("MUV", "round_trip")
  );
  const displayMuvOneWayOrig = computeStandardPrice(
    effectiveMuvOneWay,
    undefined,
    autoStandardFare("MUV", "one_way")
  );

  const getFareForType = (type: string, trip: "One Way" | "Round Trip") => {
    if (type === "Sedan") return trip === "One Way" ? effectiveSedanOneWay : effectiveSedanRound;
    if (type === "MUV") return trip === "One Way" ? effectiveMuvOneWay : effectiveMuvRound;
    return trip === "One Way" ? effectiveSuvOneWay : effectiveSuvRound;
  };

  const getOriginalFareForType = (type: string, trip: "One Way" | "Round Trip") => {
    if (type === "Sedan") return trip === "One Way" ? displaySedanOneWayOriginal : displaySedanRoundOriginal;
    if (type === "MUV") return trip === "One Way" ? displayMuvOneWayOrig : displayMuvRoundOrig;
    return trip === "One Way" ? displaySuvOneWayOriginal : displaySuvRoundOriginal;
  };

  const buildWhatsAppUrl = (vehicleType: string) => {
    const fare = getFareForType(vehicleType, selectedTripType);
    const formattedPickupDate = travelDate ? format(new Date(travelDate), "dd MMM yyyy") : "—";
    const tripDist = selectedTripType === "One Way" ? `${oneWayDistance} km` : `${roundTripDistance} km`;

    const lines = [
      `*XPLORWING CAB QUOTE*`,
      ``,
      `Service: Outstation (${selectedTripType})`,
      `Cab Class: ${vehicleType}`,
      customerName ? `Name: ${customerName.trim()}` : "",
      customerPhone ? `Phone: ${customerPhone.trim()}` : "",
      `Route: ${fromCity} (${fromCode}) → ${toCity} (${toCode})`,
      `Distance: ${tripDist}`,
      `Date & Time: ${formattedPickupDate} at ${travelTime || "08:00"}`,
      ``,
      `*Total Estimated Fare: ₹${fare.toLocaleString("en-IN")}* (incl. GST)`,
      `Includes cab, driver allowance & GST. Tolls, parking & state permits payable as per actuals.`,
    ]
      .filter((line, idx, arr) => !(line === "" && arr[idx - 1] === ""))
      .join("\n");

    return `https://wa.me/919492986413?text=${encodeURIComponent(lines)}`;
  };

  const handleBookNowClick = (cabType: "Sedan" | "MUV" | "SUV", tripType: "One Way" | "Round Trip" = "Round Trip") => {
    setSelectedCabType(cabType);
    setSelectedTripType(tripType);
    setIsBookModalOpen(true);
  };

  const openVehicleSelect = (tripType: "One Way" | "Round Trip" = "Round Trip") => {
    setSelectedTripType(tripType);
    setPickedVehicle(null);
    setIsVehicleSelectOpen(true);
  };

  const effectiveTripType: "One Way" | "Round Trip" = oneWayAllowed ? selectedTripType : "Round Trip";

  const handleOnlinePayment = () => {
    if (!travelDate) return;
    const fare = getFareForType(selectedCabType, effectiveTripType);
    const platformFee = calculateCabPlatformFee(fare, effectiveFareSettings, "outstation");
    const grandTotal = fare + platformFee;

    const stateStr = variant === "ticket" ? "Telangana" : "Andhra Pradesh";

    const bookingDetails = {
      listingType: "vehicle" as const,
      listingCouponType: "cabs" as const,
      hostId: adminHostId || "00000000-0000-0000-0000-000000000000",
      listingTitle: `Outstation Cab - ${selectedCabType} (${effectiveTripType})`,
      listingImage: selectedCabType === "Sedan" ? sedanImg : selectedCabType === "MUV" ? muvImg : suvImg,
      currencySymbol: "₹",
      unitLabel: "Trip",
      unitPrice: fare,
      quantity: 1,
      startDate: new Date(travelDate).toISOString(),
      endDate: new Date(effectiveTripType === "Round Trip" ? returnDate : travelDate).toISOString(),
      description: `${fromCity} to ${toCity} - Distance: ${distance}`,
      subtotal: fare,
      discount: 0,
      serviceFee: platformFee,
      total: grandTotal,
      cabDetails: {
        booking_source: "outstation_cab",
        pickup_location: fromCity,
        drop_location: toCity,
        travel_date: travelDate,
        pickup_time: travelTime,
        return_date: effectiveTripType === "Round Trip" ? returnDate : undefined,
        cab_type: selectedCabType,
        fare_amount: grandTotal,
        platform_fee: platformFee,
        state: stateStr,
        distance_km: effectiveTripType === "Round Trip" ? roundTripDistance : oneWayDistance,
      }
    };

    navigate("/confirm-and-pay", { state: { booking: bookingDetails } });
  };

  // ── Vehicle selection popup ──
  const VEHICLES = [
    { type: "Sedan" as const, img: sedanImg, desc: "4 seats · Comfortable", owFare: effectiveSedanOneWay, rtFare: effectiveSedanRound },
    { type: "MUV" as const, img: muvImg, desc: "6 seats · Spacious", owFare: effectiveMuvOneWay, rtFare: effectiveMuvRound },
    { type: "SUV" as const, img: suvImg, desc: "7 seats · Premium", owFare: effectiveSuvOneWay, rtFare: effectiveSuvRound },
  ];

  const vehicleSelectDialog = (
    <Dialog open={isVehicleSelectOpen} onOpenChange={(open) => { setIsVehicleSelectOpen(open); if (!open) setPickedVehicle(null); }}>
      <BrandedModalShell
        title="Choose Your Vehicle"
        badge={`${fromCity} → ${toCity}`}
        onClose={() => { setIsVehicleSelectOpen(false); setPickedVehicle(null); }}
        maxWidthClass="sm:max-w-xl"
      >
        <p className="text-xs text-muted-foreground mb-2">
          {fromCity} → {toCity} · Tap a vehicle type to proceed
        </p>

        {/* Vehicle cards */}
        <div className="grid grid-cols-3 gap-2 md:gap-3 pt-2">
          {VEHICLES.map(({ type, img, desc, owFare, rtFare }) => {
            const isSelected = pickedVehicle === type;
            return (
              <button
                key={type}
                onClick={() => { setPickedVehicle(type); setSelectedCabType(type); }}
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
                <p className="font-bold text-[#064e3b] text-xs md:text-sm">
                  ₹{(selectedTripType === "One Way" ? owFare : rtFare).toLocaleString()}
                </p>
                <p className="text-[10px] text-muted-foreground hidden md:block">{desc}</p>
                {isSelected && <span className="text-[9px] font-bold text-[#064e3b] mt-0.5">✓ Selected</span>}
              </button>
            );
          })}
        </div>

        {/* Booking form — only appears after vehicle is selected */}
        <AnimatePresence>
          {pickedVehicle && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.3 }}
              className="mt-2 md:mt-4 space-y-3 md:space-y-4 overflow-hidden"
            >
              {/* Trip Type Toggle */}
              <div className="flex items-center justify-center">
                {oneWayAllowed ? (
                  <div className="flex items-center bg-muted/50 rounded-full p-1 border border-border/50 gap-1">
                    <button
                      onClick={() => setSelectedTripType("One Way")}
                      className={`px-4 md:px-5 py-1.5 md:py-2 rounded-full text-xs md:text-sm font-bold transition-all ${effectiveTripType === "One Way" ? "bg-[#005445] shadow-sm text-white" : "text-muted-foreground hover:text-[#005445]"}`}
                    >
                      ONE WAY
                    </button>
                    <button
                      onClick={() => setSelectedTripType("Round Trip")}
                      className={`px-4 md:px-5 py-1.5 md:py-2 rounded-full text-xs md:text-sm font-bold transition-all ${effectiveTripType === "Round Trip" ? "bg-[#005445] shadow-sm text-white" : "text-muted-foreground hover:text-[#005445]"}`}
                    >
                      ROUND TRIP
                    </button>
                  </div>
                ) : (
                  <span className="px-4 py-1.5 rounded-full text-xs font-bold bg-[#005445] text-white">
                    ROUND TRIP ONLY
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 md:gap-4">
                <div className="space-y-1 md:space-y-1.5">
                  <Label className="text-xs md:text-sm font-semibold text-[#005445]">Travel Date</Label>
                  <DatePickerPopover
                    value={travelDate}
                    onChange={(ymd) => {
                      setTravelDate(ymd);
                      setTravelTime("");
                    }}
                    minDate={new Date(minBookingDate + "T00:00:00")}
                    placeholder="Select date"
                    portalled={false}
                  />
                </div>
                <div className="space-y-1 md:space-y-1.5">
                  <Label className="text-xs md:text-sm font-semibold text-[#005445]">Pickup Time</Label>
                  <CabTimeSlotPicker
                    value={travelTime}
                    onChange={setTravelTime}
                    slots={getFilteredTimeSlots()}
                    placeholder="Select time"
                    portalled={false}
                  />
                </div>
              </div>

              <div className="rounded-xl md:rounded-2xl border border-[#e2e8f0] p-3 md:p-4 bg-muted/20 space-y-1.5 md:space-y-2 text-xs md:text-sm shadow-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Route</span><span className="font-semibold text-right text-[#005445]">{fromCity} → {toCity}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Distance</span><span className="font-semibold text-[#005445]">{selectedTripType === "One Way" ? `${oneWayDistance} km` : `${roundTripDistance} km`}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Buffer Included</span><span className="font-semibold text-[#005445]">{selectedTripType === "One Way" ? `+ ${oneWayBuffer} km` : `+ ${bufferDistance} km`}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Vehicle</span><span className="font-semibold text-[#005445]">{pickedVehicle}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Trip</span><span className="font-semibold text-[#005445]">{effectiveTripType}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Pickup Time</span><span className="font-semibold text-[#005445]">{travelTime || "—"}</span></div>
                {calculateCabPlatformFee(getFareForType(pickedVehicle, effectiveTripType), effectiveFareSettings, "outstation") > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Platform Fee</span>
                    <span className="font-semibold text-[#005445]">
                      ₹{calculateCabPlatformFee(getFareForType(pickedVehicle, effectiveTripType), effectiveFareSettings, "outstation").toLocaleString()}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-[#e2e8f0] pt-2 mt-1">
                  <span className="font-bold text-sm md:text-base text-[#005445] flex items-center">Estimated Fare</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs md:text-sm text-muted-foreground line-through">
                      ₹{(getOriginalFareForType(pickedVehicle, effectiveTripType) + calculateCabPlatformFee(getFareForType(pickedVehicle, effectiveTripType), effectiveFareSettings, "outstation")).toLocaleString()}
                    </span>
                    <span className="font-bold text-lg md:text-xl text-[#005445]">
                      ₹{(getFareForType(pickedVehicle, effectiveTripType) + calculateCabPlatformFee(getFareForType(pickedVehicle, effectiveTripType), effectiveFareSettings, "outstation")).toLocaleString()}*
                    </span>
                  </div>
                </div>
                <p className="text-[10px] text-muted-foreground text-right mt-0">*Excl. tolls, parking,driver allowances and night charges.</p>
              </div>

              <div className="flex gap-2 md:gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1 h-10 md:h-12 text-xs md:text-sm font-bold border-[#25D366] text-[#25D366] rounded-xl hover:bg-[#25D366]/10 hover:text-[#25D366]"
                  onClick={() => {
                    if (!travelDate || !travelTime) {
                      alert("Please fill travel date and time");
                      return;
                    }
                    window.open(buildWhatsAppUrl(pickedVehicle), "_blank");
                    setIsVehicleSelectOpen(false);
                  }}
                >
                  <span className="hidden md:inline">Book via WhatsApp</span>
                  <span className="md:hidden">WhatsApp</span>
                </Button>
                <Button
                  type="button"
                  className="flex-1 h-10 md:h-12 text-xs md:text-sm font-bold bg-[#005445] text-white rounded-xl hover:bg-[#005445]/90 shadow-md"
                  onClick={() => {
                    if (!travelDate || !travelTime) {
                      alert("Please fill travel date and time");
                      return;
                    }
                    setIsVehicleSelectOpen(false);
                    setSelectedCabType(pickedVehicle);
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

  // ── Shared Dialog (rendered by both variants) ──
  const bookingDialog = (
    <Dialog open={isBookModalOpen} onOpenChange={setIsBookModalOpen}>
      <BrandedModalShell
        title="Book Your Ride"
        badge={`${selectedCabType} · ${selectedTripType}`}
        onClose={() => setIsBookModalOpen(false)}
        maxWidthClass="sm:max-w-md"
      >
        <p className="text-xs text-muted-foreground mb-2">
          Complete your booking for {fromCity} to {toCity} ({selectedCabType} - {selectedTripType}).
        </p>

        <div className="space-y-3 md:space-y-4 py-2 md:py-4">
          <div className="space-y-1 md:space-y-1.5">
            <Label className="text-xs md:text-sm font-semibold text-[#005445]">Travel Date</Label>
            <DatePickerPopover
              value={travelDate}
              onChange={setTravelDate}
              minDate={new Date(minBookingDate + "T00:00:00")}
              placeholder="Select date"
              portalled={false}
            />
          </div>

          <div className="rounded-xl md:rounded-2xl border border-[#e2e8f0] p-3 md:p-4 bg-muted/20 space-y-1.5 md:space-y-2 text-xs md:text-sm shadow-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Route</span><span className="font-semibold text-right text-[#005445]">{fromCity} → {toCity}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Distance</span><span className="font-semibold text-[#005445]">{selectedTripType === "One Way" ? `${oneWayDistance} km` : `${distance}`}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Buffer Included</span><span className="font-semibold text-[#005445]">{selectedTripType === "One Way" ? `+ ${oneWayBuffer} km` : `+ ${bufferDistance} km`}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Vehicle</span><span className="font-semibold text-[#005445]">{selectedCabType}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Trip Type</span><span className="font-semibold text-[#005445]">{effectiveTripType}</span></div>
            {calculateCabPlatformFee(getFareForType(selectedCabType, effectiveTripType), effectiveFareSettings, "outstation") > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Platform Fee</span>
                <span className="font-semibold text-[#005445]">
                  ₹{calculateCabPlatformFee(getFareForType(selectedCabType, effectiveTripType), effectiveFareSettings, "outstation").toLocaleString()}
                </span>
              </div>
            )}
            <div className="flex justify-between border-t border-[#e2e8f0] pt-2 mt-1">
              <span className="font-bold text-sm md:text-base text-[#005445] flex items-center">Estimated Fare</span>
              <div className="flex items-center gap-2">
                <span className="text-xs md:text-sm text-muted-foreground line-through">
                  ₹{(getOriginalFareForType(selectedCabType, effectiveTripType) + calculateCabPlatformFee(getFareForType(selectedCabType, effectiveTripType), effectiveFareSettings, "outstation")).toLocaleString()}
                </span>
                <span className="font-bold text-lg md:text-xl text-[#005445]">
                  ₹{(getFareForType(selectedCabType, effectiveTripType) + calculateCabPlatformFee(getFareForType(selectedCabType, effectiveTripType), effectiveFareSettings, "outstation")).toLocaleString()}*
                </span>
              </div>
            </div>
            <p className="text-[10px] text-muted-foreground text-right">*Excl. tolls, parking,driver allowances and  night charges.</p>
          </div>
        </div>

        <DialogFooter className="flex flex-row gap-2 md:gap-3 pt-2 w-full sm:space-x-0">
          <Button
            type="button"
            variant="outline"
            className="flex-1 h-10 md:h-12 text-xs md:text-sm font-bold border-[#25D366] text-[#25D366] rounded-xl hover:bg-[#25D366]/10 hover:text-[#25D366]"
            onClick={() => {
              window.open(buildWhatsAppUrl(selectedCabType), "_blank");
              setIsBookModalOpen(false);
            }}
          >
            <span className="hidden md:inline">Book via WhatsApp</span>
            <span className="md:hidden">WhatsApp</span>
          </Button>
          <Button
            type="button"
            className="flex-1 h-10 md:h-12 text-xs md:text-sm font-bold bg-[#005445] text-white rounded-xl hover:bg-[#005445]/90 shadow-md"
            onClick={() => {
              setIsBookModalOpen(false);
              handleOnlinePayment();
            }}
          >
            Book Now (Pay Online)
          </Button>
        </DialogFooter>
      </BrandedModalShell>
    </Dialog>
  );

  const splitBookingDialog = (
    <Dialog
      open={isSplitBookingOpen}
      onOpenChange={(open) => {
        setIsSplitBookingOpen(open);
        if (!open) setIsSplitMapExpanded(false);
      }}
    >
      <DialogContent
        className={`w-[92vw] sm:w-full max-w-[92vw] ${
          isSplitMapExpanded ? "sm:max-w-[540px] lg:max-w-[940px]" : "sm:max-w-[540px]"
        } max-h-[95dvh] overflow-y-auto p-0 bg-transparent border-0 shadow-none [&>button]:hidden transition-[max-width] duration-200`}
      >
        <OutstationBookingModalCard
          fromCity={fromCity}
          toCity={toCity}
          fallbackDistanceKm={numericDistance}
          initialDropCoords={
            Number.isFinite(dropLat) && Number.isFinite(dropLng)
              ? { lat: dropLat as number, lng: dropLng as number, placeId: dropPlaceId }
              : undefined
          }
          fareSettings={effectiveFareSettings}
          timingSettings={timeSettings}
          onMapPickerOpenChange={setIsSplitMapExpanded}
          onClose={() => {
            setIsSplitMapExpanded(false);
            setIsSplitBookingOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );

  // ────────────────────────────────────────────────────────────────
  // COMPACT SPLIT-WIDTH STYLE RENDERER (variant === "split")
  // Preserves exact 3-part card design with automated distance & fare
  // ────────────────────────────────────────────────────────────────
  if (variant === "split") {
    const displayCardOrig = oneWayAllowed ? displaySedanOneWayOriginal : displaySedanRoundOriginal;
    const displayCardFare = oneWayAllowed ? effectiveSedanOneWay : effectiveSedanRound;
    const displayCardDist = oneWayAllowed ? `${oneWayDistance} km` : `${roundTripDistance} km`;
    const resolvedDestImg = resolveDestinationImage(
      toCity,
      toCode,
      imageUrl ? resolveImageUrl(imageUrl) : undefined,
      destinationImages
    );

    return (
      <>
        {splitBookingDialog}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay }}
          className="bg-card border border-border rounded-2xl shadow-sm hover:shadow-md transition-shadow overflow-hidden w-full max-w-full"
        >
          <div className="flex items-center w-full relative h-[108px] sm:h-[118px]">
            {/* Destination Thumbnail (or Clean Branded Placeholder) */}
            <div className="hidden sm:flex sm:w-28 md:w-32 h-full shrink-0 relative overflow-hidden bg-muted border-r border-border/60 items-center justify-center">
              {resolvedDestImg ? (
                <>
                  <img
                    src={resolvedDestImg}
                    alt={toCity}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent pointer-events-none" />
                </>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#005445]/10 to-[#E5F76D]/20 text-[#005445] dark:text-[#E5F76D] p-2">
                  <MapPin className="h-5 w-5 mb-1 opacity-80" />
                  <span className="text-[10px] font-bold tracking-wider uppercase opacity-80">
                    {toCode}
                  </span>
                </div>
              )}
            </div>

            {/* From */}
            <div className="flex-1 px-1.5 py-2 sm:px-4 sm:py-3 flex flex-col items-center justify-center text-center min-w-0">
              <p className="text-sm sm:text-base font-extrabold text-foreground leading-tight truncate max-w-full">
                {fromCode}
              </p>
              <p
                className="text-[11px] sm:text-xs font-medium text-muted-foreground leading-snug mt-0.5 truncate max-w-full"
                title={fromCity}
              >
                {fromCity}
              </p>
            </div>

            {/* Car icon + automated distance */}
            <div className="flex flex-col items-center px-1 sm:px-3 py-2 shrink-0">
              <p className="text-[8px] sm:text-[9.5px] font-bold text-muted-foreground tracking-wider uppercase mb-1">
                {oneWayAllowed ? "ONE WAY" : "ROUND TRIP"}
              </p>
              <div className="flex items-center gap-1 sm:gap-1.5">
                <div className="w-2 sm:w-5 h-[1px] border-t border-dashed border-primary/35" />
                <img
                  src={carIcon}
                  alt="Car"
                  className="h-5 w-7 sm:h-7 sm:w-10 object-contain shrink-0"
                />
                <div className="w-2 sm:w-5 h-[1px] border-t border-dashed border-primary/35" />
              </div>
              <p className="text-[10px] sm:text-xs text-muted-foreground mt-1 font-semibold whitespace-nowrap">
                {displayCardDist}
              </p>
            </div>

            {/* To */}
            <div className="flex-1 px-1.5 py-2 sm:px-4 sm:py-3 flex flex-col items-center justify-center text-center min-w-0">
              <p className="text-sm sm:text-base font-extrabold text-foreground leading-tight truncate max-w-full">
                {toCode}
              </p>
              <p
                className="text-[11px] sm:text-xs font-medium text-muted-foreground leading-snug mt-0.5 truncate max-w-full"
                title={toCity}
              >
                {toCity}
              </p>
              {placeType && (
                <span
                  style={{
                    fontSize: "8.5px",
                    backgroundColor: "#E5F76D",
                    color: "#1A3C34",
                    padding: "1.5px 6px",
                    borderRadius: "99px",
                    textTransform: "uppercase",
                    marginTop: "4px",
                    fontWeight: "bold",
                    display: "inline-block",
                    whiteSpace: "nowrap",
                  }}
                >
                  {placeType}
                </span>
              )}
            </div>

            {/* Price and Book Now */}
            <div className="p-2 sm:p-3.5 h-full flex flex-col items-center justify-center bg-[#064e3b] border-l border-emerald-900 shadow-inner shrink-0 gap-1.5 w-[92px] sm:w-[132px]">
              <div className="flex flex-col items-center text-center text-white w-full">
                <span className="opacity-80 text-[9px] sm:text-[10px] font-semibold whitespace-nowrap">
                  Incl. Driver &amp; GST
                </span>
                <span className="text-[9px] sm:text-[10px] text-white/60 line-through mt-0.5 whitespace-nowrap">
                  ₹{displayCardOrig.toLocaleString("en-IN")}
                </span>
                <span className="font-bold text-[#E5F76E] text-sm sm:text-base md:text-lg whitespace-nowrap leading-tight">
                  ₹{displayCardFare.toLocaleString("en-IN")}
                </span>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setIsSplitBookingOpen(true);
                }}
                className="w-full px-3 py-1.5 bg-[#E5F76E] text-gray-900 text-[10px] sm:text-xs font-bold rounded-full hover:bg-[#d4e85e] transition-colors whitespace-nowrap"
              >
                Book Now
              </button>
            </div>
          </div>
        </motion.div>
      </>
    );
  }

  // ────────────────────────────────────────────────────────────────
  // PREVIOUS (ORIGINAL) STYLE RENDERER
  // ────────────────────────────────────────────────────────────────
  if (variant === "previous") {
    const displayCardOrig = effectiveLiveCalculator
      ? oneWayAllowed
        ? displaySedanOneWayOriginal
        : displaySedanRoundOriginal
      : displaySedanOneWayOriginal;
    const displayCardFare = effectiveLiveCalculator
      ? oneWayAllowed
        ? effectiveSedanOneWay
        : effectiveSedanRound
      : effectiveSedanOneWay;
    const displayCardDist = effectiveLiveCalculator
      ? oneWayAllowed
        ? `${oneWayDistance} km`
        : `${roundTripDistance} km`
      : distance;

    return (
      <>
        {effectiveLiveCalculator ? splitBookingDialog : (
          <>
            {vehicleSelectDialog}
            {bookingDialog}
          </>
        )}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay }}
          className="bg-card border border-border rounded-2xl shadow-sm hover:shadow-md transition-shadow overflow-hidden w-full max-w-full"
        >
          <div className="flex items-center w-full relative min-h-[100px] md:min-h-[120px]">
            {/* From */}
            <div className="flex-1 p-1 md:p-5 flex flex-col items-center justify-center text-center min-w-0">
              <p className="text-xs md:text-lg font-bold text-foreground leading-tight truncate max-w-full">{fromCode}</p>
              <p className="text-[8px] md:text-xs text-muted-foreground leading-tight mt-0.5 truncate max-w-full" title={fromCity}>{fromCity}</p>
            </div>

            {/* Car icon + distance */}
            <div className="flex flex-col items-center px-0.5 md:px-2 py-4 shrink-0">
              <p className="text-[7px] md:text-[10px] font-bold text-muted-foreground tracking-tighter md:tracking-widest uppercase mb-1">
                {effectiveLiveCalculator && !oneWayAllowed ? "ROUND TRIP" : "ONE WAY"}
              </p>
              <div className="flex items-center gap-0.5 md:gap-1">
                <div className="w-2 md:w-8 h-[1px] border-t border-dashed border-primary/30" />
                <img src={carIcon} alt="Car" className="h-5 w-8 md:h-10 md:w-16 object-contain shrink-0" />
                <div className="w-2 md:w-8 h-[1px] border-t border-dashed border-primary/30" />
              </div>
              <p className="text-[8px] md:text-xs text-muted-foreground mt-1 font-medium whitespace-nowrap">
                {displayCardDist}
              </p>
            </div>

            {/* To */}
            <div className="flex-1 p-1 md:p-5 flex flex-col items-center justify-center text-center min-w-0">
              <p className="text-xs md:text-lg font-bold text-foreground leading-tight truncate max-w-full">{toCode}</p>
              <p className="text-[8px] md:text-xs text-muted-foreground leading-tight mt-0.5 truncate max-w-full" title={toCity}>{toCity}</p>
              {placeType && (
                <span style={{ 
                  fontSize: '9px', 
                  backgroundColor: '#E5F76D', 
                  color: '#1A3C34', 
                  padding: '2px 6px', 
                  borderRadius: '99px',
                  textTransform: 'uppercase', 
                  marginTop: '4px', 
                  fontWeight: 'bold',
                  display: 'inline-block',
                  whiteSpace: 'nowrap'
                }}>
                  {placeType}
                </span>
              )}
            </div>

            {/* Price and Book Now — fixed width so all cards are identical height */}
            <div className="p-2 md:p-4 self-stretch flex flex-col items-center justify-center bg-[#064e3b] border-l border-emerald-900 shadow-inner shrink-0 gap-1.5 md:gap-2 w-[100px] md:w-[140px]">
              <div className="flex flex-col items-center text-center text-white w-full">
                <span className="opacity-80 text-[8px] md:text-[10px] font-semibold whitespace-nowrap">Base Fare</span>
                <span className="text-[8px] md:text-[10px] text-white/60 line-through mt-0.5 whitespace-nowrap">
                  ₹{displayCardOrig.toLocaleString("en-IN")}
                </span>
                <span className="font-bold text-[#E5F76E] whitespace-nowrap leading-tight"
                  style={{ fontSize: displayCardFare >= 10000 ? 'clamp(0.75rem, 2.5vw, 1rem)' : 'clamp(0.85rem, 3vw, 1.125rem)' }}>
                  ₹{displayCardFare.toLocaleString("en-IN")}
                </span>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  if (effectiveLiveCalculator) {
                    setIsSplitBookingOpen(true);
                  } else {
                    openVehicleSelect("Round Trip");
                  }
                }}
                className="w-full px-2 md:px-4 py-1 md:py-1.5 bg-[#E5F76E] text-gray-900 text-[9px] md:text-xs font-bold rounded-full hover:bg-[#d4e85e] transition-colors whitespace-nowrap"
              >
                Book Now
              </button>
            </div>
          </div>
        </motion.div>
      </>
    );
  }

  // ────────────────────────────────────────────────────────────────
  // TICKET STYLE RENDERER (variant === "ticket")
  // ────────────────────────────────────────────────────────────────

  return (
    <>
      {vehicleSelectDialog}
      {bookingDialog}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay }}
        className={`ticket-wrap ${isOpen ? "open" : ""}`}
      >
        <div className="ticket">
          {/* LEFT PANEL */}
          <div className="ticket-left">
            <img
              src={resolveImageUrl(imageUrl || "") || getDestinationImage(toCode)}
              alt={toCity}
              onError={(e) => {
                const img = e.target as HTMLImageElement;
                const driveId = imageUrl ? extractDriveId(imageUrl) : null;
                if (driveId && !img.src.includes("lh3") && !img.src.includes("uc?export")) {
                  img.src = `https://lh3.googleusercontent.com/d/${driveId}`;
                } else if (driveId && !img.src.includes("uc?export")) {
                  img.src = `https://drive.google.com/uc?export=view&id=${driveId}`;
                } else {
                  img.src = getDestinationImage(toCode);
                }
              }}
            />
            <div className="dest-label">
              <div className="dest-code">{toCode}</div>
              <div className="dest-city">{toCity}</div>
              {placeType && (
                <div className="dest-type" style={{ 
                  fontSize: '9px', 
                  backgroundColor: '#E5F76D', 
                  color: '#1A3C34', 
                  padding: '2px 8px', 
                  borderRadius: '99px',
                  textTransform: 'uppercase', 
                  marginTop: '6px', 
                  fontWeight: '800',
                  display: 'inline-block',
                  letterSpacing: '0.05em'
                }}>
                  {placeType}
                </div>
              )}
            </div>
          </div>

          <div className="divider-line"></div>

          {/* RIGHT PANEL */}
          <div className="ticket-right">
            {/* ROUTE */}
            <div className="route-row">
              <div className="city-block" style={{ alignSelf: "flex-start" }}>
                <div className="city-c">{fromCode}</div>
                <div className="city-n" title={fromCity}>{fromCity}</div>
              </div>
              <div className="route-mid">
                <span className="dist-chip-ow">
                  One Way · {oneWayDistance} km <span className="dist-buf">+{oneWayBuffer}</span>
                </span>
                <div className="route-line">
                  <div className="rdot"></div>
                  <div className="rline"></div>
                  <svg className="car-svg" viewBox="0 0 32 16" fill="none">
                    <path
                      d="M4 10h24M7 10V7.5L10 4h12l3 3.5V10"
                      stroke="#1a5c3a"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <circle cx="9" cy="11.5" r="1.8" fill="#1a5c3a" />
                    <circle cx="23" cy="11.5" r="1.8" fill="#1a5c3a" />
                  </svg>
                  <div className="rline"></div>
                  <div className="rdot"></div>
                </div>
                <span className="dist-chip-rt">
                  Round Trip · {roundTripDistance} km <span className="dist-buf">+{bufferDistance}</span>
                </span>
              </div>
              <div className="city-block right" style={{ alignSelf: "flex-end" }}>
                <div className="city-c">{toCode}</div>
                <div className="city-n" title={toCity}>{toCity}</div>
              </div>
            </div>

            {/* VEHICLE CARDS — Sedan / MUV / SUV */}
            <div className="vehicle-row">
              <div className="v-card flex justify-center items-center py-4">
                <div className="v-type mb-0" style={{ fontSize: '10px' }}>Sedan</div>
              </div>

              <div className="v-card flex justify-center items-center py-4">
                <div className="v-type mb-0" style={{ fontSize: '10px' }}>MUV</div>
              </div>

              <div className="v-card flex justify-center items-center py-4">
                <div className="v-type mb-0" style={{ fontSize: '10px' }}>SUV</div>
              </div>
            </div>

            {/* SINGLE BOOK NOW BUTTON */}
            <div style={{ display: 'flex', justifyContent: 'center', padding: '4px 0 2px' }}>
              <button onClick={() => openVehicleSelect("Round Trip")} className="v-btn" style={{ minWidth: 120 }}>
                Book Now
              </button>
            </div>

            {/* FOOTER */}
            <div className="ticket-footer">
              <span className="footer-note">* Excl. tolls & driver night charges</span>
              <button onClick={() => setIsOpen(!isOpen)} className="acc-toggle" aria-label="Show details">
                <span className="plus-icon">
                  <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
                    <path d="M6 1v10M1 6h10" strokeWidth="1.8" strokeLinecap="round" fill="none" />
                  </svg>
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* ACCORDION */}
        <div className="acc-panel">
          <div className="acc-inner">
            <div>
              <div className="acc-section-title">Fare Breakdown</div>
              <div className="acc-trip-header">One Way</div>
              <div className="acc-row"><span className="acc-key">Distance</span><span className="acc-val">{oneWayDistance} km</span></div>
              <div className="acc-row"><span className="acc-key">Buffer</span><span className="acc-val">+{oneWayBuffer} km</span></div>
              <div className="acc-row"><span className="acc-key">Total</span><span className="acc-val">{oneWayDistance + oneWayBuffer} km</span></div>
              <div className="acc-trip-header">Round Trip</div>
              <div className="acc-row"><span className="acc-key">Distance</span><span className="acc-val">{numericDistance} km</span></div>
              <div className="acc-row"><span className="acc-key">Buffer</span><span className="acc-val">+{bufferDistance} km</span></div>
              <div className="acc-row"><span className="acc-key">Total</span><span className="acc-val">{totalCovered} km</span></div>
              <div className="acc-trip-header">Extra KM</div>
              <div className="acc-row"><span className="acc-key">Sedan</span><span className="acc-val">₹12 / km</span></div>
              <div className="acc-row"><span className="acc-key">MUV</span><span className="acc-val">₹16 / km</span></div>
              <div className="acc-row"><span className="acc-key">SUV</span><span className="acc-val">₹22 / km</span></div>
            </div>
            <div>
              <div className="acc-section-title">What's Included</div>
              <div className="acc-row"><span className="acc-key">Fuel</span><span className="acc-val">✓ Included</span></div>
              <div className="acc-row"><span className="acc-key">GST</span><span className="acc-val">✓ Included</span></div>
              <div className="acc-row"><span className="acc-key">Driver night</span><span className="acc-val">₹300 / night</span></div>
              <div className="acc-row"><span className="acc-key">Toll est.</span><span className="acc-val">₹{minToll}–₹{maxToll}</span></div>
              <div className="acc-section-title" style={{ marginTop: "10px" }}>Policy</div>
              <div className="acc-note">Fixed · No surge · No disputes · Beyond buffer at base rate</div>
              <div className="acc-highlight">✓ No penalty charges</div>
            </div>
            <div className="acc-divider"></div>
            <div className="acc-full">
              <div className="acc-section-title">Cancellation</div>
              <div className="acc-note">Free up to 24 hrs before pickup · 50% within 12 hrs · Full charge on no-show</div>
            </div>
          </div>
        </div>
      </motion.div>
    </>
  );
};

export default CabFareCard;
