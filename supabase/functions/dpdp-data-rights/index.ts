/**
 * DPDP Act 2023 — Self-Service Data Principal Rights Edge Function
 *
 * Actions (strictly scoped to the authenticated caller's auth.uid()):
 * - "export": Returns a JSON bundle of the caller's personal data + processor disclosures (Section 11).
 * - "erase":  Anonymizes/deletes ONLY the caller's own personal data and deletes their auth account
 *             without affecting any other user, host, partner, or statutory financial ledger (Section 12).
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const PRIMARY_ORIGIN = (Deno.env.get("ALLOWED_ORIGIN") ?? "https://xplorwing.com")
  .split(",")[0]
  .trim();
const ALLOWED_ORIGINS = new Set<string>([
  ...(Deno.env.get("ALLOWED_ORIGIN") ?? "https://xplorwing.com")
    .split(",")
    .map((s) => s.trim()),
  "http://localhost:8080",
  "http://localhost:8083",
  "http://localhost:5173",
  "http://localhost:3000",
]);

function buildCorsHeaders(requestOrigin: string): Record<string, string> {
  const origin = ALLOWED_ORIGINS.has(requestOrigin) ? requestOrigin : PRIMARY_ORIGIN;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "X-Content-Type-Options": "nosniff",
  };
}

Deno.serve(async (req) => {
  const corsHeaders = buildCorsHeaders(req.headers.get("origin") ?? "");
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
    if (!token) {
      return json({ error: "Authentication required." }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

    // Verify caller identity strictly from JWT
    const userClient = createClient(supabaseUrl, anonKey || serviceRoleKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: { user: caller }, error: authErr } = await userClient.auth.getUser();
    if (authErr || !caller) {
      return json({ error: "Invalid or expired session." }, 401);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "");

    // ── ACTION: export (Section 11 — Right to Access) ────────────────────────
    if (action === "export") {
      const [
        { data: profile },
        { data: roles },
        { data: consents },
        { data: bookings },
        { data: grievances },
      ] = await Promise.all([
        admin.from("profiles").select("id, full_name, display_name, email, phone, city, state, country, bio, created_at, updated_at").eq("id", caller.id).maybeSingle(),
        admin.from("user_roles").select("role, created_at").eq("user_id", caller.id),
        admin.from("user_consents").select("notice_version, purpose, granted, source, created_at").eq("user_id", caller.id).order("created_at", { ascending: false }),
        admin.from("bookings").select("id, booking_type, status, total_amount, check_in, check_out, created_at").eq("user_id", caller.id).order("created_at", { ascending: false }),
        admin.from("privacy_grievances").select("ticket_number, category, status, created_at").eq("user_id", caller.id).order("created_at", { ascending: false }),
      ]);

      return json({
        success: true,
        exported_at: new Date().toISOString(),
        act: "Digital Personal Data Protection Act, 2023 (India) — Section 11",
        data_principal: {
          auth_id: caller.id,
          auth_email: caller.email ?? null,
          auth_phone: caller.phone ?? null,
          created_at: caller.created_at,
          profile: profile ?? null,
          roles: roles ?? [],
        },
        consent_history: consents ?? [],
        bookings_summary: bookings ?? [],
        grievance_requests: grievances ?? [],
        third_party_processors: [
          { name: "Supabase", purpose: "Authentication & encrypted database storage" },
          { name: "Razorpay", purpose: "Payment processing & statutory invoicing" },
          { name: "Zoho CPaaS", purpose: "WhatsApp OTP verification" },
          { name: "Resend", purpose: "Transactional & authentication emails" },
          { name: "Ola Maps", purpose: "Location & route lookup" },
        ],
        grievance_officer: {
          organization: "WINGSNNESTS ECO SOLUTIONS PVT LTD",
          email: "privacy@xplorwing.com",
        },
      });
    }

    // ── ACTION: erase (Section 12 — Right to Erasure, strictly single-user) ──
    if (action === "erase") {
      const callerEmail = caller.email ?? null;

      // 1. Delete caller's own phone auth mapping, consent logs, and newsletter subscription
      await Promise.all([
        admin.from("phone_auth_users").delete().eq("user_id", caller.id),
        admin.from("user_consents").delete().eq("user_id", caller.id),
        callerEmail
          ? admin.from("newsletter_subscribers").delete().eq("email", callerEmail)
          : Promise.resolve(),
      ]);

      // 2. Anonymize caller's own profile row (preserves booking/GST foreign-key integrity
      //    for 7-year statutory retention without affecting any other user or ledger)
      const { error: profErr } = await admin
        .from("profiles")
        .update({
          full_name: "Deleted User",
          display_name: "Deleted User",
          email: null,
          phone: null,
          avatar_url: null,
          bio: null,
          address: null,
          city: null,
          state: null,
          two_factor_enabled: false,
          two_factor_secret_encrypted: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", caller.id);

      if (profErr) {
        console.error("[dpdp-data-rights] profile anonymize error:", profErr.message);
      }

      // 3. Delete caller's auth.users record
      const { error: delAuthErr } = await admin.auth.admin.deleteUser(caller.id);
      if (delAuthErr) {
        console.error("[dpdp-data-rights] deleteUser error:", delAuthErr.message);
        return json({ error: `Failed to delete auth account: ${delAuthErr.message}` }, 500);
      }

      return json({
        success: true,
        message: "Your personal data has been erased/anonymized and your account has been deleted.",
      });
    }

    return json({ error: "Invalid action. Use 'export' or 'erase'." }, 400);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[dpdp-data-rights] Unhandled error:", msg);
    return json({ error: "An error occurred. Please try again." }, 500);
  }
});
