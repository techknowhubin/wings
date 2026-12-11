import { useState } from "react";
import { format } from "date-fns";
import { Calendar as CalendarIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";

interface DatePickerPopoverProps {
  value: string; // YYYY-MM-DD
  onChange: (ymd: string) => void;
  minDate?: Date;
  maxDate?: Date;
  placeholder?: string;
  className?: string;
  portalled?: boolean;
  compact?: boolean;
}

export function formatLocalYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function DatePickerPopover({
  value,
  onChange,
  minDate,
  maxDate,
  placeholder = "Select date",
  className,
  portalled = true,
  compact = false,
}: DatePickerPopoverProps) {
  const [open, setOpen] = useState(false);

  const selectedDate = value ? new Date(value + "T00:00:00") : undefined;
  const isValidDate = selectedDate && !isNaN(selectedDate.getTime());

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            compact
              ? "flex items-center gap-1 min-w-0 text-xs font-bold text-foreground text-left focus-visible:outline-none transition-colors hover:text-[#005445]"
              : "flex items-center gap-2.5 h-10 w-full rounded-xl border border-[#e2e8f0] dark:border-border bg-white dark:bg-card px-3.5 py-2 text-sm text-foreground text-left hover:border-[#005445]/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005445]/30",
            !isValidDate && "text-muted-foreground",
            className
          )}
        >
          <CalendarIcon className={cn(compact ? "h-3 w-3" : "h-4 w-4", "text-[#005445] dark:text-primary shrink-0")} />
          <span className="truncate font-medium">
            {isValidDate ? format(selectedDate, compact ? "dd MMM" : "dd MMM yyyy") : placeholder}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent portalled={portalled} className="w-auto p-0 rounded-2xl border border-[#e2e8f0] dark:border-border bg-white dark:bg-card text-foreground shadow-xl" align="start">
        <Calendar
          mode="single"
          selected={isValidDate ? selectedDate : undefined}
          onSelect={(date) => {
            if (date) {
              onChange(formatLocalYMD(date));
              setOpen(false);
            }
          }}
          disabled={(date) => {
            const dZero = new Date(date.getFullYear(), date.getMonth(), date.getDate());
            if (minDate) {
              const minZero = new Date(minDate.getFullYear(), minDate.getMonth(), minDate.getDate());
              if (dZero < minZero) return true;
            }
            if (maxDate) {
              const maxZero = new Date(maxDate.getFullYear(), maxDate.getMonth(), maxDate.getDate());
              if (dZero > maxZero) return true;
            }
            return false;
          }}
          initialFocus
        />
      </PopoverContent>
    </Popover>
  );
}
