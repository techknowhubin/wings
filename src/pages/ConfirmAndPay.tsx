import { FormEvent, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { addDays, differenceInCalendarDays, format } from "date-fns";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Marquee from "@/components/Marquee";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { initiateRazorpayPayment } from "@/lib/razorpay";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  CalendarDays,
  Clock,
  CreditCard,
  Edit3,
  Info,
  MapPin,
  Plus,
  Receipt,
  ShieldCheck,
  Trash2,
  UserPlus,
  UserRound,
  Users,
  X,
  Wallet,
  Ticket,
} from "lucide-react";
import type { BookingDetails } from "@/types/booking";
import type { CouponOffer } from "@/lib/discounts";
import { getReferralCode, clearReferral } from "@/lib/referral";

import { createNotification } from "@/lib/supabase-helpers";
import LocationAutocomplete, { LocationData } from "@/components/LocationAutocomplete";
import { DatePickerPopover } from "@/components/ui/date-picker";
import { CabTimeSlotPicker } from "@/components/ui/cab-time-picker";
import {
  DEFAULT_CAB_TIMING_SETTINGS,
  getFilteredCabTimeSlots,
  getMinCabBookingDate,
  type CabTimingSettings,
} from "@/lib/cabTiming";
import {
  calculateCabPlatformFee,
  calculateOutstationFare,
  DEFAULT_CAB_FARE_SETTINGS,
  fetchCabFareSettings,
  type CabFareSettings,
  type OutstationCabCategory,
} from "@/lib/olaMaps";
import {
  DEFAULT_ORDER_NUMBER_CONFIG,
  OrderNumberConfig,
  formatOrderNumber,
  mergeOrderNumberConfig,
} from "@/lib/orderNumber";
import {
  fetchUserStartupEligibleCoupons,
  type ExistingOfferCouponItem,
} from "@/lib/startupCommunity";

type ConfirmAndPayState = {
  booking?: BookingDetails;
  existingFailedBookingId?: string;
};

interface HostedCoupon extends CouponOffer {
  id: string;
  startsAt?: string | null;
  endsAt?: string | null;
  usageLimit?: number | null;
  usedCount?: number;
  oneTimePerUser?: boolean;
  assignments?: any[];
}

interface ExtraGuest {
  name: string;
  phone: string;
  email: string;
  age: string;
  id_proof: string;
}

const emptyGuest = (): ExtraGuest => ({ name: "", phone: "", email: "", age: "", id_proof: "" });

const ConfirmAndPay = () => {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { state } = useLocation();

  const [booking, setBooking] = useState<BookingDetails | null>(() => {
    if (state?.booking) {
      // Fresh booking from navigation — clear any stale localStorage cache
      localStorage.removeItem("pending_booking");
      return state.booking;
    }
    const saved = localStorage.getItem("pending_booking");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // support both new format with timestamp and old format
        return parsed.booking || parsed;
      } catch {
        return null;
      }
    }
    return null;
  });

  useEffect(() => {
    if (state?.booking) {
      localStorage.removeItem("pending_booking");
      setBooking(state.booking);
    }
  }, [state]);

  useEffect(() => {
    if (!authLoading && !user) {
      if (booking) {
        localStorage.setItem("pending_booking", JSON.stringify({ booking, timestamp: Date.now() }));
      }
      toast.info("Please sign up or sign in to complete your booking.");
      navigate("/auth");
    }
  }, [user, authLoading, navigate, booking]);

  // Primary guest details
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [pickupAddress, setPickupAddress] = useState(booking?.cabDetails?.pickup_location || "");
  const [pickupCoords, setPickupCoords] = useState<{ lat: number; lng: number } | null>(() => {
    if (booking?.cabDetails?.pickup_latitude && booking?.cabDetails?.pickup_longitude) {
      return {
        lat: Number(booking.cabDetails.pickup_latitude),
        lng: Number(booking.cabDetails.pickup_longitude),
      };
    }
    return null;
  });
  const [pickupPlaceId, setPickupPlaceId] = useState<string>(() => {
    return booking?.cabDetails?.pickup_place_id || "";
  });

  // Keep coords and place ID in sync if booking updates
  useEffect(() => {
    if (booking?.cabDetails) {
      if (booking.cabDetails.pickup_location) {
        setPickupAddress(booking.cabDetails.pickup_location);
      }
      if (booking.cabDetails.pickup_latitude && booking.cabDetails.pickup_longitude) {
        setPickupCoords({
          lat: Number(booking.cabDetails.pickup_latitude),
          lng: Number(booking.cabDetails.pickup_longitude),
        });
      }
      if (booking.cabDetails.pickup_place_id) {
        setPickupPlaceId(booking.cabDetails.pickup_place_id);
      }
    }
  }, [booking]);

  // Additional guests
  const [extraGuests, setExtraGuests] = useState<ExtraGuest[]>([]);
  const [showAddGuest, setShowAddGuest] = useState(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [hasAcceptedPolicies, setHasAcceptedPolicies] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<HostedCoupon | null>(null);
  const [globalCoupons, setGlobalCoupons] = useState<HostedCoupon[]>([]);
  const [startupMemberCoupons, setStartupMemberCoupons] = useState<ExistingOfferCouponItem[]>([]);
  const [bookingFeeRate, setBookingFeeRate] = useState(10);


  // Wing Credits
  const [walletBalance, setWalletBalance] = useState(0);
  const [maxRedemptionPercentage, setMaxRedemptionPercentage] = useState(10);
  const [maxRedemptionCap, setMaxRedemptionCap] = useState(0);
  const [minBookingValue, setMinBookingValue] = useState(0);
  const [programEnabled, setProgramEnabled] = useState(true);
  const [useWingCredits, setUseWingCredits] = useState(false);

  // GST Settings
  const [gstPercentage, setGstPercentage] = useState(0);
  const [gstEnabled, setGstEnabled] = useState(false);
  const [gstInclusive, setGstInclusive] = useState(false);
  const [isInterState, setIsInterState] = useState(false);
  const [orderNumberConfig, setOrderNumberConfig] = useState<OrderNumberConfig>(
    DEFAULT_ORDER_NUMBER_CONFIG
  );

  // Editable Cab Trip Details (Outstation Cabs & Cab Packages)
  const [editingTripDetails, setEditingTripDetails] = useState(false);
  const [cabTimingSettings, setCabTimingSettings] = useState<CabTimingSettings>(
    DEFAULT_CAB_TIMING_SETTINGS
  );
  const [cabFareSettings, setCabFareSettings] = useState<CabFareSettings>(
    DEFAULT_CAB_FARE_SETTINGS
  );

  const isCabPackageBooking = Boolean(
    booking?.cabDetails &&
      ((booking.cabDetails as any).package_id ||
        booking.cabDetails.booking_source === "cab_package")
  );
  const isOutstationCabBooking = Boolean(
    booking?.cabDetails &&
      (booking.listingType === "outstation_cab" ||
        booking.listingType === "outstation" ||
        booking.cabDetails.booking_source === "outstation_cab" ||
        (booking.cabDetails.booking_source !== "local_cab" &&
          booking.cabDetails.booking_source !== "airport_cab" &&
          booking.listingTitle?.toLowerCase().includes("outstation")))
  );
  const canEditCabTripDetails = isCabPackageBooking || isOutstationCabBooking;

  useEffect(() => {
    if (!booking?.cabDetails) return;
    let active = true;
    (async () => {
      try {
        const [{ data: ps }, loadedFare] = await Promise.all([
          supabase
            .from("platform_settings" as any)
            .select(
              "same_day_restrictions_enabled, min_advance_hours, available_time_slots, blocked_time_slots"
            )
            .order("updated_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
          fetchCabFareSettings(),
        ]);
        if (!active) return;
        if (ps) {
          const p: any = ps;
          setCabTimingSettings({
            same_day_restrictions_enabled: p.same_day_restrictions_enabled !== false,
            min_advance_hours: Number(p.min_advance_hours ?? 1),
            available_time_slots: Array.isArray(p.available_time_slots)
              ? p.available_time_slots
              : [],
            blocked_time_slots: Array.isArray(p.blocked_time_slots)
              ? p.blocked_time_slots
              : [],
          });
        }
        setCabFareSettings(loadedFare);
      } catch (err) {
        console.warn("[ConfirmAndPay] Failed to load cab timing/fare settings:", err);
      }
    })();
    return () => {
      active = false;
    };
  }, [Boolean(booking?.cabDetails)]);

  const effectiveCabTiming = useMemo<CabTimingSettings>(() => {
    if (isCabPackageBooking) {
      return {
        ...cabTimingSettings,
        same_day_restrictions_enabled: true,
        min_advance_hours: Math.max(15, cabTimingSettings.min_advance_hours ?? 15),
      };
    }
    return cabTimingSettings;
  }, [cabTimingSettings, isCabPackageBooking]);

  const minCabBookingDate = useMemo(
    () => getMinCabBookingDate(effectiveCabTiming),
    [effectiveCabTiming]
  );

  const cabTravelDateStr = useMemo(() => {
    const raw = booking?.cabDetails?.travel_date || booking?.startDate;
    if (!raw) return minCabBookingDate;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    try {
      return format(new Date(raw), "yyyy-MM-dd");
    } catch {
      return minCabBookingDate;
    }
  }, [booking?.cabDetails?.travel_date, booking?.startDate, minCabBookingDate]);

  const isCabRoundTrip = useMemo(() => {
    if (!booking?.cabDetails) return false;
    if (booking.cabDetails.return_date) return true;
    if (isCabPackageBooking) return Boolean((booking.cabDetails as any).return_to_pickup ?? true);
    const titleLower = booking.listingTitle?.toLowerCase() || "";
    return titleLower.includes("round trip") || titleLower.includes("round_trip");
  }, [booking?.cabDetails, booking?.listingTitle, isCabPackageBooking]);

  const cabTotalDistanceKm = Number(booking?.cabDetails?.distance_km || 0);
  const minRequiredCabDays = useMemo(() => {
    if (!isCabRoundTrip || cabTotalDistanceKm <= 0) return 1;
    return Math.max(1, Math.ceil(cabTotalDistanceKm / 400));
  }, [isCabRoundTrip, cabTotalDistanceKm]);

  const cabReturnDateStr = useMemo(() => {
    const raw = booking?.cabDetails?.return_date || booking?.endDate;
    const minRet = format(
      addDays(new Date(cabTravelDateStr + "T00:00:00"), Math.max(0, minRequiredCabDays - 1)),
      "yyyy-MM-dd"
    );
    if (!raw) return minRet;
    let formatted = minRet;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) formatted = raw;
    else {
      try {
        formatted = format(new Date(raw), "yyyy-MM-dd");
      } catch {
        formatted = minRet;
      }
    }
    return formatted < minRet ? minRet : formatted;
  }, [booking?.cabDetails?.return_date, booking?.endDate, cabTravelDateStr, minRequiredCabDays]);

  const cabPickupTimeSlots = useMemo(
    () => getFilteredCabTimeSlots(cabTravelDateStr, effectiveCabTiming),
    [cabTravelDateStr, effectiveCabTiming]
  );

  const updateCabTripDetails = (patch: {
    travelDate?: string;
    returnDate?: string;
    pickupTime?: string;
    travellers?: number;
  }) => {
    setBooking((prev) => {
      if (!prev || !prev.cabDetails) return prev;
      const nextTravel = patch.travelDate ?? cabTravelDateStr;
      const minRet = format(
        addDays(new Date(nextTravel + "T00:00:00"), Math.max(0, minRequiredCabDays - 1)),
        "yyyy-MM-dd"
      );
      let nextReturn = patch.returnDate ?? cabReturnDateStr;
      if (nextReturn < minRet) nextReturn = minRet;

      const nextTime = patch.pickupTime ?? (prev.cabDetails.pickup_time || "08:00");
      const nextTravellers =
        patch.travellers != null
          ? Math.max(1, Math.min(20, patch.travellers))
          : Number((prev.cabDetails as any).travellers || 1);

      const nextDays = isCabRoundTrip
        ? Math.max(
            minRequiredCabDays,
            differenceInCalendarDays(
              new Date(nextReturn + "T00:00:00"),
              new Date(nextTravel + "T00:00:00")
            ) + 1
          )
        : 1;

      let nextSubtotal = prev.subtotal;
      let nextServiceFee = prev.serviceFee;
      let nextTotal = prev.total;

      // Live recalculate fare for standard Outstation Cabs when days/dates/time change
      if (!isCabPackageBooking && isOutstationCabBooking && Number(prev.cabDetails.distance_km) > 0) {
        const oneWayKm = isCabRoundTrip
          ? Math.round(Number(prev.cabDetails.distance_km) / 2)
          : Number(prev.cabDetails.distance_km);
        const rawCat = String(prev.cabDetails.cab_type || "Sedan");
        const category: OutstationCabCategory =
          rawCat === "MUV" || rawCat === "SUV" || rawCat === "Tempo Traveller" || rawCat === "Urbania"
            ? rawCat
            : "Sedan";
        const breakdown = calculateOutstationFare({
          oneWayDistanceKm: Math.max(1, oneWayKm),
          tripType: isCabRoundTrip ? "round_trip" : "one_way",
          days: nextDays,
          pickupTime: nextTime,
          travelDate: nextTravel,
          returnDate: isCabRoundTrip ? nextReturn : undefined,
          category,
          settings: cabFareSettings,
        });
        nextSubtotal = breakdown.totalFare;
        nextServiceFee = calculateCabPlatformFee(breakdown.totalFare, cabFareSettings, "outstation");
        nextTotal = nextSubtotal + nextServiceFee;
      }

      const nextUnitLabel = isCabPackageBooking
        ? `${nextDays} Day${nextDays > 1 ? "s" : ""}${nextDays > 1 ? ` / ${nextDays - 1} Night${nextDays - 1 > 1 ? "s" : ""}` : ""}`
        : isCabRoundTrip
        ? `${nextDays} Day${nextDays > 1 ? "s" : ""} Round Trip`
        : prev.unitLabel;

      return {
        ...prev,
        startDate: new Date(nextTravel + "T00:00:00").toISOString(),
        endDate: new Date((isCabRoundTrip ? nextReturn : nextTravel) + "T00:00:00").toISOString(),
        unitLabel: nextUnitLabel,
        subtotal: nextSubtotal,
        serviceFee: nextServiceFee,
        total: nextTotal,
        cabDetails: {
          ...prev.cabDetails,
          travel_date: nextTravel,
          return_date: isCabRoundTrip ? nextReturn : undefined,
          pickup_time: nextTime,
          fare_amount: nextTotal,
          platform_fee: nextServiceFee,
          ...( { days: nextDays, travellers: nextTravellers } as any ),
        },
      };
    });
  };

  useEffect(() => {
    async function fetchPlatformCommissionAndWallet() {
      if (!booking) return;
      let { data, error } = await supabase
        .from('platform_settings' as any)
        .select('marketplace_commission_pct, linkinbio_commission_pct, outstation_booking_fee_pct')
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) {
        const fallback = await supabase
          .from('platform_settings')
          .select('marketplace_commission_pct, linkinbio_commission_pct')
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        data = fallback.data as any;
        error = fallback.error;
      }
      if (!error && data) {
        const d: any = data;
        const isOutstationBooking =
          booking.listingType === "outstation_cab" ||
          booking.listingType === "outstation" ||
          booking.cabDetails?.booking_source === "outstation_cab" ||
          (Boolean(booking.cabDetails) &&
            booking.cabDetails?.booking_source !== "local_cab" &&
            booking.cabDetails?.booking_source !== "airport_cab" &&
            booking.listingTitle?.toLowerCase().includes("outstation"));
        if (isOutstationBooking && d.outstation_booking_fee_pct != null) {
          setBookingFeeRate(Number(d.outstation_booking_fee_pct));
        } else if (booking.bookingChannel === 'link-in-bio' && d.linkinbio_commission_pct) {
          setBookingFeeRate(Number(d.linkinbio_commission_pct));
        } else if (d.marketplace_commission_pct) {
          setBookingFeeRate(Number(d.marketplace_commission_pct));
        }
      }

      if (user) {
        const [walletRes, settingsRes, startupRes] = await Promise.all([
          supabase.from('wallets').select('balance').eq('user_id', user.id).maybeSingle(),
          supabase.from('wallet_settings').select('max_redemption_percentage, max_redemption_cap, min_booking_value, program_enabled').maybeSingle(),
          fetchUserStartupEligibleCoupons(user.id),
        ]);
        if (walletRes.data) setWalletBalance(Number(walletRes.data.balance || 0));
        if (settingsRes.data) {
          const ws: any = settingsRes.data;
          setMaxRedemptionPercentage(Number(ws.max_redemption_percentage ?? 10));
          setMaxRedemptionCap(Number(ws.max_redemption_cap ?? 0));
          setMinBookingValue(Number(ws.min_booking_value ?? 0));
          setProgramEnabled(Boolean(ws.program_enabled ?? true));
        }
        if (startupRes?.coupons?.length) {
          setStartupMemberCoupons(startupRes.coupons);
        }
      }

      // Fetch GST Settings
      let rawType = "stays";
      if (booking.listingType === "stay") {
        if (booking.listingCouponType === "hotels") rawType = "hotels";
        else if (booking.listingCouponType === "resorts") rawType = "resorts";
        else rawType = "stays";
      } else if (booking.listingType === "experience") {
        rawType = "experiences";
      } else if (booking.listingType === "vehicle") {
        rawType = booking.listingCouponType === "bikes" ? "bikes" : "cars";
      } else if (booking.listingType === "outstation_cab") {
        rawType = "outstation_cabs";
      } else if (booking.listingType === "airport_cab") {
        rawType = "airport_cabs";
      } else if (booking.listingType === "tour_package") {
        rawType = "experiences";
      }

      console.log("[GST] Booking listingType:", booking.listingType, "| listingCouponType:", booking.listingCouponType, "| Resolved rawType:", rawType);

      try {
        const { data: gstData, error: gstError } = await supabase
          .from('gst_settings' as any)
          .select('*')
          .in('listing_type', ['GLOBAL', rawType]);

        console.log("[GST] Query result:", { gstData, gstError });

        if (gstError) {
          console.error("[GST] Supabase query error:", gstError);
        }

        if (gstData && Array.isArray(gstData) && gstData.length > 0) {
          const globalSetting = gstData.find((s: any) => s.listing_type === 'GLOBAL');
          const typeSetting = gstData.find((s: any) => s.listing_type === rawType);

          if ((globalSetting as any)?.order_number_config) {
            setOrderNumberConfig(mergeOrderNumberConfig((globalSetting as any).order_number_config));
          }

          console.log("[GST] Global setting:", globalSetting, "| Type setting:", typeSetting);

          if (globalSetting?.is_enabled && typeSetting?.is_enabled) {
            const pct = Number(typeSetting.gst_percentage);
            setGstEnabled(true);
            setGstPercentage(pct);
            setGstInclusive(Boolean((typeSetting as any).gst_inclusive));
            const supplyMode = (globalSetting as any).default_supply_type || "auto";
            setIsInterState(supplyMode === "inter_state");
            console.log("[GST] ✅ Enabled with", pct, "% for", rawType);
          } else {
            setGstEnabled(false);
            setGstPercentage(0);
            setGstInclusive(false);
            setIsInterState(false);
            console.log("[GST] ❌ Disabled. Global enabled:", globalSetting?.is_enabled, "| Type enabled:", typeSetting?.is_enabled);
          }
        } else {
          setGstEnabled(false);
          setGstPercentage(0);
          setGstInclusive(false);
          console.log("[GST] ⚠️ No data returned for rawType:", rawType);
        }
      } catch (gstFetchError) {
        console.error("[GST] Fetch failed:", gstFetchError);
        setGstEnabled(false);
        setGstPercentage(0);
      }

    }
    fetchPlatformCommissionAndWallet();
  }, [booking?.bookingChannel, user, booking]);

  useEffect(() => {
    const prefillFromProfile = async () => {
      if (!user) return;
      try {
        const { data: profile } = await supabase
          .from("profiles")
          .select("full_name, phone")
          .eq("id", user.id)
          .maybeSingle();

        if (profile) {
          setName(prev => prev || profile.full_name || "");
          setPhone(prev => prev || profile.phone || user.phone || "");
        }
      } catch {
        // ignore
      }
      setEmail(prev => prev || user.email || "");
    };
    void prefillFromProfile();
  }, [user]);

  const handleSameAsLogin = async () => {
    if (!user) {
      toast.error("Please login first to use this feature.");
      return;
    }
    try {
      const { data: profile, error } = await supabase
        .from("profiles")
        .select("full_name, phone")
        .eq("id", user.id)
        .maybeSingle();

      if (error) throw error;

      setName(profile?.full_name || "");
      setPhone(profile?.phone || user.phone || "");
      setEmail(user.email || "");
      toast.success("Details filled from your profile.");
    } catch {
      setName("");
      setPhone(user.phone || "");
      setEmail(user.email || "");
      toast.success("Details filled from login session.");
    }
  };

  // Extra guest helpers
  const addExtraGuest = () => setExtraGuests(prev => [...prev, emptyGuest()]);
  const removeExtraGuest = (i: number) => setExtraGuests(prev => prev.filter((_, idx) => idx !== i));
  const updateExtraGuest = (i: number, field: keyof ExtraGuest, value: string) =>
    setExtraGuests(prev => prev.map((g, idx) => idx === i ? { ...g, [field]: value } : g));

  useEffect(() => {
    const fetchCoupons = async () => {
      if (!booking?.hostId) return;
      // Query 1: New multi-user assignments
      const { data: data1 } = await supabase
        .from("host_coupons" as any)
        .select(
          "id,code,discount_type,discount_value,discount_percent,is_enabled,listing_id,starts_at,ends_at,expires_at,usage_limit,used_count,one_time_per_user,listing_types,target_user_id,target_email,target_phone,is_platform_offer, assignments!inner(user_id)"
        )
        .eq("assignments.user_id", user?.id)
        .eq("is_active", true);

      // Query 2: Legacy single-user assignments
      const { data: data2 } = await supabase
        .from("host_coupons" as any)
        .select(
          "id,code,discount_type,discount_value,discount_percent,is_enabled,listing_id,starts_at,ends_at,expires_at,usage_limit,used_count,one_time_per_user,listing_types,target_user_id,target_email,target_phone,is_platform_offer"
        )
        .or(`target_user_id.eq.${user?.id},target_email.eq.${user?.email},target_phone.eq.${user?.phone}`)
        .eq("is_active", true);

      // Merge and deduplicate
      const combinedData = [...(data1 || []), ...(data2 || [])];
      const uniqueDataMap = new Map();
      combinedData.forEach(c => uniqueDataMap.set(c.id, c));
      const finalData = Array.from(uniqueDataMap.values());

      const filtered = finalData.filter((item: any) => {
        if (!item.is_enabled && !item.is_active) return false;
        if (booking.listingCouponType && Array.isArray(item.listing_types) && item.listing_types.length > 0) {
          if (!item.listing_types.includes(booking.listingCouponType)) return false;
        }
        if (item.listing_id && item.listing_id !== booking.listingId) return false;
        return true;
      });
      setGlobalCoupons(
        filtered.map((item: any) => {
          const isFlat = item.discount_type === "flat";
          const discountType: "percent" | "flat" = isFlat ? "flat" : "percent";
          const value = isFlat
            ? Number(item.discount_value ?? 0)
            : Number(item.discount_percent ?? item.discount_value ?? 0);
          return {
            id: String(item.id),
            code: String(item.code ?? "").toUpperCase(),
            type: discountType,
            value,
            startsAt: item.starts_at ?? null,
            endsAt: item.expires_at ?? item.ends_at ?? null,
            usageLimit: item.usage_limit ?? null,
            usedCount: Number(item.used_count ?? 0),
            oneTimePerUser: Boolean(item.one_time_per_user),
            listingId: item.listing_id ?? null,
            targetUserId: item.target_user_id ?? null,
            targetEmail: item.target_email ?? null,
            targetPhone: item.target_phone ?? null,
            assignments: item.assignments ?? [],
          };
        })
      );
      
      console.log("=== VIP COUPONS DEBUG ===");
      console.log("Logged In User ID:", user?.id);
      console.log("Coupons Returned (Assignments Query):", data1);
      console.log("Coupons Returned (Legacy Query):", data2);
      console.log("Filtered Final Coupons:", filtered);
      console.log("=========================");
    };
    void fetchCoupons();
  }, [booking]);



  const stayDates = useMemo(() => {
    if (!booking) return "";
    const start = format(new Date(booking.startDate), "MMM dd, yyyy");
    const end = format(new Date(booking.endDate), "MMM dd, yyyy");
    return `${start} - ${end}`;
  }, [booking]);

  const cancellationPolicy = useMemo(() => {
    if (!booking) return [];
    if (booking.listingType === "stay") {
      return [
        "Free cancellation within 24 hours of booking confirmation.",
        "For cancellations made up to 7 days before check-in, 90% of the paid amount is refunded.",
        "For cancellations within 7 days of check-in, one night charge and platform fee are non-refundable.",
        "No-show bookings are treated as completed and are not eligible for refunds.",
      ];
    }
    if (booking.cabDetails) {
      const isLocalOrAirportCab =
        booking.cabDetails.booking_source === "local_cab" ||
        booking.cabDetails.booking_source === "airport_cab";
      return [
        "Free cancellation up to 24 hours before the scheduled pickup time.",
        isLocalOrAirportCab
          ? "For cancellations within 24 hours of pickup, a 25% cancellation charge applies (75% refunded to original payment method)."
          : "For cancellations within 24 hours of pickup, the advance booking fee is non-refundable.",
        "Driver details and cab information will be shared prior to pickup.",
        "No-shows or cancellations after driver dispatch are not eligible for refunds.",
      ];
    }
    if (booking.listingType === "vehicle") {
      return [
        "Free cancellation up to 48 hours before pickup.",
        "For cancellations within 48 hours, one day rental amount is charged as cancellation fee.",
        "Security deposit refunds (if collected) are processed within 5-7 business days.",
        "Late pickup beyond 2 hours may lead to automatic cancellation based on host availability.",
      ];
    }
    return [
      "Free cancellation up to 72 hours before the experience start time.",
      "For cancellations between 72 and 24 hours, 50% refund is applicable.",
      "No refunds are provided for same-day cancellations or no-shows.",
      "If an experience is cancelled by host/weather conditions, full refund is issued automatically.",
    ];
  }, [booking]);

  const importantNotices = useMemo(() => {
    if (!booking) return [];
    const common = [
      "Government-issued photo ID may be required at check-in/pickup for verification.",
      "Prices shown include applicable platform fees; local taxes may vary by destination rules.",
      "All refunds, if applicable, are processed to the original payment method.",
      "By proceeding, you agree to Xplorwing's booking terms, cancellation rules, and privacy policy.",
    ];
    if (booking.cabDetails) {
      const isAirportCab = booking.cabDetails.booking_source === "airport_cab";
      const isLocalCab = booking.cabDetails.booking_source === "local_cab";
      const isLocalOrAirportCab = isAirportCab || isLocalCab;
      return [
        "This is a chauffeur-driven cab service; driver and vehicle details will be shared before pickup.",
        isAirportCab
          ? "Tolls, parking (if not already included in the fare), and extra waiting or detour charges (if applicable) are payable directly as an extra amount as per actuals."
          : isLocalCab
            ? "Extra hours, extra km beyond the selected package limit, tolls, and parking (if applicable) are payable directly as an extra amount as per actuals."
            : "Tolls, state permits, parking, and extra km/waiting charges (if applicable) are payable directly as an extra amount as per actuals.",
        ...(!isLocalOrAirportCab
          ? ["Remaining balance fare (after the advance booking fee) is payable directly to the driver."]
          : ["Full package fare is collected upfront at checkout; only applicable extras are payable at actuals."]),
        ...common,
      ];
    }
    if (booking.listingType === "vehicle") {
      return ["Valid driving license and age proof are mandatory for vehicle handover.", ...common];
    }
    if (booking.listingType === "experience") {
      return ["Please arrive at least 15 minutes before the activity start time.", ...common];
    }
    return common;
  }, [booking]);

  const hostDiscountAmount = booking?.discount ?? 0;
  const availableCoupons = useMemo(() => {
    return globalCoupons.length > 0 ? [...globalCoupons] : [...((booking?.availableCoupons as HostedCoupon[] | undefined) ?? [])];
  }, [globalCoupons, booking?.availableCoupons]);

  const baseTotal = useMemo(() => {
    if (!booking) return 0;
    return Math.max(booking.subtotal - hostDiscountAmount + booking.serviceFee, 0);
  }, [booking, hostDiscountAmount]);

  const isLocalOrAirport = useMemo(() => {
    const src = booking?.bookingSource ?? booking?.cabDetails?.booking_source;
    return src === 'airport_transfer' || src === 'local_4hrs' || src === 'local_8hrs';
  }, [booking]);

  const normalBookingFee = useMemo(() => baseTotal * (bookingFeeRate / 100), [baseTotal, bookingFeeRate]);

  const couponDiscountAmount = useMemo(() => {
    if (!booking || !appliedCoupon) return 0;
    // For airport/local transfers: apply coupon to the full fare, not just the booking-fee slice
    const couponBase = isLocalOrAirport ? baseTotal : normalBookingFee;
    if (appliedCoupon.type === "flat") return Math.min(appliedCoupon.value, couponBase);
    return (couponBase * appliedCoupon.value) / 100;
  }, [appliedCoupon, booking, normalBookingFee, isLocalOrAirport, baseTotal]);

  const meetsMinBookingValue = minBookingValue <= 0 || baseTotal >= minBookingValue;

  const maxRedeemableCredits = useMemo(() => {
    if (!booking || !programEnabled || !meetsMinBookingValue) return 0;
    const rawPct = (baseTotal * Math.min(100, Math.max(0, maxRedemptionPercentage))) / 100;
    const capped = maxRedemptionCap > 0 ? Math.min(rawPct, maxRedemptionCap) : rawPct;
    return Math.min(Math.round(capped * 100) / 100, walletBalance);
  }, [baseTotal, maxRedemptionPercentage, maxRedemptionCap, meetsMinBookingValue, programEnabled, walletBalance, booking]);

  const couponDisablesWingCredits = Boolean((appliedCoupon as any)?.disable_wing_credits);
  const wingCreditsDiscountAmount =
    !couponDisablesWingCredits && useWingCredits && programEnabled && meetsMinBookingValue
      ? maxRedeemableCredits
      : 0;

  const fullBaseAmount = baseTotal;
  // Section 15 CGST Act: Coupon & Wing Credits discounts reduce the taxable value before GST
  const taxableValue = Math.max(fullBaseAmount - couponDiscountAmount - wingCreditsDiscountAmount, 0);
  const gstAmount =
    gstEnabled && gstPercentage > 0
      ? gstInclusive
        ? Math.round(((taxableValue * gstPercentage) / (100 + gstPercentage)) * 100) / 100
        : Math.round(((taxableValue * gstPercentage) / 100) * 100) / 100
      : 0;
  const cgstAmount = Math.floor((gstAmount / 2) * 100) / 100;
  const sgstAmount = Math.round((gstAmount - cgstAmount) * 100) / 100;
  const fullTotalWithTax = gstInclusive ? taxableValue : taxableValue + gstAmount;

  const totalPayable = useMemo(() => {
    let raw: number;
    if (isLocalOrAirport) {
      // Airport/Local transfers: customer pays the full fare upfront
      raw = fullTotalWithTax;
    } else {
      // All other bookings: customer pays only the booking-fee % now (rest at time of service)
      raw = (fullTotalWithTax * bookingFeeRate) / 100;
    }
    if (raw <= 0) return 0;
    return Math.max(raw, 1.00);
  }, [fullTotalWithTax, isLocalOrAirport, bookingFeeRate]);

  const formatAmount = (val: number) => val.toFixed(2);

  const handleApplyCoupon = async (codeOverride?: string | React.MouseEvent) => {
    const codeToUse = typeof codeOverride === 'string' ? codeOverride : promoCode;
    const normalized = codeToUse.trim().toUpperCase();
    if (!normalized) { toast.error("Enter a coupon code to apply."); return; }
    const match = availableCoupons.find((coupon) => coupon.code.toUpperCase() === normalized);
    if (!match) { toast.error("Invalid or unavailable coupon code."); return; }
    const now = new Date();
    if (match.startsAt && new Date(match.startsAt) > now) { toast.error("This coupon is not active yet."); return; }
    if (match.endsAt && new Date(match.endsAt) < now) { toast.error("This coupon has expired."); return; }
    if (match.usageLimit && (match.usedCount ?? 0) >= match.usageLimit) { toast.error("This coupon has reached its usage limit."); return; }
    if ((match as any).listingId && booking?.listingId && (match as any).listingId !== booking.listingId) {
      toast.error("This coupon is not valid for the selected listing."); return;
    }
    
    // Validate User-Specific constraints
    const matchAsAny = match as any;
    if (matchAsAny.targetUserId || matchAsAny.targetEmail || matchAsAny.targetPhone || (match.assignments && match.assignments.length > 0)) {
      if (!user) { toast.error("You must be logged in to use this coupon."); return; }
      
      let isAssigned = false;
      if (match.assignments && match.assignments.length > 0) {
        isAssigned = match.assignments.some((a: any) => a.user_id === user.id);
      }
      
      const isUserMatch = 
        isAssigned ||
        (matchAsAny.targetUserId && matchAsAny.targetUserId === user.id) ||
        (matchAsAny.targetEmail && matchAsAny.targetEmail.toLowerCase() === user.email?.toLowerCase()) ||
        (matchAsAny.targetPhone && matchAsAny.targetPhone === user.phone);
        
      if (!isUserMatch) {
        toast.error("This VIP coupon is not applicable to your account."); return;
      }
    }

    if (match.oneTimePerUser && user) {
      const { data: redemption } = await supabase
        .from("host_coupon_redemptions" as any)
        .select("id")
        .eq("coupon_id", match.id)
        .eq("user_id", user.id)
        .maybeSingle();
      if (redemption) { toast.error("This coupon can be used only once per user."); return; }
    }
    setAppliedCoupon(match);
    toast.success(`Coupon ${match.code} applied successfully.`);
  };

  const handleProceedToPay = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!booking) return;

    if (!name.trim() || !email.trim() || !phone.trim()) {
      toast.error("Please fill primary customer details before paying.");
      return;
    }
    if (!hasAcceptedPolicies) {
      toast.error("Please accept the privacy and cancellation policy to continue.");
      return;
    }
    if (!booking.hostId && !booking.cabDetails) {
      toast.error("Booking host details are missing. Please go back and book again.");
      return;
    }
    if (!user?.id) {
      toast.error("Session expired. Please sign in again.");
      navigate("/auth");
      return;
    }
    const isOutstationCab =
      booking.listingType === "outstation_cab" ||
      booking.listingType === "outstation" ||
      booking.cabDetails?.booking_source === "outstation_cab" ||
      (Boolean(booking.cabDetails) &&
        booking.cabDetails?.booking_source !== "local_cab" &&
        booking.cabDetails?.booking_source !== "airport_cab" &&
        booking.listingTitle?.toLowerCase().includes("outstation"));

    if (booking.cabDetails && !isOutstationCab && !pickupCoords) {
      toast.error("Please select or pin your exact pickup location on the map.");
      setIsProcessing(false);
      return;
    }
    if (booking.cabDetails && isOutstationCab && !pickupAddress.trim()) {
      toast.error("Please enter your pickup address in Bangalore.");
      setIsProcessing(false);
      return;
    }

    setIsProcessing(true);

    // Map UI listing type → DB enum value
    const listingTypeMap: Record<string, string> = {
      stay: "stay",
      hotel: "hotel",
      resort: "resort",
      car: "car",
      bike: "bike",
      experience: "experience",
      cab: "cab",
      outstation: "cab",
      package: "package"
    };

    let rawType = "stay";
    if (booking.listingType === "stay") {
      if (booking.listingCouponType === "hotels") rawType = "hotel";
      else if (booking.listingCouponType === "resorts") rawType = "resort";
      else rawType = "stay";
    } else if (booking.listingType === "experience") {
      rawType = "experience";
    } else if (booking.listingType === "vehicle") {
      if (booking.listingCouponType === "cabs") {
        rawType = booking.cabDetails?.booking_source === "outstation_cab" ? "outstation" : "cab";
      } else {
        rawType = booking.listingCouponType === "bikes" ? "bike" : "car";
      }
    } else if (booking.listingType === "outstation_cab") {
      rawType = "outstation";
    } else if (booking.listingType === "airport_cab") {
      rawType = "cab";
    } else if (booking.listingType === "tour_package") {
      rawType = "package";
    }
    const dbListingType = listingTypeMap[rawType] ?? "stay";

    // Store additional guests in notes as JSON
    const allGuests = extraGuests.filter(g => g.name.trim());
    const isCabPackageBooking = Boolean(
      booking.cabDetails &&
        ((booking.cabDetails as any).package_id ||
          booking.cabDetails.booking_source === "cab_package")
    );
    const notesPayload: Record<string, unknown> = {
      orderServiceType: isCabPackageBooking
        ? "cab_package"
        : isOutstationCab
        ? "outstation"
        : booking.cabDetails
        ? "cab"
        : dbListingType,
      primaryGuest: { name, email, phone },
      additionalGuests: allGuests,
      pricing: {
        baseAmount:           Number(fullBaseAmount.toFixed(2)),
        gstAmount:            Number(gstAmount.toFixed(2)),
        totalBeforeDiscounts: Number(fullTotalWithTax.toFixed(2)),
        hostDiscount:         Number(hostDiscountAmount.toFixed(2)),
        couponCode:           appliedCoupon?.code || null,
        couponDiscount:       Number(couponDiscountAmount.toFixed(2)),
        wingCreditsUsed:      Number(wingCreditsDiscountAmount.toFixed(2)),
        amountPaid:           Number(totalPayable.toFixed(2)),
        paymentType:          isLocalOrAirport ? 'full' : 'booking_fee',
        bookingFeePercent:    isLocalOrAirport ? 100 : bookingFeeRate,
      },
    };
    if (booking.cabDetails) {
      notesPayload.cabDetails = {
        pickup_location:       booking.cabDetails.pickup_location,
        drop_location:         booking.cabDetails.drop_location,
        cab_type:              booking.cabDetails.cab_type,
        distance_km:           booking.cabDetails.distance_km,
        travel_date:           booking.cabDetails.travel_date,
        return_date:           booking.cabDetails.return_date || null,
        fare_amount:           booking.cabDetails.fare_amount,
        base_amount:           Number(fullBaseAmount.toFixed(2)),
        base_fare:             Number(fullBaseAmount.toFixed(2)),
        gst_percentage:        Number(gstPercentage.toFixed(2)),
        gst_amount:            Number(gstAmount.toFixed(2)),
        airport_parking_charge: booking.cabDetails.parking_charge || 0,
        booking_type:          booking.listingTitle,
        customer_name:         name,
        customer_phone:        phone,
        state:                 booking.cabDetails.state,
        booking_source:        booking.bookingSource || booking.cabDetails.booking_source || null,
        package_id:            (booking.cabDetails as any).package_id || null,
        package_name:          (booking.cabDetails as any).package_name || null,
        package_slug:          (booking.cabDetails as any).package_slug || null,
        pickup_latitude:       booking.cabDetails.pickup_latitude,
        pickup_longitude:      booking.cabDetails.pickup_longitude,
        drop_latitude:         booking.cabDetails.drop_latitude,
        drop_longitude:        booking.cabDetails.drop_longitude,
      };
    }

    const existingFailedBookingId = (state as ConfirmAndPayState | null)?.existingFailedBookingId;

    let pendingBookingId = "";
    try {
      const finalHostId = (booking.hostId && booking.hostId !== "00000000-0000-0000-0000-000000000000") ? booking.hostId : user.id;

      if (existingFailedBookingId) {
        // Retry path: reuse the existing failed booking record (no duplicate INSERT)
        const { error: resetErr } = await supabase.from("bookings").update({
          payment_status:       "pending",
          booking_status:       "pending",
          failure_reason:       null,
          payment_attempted_at: null,
          total_price:          Number(totalPayable.toFixed(2)),
          notes:                JSON.stringify(notesPayload),
        }).eq("id", existingFailedBookingId);

        if (resetErr) {
          toast.error(`Retry error: ${resetErr.message}`);
          setIsProcessing(false);
          return;
        }

        // Reset cab_bookings if it's a cab booking
        if (booking.cabDetails) {
          await supabase.from("cab_bookings").update({
            payment_status: "pending",
            booking_status: "pending",
            failure_reason: null,
            customer_name:  name,
            customer_phone: phone,
            pickup_location: pickupAddress,
            pickup_latitude: pickupCoords?.lat,
            pickup_longitude: pickupCoords?.lng,
          }).eq("booking_id", existingFailedBookingId);
        }

        pendingBookingId = existingFailedBookingId;
      } else {
        // Fresh booking path: INSERT a new booking record
        const bookingData: any = {
          user_id: user.id,
          listing_type: dbListingType,
          start_date: new Date(booking.startDate).toISOString(),
          end_date: new Date(booking.endDate).toISOString(),
          total_price: Number(totalPayable.toFixed(2)),
          base_amount: Number(fullBaseAmount.toFixed(2)),
          gst_percentage: Number(gstPercentage.toFixed(2)),
          gst_amount: Number(gstAmount.toFixed(2)),
          currency: booking.currencySymbol === "₹" ? "INR" : "USD",
          payment_status: "pending",
          booking_status: "pending",
          guests_count: (booking.quantity || 1) + allGuests.length,
          booking_channel: booking.bookingChannel || "marketplace",
          commission_amount: Number(normalBookingFee.toFixed(2)),
          notes: JSON.stringify(notesPayload),
        };

        const finalListingId = booking.listingId || "00000000-0000-0000-0000-000000000001";
        bookingData.listing_id = finalListingId;
        bookingData.host_id = finalHostId;

        const { data: newBooking, error: bookingError } = await supabase
          .from("bookings")
          .insert(bookingData)
          .select()
          .single();

        if (bookingError || !newBooking) {
          const errMsg = bookingError?.message ?? "Unknown error";
          console.error("Booking insert error:", bookingError);
          toast.error(`Booking DB Error: ${errMsg}`, { duration: 10000 });
          setIsProcessing(false);
          return;
        }
        pendingBookingId = newBooking.id;

        if (booking.cabDetails) {
          try {
            let finalTravelDate = new Date(booking.cabDetails.travel_date);
            if (booking.cabDetails.pickup_time) {
              const timeMatch = booking.cabDetails.pickup_time.match(/(\d+):(\d+)\s*(AM|PM)/i);
              if (timeMatch) {
                let hours = parseInt(timeMatch[1], 10);
                const mins = parseInt(timeMatch[2], 10);
                const ampm = timeMatch[3].toUpperCase();
                if (ampm === "PM" && hours < 12) hours += 12;
                if (ampm === "AM" && hours === 12) hours = 0;
                finalTravelDate.setHours(hours, mins, 0, 0);
              }
            }

            // Auto-routing logic for Hub Partner
            let matchedHubPartnerId: string | null = null;
            let assignmentStatus = "Awaiting Hub Partner Assignment";

            try {
              // Match from hubs table so hub_partner_id FK (→ hubs.id) is always valid
              const { data: hubs } = await supabase
                .from("hubs")
                .select("id, district, area")
                .eq("status", "active");

              if (hubs && hubs.length > 0) {
                const pickupLower = booking.cabDetails.pickup_location.toLowerCase();
                const matched = hubs.find((h: any) =>
                  (h.district && pickupLower.includes(h.district.toLowerCase())) ||
                  (h.area && pickupLower.includes(h.area.toLowerCase()))
                );
                if (matched) {
                  matchedHubPartnerId = matched.id;
                  assignmentStatus = "Assigned";
                }
              }
            } catch (e) {
              console.error("Failed to route to hub partner:", e);
            }

            // Derive booking_source from the booking details
            const bookingSource = booking.bookingSource
              || booking.cabDetails.booking_source
              || (booking.listingTitle?.toLowerCase().includes('airport') ? 'airport_transfer'
                : booking.listingTitle?.toLowerCase().includes('4 hour') || booking.listingTitle?.toLowerCase().includes('4hrs') ? 'local_4hrs'
                  : booking.listingTitle?.toLowerCase().includes('8 hour') || booking.listingTitle?.toLowerCase().includes('8hrs') ? 'local_8hrs'
                    : 'outstation_cab');

            const { error: cabError } = await supabase.from('cab_bookings').insert({
              booking_id: newBooking.id,
              traveller_id: user.id,
              host_id: finalHostId,
              hub_partner_id: matchedHubPartnerId,
              assignment_status: assignmentStatus,
              distance_km: booking.cabDetails.distance_km,
              state: booking.cabDetails.state,
              pickup_location: pickupAddress,
              drop_location: booking.cabDetails.drop_location,
              travel_date: finalTravelDate.toISOString(),
              return_date: booking.cabDetails.return_date ? new Date(booking.cabDetails.return_date).toISOString() : null,
              cab_type: booking.cabDetails.cab_type,
              fare_amount: booking.cabDetails.fare_amount,
              airport_parking_charge: booking.cabDetails.parking_charge || 0,
              base_amount: Number(fullBaseAmount.toFixed(2)),
              base_fare: Number(fullBaseAmount.toFixed(2)),
              gst_percentage: Number(gstPercentage.toFixed(2)),
              gst_amount: Number(gstAmount.toFixed(2)),
              payment_status: 'pending',
              booking_status: 'pending',
              booking_type: booking.listingTitle,
              booking_source: bookingSource,
              booking_category: 'cab',
              customer_name: name,
              customer_phone: phone,
              pickup_latitude: pickupCoords?.lat,
              pickup_longitude: pickupCoords?.lng,
              pickup_place_id: pickupPlaceId || booking.cabDetails.pickup_place_id,
              drop_latitude: booking.cabDetails.drop_latitude,
              drop_longitude: booking.cabDetails.drop_longitude,
              drop_place_id: booking.cabDetails.drop_place_id
            });
            if (cabError) {
              console.error("Cab booking insert error:", cabError);
              toast.error(`Cab details not saved: ${cabError.message}`, { duration: 8000 });
            }

            // Notify the matched Hub Partner
            if (matchedHubPartnerId) {
              await createNotification({
                user_id: matchedHubPartnerId,
                title: "New Assigned Cab Booking!",
                message: `${name} has booked a cab from ${booking.cabDetails.pickup_location} to ${booking.cabDetails.drop_location}. Distance: ${booking.cabDetails.distance_km || "Unknown"} KM.`,
                type: "bookings",
                link: "/hub/bookings",
                reference_id: newBooking.id,
                reference_type: "booking",
              });
            }
          } catch (err) {
            console.error("Cab booking insert exception:", err);
          }
        }

        // Notify the host about the new booking request
        if (booking.hostId && booking.hostId !== "00000000-0000-0000-0000-000000000000") {
          await createNotification({
            user_id: booking.hostId,
            title: "New Booking Request!",
            message: `${name} has booked "${booking.listingTitle}". Check-in: ${format(new Date(booking.startDate), "MMM d, yyyy")} — Check-out: ${format(new Date(booking.endDate), "MMM d, yyyy")}.`,
            type: "bookings",
            link: "/host/bookings",
            reference_id: newBooking.id,
            reference_type: "booking",
          });
        }
      }
    } catch (err: any) {
      console.error("Booking init exception:", err);
      toast.error(`Booking error: ${err?.message ?? "Unknown error"}`);
      setIsProcessing(false);
      return;
    }

    const failureState = {
      booking: { ...booking, discount: hostDiscountAmount + couponDiscountAmount, total: totalPayable },
      failedBookingId: pendingBookingId,
    };

    const recordFrontendFailure = async (failureReason: string) => {
      if (!pendingBookingId) return;
      const now = new Date().toISOString();

      await supabase.from('bookings').update({
        payment_status:       'failed',
        booking_status:       'failed',
        failure_reason:       failureReason,
        payment_attempted_at: now,
      }).eq('id', pendingBookingId);

      // cab_bookings is TEXT type so 'failed' works directly (sync trigger doesn't cover cab type)
      if (booking.cabDetails) {
        await supabase.from('cab_bookings').update({
          payment_status:       'failed',
          booking_status:       'failed',
          failure_reason:       failureReason,
          payment_attempted_at: now,
        }).eq('booking_id', pendingBookingId);
      }

      // Record in payment_attempts history
      await supabase.from('payment_attempts' as any).insert({
        booking_id:      pendingBookingId,
        booking_table:   'bookings',
        payment_gateway: 'razorpay',
        amount:          totalPayable,
        status:          failureReason.includes('cancelled') ? 'cancelled' : 'failed',
        failure_reason:  failureReason,
        attempted_by:    user!.id,
      });

      // Notify traveller
      await createNotification({
        user_id:        user!.id,
        title:          "Payment Failed",
        message:        `Your payment for "${booking.listingTitle}" could not be completed. ${failureReason}.`,
        type:           "payment",
        link:           "/confirm-and-pay",
        reference_id:   pendingBookingId,
        reference_type: "booking",
      });

      // Notify host (non-blocking)
      if (booking.hostId && booking.hostId !== "00000000-0000-0000-0000-000000000000") {
        createNotification({
          user_id:        booking.hostId,
          title:          "Booking Payment Failed",
          message:        `A payment for "${booking.listingTitle}" failed. The traveller may retry.`,
          type:           "payment",
          link:           "/host/bookings",
          reference_id:   pendingBookingId,
          reference_type: "booking",
        }).catch(console.error);
      }
    };

    await initiateRazorpayPayment({
      amount: totalPayable,
      title: booking.listingTitle,
      description: booking.description,
      prefill: { name, email, contact: phone },
      onSuccess: async (response) => {
        try {
          const { data, error } = await supabase.functions.invoke('verify-razorpay-payment', {
            body: {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              booking_id: pendingBookingId,
              coupon_id: appliedCoupon?.id,
              referral_code: getReferralCode() || undefined,
              used_wing_credits: wingCreditsDiscountAmount,
            }
          });

          if (error || !data?.success) {
            const reason = "Payment verification failed — please contact support if amount was deducted";
            console.error("Payment verification failed:", error);
            toast.error("Payment verification failed. Please contact support.");
            await recordFrontendFailure(reason);
            setIsProcessing(false);
            navigate("/transaction-failed", {
              state: { ...failureState, failureReason: reason },
            });
            return;
          }

          const generatedOrderNumber = formatOrderNumber(
            {
              id: pendingBookingId,
              listing_type: dbListingType,
              booking_channel: booking.bookingChannel || "marketplace",
              notes: notesPayload,
              created_at: new Date(),
            },
            orderNumberConfig
          );

          clearReferral();
          toast.success("Booking confirmed securely!");
          setIsProcessing(false);
          navigate("/booking-confirmation", {
            state: {
              booking: { ...booking, discount: hostDiscountAmount + couponDiscountAmount, total: totalPayable },
              paymentId: response.razorpay_payment_id,
              customerName: name,
              orderNumber: generatedOrderNumber,
            },
          });
        } catch (err) {
          console.error("Edge function error:", err);
          const reason = "Payment gateway error — please contact support";
          await recordFrontendFailure(reason);
          setIsProcessing(false);
          navigate("/transaction-failed", {
            state: { ...failureState, failureReason: reason },
          });
        }
      },
      onFailure: async (error) => {
        const raw = error as any;
        let reason: string;
        if (raw instanceof Error && raw.message.includes("cancelled")) {
          reason = "Payment cancelled by user";
        } else if (raw?.description) {
          reason = raw.description;
        } else if (raw?.reason) {
          reason = raw.reason;
        } else if (raw instanceof Error) {
          reason = raw.message;
        } else {
          reason = "Payment failed";
        }

        await recordFrontendFailure(reason);
        setIsProcessing(false);
        navigate("/transaction-failed", {
          state: { ...failureState, failureReason: reason },
        });
      },
    });
  };

  if (!booking) {
    return (
      <div className="min-h-screen flex flex-col">
        <Marquee />
        <Header />
        <main className="container mx-auto px-4 py-12 flex-grow">
          <Card className="max-w-xl mx-auto p-8 rounded-3xl border-border shadow-strong bg-white dark:bg-card">
            <h1 className="text-2xl font-bold text-foreground mb-2">Booking details missing</h1>
            <p className="text-muted-foreground mb-5">Please start from a listing detail page and click Book Now again.</p>
            <Button className="rounded-full px-6" onClick={() => navigate("/")}>Go to Home</Button>
          </Card>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Marquee />
      <Header />
      <main className="max-w-7xl mx-auto w-full px-3 sm:px-4 py-5 sm:py-10 flex-grow">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
          {/* Left — Review & Customer Details */}
          <Card className="lg:col-span-2 rounded-2xl border-border shadow-sm bg-white dark:bg-card p-4 sm:p-6">
            <h1 className="text-2xl sm:text-3xl font-bold text-foreground mb-1">Review your items</h1>
            <p className="text-xs sm:text-sm text-muted-foreground mb-4 sm:mb-5">
              Please carefully review the dates and details before completing payment.
            </p>

            {/* Listing Summary */}
            <div className="rounded-2xl border border-border bg-background p-3.5 sm:p-4 mb-5">
              <div className={`flex ${isCabPackageBooking ? "flex-col sm:flex-row" : "items-start"} gap-3.5 sm:gap-4`}>
                {/* Listing / Cab / Package Image */}
                <div
                  className={
                    isCabPackageBooking
                      ? "w-full h-44 sm:h-28 sm:w-44 rounded-xl overflow-hidden border border-border bg-muted shrink-0"
                      : "h-20 w-28 sm:h-28 sm:w-36 rounded-xl overflow-hidden border border-border bg-white shrink-0 flex items-center justify-center"
                  }
                >
                  {booking.listingImage ? (
                    <img
                      src={booking.listingImage}
                      alt={booking.listingTitle}
                      className={
                        isCabPackageBooking
                          ? "h-full w-full object-cover"
                          : "h-full w-full object-contain mix-blend-multiply"
                      }
                    />
                  ) : null}
                </div>

                {/* Details */}
                <div className="flex-1 min-w-0 flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm sm:text-lg font-semibold text-foreground leading-snug">
                        {booking.listingTitle}
                      </p>
                      {canEditCabTripDetails && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setEditingTripDetails((v) => !v)}
                          className="h-7 px-2.5 rounded-full text-[11px] font-semibold gap-1 shrink-0"
                        >
                          <Edit3 className="h-3 w-3" />
                          {editingTripDetails ? "Done" : "Edit Trip"}
                        </Button>
                      )}
                    </div>

                    <p className="text-xs sm:text-sm text-muted-foreground mt-1 flex items-center gap-1.5">
                      <CalendarDays className="h-3.5 w-3.5 text-accent shrink-0" />
                      <span>{stayDates}</span>
                      {booking.unitLabel && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-secondary text-foreground">
                          {booking.unitLabel}
                        </span>
                      )}
                    </p>

                    {booking.cabDetails && (
                      <div className="mt-1.5 space-y-1">
                        <p className="text-xs sm:text-sm font-medium text-foreground break-words">
                          📍 {booking.cabDetails.pickup_location} → {booking.cabDetails.drop_location}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          {booking.cabDetails.pickup_time && (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3 text-accent" />
                              Pickup at {booking.cabDetails.pickup_time}
                            </span>
                          )}
                          {Number(booking.cabDetails.distance_km) > 0 && (
                            <span>• {Math.round(Number(booking.cabDetails.distance_km))} km</span>
                          )}
                          {Number((booking.cabDetails as any).travellers) > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3 w-3" />
                              {(booking.cabDetails as any).travellers} Travellers
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Total — shown below on mobile only */}
                    <p className="sm:hidden text-sm font-bold text-foreground mt-2.5">
                      Total — {booking.currencySymbol}{formatAmount(booking.total)}
                    </p>
                  </div>

                  {/* Total — shown on the right on desktop only */}
                  <div className="hidden sm:block text-right shrink-0 pl-2">
                    <p className="text-xs text-muted-foreground">Total</p>
                    <p className="text-2xl font-bold text-foreground whitespace-nowrap">
                      {booking.currencySymbol}{formatAmount(booking.total)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Inline Editable Trip Details for Outstation Cabs & Cab Packages */}
              {canEditCabTripDetails && editingTripDetails && (
                <div className="mt-4 pt-3.5 border-t border-border space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <div className="rounded-xl border border-border bg-secondary/20 px-3 py-2 space-y-1">
                      <Label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                        Pickup Date
                      </Label>
                      <DatePickerPopover
                        value={cabTravelDateStr}
                        onChange={(next) => updateCabTripDetails({ travelDate: next })}
                        minDate={new Date(minCabBookingDate + "T00:00:00")}
                        placeholder="Pickup date"
                        compact={true}
                      />
                    </div>

                    <div className="rounded-xl border border-border bg-secondary/20 px-3 py-2 space-y-1">
                      <Label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                        Pickup Time
                      </Label>
                      <CabTimeSlotPicker
                        value={booking?.cabDetails?.pickup_time || "08:00"}
                        onChange={(next) => updateCabTripDetails({ pickupTime: next })}
                        slots={cabPickupTimeSlots}
                        placeholder="Select time"
                        compact={true}
                      />
                    </div>

                    {isCabRoundTrip && (
                      <div className="rounded-xl border border-border bg-secondary/20 px-3 py-2 space-y-1">
                        <Label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                          Return Date
                        </Label>
                        <DatePickerPopover
                          value={cabReturnDateStr}
                          onChange={(next) => updateCabTripDetails({ returnDate: next })}
                          minDate={addDays(
                            new Date(cabTravelDateStr + "T00:00:00"),
                            Math.max(0, minRequiredCabDays - 1)
                          )}
                          placeholder="Return date"
                          compact={true}
                        />
                      </div>
                    )}

                    <div className="rounded-xl border border-border bg-secondary/20 px-3 py-2 space-y-1">
                      <Label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                        Travellers
                      </Label>
                      <div className="flex items-center justify-between gap-2 h-7">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-7 w-7 rounded-lg"
                          onClick={() =>
                            updateCabTripDetails({
                              travellers: Math.max(
                                1,
                                Number((booking?.cabDetails as any)?.travellers || 1) - 1
                              ),
                            })
                          }
                        >
                          -
                        </Button>
                        <span className="text-sm font-semibold text-foreground">
                          {Number((booking?.cabDetails as any)?.travellers || 1)}
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-7 w-7 rounded-lg"
                          onClick={() =>
                            updateCabTripDetails({
                              travellers: Math.min(
                                20,
                                Number((booking?.cabDetails as any)?.travellers || 1) + 1
                              ),
                            })
                          }
                        >
                          +
                        </Button>
                      </div>
                    </div>
                  </div>

                  {isCabRoundTrip && minRequiredCabDays > 1 && (
                    <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                      <Info className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>
                        {Math.round(cabTotalDistanceKm)} km trip exceeds 400 km/day driver limit — minimum {minRequiredCabDays} days required.
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Primary Customer Details */}
            <div className="rounded-2xl border border-border bg-secondary/30 p-4">
              <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
                  <UserRound className="h-5 w-5 text-accent" />
                  Primary guest details
                </h2>
                <div className="flex gap-2">
                  {user && (
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 rounded-full bg-[#115f10] hover:bg-[#0c4b0c] text-white px-4 text-xs font-semibold shadow-sm transition-all"
                      onClick={handleSameAsLogin}
                    >
                      Same as login details
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-full px-4 text-xs font-semibold gap-1.5"
                    onClick={() => setShowAddGuest(true)}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Add Customers
                  </Button>
                </div>
              </div>
              <form className="space-y-3" onSubmit={handleProceedToPay} id="checkout-form">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="customer-name">Full Name *</Label>
                    <Input
                      id="customer-name"
                      className="h-11 rounded-xl bg-white dark:bg-background"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Enter your full name"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="customer-phone">Phone Number *</Label>
                    <Input
                      id="customer-phone"
                      className="h-11 rounded-xl bg-white dark:bg-background"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Enter your phone number"
                      required
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="customer-email">Email *</Label>
                  <Input
                    id="customer-email"
                    type="email"
                    className="h-11 rounded-xl bg-white dark:bg-background"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email"
                    required
                  />
                </div>
                {booking.cabDetails && (() => {
                  const isOutstationCab =
                    booking.listingType === "outstation_cab" ||
                    booking.listingType === "outstation" ||
                    booking.cabDetails?.booking_source === "outstation_cab" ||
                    (Boolean(booking.cabDetails) &&
                      booking.cabDetails?.booking_source !== "local_cab" &&
                      booking.cabDetails?.booking_source !== "airport_cab" &&
                      booking.listingTitle?.toLowerCase().includes("outstation"));
                  const cabCity = isOutstationCab
                    ? "bangalore"
                    : booking.cabDetails?.pickup_location?.toLowerCase().includes("bangalore")
                      ? "bangalore"
                      : "hyderabad";
                  return (
                  <div className="space-y-3">
                    <LocationAutocomplete
                      label={isOutstationCab ? "Pickup Address (Bangalore) *" : "Pickup Address *"}
                      value={pickupAddress}
                      restrictToCity={cabCity}
                      showMap={!isOutstationCab}
                      placeholder={isOutstationCab ? "Search your pickup address in Bangalore..." : "Search for your exact pickup location..."}
                      onChange={(data: LocationData) => {
                        setPickupAddress(data.address);
                        setPickupCoords({ lat: data.lat, lng: data.lng });
                        if (data.placeId) setPickupPlaceId(data.placeId);
                      }}
                    />

                    {/* Coordinates display — shown after detection */}
                    {pickupCoords && (
                      <div className="mt-2 rounded-xl border border-border bg-muted/30 p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-foreground">📌 GPS Coordinates</span>
                          <a
                            href={`https://www.google.com/maps?q=${pickupCoords.lat},${pickupCoords.lng}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[10px] font-semibold text-[#064e3b] underline underline-offset-2 hover:opacity-80"
                          >
                            Open in Google Maps ↗
                          </a>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="rounded-lg border bg-white px-3 py-2">
                            <p className="text-[9px] text-muted-foreground uppercase tracking-wide">Latitude</p>
                            <p className="text-sm font-mono font-semibold text-foreground">{pickupCoords.lat.toFixed(6)}</p>
                          </div>
                          <div className="rounded-lg border bg-white px-3 py-2">
                            <p className="text-[9px] text-muted-foreground uppercase tracking-wide">Longitude</p>
                            <p className="text-sm font-mono font-semibold text-foreground">{pickupCoords.lng.toFixed(6)}</p>
                          </div>
                        </div>
                        <p className="text-[9px] text-muted-foreground">
                          Share these coordinates with your cab driver to navigate directly to your location.
                        </p>
                      </div>
                    )}
                  </div>
                  );
                })()}
              </form>
            </div>

            {/* Additional Guests Panel */}
            {(showAddGuest || extraGuests.length > 0) && (
              <div className="rounded-2xl border border-border bg-secondary/10 p-4 mt-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-foreground flex items-center gap-2">
                    <UserPlus className="h-4 w-4 text-accent" />
                    Additional Guests
                  </h3>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-full gap-1 px-3 text-xs"
                    onClick={addExtraGuest}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Guest
                  </Button>
                </div>

                {extraGuests.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    Click "Add Guest" to add details for additional travellers.
                  </p>
                )}

                {extraGuests.map((guest, i) => (
                  <div key={i} className="relative border border-border rounded-xl p-4 bg-white dark:bg-card space-y-3">
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-sm font-semibold text-foreground">Guest {i + 1}</p>
                      <button
                        type="button"
                        onClick={() => removeExtraGuest(i)}
                        className="text-muted-foreground hover:text-destructive transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs">Full Name *</Label>
                        <Input
                          className="h-9 rounded-lg text-sm"
                          value={guest.name}
                          onChange={e => updateExtraGuest(i, "name", e.target.value)}
                          placeholder="Guest full name"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Phone Number</Label>
                        <Input
                          className="h-9 rounded-lg text-sm"
                          value={guest.phone}
                          onChange={e => updateExtraGuest(i, "phone", e.target.value)}
                          placeholder="Phone number"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs">Email</Label>
                        <Input
                          className="h-9 rounded-lg text-sm"
                          type="email"
                          value={guest.email}
                          onChange={e => updateExtraGuest(i, "email", e.target.value)}
                          placeholder="Email address"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Age (optional)</Label>
                        <Input
                          className="h-9 rounded-lg text-sm"
                          type="number"
                          min={1}
                          max={120}
                          value={guest.age}
                          onChange={e => updateExtraGuest(i, "age", e.target.value)}
                          placeholder="Age"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">ID Proof (optional)</Label>
                        <Input
                          className="h-9 rounded-lg text-sm"
                          value={guest.id_proof}
                          onChange={e => updateExtraGuest(i, "id_proof", e.target.value)}
                          placeholder="Aadhar / Passport no."
                        />
                      </div>
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 ml-auto"
                  onClick={() => { setShowAddGuest(false); if (extraGuests.length === 0) setExtraGuests([]); }}
                >
                  <X className="h-3 w-3" />
                  Close
                </button>
              </div>
            )}

            <div className="mt-5 rounded-xl bg-accent/10 border border-accent/20 px-4 py-3 flex items-center gap-2 text-sm text-accent">
              <ShieldCheck className="h-4 w-4" />
              WingsNNests guarantee: 24x7 support and secure checkout.
            </div>
          </Card>

          {/* Right — Checkout Summary */}
          <Card className="rounded-2xl border-border shadow-sm bg-white dark:bg-card p-4 sm:p-6 h-fit lg:sticky lg:top-24">
            <h2 className="text-xl font-semibold text-foreground mb-4">Checkout Summary</h2>

            {/* Wing Credits */}
            {programEnabled && walletBalance > 0 && (
              <div className="mb-4 rounded-xl border border-primary/20 bg-primary/5 p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-semibold text-foreground flex items-center gap-2">
                      <Wallet className="h-4 w-4 text-primary-text" />
                      Wing Credits
                    </h3>
                    <p className="text-xs text-muted-foreground mt-1">
                      Available: <span className="font-semibold text-foreground">{booking?.currencySymbol}{formatAmount(walletBalance)}</span>
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {couponDisablesWingCredits ? (
                        <span className="font-medium text-amber-700 dark:text-amber-300">
                          * Wing Credits cannot be redeemed on top of coupon <span className="font-semibold">{appliedCoupon?.code}</span>.
                        </span>
                      ) : !meetsMinBookingValue ? (
                        <>Min booking value <span className="font-semibold">{booking?.currencySymbol}{formatAmount(minBookingValue)}</span> required to redeem.</>
                      ) : (
                        <>
                          You can use up to <span className="font-semibold">{booking?.currencySymbol}{formatAmount(maxRedeemableCredits)}</span> ({maxRedemptionPercentage}%{maxRedemptionCap > 0 ? `, max ${booking?.currencySymbol}${formatAmount(maxRedemptionCap)}` : ""}) for this booking.
                        </>
                      )}
                    </p>
                  </div>
                  {!couponDisablesWingCredits && meetsMinBookingValue && maxRedeemableCredits > 0 && (
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id="use-wing-credits"
                        checked={useWingCredits}
                        onChange={(e) => setUseWingCredits(e.target.checked)}
                        className="h-4 w-4 rounded border-primary/30 accent-primary"
                      />
                      <Label htmlFor="use-wing-credits" className="text-xs font-semibold cursor-pointer">
                        Apply
                      </Label>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Promo Code */}
            <div className="flex gap-2 mb-4">
              <Input
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                className="h-10 rounded-lg bg-background"
                placeholder="Enter Promo Code"
              />
              <Button type="button" variant="outline" className="h-10 rounded-lg" onClick={handleApplyCoupon}>
                Apply
              </Button>
            </div>
            {appliedCoupon ? (
              <p className="text-xs text-accent mb-3">
                Applied {appliedCoupon.code} ({appliedCoupon.type === "flat" ? `₹${appliedCoupon.value} off` : `${appliedCoupon.value}% off`}).
              </p>
            ) : null}

            {/* Startup Community Member Perks */}
            {user && startupMemberCoupons.length > 0 && !appliedCoupon && (
              <div className="mb-4">
                <p className="text-xs font-semibold text-primary mb-2">🚀 Startup Community Member Perks</p>
                <div className="flex flex-col gap-2">
                  {startupMemberCoupons.map((sc) => (
                    <div
                      key={`${sc.source_table}-${sc.id}`}
                      className="flex items-center justify-between bg-primary/5 border border-primary/25 rounded-md px-3 py-2"
                    >
                      <div>
                        <p className="text-xs font-bold text-foreground tracking-wide">{sc.code}</p>
                        <p className="text-[11px] text-primary font-medium">{sc.discountLabel}</p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2.5 text-xs"
                        onClick={() => {
                          setPromoCode(sc.code);
                          handleApplyCoupon(sc.code);
                        }}
                      >
                        Apply
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Available Coupons */}
            {user && availableCoupons.length > 0 && !appliedCoupon && (
              <div className="mb-4">
                <p className="text-xs font-semibold text-muted-foreground mb-2">🎁 Available Coupons</p>
                <div className="flex flex-col gap-2">
                  {availableCoupons.map((coupon: any) => (
                    <div 
                      key={coupon.id} 
                      className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <Ticket className="h-5 w-5 text-emerald-600" />
                        <div>
                          <p className="text-sm font-bold text-emerald-800 tracking-wide">{coupon.code}</p>
                          <p className="text-xs text-emerald-600 font-medium">
                            {coupon.type === "flat" ? `₹${coupon.value} OFF` : `${coupon.value}% OFF`}
                          </p>
                          {(coupon.endsAt || coupon.expiresAt) && (
                            <p className="text-[10px] text-emerald-600/70 mt-0.5">
                              Expires: {new Date(coupon.endsAt || coupon.expiresAt).toLocaleDateString()}
                            </p>
                          )}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        className="bg-emerald-600 hover:bg-emerald-700 text-white h-7 px-3 text-xs rounded-full"
                        onClick={() => {
                          setAppliedCoupon({ code: coupon.code, type: coupon.type, value: coupon.value });
                          setPromoCode(coupon.code);
                          console.log("Applied Coupon:", coupon.code);
                          handleApplyCoupon(coupon.code);
                        }}
                      >
                        Apply
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}



            {/* Price Breakdown */}
            <div className="space-y-2 text-sm border-t border-border pt-4">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-medium text-foreground">
                  {booking.currencySymbol}
                  {formatAmount(
                    booking.serviceFee > 0
                      ? Math.max(booking.subtotal - hostDiscountAmount, 0)
                      : fullBaseAmount
                  )}
                </span>
              </div>

              {booking.serviceFee > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Platform Fee</span>
                  <span className="font-medium text-foreground">
                    {booking.currencySymbol}
                    {formatAmount(booking.serviceFee)}
                  </span>
                </div>
              )}

              {booking.cabDetails && booking.cabDetails.parking_charge > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Parking Charges</span>
                  <span className="font-medium text-foreground">{booking.currencySymbol}{formatAmount(booking.cabDetails.parking_charge)}</span>
                </div>
              )}

              {gstEnabled && gstPercentage > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">
                      {gstInclusive ? `Includes GST (${gstPercentage}%)` : `GST (${gstPercentage}% on ${booking.currencySymbol}${formatAmount(taxableValue)})`}
                    </span>
                    <span className="font-medium text-foreground">{booking.currencySymbol}{formatAmount(gstAmount)}</span>
                  </div>
                  {isInterState ? (
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground pl-2">
                      <span>IGST ({gstPercentage}%)</span>
                      <span>{booking.currencySymbol}{formatAmount(gstAmount)}</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground pl-2">
                        <span>CGST ({gstPercentage / 2}%)</span>
                        <span>{booking.currencySymbol}{formatAmount(cgstAmount)}</span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground pl-2">
                        <span>SGST ({gstPercentage / 2}%)</span>
                        <span>{booking.currencySymbol}{formatAmount(sgstAmount)}</span>
                      </div>
                    </>
                  )}
                </div>
              )}

              {appliedCoupon ? (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground font-semibold text-accent">
                    Coupon discount ({appliedCoupon.type === "flat" ? `₹${appliedCoupon.value} flat` : `${appliedCoupon.value}%`})
                  </span>
                  <span className="font-medium text-accent">-{booking.currencySymbol}{formatAmount(couponDiscountAmount)}</span>
                </div>
              ) : null}
              {useWingCredits && wingCreditsDiscountAmount > 0 ? (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground font-semibold text-accent">
                    Wing Credits Used
                  </span>
                  <span className="font-medium text-accent">-{booking.currencySymbol}{formatAmount(wingCreditsDiscountAmount)}</span>
                </div>
              ) : null}
              {extraGuests.filter(g => g.name.trim()).length > 0 && (
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Additional guests</span>
                  <span>{extraGuests.filter(g => g.name.trim()).length} added</span>
                </div>
              )}
              {!isLocalOrAirport && (
                <div className="flex items-center justify-between pt-2.5 mt-1.5 border-t border-border">
                  <span className="font-semibold text-foreground">
                    {booking.cabDetails ? "Total (Cab Fare + GST)" : "Total (incl. GST)"}
                  </span>
                  <span className="font-semibold text-foreground">
                    {booking.currencySymbol}{formatAmount(fullTotalWithTax)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between pt-3 mt-2 border-t border-border">
                <span className="font-semibold text-foreground flex items-center gap-1.5">
                  <Receipt className="h-4 w-4 text-accent" />
                  {isLocalOrAirport ? "Total Fare" : `Booking fee payable (${bookingFeeRate}% Advance)`}
                </span>
                <span className="font-bold text-xl text-accent">{booking.currencySymbol}{formatAmount(totalPayable)}</span>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-secondary/30 p-3 mt-4 text-xs text-muted-foreground">
              <p className="font-medium text-foreground mb-1">Booking destination</p>
              <p className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" />
                {booking.listingTitle}
              </p>
            </div>

            <label className="flex items-start gap-2 text-xs text-muted-foreground mt-4">
              <input
                type="checkbox"
                checked={hasAcceptedPolicies}
                onChange={(e) => setHasAcceptedPolicies(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
              />
              <span>
                By clicking {isLocalOrAirport ? "Pay and confirm booking" : `Pay ${bookingFeeRate}% and confirm booking`}, I confirm I have read and accepted Xplorwing's Privacy Policy,
                Terms of Use, and Cancellation Policy for this booking.
              </span>
            </label>

            <Button
              type="submit"
              form="checkout-form"
              size="lg"
              disabled={isProcessing || !hasAcceptedPolicies}
              className="w-full mt-5 h-12 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              <CreditCard className="h-4 w-4 mr-1" />
              {isProcessing ? "Processing..." : isLocalOrAirport ? "Pay and confirm booking" : `Pay ${bookingFeeRate}% and confirm booking`}
            </Button>
          </Card>
        </div>

        {/* Cancellation Policy */}
        <Card className="rounded-2xl border-border shadow-sm bg-white dark:bg-card p-6 mt-6">
          <h3 className="text-2xl font-semibold text-foreground mb-3">Cancellation Policy</h3>
          <ul className="space-y-2 text-sm text-muted-foreground">
            {cancellationPolicy.map((item) => (
              <li key={item} className="leading-relaxed">• {item}</li>
            ))}
          </ul>
        </Card>

        {/* Important Notice */}
        <Card className="rounded-2xl border-border shadow-sm bg-white dark:bg-card p-6 mt-6">
          <h3 className="text-2xl font-semibold text-foreground mb-3">Important Notice</h3>
          <ul className="space-y-2 text-sm text-muted-foreground">
            {importantNotices.map((item) => (
              <li key={item} className="leading-relaxed">• {item}</li>
            ))}
          </ul>
        </Card>
      </main>
      <Footer />
    </div>
  );
};

export default ConfirmAndPay;
