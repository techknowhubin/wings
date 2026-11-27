import { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { AnimatePresence, motion } from "framer-motion";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Tag,
  X as XIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DatePickerPopover } from "@/components/ui/date-picker";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { computeDiscountPercent } from "@/lib/package-helpers";
import { cn } from "@/lib/utils";
import { PublicCoupon, usePricing } from "@/hooks/usePricing";
import { getDepartureCutoffMs, getServerNowMs } from "@/lib/server-time";
import { CountdownTimer } from "./CountdownTimer";
import {
  PackageCabInclusion,
  PackageCustomVehicleItem,
  PackageDeparture,
  PackageGroupDiscountTier,
  PackagePickupItem,
  PackageVariantItem,
} from "@/types/tour-packages";

interface BookingCardProps {
  pkg: any;
  variants: PackageVariantItem[];
  departures: PackageDeparture[];
  selectedDepartureId: string;
  onSelectDepartureId: (id: string) => void;
  pickups: PackagePickupItem[];
  customVehicles: PackageCustomVehicleItem[];
  cabInclusions: PackageCabInclusion[];
  coupons: PublicCoupon[];
  groupTiers?: PackageGroupDiscountTier[];
  externalCouponTrigger?: { code: string; ts: number } | null;
  onAppliedCouponChange?: (code: string) => void;
  cutoffDays: number;
  cutoffTime: string;
  urgencyThreshold: number;
  fillingFastPercent: number;
  wingCreditsEnabled?: boolean;
  wingCreditsEarnPct?: number;
  onScrollToEnquiry: () => void;
}

export function BookingCard({
  pkg,
  variants,
  departures,
  selectedDepartureId,
  onSelectDepartureId,
  pickups,
  customVehicles,
  coupons,
  groupTiers = [],
  externalCouponTrigger,
  onAppliedCouponChange,
  cutoffDays,
  cutoffTime,
  urgencyThreshold,
  wingCreditsEnabled = true,
  wingCreditsEarnPct = 5,
  onScrollToEnquiry,
}: BookingCardProps) {
  const navigate = useNavigate();
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  // Hide global floating WhatsApp button on mobile (<1024px) on this page
  useEffect(() => {
    const syncWaVisibility = () => {
      if (window.innerWidth < 1024 || mobileSheetOpen) {
        document.body.classList.add("hide-wa-btn");
      } else {
        document.body.classList.remove("hide-wa-btn");
      }
    };
    syncWaVisibility();
    window.addEventListener("resize", syncWaVisibility);
    return () => {
      window.removeEventListener("resize", syncWaVisibility);
      document.body.classList.remove("hide-wa-btn");
    };
  }, [mobileSheetOpen]);

  const enabledVehicles = useMemo(
    () => customVehicles.filter((v) => v.enabled && Number(v.price) > 0),
    [customVehicles]
  );
  const showCustomTab = Boolean(pkg?.custom_enabled && enabledVehicles.length > 0);

  const [mode, setMode] = useState<"group" | "custom">("group");
  const [departureOpen, setDepartureOpen] = useState(false);
  const [pickupOpen, setPickupOpen] = useState(false);
  const [paymentOption, setPaymentOption] = useState<"full" | "partial">("full");
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [pax, setPax] = useState(1);
  const [selectedPickup, setSelectedPickup] = useState<string>(
    () => pickups.find((p) => p.point_type === "pickup")?.name || ""
  );
  const [manualCode, setManualCode] = useState("");
  const [applyingManual, setApplyingManual] = useState(false);

  // Custom package states
  const [selectedVehicleType, setSelectedVehicleType] = useState<string>(
    () => enabledVehicles[0]?.vehicle_type || "Sedan"
  );
  const [customDate, setCustomDate] = useState<string>(
    () => format(new Date(Date.now() + 86400000), "yyyy-MM-dd")
  );
  const [customPickupLocation, setCustomPickupLocation] = useState<string>("");
  const [customPax, setCustomPax] = useState<number>(2);
  const [submitting, setSubmitting] = useState(false);

  const todayStr = new Date().toISOString().split("T")[0];
  const upcomingDepartures = useMemo(
    () =>
      departures.filter(
        (d) => d.departure_date >= todayStr && d.status !== "cancelled"
      ),
    [departures, todayStr]
  );

  const selectedDeparture = useMemo(
    () => upcomingDepartures.find((d) => d.id === selectedDepartureId) || null,
    [upcomingDepartures, selectedDepartureId]
  );

  const isDepartureClosed = useMemo(() => {
    if (!selectedDeparture) return false;
    if (selectedDeparture.status === "closed") return true;
    const cutoffMs = getDepartureCutoffMs(
      selectedDeparture.departure_date,
      cutoffDays,
      cutoffTime,
      (selectedDeparture as any).booking_closes_at
    );
    return getServerNowMs() >= cutoffMs;
  }, [selectedDeparture, cutoffDays, cutoffTime]);

  const seatsLeft = selectedDeparture
    ? Math.max(0, Number(selectedDeparture.capacity) - Number(selectedDeparture.booked_seats || 0))
    : Number(pkg?.max_capacity || 20);

  const isSelectedDateSoldOut =
    selectedDeparture?.status === "sold_out" || (selectedDeparture !== null && seatsLeft <= 0);

  const activeVariant = variants[selectedVariantIdx] || variants[0];
  const unitRegular = Number(activeVariant?.regular_price || pkg?.adult_price || 0);
  const unitEffective =
    activeVariant?.discounted_price && Number(activeVariant.discounted_price) > 0
      ? Number(activeVariant.discounted_price)
      : unitRegular;

  const activeVehicle =
    enabledVehicles.find((v) => v.vehicle_type === selectedVehicleType) || enabledVehicles[0];
  const exceedsCapacity = activeVehicle ? customPax > Number(activeVehicle.capacity) : false;
  const suggestedNextVehicle = exceedsCapacity
    ? enabledVehicles.find((v) => Number(v.capacity) >= customPax)
    : null;

  const pricing = usePricing({
    pkg,
    coupons,
    groupTiers,
    bookingMode: mode,
    variantName: activeVariant?.name || "Standard",
    regularUnitPrice: unitRegular,
    effectiveUnitPrice: unitEffective,
    pax,
    customVehiclePrice: Number(activeVehicle?.price || 0),
  });

  // Sync external coupon click from OffersSection
  useEffect(() => {
    if (!externalCouponTrigger?.code) return;
    pricing.applyCouponCode(externalCouponTrigger.code).then((ok) => {
      if (ok) {
        toast.success(`Coupon ${externalCouponTrigger.code} applied!`);
      } else {
        toast.error(`Cannot apply ${externalCouponTrigger.code} to your current selection.`);
      }
    });
  }, [externalCouponTrigger]);

  useEffect(() => {
    onAppliedCouponChange?.(pricing.appliedCoupon?.code || "");
  }, [pricing.appliedCoupon?.code]);

  const pickupOptions = pickups.filter((p) => p.point_type === "pickup");

  const startingPrice = useMemo(() => {
    const prices = variants
      .map((v) => (v.discounted_price && v.discounted_price > 0 ? v.discounted_price : v.regular_price))
      .filter((p) => p > 0);
    if (prices.length > 0) return Math.min(...prices);
    return Number(pkg?.adult_price || 0);
  }, [variants, pkg]);

  const selectNextOpenDeparture = () => {
    const now = getServerNowMs();
    const next = upcomingDepartures.find((d) => {
      const left = Math.max(0, Number(d.capacity) - Number(d.booked_seats || 0));
      const cMs = getDepartureCutoffMs(d.departure_date, cutoffDays, cutoffTime, (d as any).booking_closes_at);
      return d.status !== "closed" && d.status !== "sold_out" && left > 0 && cMs > now;
    });
    if (next) onSelectDepartureId(next.id);
  };

  const canBookGroup =
    !pkg?.enquiry_only &&
    pricing.finalTotal > 0 &&
    !isSelectedDateSoldOut &&
    !isDepartureClosed &&
    (upcomingDepartures.length === 0 || Boolean(selectedDeparture)) &&
    pax >= 1 &&
    pax <= Math.max(1, seatsLeft);

  const canBookCustom =
    !pkg?.enquiry_only &&
    Boolean(activeVehicle) &&
    pricing.finalTotal > 0 &&
    Boolean(customDate) &&
    customDate >= todayStr &&
    customPickupLocation.trim().length > 1 &&
    !exceedsCapacity;

  const proceedToBooking = async (bookingPayload: any) => {
    setSubmitting(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        localStorage.setItem(
          "pkg_booking_state",
          JSON.stringify({ packageId: pkg.id, ...bookingPayload, ts: Date.now() })
        );
        localStorage.setItem("intended_url", `/experiences/${pkg.id}/book`);
        navigate("/auth");
        return;
      }
      navigate(`/experiences/${pkg.id}/book`, { state: bookingPayload });
    } finally {
      setSubmitting(false);
    }
  };

  const handleGroupBookNow = () => {
    if (!canBookGroup) {
      toast.error(isDepartureClosed ? "Bookings closed for this date. Please pick another date." : "Please select an available departure date and variant.");
      return;
    }
    proceedToBooking({
      selectedPackages: [
        {
          type: activeVariant?.name || "Standard",
          quantity: pax,
          price: unitEffective,
        },
      ],
      totalTravellers: pax,
      grandTotal: pricing.finalTotal,
      baseAmount: pricing.baseAmount,
      packageDiscount: pricing.packageDiscount,
      groupDiscount: pricing.groupDiscount,
      groupTierId: pricing.appliedGroupTier?.id || null,
      couponCode: pricing.appliedCoupon?.code || null,
      couponDiscount: pricing.couponDiscount,
      couponWingCredits: pricing.couponWingCredits,
      bookingMode: "group",
      variantName: activeVariant?.name || "Standard",
      departureId: selectedDeparture?.id || null,
      travelDate: selectedDeparture?.departure_date || pkg.start_date,
      pickupPoint: selectedPickup || null,
      paymentType: paymentOption,
    });
  };

  const handleCustomBookNow = () => {
    if (!canBookCustom || !activeVehicle) {
      toast.error("Please enter travel date, pickup location, and valid group size.");
      return;
    }
    proceedToBooking({
      selectedPackages: [
        {
          type: `Private ${activeVehicle.vehicle_type}`,
          quantity: 1,
          price: Number(activeVehicle.price),
        },
      ],
      totalTravellers: customPax,
      grandTotal: pricing.finalTotal,
      baseAmount: pricing.baseAmount,
      packageDiscount: 0,
      couponCode: pricing.appliedCoupon?.code || null,
      couponDiscount: pricing.couponDiscount,
      couponWingCredits: pricing.couponWingCredits,
      bookingMode: "custom",
      vehicleType: activeVehicle.vehicle_type,
      travelDate: customDate,
      pickupPoint: customPickupLocation.trim(),
      paymentType: paymentOption,
    });
  };

  const buildWhatsAppLink = () => {
    const codeNote = pricing.appliedCoupon ? ` (Coupon: ${pricing.appliedCoupon.code})` : "";
    const text =
      `Hi Xplorwing! I'm interested in *${pkg.name}* (${pkg.destination}).` +
      (mode === "group" && selectedDeparture
        ? ` Date: ${selectedDeparture.departure_date}, ${activeVariant?.name}, ${pax} pax${codeNote}.`
        : mode === "custom" && activeVehicle
          ? ` Private ${activeVehicle.vehicle_type} on ${customDate}, ${customPax} pax${codeNote}.`
          : "");
    return `https://wa.me/919492986413?text=${encodeURIComponent(text)}`;
  };

  const payNowAmount = paymentOption === "partial" ? Math.round(pricing.finalTotal * 0.5) : pricing.finalTotal;

  const handleApplyManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplyingManual(true);
    const ok = await pricing.applyCouponCode(manualCode);
    setApplyingManual(false);
    if (ok) {
      toast.success(`Coupon ${manualCode.trim().toUpperCase()} applied!`);
      setManualCode("");
    }
  };

  const topNudge = pricing.groupCouponNudges[0] || null;

  const offerBannerJSX = (pricing.appliedCoupon || pricing.bestOffer || topNudge) && (
    <div className="mb-3 space-y-1.5">
      {(pricing.appliedCoupon || pricing.bestOffer) && (
        <div className="rounded-xl bg-[#f4f9ef] text-[#0d2318] border border-[#0d2318]/15 px-3 py-2 flex items-center justify-between gap-2 text-xs">
          {pricing.appliedCoupon ? (
            <>
              <div className="flex items-center gap-1.5 min-w-0">
                <Tag className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                <span className="truncate">
                  <strong className="font-bold text-[#0d2318]">{pricing.appliedCoupon.code}</strong>{" "}
                  {pricing.appliedCoupon.reward_type === "wing_credits"
                    ? `applied (+₹${pricing.couponWingCredits.toLocaleString("en-IN")} Wing Credits)`
                    : `applied (-₹${pricing.couponDiscount.toLocaleString("en-IN")})`}
                </span>
              </div>
              <button
                type="button"
                onClick={pricing.removeCoupon}
                className="text-[11px] text-muted-foreground hover:text-[#0d2318] underline shrink-0"
              >
                Remove
              </button>
            </>
          ) : pricing.bestOffer ? (
            <>
              <div className="flex items-center gap-1.5 min-w-0">
                <Tag className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                <span className="truncate">
                  {pricing.bestOffer.coupon.min_pax && Number(pricing.bestOffer.coupon.min_pax) > 1 ? (
                    <>Book {pricing.bestOffer.coupon.min_pax}+ &amp; save ₹{pricing.bestOffer.saving.toLocaleString("en-IN")} with <strong className="font-bold text-[#0d2318]">{pricing.bestOffer.coupon.code}</strong></>
                  ) : (
                    <>
                      Use <strong className="font-bold text-[#0d2318]">{pricing.bestOffer.coupon.code}</strong> &{" "}
                      {pricing.bestOffer.coupon.reward_type === "wing_credits" ? "earn" : "save"} ₹{pricing.bestOffer.saving.toLocaleString("en-IN")}
                      {pricing.bestOffer.coupon.reward_type === "wing_credits" ? " Wing Credits" : ""}
                    </>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(pricing.bestOffer!.coupon.code);
                    toast.success(`Copied ${pricing.bestOffer!.coupon.code}`);
                  }}
                  aria-label="Copy coupon"
                  className="p-1 rounded hover:bg-[#0d2318]/10 text-[#0d2318]/70"
                >
                  <Copy className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => pricing.applyCouponCode(pricing.bestOffer!.coupon.code)}
                  className="px-2.5 py-0.5 rounded-full bg-[#E5F76D] hover:bg-[#d8ec58] text-[#0d2318] font-bold text-[11px] transition-colors"
                >
                  Apply
                </button>
              </div>
            </>
          ) : null}
        </div>
      )}
      {topNudge && !pricing.appliedCoupon && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-[11px] text-amber-800 font-medium">
          Add {topNudge.needed} more traveler{topNudge.needed > 1 ? "s" : ""} to unlock <strong>{topNudge.coupon.code}</strong> (save ₹{topNudge.savingAtMin.toLocaleString("en-IN")})
        </div>
      )}
    </div>
  );

  const manualCouponJSX = (
    <div className="mb-3 space-y-1">
      <form onSubmit={handleApplyManual} className="flex gap-1.5">
        <Input
          value={manualCode}
          onChange={(e) => setManualCode(e.target.value.toUpperCase())}
          placeholder="Have a coupon code?"
          className="h-8 rounded-full text-xs"
        />
        <Button type="submit" size="sm" variant="outline" disabled={applyingManual || !manualCode.trim()} className="h-8 rounded-full text-xs px-3">
          {applyingManual ? <Loader2 className="h-3 w-3 animate-spin" /> : "Apply"}
        </Button>
      </form>
      {(pricing.couponError || pricing.couponWarning) && (
        <p className="text-[11px] text-red-600 font-medium px-1">
          {pricing.couponError || pricing.couponWarning}
        </p>
      )}
      {pricing.appliedCoupon && !pricing.couponError && (
        <p className="text-[11px] text-emerald-700 font-medium px-1">
          ✓ Coupon <strong>{pricing.appliedCoupon.code}</strong> is applied (
          {pricing.appliedCoupon.reward_type === "wing_credits"
            ? `+₹${pricing.couponWingCredits.toLocaleString("en-IN")} Wing Credits`
            : `-₹${pricing.couponDiscount.toLocaleString("en-IN")}`}
          ). Enter another code to replace it.
        </p>
      )}
    </div>
  );

  const cardBody = (
    <div>
      {offerBannerJSX}

      {/* Mode Switcher */}
      {showCustomTab && (
        <div className="flex gap-1 mb-3 bg-muted p-1 rounded-lg" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "group"}
            onClick={() => setMode("group")}
            className={cn(
              "flex-1 text-xs font-medium py-1.5 rounded-md transition-colors",
              mode === "group" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:bg-background/50"
            )}
          >
            Group
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "custom"}
            onClick={() => setMode("custom")}
            className={cn(
              "flex-1 text-xs font-medium py-1.5 rounded-md transition-colors",
              mode === "custom" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:bg-background/50"
            )}
          >
            Private Cab
          </button>
        </div>
      )}

      {mode === "group" ? (
        <>
          {/* Price Header + Savings Badge */}
          <div className="mb-2">
            {(pricing.packageDiscount > 0 || pricing.savingsTotal > 0) && (
              <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                {pricing.baseAmount > pricing.finalTotal && (
                  <span className="text-xs text-muted-foreground line-through">
                    ₹{unitRegular.toLocaleString("en-IN")}
                  </span>
                )}
                {pricing.savingsTotal > 0 && (
                  <span className="text-[11px] bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-semibold">
                    You save ₹{pricing.savingsTotal.toLocaleString("en-IN")} ({pricing.savingsPercent}%)
                  </span>
                )}
              </div>
            )}
            <span className="text-2xl font-bold text-foreground">
              ₹{Math.round(pricing.finalTotal / Math.max(1, pax)).toLocaleString("en-IN")}
            </span>
            <span className="text-sm text-muted-foreground font-medium">/person</span>
          </div>

          {/* Countdown inside booking card */}
          {selectedDeparture && (
            <div className="mb-2.5">
              <CountdownTimer
                departureDate={selectedDeparture.departure_date}
                cutoffDays={cutoffDays}
                cutoffTime={cutoffTime}
                bookingClosesAt={(selectedDeparture as any).booking_closes_at}
                compact
                onExpired={selectNextOpenDeparture}
              />
            </div>
          )}

          {/* Seats-left urgency */}
          {selectedDeparture && !isDepartureClosed && !isSelectedDateSoldOut && seatsLeft <= urgencyThreshold && (
            <p className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1 mb-2.5">
              🔥 Only {seatsLeft} {seatsLeft === 1 ? "seat" : "seats"} left for this departure!
            </p>
          )}

          {/* Closed date prompt */}
          {isDepartureClosed && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-2.5 mb-2.5 text-xs text-red-700 flex items-center justify-between gap-2">
              <span>Bookings closed for this date.</span>
              <button type="button" onClick={selectNextOpenDeparture} className="font-bold underline shrink-0">
                Pick another date
              </button>
            </div>
          )}

          {/* Date + Travelers Row */}
          <div className="grid grid-cols-2 gap-1.5 mb-2.5">
            <div>
              <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">
                Departure
              </label>
              {upcomingDepartures.length > 0 ? (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setPickupOpen(false);
                      setDepartureOpen((o) => !o);
                    }}
                    className="h-9 w-full rounded-full border border-border bg-background px-3 text-xs font-medium flex items-center justify-between gap-1.5 hover:border-primary/40 transition-colors"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <CalendarDays className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span className="truncate">
                        {selectedDeparture
                          ? format(new Date(selectedDeparture.departure_date + "T00:00:00"), "dd MMM")
                          : "Select"}
                      </span>
                    </span>
                    <ChevronDown className={cn("h-3.5 w-3.5 text-muted-foreground shrink-0 transition-transform", departureOpen && "rotate-180")} />
                  </button>
                  {departureOpen && (
                    <>
                      <div className="fixed inset-0 z-[110]" onClick={() => setDepartureOpen(false)} />
                      <div className="absolute left-0 top-full mt-1.5 w-[240px] p-1.5 rounded-2xl shadow-xl border border-border bg-popover text-popover-foreground z-[120]">
                        <div className="max-h-56 overflow-y-auto hide-scrollbar space-y-1">
                          {upcomingDepartures.map((d) => {
                            const left = Math.max(0, Number(d.capacity) - Number(d.booked_seats || 0));
                            const cMs = getDepartureCutoffMs(d.departure_date, cutoffDays, cutoffTime, (d as any).booking_closes_at);
                            const closed = d.status === "closed" || getServerNowMs() >= cMs;
                            const soldOut = d.status === "sold_out" || left <= 0;
                            const disabled = closed || soldOut;
                            const active = d.id === selectedDepartureId;
                            return (
                              <button
                                key={d.id}
                                type="button"
                                disabled={disabled}
                                onClick={() => {
                                  onSelectDepartureId(d.id);
                                  setDepartureOpen(false);
                                }}
                                className={cn(
                                  "w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs transition-colors text-left",
                                  disabled ? "opacity-45 cursor-not-allowed" : active ? "bg-[#0d2318] text-[#E5F76D] font-semibold" : "hover:bg-muted"
                                )}
                              >
                                <div>
                                  <div className="font-semibold">{format(new Date(d.departure_date + "T00:00:00"), "dd MMM yyyy")}</div>
                                  <div className={cn("text-[10px]", active ? "text-[#E5F76D]/80" : "text-muted-foreground")}>
                                    {format(new Date(d.departure_date + "T00:00:00"), "EEEE")}
                                  </div>
                                </div>
                                <span className={cn("text-[10px] font-bold px-2 py-0.5 rounded-full", disabled ? "bg-red-100 text-red-700" : active ? "bg-[#E5F76D] text-[#0d2318]" : "bg-emerald-100 text-emerald-700")}>
                                  {closed ? "Closed" : soldOut ? "Full" : `${left} left`}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="h-9 rounded-full border border-border px-3 flex items-center text-xs text-muted-foreground">
                  No dates
                </div>
              )}
            </div>

            <div>
              <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">
                Travelers
              </label>
              <div className="h-9 rounded-full border border-border px-2 flex items-center justify-between">
                <button
                  type="button"
                  disabled={pax <= 1}
                  onClick={() => setPax((p) => Math.max(1, p - 1))}
                  className="w-6 h-6 rounded-full hover:bg-muted flex items-center justify-center disabled:opacity-40"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="text-xs font-bold">{pax}</span>
                <button
                  type="button"
                  disabled={pax >= seatsLeft}
                  onClick={() => setPax((p) => Math.min(seatsLeft, p + 1))}
                  className="w-6 h-6 rounded-full hover:bg-muted flex items-center justify-center disabled:opacity-40"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>

          {/* Variants */}
          {variants.length > 1 && (
            <div className="mb-2.5">
              <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-1">
                Package Type
              </label>
              <div className="flex gap-1 bg-muted p-1 rounded-lg">
                {variants.map((v, idx) => {
                  const disc =
                    v.discounted_price && Number(v.discounted_price) > 0
                      ? Number(v.discounted_price)
                      : Number(v.regular_price);
                  const active = idx === selectedVariantIdx;
                  return (
                    <button
                      key={v.name + idx}
                      type="button"
                      onClick={() => setSelectedVariantIdx(idx)}
                      className={cn(
                        "flex-1 text-xs py-1.5 px-2 rounded-md transition-colors truncate",
                        active ? "bg-background shadow-sm font-semibold text-foreground" : "text-muted-foreground"
                      )}
                      title={v.name}
                    >
                      {v.name.split("(")[0].trim()} · ₹{disc.toLocaleString("en-IN")}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Pickup */}
          {pickupOptions.length > 0 && (
            <div className="mb-2.5">
              <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">
                Pickup Point
              </label>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setDepartureOpen(false);
                    setPickupOpen((o) => !o);
                  }}
                  className="h-9 w-full rounded-full border border-border bg-background px-3 text-xs font-medium flex items-center justify-between gap-1.5 hover:border-primary/40 transition-colors"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <MapPin className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <span className="truncate">{selectedPickup || "Select pickup"}</span>
                  </span>
                  <ChevronDown className={cn("h-3.5 w-3.5 text-muted-foreground shrink-0 transition-transform", pickupOpen && "rotate-180")} />
                </button>
                {pickupOpen && (
                  <>
                    <div className="fixed inset-0 z-[110]" onClick={() => setPickupOpen(false)} />
                    <div className="absolute left-0 top-full mt-1.5 w-[280px] max-w-full p-1.5 rounded-2xl shadow-xl border border-border bg-popover text-popover-foreground z-[120]">
                      <div className="max-h-56 overflow-y-auto hide-scrollbar space-y-1">
                        {pickupOptions.map((pt, i) => {
                          const active = selectedPickup === pt.name;
                          return (
                            <button
                              key={pt.name + i}
                              type="button"
                              onClick={() => {
                                setSelectedPickup(pt.name);
                                setPickupOpen(false);
                              }}
                              className={cn(
                                "w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs transition-colors text-left",
                                active ? "bg-[#0d2318] text-[#E5F76D] font-semibold" : "hover:bg-muted"
                              )}
                            >
                              <div className="min-w-0">
                                <div className="truncate font-semibold">{pt.name}</div>
                                {pt.time && <div className={cn("text-[10px]", active ? "text-[#E5F76D]/80" : "text-muted-foreground")}>{pt.time}</div>}
                              </div>
                              {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {manualCouponJSX}

          {/* Payment Plan Toggle */}
          {pricing.finalTotal > 0 && !pkg?.enquiry_only && (
            <div className="flex gap-1 mb-2.5 bg-muted p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setPaymentOption("full")}
                className={cn(
                  "flex-1 text-xs font-medium py-1.5 rounded-md transition-colors",
                  paymentOption === "full" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground"
                )}
              >
                Full (100%)
              </button>
              <button
                type="button"
                onClick={() => setPaymentOption("partial")}
                className={cn(
                  "flex-1 text-xs font-medium py-1.5 rounded-md transition-colors",
                  paymentOption === "partial" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground"
                )}
              >
                50% Advance
              </button>
            </div>
          )}

          {/* Action Buttons */}
          {!pkg?.enquiry_only ? (
            <div className="flex gap-2 mb-2.5">
              <Button
                type="button"
                variant="outline"
                asChild
                className="flex-1 h-10 text-xs font-bold border-[#25D366] text-[#25D366] rounded-full hover:bg-[#25D366]/10 hover:text-[#25D366]"
              >
                <a href={buildWhatsAppLink()} target="_blank" rel="noreferrer">
                  WhatsApp
                </a>
              </Button>
              <Button
                type="button"
                disabled={!canBookGroup || submitting}
                onClick={handleGroupBookNow}
                className="flex-1 bg-primary hover:bg-primary/90 text-primary-foreground h-10 rounded-full text-xs font-bold shadow-md"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
                {paymentOption === "partial"
                  ? `Pay ₹${payNowAmount.toLocaleString("en-IN")} (50%)`
                  : "Book Now"}
              </Button>
            </div>
          ) : (
            <div className="flex gap-2 mb-2.5">
              <Button
                type="button"
                variant="outline"
                asChild
                className="flex-1 h-10 text-xs font-bold border-[#25D366] text-[#25D366] rounded-full hover:bg-[#25D366]/10 hover:text-[#25D366]"
              >
                <a href={buildWhatsAppLink()} target="_blank" rel="noreferrer">
                  WhatsApp
                </a>
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setMobileSheetOpen(false);
                  onScrollToEnquiry();
                }}
                className="flex-1 bg-primary hover:bg-primary/90 text-primary-foreground h-10 rounded-full text-xs font-bold"
              >
                Send Enquiry
              </Button>
            </div>
          )}

          {/* Price Breakdown */}
          {pricing.baseAmount > 0 && (
            <div className="space-y-1 pt-2 border-t border-border text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Base ({pax} × ₹{unitRegular.toLocaleString("en-IN")})</span>
                <span className="font-medium">₹{pricing.baseAmount.toLocaleString("en-IN")}</span>
              </div>
              {pricing.packageDiscount > 0 && (
                <div className="flex justify-between text-green-600 font-medium">
                  <span>Package discount</span>
                  <span>-₹{pricing.packageDiscount.toLocaleString("en-IN")}</span>
                </div>
              )}
              {pricing.groupDiscount > 0 && (
                <div className="flex justify-between text-green-600 font-medium">
                  <span>Group discount ({pricing.appliedGroupTier?.min_pax}+ pax)</span>
                  <span>-₹{pricing.groupDiscount.toLocaleString("en-IN")}</span>
                </div>
              )}
              {pricing.couponDiscount > 0 && (
                <div className="flex justify-between text-green-600 font-medium">
                  <span>Coupon ({pricing.appliedCoupon?.code})</span>
                  <span>-₹{pricing.couponDiscount.toLocaleString("en-IN")}</span>
                </div>
              )}
              <div className="flex justify-between font-bold pt-1.5 border-t border-border">
                <span>Total Amount</span>
                <span>₹{pricing.finalTotal.toLocaleString("en-IN")}</span>
              </div>
              {paymentOption === "partial" && (
                <>
                  <div className="flex justify-between text-sm font-bold">
                    <span>Pay Now (50%)</span>
                    <span>₹{payNowAmount.toLocaleString("en-IN")}</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Remaining (Before trip)</span>
                    <span>₹{(pricing.finalTotal - payNowAmount).toLocaleString("en-IN")}</span>
                  </div>
                </>
              )}
            </div>
          )}
        </>
      ) : (
        /* CUSTOM PRIVATE CAB TAB */
        <>
          <div className="mb-2">
            <span className="text-2xl font-bold text-foreground">₹{pricing.finalTotal.toLocaleString("en-IN")}</span>
            <span className="text-sm text-muted-foreground font-medium"> / {activeVehicle?.vehicle_type}</span>
          </div>

          <div className="flex gap-1 mb-2.5 bg-muted p-1 rounded-lg">
            {enabledVehicles.map((v) => {
              const selected = activeVehicle?.vehicle_type === v.vehicle_type;
              return (
                <button
                  key={v.vehicle_type}
                  type="button"
                  onClick={() => setSelectedVehicleType(v.vehicle_type)}
                  className={cn(
                    "flex-1 text-xs py-1.5 px-2 rounded-md transition-colors",
                    selected ? "bg-background shadow-sm font-semibold text-foreground" : "text-muted-foreground"
                  )}
                >
                  {v.vehicle_type} ({v.capacity}p)
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-1.5 mb-2.5">
            <div>
              <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">Date</label>
              <DatePickerPopover value={customDate} onChange={setCustomDate} minDate={new Date()} className="h-9 rounded-full text-xs" />
            </div>
            <div>
              <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">Travelers</label>
              <Input type="number" min={1} max={12} value={customPax} onChange={(e) => setCustomPax(Math.max(1, Number(e.target.value) || 1))} className="h-9 rounded-full text-xs" />
            </div>
          </div>

          {exceedsCapacity && (
            <p className="text-[11px] text-amber-700 mb-2">
              Max {activeVehicle?.capacity} pax.{" "}
              {suggestedNextVehicle && (
                <button type="button" onClick={() => setSelectedVehicleType(suggestedNextVehicle.vehicle_type)} className="underline font-bold">
                  Switch to {suggestedNextVehicle.vehicle_type}
                </button>
              )}
            </p>
          )}

          <div className="mb-2.5">
            <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">
              Pickup in {pkg.departure_city || "Bangalore"}
            </label>
            <Input value={customPickupLocation} placeholder="e.g. Indiranagar" onChange={(e) => setCustomPickupLocation(e.target.value)} className="h-9 rounded-full text-xs" />
          </div>

          {manualCouponJSX}

          {!pkg?.enquiry_only && (
            <div className="flex gap-1 mb-2.5 bg-muted p-1 rounded-lg">
              <button type="button" onClick={() => setPaymentOption("full")} className={cn("flex-1 text-xs font-medium py-1.5 rounded-md", paymentOption === "full" ? "bg-background shadow-sm" : "text-muted-foreground")}>
                Full (100%)
              </button>
              <button type="button" onClick={() => setPaymentOption("partial")} className={cn("flex-1 text-xs font-medium py-1.5 rounded-md", paymentOption === "partial" ? "bg-background shadow-sm" : "text-muted-foreground")}>
                50% Advance
              </button>
            </div>
          )}

          <div className="flex gap-2 mb-2.5">
            <Button type="button" variant="outline" asChild className="flex-1 h-10 text-xs font-bold border-[#25D366] text-[#25D366] rounded-full hover:bg-[#25D366]/10 hover:text-[#25D366]">
              <a href={buildWhatsAppLink()} target="_blank" rel="noreferrer">WhatsApp</a>
            </Button>
            {!pkg?.enquiry_only && (
              <Button type="button" disabled={!canBookCustom || submitting} onClick={handleCustomBookNow} className="flex-1 bg-primary hover:bg-primary/90 text-primary-foreground h-10 rounded-full text-xs font-bold shadow-md">
                {submitting && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
                {paymentOption === "partial" ? `Pay ₹${payNowAmount.toLocaleString("en-IN")} (50%)` : "Book Now"}
              </Button>
            )}
          </div>

          <div className="space-y-1 pt-2 border-t border-border text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Vehicle Price</span>
              <span>₹{pricing.baseAmount.toLocaleString("en-IN")}</span>
            </div>
            {pricing.couponDiscount > 0 && (
              <div className="flex justify-between text-green-600 font-medium">
                <span>Coupon ({pricing.appliedCoupon?.code})</span>
                <span>-₹{pricing.couponDiscount.toLocaleString("en-IN")}</span>
              </div>
            )}
            <div className="flex justify-between font-bold pt-1 border-t border-border">
              <span>Total Amount</span>
              <span>₹{pricing.finalTotal.toLocaleString("en-IN")}</span>
            </div>
          </div>
        </>
      )}

      {(pricing.couponWingCredits > 0 || (wingCreditsEnabled && pricing.finalTotal > 0)) && (
        <div className="mt-3 rounded-xl bg-[#f4f9ef] border border-[#0d2318]/10 px-3 py-2 text-[11px] text-[#0d2318] flex items-center justify-between gap-2">
          {pricing.couponWingCredits > 0 ? (
            <>
              <span>
                Earn <strong className="text-emerald-700">+₹{pricing.couponWingCredits.toLocaleString("en-IN")}</strong> Wing Credits
              </span>
              <span className="text-muted-foreground">Credited on confirmation</span>
            </>
          ) : (
            <>
              <span>Have Wing Credits?</span>
              <span className="text-muted-foreground">Use up to 10% at checkout</span>
            </>
          )}
        </div>
      )}
    </div>
  );

  const mobileOfferChip = pricing.appliedCoupon?.code || pricing.bestOffer?.coupon.code;

  return (
    <>
      <Card className="hidden lg:block sticky top-[148px] max-h-[calc(100vh-164px)] overflow-y-auto hide-scrollbar border-border shadow-strong p-3.5 rounded-2xl bg-white dark:bg-card">
        {cardBody}
      </Card>

      {/* Mobile Sticky Bottom Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-t border-border rounded-t-2xl px-4 py-2.5 flex items-center justify-between gap-2 shadow-[0_-4px_20px_rgba(0,0,0,0.08)]">
        <button type="button" onClick={() => setMobileSheetOpen(true)} className="flex flex-col text-left min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-lg font-bold text-foreground">
              ₹{(pricing.finalTotal || startingPrice).toLocaleString("en-IN")}
            </span>
            {mobileOfferChip && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#E5F76D] text-[#0d2318]">
                {mobileOfferChip}
              </span>
            )}
          </div>
          <span className="text-[11px] text-muted-foreground truncate">
            {selectedDeparture
              ? `Departs ${format(new Date(selectedDeparture.departure_date + "T00:00:00"), "dd MMM")} • ${isDepartureClosed ? "Closed" : "Open"}`
              : "Tap arrow for options"}
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {!pkg?.enquiry_only ? (
            <Button
              type="button"
              disabled={submitting || isDepartureClosed}
              onClick={() => {
                if (mode === "group" && canBookGroup) handleGroupBookNow();
                else if (mode === "custom" && canBookCustom) handleCustomBookNow();
                else setMobileSheetOpen(true);
              }}
              className="h-10 px-5 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-md"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
              {paymentOption === "partial" ? `Pay ₹${payNowAmount.toLocaleString("en-IN")}` : "Book Now"}
            </Button>
          ) : (
            <Button type="button" onClick={onScrollToEnquiry} className="h-10 px-5 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-md">
              Send Enquiry
            </Button>
          )}

          <button
            type="button"
            onClick={() => setMobileSheetOpen((v) => !v)}
            aria-label="Show full booking options"
            aria-expanded={mobileSheetOpen}
            className="h-9 w-9 rounded-full bg-transparent hover:bg-muted/50 text-foreground/75 hover:text-foreground flex items-center justify-center transition-colors"
          >
            <ChevronUp className={cn("h-5 w-5 transition-transform duration-300", mobileSheetOpen && "rotate-180")} />
          </button>
        </div>
      </div>

      {/* Smooth Spring Mobile Bottom Sheet */}
      <AnimatePresence>
        {mobileSheetOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              onClick={() => setMobileSheetOpen(false)}
              className="lg:hidden fixed inset-0 z-[90] bg-black/45 backdrop-blur-[2px]"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={pkg?.name || "Booking options"}
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 32, stiffness: 340, mass: 0.85 }}
              className="lg:hidden fixed inset-x-0 bottom-0 z-[100] h-[80dvh] max-h-[80dvh] flex flex-col bg-white dark:bg-card rounded-t-3xl shadow-2xl border-t border-border overflow-hidden"
            >
              <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-border/60 shrink-0 bg-white dark:bg-card">
                <h3 className="font-bold text-base text-foreground truncate pr-3">{pkg?.name}</h3>
                <button
                  type="button"
                  onClick={() => setMobileSheetOpen(false)}
                  aria-label="Collapse booking options"
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground px-2.5 py-1 rounded-full bg-muted/70 shrink-0 transition-colors"
                >
                  <ChevronDown className="h-4 w-4" /> Close
                </button>
              </div>
              <div className="flex-1 overflow-y-auto hide-scrollbar p-5 pt-3">
                {cardBody}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
