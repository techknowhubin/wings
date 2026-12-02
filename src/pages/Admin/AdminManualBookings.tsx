import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Car, Compass, CheckCircle2, FileText, Loader2, PlusCircle, Building2, Link2, Copy, Share2, Trash2, Download, Users, RefreshCw, Tag, ShieldCheck, X } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { formatOrderNumber } from "@/lib/orderNumber";
import { generateInvoicePDF } from "@/lib/invoice";
import { computeCouponSaving, isCouponEligible, type PublicCoupon } from "@/hooks/usePricing";
import { DatePickerPopover } from "@/components/ui/date-picker";
import { TimePickerPopover } from "@/components/ui/time-picker";
import LocationAutocomplete, { type LocationData } from "@/components/LocationAutocomplete";
import { getGoogleRouteDistance, haversineDistance } from "@/lib/googleMaps";

interface AdminManualBookingsProps {
  mode?: "admin" | "hub";
  defaultTab?: "cab" | "experience";
  lockedTab?: boolean;
}

export default function AdminManualBookings({
  mode = "admin",
  defaultTab = "cab",
  lockedTab = false,
}: AdminManualBookingsProps) {
  const { user } = useAuth();
  const { uuid } = useParams<{ uuid?: string }>();
  const [activeTab, setActiveTab] = useState<"cab" | "experience">(defaultTab);

  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);
  const [hubsList, setHubsList] = useState<{ id: string; uuid: string; hub_name: string }[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<string>("main"); // "main" = Head Office, or hub id
  const [currentHub, setCurrentHub] = useState<{ id: string; uuid: string; hub_name: string } | null>(null);
  const [createdResult, setCreatedResult] = useState<{
    orderNo: string;
    bookingData: any;
  } | null>(null);
  const [paymentLinkAmount, setPaymentLinkAmount] = useState("");
  const [generatingLink, setGeneratingLink] = useState(false);
  const [paymentLinkData, setPaymentLinkData] = useState<{
    id: string;
    short_url: string;
    amount: number;
  } | null>(null);

  // ── Manual Cab Booking State ────────────────────────────────────────────────
  const [cabServiceType, setCabServiceType] = useState<"airport_cab" | "cab" | "outstation_cab">("airport_cab");
  const [cabVehicle, setCabVehicle] = useState<string>("Sedan");
  const [pickupLocation, setPickupLocation] = useState("");
  const [pickupCoords, setPickupCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [dropLocation, setDropLocation] = useState("");
  const [dropCoords, setDropCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [cabDate, setCabDate] = useState(new Date().toISOString().split("T")[0]);
  const [cabTime, setCabTime] = useState("09:00");
  const [cabDistance, setCabDistance] = useState("35");
  const [cabFare, setCabFare] = useState("");
  const [cabPaymentStatus, setCabPaymentStatus] = useState<"completed" | "partial" | "pending">("pending");
  const [cabBookingStatus, setCabBookingStatus] = useState<"confirmed" | "pending">("pending");
  const [cabPaymentType, setCabPaymentType] = useState<string>("advance");
  const [cabTransactionDate, setCabTransactionDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [cabTransactionId, setCabTransactionId] = useState("");
  const [cabCouponInput, setCabCouponInput] = useState("");
  const [appliedCabCoupon, setAppliedCabCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [cabSpecialDiscountType, setCabSpecialDiscountType] = useState<"none" | "flat" | "percent">("none");
  const [cabSpecialDiscountValue, setCabSpecialDiscountValue] = useState("");
  const [cabSpecialDiscountReason, setCabSpecialDiscountReason] = useState("");
  const [cabGstEnabled, setCabGstEnabled] = useState(false);
  const [cabGstPercentage, setCabGstPercentage] = useState(0);
  const [cabGstInclusive, setCabGstInclusive] = useState(true);
  const [cabCustomerName, setCabCustomerName] = useState("");
  const [cabCustomerPhone, setCabCustomerPhone] = useState("");
  const [cabCustomerEmail, setCabCustomerEmail] = useState("");
  const [cabCustomerState, setCabCustomerState] = useState("");
  const [cabCustomerGstin, setCabCustomerGstin] = useState("");
  const [cabNotes, setCabNotes] = useState("");
  const [submittingCab, setSubmittingCab] = useState(false);

  // ── Manual Experience Booking State ─────────────────────────────────────────
  const [experiences, setExperiences] = useState<any[]>([]);
  const [selectedExpId, setSelectedExpId] = useState("");
  const [expDate, setExpDate] = useState(new Date().toISOString().split("T")[0]);
  const [expPax, setExpPax] = useState("1");
  const [expAmount, setExpAmount] = useState("");
  const [expPaymentStatus, setExpPaymentStatus] = useState<"completed" | "partial" | "pending">("pending");
  const [expBookingStatus, setExpBookingStatus] = useState<"confirmed" | "pending">("pending");
  const [expTransactionId, setExpTransactionId] = useState("");
  const [expPaymentType, setExpPaymentType] = useState<string>("advance");
  const [expTransactionDate, setExpTransactionDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [expName, setExpName] = useState("");
  const [expPhone, setExpPhone] = useState("");
  const [expEmail, setExpEmail] = useState("");
  const [expNote, setExpNote] = useState("");
  const [expTravellers, setExpTravellers] = useState<
    { name: string; age: string; gender: string; mobile: string; email: string }[]
  >([{ name: "", age: "", gender: "", mobile: "", email: "" }]);
  const [submittingExp, setSubmittingExp] = useState(false);

  // Pricing Variants, Coupons, Special Discount & GST State
  const [expVariants, setExpVariants] = useState<
    { id?: string; name: string; has_meals?: boolean; regular_price: number; discounted_price?: number | null }[]
  >([]);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [expDepartures, setExpDepartures] = useState<
    { id: string; departure_date: string; capacity?: number | null; booked_seats?: number | null; status?: string | null }[]
  >([]);
  const [selectedDepartureId, setSelectedDepartureId] = useState<string>("custom");
  const [expCoupons, setExpCoupons] = useState<PublicCoupon[]>([]);
  const [expCouponInput, setExpCouponInput] = useState("");
  const [appliedExpCoupon, setAppliedExpCoupon] = useState<PublicCoupon | null>(null);
  const [specialDiscountType, setSpecialDiscountType] = useState<"none" | "flat" | "percent">("none");
  const [specialDiscountValue, setSpecialDiscountValue] = useState("");
  const [specialDiscountReason, setSpecialDiscountReason] = useState("");
  const [gstEnabled, setGstEnabled] = useState(false);
  const [gstPercentage, setGstPercentage] = useState(0);
  const [gstInclusive, setGstInclusive] = useState(true);
  const [manualAmountOverride, setManualAmountOverride] = useState(false);

  useEffect(() => {
    supabase
      .from("tour_packages")
      .select("id, name, destination, adult_price, status")
      .in("status", ["published", "draft"])
      .order("name")
      .then(({ data }) => {
        if (data) setExperiences(data);
      });

    supabase
      .from("public_coupons" as any)
      .select("*")
      .then(({ data }) => {
        if (data) setExpCoupons(data as unknown as PublicCoupon[]);
      });

    supabase
      .from("gst_settings" as any)
      .select("*")
      .in("listing_type", ["GLOBAL", "experiences", "package", "experience", "cab", "cabs", "outstation"])
      .then(({ data }) => {
        if (data && Array.isArray(data)) {
          const globalGst = data.find((g: any) => g.listing_type === "GLOBAL");
          const typeGst =
            data.find((g: any) => g.listing_type === "experiences") ||
            data.find((g: any) => g.listing_type === "package") ||
            data.find((g: any) => g.listing_type === "experience");
          if (globalGst?.is_enabled && typeGst?.is_enabled) {
            setGstEnabled(true);
            setGstPercentage(Number(typeGst.gst_percentage || 0));
            setGstInclusive(typeGst.gst_inclusive === undefined ? true : Boolean(typeGst.gst_inclusive));
          }
          const cabGst =
            data.find((g: any) => g.listing_type === "cabs") ||
            data.find((g: any) => g.listing_type === "cab") ||
            data.find((g: any) => g.listing_type === "outstation");
          if (globalGst?.is_enabled && cabGst?.is_enabled) {
            setCabGstEnabled(true);
            setCabGstPercentage(Number(cabGst.gst_percentage || 0));
            setCabGstInclusive(cabGst.gst_inclusive === undefined ? true : Boolean(cabGst.gst_inclusive));
          }
        }
      });

    if (mode === "hub" && uuid) {
      supabase
        .from("hubs")
        .select("id, uuid, hub_name")
        .eq("uuid", uuid)
        .maybeSingle()
        .then(({ data }) => {
          if (data) {
            setCurrentHub(data as any);
            setSelectedBranch((data as any).id);
          }
        });
    } else {
      supabase
        .from("hubs")
        .select("id, uuid, hub_name")
        .order("hub_name")
        .then(({ data }) => {
          if (data) setHubsList(data as any[]);
        });
    }
  }, [mode, uuid]);

  const resolvedHub =
    mode === "hub"
      ? currentHub
      : selectedBranch === "main"
        ? null
        : hubsList.find((h) => h.id === selectedBranch) || null;
  const resolvedChannel = resolvedHub ? "hub" : "marketplace";
  const resolvedBranchLabel = resolvedHub ? resolvedHub.hub_name : "Head Office";

  const selectedVariant = expVariants[selectedVariantIdx] || null;
  const expUnitPrice = selectedVariant
    ? Number(selectedVariant.discounted_price || selectedVariant.regular_price || 0)
    : Number(experiences.find((e) => e.id === selectedExpId)?.adult_price || 0);
  const expPaxNum = Math.max(1, Number(expPax) || 1);
  const expBaseSubtotal = Math.round(expUnitPrice * expPaxNum);

  const expCouponDiscountAmt = appliedExpCoupon
    ? Math.min(expBaseSubtotal, Math.round(computeCouponSaving(appliedExpCoupon, expBaseSubtotal)))
    : 0;
  const rawSpecialVal = Math.max(0, Number(specialDiscountValue) || 0);
  const expSpecialDiscountAmt =
    specialDiscountType === "flat"
      ? Math.round(rawSpecialVal)
      : specialDiscountType === "percent"
        ? Math.round(((Math.max(0, expBaseSubtotal - expCouponDiscountAmt)) * Math.min(100, rawSpecialVal)) / 100)
        : 0;
  const expTotalDiscount = Math.min(expBaseSubtotal, expCouponDiscountAmt + expSpecialDiscountAmt);
  const expTaxableValue = Math.max(0, expBaseSubtotal - expTotalDiscount);
  const expGstAmount =
    gstEnabled && gstPercentage > 0
      ? gstInclusive
        ? Math.round(((expTaxableValue * gstPercentage) / (100 + gstPercentage)) * 100) / 100
        : Math.round(((expTaxableValue * gstPercentage) / 100) * 100) / 100
      : 0;
  const expCalculatedTotal = Math.round((gstInclusive ? expTaxableValue : expTaxableValue + expGstAmount) * 100) / 100;

  useEffect(() => {
    if (!manualAmountOverride && selectedExpId) {
      setExpAmount(String(expCalculatedTotal));
    }
  }, [expCalculatedTotal, manualAmountOverride, selectedExpId]);

  const handleSelectExperience = async (pkgId: string) => {
    setSelectedExpId(pkgId);
    setAppliedExpCoupon(null);
    setExpCouponInput("");
    setManualAmountOverride(false);
    setSelectedVariantIdx(0);
    const found = experiences.find((e) => e.id === pkgId);

    const todayStr = new Date().toISOString().split("T")[0];
    const [varRes, depRes] = await Promise.all([
      supabase
        .from("package_variants" as any)
        .select("id, name, has_meals, regular_price, discounted_price")
        .eq("package_id", pkgId)
        .order("sort_order", { ascending: true }),
      supabase
        .from("package_departures")
        .select("id, departure_date, capacity, booked_seats, status")
        .eq("package_id", pkgId)
        .order("departure_date", { ascending: true }),
    ]);

    const vars = (varRes.data as any[]) || [];
    if (vars.length > 0) {
      setExpVariants(
        vars.map((v) => ({
          id: v.id,
          name: v.name || "Standard",
          has_meals: Boolean(v.has_meals),
          regular_price: Number(v.regular_price || 0),
          discounted_price: v.discounted_price != null ? Number(v.discounted_price) : null,
        }))
      );
    } else if (found) {
      setExpVariants([
        {
          name: "Standard Package",
          has_meals: false,
          regular_price: Number(found.adult_price || 0),
          discounted_price: null,
        },
      ]);
    } else {
      setExpVariants([]);
    }

    const rawDeps = (depRes.data as any[]) || [];
    const depByDate = new Map<string, any>();
    for (const d of rawDeps) {
      if (d.status === "cancelled") continue;
      const dateKey = String(d.departure_date || "").slice(0, 10);
      if (!dateKey) continue;
      const prev = depByDate.get(dateKey);
      if (!prev || Number(d.booked_seats || 0) > Number(prev.booked_seats || 0)) {
        depByDate.set(dateKey, { ...d, departure_date: dateKey });
      }
    }
    const allDeps = Array.from(depByDate.values()).sort((a, b) =>
      a.departure_date.localeCompare(b.departure_date)
    );
    const upcomingDeps = allDeps.filter((d) => d.departure_date >= todayStr);
    const deps = upcomingDeps.length > 0 ? upcomingDeps : allDeps;

    setExpDepartures(deps);
    if (deps.length > 0) {
      const openDep =
        deps.find(
          (d) =>
            d.status !== "sold_out" &&
            d.status !== "closed" &&
            (d.capacity == null || Number(d.capacity) - Number(d.booked_seats || 0) > 0)
        ) || deps[0];
      setSelectedDepartureId(openDep.id);
      setExpDate(openDep.departure_date);
    } else {
      setSelectedDepartureId("custom");
    }
  };

  const handleApplyExpCoupon = (codeToApply?: string) => {
    const code = (codeToApply ?? expCouponInput).trim().toUpperCase();
    if (!code) {
      toast.error("Enter a coupon code.");
      return;
    }
    const found = expCoupons.find((c) => c.code.toUpperCase() === code);
    if (!found) {
      toast.error("Coupon code not found.");
      return;
    }
    const check = isCouponEligible(found, selectedExpId, expPaxNum, expBaseSubtotal);
    if (!check.eligible) {
      toast.error(check.reason || "Coupon is not eligible for this booking.");
      return;
    }
    setAppliedExpCoupon(found);
    setExpCouponInput(found.code);
    setManualAmountOverride(false);
    toast.success(`Coupon ${found.code} applied!`);
  };

  const handleCreateCabBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) {
      toast.error("Admin session not found.");
      return;
    }
    if (!pickupLocation.trim() || !cabCustomerName.trim() || !cabCustomerPhone.trim() || !cabFare) {
      toast.error("Please fill pickup location, customer name, phone, and fare amount.");
      return;
    }

    setSubmittingCab(true);
    setCreatedResult(null);
    try {
      const baseCabFare = Math.max(0, Number(cabFare) || 0);
      const cabCouponDisc = appliedCabCoupon ? Math.min(baseCabFare, appliedCabCoupon.discount) : 0;
      const rawCabSpec = Math.max(0, Number(cabSpecialDiscountValue) || 0);
      const cabSpecDisc =
        cabSpecialDiscountType === "flat"
          ? Math.round(rawCabSpec)
          : cabSpecialDiscountType === "percent"
            ? Math.round((Math.max(0, baseCabFare - cabCouponDisc) * Math.min(100, rawCabSpec)) / 100)
            : 0;
      const cabTotalDisc = Math.min(baseCabFare, cabCouponDisc + cabSpecDisc);
      const cabTaxable = Math.max(0, baseCabFare - cabTotalDisc);
      const cabGstAmt =
        cabGstEnabled && cabGstPercentage > 0
          ? cabGstInclusive
            ? Math.round(((cabTaxable * cabGstPercentage) / (100 + cabGstPercentage)) * 100) / 100
            : Math.round(((cabTaxable * cabGstPercentage) / 100) * 100) / 100
          : 0;
      const fare = Math.round((cabGstInclusive ? cabTaxable : cabTaxable + cabGstAmt) * 100) / 100;

      const dbListingType =
        cabServiceType === "outstation_cab"
          ? "outstation"
          : cabServiceType === "airport_cab"
            ? "cab"
            : "cab";
      const bookingSource =
        cabServiceType === "outstation_cab"
          ? "outstation_cab"
          : cabServiceType === "airport_cab"
            ? "airport_cab"
            : "local_cab";

      const notesPayload = JSON.stringify({
        manualBooking: true,
        branch: resolvedBranchLabel,
        hubId: resolvedHub?.id || null,
        couponCode: appliedCabCoupon?.code || (cabSpecDisc > 0 ? "SPECIAL" : undefined),
        totalDiscount: cabTotalDisc || undefined,
        specialDiscountReason: cabSpecialDiscountReason.trim() || undefined,
        paymentType: cabPaymentType || undefined,
        transactionDate: cabTransactionDate || undefined,
        transactionId: cabTransactionId.trim() || undefined,
        gstAmount: cabGstAmt || undefined,
        adminNote: cabNotes.trim() || undefined,
        primaryGuest: {
          name: cabCustomerName.trim(),
          phone: cabCustomerPhone.trim(),
          email: cabCustomerEmail.trim() || undefined,
          state: cabCustomerState.trim() || undefined,
          gstin: cabCustomerGstin.trim().toUpperCase() || undefined,
        },
      });

      const { data: bookingRow, error: bookingErr } = await supabase
        .from("bookings")
        .insert({
          user_id: user.id,
          host_id: resolvedHub?.id || user.id,
          listing_id: user.id,
          listing_type: dbListingType,
          start_date: cabDate,
          end_date: cabDate,
          guests_count: 1,
          total_price: fare,
          base_amount: baseCabFare,
          currency: "INR",
          status: cabBookingStatus,
          payment_status: cabPaymentStatus,
          payment_id: cabTransactionId.trim() || null,
          booking_channel: resolvedChannel,
          notes: notesPayload,
        } as any)
        .select("*")
        .single();

      if (bookingErr) throw bookingErr;

      const { error: cabErr } = await supabase.from("cab_bookings" as any).insert({
        booking_id: bookingRow.id,
        user_id: user.id,
        pickup_location: pickupLocation.trim(),
        drop_location: dropLocation.trim() || pickupLocation.trim(),
        travel_date: cabDate,
        pickup_time: cabTime,
        cab_type: cabVehicle,
        fare_amount: fare,
        booking_source: bookingSource,
        distance_km: Number(cabDistance) || 0,
        ...(pickupCoords ? { pickup_latitude: pickupCoords.lat, pickup_longitude: pickupCoords.lng } : {}),
        ...(dropCoords ? { drop_latitude: dropCoords.lat, drop_longitude: dropCoords.lng } : {}),
        special_instructions: cabNotes.trim() || `Manual booking (${resolvedBranchLabel})`,
        state: cabServiceType === "outstation_cab" ? "Outstation" : "Local",
        ...(resolvedHub?.uuid ? { assigned_hub_uuid: resolvedHub.uuid } : {}),
      });

      if (cabErr) throw cabErr;

      const orderNo = formatOrderNumber({
        id: bookingRow.id,
        listing_type: cabServiceType,
        booking_channel: resolvedChannel,
      });

      setPaymentLinkData(null);
      setPaymentLinkAmount(String(fare));
      setCreatedResult({
        orderNo,
        bookingData: {
          ...bookingRow,
          listing_type: cabServiceType,
          service_title: `${cabVehicle} — ${
            cabServiceType === "outstation_cab"
              ? "Outstation Cab"
              : cabServiceType === "airport_cab"
                ? "Airport Transfer"
                : "Local Rental"
          }`,
          customer_name: cabCustomerName.trim(),
          customer_phone: cabCustomerPhone.trim(),
          customer_email: cabCustomerEmail.trim(),
          customer_state: cabCustomerState.trim(),
          customer_gst_number: cabCustomerGstin.trim().toUpperCase(),
        },
      });

      toast.success(`Manual cab booking created (${orderNo})`);
      setPickupLocation("");
      setDropLocation("");
      setCabFare("");
      setCabCustomerName("");
      setCabCustomerPhone("");
      setCabCustomerEmail("");
      setCabNotes("");
    } catch (err: any) {
      console.error("Manual cab booking error:", err);
      toast.error(err.message || "Failed to create manual cab booking.");
    } finally {
      setSubmittingCab(false);
    }
  };

  const syncTravellersCount = (count: number) => {
    const target = Math.max(1, count);
    setExpTravellers((prev) => {
      if (prev.length === target) return prev;
      if (prev.length < target) {
        return [
          ...prev,
          ...Array.from({ length: target - prev.length }, () => ({
            name: "",
            age: "",
            gender: "",
            mobile: "",
            email: "",
          })),
        ];
      }
      return prev.slice(0, target);
    });
  };

  const handleGeneratePaymentLink = async () => {
    if (!createdResult) return;
    const amt = Number(paymentLinkAmount || createdResult.bookingData?.final_amount || createdResult.bookingData?.total_price || 0);
    if (!amt || amt <= 0) {
      toast.error("Please enter a valid payment amount greater than ₹0.");
      return;
    }
    setGeneratingLink(true);
    try {
      const { data, error } = await supabase.functions.invoke("create-razorpay-payment-link", {
        body: {
          amount: amt,
          orderNo: createdResult.orderNo,
          bookingId: createdResult.bookingData?.id,
          bookingType: createdResult.bookingData?.listing_type || "booking",
          description: `${createdResult.bookingData?.service_title || "Xplorwing Booking"} (${createdResult.orderNo})`,
          customerName: createdResult.bookingData?.customer_name || "Guest",
          customerPhone: createdResult.bookingData?.customer_phone || "",
          customerEmail: createdResult.bookingData?.customer_email || "",
        },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      setPaymentLinkData({
        id: (data as any).id,
        short_url: (data as any).short_url,
        amount: amt,
      });
      toast.success("Razorpay payment link & QR generated!");
    } catch (err: any) {
      toast.error(err?.message || "Failed to create Razorpay payment link.");
    } finally {
      setGeneratingLink(false);
    }
  };

  const handleCreateExperienceBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) {
      toast.error("Admin session not found.");
      return;
    }
    const primary = expTravellers[0] || { name: expName, mobile: expPhone, email: expEmail, age: "", gender: "" };
    const primaryName = (primary.name || expName).trim();
    if (!selectedExpId || !expDate || !primaryName || !expAmount) {
      toast.error("Please select an experience, date, primary traveller name, and amount.");
      return;
    }

    setSubmittingExp(true);
    setCreatedResult(null);
    setPaymentLinkData(null);
    try {
      const refId = `XW-${Date.now().toString().slice(-6)}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
      const amount = Number(expAmount) || 0;
      const pax = Math.max(1, expTravellers.length || Number(expPax) || 1);

      const discountTags: string[] = [];
      if (selectedVariant?.name) discountTags.push(`Tier: ${selectedVariant.name}`);
      if (appliedExpCoupon) discountTags.push(`Coupon ${appliedExpCoupon.code} (-₹${expCouponDiscountAmt})`);
      if (expSpecialDiscountAmt > 0) {
        discountTags.push(
          `Special Discount${specialDiscountReason.trim() ? ` (${specialDiscountReason.trim()})` : ""}: -₹${expSpecialDiscountAmt}`
        );
      }
      if (gstEnabled && gstPercentage > 0) {
        discountTags.push(`GST ${gstPercentage}% (${gstInclusive ? "incl." : "excl."}): ₹${expGstAmount}`);
      }
      if (expTransactionId.trim() || expPaymentType) {
        discountTags.push(
          `Payment: ${expPaymentType}${expTransactionId.trim() ? ` | Txn: ${expTransactionId.trim()}` : ""}${expTransactionDate ? ` | Date: ${expTransactionDate}` : ""}`
        );
      }
      const autoSummary = discountTags.join(" | ");
      const finalNote = [expNote.trim() || `Manual booking (${resolvedBranchLabel})`, autoSummary]
        .filter(Boolean)
        .join(" — ");

      const baseInsertPayload = {
        booking_ref: refId,
        package_id: selectedExpId,
        user_id: user.id,
        hub_id: resolvedHub?.id || null,
        total_amount: amount,
        coupon_code: appliedExpCoupon?.code || (expSpecialDiscountAmt > 0 ? "SPECIAL" : null),
        coupon_discount: expTotalDiscount,
        payment_status: expPaymentStatus,
        booking_status: expBookingStatus,
        payment_id: expTransactionId.trim() || null,
        departure_id: selectedDepartureId && selectedDepartureId !== "custom" ? selectedDepartureId : null,
        travel_date: expDate,
        pax_count: pax,
        admin_override: true,
        override_note: finalNote,
      };

      let { data: pkgBooking, error: pkgErr } = await supabase
        .from("package_bookings" as any)
        .insert({
          ...baseInsertPayload,
          payment_type: expPaymentType || null,
          payment_date: expTransactionDate || null,
        })
        .select("*")
        .single();

      if (pkgErr) {
        const retry = await supabase
          .from("package_bookings" as any)
          .insert(baseInsertPayload)
          .select("*")
          .single();
        pkgBooking = retry.data;
        pkgErr = retry.error;
      }

      if (pkgErr) throw pkgErr;

      const travellerRows = expTravellers
        .filter((t, idx) => idx === 0 || t.name.trim())
        .map((t, idx) => ({
          booking_id: (pkgBooking as any).id,
          name: (idx === 0 ? primaryName : t.name).trim(),
          age: t.age ? Number(t.age) : null,
          gender: t.gender || null,
          mobile: t.mobile.trim() || (idx === 0 ? expPhone.trim() || null : null),
          email: t.email.trim() || (idx === 0 ? expEmail.trim() || null : null),
        }));

      await supabase.from("package_travellers" as any).insert(travellerRows);

      const foundExp = experiences.find((ex) => ex.id === selectedExpId);
      const orderNo = formatOrderNumber({
        booking_ref: refId,
        is_package_booking: true,
        booking_channel: resolvedChannel,
      });

      setPaymentLinkAmount(String(amount));
      setCreatedResult({
        orderNo,
        bookingData: {
          ...(pkgBooking as any),
          is_package_booking: true,
          listing_type: "package",
          service_title: foundExp?.name || "Curated Experience",
          customer_name: primaryName,
          customer_phone: primary.mobile.trim() || expPhone.trim(),
          customer_email: primary.email.trim() || expEmail.trim(),
          base_amount: amount,
          final_amount: amount,
          travellers: travellerRows,
        },
      });

      toast.success(`Manual experience booking created (${orderNo})`);
      setExpName("");
      setExpPhone("");
      setExpEmail("");
      setExpNote("");
      setExpTransactionId("");
      setAppliedExpCoupon(null);
      setExpCouponInput("");
      setSpecialDiscountType("none");
      setSpecialDiscountValue("");
      setSpecialDiscountReason("");
      setManualAmountOverride(false);
      setExpPax("1");
      setExpTravellers([{ name: "", age: "", gender: "", mobile: "", email: "" }]);
    } catch (err: any) {
      console.error("Manual experience booking error:", err);
      toast.error(err.message || "Failed to create manual experience booking.");
    } finally {
      setSubmittingExp(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            {lockedTab
              ? activeTab === "experience"
                ? "Manual Experience Bookings"
                : "Manual Cab Bookings"
              : "Manual Bookings"}
          </h1>
          <p className="text-muted-foreground mt-1">
            {lockedTab
              ? activeTab === "experience"
                ? "Create walk-in, phone, or WhatsApp bookings directly for Curated Experiences."
                : "Create walk-in, phone, or WhatsApp bookings directly for Airport, Local & Outstation Cabs."
              : "Create walk-in, phone, or WhatsApp bookings directly for Cabs and Curated Experiences."}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Building2 className="h-4 w-4 text-primary-text" />
          {mode === "hub" ? (
            <Badge variant="secondary" className="text-xs px-3 py-1.5">
              Branch: {resolvedBranchLabel}
            </Badge>
          ) : (
            <Select value={selectedBranch} onValueChange={setSelectedBranch}>
              <SelectTrigger className="w-[230px]">
                <SelectValue placeholder="Head Office" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="main">Head Office (Default)</SelectItem>
                {hubsList.map((h) => (
                  <SelectItem key={h.id} value={h.id}>
                    Hub: {h.hub_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {createdResult && (
        <Card className="rounded-2xl border-emerald-500/30 bg-emerald-500/5">
          <CardContent className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                <div>
                  <p className="text-sm font-bold text-foreground flex items-center gap-2 flex-wrap">
                    {createdResult.bookingData?.payment_status === "completed" ? "Booking Confirmed & Paid" : "Manual Booking Created (Pending Payment)"}
                    <Badge variant="secondary" className="font-mono text-xs">
                      {createdResult.orderNo}
                    </Badge>
                    <Badge variant="outline" className="capitalize text-[10px]">
                      Payment: {createdResult.bookingData?.payment_status || "pending"}
                    </Badge>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Saved to database. Download GST invoice or send a Razorpay Payment Link &amp; QR code.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5 rounded-xl shrink-0"
                onClick={() => generateInvoicePDF(createdResult.bookingData)}
              >
                <FileText className="h-4 w-4" />
                Download GST Invoice
              </Button>
            </div>

            {/* Razorpay Payment Link + QR Generator */}
            <div className="rounded-xl border border-border/70 bg-background/80 p-3.5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="space-y-1 flex-1 max-w-[200px]">
                  <Label className="text-xs">Payment Link Amount (₹)</Label>
                  <Input
                    type="number"
                    min={1}
                    value={paymentLinkAmount}
                    onChange={(e) => setPaymentLinkAmount(e.target.value)}
                    placeholder="Amount in ₹"
                    className="h-9"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={generatingLink}
                  onClick={handleGeneratePaymentLink}
                  className="gap-1.5 rounded-xl"
                >
                  {generatingLink ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
                  {paymentLinkData ? "Regenerate Payment Link & QR" : "Generate Razorpay Payment Link & QR"}
                </Button>
              </div>

              {paymentLinkData && (
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 pt-2 border-t border-border/60">
                  <div className="p-2 bg-white rounded-xl border border-border shrink-0">
                    <QRCodeCanvas
                      id="manual-booking-rzp-qr"
                      value={paymentLinkData.short_url}
                      size={128}
                      level="M"
                    />
                  </div>
                  <div className="flex-1 space-y-2 min-w-0">
                    <p className="text-xs font-semibold text-foreground">
                      Razorpay Link for ₹{paymentLinkData.amount.toLocaleString("en-IN")}
                    </p>
                    <p className="text-xs font-mono text-primary-text break-all">
                      {paymentLinkData.short_url}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs gap-1.5"
                        onClick={() => {
                          navigator.clipboard.writeText(paymentLinkData.short_url);
                          toast.success("Payment link copied!");
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" /> Copy Link
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 text-xs gap-1.5 bg-[#25D366] hover:bg-[#128C7E] text-white"
                        onClick={() => {
                          const msg = `Hi ${createdResult.bookingData?.customer_name || "Guest"},\nHere is your Xplorwing payment link for Order ${createdResult.orderNo} (₹${paymentLinkData.amount.toLocaleString("en-IN")}):\n${paymentLinkData.short_url}`;
                          const phone = String(createdResult.bookingData?.customer_phone || "").replace(/[^0-9]/g, "");
                          const waUrl = phone.length >= 10
                            ? `https://wa.me/${phone.length === 10 ? "91" + phone : phone}?text=${encodeURIComponent(msg)}`
                            : `https://wa.me/?text=${encodeURIComponent(msg)}`;
                          window.open(waUrl, "_blank", "noreferrer");
                        }}
                      >
                        <Share2 className="h-3.5 w-3.5" /> Send via WhatsApp
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs gap-1.5"
                        onClick={() => {
                          const canvas = document.getElementById("manual-booking-rzp-qr") as HTMLCanvasElement | null;
                          if (!canvas) return;
                          const link = document.createElement("a");
                          link.download = `QR_${createdResult.orderNo}.png`;
                          link.href = canvas.toDataURL("image/png");
                          link.click();
                        }}
                      >
                        <Download className="h-3.5 w-3.5" /> Download QR
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="h-8 text-xs gap-1.5"
                        onClick={async () => {
                          const { data, error } = await supabase.functions.invoke("create-razorpay-payment-link", {
                            body: {
                              action: "check_status",
                              paymentLinkId: paymentLinkData.id,
                              bookingId: createdResult.bookingData?.id,
                              isPackageBooking: Boolean(createdResult.bookingData?.is_package_booking),
                            },
                          });
                          if (error) {
                            toast.error(error.message || "Failed to check status");
                            return;
                          }
                          if ((data as any)?.paid) {
                            toast.success("Payment received! Booking marked as completed.");
                            setCreatedResult((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    bookingData: {
                                      ...prev.bookingData,
                                      payment_status: "completed",
                                      booking_status: "confirmed",
                                      status: "confirmed",
                                    },
                                  }
                                : null
                            );
                          } else {
                            toast.info(`Current Razorpay status: ${(data as any)?.status || "pending"}`);
                          }
                        }}
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> Check Payment Status
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "cab" | "experience")}>
        {!lockedTab && (
          <TabsList className="grid w-full max-w-md grid-cols-2">
            <TabsTrigger value="cab" className="gap-2">
              <Car className="h-4 w-4" />
              Cab Booking
            </TabsTrigger>
            <TabsTrigger value="experience" className="gap-2">
              <Compass className="h-4 w-4" />
              Experience Booking
            </TabsTrigger>
          </TabsList>
        )}

        {/* ── Manual Cab Booking Form ── */}
        <TabsContent value="cab" className="mt-4">
          <Card className="rounded-2xl border-border/50 shadow-sm">
            <CardHeader>
              <CardTitle>New Manual Cab Booking</CardTitle>
              <CardDescription>
                Supports Airport Transfers, Local Hourly Rentals, and Outstation Cabs.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateCabBooking} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Cab Service Type</Label>
                    <Select value={cabServiceType} onValueChange={(v: any) => setCabServiceType(v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="airport_cab">Airport Transfer</SelectItem>
                        <SelectItem value="cab">Local Rental (4hr / 8hr)</SelectItem>
                        <SelectItem value="outstation_cab">Outstation Cab</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Distance (km)</Label>
                    <Input
                      type="number"
                      min={0}
                      value={cabDistance}
                      onChange={(e) => setCabDistance(e.target.value)}
                    />
                  </div>
                </div>

                {/* Vehicle Category Cards */}
                <div className="space-y-2">
                  <Label>Select Vehicle *</Label>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {[
                      { name: "Sedan", pax: "1–4 Pax", tier: "Standard" },
                      { name: "MUV", pax: "5–6 Pax", tier: "Ertiga" },
                      { name: "SUV", pax: "6–7 Pax", tier: "Innova" },
                      { name: "Tempo Traveller", pax: "8–12 Pax", tier: "Group" },
                      { name: "Urbania", pax: "10–17 Pax", tier: "Premium" },
                    ].map((v) => {
                      const active = cabVehicle === v.name;
                      const isPremium = v.tier === "Premium";
                      return (
                        <button
                          key={v.name}
                          type="button"
                          onClick={() => setCabVehicle(v.name)}
                          className={`text-left p-2.5 rounded-xl border transition-all ${
                            active
                              ? "border-[#005445] bg-[#005445]/5 ring-1 ring-[#005445]"
                              : "border-border hover:border-[#005445]/40 bg-background"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold text-foreground">{v.name}</span>
                            {isPremium && (
                              <Badge className="bg-[#005445] text-[#E5F76D] text-[9px] px-1.5 py-0">
                                Premium
                              </Badge>
                            )}
                          </div>
                          <p className="text-[10px] text-muted-foreground mt-0.5">
                            {v.pax} · {v.tier}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2 border-t border-border/50 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#005445]">
                    2. Route &amp; Schedule
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <LocationAutocomplete
                      label="Pickup Location *"
                      value={pickupLocation}
                      restrictToCity={cabServiceType === "outstation_cab" ? "bangalore" : null}
                      showMap={cabServiceType !== "outstation_cab"}
                      placeholder={
                        cabServiceType === "outstation_cab"
                          ? "Search pickup address in Bangalore..."
                          : "Search or pin pickup location..."
                      }
                      onChange={async (loc: LocationData) => {
                        setPickupLocation(loc.address);
                        const nextPickup = { lat: loc.lat, lng: loc.lng };
                        setPickupCoords(nextPickup);
                        if (dropCoords) {
                          try {
                            const res = await getGoogleRouteDistance(nextPickup, dropCoords);
                            if (res?.distanceKm) setCabDistance(String(Math.round(res.distanceKm)));
                          } catch {
                            const meters = haversineDistance(nextPickup, dropCoords);
                            setCabDistance(String(Math.max(1, Math.round(meters / 1000))));
                          }
                        }
                      }}
                    />
                    <LocationAutocomplete
                      label="Drop Location"
                      value={dropLocation}
                      showMap={false}
                      placeholder="Search drop location..."
                      onChange={async (loc: LocationData) => {
                        setDropLocation(loc.address);
                        const nextDrop = { lat: loc.lat, lng: loc.lng };
                        setDropCoords(nextDrop);
                        if (pickupCoords) {
                          try {
                            const res = await getGoogleRouteDistance(pickupCoords, nextDrop);
                            if (res?.distanceKm) setCabDistance(String(Math.round(res.distanceKm)));
                          } catch {
                            const meters = haversineDistance(pickupCoords, nextDrop);
                            setCabDistance(String(Math.max(1, Math.round(meters / 1000))));
                          }
                        }
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div className="space-y-1.5">
                    <Label>Travel Date *</Label>
                    <DatePickerPopover value={cabDate} onChange={setCabDate} placeholder="Select date" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Pickup Time</Label>
                    <TimePickerPopover value={cabTime} onChange={setCabTime} placeholder="Pick time" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Base Cab Fare (₹) *</Label>
                    <Input
                      type="number"
                      min={0}
                      placeholder="1099"
                      value={cabFare}
                      onChange={(e) => setCabFare(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Payment Status</Label>
                    <Select value={cabPaymentStatus} onValueChange={(v: any) => setCabPaymentStatus(v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="completed">Completed (Paid)</SelectItem>
                        <SelectItem value="partial">Partial (Advance)</SelectItem>
                        <SelectItem value="pending">Pending</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Cab Discounts & Offers */}
                <div className="rounded-xl border border-border/70 bg-muted/15 p-4 space-y-3">
                  <Label className="text-sm font-semibold flex items-center gap-2">
                    <Tag className="h-4 w-4 text-[#005445]" />
                    Discounts &amp; Offers
                  </Label>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs text-muted-foreground">Coupon Code</Label>
                      <div className="flex gap-2">
                        <Input
                          placeholder="Enter cab coupon code"
                          value={cabCouponInput}
                          onChange={(e) => setCabCouponInput(e.target.value.toUpperCase())}
                          disabled={!!appliedCabCoupon}
                          className="font-mono"
                        />
                        {appliedCabCoupon ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            onClick={() => {
                              setAppliedCabCoupon(null);
                              setCabCouponInput("");
                            }}
                            title="Remove coupon"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={async () => {
                              const code = cabCouponInput.trim().toUpperCase();
                              if (!code) return toast.error("Enter a coupon code.");
                              const base = Number(cabFare) || 0;
                              const { data } = await supabase
                                .from("host_coupons" as any)
                                .select("code, discount_type, discount_value, discount_percent")
                                .eq("code", code)
                                .eq("is_active", true)
                                .maybeSingle();
                              if (!data) return toast.error("Cab coupon code not found or inactive.");
                              const c: any = data;
                              const disc =
                                c.discount_type === "flat"
                                  ? Math.round(Number(c.discount_value || 0))
                                  : Math.round((base * Number(c.discount_percent ?? c.discount_value ?? 0)) / 100);
                              setAppliedCabCoupon({ code: c.code, discount: disc });
                              toast.success(`Coupon ${c.code} applied!`);
                            }}
                          >
                            Apply
                          </Button>
                        )}
                      </div>
                      {appliedCabCoupon && (
                        <p className="text-xs text-emerald-700 font-medium">
                          Applied {appliedCabCoupon.code}: -₹{appliedCabCoupon.discount.toLocaleString("en-IN")}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs text-muted-foreground">Special / Manual Discount</Label>
                      <div className="grid grid-cols-3 gap-2">
                        <Select value={cabSpecialDiscountType} onValueChange={(v: any) => setCabSpecialDiscountType(v)}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">None</SelectItem>
                            <SelectItem value="flat">Flat (₹)</SelectItem>
                            <SelectItem value="percent">Percent (%)</SelectItem>
                          </SelectContent>
                        </Select>
                        <Input
                          type="number"
                          min={0}
                          disabled={cabSpecialDiscountType === "none"}
                          placeholder={cabSpecialDiscountType === "percent" ? "%" : "₹"}
                          value={cabSpecialDiscountValue}
                          onChange={(e) => setCabSpecialDiscountValue(e.target.value)}
                        />
                        <Input
                          disabled={cabSpecialDiscountType === "none"}
                          placeholder="Reason (e.g. VIP)"
                          value={cabSpecialDiscountReason}
                          onChange={(e) => setCabSpecialDiscountReason(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Transaction Details */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label>Payment Type</Label>
                    <Select value={cabPaymentType} onValueChange={setCabPaymentType}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="advance">Advance</SelectItem>
                        <SelectItem value="token">Token Amount</SelectItem>
                        <SelectItem value="partial">Partial Payment</SelectItem>
                        <SelectItem value="balance">Balance / Remaining</SelectItem>
                        <SelectItem value="full">Full Payment</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Transaction Date</Label>
                    <DatePickerPopover value={cabTransactionDate} onChange={setCabTransactionDate} placeholder="Select date" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Transaction ID / UTR (UPI / Bank)</Label>
                    <Input
                      placeholder="e.g. UTR412345678901"
                      value={cabTransactionId}
                      onChange={(e) => setCabTransactionId(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-border/50">
                  <div className="space-y-1.5">
                    <Label>Customer Name *</Label>
                    <Input
                      placeholder="Full name"
                      value={cabCustomerName}
                      onChange={(e) => setCabCustomerName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Customer Phone *</Label>
                    <Input
                      placeholder="+91 98765 43210"
                      value={cabCustomerPhone}
                      onChange={(e) => setCabCustomerPhone(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Customer Email</Label>
                    <Input
                      type="email"
                      placeholder="guest@example.com"
                      value={cabCustomerEmail}
                      onChange={(e) => setCabCustomerEmail(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Customer State (Optional)</Label>
                    <Input
                      placeholder="e.g. Karnataka"
                      value={cabCustomerState}
                      onChange={(e) => setCabCustomerState(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Customer GSTIN (Optional)</Label>
                    <Input
                      placeholder="15-char GSTIN"
                      value={cabCustomerGstin}
                      onChange={(e) => setCabCustomerGstin(e.target.value.toUpperCase())}
                      maxLength={15}
                      className="uppercase font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Booking Status</Label>
                    <Select value={cabBookingStatus} onValueChange={(v: any) => setCabBookingStatus(v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="confirmed">Confirmed</SelectItem>
                        <SelectItem value="pending">Pending</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Admin / Driver Notes</Label>
                  <Textarea
                    rows={2}
                    placeholder="Pickup instructions, flight number, or walk-in reference..."
                    value={cabNotes}
                    onChange={(e) => setCabNotes(e.target.value)}
                  />
                </div>

                {/* Cab Price Breakdown, GST & Terms */}
                {(() => {
                  const base = Math.max(0, Number(cabFare) || 0);
                  const cDisc = appliedCabCoupon ? Math.min(base, appliedCabCoupon.discount) : 0;
                  const rawSpec = Math.max(0, Number(cabSpecialDiscountValue) || 0);
                  const sDisc =
                    cabSpecialDiscountType === "flat"
                      ? Math.round(rawSpec)
                      : cabSpecialDiscountType === "percent"
                        ? Math.round((Math.max(0, base - cDisc) * Math.min(100, rawSpec)) / 100)
                        : 0;
                  const totDisc = Math.min(base, cDisc + sDisc);
                  const taxable = Math.max(0, base - totDisc);
                  const gstAmt =
                    cabGstEnabled && cabGstPercentage > 0
                      ? cabGstInclusive
                        ? Math.round(((taxable * cabGstPercentage) / (100 + cabGstPercentage)) * 100) / 100
                        : Math.round(((taxable * cabGstPercentage) / 100) * 100) / 100
                      : 0;
                  const finalAmt = Math.round((cabGstInclusive ? taxable : taxable + gstAmt) * 100) / 100;
                  return (
                    <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-3 text-sm">
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="text-muted-foreground">Base Cab Fare ({cabVehicle})</span>
                          <span className="font-medium">₹{base.toLocaleString("en-IN")}</span>
                        </div>
                        {cDisc > 0 && (
                          <div className="flex justify-between text-xs text-emerald-700">
                            <span>Coupon ({appliedCabCoupon?.code})</span>
                            <span>-₹{cDisc.toLocaleString("en-IN")}</span>
                          </div>
                        )}
                        {sDisc > 0 && (
                          <div className="flex justify-between text-xs text-emerald-700">
                            <span>
                              Special Discount{cabSpecialDiscountReason.trim() ? ` (${cabSpecialDiscountReason.trim()})` : ""}
                            </span>
                            <span>-₹{sDisc.toLocaleString("en-IN")}</span>
                          </div>
                        )}
                        {cabGstEnabled && cabGstPercentage > 0 && (
                          <div className="flex justify-between text-xs text-muted-foreground">
                            <span>{cabGstInclusive ? `Includes GST (${cabGstPercentage}%)` : `GST (${cabGstPercentage}%)`}</span>
                            <span>₹{gstAmt.toLocaleString("en-IN")}</span>
                          </div>
                        )}
                        <div className="flex justify-between pt-2 border-t font-bold text-base">
                          <span>Final Fare</span>
                          <span className="text-[#005445]">₹{finalAmt.toLocaleString("en-IN")}</span>
                        </div>
                      </div>
                      <div className="pt-2 border-t text-[11px] text-muted-foreground space-y-1">
                        <p className="font-semibold text-foreground flex items-center gap-1.5">
                          <ShieldCheck className="h-3.5 w-3.5 text-[#005445]" />
                          Applicable Cab Terms
                        </p>
                        <p>• Chauffeur-driven AC cab; driver &amp; vehicle details shared before pickup.</p>
                        <p>• Tolls, state permits, parking, and extra km/waiting charges (if applicable) payable directly as an extra amount as per actuals.</p>
                      </div>
                    </div>
                  );
                })()}

                <div className="flex justify-end pt-2">
                  <Button type="submit" disabled={submittingCab} className="gap-2 rounded-xl px-6">
                    {submittingCab ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlusCircle className="h-4 w-4" />}
                    Create Cab Booking
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Manual Experience Booking Form ── */}
        <TabsContent value="experience" className="mt-4">
          <Card className="rounded-2xl border-border/50 shadow-sm">
            <CardHeader>
              <CardTitle>New Manual Experience Booking</CardTitle>
              <CardDescription>
                Create a confirmed or pending booking for any curated Experience.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateExperienceBooking} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label>Select Experience *</Label>
                    <Select value={selectedExpId} onValueChange={handleSelectExperience}>
                      <SelectTrigger><SelectValue placeholder="Choose an experience..." /></SelectTrigger>
                      <SelectContent>
                        {experiences.map((ex) => (
                          <SelectItem key={ex.id} value={ex.id}>
                            {ex.name} ({ex.destination}) — ₹{Number(ex.adult_price || 0).toLocaleString("en-IN")}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {expVariants.length > 0 && (
                    <div className="space-y-2 sm:col-span-2">
                      <Label>Pricing Option *</Label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                        {expVariants.map((v, idx) => {
                          const eff = Number(v.discounted_price || v.regular_price || 0);
                          const active = idx === selectedVariantIdx;
                          return (
                            <button
                              key={v.id || v.name || idx}
                              type="button"
                              onClick={() => {
                                setSelectedVariantIdx(idx);
                                setManualAmountOverride(false);
                              }}
                              className={`text-left p-3 rounded-xl border transition-all ${
                                active
                                  ? "border-[#005445] bg-[#005445]/5 ring-1 ring-[#005445]"
                                  : "border-border hover:border-[#005445]/40 bg-background"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-semibold text-foreground">{v.name}</span>
                                {v.has_meals && (
                                  <Badge variant="secondary" className="text-[10px]">Meals Incl.</Badge>
                                )}
                              </div>
                              <div className="mt-1 flex items-baseline gap-2">
                                <span className="text-base font-bold text-[#005445]">
                                  ₹{eff.toLocaleString("en-IN")}
                                </span>
                                <span className="text-[11px] text-muted-foreground">/ person</span>
                                {v.discounted_price != null && v.discounted_price < v.regular_price && (
                                  <span className="text-xs text-muted-foreground line-through">
                                    ₹{Number(v.regular_price).toLocaleString("en-IN")}
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label>Departure / Travel Date *</Label>
                    {expDepartures.length > 0 ? (
                      <div className="space-y-2">
                        <Select
                          value={selectedDepartureId}
                          onValueChange={(val) => {
                            setSelectedDepartureId(val);
                            if (val !== "custom") {
                              const dep = expDepartures.find((d) => d.id === val);
                              if (dep) setExpDate(dep.departure_date);
                            }
                          }}
                        >
                          <SelectTrigger><SelectValue placeholder="Select departure" /></SelectTrigger>
                          <SelectContent>
                            {expDepartures.map((d) => {
                              const seatsLeft =
                                d.capacity != null
                                  ? Math.max(0, Number(d.capacity) - Number(d.booked_seats || 0))
                                  : null;
                              const cleanDate = String(d.departure_date || "").slice(0, 10);
                              const labelDate = cleanDate
                                ? new Date(cleanDate + "T00:00:00").toLocaleDateString("en-IN", {
                                    day: "numeric",
                                    month: "short",
                                    year: "numeric",
                                  })
                                : "Unknown Date";
                              return (
                                <SelectItem key={d.id} value={d.id}>
                                  {labelDate}
                                  {seatsLeft !== null ? ` (${seatsLeft} seats left)` : ""}
                                </SelectItem>
                              );
                            })}
                            <SelectItem value="custom">Custom Date...</SelectItem>
                          </SelectContent>
                        </Select>
                        {selectedDepartureId === "custom" && (
                          <DatePickerPopover value={expDate} onChange={setExpDate} placeholder="Select date" />
                        )}
                      </div>
                    ) : (
                      <DatePickerPopover value={expDate} onChange={setExpDate} placeholder="Select date" />
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label>Travellers (Pax) *</Label>
                    <Input
                      type="number"
                      min={1}
                      value={expPax}
                      onChange={(e) => {
                        setExpPax(e.target.value);
                        const pax = Math.max(1, Number(e.target.value) || 1);
                        syncTravellersCount(pax);
                        setManualAmountOverride(false);
                      }}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label>Final Amount (₹) *</Label>
                      {manualAmountOverride && (
                        <button
                          type="button"
                          onClick={() => setManualAmountOverride(false)}
                          className="text-[11px] text-[#005445] underline"
                        >
                          Reset to auto
                        </button>
                      )}
                    </div>
                    <Input
                      type="number"
                      min={0}
                      placeholder="1500"
                      value={expAmount}
                      onChange={(e) => {
                        setManualAmountOverride(true);
                        setExpAmount(e.target.value);
                      }}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Payment Status</Label>
                    <Select value={expPaymentStatus} onValueChange={(v: any) => setExpPaymentStatus(v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="completed">Completed (Paid)</SelectItem>
                        <SelectItem value="partial">Partial (50%)</SelectItem>
                        <SelectItem value="pending">Pending</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Coupon & Special Discounts Section */}
                <div className="rounded-xl border border-border/70 bg-muted/15 p-4 space-y-3">
                  <Label className="text-sm font-semibold flex items-center gap-2">
                    <Tag className="h-4 w-4 text-[#005445]" />
                    Discounts &amp; Offers
                  </Label>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs text-muted-foreground">Coupon Code</Label>
                        <div className="flex gap-2">
                          <Input
                            placeholder="Enter coupon code"
                            value={expCouponInput}
                            onChange={(e) => setExpCouponInput(e.target.value.toUpperCase())}
                            disabled={!!appliedExpCoupon}
                            className="font-mono"
                          />
                          {appliedExpCoupon ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              onClick={() => {
                                setAppliedExpCoupon(null);
                                setExpCouponInput("");
                                setManualAmountOverride(false);
                              }}
                              title="Remove coupon"
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          ) : (
                            <Button type="button" variant="outline" onClick={() => handleApplyExpCoupon()}>
                              Apply
                            </Button>
                          )}
                        </div>
                        {appliedExpCoupon && (
                          <p className="text-xs text-emerald-700 font-medium">
                            Applied {appliedExpCoupon.code}: -₹{expCouponDiscountAmt.toLocaleString("en-IN")}
                          </p>
                        )}
                        {!appliedExpCoupon && expCoupons.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {expCoupons
                              .filter((c) => isCouponEligible(c, selectedExpId, expPaxNum, expBaseSubtotal).eligible)
                              .slice(0, 4)
                              .map((c) => (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() => handleApplyExpCoupon(c.code)}
                                  className="text-[11px] px-2 py-0.5 rounded-full border border-[#005445]/30 bg-emerald-50 text-[#005445] hover:bg-emerald-100 font-medium"
                                >
                                  {c.code}
                                </button>
                              ))}
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs text-muted-foreground">Special / Manual Discount</Label>
                        <div className="grid grid-cols-3 gap-2">
                          <Select
                            value={specialDiscountType}
                            onValueChange={(v: any) => {
                              setSpecialDiscountType(v);
                              setManualAmountOverride(false);
                            }}
                          >
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">None</SelectItem>
                              <SelectItem value="flat">Flat (₹)</SelectItem>
                              <SelectItem value="percent">Percent (%)</SelectItem>
                            </SelectContent>
                          </Select>
                          <Input
                            type="number"
                            min={0}
                            disabled={specialDiscountType === "none"}
                            placeholder={specialDiscountType === "percent" ? "%" : "₹"}
                            value={specialDiscountValue}
                            onChange={(e) => {
                              setSpecialDiscountValue(e.target.value);
                              setManualAmountOverride(false);
                            }}
                          />
                          <Input
                            disabled={specialDiscountType === "none"}
                            placeholder="Reason (e.g. VIP)"
                            value={specialDiscountReason}
                            onChange={(e) => setSpecialDiscountReason(e.target.value)}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label>Payment Type</Label>
                    <Select value={expPaymentType} onValueChange={setExpPaymentType}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="advance">Advance</SelectItem>
                        <SelectItem value="token">Token Amount</SelectItem>
                        <SelectItem value="partial">Partial Payment</SelectItem>
                        <SelectItem value="balance">Balance / Remaining</SelectItem>
                        <SelectItem value="full">Full Payment</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Transaction Date</Label>
                    <DatePickerPopover
                      value={expTransactionDate}
                      onChange={setExpTransactionDate}
                      placeholder="Select date"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Transaction ID / UTR (UPI / Bank)</Label>
                    <Input
                      placeholder="e.g. UTR412345678901"
                      value={expTransactionId}
                      onChange={(e) => setExpTransactionId(e.target.value)}
                    />
                  </div>
                </div>

                {/* Multiple Travellers Section */}
                <div className="space-y-3 pt-2 border-t border-border/50">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-semibold flex items-center gap-2">
                      <Users className="h-4 w-4 text-primary-text" />
                      Travellers ({expTravellers.length})
                    </Label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs gap-1"
                      onClick={() => {
                        const nextCount = expTravellers.length + 1;
                        setExpPax(String(nextCount));
                        syncTravellersCount(nextCount);
                        const found = experiences.find((ex) => ex.id === selectedExpId);
                        if (found) {
                          setExpAmount(String(Math.round(Number(found.adult_price || 0) * nextCount)));
                        }
                      }}
                    >
                      <PlusCircle className="h-3.5 w-3.5" /> Add Traveller
                    </Button>
                  </div>

                  <div className="space-y-3">
                    {expTravellers.map((traveller, idx) => (
                      <div key={idx} className="rounded-xl border border-border/70 bg-muted/20 p-3 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-foreground">
                            {idx === 0 ? "Primary Traveller *" : `Traveller ${idx + 1}`}
                          </span>
                          {idx > 0 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-destructive hover:text-destructive"
                              onClick={() => {
                                const updated = expTravellers.filter((_, i) => i !== idx);
                                setExpTravellers(updated);
                                setExpPax(String(updated.length));
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                          <Input
                            placeholder={idx === 0 ? "Full name *" : "Full name"}
                            value={traveller.name}
                            onChange={(e) => {
                              const next = [...expTravellers];
                              next[idx] = { ...next[idx], name: e.target.value };
                              setExpTravellers(next);
                              if (idx === 0) setExpName(e.target.value);
                            }}
                            required={idx === 0}
                            className="sm:col-span-2"
                          />
                          <Input
                            type="number"
                            min={1}
                            placeholder="Age"
                            value={traveller.age}
                            onChange={(e) => {
                              const next = [...expTravellers];
                              next[idx] = { ...next[idx], age: e.target.value };
                              setExpTravellers(next);
                            }}
                          />
                          <Select
                            value={traveller.gender}
                            onValueChange={(v) => {
                              const next = [...expTravellers];
                              next[idx] = { ...next[idx], gender: v };
                              setExpTravellers(next);
                            }}
                          >
                            <SelectTrigger><SelectValue placeholder="Gender" /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="male">Male</SelectItem>
                              <SelectItem value="female">Female</SelectItem>
                              <SelectItem value="other">Other</SelectItem>
                            </SelectContent>
                          </Select>
                          <Input
                            placeholder="Mobile"
                            value={traveller.mobile}
                            onChange={(e) => {
                              const next = [...expTravellers];
                              next[idx] = { ...next[idx], mobile: e.target.value };
                              setExpTravellers(next);
                              if (idx === 0) setExpPhone(e.target.value);
                            }}
                          />
                          {idx === 0 && (
                            <Input
                              type="email"
                              placeholder="Primary Email"
                              value={traveller.email}
                              onChange={(e) => {
                                const next = [...expTravellers];
                                next[idx] = { ...next[idx], email: e.target.value };
                                setExpTravellers(next);
                                setExpEmail(e.target.value);
                              }}
                              className="sm:col-span-2"
                            />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Booking Status</Label>
                    <Select value={expBookingStatus} onValueChange={(v: any) => setExpBookingStatus(v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="confirmed">Confirmed</SelectItem>
                        <SelectItem value="pending">Pending</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Admin Note</Label>
                    <Input
                      placeholder="Walk-in / WhatsApp / Custom rate note"
                      value={expNote}
                      onChange={(e) => setExpNote(e.target.value)}
                    />
                  </div>
                </div>

                {/* Price Breakdown, GST & Terms */}
                <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-3 text-sm">
                  {selectedExpId ? (
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">
                          {selectedVariant?.name || "Standard"} ({expPaxNum} × ₹{expUnitPrice.toLocaleString("en-IN")})
                        </span>
                        <span className="font-medium">₹{expBaseSubtotal.toLocaleString("en-IN")}</span>
                      </div>
                      {expCouponDiscountAmt > 0 && (
                        <div className="flex justify-between text-xs text-emerald-700">
                          <span>Coupon ({appliedExpCoupon?.code})</span>
                          <span>-₹{expCouponDiscountAmt.toLocaleString("en-IN")}</span>
                        </div>
                      )}
                      {expSpecialDiscountAmt > 0 && (
                        <div className="flex justify-between text-xs text-emerald-700">
                          <span>
                            Special Discount{specialDiscountReason.trim() ? ` (${specialDiscountReason.trim()})` : ""}
                          </span>
                          <span>-₹{expSpecialDiscountAmt.toLocaleString("en-IN")}</span>
                        </div>
                      )}
                      {gstEnabled && gstPercentage > 0 && (
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>{gstInclusive ? `Includes GST (${gstPercentage}%)` : `GST (${gstPercentage}%)`}</span>
                          <span>₹{expGstAmount.toLocaleString("en-IN")}</span>
                        </div>
                      )}
                      <div className="flex justify-between pt-2 border-t font-bold text-base">
                        <span>Final Payable</span>
                        <span className="text-[#005445]">₹{Number(expAmount || 0).toLocaleString("en-IN")}</span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Select an experience above to view pricing options, subtotal, and GST calculation.
                    </p>
                  )}

                    <div className="pt-2 border-t text-[11px] text-muted-foreground space-y-1">
                      <p className="font-semibold text-foreground flex items-center gap-1.5">
                        <ShieldCheck className="h-3.5 w-3.5 text-[#005445]" />
                        Applicable Experience Terms
                      </p>
                      <p>• Free cancellation up to 72 hours before departure; 50% refund between 72–24 hours; no refund within 24 hours.</p>
                      <p>• Travellers must arrive 15 minutes before start time with valid government photo ID.</p>
                    </div>
                  </div>

                <div className="flex justify-end pt-2">
                  <Button type="submit" disabled={submittingExp} className="gap-2 rounded-xl px-6">
                    {submittingExp ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlusCircle className="h-4 w-4" />}
                    Create Experience Booking
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
