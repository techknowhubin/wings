import { useEffect, useRef, useState } from "react";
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
 * Single split-flap card that performs a 3D top-to-bottom flap flip
 * whenever its displayed value changes (zero parent re-renders).
 */
function FlipUnit({
  value,
  label,
  urgent,
  compact,
  mini,
}: {
  value: string;
  label: string;
  urgent: boolean;
  compact?: boolean;
  mini?: boolean;
}) {
  const prevRef = useRef(value);
  const [prevValue, setPrevValue] = useState(value);
  const [flipping, setFlipping] = useState(false);

  useEffect(() => {
    if (prevRef.current !== value) {
      setPrevValue(prevRef.current);
      prevRef.current = value;
      setFlipping(true);
      const t = window.setTimeout(() => setFlipping(false), 380);
      return () => window.clearTimeout(t);
    }
  }, [value]);

  const cardSize = mini
    ? "w-full h-[34px] rounded-lg text-sm"
    : compact
      ? "w-[36px] h-[30px] rounded-lg text-xs"
      : "w-[50px] h-[44px] rounded-xl text-xl";

  const topBg = urgent
    ? "bg-[#143324] text-[#E5F76D]"
    : "bg-[#ebfb86] text-[#0d2318]";
  const botBg = urgent
    ? "bg-[#0d2318] text-[#E5F76D]"
    : "bg-[#dff660] text-[#0d2318]";
  const borderClr = urgent ? "border-[#E5F76D]/30" : "border-[#c8e44b]/70";
  const hingeClr = urgent ? "bg-black/45" : "bg-[#0d2318]/12";

  return (
    <div className={mini ? "flex flex-col items-center w-full" : "flex flex-col items-center"}>
      <div
        className={`relative select-none font-extrabold tabular-nums tracking-tight ${cardSize} shadow-[0_2px_6px_rgba(13,35,24,0.08)] border ${borderClr} overflow-hidden`}
        style={{ perspective: "260px" }}
      >
        {/* Static top half (shows new value) */}
        <div className={`absolute inset-x-0 top-0 h-1/2 overflow-hidden flex items-end justify-center ${topBg}`}>
          <span className="translate-y-1/2 leading-none">{value}</span>
        </div>

        {/* Static bottom half (shows previous value while flipping, then new value) */}
        <div className={`absolute inset-x-0 bottom-0 h-1/2 overflow-hidden flex items-start justify-center ${botBg}`}>
          <span className="-translate-y-1/2 leading-none">{flipping ? prevValue : value}</span>
        </div>

        {/* Animated top flap folding down (old value) */}
        {flipping && (
          <div
            key={`top-${value}`}
            className={`absolute inset-x-0 top-0 h-1/2 overflow-hidden flex items-end justify-center origin-bottom ${topBg} animate-[flapTop_0.19s_ease-in_forwards]`}
            style={{ backfaceVisibility: "hidden" }}
          >
            <span className="translate-y-1/2 leading-none">{prevValue}</span>
          </div>
        )}

        {/* Animated bottom flap unfolding down (new value) */}
        {flipping && (
          <div
            key={`bot-${value}`}
            className={`absolute inset-x-0 bottom-0 h-1/2 overflow-hidden flex items-start justify-center origin-top ${botBg} animate-[flapBottom_0.19s_0.19s_ease-out_both]`}
            style={{ backfaceVisibility: "hidden" }}
          >
            <span className="-translate-y-1/2 leading-none">{value}</span>
          </div>
        )}

        {/* Center split-flap hinge line */}
        <span className={`pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-[1px] z-20 ${hingeClr}`} />
      </div>

      <span
        className={`mt-1 font-bold uppercase tracking-wider ${
          mini ? "text-[7px] mt-0.5" : compact ? "text-[8px]" : "text-[9px]"
        } ${urgent ? "text-[#0d2318]" : "text-[#435c4e]"}`}
      >
        {label}
      </span>
    </div>
  );
}

/**
 * Lightweight, isolated split-flap countdown timer.
 * Uses server time offset and updates itself via a single 1s interval without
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

  const dStr = String(days).padStart(2, "0");
  const hStr = String(hours).padStart(2, "0");
  const mStr = String(minutes).padStart(2, "0");
  const sStr = String(seconds).padStart(2, "0");

  return (
    <>
      <style>{`
        @keyframes flapTop {
          0% { transform: rotateX(0deg); }
          100% { transform: rotateX(-90deg); }
        }
        @keyframes flapBottom {
          0% { transform: rotateX(90deg); }
          100% { transform: rotateX(0deg); }
        }
      `}</style>
      {compact ? (
        <div
          className={`rounded-2xl px-3 py-2 flex items-center justify-between gap-2 border ${
            isUrgent
              ? "bg-[#f4fbe0] border-[#0d2318]/25 text-[#0d2318]"
              : "bg-[#f4fbe0] border-[#d9ec9c] text-[#0d2318]"
          }`}
        >
          <div className="flex flex-col leading-tight min-w-0">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#0d2318]">
              <Clock className="h-3 w-3 shrink-0" /> Closes in
            </span>
            <span className="text-[10px] text-[#435c4e] truncate">
              {departsLabel}
            </span>
          </div>
          <div className="flex items-start gap-1.5 shrink-0">
            <FlipUnit value={dStr} label="Days" urgent={isUrgent} compact />
            <FlipUnit value={hStr} label="Hrs" urgent={isUrgent} compact />
            <FlipUnit value={mStr} label="Min" urgent={isUrgent} compact />
            <FlipUnit value={sStr} label="Sec" urgent={isUrgent} compact />
          </div>
        </div>
      ) : (
        <div
          className={`inline-flex flex-wrap items-center gap-3.5 rounded-2xl px-4 py-2.5 border shadow-sm ${
            isUrgent
              ? "bg-[#f4fbe0] border-[#0d2318]/25 text-[#0d2318]"
              : "bg-[#f4fbe0] border-[#d9ec9c] text-[#0d2318]"
          }`}
        >
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-xl bg-[#e1f868] border border-[#c8e44b]/70 text-[#0d2318] flex items-center justify-center shrink-0">
              <Clock className="h-4 w-4" />
            </div>
            <div className="leading-tight">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#0d2318]">
                Booking closes in
              </p>
              <p className="text-[11px] text-[#435c4e]">
                Departs on {departsLabel}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <FlipUnit value={dStr} label="Days" urgent={isUrgent} />
            <FlipUnit value={hStr} label="Hours" urgent={isUrgent} />
            <FlipUnit value={mStr} label="Minutes" urgent={isUrgent} />
            <FlipUnit value={sStr} label="Seconds" urgent={isUrgent} />
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Ultra-minimal split-flap countdown for coupon cards on the Home page.
 */
export function MiniFlipCountdown({ targetIso }: { targetIso: string }) {
  const targetMs = new Date(targetIso).getTime();
  const [diffMs, setDiffMs] = useState(() =>
    isNaN(targetMs) ? 0 : Math.max(0, targetMs - getServerNowMs())
  );

  useEffect(() => {
    if (isNaN(targetMs)) return;
    let active = true;
    syncServerTimeOffset().then(() => {
      if (active) setDiffMs(Math.max(0, targetMs - getServerNowMs()));
    });

    const id = window.setInterval(() => {
      const next = Math.max(0, targetMs - getServerNowMs());
      setDiffMs(next);
      if (next <= 0) window.clearInterval(id);
    }, 1000);

    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [targetMs]);

  if (isNaN(targetMs) || diffMs <= 0) return null;

  const { days, hours, minutes, seconds, isUrgent } = formatCountdownParts(diffMs);

  return (
    <>
      <style>{`
        @keyframes flapTop {
          0% { transform: rotateX(0deg); }
          100% { transform: rotateX(-90deg); }
        }
        @keyframes flapBottom {
          0% { transform: rotateX(90deg); }
          100% { transform: rotateX(0deg); }
        }
      `}</style>
      <div className="w-[90%] mx-auto grid grid-cols-4 gap-1.5">
        <FlipUnit value={String(days).padStart(2, "0")} label="Days" urgent={isUrgent} mini />
        <FlipUnit value={String(hours).padStart(2, "0")} label="Hrs" urgent={isUrgent} mini />
        <FlipUnit value={String(minutes).padStart(2, "0")} label="Min" urgent={isUrgent} mini />
        <FlipUnit value={String(seconds).padStart(2, "0")} label="Sec" urgent={isUrgent} mini />
      </div>
    </>
  );
}
