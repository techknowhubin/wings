import { useState, useEffect } from "react";
import { Clock } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface TimePickerPopoverProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

function parseTimeString(val: string): { hour12: number; minute: number; period: "AM" | "PM" } {
  const m = val?.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!m) return { hour12: 6, minute: 0, period: "AM" };
  let h = parseInt(m[1], 10);
  const min = Math.min(59, Math.max(0, parseInt(m[2], 10)));
  let period: "AM" | "PM" = (m[3]?.toUpperCase() as "AM" | "PM") || (h >= 12 ? "PM" : "AM");
  if (!m[3]) {
    if (h === 0) {
      h = 12;
      period = "AM";
    } else if (h > 12) {
      h = h - 12;
      period = "PM";
    }
  } else {
    if (h === 0) h = 12;
    if (h > 12) h = ((h - 1) % 12) + 1;
  }
  return { hour12: h, minute: min, period };
}

function formatTime12(hour12: number, minute: number, period: "AM" | "PM"): string {
  return `${String(hour12).padStart(2, "0")}:${String(minute).padStart(2, "0")} ${period}`;
}

export function TimePickerPopover({
  value,
  onChange,
  placeholder = "Pick time",
  className,
}: TimePickerPopoverProps) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"hour" | "minute">("hour");
  const parsed = parseTimeString(value);
  const [hour12, setHour12] = useState(parsed.hour12);
  const [minute, setMinute] = useState(parsed.minute);
  const [period, setPeriod] = useState<"AM" | "PM">(parsed.period);

  useEffect(() => {
    if (open) {
      const p = parseTimeString(value);
      setHour12(p.hour12);
      setMinute(p.minute);
      setPeriod(p.period);
      setMode("hour");
    }
  }, [open, value]);

  const commit = (h: number, m: number, per: "AM" | "PM") => {
    onChange(formatTime12(h, m, per));
  };

  const hours = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const minutes = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

  const handAngle = mode === "hour" ? (hour12 % 12) * 30 : minute * 6;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex items-center gap-2 h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs text-left hover:border-primary/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            !value && "text-muted-foreground",
            className
          )}
        >
          <Clock className="h-4 w-4 text-[#005445] dark:text-primary shrink-0" />
          <span className="truncate font-medium">{value || placeholder}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[272px] p-4 rounded-2xl shadow-xl" align="start">
        {/* Digital Header */}
        <div className="flex items-center justify-between bg-[#005445] text-white rounded-xl p-3 mb-3">
          <div className="flex items-baseline gap-1 text-2xl font-bold tracking-tight">
            <button
              type="button"
              onClick={() => setMode("hour")}
              className={cn(
                "px-2 py-0.5 rounded-lg transition-colors",
                mode === "hour" ? "bg-[#E5F76D] text-[#005445]" : "text-white/80 hover:text-white"
              )}
            >
              {String(hour12).padStart(2, "0")}
            </button>
            <span className="text-white/60">:</span>
            <button
              type="button"
              onClick={() => setMode("minute")}
              className={cn(
                "px-2 py-0.5 rounded-lg transition-colors",
                mode === "minute" ? "bg-[#E5F76D] text-[#005445]" : "text-white/80 hover:text-white"
              )}
            >
              {String(minute).padStart(2, "0")}
            </button>
          </div>
          <div className="flex flex-col gap-1">
            {(["AM", "PM"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setPeriod(p);
                  commit(hour12, minute, p);
                }}
                className={cn(
                  "px-2 py-0.5 rounded text-[10px] font-bold transition-colors",
                  period === p ? "bg-[#E5F76D] text-[#005445]" : "bg-white/10 text-white/75 hover:bg-white/20"
                )}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {/* Analog Clock Dial */}
        <div className="relative w-48 h-48 mx-auto rounded-full bg-muted/50 border border-border flex items-center justify-center select-none">
          {/* Center dot */}
          <div className="w-2.5 h-2.5 rounded-full bg-[#005445] z-10" />
          {/* Clock Hand */}
          <div
            className="absolute bottom-1/2 left-1/2 w-0.5 h-[66px] bg-[#005445] origin-bottom transition-transform duration-200"
            style={{ transform: `translateX(-50%) rotate(${handAngle}deg)` }}
          />
          {(mode === "hour" ? hours : minutes).map((num, idx) => {
            const angleRad = ((idx * 30 - 90) * Math.PI) / 180;
            const radius = 76;
            const x = Math.cos(angleRad) * radius;
            const y = Math.sin(angleRad) * radius;
            const isSelected = mode === "hour" ? hour12 === num : minute === num;
            return (
              <button
                key={num}
                type="button"
                style={{ transform: `translate(${x}px, ${y}px)` }}
                onClick={() => {
                  if (mode === "hour") {
                    setHour12(num);
                    commit(num, minute, period);
                    setMode("minute");
                  } else {
                    setMinute(num);
                    commit(hour12, num, period);
                  }
                }}
                className={cn(
                  "absolute w-8 h-8 rounded-full text-xs font-semibold flex items-center justify-center transition-colors z-20",
                  isSelected
                    ? "bg-[#005445] text-[#E5F76D] shadow-sm"
                    : "text-foreground hover:bg-[#005445]/10"
                )}
              >
                {mode === "minute" ? String(num).padStart(2, "0") : num}
              </button>
            );
          })}
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between gap-2 mt-3 pt-2 border-t">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 text-xs text-muted-foreground"
            onClick={() => {
              onChange("");
              setOpen(false);
            }}
          >
            Clear
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-7 text-xs bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90"
            onClick={() => {
              commit(hour12, minute, period);
              setOpen(false);
            }}
          >
            Done
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
