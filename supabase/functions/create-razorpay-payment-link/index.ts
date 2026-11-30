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
    const RAZORPAY_KEY_SECRET = Deno.env.get("RAZORPAY_KEY_SECRET");
    if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
      return errorJson("Razorpay credentials are not configured on server.", 500);
    }

    const auth = btoa(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`);
    const body = await req.json();

    // Check payment link status and auto-mark booking completed when paid
    if (body?.action === "check_status") {
      const { paymentLinkId, bookingId, isPackageBooking } = body;
      if (!paymentLinkId) return errorJson("paymentLinkId is required.", 400);

      const statusRes = await fetch(`https://api.razorpay.com/v1/payment_links/${paymentLinkId}`, {
        headers: { Authorization: `Basic ${auth}` },
      });
      const statusData = await statusRes.json();
      if (!statusRes.ok) {
        return errorJson(statusData?.error?.description || "Failed to check payment link status.", statusRes.status);
      }

      const isPaid = statusData.status === "paid";
      if (isPaid && bookingId) {
        const supabaseUrl = Deno.env.get("SUPABASE_URL");
        const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
        if (supabaseUrl && serviceKey) {
          const admin = createClient(supabaseUrl, serviceKey);
          const paymentId = statusData.payments?.[0]?.payment_id || statusData.id;
          if (isPackageBooking) {
            await admin
              .from("package_bookings")
              .update({
                payment_status: "completed",
                booking_status: "confirmed",
                payment_id: paymentId,
              })
              .eq("id", bookingId);
          } else {
            await admin
              .from("bookings")
              .update({
                payment_status: "completed",
                status: "confirmed",
                payment_id: paymentId,
              })
              .eq("id", bookingId);
          }
        }
      }

      return new Response(
        JSON.stringify({
          id: statusData.id,
          status: statusData.status,
          paid: isPaid,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Create Razorpay payment link
    const {
      amount,
      orderNo,
      bookingId,
      bookingType = "booking",
      description,
      customerName,
      customerPhone,
      customerEmail,
    } = body;

    const numericAmount = Number(amount || 0);
    if (!numericAmount || numericAmount <= 0) {
      return errorJson("Amount must be greater than 0.", 400);
    }

    const cleanPhone = String(customerPhone || "").replace(/[^0-9+]/g, "");
    const payload: Record<string, unknown> = {
      amount: Math.round(numericAmount * 100),
      currency: "INR",
      accept_partial: false,
      description: description || `Xplorwing Booking ${orderNo || ""}`.trim(),
      reference_id: String(orderNo || bookingId || `XW-${Date.now()}`).slice(0, 40),
      customer: {
        name: String(customerName || "Guest").slice(0, 80),
        ...(cleanPhone.length >= 10 ? { contact: cleanPhone } : {}),
        ...(customerEmail ? { email: String(customerEmail) } : {}),
      },
      notify: {
        sms: cleanPhone.length >= 10,
        email: Boolean(customerEmail),
      },
      reminder_enable: true,
      notes: {
        order_no: String(orderNo || ""),
        booking_id: String(bookingId || ""),
        booking_type: String(bookingType),
      },
    };

    const rzpRes = await fetch("https://api.razorpay.com/v1/payment_links", {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const rzpData = await rzpRes.json();
    if (!rzpRes.ok) {
      return errorJson(rzpData?.error?.description || "Failed to create Razorpay payment link.", rzpRes.status);
    }

    return new Response(
      JSON.stringify({
        id: rzpData.id,
        short_url: rzpData.short_url,
        status: rzpData.status,
        amount: numericAmount,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err: any) {
    return errorJson(err?.message || "Unexpected error creating payment link.", 500);
  }
});
