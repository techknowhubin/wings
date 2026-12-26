import { supabase } from "@/integrations/supabase/client";

export const DPDP_NOTICE_VERSION = "2026.1";

function getDpdpEndpoint(): { url: string; anonKey: string } {
  const url = (import.meta.env.VITE_SUPABASE_URL ?? "").trim() || "https://uhtwkajqpuazxpnbaojx.supabase.co";
  const anonKey =
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "").trim() ||
    "sb_publishable_kX4YhhekZFFrnYiSO0UEwg_u4CLPOJW";
  return { url: `${url}/functions/v1/dpdp-data-rights`, anonKey };
}

/**
 * Logs a Data Principal's consent grant or withdrawal (DPDP Act Section 6(10)).
 */
export async function recordUserConsent(params: {
  userId: string;
  purpose: "core_service" | "marketing_newsletter" | "analytics_cookies";
  granted: boolean;
  source: string;
}): Promise<void> {
  try {
    await (supabase.from("user_consents" as any) as any).insert({
      user_id: params.userId,
      notice_version: DPDP_NOTICE_VERSION,
      purpose: params.purpose,
      granted: params.granted,
      source: params.source,
      user_agent: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 240) : null,
    });
  } catch (err) {
    console.warn("[DPDP] consent log failed:", err);
  }
}

/**
 * Exports all personal data held for the authenticated user (DPDP Act Section 11).
 */
export async function exportMyDpdpData(): Promise<{ ok: boolean; error?: string }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) {
    return { ok: false, error: "Please sign in to export your data." };
  }

  const { url, anonKey } = getDpdpEndpoint();
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
      apikey: anonKey,
    },
    body: JSON.stringify({ action: "export" }),
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok || !payload?.success) {
    return { ok: false, error: payload?.error || "Failed to export data." };
  }

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = `xplorwing-dpdp-data-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);

  return { ok: true };
}

/**
 * Permanently erases/anonymizes ONLY the authenticated user's own personal data
 * and deletes their auth account (DPDP Act Section 12).
 */
export async function eraseMyDpdpAccount(): Promise<{ ok: boolean; error?: string }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) {
    return { ok: false, error: "Please sign in to delete your account." };
  }

  const { url, anonKey } = getDpdpEndpoint();
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
      apikey: anonKey,
    },
    body: JSON.stringify({ action: "erase" }),
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok || !payload?.success) {
    return { ok: false, error: payload?.error || "Failed to delete account." };
  }

  await supabase.auth.signOut({ scope: "local" }).catch(() => {});
  return { ok: true };
}

export type GrievanceCategory =
  | "access"
  | "correction"
  | "erasure"
  | "consent_withdrawal"
  | "breach_concern"
  | "other";

/**
 * Submits a DPDP Grievance Redressal ticket (Section 13).
 */
export async function submitPrivacyGrievance(params: {
  email: string;
  fullName?: string;
  category: GrievanceCategory;
  description: string;
  userId?: string | null;
}): Promise<{ ok: boolean; ticketNumber?: string; error?: string }> {
  const rand = Math.random().toString(36).substring(2, 8).toUpperCase();
  const ticketNumber = `DPDP-${new Date().getFullYear()}-${rand}`;

  const { error } = await (supabase.from("privacy_grievances" as any) as any).insert({
    ticket_number: ticketNumber,
    user_id: params.userId ?? null,
    email: params.email.trim(),
    full_name: params.fullName?.trim() || null,
    category: params.category,
    description: params.description.trim(),
  });

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true, ticketNumber };
}
