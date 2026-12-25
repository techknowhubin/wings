import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function errorJson(message: string, status = 400) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const RAZORPAY_KEY_ID = Deno.env.get("RAZORPAY_KEY_ID");
    if (!RAZORPAY_KEY_ID) throw new Error("RAZORPAY_KEY_ID is not configured");
    const RAZORPAY_KEY_SECRET = Deno.env.get("RAZORPAY_KEY_SECRET");
    if (!RAZORPAY_KEY_SECRET) throw new Error("RAZORPAY_KEY_SECRET is not configured");

    const body = await req.json();
    const {
      amount,
      currency = "INR",
      receipt,
      notes,
      booking_id,
      // Optional server-side package validation fields
      packageId,
      departureId,
      couponCode,
      paxCount,
      bookingMode,
      variantName,
      paymentType = "full",
      usedWingCredits = 0,
      userId,
      customerEmail,
      customerPhone,
    } = body;

    if (!amount || typeof amount !== "number" || amount <= 0) {
      return errorJson("Invalid amount", 400);
    }

    // Server-side package cutoff, seats, and coupon validation
    if (packageId) {
      const supabaseUrl = Deno.env.get("SUPABASE_URL");
      const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (supabaseUrl && serviceKey) {
        const admin = createClient(supabaseUrl, serviceKey);
        const now = new Date();

        const { data: pkg } = await admin
          .from("tour_packages")
          .select("id, category, destination, booking_cutoff_days, booking_cutoff_time")
          .eq("id", packageId)
          .maybeSingle();

        if (!pkg) return errorJson("Package not found", 404);

        // 1. Validate departure cutoff & seats
        if (departureId) {
          const { data: dep } = await admin
            .from("package_departures")
            .select("id, departure_date, capacity, booked_seats, status, booking_closes_at")
            .eq("id", departureId)
            .maybeSingle();

          if (!dep) return errorJson("Selected departure date not found", 404);

          if (dep.status === "closed" || dep.status === "cancelled") {
            return errorJson("Bookings are closed for this departure date.", 400);
          }

          if (dep.booking_closes_at && now > new Date(dep.booking_closes_at)) {
            return errorJson("Booking cutoff has passed for this departure date. Please pick another date.", 400);
          }

          const seatsLeft = Math.max(0, Number(dep.capacity) - Number(dep.booked_seats || 0));
          const requestedPax = Number(paxCount || 1);
          if (dep.status === "sold_out" || requestedPax > seatsLeft) {
            return errorJson(`Only ${seatsLeft} seat(s) available for this departure.`, 400);
          }
        }

        // 2. Re-validate coupon if supplied
        if (couponCode) {
          const cleanCode = String(couponCode).trim().toUpperCase();
          const { data: coupon } = await admin
            .from("coupons")
            .select("*")
            .eq("code", cleanCode)
            .maybeSingle();

          if (!coupon || coupon.status !== "active") {
            return errorJson(`Coupon ${cleanCode} is invalid or paused.`, 400);
          }
          if (now < new Date(coupon.valid_from) || now > new Date(coupon.valid_to)) {
            return errorJson(`Coupon ${cleanCode} has expired.`, 400);
          }
          if (coupon.booking_type !== "both" && bookingMode && coupon.booking_type !== bookingMode) {
            return errorJson(`Coupon ${cleanCode} is not valid for ${bookingMode} bookings.`, 400);
          }
          if (
            bookingMode === "group" &&
            coupon.variant_filter &&
            coupon.variant_filter.toLowerCase() !== "any" &&
            variantName &&
            !String(variantName).toLowerCase().includes(coupon.variant_filter.toLowerCase())
          ) {
            return errorJson(`Coupon ${cleanCode} is only valid for ${coupon.variant_filter} variant.`, 400);
          }
          if (coupon.applies_to === "specific") {
            const { data: mapRow } = await admin
              .from("coupon_packages")
              .select("id")
              .eq("coupon_id", coupon.id)
              .eq("package_id", packageId)
              .maybeSingle();
            if (!mapRow) return errorJson(`Coupon ${cleanCode} is not valid for this package.`, 400);
          }

          // Check total usage limit
          if (coupon.total_usage_limit) {
            const { count: totalUsed } = await admin
              .from("coupon_redemptions")
              .select("*", { count: "exact", head: true })
              .eq("coupon_id", coupon.id);
            if ((totalUsed || 0) >= coupon.total_usage_limit) {
              return errorJson(`Coupon ${cleanCode} usage limit has been reached.`, 400);
            }
          }

          // Check per-user limit & first-booking-only
          if (userId) {
            if (coupon.per_user_limit) {
              const { count: userUsed } = await admin
                .from("coupon_redemptions")
                .select("*", { count: "exact", head: true })
                .eq("coupon_id", coupon.id)
                .eq("user_id", userId);
              if ((userUsed || 0) >= coupon.per_user_limit) {
                return errorJson(`You have already reached the usage limit for ${cleanCode}.`, 400);
              }
            }
            if (coupon.first_booking_only) {
              const { count: priorBookings } = await admin
                .from("package_bookings")
                .select("*", { count: "exact", head: true })
                .eq("user_id", userId)
                .in("booking_status", ["confirmed", "completed"]);
              if ((priorBookings || 0) > 0) {
                return errorJson(`Coupon ${cleanCode} is valid on your first booking only.`, 400);
              }
            }
          } else if (customerEmail || customerPhone) {
            if (coupon.per_user_limit) {
              const filterField = customerEmail ? "customer_email" : "customer_phone";
              const filterVal = customerEmail || customerPhone;
              const { count: guestUsed } = await admin
                .from("coupon_redemptions")
                .select("*", { count: "exact", head: true })
                .eq("coupon_id", coupon.id)
                .eq(filterField, filterVal);
              if ((guestUsed || 0) >= coupon.per_user_limit) {
                return errorJson(`Usage limit reached for ${cleanCode}.`, 400);
              }
            }
          }

          if (coupon.min_pax && Number(coupon.min_pax) > 1 && Number(paxCount || 1) < Number(coupon.min_pax)) {
            return errorJson(`This code needs ${coupon.min_pax} or more travelers.`, 400);
          }
        }

        // 4. Server-side pricing recomputation & 10% Wing Credits cap
        const pax = Math.max(1, Number(paxCount || 1));
        const { data: pkgRow } = await admin
          .from("tour_packages")
          .select("id, adult_price")
          .eq("id", packageId)
          .maybeSingle();

        let afterPkgDiscount = 0;
        if ((bookingMode || "group") === "group") {
          const { data: variantRows } = await admin
            .from("package_variants")
            .select("name, regular_price, discounted_price")
            .eq("package_id", packageId);
          const matchedVar = (variantRows || []).find(
            (v: any) => !variantName || v.name.toLowerCase() === String(variantName).toLowerCase()
          ) || (variantRows || [])[0];
          const unitEff = matchedVar
            ? (matchedVar.discounted_price && Number(matchedVar.discounted_price) > 0
                ? Number(matchedVar.discounted_price)
                : Number(matchedVar.regular_price))
            : Number(pkgRow?.adult_price || 0);
          afterPkgDiscount = Math.max(0, unitEff * pax);
        } else {
          // Custom cab pricing comes from package_custom_vehicles
          const { data: vehRows } = await admin
            .from("package_custom_vehicles")
            .select("price")
            .eq("package_id", packageId)
            .eq("enabled", true);
          if (vehRows && vehRows.length > 0) {
            afterPkgDiscount = Number(vehRows[0].price || 0);
          }
        }

        if (afterPkgDiscount > 0) {
          // Automatic group tiers
          let rawGroupDiscount = 0;
          let autoTierCombinable = true;
          if ((bookingMode || "group") === "group") {
            const { data: tierRows } = await admin
              .from("package_group_discount_tiers")
              .select("*")
              .eq("package_id", packageId)
              .eq("is_active", true)
              .eq("delivery_mode", "automatic")
              .lte("min_pax", pax);
            for (const t of tierRows || []) {
              const s = t.discount_type === "percent"
                ? Math.round((afterPkgDiscount * Number(t.discount_value)) / 100)
                : t.pax_discount_basis === "per_pax"
                  ? Math.round(Number(t.discount_value) * pax)
                  : Math.round(Number(t.discount_value));
              if (s > rawGroupDiscount) {
                rawGroupDiscount = Math.min(s, afterPkgDiscount);
                autoTierCombinable = Boolean(t.combinable);
              }
            }
          }

          let appliedGroupDiscount = rawGroupDiscount;
          let appliedCouponDiscount = 0;

          if (couponCode) {
            const { data: cRow } = await admin
              .from("coupons")
              .select("*")
              .eq("code", String(couponCode).trim().toUpperCase())
              .maybeSingle();
            if (cRow && cRow.reward_type !== "wing_credits") {
              const basisAmt = autoTierCombinable ? Math.max(0, afterPkgDiscount - rawGroupDiscount) : afterPkgDiscount;
              if (cRow.min_booking_amount && basisAmt < Number(cRow.min_booking_amount)) {
                return errorJson(`Minimum booking amount ₹${cRow.min_booking_amount} required for ${cRow.code}.`, 400);
              }
              let cSav = cRow.type === "percent"
                ? Math.round((basisAmt * Number(cRow.value)) / 100)
                : cRow.pax_discount_basis === "per_pax"
                  ? Math.round(Number(cRow.value) * pax)
                  : Math.round(Number(cRow.value));
              if (cRow.type === "percent" && cRow.max_discount_cap && Number(cRow.max_discount_cap) > 0) {
                cSav = Math.min(cSav, Number(cRow.max_discount_cap));
              }
              cSav = Math.max(0, Math.min(cSav, basisAmt));

              if (autoTierCombinable) {
                appliedCouponDiscount = cSav;
              } else if (cSav >= rawGroupDiscount) {
                appliedGroupDiscount = 0;
                appliedCouponDiscount = cSav;
              }
            }
          }

          const serverGrandTotal = Math.max(0, afterPkgDiscount - appliedGroupDiscount - appliedCouponDiscount);
          const serverPayNowBase = paymentType === "partial" ? Math.round(serverGrandTotal * 0.5) : serverGrandTotal;

          // Enforce max 10% Wing Credits cap
          const { data: ws } = await admin
            .from("wallet_settings")
            .select("max_redemption_percentage")
            .limit(1)
            .maybeSingle();
          const maxPct = Math.min(10, Math.max(0, Number(ws?.max_redemption_percentage ?? 10)));
          const maxAllowedCredits = Math.round(serverPayNowBase * (maxPct / 100) * 100) / 100;
          const reqCredits = Math.max(0, Number(usedWingCredits || 0));

          if (reqCredits > maxAllowedCredits + 0.01) {
            return errorJson(`Wing Credits exceed the ${maxPct}% maximum cap (max ₹${maxAllowedCredits}).`, 400);
          }

          if (reqCredits > 0 && userId) {
            const { data: wRow } = await admin
              .from("wallets")
              .select("balance")
              .eq("user_id", userId)
              .maybeSingle();
            if (Number(wRow?.balance || 0) < reqCredits) {
              return errorJson("Insufficient Wing Credits balance.", 400);
            }
          }

          const expectedFinal = Math.max(0, serverPayNowBase - reqCredits);
          // Only enforce exact match on group mode (custom cab has multiple vehicle types)
          if ((bookingMode || "group") === "group" && Math.abs(amount - expectedFinal) > 2) {
            return errorJson(
              `Price mismatch detected (expected ₹${expectedFinal}, got ₹${amount}). Please refresh and try again.`,
              400
            );
          }
        }
      }
    }

    // Razorpay expects amount in paise
    const amountInPaise = Math.round(amount * 100);
    const credentials = btoa(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`);

    const orderNotes: Record<string, string> = {
      ...(notes && typeof notes === "object" ? notes : {}),
      ...(booking_id ? { booking_id: String(booking_id) } : {}),
    };

    const response = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountInPaise,
        currency,
        receipt: receipt || `receipt_${Date.now()}`,
        notes: orderNotes,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("Razorpay API error:", data);
      throw new Error(`Razorpay order creation failed [${response.status}]: ${JSON.stringify(data)}`);
    }

    return new Response(JSON.stringify(data), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    console.error("Error creating Razorpay order:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
