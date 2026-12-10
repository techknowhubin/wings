/**
 * Shared Meta WhatsApp Cloud API helper for Supabase Edge Functions.
 * Uses Graph API (default v21.0):
 *   POST https://graph.facebook.com/{version}/{WHATSAPP_PHONE_NUMBER_ID}/messages
 *
 * Required Supabase Secrets:
 *   WHATSAPP_ACCESS_TOKEN      - Meta System User permanent access token
 *   WHATSAPP_PHONE_NUMBER_ID   - WhatsApp Business Phone Number ID
 * Optional Secrets:
 *   WHATSAPP_API_VERSION       - Defaults to "v21.0"
 */

export interface WhatsAppTemplatePayload {
  to: string;
  templateName: string;
  languageCode?: string;
  bodyParams?: Array<string | number>;
  buttonParams?: Array<{ index: number; subType?: "url" | "quick_reply" | "copy_code"; text: string }>;
  components?: Record<string, unknown>[];
}

export interface WhatsAppTextPayload {
  to: string;
  body: string;
  previewUrl?: boolean;
}

export interface WhatsAppSendResult {
  ok: boolean;
  messageId?: string;
  recipient?: string;
  raw?: unknown;
  error?: string;
  status?: number;
}

/**
 * Normalizes a phone number to WhatsApp Cloud API format (digits only with country code, no '+').
 * Defaults 10-digit Indian numbers to "91" prefix.
 */
export function normalizeWhatsAppPhone(phone: string): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

function getWhatsAppConfig() {
  const accessToken = Deno.env.get("WHATSAPP_ACCESS_TOKEN")?.trim();
  const phoneNumberId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID")?.trim();
  const apiVersion = (Deno.env.get("WHATSAPP_API_VERSION") || "v21.0").trim();

  if (!accessToken || !phoneNumberId) {
    throw new Error(
      "WhatsApp Cloud API credentials missing. Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in Supabase Edge Function secrets."
    );
  }

  return {
    accessToken,
    phoneNumberId,
    endpoint: `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`,
  };
}

async function dispatchWhatsAppRequest(payload: Record<string, unknown>): Promise<WhatsAppSendResult> {
  const { accessToken, endpoint } = getWhatsAppConfig();

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const raw = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg =
      (raw as any)?.error?.message ||
      `WhatsApp Cloud API error (HTTP ${res.status})`;
    return { ok: false, error: errMsg, status: res.status, raw };
  }

  return {
    ok: true,
    messageId: (raw as any)?.messages?.[0]?.id,
    recipient: (raw as any)?.contacts?.[0]?.wa_id,
    raw,
    status: res.status,
  };
}

/**
 * Send an approved Meta WhatsApp template message (required for business-initiated notifications).
 */
export async function sendWhatsAppTemplate(
  input: WhatsAppTemplatePayload
): Promise<WhatsAppSendResult> {
  const to = normalizeWhatsAppPhone(input.to);
  if (!to || to.length < 10) {
    return { ok: false, error: "Invalid recipient phone number.", status: 400 };
  }

  const components: Record<string, unknown>[] = Array.isArray(input.components)
    ? [...input.components]
    : [];

  if (!input.components && input.bodyParams && input.bodyParams.length > 0) {
    components.push({
      type: "body",
      parameters: input.bodyParams.map((val) => ({
        type: "text",
        text: String(val),
      })),
    });
  }

  if (!input.components && input.buttonParams && input.buttonParams.length > 0) {
    for (const btn of input.buttonParams) {
      components.push({
        type: "button",
        sub_type: btn.subType ?? "url",
        index: String(btn.index),
        parameters: [{ type: "text", text: btn.text }],
      });
    }
  }

  const templateObj: Record<string, unknown> = {
    name: input.templateName,
    language: { code: input.languageCode || "en_US" },
  };
  if (components.length > 0) {
    templateObj.components = components;
  }

  return dispatchWhatsAppRequest({
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "template",
    template: templateObj,
  });
}

/**
 * Send a free-form text message (valid within the 24-hour customer service window).
 */
export async function sendWhatsAppText(
  input: WhatsAppTextPayload
): Promise<WhatsAppSendResult> {
  const to = normalizeWhatsAppPhone(input.to);
  if (!to || to.length < 10) {
    return { ok: false, error: "Invalid recipient phone number.", status: 400 };
  }

  return dispatchWhatsAppRequest({
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "text",
    text: {
      preview_url: Boolean(input.previewUrl),
      body: input.body,
    },
  });
}
