/**
 * verify-package-payment
 * Verifies Razorpay signature for package bookings and marks the booking confirmed.
 * Mirrors verify-razorpay-payment but targets package_bookings instead of bookings.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";
import { encodeHex } from "https://deno.land/std@0.208.0/encoding/hex.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin":  "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function hmacSha256(key: string, message: string): Promise<string> {
  const encoder   = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw", encoder.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(message));
  return encodeHex(sig);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      booking_id,
      used_wing_credits,
      amount_paid,
      referral_code,
    } = await req.json();

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !booking_id) {
      return json({ error: "Missing required payment parameters" }, 400);
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Fetch the pending package booking
    const { data: booking, error: fetchErr } = await admin
      .from("package_bookings")
      .select("id, user_id, package_id, total_amount, payment_status, booking_status")
      .eq("id", booking_id)
      .single();

    if (fetchErr || !booking) {
      return json({ error: "Booking not found" }, 404);
    }
    if (booking.payment_status === "completed") {
      return json({ error: "Payment already processed" }, 409);
    }
    if (booking.booking_status === "cancelled") {
      return json({ error: "Cannot process payment for a cancelled booking" }, 400);
    }

    // Verify Razorpay HMAC signature — mock payments ONLY when explicitly enabled
    const ALLOW_MOCK_PAYMENTS = Deno.env.get("ALLOW_MOCK_PAYMENTS") === "true";
    const isMock =
      razorpay_payment_id.startsWith("pay_mock_") ||
      razorpay_signature.startsWith("sig_mock_") ||
      razorpay_order_id.startsWith("order_mock_");

    if (isMock && !ALLOW_MOCK_PAYMENTS) {
      return json({ error: "Mock payments are disabled" }, 400);
    }

    if (!isMock) {
      const secret = Deno.env.get("RAZORPAY_KEY_SECRET");
      if (!secret) throw new Error("RAZORPAY_KEY_SECRET not configured");

      const expected = await hmacSha256(secret, `${razorpay_order_id}|${razorpay_payment_id}`);
      if (expected !== razorpay_signature) {
        const failureReason = "Payment verification failed: invalid signature";
        const now = new Date().toISOString();

        await admin.from("package_bookings").update({
          payment_status:        "failed",
          booking_status:        "failed",
          failure_reason:        failureReason,
          payment_attempted_at:  now,
          payment_failure_count: ((booking as any).payment_failure_count ?? 0) + 1,
        }).eq("id", booking_id);

        await admin.from("payment_attempts").insert({
          booking_id,
          booking_table:      "package_bookings",
          payment_gateway:    "razorpay",
          gateway_order_id:   razorpay_order_id,
          gateway_payment_id: razorpay_payment_id,
          amount:             booking.total_amount,
          status:             "failed",
          failure_reason:     failureReason,
          attempted_by:       booking.user_id,
        }).select().maybeSingle();

        await admin.from("notifications").insert({
          user_id: booking.user_id,
          type:    "payment",
          title:   "Payment Verification Failed",
          message: "Your package payment could not be verified. Please try again or contact support.",
          link:    "/profile/bookings",
        });

        return json({ error: "Invalid payment signature" }, 400);
      }
    }

    // Mark booking as confirmed
    const { data: updated, error: updateErr } = await admin
      .from("package_bookings")
      .update({
        payment_status:    "completed",
        booking_status:    "confirmed",
        payment_id:        razorpay_payment_id,
        amount_paid:       amount_paid ?? 0,
        wing_credits_used: used_wing_credits ?? 0,
      })
      .eq("id", booking_id)
      .select()
      .single();

    if (updateErr) throw updateErr;

    // Record successful payment attempt
    await admin.from("payment_attempts").insert({
      booking_id,
      booking_table:      "package_bookings",
      payment_gateway:    "razorpay",
      gateway_order_id:   razorpay_order_id,
      gateway_payment_id: razorpay_payment_id,
      amount:             booking.total_amount,
      status:             "success",
      attempted_by:       booking.user_id,
    }).select().maybeSingle();

    // Notify traveller of confirmed package booking
    await admin.from("notifications").insert({
      user_id: booking.user_id,
      type:    "booking",
      title:   "Package Booking Confirmed!",
      message: `Your package booking is confirmed and payment received. Booking ID: ${booking_id.slice(0, 8).toUpperCase()}`,
      link:    "/profile/bookings",
    });

    // Record payment in package_payments
    await admin.from("package_payments").insert({
      booking_id,
      amount:         booking.total_amount,
      payment_method: "Razorpay",
      transaction_id: razorpay_payment_id,
      status:         "completed",
    }).select().single();

    // Deduct Wing Credits atomically (non-fatal)
    if (used_wing_credits && used_wing_credits > 0) {
      try {
        const { error: credErr } = await admin.rpc("redeem_wing_credits_for_package_booking", {
          p_user_id:    booking.user_id,
          p_booking_id: booking_id,
          p_amount:     Math.abs(used_wing_credits),
        });
        if (credErr) throw credErr;
      } catch (credErr) {
        console.error("[verify-package-payment] Wing credits deduction failed (non-fatal):", credErr);
      }
    }

    // Award Wing Credits for this package booking (non-fatal, idempotent)
    let wingCreditsEarned = 0;
    try {
      const { data: earnedData, error: earnErr } = await admin.rpc("award_package_booking_credits", {
        p_booking_id: booking_id,
      });
      if (earnErr) throw earnErr;
      wingCreditsEarned = Number(earnedData || 0);
    } catch (earnErr) {
      console.error("[verify-package-payment] Wing credits award failed (non-fatal):", earnErr);
    }

    // Partner referral tracking (non-fatal, 30-day + cross-device + fraud check)
    try {
      let effectiveRefCode = typeof referral_code === "string" ? referral_code.trim().toUpperCase() : "";
      if (!effectiveRefCode && booking.user_id) {
        const { data: prof } = await admin
          .from("profiles")
          .select("partner_referral_code, partner_referral_expires_at")
          .eq("id", booking.user_id)
          .maybeSingle();
        if (prof?.partner_referral_code && prof?.partner_referral_expires_at && new Date(prof.partner_referral_expires_at) > new Date()) {
          effectiveRefCode = String(prof.partner_referral_code).trim().toUpperCase();
        }
      }

      if (effectiveRefCode) {
        const { data: partner } = await admin
          .from("referral_partners")
          .select("id, commission_rate, is_active, total_referrals, total_revenue, total_commission, partner_phone, owner_user_id")
          .or(`qr_tracking_id.eq.${effectiveRefCode},referral_id.eq.${effectiveRefCode}`)
          .eq("is_active", true)
          .maybeSingle();

        if (partner) {
          // Commission is calculated strictly on real money paid excluding GST, discounts & Wing Credits
          const amount     = Math.max(0, Number(booking.total_amount ?? 0) - Number(booking.gst_amount ?? 0));
          const pct        = Number(partner.commission_rate ?? 2.5);
          const commission = Math.round((amount * pct / 100) * 100) / 100;

          let isSelfReferral = false;
          if (partner.owner_user_id && partner.owner_user_id === booking.user_id) {
            isSelfReferral = true;
          } else if (booking.user_id) {
            const { data: custProf } = await admin
              .from("profiles")
              .select("phone")
              .eq("id", booking.user_id)
              .maybeSingle();
            const norm = (v?: string | null) => (v || "").replace(/[^0-9]/g, "").slice(-10);
            if (norm(custProf?.phone) && norm(custProf?.phone) === norm(partner.partner_phone)) {
              isSelfReferral = true;
            }
          }

          const { data: txRow } = await admin.from("referral_transactions").insert({
            booking_id:            null,
            user_id:               booking.user_id,
            partner_id:            partner.id,
            referral_code:         effectiveRefCode,
            booking_amount:        amount,
            commission_percentage: pct,
            payment_status:        "completed",
            approval_status:       "pending",
            fraud_flag:            isSelfReferral,
            fraud_reason:          isSelfReferral ? "self_referral" : null,
            booking_source:        "package_bookings",
          }).select("id").maybeSingle();

          if (isSelfReferral && txRow?.id) {
            await admin.from("referral_fraud_flags").insert({
              partner_id:     partner.id,
              transaction_id: txRow.id,
              user_id:        booking.user_id,
              flag_type:      "self_referral",
              severity:       "high",
              details:        `Customer matched partner contact/owner on package booking ${booking_id}`,
            });
          }

          await admin.from("partner_registrations")
            .update({
              has_booked:       true,
              first_booking_id: booking_id,
              first_booked_at:  new Date().toISOString(),
            })
            .eq("user_id", booking.user_id)
            .eq("has_booked", false);

          await admin.from("referral_partners").update({
            total_referrals:  (partner.total_referrals  ?? 0) + 1,
            total_revenue:    (partner.total_revenue    ?? 0) + amount,
            total_commission: (partner.total_commission ?? 0) + commission,
            updated_at:       new Date().toISOString(),
          }).eq("id", partner.id);
        }
      }
    } catch (refErr) {
      console.error("[verify-package-payment] Referral tracking failed (non-fatal):", refErr);
    }

    return json({ success: true, booking: updated, wing_credits_earned: wingCreditsEarned });

  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[verify-package-payment]", msg);
    return json({ error: "Payment verification failed" }, 500);
  }
});
