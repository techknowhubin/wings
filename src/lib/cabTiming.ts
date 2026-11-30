import { addDays, format } from "date-fns";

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
