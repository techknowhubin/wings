import { supabase } from "@/integrations/supabase/client";

export type UrgencyDisplayMode = "seats_left" | "seats_booked" | "both";

export interface ExperienceUrgencyConfig {
  enabled: boolean;
  displayMode: UrgencyDisplayMode;
  minVisibleSeatsLeft: number;
  rampStartDays: number;
  earlyFillPct: number;
  midFillPct: number;
  lateFillPct: number;
}

export const DEFAULT_EXPERIENCE_URGENCY_CONFIG: ExperienceUrgencyConfig = {
  enabled: true,
  displayMode: "both",
  minVisibleSeatsLeft: 2,
  rampStartDays: 14,
  earlyFillPct: 25,
  midFillPct: 55,
  lateFillPct: 82,
};

export const EXPERIENCE_URGENCY_UPDATED_EVENT = "wings:experience-urgency-updated";
const LOCAL_STORAGE_KEY = "wings_experience_urgency_config_v1";
const PLATFORM_SETTINGS_ID = "00000000-0000-0000-0000-000000000001";

export function normalizeExperienceUrgencyConfig(raw: unknown): ExperienceUrgencyConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_EXPERIENCE_URGENCY_CONFIG;
  const obj = raw as Partial<ExperienceUrgencyConfig>;
  const mode: UrgencyDisplayMode =
    obj.displayMode === "seats_left" || obj.displayMode === "seats_booked" || obj.displayMode === "both"
      ? obj.displayMode
      : DEFAULT_EXPERIENCE_URGENCY_CONFIG.displayMode;
  return {
    enabled: obj.enabled !== false,
    displayMode: mode,
    minVisibleSeatsLeft: Math.max(1, Math.min(10, Number(obj.minVisibleSeatsLeft ?? 2) || 2)),
    rampStartDays: Math.max(1, Math.min(60, Number(obj.rampStartDays ?? 14) || 14)),
    earlyFillPct: Math.max(5, Math.min(90, Number(obj.earlyFillPct ?? 25) || 25)),
    midFillPct: Math.max(10, Math.min(95, Number(obj.midFillPct ?? 55) || 55)),
    lateFillPct: Math.max(20, Math.min(95, Number(obj.lateFillPct ?? 82) || 82)),
  };
}

export function readCachedExperienceUrgencyConfig(): ExperienceUrgencyConfig {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return DEFAULT_EXPERIENCE_URGENCY_CONFIG;
    return normalizeExperienceUrgencyConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_EXPERIENCE_URGENCY_CONFIG;
  }
}

export async function fetchExperienceUrgencyConfig(): Promise<ExperienceUrgencyConfig> {
  const cached = readCachedExperienceUrgencyConfig();
  try {
    const { data, error } = await supabase
      .from("platform_settings" as any)
      .select("experience_urgency_settings")
      .eq("id", PLATFORM_SETTINGS_ID)
      .maybeSingle();
    if (!error && data && (data as any).experience_urgency_settings) {
      const normalized = normalizeExperienceUrgencyConfig((data as any).experience_urgency_settings);
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(normalized));
      } catch {
        // ignore
      }
      return normalized;
    }
  } catch {
    // column may not exist yet; fall back to localStorage
  }
  return cached;
}

export async function saveExperienceUrgencyConfig(
  config: ExperienceUrgencyConfig
): Promise<{ savedToDb: boolean }> {
  const normalized = normalizeExperienceUrgencyConfig(config);
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore
  }
  window.dispatchEvent(
    new CustomEvent<ExperienceUrgencyConfig>(EXPERIENCE_URGENCY_UPDATED_EVENT, {
      detail: normalized,
    })
  );
  try {
    const { error } = await supabase
      .from("platform_settings" as any)
      .update({ experience_urgency_settings: normalized } as any)
      .eq("id", PLATFORM_SETTINGS_ID);
    if (!error) return { savedToDb: true };
  } catch {
    // ignore if column not yet added
  }
  return { savedToDb: false };
}

function hashSeed(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export interface DisplaySeatUrgencyResult {
  realBookedSeats: number;
  realSeatsLeft: number;
  displayBookedSeats: number;
  displaySeatsLeft: number;
  displayBookedPct: number;
  isUrgencyActive: boolean;
  label: string;
}

export function computeDisplaySeatUrgency(params: {
  departureId: string;
  departureDate: string;
  capacity: number;
  realBookedSeats: number;
  cutoffMs: number;
  nowMs: number;
  config: ExperienceUrgencyConfig;
}): DisplaySeatUrgencyResult {
  const capacity = Math.max(1, Number(params.capacity) || 1);
  const realBooked = Math.max(0, Math.min(capacity, Number(params.realBookedSeats) || 0));
  const realLeft = Math.max(0, capacity - realBooked);

  if (!params.config.enabled || realLeft <= 0) {
    const pct = Math.round((realBooked / capacity) * 100);
    return {
      realBookedSeats: realBooked,
      realSeatsLeft: realLeft,
      displayBookedSeats: realBooked,
      displaySeatsLeft: realLeft,
      displayBookedPct: pct,
      isUrgencyActive: false,
      label: realLeft > 0 ? `Only ${realLeft} seats left` : "Sold Out",
    };
  }

  const hoursRemaining = Math.max(0, (params.cutoffMs - params.nowMs) / 3_600_000);
  const rampHours = Math.max(24, params.config.rampStartDays * 24);

  let targetPct: number;
  if (hoursRemaining >= rampHours) {
    targetPct = params.config.earlyFillPct * 0.7;
  } else if (hoursRemaining >= 72) {
    const progress = 1 - (hoursRemaining - 72) / Math.max(1, rampHours - 72);
    targetPct =
      params.config.earlyFillPct +
      (params.config.midFillPct - params.config.earlyFillPct) * progress;
  } else {
    const progress = 1 - hoursRemaining / 72;
    targetPct =
      params.config.midFillPct +
      (params.config.lateFillPct - params.config.midFillPct) * progress;
  }

  // Deterministic 0-1 seat variation per departure so trips don't look identical
  const jitter = hashSeed(`${params.departureId}-${params.departureDate}`) % 2;
  const rawDummyBooked = Math.round((capacity * targetPct) / 100) + jitter;
  const maxAllowedDummy = Math.max(realBooked, capacity - Math.max(1, params.config.minVisibleSeatsLeft));
  const displayBooked = Math.min(maxAllowedDummy, Math.max(realBooked, rawDummyBooked));
  const displayLeft = Math.max(0, capacity - displayBooked);
  const displayPct = Math.round((displayBooked / capacity) * 100);

  let label = "";
  if (params.config.displayMode === "seats_left") {
    label = `Only ${displayLeft} ${displayLeft === 1 ? "seat" : "seats"} left`;
  } else if (params.config.displayMode === "seats_booked") {
    label = `${displayBooked} seats booked`;
  } else {
    label = `${displayBooked} booked · Only ${displayLeft} ${displayLeft === 1 ? "seat" : "seats"} left`;
  }

  return {
    realBookedSeats: realBooked,
    realSeatsLeft: realLeft,
    displayBookedSeats: displayBooked,
    displaySeatsLeft: displayLeft,
    displayBookedPct: displayPct,
    isUrgencyActive: displayBooked > realBooked,
    label,
  };
}
