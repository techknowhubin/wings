/**
 * Server-Side Startup Community Membership & Discount Validation Edge Function.
 * Prevents client-side tampering with membership discounts, caps, and usage limits.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ eligible: false, reason: "Authentication required" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

    const userClient = createClient(supabaseUrl, anonKey || serviceKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const {
      data: { user },
      error: authErr,
    } = await userClient.auth.getUser();
    if (authErr || !user) return json({ eligible: false, reason: "Unauthorized" }, 401);

    const body = await req.json().catch(() => ({}));
    const serviceCategory = String(body?.serviceCategory || "").trim();
    const bookingAmount = Number(body?.bookingAmount || 0);
    const city = String(body?.city || "").trim().toLowerCase();
    const hasExistingCoupon = Boolean(body?.hasExistingCoupon);

    if (!serviceCategory || bookingAmount <= 0) {
      return json({ eligible: false, reason: "Invalid serviceCategory or bookingAmount" }, 400);
    }

    const admin = createClient(supabaseUrl, serviceKey);

    const [{ data: member }, { data: settings }] = await Promise.all([
      admin
        .from("startup_members")
        .select("*, plan:startup_membership_plans(*)")
        .eq("user_id", user.id)
        .maybeSingle(),
      admin.from("startup_community_settings").select("*").eq("id", 1).maybeSingle(),
    ]);

    if (!member || !["active", "trial"].includes(member.membership_status)) {
      return json({ eligible: false, reason: "No active Startup Community membership" });
    }

    if (settings?.require_verification_for_benefits && member.verification_status !== "approved") {
      return json({ eligible: false, reason: "Membership verification pending" });
    }

    // Check active subscription expiry
    const { data: activeSub } = await admin
      .from("startup_subscriptions")
      .select("id, status, expires_at")
      .eq("user_id", user.id)
      .in("status", ["active", "trial", "grace"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (activeSub?.expires_at && new Date(activeSub.expires_at) < new Date()) {
      return json({ eligible: false, reason: "Membership subscription has expired" });
    }

    if (!member.plan_id) {
      return json({ eligible: false, reason: "No membership plan assigned" });
    }

    const { data: rule } = await admin
      .from("startup_discount_rules")
      .select("*")
      .eq("plan_id", member.plan_id)
      .eq("service_category", serviceCategory)
      .eq("is_active", true)
      .maybeSingle();

    if (!rule) {
      return json({ eligible: false, reason: "No active discount rule for this service" });
    }

    if (hasExistingCoupon && !rule.allow_coupon_stacking) {
      return json({
        eligible: false,
        reason: "Membership discount cannot stack with another promo coupon",
      });
    }

    if (bookingAmount < Number(rule.min_booking_amount || 0)) {
      return json({
        eligible: false,
        reason: `Minimum booking of ₹${rule.min_booking_amount} required`,
      });
    }

    if (Array.isArray(rule.applicable_cities) && rule.applicable_cities.length > 0 && city) {
      const cityMatch = rule.applicable_cities.some(
        (c: string) => c.trim().toLowerCase() === city
      );
      if (!cityMatch) {
        return json({ eligible: false, reason: "Not applicable in selected city" });
      }
    }

    if (rule.usage_limit_per_month) {
      const monthStart = new Date();
      monthStart.setDate(1);
      monthStart.setHours(0, 0, 0, 0);
      const { count } = await admin
        .from("startup_redemptions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("service_category", serviceCategory)
        .gte("created_at", monthStart.toISOString());

      if ((count || 0) >= Number(rule.usage_limit_per_month)) {
        return json({
          eligible: false,
          reason: `Monthly usage limit (${rule.usage_limit_per_month}) reached`,
        });
      }
    }

    let rawDiscount = 0;
    if (rule.discount_type === "percentage") {
      rawDiscount = (bookingAmount * Number(rule.discount_value || 0)) / 100;
    } else if (rule.discount_type === "fixed_amount") {
      rawDiscount = Number(rule.discount_value || 0);
    } else if (rule.discount_type === "fixed_member_fare") {
      rawDiscount = Math.max(0, bookingAmount - Number(rule.discount_value || 0));
    }

    if (rule.max_discount_amount != null && Number(rule.max_discount_amount) > 0) {
      rawDiscount = Math.min(rawDiscount, Number(rule.max_discount_amount));
    }

    // 90-day free trial ceiling
    if (member.membership_status === "trial" && settings?.intro_pass_discount_ceiling) {
      rawDiscount = Math.min(rawDiscount, Number(settings.intro_pass_discount_ceiling));
    }

    const discountAmount = Math.min(bookingAmount, Math.round(rawDiscount * 100) / 100);
    const finalAmount = Math.max(0, Math.round((bookingAmount - discountAmount) * 100) / 100);

    return json({
      eligible: discountAmount > 0,
      memberCode: member.member_code,
      planName: member.plan?.name,
      discountAmount,
      finalAmount,
      rule,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return json({ eligible: false, error: msg }, 500);
  }
});
