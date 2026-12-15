import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import Header from "@/components/Header";
import Marquee from "@/components/Marquee";
import Footer from "@/components/Footer";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Wallet, CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { fetchOrderNumberConfig, formatOrderNumber } from "@/lib/orderNumber";
import { getReferralCode } from "@/lib/referral";

type BookingState = {
  selectedPackages: any[];
  totalTravellers: number;
  grandTotal: number;
  baseAmount?: number;
  packageDiscount?: number;
  groupDiscount?: number;
  groupTierId?: string | null;
  couponCode?: string | null;
  couponDiscount?: number;
  couponWingCredits?: number;
  bookingMode?: "group" | "custom";
  variantName?: string;
  vehicleType?: string;
  travelDate?: string;
  pickupPoint?: string | null;
  departureId?: string | null;
  paymentType?: "full" | "partial";
};

declare global {
  interface Window { Razorpay: any }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) { resolve(true); return; }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload  = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function PackageBookingFlow() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const initialized = useRef(false);

  const [pkg, setPkg] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [step, setStep] = useState(1);
  const [travellers, setTravellers] = useState<{ name: string; age: string; gender: string; email?: string; mobile?: string }[]>([]);
  const [savedTravellers, setSavedTravellers] = useState<{ name: string; age: string; gender: string; email?: string; mobile?: string }[]>([]);
  const [effectiveState, setEffectiveState] = useState<BookingState | null>(null);
  const [confirmedBookingRef, setConfirmedBookingRef] = useState('');

  const [walletBalance, setWalletBalance] = useState(0);
  const [maxRedemptionPercentage, setMaxRedemptionPercentage] = useState(10);
  const [maxRedemptionCap, setMaxRedemptionCap] = useState(0);
  const [minBookingValue, setMinBookingValue] = useState(0);
  const [programEnabled, setProgramEnabled] = useState(true);
  const [useWingCredits, setUseWingCredits] = useState(false);
  const [couponDisablesCredits, setCouponDisablesCredits] = useState(false);
  const [earnedCreditsOnBooking, setEarnedCreditsOnBooking] = useState(0);
  const [gstEnabled, setGstEnabled] = useState(false);
  const [gstPercentage, setGstPercentage] = useState(0);
  const [gstInclusive, setGstInclusive] = useState(true);
  const [isInterState, setIsInterState] = useState(false);

  const selectedPackages = effectiveState?.selectedPackages || [];
  const totalTravellers  = effectiveState?.totalTravellers || 1;
  const grandTotal       = effectiveState?.grandTotal || 0;
  const isPartialPayment = effectiveState?.paymentType === "partial";
  const payNowBase       = isPartialPayment ? Math.round(grandTotal * 0.5) : grandTotal;
  const balanceDueLater  = Math.max(0, grandTotal - payNowBase);

  // Credits: governed by admin wallet_settings (percentage, rupee cap, min booking value)
  const meetsMinBookingValue    = minBookingValue <= 0 || payNowBase >= minBookingValue;
  const cappedRedemptionPct     = Math.min(100, Math.max(0, maxRedemptionPercentage));
  const pctAllowedCredits       = Math.round(payNowBase * (cappedRedemptionPct / 100) * 100) / 100;
  const allowedCredits          = meetsMinBookingValue
    ? (maxRedemptionCap > 0 ? Math.min(pctAllowedCredits, maxRedemptionCap) : pctAllowedCredits)
    : 0;
  const wingCreditsDiscountAmount =
    !couponDisablesCredits && useWingCredits && programEnabled && meetsMinBookingValue
      ? Math.min(walletBalance, allowedCredits)
      : 0;
  // Section 15 CGST Act: Wing Credits & coupon discounts reduce the taxable value before GST
  const taxableValue            = Math.max(payNowBase - wingCreditsDiscountAmount, 0);
  const gstAmount =
    gstEnabled && gstPercentage > 0
      ? gstInclusive
        ? Math.round(((taxableValue * gstPercentage) / (100 + gstPercentage)) * 100) / 100
        : Math.round(((taxableValue * gstPercentage) / 100) * 100) / 100
      : 0;
  const cgstAmount              = Math.floor((gstAmount / 2) * 100) / 100;
  const sgstAmount              = Math.round((gstAmount - cgstAmount) * 100) / 100;
  const finalPayable            = gstInclusive ? taxableValue : Math.round((taxableValue + gstAmount) * 100) / 100;
  const expectedCouponWingCredits = Number(effectiveState?.couponWingCredits || 0);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const init = async () => {
      // 1. Auth check
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        const state = location.state as BookingState | null;
        if (state) {
          localStorage.setItem("pkg_booking_state", JSON.stringify({ packageId: id, ...state, ts: Date.now() }));
        }
        localStorage.setItem("intended_url", `/experiences/${id}/book`);
        navigate("/auth");
        return;
      }

      // 2. Resolve booking state from navigation or post-login localStorage
      let state = location.state as BookingState | null;
      if (!state) {
        const savedRaw = localStorage.getItem("pkg_booking_state");
        if (savedRaw) {
          try {
            const saved = JSON.parse(savedRaw);
            if (saved.packageId === id && Date.now() - saved.ts < 3_600_000) {
              state = {
                selectedPackages: saved.selectedPackages,
                totalTravellers: saved.totalTravellers,
                grandTotal: saved.grandTotal,
                baseAmount: saved.baseAmount,
                packageDiscount: saved.packageDiscount,
                groupDiscount: saved.groupDiscount,
                groupTierId: saved.groupTierId,
                couponCode: saved.couponCode,
                couponDiscount: saved.couponDiscount,
                couponWingCredits: saved.couponWingCredits,
                bookingMode: saved.bookingMode,
                variantName: saved.variantName,
                vehicleType: saved.vehicleType,
                travelDate: saved.travelDate,
                pickupPoint: saved.pickupPoint,
                departureId: saved.departureId,
                paymentType: saved.paymentType,
              };
              localStorage.removeItem("pkg_booking_state");
            }
          } catch { /* ignore */ }
        }
      }

      if (!state) { navigate(`/experiences/${id}`); return; }
      setEffectiveState(state);

      // 3. Auto-fill primary traveller from user profile
      const { data: profile } = await supabase
        .from("profiles").select("full_name, phone").eq("id", user.id).maybeSingle();
      const mobile = profile?.phone?.replace(/^\+91/, "").trim() || "";
      const metaSaved = Array.isArray(user.user_metadata?.saved_travellers)
        ? user.user_metadata.saved_travellers
        : [];
      setSavedTravellers(metaSaved);
      setTravellers([
        { name: profile?.full_name || "", age: "", gender: "", email: user.email || "", mobile },
        ...Array.from({ length: state.totalTravellers - 1 }, () => ({ name: "", age: "", gender: "" }))
      ]);

      fetchPackage();
      fetchWallet(user.id);
    };

    init();
  }, [id]);

  useEffect(() => {
    const code = effectiveState?.couponCode?.trim();
    if (!code) {
      setCouponDisablesCredits(false);
      return;
    }
    let cancelled = false;
    supabase
      .from("coupons" as any)
      .select("disable_wing_credits")
      .eq("code", code.toUpperCase())
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        const disabled = Boolean((data as any)?.disable_wing_credits);
        setCouponDisablesCredits(disabled);
        if (disabled) setUseWingCredits(false);
      });
    return () => {
      cancelled = true;
    };
  }, [effectiveState?.couponCode]);

  const fetchWallet = async (userId: string) => {
    const [walletRes, settingsRes, gstRes] = await Promise.all([
      supabase.from("wallets").select("balance").eq("user_id", userId).maybeSingle(),
      supabase.from("wallet_settings").select("*").maybeSingle(),
      supabase.from("gst_settings" as any).select("*").in("listing_type", ["GLOBAL", "experiences", "package", "experience"]),
    ]);
    if (walletRes.data) setWalletBalance(Number(walletRes.data.balance || 0));
    if (settingsRes.data) {
      const ws: any = settingsRes.data;
      setMaxRedemptionPercentage(Number(ws.max_redemption_percentage ?? 10));
      setMaxRedemptionCap(Number(ws.max_redemption_cap ?? 0));
      setMinBookingValue(Number(ws.min_booking_value ?? 0));
      setProgramEnabled(Boolean(ws.program_enabled ?? true));
    }
    if (gstRes.data && Array.isArray(gstRes.data)) {
      const globalGst = gstRes.data.find((g: any) => g.listing_type === "GLOBAL");
      const typeGst =
        gstRes.data.find((g: any) => g.listing_type === "experiences") ||
        gstRes.data.find((g: any) => g.listing_type === "package") ||
        gstRes.data.find((g: any) => g.listing_type === "experience");
      if (globalGst?.is_enabled && typeGst?.is_enabled) {
        setGstEnabled(true);
        setGstPercentage(Number(typeGst.gst_percentage || 0));
        setGstInclusive(typeGst.gst_inclusive === undefined ? true : Boolean(typeGst.gst_inclusive));
        const supplyMode = (globalGst as any).default_supply_type || "auto";
        setIsInterState(supplyMode === "inter_state");
      } else {
        setGstEnabled(false);
        setGstPercentage(0);
        setIsInterState(false);
      }
    }
  };

  const fetchPackage = async () => {
    if (!id) return;
    const { data } = await supabase.from("tour_packages").select("*").eq("id", id).single();
    setPkg(data);
    setLoading(false);
  };

  const updateTraveller = (index: number, field: string, value: string) => {
    const newT = [...travellers];
    newT[index] = { ...newT[index], [field]: value };
    setTravellers(newT);
  };

  const validateTravellers = (): boolean => {
    for (let i = 0; i < travellers.length; i++) {
      if (!travellers[i].name || !travellers[i].age || !travellers[i].gender) {
        toast.error(`Please complete all fields for Traveller ${i + 1}`);
        return false;
      }
      if (i === 0 && (!travellers[i].email || !travellers[i].mobile)) {
        toast.error("Please provide email and mobile number for Traveller 1");
        return false;
      }
    }
    return true;
  };

  const handlePay = async () => {
    if (!validateTravellers()) return;

    setPaying(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        toast.error("Session expired. Please log in again.");
        localStorage.setItem("intended_url", `/experiences/${id}/book`);
        navigate("/auth");
        return;
      }

      // Check capacity before proceeding
      if (pkg?.max_capacity) {
        const available = pkg.max_capacity - (pkg.booked_seats || 0);
        if (totalTravellers > available) {
          toast.error(`Only ${available} seat(s) available. You requested ${totalTravellers}.`);
          setPaying(false);
          return;
        }
      }

      const orderCfg = await fetchOrderNumberConfig();
      const refId = formatOrderNumber(
        {
          id: `${id}-${Date.now()}`,
          listing_type: "package",
          is_package_booking: true,
          booking_channel: "marketplace",
          created_at: new Date(),
        },
        orderCfg
      );

      // 1. Create booking in 'pending' state — hub_id auto-filled by DB trigger
      const { data: booking, error: bErr } = await supabase
        .from("package_bookings")
        .insert({
          booking_ref:    refId,
          package_id:     id,
          departure_id:   effectiveState?.departureId || null,
          user_id:        userData.user.id,
          total_amount:   grandTotal,
          payment_status: "pending",
          booking_status: "pending",
          booking_details: selectedPackages,
          variant_name:   effectiveState?.variantName || null,
          vehicle_type:   effectiveState?.vehicleType || null,
          travel_date:    effectiveState?.travelDate || null,
          pax_count:      totalTravellers,
          pickup_point:   effectiveState?.pickupPoint || null,
          booking_mode:   effectiveState?.bookingMode || "group",
          group_discount: effectiveState?.groupDiscount || 0,
          group_tier_id:  effectiveState?.groupTierId || null,
          coupon_code:    effectiveState?.couponCode || null,
          coupon_discount: effectiveState?.couponDiscount || 0,
        } as any)
        .select()
        .single();

      if (bErr) throw bErr;
      console.log("[BookingFlow] Pending booking created:", booking.id, "hub_id:", booking.hub_id);

      // 2. Insert travellers (triggers booked_seats counter)
      const tData = travellers.map((t) => ({
        booking_id: booking.id,
        name:   t.name,
        age:    parseInt(t.age),
        gender: t.gender,
        email:  t.email  || null,
        mobile: t.mobile || null,
      }));
      const { error: tErr } = await supabase.from("package_travellers").insert(tData);
      if (tErr) throw tErr;

      // Sync co-travellers to user metadata so they appear in Profile Settings
      try {
        const existingSaved: any[] = Array.isArray(userData.user.user_metadata?.saved_travellers)
          ? userData.user.user_metadata.saved_travellers
          : [];
        const merged = [...existingSaved];
        for (const tr of travellers) {
          if (!tr.name?.trim()) continue;
          const dup = merged.some(
            (m) =>
              m.name?.trim().toLowerCase() === tr.name.trim().toLowerCase() &&
              String(m.age || "") === String(tr.age || "")
          );
          if (!dup) {
            merged.push({
              name: tr.name.trim(),
              age: String(tr.age || ""),
              gender: tr.gender || "",
              email: tr.email || "",
              mobile: tr.mobile || "",
            });
          }
        }
        await supabase.auth.updateUser({ data: { saved_travellers: merged } });
      } catch {
        /* non-fatal */
      }

      const recordCouponRedemption = async () => {
        if (!effectiveState?.couponCode) return;
        try {
          const { data: couponRow } = await supabase
            .from("coupons" as any)
            .select("id")
            .eq("code", effectiveState.couponCode.toUpperCase())
            .maybeSingle();
          if (couponRow?.id) {
            await supabase.from("coupon_redemptions" as any).insert({
              coupon_id: couponRow.id,
              booking_id: booking.id,
              user_id: userData.user.id,
              customer_email: travellers[0]?.email || null,
              customer_phone: travellers[0]?.mobile || null,
              amount: effectiveState.couponDiscount || 0,
            });
          }
        } catch (redemptionErr) {
          console.warn("[BookingFlow] Failed to log coupon redemption:", redemptionErr);
        }
      };

      // 3. Wing-credits-only path (finalPayable = 0)
      if (finalPayable === 0) {
        const { data: freeData, error: freeErr } = await supabase.functions.invoke("verify-package-payment", {
          body: {
            razorpay_order_id:   `order_mock_${Date.now()}`,
            razorpay_payment_id: `pay_mock_${Date.now()}`,
            razorpay_signature:  `sig_mock_${Date.now()}`,
            booking_id:          booking.id,
            used_wing_credits:   wingCreditsDiscountAmount,
            amount_paid:         finalPayable,
            referral_code:       getReferralCode() || undefined,
          },
        });
        if (freeErr) throw new Error(freeErr.message || "Failed to confirm booking");
        await recordCouponRedemption();
        setEarnedCreditsOnBooking(Number(freeData?.wing_credits_earned || 0));
        setConfirmedBookingRef(refId);
        toast.success("Booking confirmed!");
        setStep(3);
        return;
      }

      // 4. Razorpay payment path
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded) {
        toast.error("Payment gateway failed to load. Please try again.");
        // Clean up the pending booking
        await supabase.from("package_bookings").update({ booking_status: "cancelled" }).eq("id", booking.id);
        return;
      }

      const { data: orderData, error: orderErr } = await supabase.functions.invoke("create-razorpay-order", {
        body: {
          amount: finalPayable,
          receipt: refId,
          packageId: id,
          departureId: effectiveState?.departureId || null,
          couponCode: effectiveState?.couponCode || null,
          paxCount: totalTravellers,
          bookingMode: effectiveState?.bookingMode || "group",
          variantName: effectiveState?.variantName || null,
          paymentType: effectiveState?.paymentType || "full",
          usedWingCredits: wingCreditsDiscountAmount,
          userId: userData.user.id,
          customerEmail: travellers[0]?.email || null,
          customerPhone: travellers[0]?.mobile || null,
        },
      });
      if (orderErr || orderData?.error) {
        await supabase.from("package_bookings").update({ booking_status: "cancelled" }).eq("id", booking.id);
        throw new Error(orderData?.error || "Failed to create payment order");
      }

      const rzp = new window.Razorpay({
        key:         import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount:      orderData.amount,
        currency:    orderData.currency,
        name:        "Xplorwing",
        description: `Booking: ${refId}`,
        order_id:    orderData.id,
        prefill: {
          name:    travellers[0]?.name,
          email:   travellers[0]?.email,
          contact: travellers[0]?.mobile,
        },
        theme:    { color: "#0c3b2e" },
        modal: {
          ondismiss: () => {
            toast.error("Payment cancelled. Your booking is saved as pending — you can retry.");
            setPaying(false);
          },
        },
        handler: async (response: any) => {
          console.log("[BookingFlow] Razorpay success:", response.razorpay_payment_id);
          try {
            const { data: verifyData, error: verifyErr } = await supabase.functions.invoke("verify-package-payment", {
              body: {
                razorpay_order_id:   response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature:  response.razorpay_signature,
                booking_id:          booking.id,
                used_wing_credits:   wingCreditsDiscountAmount,
                amount_paid:         finalPayable,
                referral_code:       getReferralCode() || undefined,
              },
            });
            if (verifyErr) throw new Error(verifyErr.message || "Payment verification failed");
            await recordCouponRedemption();
            setEarnedCreditsOnBooking(Number(verifyData?.wing_credits_earned || expectedCouponWingCredits));
            console.log("[BookingFlow] Booking confirmed:", refId);
            setConfirmedBookingRef(refId);
            toast.success("Booking confirmed! Payment received.");
            setStep(3);
          } catch (verifyError: any) {
            toast.error(verifyError.message || "Payment verified but booking update failed. Contact support.");
          } finally {
            setPaying(false);
          }
        },
      });

      rzp.open();
      // Note: setPaying(false) is called inside the handler or ondismiss

    } catch (err: any) {
      console.error("[BookingFlow] Payment flow error:", err);
      toast.error(err.message || "Failed to process payment");
      setPaying(false);
    }
  };

  if (loading && !pkg) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="animate-spin h-8 w-8" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-muted/30">
      <Marquee />
      <Header />

      <div className="container mx-auto px-4 py-6 sm:py-10 max-w-3xl flex-1">
        <h1 className="text-xl sm:text-3xl font-bold mb-5 sm:mb-8 leading-snug">Book: {pkg?.name}</h1>

        <div className="flex gap-2 mb-6 sm:mb-8">
          {[1, 2, 3].map((s) => (
            <div key={s} className={`h-2 flex-1 rounded-full ${s <= step ? "bg-primary" : "bg-muted"}`} />
          ))}
        </div>

        <div className="bg-card p-4 sm:p-6 md:p-8 rounded-2xl border border-border shadow-sm">

          {/* ── STEP 1: Traveller Information ─────────────────────────────── */}
          {step === 1 && (
            <div className="space-y-8">
              <h2 className="text-xl font-bold">Step 1: Traveller Information</h2>
              {travellers.map((t, i) => (
                <div key={i} className="p-4 border border-border rounded-xl space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold text-sm text-muted-foreground uppercase">
                      {i === 0 ? "Traveller 1 (Primary Contact)" : `Traveller ${i + 1}`}
                    </h3>
                    {i > 0 && savedTravellers.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-muted-foreground">Quick fill:</span>
                        {savedTravellers.slice(0, 4).map((sv, sIdx) => (
                          <button
                            key={sIdx}
                            type="button"
                            onClick={() => {
                              const copy = [...travellers];
                              copy[i] = {
                                ...copy[i],
                                name: sv.name || "",
                                age: String(sv.age || ""),
                                gender: sv.gender || "",
                              };
                              setTravellers(copy);
                            }}
                            className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-primary/15 text-primary-text hover:bg-primary/25 transition-colors"
                          >
                            {sv.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {i === 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-4 border-b">
                      <div className="space-y-2">
                        <Label>Email Address <span className="text-red-500">*</span></Label>
                        <Input type="email" value={t.email || ""} onChange={(e) => updateTraveller(i, "email", e.target.value)} placeholder="Enter email" />
                      </div>
                      <div className="space-y-2">
                        <Label>Mobile Number <span className="text-red-500">*</span></Label>
                        <Input type="tel" value={t.mobile || ""} onChange={(e) => updateTraveller(i, "mobile", e.target.value)} placeholder="Enter mobile number" />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label>Full Name <span className="text-red-500">*</span></Label>
                      <Input value={t.name} onChange={(e) => updateTraveller(i, "name", e.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label>Age <span className="text-red-500">*</span></Label>
                      <Input type="number" value={t.age} onChange={(e) => updateTraveller(i, "age", e.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label>Gender <span className="text-red-500">*</span></Label>
                      <Select value={t.gender} onValueChange={(v) => updateTraveller(i, "gender", v)}>
                        <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Male">Male</SelectItem>
                          <SelectItem value="Female">Female</SelectItem>
                          <SelectItem value="Other">Other</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              ))}
              <div className="flex flex-col-reverse sm:flex-row gap-3">
                <Button variant="outline" onClick={() => navigate(`/experiences/${id}`)} className="w-full sm:w-auto">
                  Back to Package
                </Button>
                <Button
                  onClick={() => {
                    const primary = travellers[0];
                    if (!primary?.email?.trim() || !primary?.mobile?.trim()) {
                      toast.error("Please enter primary contact email and mobile number.");
                      return;
                    }
                    for (let idx = 0; idx < travellers.length; idx++) {
                      const tr = travellers[idx];
                      if (!tr.name?.trim() || !tr.age?.toString().trim() || !tr.gender) {
                        toast.error(`Please complete all required details for Traveller ${idx + 1}.`);
                        return;
                      }
                    }
                    setStep(2);
                  }}
                  className="w-full sm:flex-1"
                >
                  Continue to Payment
                </Button>
              </div>
            </div>
          )}

          {/* ── STEP 2: Checkout ──────────────────────────────────────────── */}
          {step === 2 && (
            <div className="space-y-6">
              <h2 className="text-2xl font-bold text-foreground">Checkout Summary</h2>

              {/* Wing Credits */}
              {programEnabled && (
                <div className="border border-[#005445]/15 bg-[#f4f9ef] dark:bg-emerald-950/30 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 mt-4">
                  <div>
                    <p className="font-bold text-[#005445] text-base mb-0.5">Wing Credits</p>
                    <p className="text-sm text-muted-foreground">
                      Available: <strong>₹{walletBalance.toLocaleString("en-IN")}</strong>
                      {couponDisablesCredits
                        ? ""
                        : !meetsMinBookingValue
                          ? ` • Min booking value ₹${minBookingValue.toLocaleString("en-IN")} required to redeem`
                          : walletBalance > 0
                            ? ` • You can use up to ₹${allowedCredits.toLocaleString("en-IN")} (${cappedRedemptionPct}% of booking${maxRedemptionCap > 0 ? `, max ₹${maxRedemptionCap.toLocaleString("en-IN")}` : ""})`
                            : ` • You can use up to ${cappedRedemptionPct}% of this booking${maxRedemptionCap > 0 ? ` (max ₹${maxRedemptionCap.toLocaleString("en-IN")})` : ""}`}
                    </p>
                    {couponDisablesCredits && (
                      <p className="text-xs font-medium text-amber-700 dark:text-amber-300 mt-1">
                        * Wing Credits cannot be redeemed on top of coupon {effectiveState?.couponCode}.
                      </p>
                    )}
                    {expectedCouponWingCredits > 0 && (
                      <p className="text-xs text-emerald-700 font-semibold mt-1">
                        Coupon {effectiveState?.couponCode} will credit +₹{expectedCouponWingCredits.toLocaleString("en-IN")} Wing Credits on confirmation
                      </p>
                    )}
                  </div>
                  {!couponDisablesCredits && walletBalance > 0 && allowedCredits > 0 && meetsMinBookingValue && (
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="checkbox"
                        id="useCredits"
                        checked={useWingCredits}
                        onChange={(e) => setUseWingCredits(e.target.checked)}
                        className="w-5 h-5 rounded border-gray-300 text-[#005445] focus:ring-[#005445]"
                      />
                      <label htmlFor="useCredits" className="font-medium text-sm text-[#005445] cursor-pointer">
                        Apply
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* Capacity warning */}
              {pkg?.max_capacity && (pkg.booked_seats || 0) + totalTravellers > pkg.max_capacity && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700 font-medium">
                  ⚠ Only {Math.max(0, pkg.max_capacity - (pkg.booked_seats || 0))} seat(s) remaining — your selection exceeds availability.
                </div>
              )}

              {/* Receipt */}
              <div className="bg-muted/30 dark:bg-muted/20 rounded-xl p-4 border border-border/60 space-y-3">
                {effectiveState?.baseAmount && effectiveState.baseAmount > grandTotal && (
                  <div className="flex justify-between text-sm text-muted-foreground">
                    <span>Regular Price</span>
                    <span>₹{effectiveState.baseAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                  </div>
                )}
                {Number(effectiveState?.packageDiscount || 0) > 0 && (
                  <div className="flex justify-between text-sm text-emerald-700">
                    <span>Package Discount</span>
                    <span>-₹{Number(effectiveState?.packageDiscount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                  </div>
                )}
                {Number(effectiveState?.groupDiscount || 0) > 0 && (
                  <div className="flex justify-between text-sm text-emerald-700">
                    <span>Group Discount</span>
                    <span>-₹{Number(effectiveState?.groupDiscount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                  </div>
                )}
                {Number(effectiveState?.couponDiscount || 0) > 0 && (
                  <div className="flex justify-between text-sm text-emerald-700">
                    <span>Coupon ({effectiveState?.couponCode})</span>
                    <span>-₹{Number(effectiveState?.couponDiscount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#4a6b5d]">
                  <span>Booking Amount (After Discounts)</span>
                  <span className="font-semibold text-foreground">₹{grandTotal.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                </div>
                {isPartialPayment && (
                  <>
                    <div className="flex justify-between text-amber-700 text-sm">
                      <span>50% Partial Payment (Due Now)</span>
                      <span className="font-semibold">₹{payNowBase.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                    </div>
                    <div className="flex justify-between text-muted-foreground text-xs">
                      <span>Remaining 50% (Due before departure)</span>
                      <span>₹{balanceDueLater.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                    </div>
                  </>
                )}
                {useWingCredits && wingCreditsDiscountAmount > 0 && (
                  <div className="flex justify-between text-[#115f10]">
                    <span>Wing Credits Used (Discount)</span>
                    <span className="font-semibold">-₹{wingCreditsDiscountAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                  </div>
                )}
                {gstEnabled && gstPercentage > 0 && (
                  <div className="space-y-1 text-xs sm:text-sm text-muted-foreground">
                    <div className="flex justify-between">
                      <span>{gstInclusive ? `Includes GST (${gstPercentage}%)` : `GST (${gstPercentage}% on ₹${taxableValue.toLocaleString("en-IN", { minimumFractionDigits: 2 })})`}</span>
                      <span className="font-medium text-foreground">₹{gstAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                    </div>
                    {isInterState ? (
                      <div className="flex justify-between text-[11px] pl-2">
                        <span>IGST ({gstPercentage}%)</span>
                        <span>₹{gstAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                      </div>
                    ) : (
                      <>
                        <div className="flex justify-between text-[11px] pl-2">
                          <span>CGST ({gstPercentage / 2}%)</span>
                          <span>₹{cgstAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                        </div>
                        <div className="flex justify-between text-[11px] pl-2">
                          <span>SGST ({gstPercentage / 2}%)</span>
                          <span>₹{sgstAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                        </div>
                      </>
                    )}
                  </div>
                )}
                <div className="border-t border-gray-200 my-2" />
                <div className="flex justify-between items-center text-[#0c3b2e] pt-2">
                  <span className="font-bold">Amount to Pay</span>
                  <span className="text-2xl font-bold">₹{finalPayable.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
                <Button variant="outline" onClick={() => setStep(1)} disabled={paying} className="w-full sm:w-auto h-11 sm:h-14">
                  Back
                </Button>
                <Button
                  onClick={handlePay}
                  disabled={paying}
                  className="w-full sm:flex-1 h-12 sm:h-14 text-base sm:text-lg font-bold bg-[#c1d06e] hover:bg-[#a8b85b] text-[#0c3b2e] rounded-xl shadow-md"
                >
                  {paying
                    ? <><Loader2 className="h-5 w-5 mr-2 animate-spin" /> Processing…</>
                    : finalPayable === 0
                      ? <><Wallet className="h-5 w-5 mr-2" /> Confirm Booking (Wing Credits)</>
                      : <><CreditCard className="h-5 w-5 mr-2" /> Pay ₹{finalPayable.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</>
                  }
                </Button>
              </div>

              <p className="text-xs text-center text-muted-foreground">
                Payments are secured by Razorpay.
              </p>
            </div>
          )}

          {/* ── STEP 3: Confirmation ─────────────────────────────────────── */}
          {step === 3 && (
            <div className="text-center py-6 sm:py-10 space-y-5 sm:space-y-6">
              <div className="h-16 w-16 sm:h-20 sm:w-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto">
                <svg className="h-8 w-8 sm:h-10 sm:w-10" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold">Booking Confirmed!</h2>
              {confirmedBookingRef && (
                <p className="text-xs sm:text-sm font-mono bg-muted rounded-lg px-3.5 py-2 inline-block break-all">
                  Ref: {confirmedBookingRef}
                </p>
              )}
              <p className="text-muted-foreground text-sm sm:text-base max-w-md mx-auto">
                Your booking for <strong>{pkg?.name}</strong> has been confirmed. You can view your itinerary and booking details in your profile.
              </p>
              {earnedCreditsOnBooking > 0 && (
                <div className="inline-flex items-center gap-2 rounded-full bg-[#E5F76D]/40 border border-[#005445]/15 px-4 py-2 text-xs sm:text-sm font-bold text-[#005445]">
                  🎉 You earned +₹{earnedCreditsOnBooking.toLocaleString("en-IN")} Wing Credits!
                </div>
              )}
              <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
                <Button onClick={() => navigate("/profile/bookings")} className="w-full sm:w-auto">
                  View My Bookings
                </Button>
                <Button variant="outline" onClick={() => navigate("/experiences")} className="w-full sm:w-auto">
                  Explore More Packages
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
      <Footer />
    </div>
  );
}
