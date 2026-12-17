import { supabase } from "@/integrations/supabase/client";
import type { MarqueeConfig, MarqueeCouponSource } from "@/lib/themeConfig";

export interface MarqueeCouponItem {
  code: string;
  source: "experiences" | "other";
  moduleLabel: string;
  benefitText: string;
}

export function formatMarqueeCouponText(c: MarqueeCouponItem): string {
  const scope = c.source === "experiences" ? "Experiences" : c.moduleLabel;
  return `${c.benefitText} on ${scope} • Use code: ${c.code}`;
}

export function filterMarqueeCoupons(
  coupons: MarqueeCouponItem[],
  config: Pick<MarqueeConfig, "couponSource" | "selectedCouponCodes" | "excludedCouponCodes">
): MarqueeCouponItem[] {
  const excluded = new Set((config.excludedCouponCodes || []).map((c) => c.toUpperCase()));
  const included = new Set((config.selectedCouponCodes || []).map((c) => c.toUpperCase()));

  return coupons.filter((c) => {
    if (config.couponSource !== "all" && c.source !== config.couponSource) return false;
    const upper = c.code.toUpperCase();
    if (excluded.has(upper)) return false;
    if (included.size > 0 && !included.has(upper)) return false;
    return true;
  });
}

const MARQUEE_COUPONS_CACHE_KEY = "wings_marquee_coupons_cache_v1";

export function readCachedMarqueeCoupons(): MarqueeCouponItem[] {
  try {
    const raw = localStorage.getItem(MARQUEE_COUPONS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function fetchMarqueeCoupons(
  sourceFilter: MarqueeCouponSource = "all"
): Promise<MarqueeCouponItem[]> {
  const results: MarqueeCouponItem[] = [];
  const seenCodes = new Set<string>();
  const nowMs = Date.now();

  if (sourceFilter === "all" || sourceFilter === "experiences") {
    let pkgCoupons: any[] = [];
    const { data: viewCoupons, error: viewErr } = await supabase
      .from("public_coupons" as any)
      .select("*");
    if (!viewErr && Array.isArray(viewCoupons) && viewCoupons.length > 0) {
      pkgCoupons = viewCoupons;
    } else {
      const { data: directCoupons } = await supabase
        .from("coupons" as any)
        .select("*")
        .eq("status", "active");
      if (Array.isArray(directCoupons)) {
        pkgCoupons = directCoupons.filter(
          (c: any) => !c.valid_to || new Date(c.valid_to).getTime() >= nowMs
        );
      }
    }

    for (const c of pkgCoupons) {
      const code = String(c.code || "").trim().toUpperCase();
      if (!code || seenCodes.has(code)) continue;
      seenCodes.add(code);

      const isFlat = c.type === "flat";
      const val = Number(c.value || 0);
      const isCredits = c.reward_type === "wing_credits";
      const benefitText = isFlat
        ? `₹${val.toLocaleString("en-IN")} ${isCredits ? "Wing Credits" : "OFF"}`
        : `${val}% ${isCredits ? "Wing Credits" : "OFF"}`;

      results.push({
        code,
        source: "experiences",
        moduleLabel: "Experiences",
        benefitText,
      });
    }
  }

  if (sourceFilter === "all" || sourceFilter === "other") {
    const { data: hostCoupons } = await supabase
      .from("host_coupons" as any)
      .select(
        "id,code,discount_percent,discount_type,discount_value,listing_types,is_active,ends_at,is_platform_offer,title"
      )
      .eq("is_active", true);

    for (const c of (hostCoupons || []) as any[]) {
      if (c.ends_at && new Date(c.ends_at).getTime() < nowMs) continue;
      const code = String(c.code || "").trim().toUpperCase();
      if (!code || seenCodes.has(code)) continue;
      seenCodes.add(code);

      const isFlat = c.discount_type === "flat";
      const val = Number(isFlat ? c.discount_value : c.discount_percent ?? c.discount_value ?? 0);
      const benefitText = isFlat
        ? `₹${val.toLocaleString("en-IN")} OFF`
        : `${val}% OFF`;

      const types =
        Array.isArray(c.listing_types) && c.listing_types.length > 0
          ? c.listing_types
              .map((t: string) => t.charAt(0).toUpperCase() + t.slice(1).replace(/_/g, " "))
              .join(", ")
          : "Stays & Cabs";

      results.push({
        code,
        source: "other",
        moduleLabel: types,
        benefitText,
      });
    }
  }

  if (sourceFilter === "all") {
    try {
      localStorage.setItem(MARQUEE_COUPONS_CACHE_KEY, JSON.stringify(results));
    } catch {
      /* ignore storage errors */
    }
  }

  return results;
}
