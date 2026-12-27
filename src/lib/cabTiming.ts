import { addDays, format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";

export interface CabTimingSettings {
  same_day_restrictions_enabled: boolean;
  min_advance_hours: number;
  available_time_slots: string[];
  blocked_time_slots: string[];
}

export const DEFAULT_CAB_TIMING_SETTINGS: CabTimingSettings = {
  same_day_restrictions_enabled: true,
  min_advance_hours: 15,
  available_time_slots: [],
  blocked_time_slots: [],
};

export interface CabTimeSlot {
  value: string;
  label: string;
}

/**
 * Returns the earliest selectable YYYY-MM-DD date for cab bookings.
 * When same-day restrictions are enabled, today's date is always disabled
 * and the date is at least `now + min_advance_hours`.
 */
export function getMinCabBookingDate(
  settings: CabTimingSettings,
  now: Date = new Date()
): string {
  if (!settings.same_day_restrictions_enabled) {
    return format(now, "yyyy-MM-dd");
  }
  const tomorrowStr = format(addDays(now, 1), "yyyy-MM-dd");
  const minHours = Math.max(1, Number(settings.min_advance_hours || 1));
  const earliestAllowed = new Date(now.getTime() + minHours * 60 * 60 * 1000);
  const earliestStr = format(earliestAllowed, "yyyy-MM-dd");
  return earliestStr > tomorrowStr ? earliestStr : tomorrowStr;
}

/**
 * Filters 30-minute time slots according to advance-hours rules,
 * same-day restriction, and admin available/blocked slot lists.
 */
export function getFilteredCabTimeSlots(
  travelDate: string,
  settings: CabTimingSettings,
  now: Date = new Date()
): CabTimeSlot[] {
  const allSlots: CabTimeSlot[] = Array.from({ length: 48 }, (_, i) => {
    const h = Math.floor(i / 2);
    const m = i % 2 === 0 ? "00" : "30";
    const hh = String(h).padStart(2, "0");
    const timeStr = `${hh}:${m}`;
    const ampm = h < 12 ? "AM" : "PM";
    const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
    const displayStr = `${String(h12).padStart(2, "0")}:${m} ${ampm}`;
    return { value: timeStr, label: displayStr };
  });

  const todayStr = format(now, "yyyy-MM-dd");
  const minHours = Math.max(1, Number(settings.min_advance_hours || 1));

  return allSlots.filter((slot) => {
    const [sh, sm] = slot.value.split(":").map(Number);

    if (travelDate) {
      if (settings.same_day_restrictions_enabled && travelDate <= todayStr) {
        return false;
      }

      const [ty, tm, td] = travelDate.split("-").map(Number);
      const slotDate = new Date(ty, tm - 1, td, sh, sm, 0, 0);
      const diffHours = (slotDate.getTime() - now.getTime()) / (1000 * 60 * 60);

      if (settings.same_day_restrictions_enabled) {
        if (diffHours < minHours) return false;
      } else if (diffHours < 0) {
        return false;
      }
    }

    if (
      settings.available_time_slots.length > 0 &&
      !settings.available_time_slots.includes(slot.value)
    ) {
      return false;
    }

    if (settings.blocked_time_slots.includes(slot.value)) {
      return false;
    }

    return true;
  });
}

const TIMING_CACHE_TTL_MS = 5 * 60 * 1000;
let cachedCabTiming: CabTimingSettings | null = null;
let cachedCabTimingAt = 0;
let cabTimingInFlight: Promise<CabTimingSettings> | null = null;

/**
 * Fetches cab timing settings from `platform_settings` once per 5 minutes
 * and deduplicates concurrent in-flight requests across components.
 */
export async function fetchCabTimingSettings(): Promise<CabTimingSettings> {
  const now = Date.now();
  if (cachedCabTiming && now - cachedCabTimingAt < TIMING_CACHE_TTL_MS) {
    return cachedCabTiming;
  }
  if (cabTimingInFlight) return cabTimingInFlight;

  cabTimingInFlight = (async () => {
    try {
      const { data, error } = await supabase
        .from("platform_settings" as any)
        .select(
          "same_day_restrictions_enabled, min_advance_hours, available_time_slots, blocked_time_slots"
        )
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (data && !error) {
        const d: any = data;
        const resolved: CabTimingSettings = {
          same_day_restrictions_enabled:
            d.same_day_restrictions_enabled !== false,
          min_advance_hours: Number(
            d.min_advance_hours ?? DEFAULT_CAB_TIMING_SETTINGS.min_advance_hours
          ),
          available_time_slots: Array.isArray(d.available_time_slots)
            ? (d.available_time_slots as string[])
            : [],
          blocked_time_slots: Array.isArray(d.blocked_time_slots)
            ? (d.blocked_time_slots as string[])
            : [],
        };
        cachedCabTiming = resolved;
        cachedCabTimingAt = Date.now();
        return resolved;
      }
    } catch {
      /* fall back to default settings */
    } finally {
      cabTimingInFlight = null;
    }
    cachedCabTiming = DEFAULT_CAB_TIMING_SETTINGS;
    cachedCabTimingAt = Date.now();
    return DEFAULT_CAB_TIMING_SETTINGS;
  })();

  return cabTimingInFlight;
}

const ADMIN_HOST_CACHE_TTL_MS = 10 * 60 * 1000;
let cachedAdminHostId: string | null = null;
let cachedAdminHostAt = 0;
let adminHostInFlight: Promise<string> | null = null;

/**
 * Fetches an admin user_id once per 10 minutes and deduplicates concurrent
 * requests across cab booking components.
 */
export async function fetchAdminHostId(): Promise<string> {
  const now = Date.now();
  if (cachedAdminHostId !== null && now - cachedAdminHostAt < ADMIN_HOST_CACHE_TTL_MS) {
    return cachedAdminHostId;
  }
  if (adminHostInFlight) return adminHostInFlight;

  adminHostInFlight = (async () => {
    try {
      const { data } = await supabase
        .from("user_roles")
        .select("user_id")
        .eq("role", "admin")
        .limit(1)
        .maybeSingle();
      const id = data?.user_id || "";
      cachedAdminHostId = id;
      cachedAdminHostAt = Date.now();
      return id;
    } catch {
      return "";
    } finally {
      adminHostInFlight = null;
    }
  })();

  return adminHostInFlight;
}
