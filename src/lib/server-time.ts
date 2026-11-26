import { supabase } from "@/integrations/supabase/client";

let cachedOffsetMs: number | null = null;
let inflightPromise: Promise<number> | null = null;

/**
 * Fetch Supabase server time once per session and cache (serverNow - localNow)
 * so tampered device clocks cannot extend or shorten booking cutoffs.
 */
export async function syncServerTimeOffset(): Promise<number> {
  if (cachedOffsetMs !== null) return cachedOffsetMs;
  if (inflightPromise) return inflightPromise;

  inflightPromise = (async () => {
    try {
      const before = Date.now();
      const { data, error } = await supabase.rpc("get_server_time" as any);
      const after = Date.now();
      if (!error && data) {
        const serverMs = new Date(data as string).getTime();
        const rttHalf = (after - before) / 2;
        cachedOffsetMs = serverMs - (before + rttHalf);
        return cachedOffsetMs;
      }
    } catch {
      /* fallback to 0 offset if RPC not migrated yet */
    }
    cachedOffsetMs = 0;
    return 0;
  })();

  return inflightPromise;
}

export function getServerNowMs(): number {
  return Date.now() + (cachedOffsetMs ?? 0);
}

/**
 * Computes the UTC millisecond timestamp for booking cutoff in IST (+05:30).
 * Cutoff = (departureDate - cutoffDays) at cutoffTime IST.
 */
export function getDepartureCutoffMs(
  departureDate: string,
  cutoffDays = 2,
  cutoffTime = "23:59",
  bookingClosesAt?: string | null
): number {
  if (bookingClosesAt) {
    const parsed = new Date(bookingClosesAt).getTime();
    if (!isNaN(parsed)) return parsed;
  }
  const [y, m, d] = departureDate.split("-").map(Number);
  // Create date in UTC then shift by cutoffDays
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - (Number(cutoffDays) || 0));
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  const cleanTime = /^\d{2}:\d{2}$/.test(cutoffTime || "") ? cutoffTime : "23:59";
  // Parse explicitly as IST (+05:30)
  return new Date(`${yyyy}-${mm}-${dd}T${cleanTime}:00+05:30`).getTime();
}

export function formatCountdownParts(diffMs: number) {
  const clamped = Math.max(0, diffMs);
  const totalSeconds = Math.floor(clamped / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds, isUrgent: clamped > 0 && clamped < 86400_000, isClosed: clamped <= 0 };
}
