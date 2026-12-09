import { useState } from "react";
import { Clock } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { CabTimeSlot } from "@/lib/cabTiming";

interface CabTimeSlotPickerProps {
  value: string;
  onChange: (value: string) => void;
  slots: CabTimeSlot[];
  placeholder?: string;
  className?: string;
  portalled?: boolean;
  compact?: boolean;
}

export function CabTimeSlotPicker({
  value,
  onChange,
  slots,
  placeholder = "Select time",
  className,
  portalled = true,
  compact = false,
}: CabTimeSlotPickerProps) {
  const [open, setOpen] = useState(false);
  const selectedSlot = slots.find((s) => s.value === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            compact
              ? "flex items-center gap-1 shrink-0 text-[11px] font-medium text-foreground text-left focus-visible:outline-none"
              : "flex items-center gap-2.5 h-10 w-full rounded-xl border border-[#e2e8f0] dark:border-border bg-white dark:bg-card px-3.5 py-2 text-sm text-foreground text-left hover:border-[#005445]/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005445]/30",
            !selectedSlot && "text-muted-foreground",
            className
          )}
        >
          <Clock className={cn(compact ? "h-3 w-3" : "h-4 w-4", "text-[#005445] dark:text-primary shrink-0")} />
          <span className="truncate font-medium">
            {selectedSlot ? selectedSlot.label : placeholder}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent portalled={portalled} className="w-72 p-3 rounded-2xl border border-[#e2e8f0] dark:border-border bg-white dark:bg-card text-foreground shadow-xl" align="end">
        <div className="mb-2 flex items-center justify-between px-1">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Available Pickup Times
          </span>
          <span className="text-[11px] text-muted-foreground">{slots.length} slots</span>
        </div>
        {slots.length === 0 ? (
          <p className="py-4 text-center text-xs text-muted-foreground">
            No available slots for this date. Please select a later date.
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-1.5 max-h-60 overflow-y-auto pr-1">
            {slots.map((slot) => {
              const active = slot.value === value;
              return (
                <button
                  key={slot.value}
                  type="button"
                  onClick={() => {
                    onChange(slot.value);
                    setOpen(false);
                  }}
                  className={cn(
                    "px-2 py-2 rounded-lg text-xs font-medium transition-colors border text-center",
                    active
                      ? "bg-[#005445] text-white border-[#005445] shadow-sm"
                      : "bg-background hover:bg-muted border-border/60 text-foreground"
                  )}
                >
                  {slot.label}
                </button>
              );
            })}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
