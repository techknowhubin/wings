import { presignGet } from "@/lib/r2";
import { supabase } from "@/integrations/supabase/client";

export type WingPassDocType = "aadhaar" | "driving_licence" | "passport" | "voter_id";

export interface WingPassSettings {
  idPrefix: string;
  idDigits: number;
  requireDocUpload: boolean;
  r2FolderPrefix: string;
  minAge: number;
  validityDays: number;
  allowedDocTypes: WingPassDocType[];
}

export const DEFAULT_WING_PASS_SETTINGS: WingPassSettings = {
  idPrefix: "XW-PASS",
  idDigits: 8,
  requireDocUpload: true,
  r2FolderPrefix: "kyc",
  minAge: 18,
  validityDays: 0,
  allowedDocTypes: ["aadhaar", "driving_licence", "passport", "voter_id"],
};

const WING_PASS_SETTINGS_KEY = "xplorwing_wing_pass_settings";

export function getWingPassSettings(): WingPassSettings {
  try {
    const raw = localStorage.getItem(WING_PASS_SETTINGS_KEY);
    if (!raw) return DEFAULT_WING_PASS_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      idPrefix: typeof parsed.idPrefix === "string" && parsed.idPrefix.trim()
        ? parsed.idPrefix.trim()
        : DEFAULT_WING_PASS_SETTINGS.idPrefix,
      idDigits: [6, 8, 10, 12].includes(Number(parsed.idDigits))
        ? Number(parsed.idDigits)
        : DEFAULT_WING_PASS_SETTINGS.idDigits,
      requireDocUpload:
        typeof parsed.requireDocUpload === "boolean"
          ? parsed.requireDocUpload
          : DEFAULT_WING_PASS_SETTINGS.requireDocUpload,
      r2FolderPrefix:
        typeof parsed.r2FolderPrefix === "string" && parsed.r2FolderPrefix.trim()
          ? parsed.r2FolderPrefix.trim().replace(/^\/+|\/+$/g, "")
          : DEFAULT_WING_PASS_SETTINGS.r2FolderPrefix,
      minAge: Number.isFinite(Number(parsed.minAge)) && Number(parsed.minAge) >= 13
        ? Number(parsed.minAge)
        : DEFAULT_WING_PASS_SETTINGS.minAge,
      validityDays: Number.isFinite(Number(parsed.validityDays)) && Number(parsed.validityDays) >= 0
        ? Number(parsed.validityDays)
        : DEFAULT_WING_PASS_SETTINGS.validityDays,
      allowedDocTypes:
        Array.isArray(parsed.allowedDocTypes) && parsed.allowedDocTypes.length > 0
          ? parsed.allowedDocTypes
          : DEFAULT_WING_PASS_SETTINGS.allowedDocTypes,
    };
  } catch {
    return DEFAULT_WING_PASS_SETTINGS;
  }
}

export function saveWingPassSettings(next: WingPassSettings): WingPassSettings {
  const sanitized: WingPassSettings = {
    ...DEFAULT_WING_PASS_SETTINGS,
    ...next,
    idPrefix: (next.idPrefix || "XW-PASS").trim(),
    idDigits: [6, 8, 10, 12].includes(Number(next.idDigits)) ? Number(next.idDigits) : 8,
    r2FolderPrefix: (next.r2FolderPrefix || "kyc").trim().replace(/^\/+|\/+$/g, "") || "kyc",
    allowedDocTypes:
      next.allowedDocTypes?.length > 0
        ? next.allowedDocTypes
        : DEFAULT_WING_PASS_SETTINGS.allowedDocTypes,
  };
  try {
    localStorage.setItem(WING_PASS_SETTINGS_KEY, JSON.stringify(sanitized));
  } catch {
    // ignore storage errors
  }
  return sanitized;
}

/**
 * Generates a deterministic, permanent Wing Pass ID (`{idPrefix}` + `{idDigits}` digits)
 * once the user's KYC is verified. Returns null if not yet verified.
 */
export function formatWingPassId(
  pass:
    | {
        id?: string | null;
        user_id?: string | null;
        verification_status?: string | null;
      }
    | null
    | undefined,
  settingsOverride?: Partial<WingPassSettings>
): string | null {
  if (!pass || pass.verification_status !== "verified") return null;
  const seed = (pass.id || pass.user_id || "").trim();
  if (!seed) return null;

  const cfg = { ...getWingPassSettings(), ...settingsOverride };
  const digits = cfg.idDigits || 8;
  const prefix = cfg.idPrefix || "XW-PASS";

  // FNV-1a 32-bit hash -> N-digit zero-padded number
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const mod = Math.pow(10, Math.min(digits, 9));
  const rawNum = String((hash >>> 0) % mod).padStart(Math.min(digits, 9), "0");
  const fullNum = digits > 9 ? rawNum.padStart(digits, "0") : rawNum;
  return `${prefix}${fullNum}`;
}

/**
 * Resolves a stored KYC document reference (R2 key, R2 public URL, or legacy Supabase Storage path)
 * into a viewable URL.
 */
export async function resolveKycDocumentUrl(
  urlOrKey: string | null | undefined
): Promise<string | null> {
  if (!urlOrKey) return null;
  const raw = urlOrKey.trim();
  if (!raw) return null;

  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    const kycIdx = raw.indexOf("/kyc/");
    if (kycIdx !== -1) {
      const key = raw.slice(kycIdx + 1).split("?")[0];
      try {
        return await presignGet(key, 3600);
      } catch {
        return raw;
      }
    }
    return raw;
  }

  if (raw.startsWith("kyc/") || !raw.includes("traveller-kyc")) {
    try {
      return await presignGet(raw, 3600);
    } catch {
      // fall through to Supabase Storage legacy check
    }
  }

  try {
    const { data } = await supabase.storage
      .from("traveller-kyc-docs")
      .createSignedUrl(raw, 3600);
    return data?.signedUrl ?? null;
  } catch {
    return null;
  }
}
