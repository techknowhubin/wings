import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_SENDER_FROM = "Xplorwing <hello@mail.xplorwing.com>";
const RESEND_REPLY_TO = "hello@xplorwing.com";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  // Handle CORS
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (!RESEND_API_KEY) {
      throw new Error("Email service not configured — RESEND_API_KEY secret missing");
    }

    const { email } = await req.json();

    if (!email) {
      throw new Error("Email is required");
    }

    console.log(`Sending newsletter welcome to ${email}`);

    // Call Resend API
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: RESEND_SENDER_FROM,
        to: [email],
        reply_to: RESEND_REPLY_TO,
        subject: "Welcome to Xplorwing Newsletter! 🦅",
        html: `
          <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
            <h1 style="color: #064e3b;">Welcome to Xplorwing!</h1>
            <p>Hi there,</p>
            <p>Thank you for joining our newsletter. We're excited to have you on board!</p>
            <p>Get ready for:</p>
            <ul>
              <li>Exclusive travel guides to India's hidden gems.</li>
              <li>Early access to new homestays and experiences.</li>
              <li>Special discounts for our community members.</li>
            </ul>
            <p>Stay tuned for our upcoming updates.</p>
            <p>Happy Exploring,<br><strong>The Xplorwing Team</strong></p>
            <hr style="margin-top: 30px; border: 0; border-top: 1px solid #eee;" />
            <p style="font-size: 12px; color: #666; text-align: center;">
              © 2026 Xplorwing. All rights reserved. <br/>
              Serving across India.
            </p>
          </div>
        `,
      }),
    });

    const result = await response.json().catch(() => ({}));
    console.log("Resend Result:", result);

    if (!response.ok) {
      throw new Error(result.message || `Resend error ${response.status}`);
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    console.error("Error in send-newsletter-welcome:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 400,
    });
  }
});
