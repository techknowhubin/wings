import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";
import { encodeHex } from "https://deno.land/std@0.208.0/encoding/hex.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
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
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(message));
  return encodeHex(sig);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey);

    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!token) {
      return json({ error: "Missing authorization token" }, 401);
    }

    const { data: userData, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userData?.user) {
      return json({ error: "Invalid or expired session" }, 401);
    }
    const caller = userData.user;
    const body = await req.json();
    const action = String(body?.action ?? "");

    const RAZORPAY_KEY_ID = Deno.env.get("RAZORPAY_KEY_ID");
    const RAZORPAY_KEY_SECRET = Deno.env.get("RAZORPAY_KEY_SECRET");
    const ALLOW_MOCK_PAYMENTS = Deno.env.get("ALLOW_MOCK_PAYMENTS") === "true";

    if (action === "create-order") {
      const flockId = String(body?.flockId ?? "");
      if (!flockId) return json({ error: "flockId is required" }, 400);

      const { data: member, error: memErr } = await admin
        .from("flock_members")
        .select("*")
        .eq("flock_id", flockId)
        .eq("user_id", caller.id)
        .maybeSingle();

      if (memErr || !member) return json({ error: "Flock membership not found" }, 404);
      if (member.status !== "awaiting_payment") {
        return json({ error: `Seat is not in awaiting_payment state (${member.status}).` }, 400);
      }

      const { data: flock } = await admin
        .from("flocks")
        .select("id, title, current_per_person_price, per_person_max_price")
        .eq("id", flockId)
        .single();

      const basePrice = Number(flock?.current_per_person_price || flock?.per_person_max_price || 0);
      const computedAmount = Math.max(
        1,
        Math.round((basePrice + Number(member.private_room_amount || 0) - Number(member.discount_applied || 0)) * 100) / 100
      );

      if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
        if (!ALLOW_MOCK_PAYMENTS) {
          return json({ error: "Razorpay keys not configured" }, 500);
        }
        const mockOrderId = `order_mock_${crypto.randomUUID().slice(0, 12)}`;
        await admin
          .from("flock_members")
          .update({ amount_due: computedAmount, razorpay_order_id: mockOrderId })
          .eq("id", member.id);
        return json({
          id: mockOrderId,
          amount: Math.round(computedAmount * 100),
          currency: "INR",
          mock: true,
        });
      }

      const authBasic = btoa(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`);
      const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          Authorization: `Basic ${authBasic}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: Math.round(computedAmount * 100),
          currency: "INR",
          receipt: `flock_${member.id.slice(0, 8)}_${Date.now()}`,
          notes: {
            flock_id: flockId,
            member_id: member.id,
            user_id: caller.id,
          },
        }),
      });

      const orderData = await rzpRes.json();
      if (!rzpRes.ok || !orderData?.id) {
        return json({ error: orderData?.error?.description || "Failed to create Razorpay order" }, 502);
      }

      await admin
        .from("flock_members")
        .update({ amount_due: computedAmount, razorpay_order_id: orderData.id })
        .eq("id", member.id);

      return json({
        id: orderData.id,
        amount: orderData.amount,
        currency: orderData.currency,
        key: RAZORPAY_KEY_ID,
      });
    }

    if (action === "verify-payment") {
      const flockId = String(body?.flockId ?? "");
      const razorpayOrderId = String(body?.razorpay_order_id ?? "");
      const razorpayPaymentId = String(body?.razorpay_payment_id ?? "");
      const razorpaySignature = String(body?.razorpay_signature ?? "");

      if (!flockId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        return json({ error: "Missing required payment fields" }, 400);
      }

      const isMock =
        razorpayPaymentId.startsWith("pay_mock_") ||
        razorpayOrderId.startsWith("order_mock_");

      if (isMock && !ALLOW_MOCK_PAYMENTS) {
        return json({ error: "Mock payments are disabled" }, 400);
      }

      if (!isMock) {
        if (!RAZORPAY_KEY_SECRET) {
          return json({ error: "RAZORPAY_KEY_SECRET not configured" }, 500);
        }
        const expected = await hmacSha256(
          RAZORPAY_KEY_SECRET,
          `${razorpayOrderId}|${razorpayPaymentId}`
        );
        if (expected !== razorpaySignature) {
          return json({ error: "Invalid Razorpay signature" }, 400);
        }
      }

      const { data: member } = await admin
        .from("flock_members")
        .select("*")
        .eq("flock_id", flockId)
        .eq("user_id", caller.id)
        .single();

      if (!member) return json({ error: "Member not found" }, 404);
      if (member.status === "paid") {
        return json({ success: true, alreadyPaid: true });
      }

      const paidAmount = Number(member.amount_due || 0);
      await admin
        .from("flock_members")
        .update({
          status: "paid",
          amount_paid: paidAmount,
          final_share_amount: Math.max(0, paidAmount - Number(member.private_room_amount || 0)),
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: razorpayPaymentId,
          paid_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", member.id);

      // Part A4: If a previous paid member cancelled and was awaiting seat replacement, upgrade refund
      const { data: cancelledWithSeat } = await admin
        .from("flock_members")
        .select("id, amount_paid")
        .eq("flock_id", flockId)
        .eq("status", "cancelled")
        .gt("amount_paid", 0)
        .is("replaced_by_member_id", null)
        .order("cancelled_at", { ascending: true })
        .limit(1)
        .maybeSingle();

      if (cancelledWithSeat) {
        await admin
          .from("flock_members")
          .update({
            replaced_by_member_id: member.id,
            cancellation_refund_amount: Number(cancelledWithSeat.amount_paid),
            cancellation_refund_status: "pending",
          })
          .eq("id", cancelledWithSeat.id);
      }

      await admin.rpc("recalculate_flock_pricing", { p_flock_id: flockId });

      // Check if max_members reached -> auto-confirm Flock & issue Creator confirmation reward
      const { data: flock } = await admin
        .from("flocks")
        .select("id, status, max_members")
        .eq("id", flockId)
        .single();

      const { count: paidCount } = await admin
        .from("flock_members")
        .select("id", { count: "exact", head: true })
        .eq("flock_id", flockId)
        .eq("status", "paid");

      if (flock && flock.status !== "confirmed" && (paidCount ?? 0) >= flock.max_members) {
        await admin
          .from("flocks")
          .update({ status: "confirmed", updated_at: new Date().toISOString() })
          .eq("id", flockId);
        await admin.rpc("issue_creator_flock_reward", { p_flock_id: flockId, p_stage: "confirm" });
      }

      // Partner referral tracking (non-fatal, 30-day + cross-device + fraud check)
      try {
        let effectiveRefCode = typeof body?.referral_code === "string" ? body.referral_code.trim().toUpperCase() : "";
        if (!effectiveRefCode && caller.id) {
          const { data: prof } = await admin
            .from("profiles")
            .select("partner_referral_code, partner_referral_expires_at")
            .eq("id", caller.id)
            .maybeSingle();
          if (prof?.partner_referral_code && prof?.partner_referral_expires_at && new Date(prof.partner_referral_expires_at) > new Date()) {
            effectiveRefCode = String(prof.partner_referral_code).trim().toUpperCase();
          }
        }

        if (effectiveRefCode && paidAmount > 0) {
          const { data: partner } = await admin
            .from("referral_partners")
            .select("id, commission_rate, is_active, total_referrals, total_revenue, total_commission, partner_phone, owner_user_id")
            .or(`qr_tracking_id.eq.${effectiveRefCode},referral_id.eq.${effectiveRefCode}`)
            .eq("is_active", true)
            .maybeSingle();

          if (partner) {
            const pct = Number(partner.commission_rate ?? 2.5);
            const commission = Math.round((paidAmount * pct / 100) * 100) / 100;

            let isSelfReferral = false;
            if (partner.owner_user_id && partner.owner_user_id === caller.id) {
              isSelfReferral = true;
            } else {
              const { data: custProf } = await admin
                .from("profiles")
                .select("phone")
                .eq("id", caller.id)
                .maybeSingle();
              const norm = (v?: string | null) => (v || "").replace(/[^0-9]/g, "").slice(-10);
              if (norm(custProf?.phone) && norm(custProf?.phone) === norm(partner.partner_phone)) {
                isSelfReferral = true;
              }
            }

            const { data: txRow } = await admin.from("referral_transactions").insert({
              booking_id: null,
              user_id: caller.id,
              partner_id: partner.id,
              referral_code: effectiveRefCode,
              booking_amount: paidAmount,
              commission_percentage: pct,
              payment_status: "completed",
              approval_status: "pending",
              fraud_flag: isSelfReferral,
              fraud_reason: isSelfReferral ? "self_referral" : null,
              booking_source: "flock",
            }).select("id").maybeSingle();

            if (isSelfReferral && txRow?.id) {
              await admin.from("referral_fraud_flags").insert({
                partner_id: partner.id,
                transaction_id: txRow.id,
                user_id: caller.id,
                flag_type: "self_referral",
                severity: "high",
                details: `Customer matched partner contact/owner on flock ${flockId}`,
              });
            }

            await admin.from("partner_registrations")
              .update({
                has_booked: true,
                first_booked_at: new Date().toISOString(),
              })
              .eq("user_id", caller.id)
              .eq("has_booked", false);

            await admin.from("referral_partners").update({
              total_referrals: (partner.total_referrals ?? 0) + 1,
              total_revenue: (partner.total_revenue ?? 0) + paidAmount,
              total_commission: (partner.total_commission ?? 0) + commission,
              updated_at: new Date().toISOString(),
            }).eq("id", partner.id);
          }
        }
      } catch (refErr) {
        console.error("[flock-payment] Referral tracking failed (non-fatal):", refErr);
      }

      return json({ success: true, paidAmount });
    }

    if (action === "process-refund") {
      // Admin-only refund execution
      const { data: isAdmin } = await admin.rpc("has_role", {
        _user_id: caller.id,
        _role: "admin",
      });
      if (!isAdmin) {
        return json({ error: "Admin access required" }, 403);
      }

      const memberId = String(body?.memberId ?? "");
      const refundType = String(body?.refundType ?? "tier_drop"); // 'tier_drop' | 'cancellation'
      if (!memberId) return json({ error: "memberId is required" }, 400);

      const { data: member } = await admin
        .from("flock_members")
        .select("*")
        .eq("id", memberId)
        .single();

      if (!member) return json({ error: "Member not found" }, 404);

      const amount =
        refundType === "cancellation"
          ? Number(member.cancellation_refund_amount || 0)
          : Number(member.tier_drop_refund_amount || 0);

      if (amount <= 0) {
        return json({ error: "No pending refund amount" }, 400);
      }

      const { data: settings } = await admin.from("flock_settings").select("*").limit(1).maybeSingle();

      // If tier-drop configured as wing_credits in Admin Settings, credit wallet instead of Razorpay
      if (refundType === "tier_drop" && settings?.tier_drop_refund_mode === "wing_credits") {
        await admin.rpc("process_wallet_transaction", {
          p_user_id: member.user_id,
          p_type: "promotional_credits",
          p_amount: amount,
          p_description: `flock_tier_drop_refund:${member.flock_id}`,
          p_reference_id: member.id,
          p_idempotency_key: `flock_tier_drop:${member.id}`,
        });
        await admin
          .from("flock_members")
          .update({
            tier_drop_refund_status: "processed",
            wing_credits_awarded: Number(member.wing_credits_awarded || 0) + amount,
          })
          .eq("id", member.id);
        return json({ success: true, method: "wing_credits", amount });
      }

      // Refund to original payment method via Razorpay
      let refundId = `rfnd_mock_${crypto.randomUUID().slice(0, 12)}`;
      const paymentId = String(member.razorpay_payment_id ?? "");
      const isMockPayment = !paymentId || paymentId.startsWith("pay_mock_");

      if (!isMockPayment) {
        if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
          return json({ error: "Razorpay keys not configured for live refund" }, 500);
        }
        const authBasic = btoa(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`);
        const rfRes = await fetch(`https://api.razorpay.com/v1/payments/${paymentId}/refund`, {
          method: "POST",
          headers: {
            Authorization: `Basic ${authBasic}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            amount: Math.round(amount * 100),
            notes: { flock_id: member.flock_id, member_id: member.id, type: refundType },
          }),
        });
        const rfData = await rfRes.json();
        if (!rfRes.ok || !rfData?.id) {
          return json({ error: rfData?.error?.description || "Razorpay refund failed" }, 502);
        }
        refundId = rfData.id;
      }

      const patch =
        refundType === "cancellation"
          ? { cancellation_refund_status: "processed", razorpay_refund_id: refundId }
          : { tier_drop_refund_status: "processed", razorpay_refund_id: refundId };

      await admin.from("flock_members").update(patch).eq("id", member.id);

      return json({ success: true, method: "original_payment", refundId, amount });
    }

    return json({ error: `Unknown action: ${action}` }, 400);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return json({ error: message }, 500);
  }
});
