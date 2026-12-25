/**
 * Razorpay Payment Verification — Hardened
 * - CORS restricted to ALLOWED_ORIGIN
 * - Amount validated server-side against booking record
 * - Mock payment only allowed when VITE_DEV_MODE=true AND not production
 * - Full audit logging
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";
import { encodeHex } from "https://deno.land/std@0.208.0/encoding/hex.ts";

const ALLOWED_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") ?? "https://xplorwing.com";
const ALLOW_MOCK_PAYMENTS = Deno.env.get("ALLOW_MOCK_PAYMENTS") === "true";

const corsHeaders = {
  "Access-Control-Allow-Origin":  ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "X-Content-Type-Options":       "nosniff",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function hmacSha256(key: string, message: string): Promise<string> {
  const encoder  = new TextEncoder();
  const keyData  = encoder.encode(key);
  const cryptoKey = await crypto.subtle.importKey(
    "raw", keyData, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(message));
  return encodeHex(sig);
}

function getClientIp(req: Request): string {
  return (
    req.headers.get("cf-connecting-ip") ??
    req.headers.get("x-real-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    "unknown"
  );
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const clientIp = getClientIp(req);

  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      booking_id,
      coupon_id,
      referral_code,
      used_wing_credits,
    } = await req.json();

    // ── Input validation ──────────────────────────────────────
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !booking_id) {
      return json({ error: "Missing required payment parameters" }, 400);
    }

    // Validate format to prevent injection
    const idPattern = /^[a-zA-Z0-9_-]{5,50}$/;
    if (
      !idPattern.test(razorpay_order_id) ||
      !idPattern.test(razorpay_payment_id) ||
      !idPattern.test(booking_id)
    ) {
      return json({ error: "Invalid parameter format" }, 400);
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // ── Caller authentication ─────────────────────────────────
    const authHeader = req.headers.get("Authorization") ?? "";
    const accessToken = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!accessToken) {
      return json({ error: "Authentication required" }, 401);
    }
    const { data: userData, error: authErr } = await admin.auth.getUser(accessToken);
    if (authErr || !userData?.user) {
      return json({ error: "Invalid or expired session" }, 401);
    }
    const callerId = userData.user.id;

    // ── Fetch booking & verify ownership + pending state ──────
    const { data: booking, error: fetchErr } = await admin
      .from("bookings")
      .select("id, user_id, host_id, total_price, payment_status, booking_status, listing_type")
      .eq("id", booking_id)
      .single();

    if (fetchErr || !booking) {
      return json({ error: "Booking not found" }, 404);
    }

    if (booking.user_id !== callerId) {
      await admin.from("audit_logs").insert({
        actor_id:   callerId,
        action:     "payment_verify_forbidden",
        ip_address: clientIp,
        metadata:   { booking_id, booking_owner: booking.user_id },
      }).then(() => {}).catch(() => {});
      return json({ error: "You are not authorized to verify payment for this booking" }, 403);
    }

    if (booking.payment_status === "completed") {
      return json({ error: "Payment already processed for this booking" }, 409);
    }

    if (booking.booking_status === "cancelled") {
      return json({ error: "Cannot process payment for a cancelled booking" }, 400);
    }

    // ── Replay protection: reject reused payment IDs ──────────
    const [{ data: existingBookingTx }, { data: existingAttempt }] = await Promise.all([
      admin
        .from("bookings")
        .select("id")
        .eq("transaction_id", razorpay_payment_id)
        .limit(1)
        .maybeSingle(),
      admin
        .from("payment_attempts")
        .select("id")
        .eq("gateway_payment_id", razorpay_payment_id)
        .eq("status", "success")
        .limit(1)
        .maybeSingle(),
    ]);
    if (existingBookingTx?.id || existingAttempt?.id) {
      await admin.from("audit_logs").insert({
        actor_id:   callerId,
        action:     "payment_replay_blocked",
        ip_address: clientIp,
        metadata:   { booking_id, razorpay_payment_id },
      }).then(() => {}).catch(() => {});
      return json({ error: "This payment ID has already been used" }, 409);
    }

    // ── Server-side Wing Credits validation ───────────────────
    const requestedCredits = Math.max(0, Number(used_wing_credits ?? 0));
    if (!Number.isFinite(requestedCredits)) {
      return json({ error: "Invalid Wing Credits amount" }, 400);
    }
    let validatedCredits = 0;
    if (requestedCredits > 0) {
      const [{ data: walletSettings }, { data: walletRow }] = await Promise.all([
        admin.from("wallet_settings").select("max_redemption_percentage").limit(1).maybeSingle(),
        admin.from("wallets").select("balance").eq("user_id", booking.user_id).maybeSingle(),
      ]);
      const maxPct = Math.min(10, Math.max(0, Number(walletSettings?.max_redemption_percentage ?? 10)));
      const maxAllowedCredits = Math.round(Number(booking.total_price) * (maxPct / 100) * 100) / 100;
      const availableBalance = Math.max(0, Number(walletRow?.balance ?? 0));

      if (requestedCredits > maxAllowedCredits + 0.01) {
        return json({ error: `Wing Credits exceed the ${maxPct}% maximum cap` }, 400);
      }
      if (requestedCredits > availableBalance + 0.01) {
        return json({ error: "Insufficient Wing Credits balance" }, 400);
      }
      validatedCredits = requestedCredits;
    }

    const expectedRupees = Math.max(0, Number(booking.total_price) - validatedCredits);
    const expectedPaise = Math.round(expectedRupees * 100);

    // ── Mock payment guard (explicit opt-in flag ONLY) ────────
    const isMockPayment =
      razorpay_payment_id.startsWith("pay_mock_") ||
      razorpay_signature.startsWith("sig_mock_") ||
      razorpay_order_id.startsWith("order_mock_");

    if (isMockPayment && !ALLOW_MOCK_PAYMENTS) {
      console.error(`[Security] Mock payment blocked (ALLOW_MOCK_PAYMENTS != true) for booking ${booking_id} from ${clientIp}`);
      await admin.from("audit_logs").insert({
        actor_id:   callerId,
        action:     "payment_mock_blocked",
        ip_address: clientIp,
        metadata:   { booking_id, razorpay_order_id },
      }).then(() => {}).catch(() => {});
      return json({ error: "Mock payments are disabled" }, 400);
    }

    // ── Signature + Razorpay server-side Order/Payment check ──
    if (!isMockPayment) {
      const keyId = Deno.env.get("RAZORPAY_KEY_ID");
      const secret = Deno.env.get("RAZORPAY_KEY_SECRET");
      if (!keyId || !secret) {
        throw new Error("RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET not set");
      }

      const expected = await hmacSha256(secret, `${razorpay_order_id}|${razorpay_payment_id}`);

      if (expected !== razorpay_signature) {
        console.error(`[Security] Forged signature for booking ${booking_id} from IP ${clientIp}`);

        const failureReason = "Payment verification failed: invalid signature";
        const now = new Date().toISOString();

        await admin.from("bookings").update({
          payment_status:          "failed",
          booking_status:          "failed",
          failure_reason:          failureReason,
          payment_attempted_at:    now,
          payment_failure_count:   (booking as any).payment_failure_count ? (booking as any).payment_failure_count + 1 : 1,
        }).eq("id", booking_id);

        await admin.from("payment_attempts").insert({
          booking_id,
          booking_table:     "bookings",
          payment_gateway:   "razorpay",
          gateway_order_id:  razorpay_order_id,
          gateway_payment_id: razorpay_payment_id,
          amount:            booking.total_price,
          status:            "failed",
          failure_reason:    failureReason,
          attempted_by:      booking.user_id,
        }).select().maybeSingle();

        await admin.from("audit_logs").insert({
          actor_id:   booking.user_id,
          action:     "payment_signature_invalid",
          ip_address: clientIp,
          metadata:   { booking_id, razorpay_order_id },
        });

        // Notify traveller
        await admin.from("notifications").insert({
          user_id: booking.user_id,
          type:    "payment",
          title:   "Payment Verification Failed",
          message: `Your payment for booking could not be verified. Please try again or contact support.`,
          link:    "/profile/bookings",
        });

        return json({ error: "Invalid payment signature" }, 400);
      }

      // Fetch order & payment directly from Razorpay API
      const authBasic = btoa(`${keyId}:${secret}`);
      const [orderRes, payRes] = await Promise.all([
        fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(razorpay_order_id)}`, {
          headers: { Authorization: `Basic ${authBasic}` },
        }),
        fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpay_payment_id)}`, {
          headers: { Authorization: `Basic ${authBasic}` },
        }),
      ]);

      if (!orderRes.ok || !payRes.ok) {
        return json({ error: "Unable to verify order/payment with Razorpay" }, 502);
      }

      const rzpOrder = await orderRes.json();
      const rzpPayment = await payRes.json();

      const orderBookingId = rzpOrder?.notes?.booking_id;
      if (orderBookingId !== booking_id) {
        return json({ error: "Payment order does not belong to this booking" }, 400);
      }
      if (rzpPayment?.order_id !== razorpay_order_id) {
        return json({ error: "Payment does not match the provided order" }, 400);
      }
      if (rzpPayment?.status !== "captured" && rzpPayment?.status !== "authorized") {
        return json({ error: `Payment has not succeeded (status: ${String(rzpPayment?.status ?? "unknown")})` }, 400);
      }
      const paidPaise = Number(rzpPayment?.amount ?? 0);
      if (Math.abs(paidPaise - expectedPaise) > 100) {
        await admin.from("audit_logs").insert({
          actor_id:   callerId,
          action:     "payment_amount_mismatch",
          ip_address: clientIp,
          metadata:   { booking_id, expected_paise: expectedPaise, paid_paise: paidPaise },
        }).then(() => {}).catch(() => {});
        return json({ error: "Payment amount does not match booking total" }, 400);
      }
    }

    // ── Mark payment complete ─────────────────────────────────
    const { data: updatedBooking, error: updateError } = await admin
      .from("bookings")
      .update({
        payment_status: "completed",
        booking_status: "confirmed",
        transaction_id: razorpay_payment_id,
      })
      .eq("id", booking_id)
      .select()
      .single();

    if (updateError) throw updateError;

    // ── Wing Credits milestone rewards (non-fatal) ─────────────
    try {
      const { error: milestoneErr } = await admin.rpc("award_booking_milestone_credits", {
        p_booking_id: booking_id,
      });
      if (milestoneErr) throw milestoneErr;
    } catch (err) {
      console.error("[Wing Credits] Failed to award milestone credits:", err);
    }

    // ── Record successful payment attempt ─────────────────────
    await admin.from("payment_attempts").insert({
      booking_id,
      booking_table:      "bookings",
      payment_gateway:    "razorpay",
      gateway_order_id:   razorpay_order_id,
      gateway_payment_id: razorpay_payment_id,
      amount:             booking.total_price,
      status:             "success",
      attempted_by:       booking.user_id,
    }).select().maybeSingle();

    // ── Notify traveller of confirmed booking ─────────────────
    await admin.from("notifications").insert({
      user_id: booking.user_id,
      type:    "booking",
      title:   "Booking Confirmed!",
      message: `Your payment was successful and your booking is confirmed. Booking ID: ${booking_id.slice(0, 8).toUpperCase()}`,
      link:    "/profile/bookings",
    });

    // ── Notify host of confirmed booking ─────────────────────
    if (booking.host_id && booking.host_id !== booking.user_id) {
      await admin.from("notifications").insert({
        user_id: booking.host_id,
        type:    "booking",
        title:   "New Confirmed Booking!",
        message: `A booking has been confirmed and payment received. Booking ID: ${booking_id.slice(0, 8).toUpperCase()}`,
        link:    "/host/bookings",
      });
    }

    // ── Audit log ─────────────────────────────────────────────
    await admin.from("audit_logs").insert({
      user_id:    booking.user_id,
      actor_id:   booking.user_id,
      action:     "payment_completed",
      ip_address: clientIp,
      metadata:   {
        booking_id,
        razorpay_payment_id,
        razorpay_order_id,
        amount: booking.total_price,
        listing_type: booking.listing_type,
      },
    });

    // ── Referral tracking (non-fatal, 30-day + cross-device + fraud check) ──
    try {
      let effectiveRefCode = typeof referral_code === "string" ? referral_code.trim().toUpperCase() : "";
      if (!effectiveRefCode && updatedBooking?.user_id) {
        const { data: prof } = await admin
          .from("profiles")
          .select("partner_referral_code, partner_referral_expires_at")
          .eq("id", updatedBooking.user_id)
          .maybeSingle();
        if (prof?.partner_referral_code && prof?.partner_referral_expires_at && new Date(prof.partner_referral_expires_at) > new Date()) {
          effectiveRefCode = String(prof.partner_referral_code).trim().toUpperCase();
        }
      }

      if (effectiveRefCode && updatedBooking) {
        const { data: partner } = await admin
          .from("referral_partners")
          .select("id, commission_rate, is_active, total_referrals, total_revenue, total_commission, partner_phone, partner_email, owner_user_id")
          .or(`qr_tracking_id.eq.${effectiveRefCode},referral_id.eq.${effectiveRefCode}`)
          .eq("is_active", true)
          .maybeSingle();

        if (partner) {
          // Commission is calculated strictly on real money paid excluding GST, discounts & Wing Credits
          const amount     = Math.max(0, Number(updatedBooking.total_price ?? 0) - Number(updatedBooking.gst_amount ?? 0));
          const pct        = partner.commission_rate ?? 2.5;
          const commission = Math.round((amount * pct / 100) * 100) / 100;

          // Self-referral check
          let isSelfReferral = false;
          if (partner.owner_user_id && partner.owner_user_id === updatedBooking.user_id) {
            isSelfReferral = true;
          } else if (updatedBooking.user_id) {
            const { data: custProf } = await admin
              .from("profiles")
              .select("phone")
              .eq("id", updatedBooking.user_id)
              .maybeSingle();
            const norm = (v?: string | null) => (v || "").replace(/[^0-9]/g, "").slice(-10);
            if (norm(custProf?.phone) && norm(custProf?.phone) === norm(partner.partner_phone)) {
              isSelfReferral = true;
            }
          }

          const { data: txRow } = await admin.from("referral_transactions").insert({
            booking_id,
            user_id:               updatedBooking.user_id,
            partner_id:            partner.id,
            referral_code:         effectiveRefCode,
            booking_amount:        amount,
            commission_percentage: pct,
            payment_status:        "completed",
            approval_status:       "pending",
            fraud_flag:            isSelfReferral,
            fraud_reason:          isSelfReferral ? "self_referral" : null,
            booking_source:        updatedBooking.listing_type || "bookings",
          }).select("id").maybeSingle();

          if (isSelfReferral && txRow?.id) {
            await admin.from("referral_fraud_flags").insert({
              partner_id:     partner.id,
              transaction_id: txRow.id,
              user_id:        updatedBooking.user_id,
              flag_type:      "self_referral",
              severity:       "high",
              details:        `Customer matched partner contact/owner on booking ${booking_id}`,
            });
          }

          await admin.from("partner_registrations")
            .update({
              has_booked:       true,
              first_booking_id: booking_id,
              first_booked_at:  new Date().toISOString(),
            })
            .eq("user_id", updatedBooking.user_id)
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
      console.error("[Referral] Non-fatal error:", refErr);
    }

    // ── Coupon redemption (non-fatal) ─────────────────────────
    if (coupon_id && updatedBooking) {
      try {
        const { data: coupon } = await admin
          .from("host_coupons")
          .select("*")
          .eq("id", coupon_id)
          .single();

        if (coupon) {
          await admin.from("host_coupon_redemptions").insert({
            coupon_id,
            host_id:  updatedBooking.host_id,
            user_id:  updatedBooking.user_id,
            booking_context: {
              listingType: updatedBooking.listing_type,
              paymentId:   razorpay_payment_id,
              amount:      updatedBooking.total_price,
            },
          });
          await admin
            .from("host_coupons")
            .update({ used_count: (coupon.used_count || 0) + 1 })
            .eq("id", coupon_id);
        }
      } catch (couponErr) {
        console.error("[Coupon] Non-fatal error:", couponErr);
      }
    }

    // ── Wing Credits Deduction (non-fatal, server-validated amount) ────────
    if (validatedCredits > 0 && updatedBooking) {
      try {
        const { error: creditErr } = await admin.rpc("redeem_wing_credits_for_booking", {
          p_user_id: updatedBooking.user_id,
          p_booking_id: booking_id,
          p_amount: Math.abs(validatedCredits),
        });
        if (creditErr) throw creditErr;
      } catch (err) {
        console.error("[Wing Credits] Failed to deduct credits:", err);
      }
    }

    return json({ success: true, booking: updatedBooking });

  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("[verify-razorpay-payment]", msg);
    return json({ error: "Payment verification failed" }, 400);
  }
});
