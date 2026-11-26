import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Clock, AlertTriangle } from "lucide-react";
import {
  formatCountdownParts,
  getDepartureCutoffMs,
  getServerNowMs,
  syncServerTimeOffset,
} from "@/lib/server-time";

interface CountdownTimerProps {
  departureDate: string;
  cutoffDays?: number;
  cutoffTime?: string;
  bookingClosesAt?: string | null;
  compact?: boolean;
  onExpired?: () => void;
}

/**
 * Lightweight, isolated countdown timer.
 * Uses server time offset and updates itself via a single interval without
 * triggering re-renders of the parent page.
 */
export function CountdownTimer({
  departureDate,
  cutoffDays = 2,
  cutoffTime = "23:59",
  bookingClosesAt,
  compact = false,
  onExpired,
}: CountdownTimerProps) {
  const targetMs = getDepartureCutoffMs(departureDate, cutoffDays, cutoffTime, bookingClosesAt);
  const [diffMs, setDiffMs] = useState(() => Math.max(0, targetMs - getServerNowMs()));

  useEffect(() => {
    let active = true;
    syncServerTimeOffset().then(() => {
      if (active) setDiffMs(Math.max(0, targetMs - getServerNowMs()));
    });

    const id = window.setInterval(() => {
      const next = Math.max(0, targetMs - getServerNowMs());
      setDiffMs(next);
      if (next <= 0) {
        window.clearInterval(id);
        onExpired?.();
      }
    }, 1000);

    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [targetMs]);

  const { days, hours, minutes, seconds, isUrgent, isClosed } = formatCountdownParts(diffMs);
  const departsLabel = format(new Date(departureDate + "T00:00:00"), "EEE, dd MMM");

  if (isClosed) {
    return (
      <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 font-semibold flex items-center gap-2">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        <span>Bookings closed for {departsLabel}</span>
      </div>
    );
  }

  if (compact) {
    return (
      <div
        className={`rounded-xl px-3 py-2 text-xs flex items-center justify-between gap-2 ${
          isUrgent
            ? "bg-[#0d2318] text-[#E5F76D] animate-pulse"
            : "bg-[#0d2318]/[0.05] text-[#0d2318] border border-[#0d2318]/15"
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          <div className="truncate">
            <span className="font-bold">Booking closes in </span>
            <span className="font-extrabold tabular-nums">
              {days}d : {String(hours).padStart(2, "0")}h : {String(minutes).padStart(2, "0")}m : {String(seconds).padStart(2, "0")}s
            </span>
          </div>
        </div>
        <span className={`text-[10px] shrink-0 ${isUrgent ? "text-[#E5F76D]/80" : "text-muted-foreground"}`}>
          Departs {departsLabel}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex flex-wrap items-center gap-3 rounded-2xl px-3.5 py-2 border ${
        isUrgent
          ? "bg-[#0d2318] text-[#E5F76D] border-[#E5F76D]/40 animate-pulse"
          : "bg-white text-[#0d2318] border-[#0d2318]/15 shadow-sm"
      }`}
    >
      <div className="flex items-center gap-1.5 text-xs font-bold">
        <Clock className="h-3.5 w-3.5" />
        <span>Booking closes in</span>
      </div>
      <div className="flex items-center gap-1 font-extrabold text-sm tabular-nums">
        <span className={`px-2 py-0.5 rounded-lg ${isUrgent ? "bg-[#E5F76D] text-[#0d2318]" : "bg-[#0d2318]/[0.06] text-[#0d2318]"}`}>
          {days}d
        </span>
        <span>:</span>
        <span className={`px-2 py-0.5 rounded-lg ${isUrgent ? "bg-[#E5F76D] text-[#0d2318]" : "bg-[#0d2318]/[0.06] text-[#0d2318]"}`}>
          {String(hours).padStart(2, "0")}h
        </span>
        <span>:</span>
        <span className={`px-2 py-0.5 rounded-lg ${isUrgent ? "bg-[#E5F76D] text-[#0d2318]" : "bg-[#0d2318]/[0.06] text-[#0d2318]"}`}>
          {String(minutes).padStart(2, "0")}m
        </span>
        <span>:</span>
        <span className={`px-2 py-0.5 rounded-lg ${isUrgent ? "bg-[#E5F76D] text-[#0d2318]" : "bg-[#0d2318]/[0.06] text-[#0d2318]"}`}>
          {String(seconds).padStart(2, "0")}s
        </span>
      </div>
      <span className={`text-[11px] ${isUrgent ? "text-[#E5F76D]/80" : "text-muted-foreground"}`}>
        Departs on {departsLabel}
      </span>
    </div>
  );
}
