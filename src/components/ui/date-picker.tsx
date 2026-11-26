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
  placeholder?: string;
  className?: string;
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
  placeholder = "Select date",
  className,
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
            "flex items-center gap-2.5 h-10 w-full rounded-xl border border-input bg-background px-3.5 py-2 text-sm text-left hover:border-primary/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            !isValidDate && "text-muted-foreground",
            className
          )}
        >
          <CalendarIcon className="h-4 w-4 text-muted-foreground shrink-0" />
          <span className="truncate font-medium">
            {isValidDate ? format(selectedDate, "dd MMM yyyy") : placeholder}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0 rounded-2xl shadow-lg" align="start">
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
            if (!minDate) return false;
            const dZero = new Date(date.getFullYear(), date.getMonth(), date.getDate());
            const mZero = new Date(minDate.getFullYear(), minDate.getMonth(), minDate.getDate());
            return dZero < mZero;
          }}
          initialFocus
        />
      </PopoverContent>
    </Popover>
  );
}
