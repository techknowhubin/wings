import { useEffect, useMemo, useRef, useState } from "react";
import { addDays, format } from "date-fns";
import {
  Briefcase,
  Bus,
  Car,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Loader2,
  MapPin,
  Plane,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { DatePickerPopover } from "@/components/ui/date-picker";
import { CabTimeSlotPicker } from "@/components/ui/cab-time-picker";
import { LocationData } from "@/components/LocationAutocomplete";
import {
  CalculatorMode,
  CalculatorPrefillPayload,
} from "@/components/AutomatedCabFareCalculator";
import {
  CabFareSettings,
  DEFAULT_CAB_FARE_SETTINGS,
  OutstationCabCategory,
  fetchCabFareSettings,
  olaAutocomplete,
  olaPlaceDetails,
  OlaPrediction,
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
import heroOutstationCabs from "@/assets/hero-outstation-cabs.jpg";
import heroOutstationCabs1 from "@/assets/hero-outstation-cabs-1.jpg";
import heroAirportCabs from "@/assets/airport-cabs.jpeg";
import sedanImg from "@/assets/sedan.png";
import muvImg from "@/assets/muv.png";
import suvImg from "@/assets/suv.png";

const HERO_SLIDES = [
  { src: heroOutstationCabs, alt: "Premium chauffeur outstation highway ride" },
  { src: heroAirportCabs, alt: "On-time executive airport transfer cab" },
  { src: heroOutstationCabs1, alt: "Comfortable intercity group travel fleet" },
];

type CategoryFilter = "all" | CalculatorMode;

interface RideCategoryCardItem {
  id: string;
  filterGroup: CalculatorMode;
  mode: CalculatorMode;
  category?: OutstationCabCategory;
  title: string;
  metric: string;
  badge: string;
  badgeTone: string;
  icon: typeof Car;
}

interface PremiumCabsHeroProps {
  onQuickSearch: (payload: Omit<CalculatorPrefillPayload, "nonce">) => void;
}

export default function PremiumCabsHero({ onQuickSearch }: PremiumCabsHeroProps) {
  const { selectedCity } = useCity();
  const [slideIdx, setSlideIdx] = useState(0);
  const [fareSettings, setFareSettings] = useState<CabFareSettings>(
    DEFAULT_CAB_FARE_SETTINGS
  );
  const [timingSettings, setTimingSettings] = useState<CabTimingSettings>(
    DEFAULT_CAB_TIMING_SETTINGS
  );

  // Search bar state
  const [searchMode, setSearchMode] = useState<CalculatorMode>("outstation");
  const [pickupQuery, setPickupQuery] = useState("");
  const [dropQuery, setDropQuery] = useState("");
  const [pickupLoc, setPickupLoc] = useState<LocationData | null>(null);
  const [dropLoc, setDropLoc] = useState<LocationData | null>(null);
  const [airportCode, setAirportCode] = useState<string>(() =>
    selectedCity === "bangalore" ? "BLR" : "HYD"
  );
  const [activeField, setActiveField] = useState<"pickup" | "drop" | null>(null);
  const [predictions, setPredictions] = useState<OlaPrediction[]>([]);
  const [isSearchingPlace, setIsSearchingPlace] = useState(false);

  const minDate = useMemo(() => getMinCabBookingDate(timingSettings), [timingSettings]);
  const [travelDate, setTravelDate] = useState<string>(
    format(addDays(new Date(), 1), "yyyy-MM-dd")
  );
  const [pickupTime, setPickupTime] = useState<string>("08:00");

  // Category showcase state
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const catScrollRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, []);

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
            same_day_restrictions_enabled: data.same_day_restrictions_enabled ?? true,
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
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    setTravelDate((prev) => (prev < minDate ? minDate : prev));
  }, [minDate]);

  const timeSlots = useMemo(
    () => getFilteredCabTimeSlots(travelDate, timingSettings),
    [travelDate, timingSettings]
  );

  useEffect(() => {
    if (timeSlots.length > 0 && !timeSlots.some((s) => s.value === pickupTime)) {
      setPickupTime(timeSlots[0].value);
    }
  }, [timeSlots, pickupTime]);

  const triggerAutocomplete = (field: "pickup" | "drop", value: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const trimmed = value.trim();
    if (trimmed.length < 2) {
      setPredictions([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setIsSearchingPlace(true);
      try {
        const res = await olaAutocomplete(
          trimmed,
          searchMode === "outstation" ? null : selectedCity
        );
        setPredictions(res.predictions);
      } catch {
        setPredictions([]);
      } finally {
        setIsSearchingPlace(false);
      }
    }, 300);
  };

  const handleSelectPrediction = async (
    field: "pickup" | "drop",
    pred: OlaPrediction
  ) => {
    setActiveField(null);
    setPredictions([]);
    let loc: LocationData | null = null;

    if (typeof pred.lat === "number" && typeof pred.lng === "number") {
      loc = {
        address: pred.description,
        lat: pred.lat,
        lng: pred.lng,
        placeId: pred.placeId,
      };
    } else {
      const details = await olaPlaceDetails(pred.placeId);
      if (details) {
        loc = {
          address: details.address || pred.description,
          lat: details.lat,
          lng: details.lng,
          placeId: details.placeId,
        };
      }
    }

    if (field === "pickup") {
      setPickupQuery(loc?.address || pred.description);
      if (loc) setPickupLoc(loc);
    } else {
      setDropQuery(loc?.address || pred.description);
      if (loc) setDropLoc(loc);
    }
  };

  const resolveTypedPlace = async (
    query: string,
    existing: LocationData | null
  ): Promise<LocationData | null> => {
    if (existing && existing.address === query) return existing;
    const trimmed = query.trim();
    if (trimmed.length < 2) return existing;
    const res = await olaAutocomplete(
      trimmed,
      searchMode === "outstation" ? null : selectedCity
    );
    const first = res.predictions[0];
    if (!first) return existing;
    if (typeof first.lat === "number" && typeof first.lng === "number") {
      return {
        address: first.description,
        lat: first.lat,
        lng: first.lng,
        placeId: first.placeId,
      };
    }
    const details = await olaPlaceDetails(first.placeId);
    if (!details) return existing;
    return {
      address: details.address || first.description,
      lat: details.lat,
      lng: details.lng,
      placeId: details.placeId,
    };
  };

  const handleSubmitSearch = async () => {
    setActiveField(null);
    setPredictions([]);
    const [resolvedPickup, resolvedDrop] = await Promise.all([
      resolveTypedPlace(pickupQuery, pickupLoc),
      searchMode === "airport"
        ? Promise.resolve(null)
        : resolveTypedPlace(dropQuery, dropLoc),
    ]);

    if (resolvedPickup) {
      setPickupLoc(resolvedPickup);
      setPickupQuery(resolvedPickup.address);
    }
    if (resolvedDrop) {
      setDropLoc(resolvedDrop);
      setDropQuery(resolvedDrop.address);
    }

    onQuickSearch({
      mode: searchMode,
      pickup: resolvedPickup,
      drop: resolvedDrop,
      travelDate,
      pickupTime,
      airportCode,
      airportSubType: "drop",
    });
  };

  const airportBaseSedan = fareSettings.airport_rates?.rates?.Sedan?.base_fare ?? 1099;
  const airportInclKm = fareSettings.airport_rates?.included_distance_km ?? 35;
  const local4hSedan = fareSettings.local_rates?.Sedan?.pkg_4h_40km ?? 1399;
  const sedanRtRate = fareSettings.outstation_rates?.Sedan?.round_trip_per_km ?? 13;
  const muvRtRate = fareSettings.outstation_rates?.MUV?.round_trip_per_km ?? 16;
  const suvRtRate = fareSettings.outstation_rates?.SUV?.round_trip_per_km ?? 19;
  const tempoRtRate =
    fareSettings.outstation_rates?.["Tempo Traveller"]?.round_trip_per_km ?? 26;

  const categories: RideCategoryCardItem[] = [
    {
      id: "cat-airport",
      filterGroup: "airport",
      mode: "airport",
      category: "Sedan",
      title: "Airport Transfer",
      metric: `From ₹${airportBaseSedan.toLocaleString("en-IN")} · ${airportInclKm} km`,
      badge: "Popular",
      badgeTone: "bg-[#E5F76D]/55 text-[#005445]",
      icon: Plane,
    },
    {
      id: "cat-local",
      filterGroup: "local",
      mode: "local",
      category: "Sedan",
      title: "Local Hourly",
      metric: `From ₹${local4hSedan.toLocaleString("en-IN")} · 4h / 40km`,
      badge: "Best value",
      badgeTone: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200",
      icon: Clock,
    },
    {
      id: "cat-sedan",
      filterGroup: "outstation",
      mode: "outstation",
      category: "Sedan",
      title: "Executive Sedan",
      metric: `₹${sedanRtRate}/km · 4 Seats`,
      badge: "Top rated",
      badgeTone: "bg-[#E5F76D]/55 text-[#005445]",
      icon: Car,
    },
    {
      id: "cat-muv",
      filterGroup: "outstation",
      mode: "outstation",
      category: "MUV",
      title: "Spacious MUV",
      metric: `₹${muvRtRate}/km · 6 Seats`,
      badge: "Family pick",
      badgeTone: "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200",
      icon: Users,
    },
    {
      id: "cat-suv",
      filterGroup: "outstation",
      mode: "outstation",
      category: "SUV",
      title: "Luxury SUV",
      metric: `₹${suvRtRate}/km · 7 Seats`,
      badge: "Executive",
      badgeTone: "bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-200",
      icon: Briefcase,
    },
    {
      id: "cat-tempo",
      filterGroup: "outstation",
      mode: "outstation",
      category: "Tempo Traveller",
      title: "Tempo & Urbania",
      metric: `₹${tempoRtRate}/km · 12–17 Seats`,
      badge: "Group favorite",
      badgeTone: "bg-secondary text-secondary-foreground",
      icon: Bus,
    },
  ];

  const visibleCategories =
    categoryFilter === "all"
      ? categories
      : categories.filter((c) => c.filterGroup === categoryFilter);

  const cityAirport =
    DEFAULT_AIRPORTS.find((a) => a.code === airportCode) ?? DEFAULT_AIRPORTS[0];

  const scrollCategories = (dir: "left" | "right") => {
    const el = catScrollRef.current;
    if (!el) return;
    el.scrollBy({
      left: dir === "left" ? -260 : 260,
      behavior: "smooth",
    });
  };

  return (
    <section className="w-full pt-3 md:pt-5 pb-6 md:pb-10">
      <div className="container mx-auto px-3 sm:px-4 max-w-6xl">
        {/* ── Showcase Hero / Slider Frame ── */}
        <div className="relative rounded-3xl md:rounded-[32px] overflow-hidden border border-[#005445]/12 shadow-medium min-h-[340px] sm:min-h-[390px] md:min-h-[430px] flex flex-col justify-center items-center px-4 sm:px-8 pt-10 pb-20 md:pt-12 md:pb-24 bg-[#f5f8f6] dark:bg-[#05211c]">
          {/* Crossfading slider backdrop */}
          <AnimatePresence mode="sync">
            <motion.img
              key={HERO_SLIDES[slideIdx].src}
              src={HERO_SLIDES[slideIdx].src}
              alt={HERO_SLIDES[slideIdx].alt}
              initial={{ opacity: 0, scale: 1.03 }}
              animate={{ opacity: 0.34, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.1, ease: "easeOut" }}
              className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
            />
          </AnimatePresence>

          {/* Soft atmospheric gradient veil */}
          <div className="absolute inset-0 bg-gradient-to-b from-white/80 via-white/55 to-white/90 dark:from-[#031c17]/90 dark:via-[#031c17]/75 dark:to-[#041d18]/95 pointer-events-none" />

          {/* Subtle geometric orbit lines */}
          <div className="absolute -left-20 top-10 w-64 h-64 rounded-full border border-[#005445]/10 dark:border-[#E5F76D]/10 pointer-events-none" />
          <div className="absolute -right-16 bottom-12 w-72 h-72 rounded-full border border-[#005445]/10 dark:border-[#E5F76D]/10 pointer-events-none" />

          {/* Left floating route telemetry micro-card (desktop) */}
          <motion.div
            initial={{ opacity: 0, x: -18 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.15 }}
            className="hidden lg:flex items-center gap-3 absolute left-8 top-1/2 -translate-y-4 z-10 rounded-2xl bg-white/95 dark:bg-card/95 backdrop-blur-md border border-[#005445]/10 shadow-medium px-3.5 py-2.5 max-w-[230px]"
          >
            <div className="h-10 w-10 rounded-xl bg-[#005445] text-[#E5F76D] flex items-center justify-center shrink-0">
              <Plane className="h-4 w-4" />
            </div>
            <div className="min-w-0 text-left">
              <p className="text-xs font-bold text-foreground truncate">
                {cityAirport.code} Airport Transfer
              </p>
              <p className="text-[11px] text-muted-foreground">
                {airportInclKm} km included · ₹{airportBaseSedan.toLocaleString("en-IN")}
              </p>
            </div>
          </motion.div>

          {/* Right floating fleet & dispatch micro-card (desktop) */}
          <motion.div
            initial={{ opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="hidden lg:block absolute right-8 top-1/2 -translate-y-8 z-10 rounded-2xl bg-white/95 dark:bg-card/95 backdrop-blur-md border border-[#005445]/10 shadow-medium p-3 w-[185px]"
          >
            <div className="rounded-xl bg-gradient-to-br from-[#005445] to-[#00705d] p-2.5 text-white mb-2.5 flex items-center justify-between gap-2">
              <div className="text-left">
                <p className="text-[10px] uppercase tracking-wider text-[#E5F76D] font-bold">
                  24×7 Dispatch
                </p>
                <p className="text-xs font-bold leading-tight">Live Routing</p>
              </div>
              <img
                src={suvImg}
                alt="Premium SUV"
                className="h-8 w-12 object-contain shrink-0"
              />
            </div>
            <div className="flex items-center justify-between px-0.5">
              {["M", "T", "W", "T", "F", "S", "S"].map((day, idx) => (
                <div key={`${day}-${idx}`} className="flex flex-col items-center gap-1">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      idx < 5
                        ? "bg-[#005445] dark:bg-[#E5F76D]"
                        : "bg-[#E5F76D] ring-1 ring-[#005445]/30"
                    }`}
                  />
                  <span className="text-[9px] font-bold text-muted-foreground">{day}</span>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Center Headline + Subline + Trust Bar */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="relative z-10 text-center max-w-2xl mx-auto"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#005445]/10 dark:bg-[#E5F76D]/15 px-3 py-1 text-[11px] font-bold text-[#005445] dark:text-[#E5F76D] mb-3">
              <Sparkles className="h-3.5 w-3.5" />
              Chauffeur-Driven · Local · Airport · Outstation
            </span>

            <h1 className="font-['Public_Sans','Plus_Jakarta_Sans',sans-serif] text-3xl sm:text-5xl md:text-[54px] font-extrabold tracking-tight text-foreground leading-[1.08] mb-3">
              Explore Every Mile
            </h1>

            <p className="text-xs sm:text-base text-muted-foreground max-w-lg mx-auto mb-5 font-medium">
              Punctual airport pickups, flexible city rentals, and highway-ready cabs — priced live with instant route calculation.
            </p>

            {/* Compact Trust / Fleet Pill Strip */}
            <div className="inline-flex flex-col items-center gap-1.5">
              <div className="flex items-center -space-x-2">
                {[sedanImg, muvImg, suvImg].map((img, i) => (
                  <div
                    key={i}
                    className="h-8 w-8 rounded-full bg-white dark:bg-card border-2 border-[#E5F76D] shadow-sm flex items-center justify-center overflow-hidden p-1"
                  >
                    <img src={img} alt="Fleet" className="w-full h-full object-contain" />
                  </div>
                ))}
                <span className="h-8 px-2.5 rounded-full bg-[#005445] text-[#E5F76D] border-2 border-white dark:border-card text-[11px] font-extrabold flex items-center gap-1 shadow-sm">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  4.9★ Verified
                </span>
              </div>
              <span className="text-[11px] font-semibold text-foreground/75 underline decoration-[#005445]/30 underline-offset-4">
                Trusted for airport &amp; intercity rides across India
              </span>
            </div>

            {/* Slide dots */}
            <div className="flex justify-center gap-1.5 mt-4">
              {HERO_SLIDES.map((s, idx) => (
                <button
                  key={s.alt}
                  type="button"
                  aria-label={`Slide ${idx + 1}`}
                  onClick={() => setSlideIdx(idx)}
                  className={`h-1.5 rounded-full transition-all ${
                    slideIdx === idx
                      ? "w-6 bg-[#005445] dark:bg-[#E5F76D]"
                      : "w-1.5 bg-[#005445]/25 dark:bg-white/25"
                  }`}
                />
              ))}
            </div>
          </motion.div>
        </div>

        {/* ── Overlapping Floating Rectangular Search Dock ── */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.1 }}
          className="relative z-30 -mt-12 sm:-mt-14 mx-auto max-w-5xl px-1 sm:px-3"
        >
          <div className="relative rounded-2xl md:rounded-[28px] bg-white dark:bg-card border border-[#005445]/12 shadow-[0_20px_50px_-14px_rgba(0,84,69,0.22)] p-3 md:p-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[145px_1.25fr_1.25fr_1fr_1fr_auto] items-center gap-2 lg:gap-0">
              {/* Segment 1: Ride Type */}
              <div className="px-3 py-1.5 lg:border-r border-border/80">
                <span className="block text-[11px] font-bold text-[#005445] dark:text-[#E5F76D] uppercase tracking-wider mb-0.5">
                  Ride Type
                </span>
                <select
                  value={searchMode}
                  onChange={(e) => setSearchMode(e.target.value as CalculatorMode)}
                  className="w-full bg-transparent text-xs sm:text-sm font-semibold text-foreground focus:outline-none cursor-pointer"
                >
                  <option value="outstation" className="bg-card text-foreground">
                    Outstation
                  </option>
                  <option value="local" className="bg-card text-foreground">
                    Local Hourly
                  </option>
                  <option value="airport" className="bg-card text-foreground">
                    Airport Transfer
                  </option>
                </select>
              </div>

              {/* Segment 2: Pickup Location (Ola Maps) */}
              <div className="px-3 py-1.5 lg:border-r border-border/80 relative">
                <span className="block text-[11px] font-bold text-[#005445] dark:text-[#E5F76D] uppercase tracking-wider mb-0.5">
                  Pickup
                </span>
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <input
                    type="text"
                    value={pickupQuery}
                    onFocus={() => setActiveField("pickup")}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPickupQuery(val);
                      setPickupLoc(null);
                      setActiveField("pickup");
                      triggerAutocomplete("pickup", val);
                    }}
                    placeholder="Enter pickup address"
                    className="w-full bg-transparent text-xs sm:text-sm font-medium text-foreground placeholder:text-muted-foreground/75 focus:outline-none truncate"
                  />
                  {isSearchingPlace && activeField === "pickup" && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#005445] shrink-0" />
                  )}
                </div>
              </div>

              {/* Segment 3: Drop Destination / Airport */}
              <div className="px-3 py-1.5 lg:border-r border-border/80 relative">
                <span className="block text-[11px] font-bold text-[#005445] dark:text-[#E5F76D] uppercase tracking-wider mb-0.5">
                  {searchMode === "airport" ? "Airport Terminal" : "Destination"}
                </span>
                {searchMode === "airport" ? (
                  <div className="flex items-center gap-1.5">
                    <Plane className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <select
                      value={airportCode}
                      onChange={(e) => setAirportCode(e.target.value)}
                      className="w-full bg-transparent text-xs sm:text-sm font-medium text-foreground focus:outline-none truncate cursor-pointer"
                    >
                      {DEFAULT_AIRPORTS.map((a) => (
                        <option key={a.code} value={a.code} className="bg-card text-foreground">
                          {a.code} — {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <Compass className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <input
                      type="text"
                      value={dropQuery}
                      onFocus={() => setActiveField("drop")}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDropQuery(val);
                        setDropLoc(null);
                        setActiveField("drop");
                        triggerAutocomplete("drop", val);
                      }}
                      placeholder={
                        searchMode === "local"
                          ? "Optional drop area"
                          : "Where are you going?"
                      }
                      className="w-full bg-transparent text-xs sm:text-sm font-medium text-foreground placeholder:text-muted-foreground/75 focus:outline-none truncate"
                    />
                    {isSearchingPlace && activeField === "drop" && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#005445] shrink-0" />
                    )}
                  </div>
                )}
              </div>

              {/* Segment 4: Pickup Date */}
              <div className="px-3 py-1 lg:border-r border-border/80">
                <span className="block text-[11px] font-bold text-[#005445] dark:text-[#E5F76D] uppercase tracking-wider mb-0.5">
                  Pickup Date
                </span>
                <DatePickerPopover
                  value={travelDate}
                  onChange={setTravelDate}
                  minDate={new Date(minDate + "T00:00:00")}
                  placeholder="Set date"
                  className="h-7 border-0 bg-transparent px-0 py-0 text-xs sm:text-sm shadow-none focus-visible:ring-0 hover:border-0"
                />
              </div>

              {/* Segment 5: Pickup Time */}
              <div className="px-3 py-1">
                <span className="block text-[11px] font-bold text-[#005445] dark:text-[#E5F76D] uppercase tracking-wider mb-0.5">
                  Time
                </span>
                <CabTimeSlotPicker
                  value={pickupTime}
                  onChange={setPickupTime}
                  slots={timeSlots}
                  placeholder="Set time"
                  className="h-7 border-0 bg-transparent px-0 py-0 text-xs sm:text-sm shadow-none focus-visible:ring-0 hover:border-0"
                />
              </div>

              {/* Circular Search CTA */}
              <div className="flex justify-end sm:col-span-2 lg:col-span-1 pt-1 lg:pt-0 lg:pl-2">
                <button
                  type="button"
                  onClick={() => void handleSubmitSearch()}
                  className="w-full lg:w-12 h-11 lg:h-12 rounded-xl lg:rounded-full bg-[#005445] hover:bg-[#004438] text-[#E5F76D] flex items-center justify-center gap-2 shadow-md hover:scale-[1.03] active:scale-[0.98] transition-all font-bold text-sm"
                  title="Search instant cab quote"
                >
                  <Search className="h-4 w-4" />
                  <span className="lg:hidden">Get Instant Fare</span>
                </button>
              </div>
            </div>

            {/* Ola Maps Live Autocomplete Dropdown for the Search Dock */}
            {activeField && predictions.length > 0 && (
              <div className="mt-2 rounded-2xl border border-border bg-white dark:bg-card shadow-xl max-h-60 overflow-y-auto divide-y divide-border/60">
                {predictions.map((p) => (
                  <button
                    key={p.placeId}
                    type="button"
                    onClick={() => void handleSelectPrediction(activeField, p)}
                    className="w-full text-left px-4 py-2.5 hover:bg-muted/60 flex items-start gap-2.5 transition-colors"
                  >
                    <MapPin className="h-4 w-4 text-[#005445] dark:text-[#E5F76D] mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-foreground truncate">
                        {p.mainText || p.description}
                      </p>
                      {p.secondaryText && (
                        <p className="text-[11px] text-muted-foreground truncate">
                          {p.secondaryText}
                        </p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </motion.div>

        {/* ── Select Cab Category Section (Refined Horizontal Showcase Strip) ── */}
        <div className="mt-10 md:mt-12">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-5">
            <div>
              <h2 className="font-['Public_Sans','Plus_Jakarta_Sans',sans-serif] text-xl sm:text-2xl md:text-3xl font-extrabold tracking-tight text-foreground">
                Select Cab Category
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                Pick the ideal ride tier for airport transfers, city rentals, or intercity tours.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="inline-flex items-center rounded-full border border-border bg-card p-1 gap-1">
                {(
                  [
                    { key: "all", label: "All" },
                    { key: "outstation", label: "Outstation" },
                    { key: "local", label: "Local" },
                    { key: "airport", label: "Airport" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setCategoryFilter(item.key)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                      categoryFilter === item.key
                        ? "bg-[#005445] text-white shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => scrollCategories("left")}
                aria-label="Scroll categories left"
                className="h-9 w-9 rounded-full border border-border bg-card hover:bg-muted flex items-center justify-center text-foreground transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollCategories("right")}
                aria-label="Scroll categories right"
                className="h-9 w-9 rounded-full bg-[#E5F76D] hover:bg-[#d8eb5e] text-[#005445] flex items-center justify-center shadow-sm transition-colors"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            ref={catScrollRef}
            className="flex gap-3.5 overflow-x-auto hide-scrollbar scroll-smooth pb-2"
          >
            {visibleCategories.map((cat) => {
              const Icon = cat.icon;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() =>
                    onQuickSearch({
                      mode: cat.mode,
                      category: cat.category,
                      pickup: pickupLoc,
                      drop: dropLoc,
                      travelDate,
                      pickupTime,
                      airportCode,
                    })
                  }
                  className="group min-w-[205px] flex-1 rounded-2xl bg-card border border-border/80 hover:border-[#005445] p-4 text-left shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="h-9 w-9 rounded-xl bg-muted/60 group-hover:bg-[#005445]/10 flex items-center justify-center text-[#005445] dark:text-[#E5F76D] transition-colors">
                      <Icon className="h-4 w-4" />
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${cat.badgeTone}`}
                    >
                      {cat.badge}
                    </span>
                  </div>

                  <div>
                    <p className="text-sm font-bold text-foreground group-hover:text-[#005445] dark:group-hover:text-[#E5F76D] transition-colors">
                      {cat.title}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">{cat.metric}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
