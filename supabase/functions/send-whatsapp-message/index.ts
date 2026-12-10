/**
 * Meta WhatsApp Cloud API Edge Function
 * Supports sending approved template messages or 24h-window text messages.
 *
 * Security:
 * - Restricted CORS via ALLOWED_ORIGIN + localhost dev origins
 * - Requires authenticated Supabase user JWT (or service-role Bearer token)
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  sendWhatsAppTemplate,
  sendWhatsAppText,
} from "../_shared/whatsappCloud.ts";

const PRIMARY_ORIGIN = (Deno.env.get("ALLOWED_ORIGIN") ?? "https://xplorwing.com")
  .split(",")[0]
  .trim();
const ALLOWED_ORIGINS = new Set<string>([
  ...(Deno.env.get("ALLOWED_ORIGIN") ?? "https://xplorwing.com")
    .split(",")
    .map((s) => s.trim()),
  "http://localhost:8080",
  "http://localhost:5173",
  "http://localhost:3000",
]);

function buildCorsHeaders(requestOrigin: string): Record<string, string> {
  const origin = ALLOWED_ORIGINS.has(requestOrigin) ? requestOrigin : PRIMARY_ORIGIN;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "X-Content-Type-Options": "nosniff",
  };
}

Deno.serve(async (req) => {
  const requestOrigin = req.headers.get("origin") ?? "";
  const corsHeaders = buildCorsHeaders(requestOrigin);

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
      return json({ error: "Missing Authorization header" }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

    // Allow either internal service_role calls or authenticated user JWTs
    const isServiceRoleCall = token === serviceRoleKey;
    if (!isServiceRoleCall) {
      const userClient = createClient(supabaseUrl, anonKey || serviceRoleKey, {
        global: { headers: { Authorization: `Bearer ${token}` } },
      });
      const {
        data: { user },
        error: userErr,
      } = await userClient.auth.getUser();
      if (userErr || !user) {
        return json({ error: "Unauthorized" }, 401);
      }
    }

    const body = await req.json().catch(() => ({}));
    const mode = String(body?.mode || (body?.templateName ? "template" : "text"));
    const to = String(body?.to || "");

    if (!to) {
      return json({ error: "Recipient phone number ('to') is required" }, 400);
    }

    if (mode === "template") {
      const templateName = String(body?.templateName || "").trim();
      if (!templateName) {
        return json({ error: "'templateName' is required for template mode" }, 400);
      }
      const result = await sendWhatsAppTemplate({
        to,
        templateName,
        languageCode: body?.languageCode ? String(body.languageCode) : "en_US",
        bodyParams: Array.isArray(body?.bodyParams) ? body.bodyParams : undefined,
        buttonParams: Array.isArray(body?.buttonParams) ? body.buttonParams : undefined,
        components: Array.isArray(body?.components) ? body.components : undefined,
      });
      return json(result, result.ok ? 200 : result.status || 502);
    }

    const messageText = String(body?.message || body?.body || "").trim();
    if (!messageText) {
      return json({ error: "'message' is required for text mode" }, 400);
    }
    const result = await sendWhatsAppText({
      to,
      body: messageText,
      previewUrl: Boolean(body?.previewUrl),
    });
    return json(result, result.ok ? 200 : result.status || 502);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[send-whatsapp-message] Error:", msg);
    return json({ ok: false, error: msg }, 500);
  }
});
