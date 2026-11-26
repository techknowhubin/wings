import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import {
  CalendarDays,
  Loader2,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DatePickerPopover } from "@/components/ui/date-picker";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { computeDiscountPercent } from "@/lib/package-helpers";
import { cn } from "@/lib/utils";
import {
  PackageCabInclusion,
  PackageCustomVehicleItem,
  PackageDeparture,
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
  onScrollToEnquiry,
}: BookingCardProps) {
  const navigate = useNavigate();
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const enabledVehicles = useMemo(
    () => customVehicles.filter((v) => v.enabled && Number(v.price) > 0),
    [customVehicles]
  );
  const showCustomTab = Boolean(pkg?.custom_enabled && enabledVehicles.length > 0);

  const [mode, setMode] = useState<"group" | "custom">("group");
  const [paymentOption, setPaymentOption] = useState<"full" | "partial">("full");
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [pax, setPax] = useState(1);
  const [selectedPickup, setSelectedPickup] = useState<string>(
    () => pickups.find((p) => p.point_type === "pickup")?.name || ""
  );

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
        (d) => d.departure_date >= todayStr && d.status !== "closed" && d.status !== "cancelled"
      ),
    [departures, todayStr]
  );

  const selectedDeparture = useMemo(
    () => upcomingDepartures.find((d) => d.id === selectedDepartureId) || null,
    [upcomingDepartures, selectedDepartureId]
  );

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
  const discountPct = computeDiscountPercent(unitRegular, unitEffective);
  const totalDiscountSaved = Math.max(0, unitRegular - unitEffective) * pax;
  const groupGrandTotal = unitEffective * pax;

  const activeVehicle =
    enabledVehicles.find((v) => v.vehicle_type === selectedVehicleType) || enabledVehicles[0];
  const exceedsCapacity = activeVehicle ? customPax > Number(activeVehicle.capacity) : false;
  const suggestedNextVehicle = exceedsCapacity
    ? enabledVehicles.find((v) => Number(v.capacity) >= customPax)
    : null;

  const pickupOptions = pickups.filter((p) => p.point_type === "pickup");

  const startingPrice = useMemo(() => {
    const prices = variants
      .map((v) => (v.discounted_price && v.discounted_price > 0 ? v.discounted_price : v.regular_price))
      .filter((p) => p > 0);
    if (prices.length > 0) return Math.min(...prices);
    return Number(pkg?.adult_price || 0);
  }, [variants, pkg]);

  const canBookGroup =
    !pkg?.enquiry_only &&
    unitEffective > 0 &&
    !isSelectedDateSoldOut &&
    (upcomingDepartures.length === 0 || Boolean(selectedDeparture)) &&
    pax >= 1 &&
    pax <= Math.max(1, seatsLeft);

  const canBookCustom =
    !pkg?.enquiry_only &&
    Boolean(activeVehicle) &&
    Number(activeVehicle?.price || 0) > 0 &&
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
      toast.error("Please select an available departure date and variant.");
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
      grandTotal: groupGrandTotal,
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
      grandTotal: Number(activeVehicle.price),
      bookingMode: "custom",
      vehicleType: activeVehicle.vehicle_type,
      travelDate: customDate,
      pickupPoint: customPickupLocation.trim(),
      paymentType: paymentOption,
    });
  };

  const buildWhatsAppLink = () => {
    const text =
      `Hi Xplorwing! I'm interested in *${pkg.name}* (${pkg.destination}).` +
      (mode === "group" && selectedDeparture
        ? ` Date: ${selectedDeparture.departure_date}, ${activeVariant?.name}, ${pax} pax.`
        : mode === "custom" && activeVehicle
          ? ` Private ${activeVehicle.vehicle_type} on ${customDate}, ${customPax} pax.`
          : "");
    return `https://wa.me/919492986413?text=${encodeURIComponent(text)}`;
  };

  const groupPayNow = paymentOption === "partial" ? Math.round(groupGrandTotal * 0.5) : groupGrandTotal;
  const customTotal = Number(activeVehicle?.price || 0);
  const customPayNow = paymentOption === "partial" ? Math.round(customTotal * 0.5) : customTotal;

  const cardBody = (
    <div>
      {/* Mode Switcher — matching VehicleBookingPanel */}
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
          {/* Price Header */}
          <div className="mb-2">
            {discountPct > 0 && (
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-sm text-muted-foreground line-through">
                  ₹{unitRegular.toLocaleString("en-IN")}
                </span>
                <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-semibold">
                  {discountPct}% OFF
                </span>
              </div>
            )}
            <span className="text-2xl font-bold text-foreground">₹{unitEffective.toLocaleString("en-IN")}</span>
            <span className="text-sm text-muted-foreground font-medium">/person</span>
          </div>

          {/* Compact Trip Summary Box */}
          <div className="bg-secondary/50 rounded-lg p-2.5 mb-3">
            <p className="text-sm text-foreground">
              <span className="font-bold">{pax} {pax === 1 ? "Traveler" : "Travelers"}</span>
              {activeVariant?.name && (
                <span className="text-muted-foreground"> · {activeVariant.name}</span>
              )}
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {selectedDeparture
                ? `${format(new Date(selectedDeparture.departure_date + "T00:00:00"), "MMM dd, yyyy")} · ${seatsLeft} seats left`
                : upcomingDepartures.length > 0
                  ? "Select a departure date"
                  : "Enquire for upcoming dates"}
            </p>
          </div>

          {/* Date + Travelers Row */}
          <div className="grid grid-cols-2 gap-1.5 mb-3">
            <div>
              <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">
                Departure
              </label>
              {upcomingDepartures.length > 0 ? (
                <Select value={selectedDepartureId} onValueChange={onSelectDepartureId}>
                  <SelectTrigger className="h-9 rounded-full border-border px-3 text-xs">
                    <div className="flex items-center gap-1.5 truncate">
                      <CalendarDays className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <SelectValue placeholder="Select" />
                    </div>
                  </SelectTrigger>
                  <SelectContent>
                    {upcomingDepartures.map((d) => {
                      const left = Math.max(0, Number(d.capacity) - Number(d.booked_seats || 0));
                      const soldOut = d.status === "sold_out" || left <= 0;
                      return (
                        <SelectItem key={d.id} value={d.id} disabled={soldOut}>
                          {format(new Date(d.departure_date + "T00:00:00"), "dd MMM")} ({soldOut ? "Full" : `${left} left`})
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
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

          {/* Variants (compact pills) */}
          {variants.length > 1 && (
            <div className="mb-3">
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

          {/* Pickup (compact) */}
          {pickupOptions.length > 0 && (
            <div className="mb-3">
              <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">
                Pickup Point
              </label>
              <Select value={selectedPickup} onValueChange={setSelectedPickup}>
                <SelectTrigger className="h-9 rounded-full border-border px-3 text-xs">
                  <div className="flex items-center gap-1.5 truncate">
                    <MapPin className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <SelectValue placeholder="Select pickup" />
                  </div>
                </SelectTrigger>
                <SelectContent>
                  {pickupOptions.map((pt, i) => (
                    <SelectItem key={pt.name + i} value={pt.name}>
                      {pt.name} {pt.time ? `(${pt.time})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Payment Plan Toggle */}
          {unitEffective > 0 && !pkg?.enquiry_only && (
            <div className="flex gap-1 mb-3 bg-muted p-1 rounded-lg">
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

          {/* Primary Action Buttons */}
          {!pkg?.enquiry_only ? (
            <div className="flex gap-2 mb-3">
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
                  ? `Pay ₹${groupPayNow.toLocaleString("en-IN")} (50%)`
                  : `Book Now`}
              </Button>
            </div>
          ) : (
            <div className="flex gap-2 mb-3">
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

          {/* Minimal Price Breakdown */}
          {unitEffective > 0 && (
            <div className="space-y-1.5 pt-3 border-t border-border text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  ₹{unitEffective.toLocaleString("en-IN")} × {pax} {pax === 1 ? "person" : "people"}
                </span>
                <span className="text-foreground font-medium">₹{groupGrandTotal.toLocaleString("en-IN")}</span>
              </div>
              {totalDiscountSaved > 0 && (
                <div className="flex justify-between text-green-600 font-medium">
                  <span>Discount saved</span>
                  <span>-₹{totalDiscountSaved.toLocaleString("en-IN")}</span>
                </div>
              )}
              <div className="flex justify-between font-bold pt-2 border-t border-border">
                <span className="text-foreground">Total Amount</span>
                <span className="text-foreground">₹{groupGrandTotal.toLocaleString("en-IN")}</span>
              </div>
              {paymentOption === "partial" && (
                <>
                  <div className="flex justify-between text-sm font-bold text-foreground pt-1">
                    <span>Pay Now (50%)</span>
                    <span>₹{groupPayNow.toLocaleString("en-IN")}</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Remaining (Before trip)</span>
                    <span>₹{(groupGrandTotal - groupPayNow).toLocaleString("en-IN")}</span>
                  </div>
                </>
              )}
            </div>
          )}
        </>
      ) : (
        /* CUSTOM PRIVATE CAB TAB — Minimal */
        <>
          <div className="mb-2">
            <span className="text-2xl font-bold text-foreground">₹{customTotal.toLocaleString("en-IN")}</span>
            <span className="text-sm text-muted-foreground font-medium"> / {activeVehicle?.vehicle_type}</span>
          </div>

          <div className="flex gap-1 mb-3 bg-muted p-1 rounded-lg">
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

          <div className="grid grid-cols-2 gap-1.5 mb-3">
            <div>
              <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">Date</label>
              <DatePickerPopover
                value={customDate}
                onChange={setCustomDate}
                minDate={new Date()}
                className="h-9 rounded-full text-xs"
              />
            </div>
            <div>
              <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">Travelers</label>
              <Input
                type="number"
                min={1}
                max={12}
                value={customPax}
                onChange={(e) => setCustomPax(Math.max(1, Number(e.target.value) || 1))}
                className="h-9 rounded-full text-xs"
              />
            </div>
          </div>

          {exceedsCapacity && (
            <p className="text-[11px] text-amber-700 mb-2">
              Max {activeVehicle?.capacity} pax.{" "}
              {suggestedNextVehicle && (
                <button
                  type="button"
                  onClick={() => setSelectedVehicleType(suggestedNextVehicle.vehicle_type)}
                  className="underline font-bold"
                >
                  Switch to {suggestedNextVehicle.vehicle_type}
                </button>
              )}
            </p>
          )}

          <div className="mb-3">
            <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">
              Pickup in {pkg.departure_city || "Bangalore"}
            </label>
            <Input
              value={customPickupLocation}
              placeholder="e.g. Indiranagar"
              onChange={(e) => setCustomPickupLocation(e.target.value)}
              className="h-9 rounded-full text-xs"
            />
          </div>

          {!pkg?.enquiry_only && (
            <div className="flex gap-1 mb-3 bg-muted p-1 rounded-lg">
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

          <div className="flex gap-2 mb-3">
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
            {!pkg?.enquiry_only ? (
              <Button
                type="button"
                disabled={!canBookCustom || submitting}
                onClick={handleCustomBookNow}
                className="flex-1 bg-primary hover:bg-primary/90 text-primary-foreground h-10 rounded-full text-xs font-bold shadow-md"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
                {paymentOption === "partial"
                  ? `Pay ₹${customPayNow.toLocaleString("en-IN")} (50%)`
                  : `Book Now`}
              </Button>
            ) : (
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
            )}
          </div>

          <div className="space-y-1.5 pt-3 border-t border-border text-xs">
            <div className="flex justify-between font-bold">
              <span>Total Amount</span>
              <span>₹{customTotal.toLocaleString("en-IN")}</span>
            </div>
            {paymentOption === "partial" && (
              <div className="flex justify-between text-sm font-bold pt-1">
                <span>Pay Now (50%)</span>
                <span>₹{customPayNow.toLocaleString("en-IN")}</span>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Card — matching VehicleBookingPanel */}
      <Card className="hidden lg:block sticky top-[156px] max-h-[calc(100vh-220px)] overflow-y-auto border-border shadow-strong p-4 rounded-2xl bg-white dark:bg-card">
        {cardBody}
      </Card>

      {/* Mobile Sticky Bottom Bar + Bottom Sheet */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-border px-4 py-3 flex items-center justify-between gap-3 shadow-[0_-4px_20px_rgba(0,0,0,0.08)]">
        <div>
          <span className="text-xl font-bold text-foreground">
            ₹{startingPrice.toLocaleString("en-IN")}
          </span>
          <span className="text-xs text-muted-foreground"> / person</span>
        </div>
        <Button
          type="button"
          onClick={() => setMobileSheetOpen(true)}
          className="h-10 px-6 rounded-full bg-primary text-primary-foreground font-semibold text-sm"
        >
          {pkg?.enquiry_only ? "Enquire Now" : "Book Now"}
        </Button>
      </div>

      <Sheet open={mobileSheetOpen} onOpenChange={setMobileSheetOpen}>
        <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto rounded-t-3xl p-5">
          <SheetHeader className="mb-3 text-left">
            <SheetTitle className="font-bold text-base">{pkg?.name}</SheetTitle>
          </SheetHeader>
          {cardBody}
        </SheetContent>
      </Sheet>
    </>
  );
}
