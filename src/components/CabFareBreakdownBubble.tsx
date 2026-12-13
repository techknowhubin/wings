import { useState } from "react";
import { FileText, Info } from "lucide-react";
import {
  Popover,
  PopoverArrow,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export interface FareBreakdownBubbleRow {
  label: string;
  value: string;
  tone?: "default" | "green" | "amber";
}

interface CabFareBreakdownBubbleProps {
  title?: string;
  subtitle?: string;
  rows: FareBreakdownBubbleRow[];
  totalLabel?: string;
  totalValue: string;
  totalSubtext?: string;
}

export default function CabFareBreakdownBubble({
  title = "Fare Breakdown",
  subtitle,
  rows,
  totalLabel = "Total Payable",
  totalValue,
  totalSubtext,
}: CabFareBreakdownBubbleProps) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div
        className="inline-flex items-center"
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") setOpen(true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") setOpen(false);
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpen((v) => !v);
            }}
            aria-label="View fare breakdown"
            title="View fare breakdown"
            className="h-4 w-4 rounded-full bg-[#005445]/10 hover:bg-[#005445]/20 dark:bg-[#E5F76D]/15 dark:hover:bg-[#E5F76D]/25 text-[#005445] dark:text-[#E5F76D] inline-flex items-center justify-center transition-colors shrink-0"
          >
            <Info className="h-2.5 w-2.5" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          align="center"
          sideOffset={12}
          collisionPadding={12}
          onOpenAutoFocus={(e) => e.preventDefault()}
          className="w-[min(86vw,310px)] rounded-2xl p-3.5 shadow-2xl border border-[#005445]/25 dark:border-[#E5F76D]/30 bg-card text-foreground z-[1300] space-y-2.5"
        >
          <PopoverArrow asChild width={26} height={13}>
            <svg
              width="26"
              height="13"
              viewBox="0 0 26 13"
              className="block -mt-[1px] drop-shadow-[0_2px_3px_rgba(0,0,0,0.06)]"
            >
              <polygon points="0,0 13,12 26,0" className="fill-card" />
              <polyline
                points="1,0 13,11.5 25,0"
                fill="none"
                className="stroke-[#005445]/25 dark:stroke-[#E5F76D]/30"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </svg>
          </PopoverArrow>

          <div>
            <p className="text-xs font-extrabold flex items-center gap-1.5 text-foreground">
              <FileText className="h-3.5 w-3.5 text-[#005445] dark:text-[#E5F76D]" />
              {title}
            </p>
            {subtitle && (
              <p className="text-[10.5px] text-muted-foreground mt-0.5">{subtitle}</p>
            )}
          </div>

          <div className="space-y-1 text-[11px] leading-tight border-y border-border/70 py-2">
            {rows.map((r, i) => (
              <div
                key={`${r.label}-${i}`}
                className={`flex justify-between gap-2 ${
                  r.tone === "amber"
                    ? "text-amber-700 dark:text-amber-300"
                    : r.tone === "green"
                    ? "text-emerald-700 dark:text-emerald-400"
                    : ""
                }`}
              >
                <span className={r.tone ? "" : "text-muted-foreground"}>{r.label}</span>
                <span className="font-semibold shrink-0">{r.value}</span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold">{totalLabel}</p>
              {totalSubtext && (
                <p className="text-[10px] font-semibold text-muted-foreground">
                  {totalSubtext}
                </p>
              )}
            </div>
            <p className="text-lg font-black text-[#005445] dark:text-[#E5F76D]">
              {totalValue}
            </p>
          </div>
        </PopoverContent>
      </div>
    </Popover>
  );
}
