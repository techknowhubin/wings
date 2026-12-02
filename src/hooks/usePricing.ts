import { useEffect, useMemo, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getServerNowMs, syncServerTimeOffset } from "@/lib/server-time";
import { PackageGroupDiscountTier } from "@/types/tour-packages";

export interface PublicCoupon {
  id: string;
  code: string;
  title: string;
  short_description?: string | null;
  reward_type?: "discount" | "wing_credits" | "both";
  type: "percent" | "flat";
  value: number;
  bonus_wing_credits?: number | null;
  max_discount_cap?: number | null;
  min_booking_amount?: number | null;
  min_pax?: number | null;
  pax_discount_basis?: "total" | "per_pax";
  applies_to: "all" | "specific" | "category" | "destination";
  target_category?: string | null;
  target_destination?: string | null;
  booking_type: "group" | "custom" | "both";
  variant_filter: string;
  valid_from: string;
  valid_to: string;
  departure_date_from?: string | null;
  departure_date_to?: string | null;
  first_booking_only?: boolean;
  auto_display?: boolean;
  auto_apply?: boolean;
  priority?: number;
  terms_text?: string | null;
  package_ids?: string[];
}

interface UsePricingArgs {
  pkg: any;
  coupons: PublicCoupon[];
  groupTiers?: PackageGroupDiscountTier[];
  bookingMode: "group" | "custom";
  variantName: string;
  regularUnitPrice: number;
  effectiveUnitPrice: number;
  pax: number;
  customVehiclePrice: number;
}

export function computeGroupTierSaving(
  tier: PackageGroupDiscountTier,
  amountAfterPkgDiscount: number,
  pax: number
): number {
  if (amountAfterPkgDiscount <= 0 || pax < Number(tier.min_pax || 2)) return 0;
  let saving = 0;
  if (tier.discount_type === "percent") {
    saving = Math.round((amountAfterPkgDiscount * Number(tier.discount_value)) / 100);
  } else {
    const val = Number(tier.discount_value);
    saving = tier.pax_discount_basis === "per_pax" ? Math.round(val * pax) : Math.round(val);
  }
  return Math.max(0, Math.min(saving, amountAfterPkgDiscount));
}

export function computeCouponSaving(
  coupon: PublicCoupon,
  amountBeforeCoupon: number,
  pax = 1
): number {
  if (amountBeforeCoupon <= 0) return 0;
  let saving = 0;
  if (coupon.type === "percent") {
    saving = Math.round((amountBeforeCoupon * Number(coupon.value)) / 100);
    if (coupon.max_discount_cap && Number(coupon.max_discount_cap) > 0) {
      saving = Math.min(saving, Number(coupon.max_discount_cap));
    }
  } else {
    const val = Number(coupon.value);
    saving = coupon.pax_discount_basis === "per_pax" ? Math.round(val * Math.max(1, pax)) : Math.round(val);
  }
  return Math.max(0, Math.min(saving, amountBeforeCoupon));
}

export function isCouponEligible(
  coupon: PublicCoupon,
  pkg: any,
  bookingMode: "group" | "custom",
  variantName: string,
  amountBeforeCoupon: number,
  nowMs: number,
  pax = 1,
  departureDate?: string | null
): { eligible: boolean; reason?: string } {
  if (!pkg) return { eligible: false, reason: "Package not loaded" };

  const fromMs = new Date(coupon.valid_from).getTime();
  const toMs = new Date(coupon.valid_to).getTime();
  if (nowMs < fromMs) return { eligible: false, reason: "Coupon is not active yet" };
  if (nowMs > toMs) return { eligible: false, reason: "This coupon has expired" };

  if (departureDate) {
    const depYmd = String(departureDate).slice(0, 10);
    if (coupon.departure_date_from && depYmd < String(coupon.departure_date_from).slice(0, 10)) {
      return {
        eligible: false,
        reason: `Valid for departures from ${coupon.departure_date_from}`,
      };
    }
    if (coupon.departure_date_to && depYmd > String(coupon.departure_date_to).slice(0, 10)) {
      return {
        eligible: false,
        reason: `Valid for departures up to ${coupon.departure_date_to}`,
      };
    }
  }

  if (coupon.booking_type !== "both" && coupon.booking_type !== bookingMode) {
    return {
      eligible: false,
      reason: `Valid only for ${coupon.booking_type === "group" ? "Group" : "Custom Cab"} bookings`,
    };
  }

  if (bookingMode === "group" && coupon.variant_filter && coupon.variant_filter.toLowerCase() !== "any") {
    if (!variantName.toLowerCase().includes(coupon.variant_filter.toLowerCase())) {
      return { eligible: false, reason: `Valid only for ${coupon.variant_filter} variant` };
    }
  }

  if (coupon.applies_to === "specific") {
    const ids = coupon.package_ids || [];
    if (!ids.includes(pkg.id)) {
      return { eligible: false, reason: "Not applicable to this package" };
    }
  } else if (coupon.applies_to === "category") {
    if ((coupon.target_category || "").toLowerCase() !== (pkg.category || "").toLowerCase()) {
      return { eligible: false, reason: `Valid only for ${coupon.target_category} packages` };
    }
  } else if (coupon.applies_to === "destination") {
    if (!(pkg.destination || "").toLowerCase().includes((coupon.target_destination || "").toLowerCase())) {
      return { eligible: false, reason: `Valid only for ${coupon.target_destination}` };
    }
  }

  if (coupon.min_pax && Number(coupon.min_pax) > 1 && pax < Number(coupon.min_pax)) {
    return {
      eligible: false,
      reason: `This code needs ${coupon.min_pax} or more travelers`,
    };
  }

  const minAmt = Number(coupon.min_booking_amount || 0);
  if (minAmt > 0 && amountBeforeCoupon < minAmt) {
    return {
      eligible: false,
      reason: `Minimum booking amount ₹${minAmt.toLocaleString("en-IN")} required`,
    };
  }

  return { eligible: true };
}

export function usePricing({
  pkg,
  coupons,
  groupTiers = [],
  bookingMode,
  variantName,
  regularUnitPrice,
  effectiveUnitPrice,
  pax,
  customVehiclePrice,
}: UsePricingArgs) {
  const [appliedCode, setAppliedCode] = useState<string>("");
  const [manuallyRemoved, setManuallyRemoved] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponWarning, setCouponWarning] = useState<string | null>(null);

  useEffect(() => {
    syncServerTimeOffset();
  }, []);

  // 1. Regular price -> 2. Package discounted price
  const baseAmount =
    bookingMode === "group"
      ? Math.max(0, Number(regularUnitPrice) * Math.max(1, pax))
      : Math.max(0, Number(customVehiclePrice));

  const afterPkgDiscount =
    bookingMode === "group"
      ? Math.max(0, Number(effectiveUnitPrice) * Math.max(1, pax))
      : Math.max(0, Number(customVehiclePrice));

  const packageDiscount = Math.max(0, baseAmount - afterPkgDiscount);

  // 3. Automatic group discount tier (if delivery_mode = 'automatic')
  const bestAutoGroupTier = useMemo(() => {
    if (bookingMode !== "group") return null;
    const activeAuto = groupTiers
      .filter((t) => t.is_active !== false && t.delivery_mode === "automatic" && pax >= Number(t.min_pax))
      .map((t) => ({ tier: t, saving: computeGroupTierSaving(t, afterPkgDiscount, pax) }))
      .filter((x) => x.saving > 0)
      .sort((a, b) => b.saving - a.saving);
    return activeAuto[0] || null;
  }, [groupTiers, bookingMode, pax, afterPkgDiscount]);

  const rawGroupDiscount = bestAutoGroupTier?.saving || 0;
  const afterAutoGroup = Math.max(0, afterPkgDiscount - rawGroupDiscount);

  const nowMs = getServerNowMs();

  // All eligible auto_display coupons
  const eligibleCoupons = useMemo(() => {
    return coupons
      .filter((c) => c.auto_display !== false)
      .map((c) => ({
        coupon: c,
        check: isCouponEligible(c, pkg, bookingMode, variantName, afterAutoGroup, nowMs, pax),
        saving: computeCouponSaving(c, afterAutoGroup, pax),
      }))
      .filter((x) => x.check.eligible && x.saving > 0)
      .sort((a, b) => {
        if (b.saving !== a.saving) return b.saving - a.saving;
        return Number(b.coupon.priority || 0) - Number(a.coupon.priority || 0);
      });
  }, [coupons, pkg, bookingMode, variantName, afterAutoGroup, nowMs, pax]);

  // Group coupon nudges when pax < min_pax
  const groupCouponNudges = useMemo(() => {
    if (bookingMode !== "group") return [];
    return coupons
      .filter((c) => c.auto_display !== false && c.min_pax && Number(c.min_pax) > pax)
      .map((c) => {
        const needed = Number(c.min_pax) - pax;
        const hypotheticalTotal = Number(effectiveUnitPrice) * Number(c.min_pax);
        const checkAtMin = isCouponEligible(c, pkg, bookingMode, variantName, hypotheticalTotal, nowMs, Number(c.min_pax));
        if (!checkAtMin.eligible) return null;
        return {
          coupon: c,
          needed,
          savingAtMin: computeCouponSaving(c, hypotheticalTotal, Number(c.min_pax)),
        };
      })
      .filter(Boolean) as { coupon: PublicCoupon; needed: number; savingAtMin: number }[];
  }, [coupons, bookingMode, pax, effectiveUnitPrice, pkg, variantName, nowMs]);

  const bestOffer = eligibleCoupons[0] || null;

  // Auto-apply best auto_apply coupon when eligible and not manually removed
  useEffect(() => {
    if (appliedCode || manuallyRemoved) return;
    const autoCandidate = eligibleCoupons.find((e) => e.coupon.auto_apply);
    if (autoCandidate) {
      setAppliedCode(autoCandidate.coupon.code);
      setCouponWarning(null);
    }
  }, [eligibleCoupons, appliedCode, manuallyRemoved]);

  const appliedCouponObj = useMemo(() => {
    if (!appliedCode) return null;
    return coupons.find((c) => c.code.toUpperCase() === appliedCode.toUpperCase()) || null;
  }, [appliedCode, coupons]);

  useEffect(() => {
    if (!appliedCode || !appliedCouponObj) return;
    const check = isCouponEligible(appliedCouponObj, pkg, bookingMode, variantName, afterAutoGroup, getServerNowMs(), pax);
    if (!check.eligible) {
      setAppliedCode("");
      setCouponWarning(`Coupon ${appliedCouponObj.code} removed: ${check.reason}`);
    }
  }, [appliedCode, appliedCouponObj, pkg, bookingMode, variantName, afterAutoGroup, pax]);

  // 4. Resolve Automatic Group Tier vs Coupon (non-combinable unless tier.combinable = true)
  const { groupDiscount, couponDiscount, couponWingCredits } = useMemo(() => {
    if (!appliedCouponObj) {
      return { groupDiscount: rawGroupDiscount, couponDiscount: 0, couponWingCredits: 0 };
    }
    const check = isCouponEligible(appliedCouponObj, pkg, bookingMode, variantName, afterAutoGroup, getServerNowMs(), pax);
    if (!check.eligible) {
      return { groupDiscount: rawGroupDiscount, couponDiscount: 0, couponWingCredits: 0 };
    }

    const isWingCreditsOnly = appliedCouponObj.reward_type === "wing_credits";
    const isBoth = appliedCouponObj.reward_type === "both";
    const bonusCredits = isBoth ? Math.max(0, Math.round(Number(appliedCouponObj.bonus_wing_credits || 0))) : 0;
    const canCombine = !bestAutoGroupTier || Boolean(bestAutoGroupTier.tier.combinable);

    if (canCombine) {
      const benefit = computeCouponSaving(appliedCouponObj, afterAutoGroup, pax);
      return {
        groupDiscount: rawGroupDiscount,
        couponDiscount: isWingCreditsOnly ? 0 : benefit,
        couponWingCredits: isWingCreditsOnly ? benefit : bonusCredits,
      };
    }

    // Non-combinable: compare automatic group tier vs coupon on afterPkgDiscount, pick higher saving
    const couponOnPkgPrice = computeCouponSaving(appliedCouponObj, afterPkgDiscount, pax);
    if (couponOnPkgPrice >= rawGroupDiscount) {
      return {
        groupDiscount: 0,
        couponDiscount: isWingCreditsOnly ? 0 : couponOnPkgPrice,
        couponWingCredits: isWingCreditsOnly ? couponOnPkgPrice : bonusCredits,
      };
    }
    return { groupDiscount: rawGroupDiscount, couponDiscount: 0, couponWingCredits: 0 };
  }, [appliedCouponObj, pkg, bookingMode, variantName, afterAutoGroup, afterPkgDiscount, rawGroupDiscount, bestAutoGroupTier, pax]);

  const finalTotal = Math.max(0, afterPkgDiscount - groupDiscount - couponDiscount);
  const savingsTotal = packageDiscount + groupDiscount + couponDiscount;
  const savingsPercent = baseAmount > 0 ? Math.round((savingsTotal / baseAmount) * 100) : 0;

  const applyCouponCode = useCallback(
    async (rawCode: string): Promise<boolean> => {
      const clean = rawCode.trim().toUpperCase();
      setCouponError(null);
      setCouponWarning(null);
      if (!clean) {
        setCouponError("Please enter a coupon code");
        return false;
      }

      let found = coupons.find((c) => c.code.toUpperCase() === clean) || null;
      if (!found) {
        const { data } = await supabase
          .from("coupons" as any)
          .select("*")
          .eq("code", clean)
          .eq("status", "active")
          .maybeSingle();
        if (data) {
          const { data: mapRows } = await supabase
            .from("coupon_packages" as any)
            .select("package_id")
            .eq("coupon_id", (data as any).id);
          found = { ...(data as any), package_ids: (mapRows || []).map((r: any) => r.package_id) };
        }
      }

      if (!found) {
        setCouponError("Invalid or inactive coupon code");
        return false;
      }

      const check = isCouponEligible(found, pkg, bookingMode, variantName, afterAutoGroup, getServerNowMs(), pax);
      if (!check.eligible) {
        setCouponError(check.reason || "Coupon is not applicable");
        return false;
      }

      setAppliedCode(found.code);
      setManuallyRemoved(false);
      return true;
    },
    [coupons, pkg, bookingMode, variantName, afterAutoGroup, pax]
  );

  const removeCoupon = useCallback(() => {
    setAppliedCode("");
    setManuallyRemoved(true);
    setCouponError(null);
    setCouponWarning(null);
  }, []);

  return {
    baseAmount,
    packageDiscount,
    afterPkgDiscount,
    groupDiscount,
    appliedGroupTier: groupDiscount > 0 ? bestAutoGroupTier?.tier || null : null,
    couponDiscount,
    couponWingCredits,
    finalTotal,
    savingsTotal,
    savingsPercent,
    bestOffer,
    eligibleCoupons,
    groupCouponNudges,
    appliedCoupon: appliedCouponObj,
    couponError,
    couponWarning,
    applyCouponCode,
    removeCoupon,
  };
}
