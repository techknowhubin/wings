import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { addDays, differenceInCalendarDays, format } from "date-fns";
import {
  Car,
  Compass,
  Info,
  Loader2,
  MessageCircle,
  Navigation,
  Plus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { DatePickerPopover } from "@/components/ui/date-picker";
import { CabTimeSlotPicker } from "@/components/ui/cab-time-picker";
import LocationAutocomplete, { LocationData } from "@/components/LocationAutocomplete";
import InlineMapPickerPanel from "@/components/InlineMapPickerPanel";
import CabFareBreakdownBubble, { FareBreakdownBubbleRow } from "@/components/CabFareBreakdownBubble";
import {
  CabFareSettings,
  CabGstRates,
  DEFAULT_CAB_GST_RATES,
  OutstationCabCategory,
  OlaRouteDistance,
  calculateOutstationFare,
  computeCabDisplayGst,
  fetchCabGstRates,
  isVehicleOneWayAllowed,
  olaAutocomplete,
  olaPlaceDetails,
  olaReverseGeocode,
  olaRouteDistance,
} from "@/lib/olaMaps";
import {
  CabTimingSettings,
  DEFAULT_CAB_TIMING_SETTINGS,
  getFilteredCabTimeSlots,
  getMinCabBookingDate,
} from "@/lib/cabTiming";
import {
  CAB_FLEET_UPDATED_EVENT,
  CabFleetConfig,
  fetchCabFleetConfig,
  getBufferPackagePriceForCategory,
  getCategoryModelMeta,
  getOutstationBufferPackages,
  readCachedCabFleetConfig,
} from "@/lib/cabFleetConfig";
import { useTransparentCarSrc } from "@/lib/transparentCarImage";
import { supabase } from "@/integrations/supabase/client";
import sedanImg from "@/assets/sedan.png";
import muvImg from "@/assets/muv.png";
import suvImg from "@/assets/suv.png";

const CATEGORY_FALLBACK_IMG: Record<OutstationCabCategory, string> = {
  Sedan: sedanImg,
  MUV: muvImg,
  SUV: suvImg,
  "Tempo Traveller": suvImg,
  Urbania: suvImg,
};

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

interface OutstationBookingModalCardProps {
  fromCity: string;
  toCity: string;
  fallbackDistanceKm: number;
  initialDropCoords?: { lat: number; lng: number; placeId?: string };
  fareSettings: CabFareSettings;
  timingSettings?: CabTimingSettings;
  onMapPickerOpenChange?: (isOpen: boolean) => void;
  onClose?: () => void;
}

const CITY_CENTER_COORDS: Record<string, { lat: number; lng: number }> = {
  bangalore: { lat: 12.9716, lng: 77.5946 },
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
};

export default function OutstationBookingModalCard({
  fromCity,
  toCity,
  fallbackDistanceKm,
  initialDropCoords,
  fareSettings,
  timingSettings = DEFAULT_CAB_TIMING_SETTINGS,
  onMapPickerOpenChange,
  onClose,
}: OutstationBookingModalCardProps) {
  const navigate = useNavigate();

  const [mapPickerTarget, setMapPickerTarget] = useState<
    null | { kind: "pickup" } | { kind: "drop" } | { kind: "stop"; stopId: string; index: number }
  >(null);

  useEffect(() => {
    onMapPickerOpenChange?.(mapPickerTarget !== null);
  }, [mapPickerTarget, onMapPickerOpenChange]);

  const [cabFleetConfig, setCabFleetConfig] = useState<CabFleetConfig>(() =>
    readCachedCabFleetConfig()
  );
  const [adminHostId, setAdminHostId] = useState("");
  const [tripType, setTripType] = useState<"round_trip" | "one_way">("round_trip");
  const [selectedCategory, setSelectedCategory] = useState<OutstationCabCategory>("Sedan");
  const [selectedBufferId, setSelectedBufferId] = useState<string | null>(null);

  const minDate = useMemo(() => getMinCabBookingDate(timingSettings), [timingSettings]);
  const [travelDate, setTravelDate] = useState<string>(() =>
    format(addDays(new Date(), 1), "yyyy-MM-dd")
  );
  const [returnDate, setReturnDate] = useState<string>(() =>
    format(addDays(new Date(), 1), "yyyy-MM-dd")
  );
  const [pickupTime, setPickupTime] = useState<string>("08:00");
  const [returnTime, setReturnTime] = useState<string>("17:00");

  const [pickup, setPickup] = useState<LocationData | null>(null);
  const [pickupText, setPickupText] = useState("");
  const [drop, setDrop] = useState<LocationData | null>(null);
  const [dropText, setDropText] = useState(toCity);
  const [stops, setStops] = useState<Array<{ id: string; text: string; data: LocationData | null }>>([]);

  const [locatingPickup, setLocatingPickup] = useState(true);
  const [routeInfo, setRouteInfo] = useState<OlaRouteDistance | null>(null);
  const [calculatingRoute, setCalculatingRoute] = useState(false);
  const [gstRates, setGstRates] = useState<CabGstRates>(DEFAULT_CAB_GST_RATES);

  useEffect(() => {
    let active = true;
    fetchCabFleetConfig().then(({ config }) => {
      if (active) setCabFleetConfig(config);
    });
    fetchCabGstRates().then((g) => {
      if (active) setGstRates(g);
    });
    const onFleetUpdate = (e: Event) => {
      const detail = (e as CustomEvent<CabFleetConfig>).detail;
      if (detail) setCabFleetConfig(detail);
    };
    window.addEventListener(CAB_FLEET_UPDATED_EVENT, onFleetUpdate);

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
      window.removeEventListener(CAB_FLEET_UPDATED_EVENT, onFleetUpdate);
    };
  }, []);

  // Auto-detect user's current location for Pickup AND auto-resolve destination in Maps
  useEffect(() => {
    let active = true;

    const resolveQueryToLocation = async (query: string): Promise<LocationData | null> => {
      const res = await olaAutocomplete(query);
      const matches = res?.predictions || [];
      if (!matches.length) return null;
      const direct = matches.find((m) => Number.isFinite(m.lat) && Number.isFinite(m.lng));
      if (direct) {
        return {
          address: direct.description || query,
          lat: direct.lat!,
          lng: direct.lng!,
          placeId: direct.placeId,
        };
      }
      const first = matches[0];
      if (first.placeId) {
        const details = await olaPlaceDetails(first.placeId);
        if (details && Number.isFinite(details.lat) && Number.isFinite(details.lng)) {
          return {
            address: details.address || first.description || query,
            lat: details.lat,
            lng: details.lng,
            placeId: first.placeId,
          };
        }
      }
      return null;
    };

    const resolveDestination = async () => {
      if (initialDropCoords && Number.isFinite(initialDropCoords.lat) && Number.isFinite(initialDropCoords.lng)) {
        setDrop({
          address: toCity,
          lat: initialDropCoords.lat,
          lng: initialDropCoords.lng,
          placeId: initialDropCoords.placeId,
        });
        setDropText(toCity);
        return;
      }
      try {
        const normalizedQuery = toCity.split("/")[0]?.split("&")[0]?.trim() || toCity;
        let loc = await resolveQueryToLocation(normalizedQuery);
        if (!loc && normalizedQuery !== toCity) {
          loc = await resolveQueryToLocation(toCity);
        }
        if (active && loc) {
          setDrop(loc);
          setDropText(loc.address || toCity);
        }
      } catch {
        // leave destination text as toCity
      }
    };

    const resolveOriginFallback = async () => {
      try {
        const loc = await resolveQueryToLocation(fromCity);
        if (active && loc) {
          setPickup(loc);
          setPickupText(loc.address || fromCity);
          return;
        }
      } catch {
        // fall through to city center fallback
      } finally {
        if (active) setLocatingPickup(false);
      }
      const center = CITY_CENTER_COORDS[fromCity.trim().toLowerCase()];
      if (active && center) {
        setPickup({ address: fromCity, lat: center.lat, lng: center.lng });
        setPickupText(fromCity);
      }
    };

    void resolveDestination();

    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          if (!active) return;
          const { latitude, longitude } = pos.coords;
          try {
            const addr = await olaReverseGeocode(latitude, longitude);
            if (!active) return;
            const resolvedAddr = addr || `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
            setPickup({ address: resolvedAddr, lat: latitude, lng: longitude });
            setPickupText(resolvedAddr);
            setLocatingPickup(false);
          } catch {
            if (active) void resolveOriginFallback();
          }
        },
        () => {
          if (active) void resolveOriginFallback();
        },
        { enableHighAccuracy: false, timeout: 4500, maximumAge: 120000 }
      );
    } else {
      void resolveOriginFallback();
    }

    return () => {
      active = false;
    };
  }, [fromCity, toCity, initialDropCoords]);

  const resolvedWaypoints = useMemo(
    () =>
      stops
        .map((s) => s.data)
        .filter((d): d is LocationData => Boolean(d))
        .map((d) => ({ lat: d.lat, lng: d.lng, address: d.address })),
    [stops]
  );

  const routeCacheRef = useRef<Map<string, OlaRouteDistance>>(new Map());
  const lastRouteKeyRef = useRef<string>("");

  const routeKey = useMemo(() => {
    if (!pickup || !drop) return "";
    const wpKey = resolvedWaypoints
      .map((w) => `${w.lat.toFixed(5)},${w.lng.toFixed(5)}`)
      .join(";");
    return `${pickup.lat.toFixed(5)},${pickup.lng.toFixed(5)}->${drop.lat.toFixed(5)},${drop.lng.toFixed(5)}|${wpKey}`;
  }, [pickup, drop, resolvedWaypoints]);

  // Automatic real-time Ola Maps road distance calculation (debounced + cached by coordinates)
  useEffect(() => {
    if (!routeKey || !pickup || !drop) {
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
    const originSnapshot = { lat: pickup.lat, lng: pickup.lng };
    const destSnapshot = { lat: drop.lat, lng: drop.lng };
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
    // routeKey encodes exact pickup, drop, and waypoint coordinates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);

  useEffect(() => {
    setTravelDate((prev) => (prev < minDate ? minDate : prev));
    setReturnDate((prev) => (prev < minDate ? minDate : prev));
  }, [minDate]);

  useEffect(() => {
    if (!fareSettings.outstation_one_way_enabled && tripType === "one_way") {
      setTripType("round_trip");
    }
  }, [fareSettings.outstation_one_way_enabled, tripType]);

  const timeSlots = useMemo(
    () => getFilteredCabTimeSlots(travelDate, timingSettings),
    [travelDate, timingSettings]
  );
  const returnTimeSlots = useMemo(
    () => getFilteredCabTimeSlots(returnDate, timingSettings),
    [returnDate, timingSettings]
  );

  const effectiveTripType: "one_way" | "round_trip" =
    fareSettings.outstation_one_way_enabled ? tripType : "round_trip";

  const activeOneWayKm = routeInfo?.distanceKm ?? fallbackDistanceKm;
  const MAX_OUTSTATION_KM_PER_DAY = 400;
  const hardMaxDays = effectiveTripType === "round_trip" ? 5 : 2;
  const totalOutstationTripKm =
    effectiveTripType === "round_trip" ? activeOneWayKm * 2 : activeOneWayKm;
  const minRequiredDays = Math.min(
    hardMaxDays,
    Math.max(1, Math.ceil(totalOutstationTripKm / MAX_OUTSTATION_KM_PER_DAY))
  );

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
    if (effectiveTripType === "round_trip") {
      if (returnDate < minReturnDate) {
        setReturnDate(minReturnDate);
      } else if (returnDate > maxReturnDate) {
        setReturnDate(maxReturnDate);
      }
    }
  }, [effectiveTripType, minReturnDate, maxReturnDate, returnDate]);

  const tripDays = useMemo(() => {
    if (effectiveTripType === "one_way") return minRequiredDays;
    if (!travelDate || !returnDate) return minRequiredDays;
    const diff = differenceInCalendarDays(
      new Date(returnDate + "T00:00:00"),
      new Date(travelDate + "T00:00:00")
    );
    return Math.min(hardMaxDays, Math.max(minRequiredDays, diff + 1));
  }, [effectiveTripType, travelDate, returnDate, minRequiredDays, hardMaxDays]);

  const breakdown = useMemo(
    () =>
      calculateOutstationFare({
        oneWayDistanceKm: activeOneWayKm,
        tripType: effectiveTripType,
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
      activeOneWayKm,
      effectiveTripType,
      tripDays,
      pickupTime,
      travelDate,
      returnDate,
      returnTime,
      routeInfo?.durationMins,
      selectedCategory,
      fareSettings,
    ]
  );

  const activeBufferPackages = useMemo(
    () => getOutstationBufferPackages(cabFleetConfig).filter((p) => p.active),
    [cabFleetConfig]
  );
  const selectedBufferPkg = useMemo(
    () => activeBufferPackages.find((p) => p.id === selectedBufferId) ?? null,
    [activeBufferPackages, selectedBufferId]
  );
  const bufferPrice = selectedBufferPkg
    ? getBufferPackagePriceForCategory(selectedBufferPkg, selectedCategory)
    : 0;
  const bufferKm = selectedBufferPkg?.km ?? 0;
  const finalTotalFare = breakdown.totalFare + bufferPrice;
  const finalGrandTotal = breakdown.grandTotal + bufferPrice;

  const getQuickCategoryPrice = (cat: OutstationCabCategory) => {
    const catBuf = selectedBufferPkg
      ? getBufferPackagePriceForCategory(selectedBufferPkg, cat)
      : 0;
    return (
      calculateOutstationFare({
        oneWayDistanceKm: activeOneWayKm,
        tripType: effectiveTripType,
        days: tripDays,
        pickupTime,
        travelDate,
        returnDate,
        returnTime,
        oneWayDurationMins: routeInfo?.durationMins,
        category: cat,
        settings: fareSettings,
      }).grandTotal + catBuf
    );
  };

  const handleBookWhatsApp = () => {
    const totalWithGst =
      finalGrandTotal + computeCabDisplayGst(finalGrandTotal, gstRates.outstation_cabs);
    const lines = [
      `*XPLORWING CAB QUOTE*`,
      ``,
      `Service: Outstation (${effectiveTripType === "round_trip" ? "Round Trip" : "One Way"})`,
      `Cab Class: ${selectedCategory}`,
      pickup ? `Pickup: ${pickup.address}` : `Pickup: ${pickupText || fromCity}`,
      ...(resolvedWaypoints.length > 0
        ? resolvedWaypoints.map((w, i) => `Stop ${i + 1}: ${w.address}`)
        : []),
      drop ? `Drop: ${drop.address}` : `Drop: ${dropText || toCity}`,
      `Distance: ${activeOneWayKm} km one-way${bufferKm > 0 ? ` (+${bufferKm} km buffer)` : ""}`,
      `Date & Time: ${travelDate} at ${pickupTime}`,
      effectiveTripType === "round_trip"
        ? `Return: ${returnDate} at ${returnTime} (${tripDays} day${tripDays > 1 ? "s" : ""})`
        : "",
      bufferKm > 0 ? `Buffer Package: +${bufferKm} km (₹${bufferPrice})` : "",
      ``,
      `*Total Estimated Fare: ₹${totalWithGst.toLocaleString("en-IN")}* (incl. GST)`,
      `Includes cab, driver allowance & GST. Tolls, parking & state permits payable as per actuals.`,
    ]
      .filter((line, idx, arr) => !(line === "" && arr[idx - 1] === ""))
      .join("\n");

    window.open(
      `https://wa.me/919492986413?text=${encodeURIComponent(lines)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const handleProceedCheckout = () => {
    const pickupAddr = pickup?.address || pickupText.trim();
    const dropAddr = drop?.address || dropText.trim();
    if (!pickupAddr || !dropAddr) {
      toast.error("Please select both Pickup and Destination locations.");
      return;
    }

    const meta = getCategoryModelMeta(cabFleetConfig, selectedCategory);
    const stopNote =
      resolvedWaypoints.length > 0
        ? ` | Stops: ${resolvedWaypoints.map((w) => w.address).join(" -> ")}`
        : "";
    const tripSummary = `${
      effectiveTripType === "round_trip" ? "Round Trip" : "One Way"
    } (${tripDays}d)${stopNote}`;

    onClose?.();
    navigate("/confirm-and-pay", {
      state: {
        booking: {
          listingType: "vehicle" as const,
          listingCouponType: "cabs" as const,
          hostId: adminHostId || "00000000-0000-0000-0000-000000000000",
          listingTitle: `Outstation ${
            effectiveTripType === "round_trip" ? "Round Trip" : "One-Way"
          } (${selectedCategory}) — ${toCity}`,
          listingImage: meta.img,
          currencySymbol: "₹",
          unitLabel: effectiveTripType === "round_trip" ? `${tripDays} Day(s)` : "Trip",
          unitPrice: finalTotalFare,
          quantity: 1,
          startDate: new Date(travelDate + "T00:00:00").toISOString(),
          endDate: new Date(
            (effectiveTripType === "round_trip" ? returnDate : travelDate) + "T00:00:00"
          ).toISOString(),
          description: `${pickupAddr} → ${dropAddr} (${activeOneWayKm} km${bufferKm > 0 ? ` + ${bufferKm} km buffer` : ""}) · ${tripSummary}`,
          subtotal: finalTotalFare,
          discount: 0,
          serviceFee: breakdown.platformFee,
          total: finalGrandTotal,
          bookingSource: "outstation_cab" as const,
          cabDetails: {
            booking_source: "outstation_cab",
            pickup_location: pickupAddr,
            drop_location: dropAddr,
            stops: resolvedWaypoints.map((w) => w.address),
            pickup_latitude: pickup?.lat,
            pickup_longitude: pickup?.lng,
            pickup_place_id: pickup?.placeId,
            drop_latitude: drop?.lat,
            drop_longitude: drop?.lng,
            drop_place_id: drop?.placeId,
            travel_date: travelDate,
            pickup_time: pickupTime,
            return_date: effectiveTripType === "round_trip" ? returnDate : undefined,
            return_time: effectiveTripType === "round_trip" ? returnTime : undefined,
            return_location: effectiveTripType === "round_trip" ? pickupAddr : undefined,
            cab_type: selectedCategory,
            trip_type: effectiveTripType === "round_trip" ? "Round Trip" : "One Way",
            fare_amount: finalGrandTotal,
            platform_fee: breakdown.platformFee,
            state: "Karnataka",
            distance_km: breakdown.effectiveBillableKm + bufferKm,
            buffer_km: bufferKm,
            buffer_price: bufferPrice,
            waypoints: resolvedWaypoints,
          },
        },
      },
    });
  };

  return (
    <div className="w-full max-w-full min-w-0 overflow-hidden rounded-[20px] sm:rounded-[22px] bg-gradient-to-b from-[#005445] via-[#005445] to-[#003b30] p-1.5 sm:p-2 shadow-2xl">
      {/* Header + Outstation Pill */}
      <div className="px-1.5 pt-0.5 pb-1.5 sm:pb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Compass className="h-4 w-4 text-[#E5F76D] shrink-0" />
          <h3 className="font-['Public_Sans','Plus_Jakarta_Sans',sans-serif] text-sm sm:text-base font-extrabold text-white truncate">
            Outstation Cab to {toCity}
          </h3>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Badge className="bg-[#E5F76D] text-[#005445] border-0 text-[10px] font-bold px-2 py-0.5 rounded-full">
            Live GPS Fare
          </Badge>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close booking dialog"
              className="h-6 w-6 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Inner Rounded Card Search Surface + Responsive Side-by-Side / View-Switch Map Picker */}
      <div className={mapPickerTarget ? "lg:flex lg:items-stretch lg:gap-2" : ""}>
      <div
        className={`w-full min-w-0 overflow-hidden rounded-[15px] sm:rounded-[16px] bg-card text-foreground p-2 sm:p-3 shadow-xl space-y-1.5 sm:space-y-2 ${
          mapPickerTarget ? "hidden lg:block lg:w-[490px] lg:shrink-0" : ""
        }`}
      >
        {/* Outstation Trip Type + Add Stop */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setTripType("round_trip")}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                effectiveTripType === "round_trip"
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
                  setTripType("one_way");
                  if (!isVehicleOneWayAllowed(selectedCategory, fareSettings)) {
                    setSelectedCategory("Sedan");
                    toast.info(`${selectedCategory} is Round Trip only. Switched to Sedan.`);
                  }
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                  effectiveTripType === "one_way"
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
                  { id: `modal-stop-${Date.now()}-${prev.length}`, text: "", data: null },
                ])
              }
              className="text-[11px] font-bold text-[#005445] dark:text-[#E5F76D] hover:underline inline-flex items-center gap-0.5"
            >
              <Plus className="h-3 w-3" /> Add Stop
            </button>
          )}
        </div>

        {/* Side-by-Side From (Auto Current Location) / To (Destination Map Editable) on Desktop */}
        <div className="space-y-1.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <div className="rounded-xl border border-border/80 bg-background/70 px-2.5 py-1.5 min-w-0">
              <LocationAutocomplete
                label={locatingPickup ? "From (Detecting...)" : "From (Pickup) *"}
                value={pickupText}
                placeholder="Detecting location or type pickup..."
                restrictToCity={null}
                showMap={false}
                allowMapModal={true}
                compact={true}
                selectedCoords={pickup}
                onRequestMapPicker={() => setMapPickerTarget({ kind: "pickup" })}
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

            <div className="rounded-xl border border-border/80 bg-background/70 px-2.5 py-1.5 min-w-0">
              <LocationAutocomplete
                label={`To (${toCity}) *`}
                value={dropText}
                placeholder={`Exact drop in ${toCity}...`}
                restrictToCity={null}
                showMap={false}
                allowMapModal={true}
                compact={true}
                selectedCoords={drop}
                onRequestMapPicker={() => setMapPickerTarget({ kind: "drop" })}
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
          </div>

          {stops.length > 0 && (
            <div className="space-y-1.5 pl-2 border-l-2 border-dashed border-[#005445]/30">
              {stops.map((s, idx) => (
                <div key={s.id} className="flex items-end gap-1">
                  <div className="flex-1 min-w-0 rounded-xl border border-border/80 bg-background/70 px-2.5 py-1.5">
                    <LocationAutocomplete
                      label={`Stop ${idx + 1}`}
                      value={s.text}
                      placeholder={`Type stop ${idx + 1}...`}
                      restrictToCity={null}
                      showMap={false}
                      allowMapModal={true}
                      compact={true}
                      selectedCoords={s.data}
                      onRequestMapPicker={() =>
                        setMapPickerTarget({ kind: "stop", stopId: s.id, index: idx })
                      }
                      onClear={() =>
                        setStops((prev) =>
                          prev.map((item) =>
                            item.id === s.id ? { ...item, text: "", data: null } : item
                          )
                        )
                      }
                      onChange={(loc) =>
                        setStops((prev) =>
                          prev.map((item) =>
                            item.id === s.id ? { ...item, text: loc.address, data: loc } : item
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
                    onClick={() => setStops((prev) => prev.filter((item) => item.id !== s.id))}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Merged Pickup & Return Date+Time (2 Compact Side-by-Side Boxes) */}
        <div
          className={`grid gap-1.5 ${
            effectiveTripType === "round_trip" ? "grid-cols-2" : "grid-cols-1"
          }`}
        >
          <div className="rounded-xl border border-border/80 bg-background/70 px-2 sm:px-2.5 py-1 sm:py-1.5 space-y-0.5 sm:space-y-1">
            <Label className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground block leading-none">
              Pickup
            </Label>
            <div className="flex items-center justify-between gap-1 min-w-0">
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
                portalled={false}
              />
              <span className="h-3.5 w-px bg-border shrink-0" />
              <CabTimeSlotPicker
                value={pickupTime}
                onChange={setPickupTime}
                slots={timeSlots}
                placeholder="Time"
                compact={true}
                portalled={false}
              />
            </div>
          </div>

          {effectiveTripType === "round_trip" && (
            <div className="rounded-xl border border-border/80 bg-background/70 px-2 sm:px-2.5 py-1 sm:py-1.5 space-y-0.5 sm:space-y-1">
              <Label className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground block leading-none">
                Return Start ({tripDays}d)
              </Label>
              <div className="flex items-center justify-between gap-1 min-w-0">
                <DatePickerPopover
                  value={returnDate}
                  onChange={setReturnDate}
                  minDate={new Date(minReturnDate + "T00:00:00")}
                  maxDate={new Date(maxReturnDate + "T00:00:00")}
                  placeholder="Date"
                  compact={true}
                  portalled={false}
                />
                <span className="h-3.5 w-px bg-border shrink-0" />
                <CabTimeSlotPicker
                  value={returnTime}
                  onChange={setReturnTime}
                  slots={returnTimeSlots}
                  placeholder="Time"
                  compact={true}
                  portalled={false}
                />
              </div>
            </div>
          )}
        </div>

        {minRequiredDays > 1 && (
          <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[10px] font-medium text-amber-800 dark:text-amber-300">
            <Info className="h-3 w-3 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              {Math.round(totalOutstationTripKm)} km{" "}
              {effectiveTripType === "round_trip" ? "round trip" : "one-way"} exceeds 400 km/day limit — {minRequiredDays} days driver allowance applied.
            </span>
          </div>
        )}

        {/* Transparent Car Cards + Color Dots */}
        <div className="space-y-1.5">
          <div className="grid grid-cols-3 gap-2">
            {(["Sedan", "MUV", "SUV"] as const).map((cat) => {
              const active = selectedCategory === cat;
              const meta = getCategoryModelMeta(cabFleetConfig, cat);
              const tierPrice = getQuickCategoryPrice(cat);
              const seatCount = meta.seats.replace(/\s*Seats?/i, "");
              return (
                <button
                  key={`modal-tier-${cat}`}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`flex flex-col items-center justify-center py-1.5 sm:py-2 px-1 sm:px-1.5 rounded-2xl text-center transition-all ${
                    active
                      ? "bg-[#E5F76D]/45 dark:bg-[#005445]/35 ring-1 ring-[#005445]/35 shadow-sm"
                      : "bg-muted/55 hover:bg-muted/85"
                  }`}
                >
                  <TransparentCarImg
                    src={meta.img}
                    fallbackSrc={CATEGORY_FALLBACK_IMG[cat]}
                    alt={meta.name}
                    className="h-7 sm:h-9 w-14 sm:w-16 object-contain mb-0.5 sm:mb-1 drop-shadow-sm"
                  />
                  <span className="text-xs font-extrabold text-foreground leading-tight">
                    ₹{tierPrice.toLocaleString("en-IN")}
                  </span>
                  <span className="text-[10px] font-medium text-muted-foreground leading-tight mt-0.5">
                    {cat} · {seatCount}-seater
                  </span>
                  {meta.colorVariants.length > 0 && (
                    <div className="flex items-center justify-center gap-1 mt-1">
                      {meta.colorVariants.slice(0, 5).map((hex, idx) => (
                        <span
                          key={`${cat}-mc-${idx}`}
                          className="h-2 w-2 rounded-full border border-black/15 dark:border-white/25"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {(["Tempo Traveller", "Urbania"] as const).map((cat) => {
              const active = selectedCategory === cat;
              const meta = getCategoryModelMeta(cabFleetConfig, cat);
              const oneWayBlocked =
                effectiveTripType === "one_way" && !isVehicleOneWayAllowed(cat, fareSettings);
              const tierPrice = getQuickCategoryPrice(cat);
              return (
                <button
                  key={`modal-tier-${cat}`}
                  type="button"
                  onClick={() => {
                    if (oneWayBlocked) {
                      setTripType("round_trip");
                      toast.info(`${cat} is Round Trip only. Switched to Round Trip.`);
                    }
                    setSelectedCategory(cat);
                  }}
                  className={`flex items-center justify-between px-2 py-1 rounded-xl border text-left transition-all ${
                    active
                      ? "border-[#005445] bg-[#005445]/8 shadow-sm"
                      : "border-border bg-background hover:border-[#005445]/35"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold text-foreground truncate">{cat}</p>
                    <p className="text-[9px] text-muted-foreground">
                      {meta.seats}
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
        </div>

        {/* Live Route Distance Pill */}
        {(calculatingRoute || routeInfo) && (
          <div className="flex items-center justify-between text-[11px] px-2.5 py-1 rounded-full bg-muted/50 border border-border/70">
            {calculatingRoute ? (
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin text-[#005445]" />
                Calculating live route...
              </span>
            ) : routeInfo ? (
              <>
                <span className="font-semibold text-[#005445] dark:text-[#E5F76D] flex items-center gap-1">
                  <Navigation className="h-3 w-3" />
                  {routeInfo.distanceKm} km • ~{routeInfo.durationMins} mins
                </span>
                <span className="text-muted-foreground">
                  {routeInfo.provider === "ola_maps" || routeInfo.provider === "ola_cache"
                    ? "Live Route"
                    : "Road Est."}
                </span>
              </>
            ) : null}
          </div>
        )}

        {/* Optional Safe-Side Buffer KM Pills */}
        {activeBufferPackages.length > 0 && (
          <div className="space-y-1">
            <Label className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground block leading-none">
              Add Safe-Side Buffer KM (Optional)
            </Label>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedBufferId(null)}
                className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors ${
                  selectedBufferId === null
                    ? "bg-[#005445] text-white border-[#005445]"
                    : "bg-background text-foreground border-border hover:border-[#005445]/40"
                }`}
              >
                No Buffer
              </button>
              {activeBufferPackages.map((pkg) => {
                const active = selectedBufferId === pkg.id;
                const pkgPrice = getBufferPackagePriceForCategory(pkg, selectedCategory);
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => setSelectedBufferId(active ? null : pkg.id)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors ${
                      active
                        ? "bg-[#005445] text-white border-[#005445]"
                        : "bg-background text-foreground border-border hover:border-[#005445]/40"
                    }`}
                  >
                    +{pkg.km} km · ₹{pkgPrice}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Fare Total & Transparent Time/Distance Estimation */}
        <div className="pt-1.5 border-t border-border/80 space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-bold text-xs text-foreground leading-tight">
                  Total Payable
                </span>
                <CabFareBreakdownBubble
                  title="Fare Breakdown"
                  subtitle={`${selectedCategory} · ${
                    effectiveTripType === "round_trip"
                      ? `Round Trip (${breakdown.days}D)`
                      : "One Way"
                  }`}
                  rows={(() => {
                    const gstAmt = computeCabDisplayGst(
                      finalGrandTotal,
                      gstRates.outstation_cabs
                    );
                    const rows: FareBreakdownBubbleRow[] = [
                      {
                        label:
                          breakdown.unusedKmDiscount > 0
                            ? `${Math.round(breakdown.actualTripKm)} km Trip`
                            : `${breakdown.effectiveBillableKm} km × ₹${breakdown.perKmRate}`,
                        value: `₹${breakdown.distanceCharge.toLocaleString("en-IN")}`,
                      },
                      {
                        label: `Driver Bata (${breakdown.days}d)`,
                        value: `₹${breakdown.driverBataTotal.toLocaleString("en-IN")}`,
                      },
                    ];
                    if (breakdown.extraHourCharge > 0) {
                      rows.push({
                        label: `Extra Waiting (${breakdown.extraHours}h)`,
                        value: `₹${breakdown.extraHourCharge.toLocaleString("en-IN")}`,
                      });
                    }
                    if (breakdown.nightCharge > 0) {
                      rows.push({
                        label: "Night / Time Allowance",
                        value: `₹${breakdown.nightCharge.toLocaleString("en-IN")}`,
                      });
                    }
                    if (breakdown.platformFee > 0) {
                      rows.push({
                        label: "Platform Fee",
                        value: `₹${breakdown.platformFee.toLocaleString("en-IN")}`,
                      });
                    }
                    if (gstAmt > 0) {
                      rows.push({
                        label: `GST (${gstRates.outstation_cabs.gst_percentage || 5}%)`,
                        value: `₹${gstAmt.toLocaleString("en-IN")}`,
                      });
                    }
                    const totalDisc =
                      breakdown.unusedKmDiscount + breakdown.rateDiscountSavings;
                    if (totalDisc > 0) {
                      rows.push({
                        label: "Savings Applied",
                        value: `-₹${totalDisc.toLocaleString("en-IN")}`,
                        tone: "green",
                      });
                    }
                    return rows;
                  })()}
                  totalLabel="Total Payable"
                  totalValue={`₹${(
                    finalGrandTotal +
                    computeCabDisplayGst(finalGrandTotal, gstRates.outstation_cabs)
                  ).toLocaleString("en-IN")}`}
                  totalSubtext="Excl. toll, parking & state permits"
                />
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-[#E5F76D]/55 dark:bg-[#005445]/60 text-[#005445] dark:text-[#E5F76D] text-[10px] font-extrabold tracking-tight">
                  {breakdown.unusedKmDiscount > 0
                    ? Math.round(breakdown.actualTripKm)
                    : breakdown.effectiveBillableKm}{" "}
                  km / {breakdown.includedHours} hrs Included
                </span>
              </div>
              <div className="text-[10px] font-semibold leading-snug space-y-0.5">
                <p className="text-[#005445] dark:text-[#E5F76D]">
                  Incl. driver allowance, night allowance &amp; GST
                </p>
                <p className="text-rose-500/80 dark:text-rose-300/80">
                  Excl. toll, parking &amp; state permits
                </p>
              </div>
            </div>
            <div className="flex flex-col items-end shrink-0">
              {(breakdown.unusedKmDiscount + breakdown.rateDiscountSavings) > 0 && (
                <span className="text-xs font-bold text-muted-foreground line-through leading-none">
                  ₹{(finalGrandTotal + computeCabDisplayGst(finalGrandTotal, gstRates.outstation_cabs) + breakdown.unusedKmDiscount + breakdown.rateDiscountSavings).toLocaleString("en-IN")}
                </span>
              )}
              <span className="font-black text-lg text-[#005445] dark:text-[#E5F76D] leading-tight">
                ₹{(finalGrandTotal + computeCabDisplayGst(finalGrandTotal, gstRates.outstation_cabs)).toLocaleString("en-IN")}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[9.5px] text-muted-foreground bg-muted/45 rounded-lg px-2 py-1">
            <span>
              Est. <strong>{breakdown.totalTripHours}h</strong> trip ({breakdown.includedHours}h &amp;{" "}
              {breakdown.unusedKmDiscount > 0
                ? Math.round(breakdown.actualTripKm)
                : breakdown.effectiveBillableKm}
              km incl.)
            </span>
            <span>
              Extra: ₹{breakdown.perKmRate}/km · ₹{breakdown.extraHourRate}/hr
            </span>
          </div>
        </div>

        {/* WhatsApp + Checkout */}
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleBookWhatsApp}
            className="h-8 sm:h-9 px-3 rounded-full border-[#005445]/30 text-[#005445] dark:text-[#E5F76D] text-xs font-bold shrink-0"
          >
            <MessageCircle className="h-3.5 w-3.5 mr-1" />
            WhatsApp
          </Button>
          <Button
            type="button"
            onClick={handleProceedCheckout}
            className="flex-1 h-8 sm:h-9 rounded-full bg-[#005445] hover:bg-[#004438] text-white font-bold text-xs sm:text-sm shadow-sm"
          >
            <Car className="h-3.5 w-3.5 mr-1.5 text-[#E5F76D]" />
            Checkout
          </Button>
        </div>
      </div>

      {mapPickerTarget && (() => {
        const stopItem =
          mapPickerTarget.kind === "stop"
            ? stops.find((st) => st.id === mapPickerTarget.stopId)
            : null;
        const pickerTitle =
          mapPickerTarget.kind === "pickup"
            ? "Pick Pickup Location"
            : mapPickerTarget.kind === "drop"
            ? `Pick Drop in ${toCity}`
            : `Pick Stop ${mapPickerTarget.index + 1}`;
        const initialCoords =
          mapPickerTarget.kind === "pickup"
            ? pickup
            : mapPickerTarget.kind === "drop"
            ? drop
            : stopItem?.data ?? null;

        return (
          <div className="flex-1 min-w-0">
            <InlineMapPickerPanel
              key={
                mapPickerTarget.kind === "stop"
                  ? `stop-${mapPickerTarget.stopId}`
                  : mapPickerTarget.kind
              }
              title={pickerTitle}
              initialCoords={initialCoords}
              onCancel={() => setMapPickerTarget(null)}
              onConfirm={(loc) => {
                if (mapPickerTarget.kind === "pickup") {
                  setPickup(loc);
                  setPickupText(loc.address);
                } else if (mapPickerTarget.kind === "drop") {
                  setDrop(loc);
                  setDropText(loc.address);
                } else {
                  setStops((prev) =>
                    prev.map((item) =>
                      item.id === mapPickerTarget.stopId
                        ? { ...item, text: loc.address, data: loc }
                        : item
                    )
                  );
                }
                setMapPickerTarget(null);
              }}
            />
          </div>
        );
      })()}
      </div>
    </div>
  );
}
