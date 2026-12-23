import { ReactNode, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { addDays, differenceInCalendarDays, format } from "date-fns";
import { Car, ChevronRight, Clock, Loader2, MapPin, Plane, Route, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DatePickerPopover } from "@/components/ui/date-picker";
import { CabTimeSlotPicker } from "@/components/ui/cab-time-picker";
import LocationAutocomplete, { LocationData } from "@/components/LocationAutocomplete";
import PremiumCabsSplitShowcase from "@/components/PremiumCabsSplitShowcase";
import { BANGALORE_BBOX, DEFAULT_AIRPORTS } from "@/lib/googleMaps";
import {
  CabFareSettings,
  CabGstRates,
  DEFAULT_CAB_FARE_SETTINGS,
  DEFAULT_CAB_GST_RATES,
  LocalCabCategory,
  LocalPackageKey,
  OutstationCabCategory,
  OlaRouteDistance,
  calculateAirportFare,
  calculateLocalFare,
  calculateOutstationFare,
  computeCabDisplayGst,
  fetchCabFareSettings,
  fetchCabGstRates,
  isVehicleOneWayAllowed,
  olaRouteDistance,
} from "@/lib/olaMaps";
import {
  DEFAULT_CAB_TIMING_SETTINGS,
  getFilteredCabTimeSlots,
  getMinCabBookingDate,
} from "@/lib/cabTiming";
import {
  CabFleetConfig,
  fetchCabFleetConfig,
  getCategoryModelMeta,
  readCachedCabFleetConfig,
} from "@/lib/cabFleetConfig";
import { useTransparentCarSrc } from "@/lib/transparentCarImage";
import sedanImg from "@/assets/sedan.png";
import muvImg from "@/assets/muv.png";
import suvImg from "@/assets/suv.png";

type ServiceTab = "outstation" | "airport" | "local";

const DEFAULT_IMG_BY_CAT: Record<string, string> = {
  Sedan: sedanImg,
  MUV: muvImg,
  SUV: suvImg,
};

function VehicleThumb({ src, alt }: { src: string; alt: string }) {
  const cleanSrc = useTransparentCarSrc(src);
  return <img src={cleanSrc} alt={alt} className="h-14 w-auto object-contain mx-auto" />;
}

interface ExperimentalFloatingCabShowcaseProps {
  customHeroSlider: ReactNode;
}

export default function ExperimentalFloatingCabShowcase({
  customHeroSlider,
}: ExperimentalFloatingCabShowcaseProps) {
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<ServiceTab>("outstation");
  const [tripType, setTripType] = useState<"one_way" | "round_trip">("one_way");
  const [airportDirection, setAirportDirection] = useState<"pickup" | "drop">("drop");
  const [selectedAirportIdx, setSelectedAirportIdx] = useState(0);
  const [localPackage, setLocalPackage] = useState<LocalPackageKey>("8h_80km");

  const [pickup, setPickup] = useState<LocationData | null>(null);
  const [pickupText, setPickupText] = useState("");
  const [drop, setDrop] = useState<LocationData | null>(null);
  const [dropText, setDropText] = useState("");

  const minDate = useMemo(() => getMinCabBookingDate(DEFAULT_CAB_TIMING_SETTINGS), []);
  const minDateObj = useMemo(() => new Date(`${minDate}T00:00:00`), [minDate]);
  const [pickupDate, setPickupDate] = useState(minDate);
  const [returnDate, setReturnDate] = useState(() => format(addDays(new Date(`${minDate}T00:00:00`), 1), "yyyy-MM-dd"));
  const [pickupTime, setPickupTime] = useState("09:00 AM");

  const availableSlots = useMemo(
    () => getFilteredCabTimeSlots(pickupDate, DEFAULT_CAB_TIMING_SETTINGS),
    [pickupDate]
  );

  useEffect(() => {
    if (availableSlots.length > 0 && !availableSlots.includes(pickupTime)) {
      setPickupTime(availableSlots[0]);
    }
  }, [availableSlots, pickupTime]);

  const [fareSettings, setFareSettings] = useState<CabFareSettings>(DEFAULT_CAB_FARE_SETTINGS);
  const [gstRates, setGstRates] = useState<CabGstRates>(DEFAULT_CAB_GST_RATES);
  const [fleetConfig, setFleetConfig] = useState<CabFleetConfig>(() => readCachedCabFleetConfig());

  const [routeDist, setRouteDist] = useState<OlaRouteDistance | null>(null);
  const [calcLoading, setCalcLoading] = useState(false);
  const [showVehicles, setShowVehicles] = useState(false);
  const [selectedVehicle, setSelectedVehicle] = useState<string>("Sedan");

  useEffect(() => {
    fetchCabFareSettings().then(setFareSettings).catch(() => {});
    fetchCabGstRates().then(setGstRates).catch(() => {});
    fetchCabFleetConfig().then(setFleetConfig).catch(() => {});
  }, []);

  const selectedAirport = DEFAULT_AIRPORTS[selectedAirportIdx] ?? DEFAULT_AIRPORTS[0];

  const handleCheckFares = async () => {
    if (!pickup) {
      toast.error("Please select a pickup location.");
      return;
    }
    if (activeTab === "outstation" && !drop) {
      toast.error("Please select a drop destination.");
      return;
    }

    if (activeTab === "local") {
      setShowVehicles(true);
      return;
    }

    setCalcLoading(true);
    try {
      const origin =
        activeTab === "airport" && airportDirection === "pickup"
          ? { lat: selectedAirport.lat, lng: selectedAirport.lng }
          : { lat: pickup.lat, lng: pickup.lng };
      const dest =
        activeTab === "airport" && airportDirection === "drop"
          ? { lat: selectedAirport.lat, lng: selectedAirport.lng }
          : activeTab === "airport"
            ? { lat: pickup.lat, lng: pickup.lng }
            : { lat: drop!.lat, lng: drop!.lng };

      const res = await olaRouteDistance(origin, dest);
      setRouteDist(res);
      setShowVehicles(true);
    } catch (err: any) {
      toast.error(err?.message ?? "Could not calculate route distance.");
    } finally {
      setCalcLoading(false);
    }
  };

  const outstationDays = useMemo(() => {
    if (tripType !== "round_trip") return 1;
    const d1 = new Date(`${pickupDate}T00:00:00`);
    const d2 = new Date(`${returnDate}T00:00:00`);
    if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime())) return 1;
    return Math.max(1, differenceInCalendarDays(d2, d1) + 1);
  }, [tripType, pickupDate, returnDate]);

  const vehicleOptions = useMemo(() => {
    const categories: Array<"Sedan" | "MUV" | "SUV"> = ["Sedan", "MUV", "SUV"];
    return categories
      .filter((cat) =>
        activeTab === "outstation" && tripType === "one_way"
          ? isVehicleOneWayAllowed(cat as OutstationCabCategory, fleetConfig)
          : true
      )
      .map((cat) => {
        const meta = getCategoryModelMeta(cat, fleetConfig);
        let total = 0;
        let subtitle = "";

        if (activeTab === "local") {
          const calc = calculateLocalFare(cat as LocalCabCategory, localPackage, fareSettings, pickupTime);
          const gst = computeCabDisplayGst(calc.total, gstRates.local);
          total = Math.round(calc.total + gst.gstAmount);
          subtitle = `${localPackage.replace("_", " / ")} · Incl. GST`;
        } else if (activeTab === "airport") {
          const km = routeDist?.distanceKm ?? 35;
          const calc = calculateAirportFare(km, cat as LocalCabCategory, fareSettings, pickupTime);
          const gst = computeCabDisplayGst(calc.total, gstRates.airport);
          total = Math.round(calc.total + gst.gstAmount);
          subtitle = `~${Math.round(km)} km · Incl. toll & GST`;
        } else {
          const km = routeDist?.distanceKm ?? 150;
          const calc = calculateOutstationFare(
            km,
            tripType,
            cat as OutstationCabCategory,
            outstationDays,
            fareSettings,
            pickupTime,
            false
          );
          const gst = computeCabDisplayGst(calc.total, gstRates.outstation);
          total = Math.round(calc.total + gst.gstAmount);
          subtitle = `${tripType === "round_trip" ? `${outstationDays}D Round Trip` : "One-way"} · ~${Math.round(km)} km`;
        }

        return {
          category: cat,
          modelName: meta.modelName,
          seats: meta.seats,
          image: DEFAULT_IMG_BY_CAT[cat],
          total,
          subtitle,
        };
      });
  }, [activeTab, tripType, localPackage, routeDist, fareSettings, gstRates, fleetConfig, outstationDays, pickupTime]);

  const handleBookVehicle = (v: (typeof vehicleOptions)[number]) => {
    if (!pickup) {
      toast.error("Please select a pickup location first.");
      return;
    }
    const pickupAddr =
      activeTab === "airport" && airportDirection === "pickup" ? selectedAirport.name : pickup.address;
    const dropAddr =
      activeTab === "airport" && airportDirection === "drop"
        ? selectedAirport.name
        : activeTab === "airport"
          ? pickup.address
          : activeTab === "local"
            ? `${localPackage.replace("_", " / ")} Local Package`
            : drop?.address || "";

    navigate("/confirm-and-pay", {
      state: {
        booking: {
          listingId: `cab-${activeTab}-${v.category.toLowerCase()}`,
          listingTitle: `${v.modelName} (${v.category}) — ${activeTab === "outstation" ? "Outstation" : activeTab === "airport" ? "Airport Transfer" : "Local Hourly"}`,
          listingType: activeTab === "outstation" ? "outstation_cab" : "cab",
          bookingChannel: "cab",
          pricePerUnit: v.total,
          units: 1,
          totalPrice: v.total,
          baseAmount: v.total,
          gstAmount: 0,
          startDate: pickupDate,
          endDate: activeTab === "outstation" && tripType === "round_trip" ? returnDate : pickupDate,
          pickupTime,
          pickupLocation: pickupAddr,
          dropLocation: dropAddr,
          vehicleCategory: v.category,
          serviceType: activeTab,
          tripType: activeTab === "outstation" ? tripType : "one_way",
        },
      },
    });
  };

  return (
    <>
      {/* Desktop: Full-Width Hero Slider + Overlapping Floating Cab Search Bar */}
      <div className="hidden md:block">
        <section className="w-[96%] max-w-[1620px] mx-auto px-2 sm:px-4 pt-3">
          {customHeroSlider}
        </section>

        <div className="max-w-6xl mx-auto px-4 -mt-12 relative z-20 mb-10">
          <div className="bg-white/95 dark:bg-card/95 backdrop-blur-md rounded-3xl shadow-xl border border-border/70 p-4 lg:p-5 space-y-4">
            {/* Top Row: Cab Service Tabs + Sub-mode Pills */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                {[
                  { key: "outstation" as const, label: "Outstation", icon: Route },
                  { key: "airport" as const, label: "Airport Transfer", icon: Plane },
                  { key: "local" as const, label: "Local Hourly", icon: Clock },
                ].map((t) => {
                  const active = activeTab === t.key;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => {
                        setActiveTab(t.key);
                        setShowVehicles(false);
                      }}
                      className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                        active
                          ? "bg-[#005445] text-white shadow-sm"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                      }`}
                    >
                      <t.icon className="h-3.5 w-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                {activeTab === "outstation" && (
                  <>
                    {(["one_way", "round_trip"] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setTripType(mode)}
                        className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                          tripType === mode
                            ? "bg-[#E5F76D] text-[#005445] border-[#005445]/20"
                            : "bg-background text-muted-foreground border-border hover:text-foreground"
                        }`}
                      >
                        {mode === "one_way" ? "One-way" : "Round Trip"}
                      </button>
                    ))}
                  </>
                )}

                {activeTab === "airport" && (
                  <>
                    {(["drop", "pickup"] as const).map((dir) => (
                      <button
                        key={dir}
                        type="button"
                        onClick={() => setAirportDirection(dir)}
                        className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                          airportDirection === dir
                            ? "bg-[#E5F76D] text-[#005445] border-[#005445]/20"
                            : "bg-background text-muted-foreground border-border hover:text-foreground"
                        }`}
                      >
                        {dir === "drop" ? "To Airport" : "From Airport"}
                      </button>
                    ))}
                  </>
                )}

                {activeTab === "local" && (
                  <>
                    {(["4h_40km", "8h_80km", "12h_120km"] as LocalPackageKey[]).map((pkg) => (
                      <button
                        key={pkg}
                        type="button"
                        onClick={() => setLocalPackage(pkg)}
                        className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                          localPackage === pkg
                            ? "bg-[#E5F76D] text-[#005445] border-[#005445]/20"
                            : "bg-background text-muted-foreground border-border hover:text-foreground"
                        }`}
                      >
                        {pkg.replace("_", " / ")}
                      </button>
                    ))}
                  </>
                )}
              </div>
            </div>

            {/* Middle Row: Horizontal Rounded Pill Inputs + Lime Green CTA */}
            <div className="flex items-center gap-2.5">
              {/* Pickup */}
              <div className="flex-1 min-w-0 h-11 rounded-full border border-border bg-background px-3.5 flex items-center [&>div]:w-full">
                <LocationAutocomplete
                  label=""
                  value={pickupText}
                  selectedCoords={pickup}
                  compact
                  showMap={false}
                  allowMapModal
                  restrictToCity={activeTab !== "outstation" ? "bangalore" : null}
                  placeholder={activeTab === "airport" && airportDirection === "pickup" ? "Drop location in city..." : "Pickup location..."}
                  onQueryChange={setPickupText}
                  onChange={(loc) => {
                    setPickup(loc);
                    setPickupText(loc.address);
                  }}
                />
              </div>

              {/* Drop / Terminal / Package */}
              {activeTab === "outstation" && (
                <div className="flex-1 min-w-0 h-11 rounded-full border border-border bg-background px-3.5 flex items-center [&>div]:w-full">
                  <LocationAutocomplete
                    label=""
                    value={dropText}
                    selectedCoords={drop}
                    compact
                    showMap={false}
                    allowMapModal
                    placeholder="Drop destination..."
                    onQueryChange={setDropText}
                    onChange={(loc) => {
                      setDrop(loc);
                      setDropText(loc.address);
                    }}
                  />
                </div>
              )}

              {activeTab === "airport" && (
                <div className="w-[220px] shrink-0 h-11 rounded-full border border-border bg-background px-3.5 flex items-center gap-2">
                  <Plane className="h-3.5 w-3.5 text-[#005445] shrink-0" />
                  <select
                    value={selectedAirportIdx}
                    onChange={(e) => setSelectedAirportIdx(Number(e.target.value))}
                    className="w-full bg-transparent text-xs font-medium outline-none truncate"
                  >
                    {DEFAULT_AIRPORTS.map((a, idx) => (
                      <option key={a.name} value={idx}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Pickup Date */}
              <div className="w-[150px] shrink-0">
                <DatePickerPopover
                  value={pickupDate}
                  onChange={setPickupDate}
                  minDate={minDateObj}
                  placeholder="Pickup date"
                  className="h-11 rounded-full px-3.5 text-xs font-semibold"
                />
              </div>

              {/* Return Date (Round Trip) */}
              {activeTab === "outstation" && tripType === "round_trip" && (
                <div className="w-[150px] shrink-0">
                  <DatePickerPopover
                    value={returnDate}
                    onChange={setReturnDate}
                    minDate={new Date(`${pickupDate}T00:00:00`)}
                    placeholder="Return date"
                    className="h-11 rounded-full px-3.5 text-xs font-semibold"
                  />
                </div>
              )}

              {/* Pickup Time */}
              <div className="w-[135px] shrink-0 h-11 rounded-full border border-border bg-background px-3 flex items-center">
                <CabTimeSlotPicker
                  value={pickupTime}
                  onChange={setPickupTime}
                  slots={availableSlots}
                  placeholder="Time"
                  compact
                />
              </div>

              {/* Search / Check Fares CTA */}
              <Button
                type="button"
                onClick={handleCheckFares}
                disabled={calcLoading}
                className="h-11 px-6 rounded-full bg-[#E5F76D] hover:bg-[#d8eb5c] text-[#005445] font-bold text-sm shrink-0 shadow-sm"
              >
                {calcLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                ) : (
                  <Search className="h-4 w-4 mr-1.5" />
                )}
                Check Fares
              </Button>
            </div>

            {/* Live Vehicle Fare Cards (shown after Check Fares or toggle) */}
            {showVehicles && (
              <div className="pt-2 border-t border-border/60 grid grid-cols-3 gap-3">
                {vehicleOptions.map((v) => {
                  const active = selectedVehicle === v.category;
                  return (
                    <div
                      key={v.category}
                      onClick={() => setSelectedVehicle(v.category)}
                      className={`rounded-2xl border p-3 cursor-pointer transition-all flex items-center justify-between gap-3 ${
                        active
                          ? "border-[#005445] bg-[#005445]/[0.04] shadow-sm"
                          : "border-border hover:border-[#005445]/40 bg-background"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-20 shrink-0">
                          <VehicleThumb src={v.image} alt={v.modelName} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-foreground truncate">{v.category} · {v.modelName}</p>
                          <p className="text-[11px] text-muted-foreground truncate">{v.seats} seats · {v.subtitle}</p>
                          <p className="text-lg font-black text-[#005445] mt-0.5">₹{v.total.toLocaleString("en-IN")}</p>
                        </div>
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleBookVehicle(v);
                        }}
                        className="rounded-full bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90 text-xs font-bold shrink-0"
                      >
                        Book <ChevronRight className="h-3.5 w-3.5 ml-0.5" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile: Keep existing showcase unchanged */}
      <div className="md:hidden">
        <PremiumCabsSplitShowcase
          cardOnRight={true}
          stickyLeftCard={false}
          showRightFeaturesAndRules={false}
          hideSlideCopy={true}
        />
      </div>
    </>
  );
}
