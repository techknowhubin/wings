import type { ReactNode } from "react";
import { X } from "lucide-react";
import { DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";

interface BrandedModalShellProps {
  title: ReactNode;
  icon?: ReactNode;
  badge?: string;
  onClose?: () => void;
  maxWidthClass?: string;
  children: ReactNode;
}

export function BrandedModalShell({
  title,
  icon,
  badge,
  onClose,
  maxWidthClass = "sm:max-w-[540px]",
  children,
}: BrandedModalShellProps) {
  return (
    <DialogContent
      className={`w-[92vw] sm:w-full max-w-[92vw] ${maxWidthClass} max-h-[95dvh] overflow-y-auto p-0 bg-transparent border-0 shadow-none [&>button]:hidden`}
    >
      <DialogTitle className="sr-only">{typeof title === "string" ? title : "Dialog"}</DialogTitle>
      <DialogDescription className="sr-only">Modal dialog</DialogDescription>
      <div className="w-full max-w-full min-w-0 overflow-hidden rounded-[20px] sm:rounded-[22px] bg-gradient-to-b from-[#005445] via-[#005445] to-[#003b30] p-1.5 sm:p-2 shadow-2xl">
        <div className="px-1.5 pt-0.5 pb-1.5 sm:pb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {icon}
            <h3 className="font-['Public_Sans','Plus_Jakarta_Sans',sans-serif] text-sm sm:text-base font-extrabold text-white truncate">
              {title}
            </h3>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {badge && (
              <Badge className="bg-[#E5F76D] text-[#005445] border-0 text-[10px] font-bold px-2 py-0.5 rounded-full">
                {badge}
              </Badge>
            )}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="h-6 w-6 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
        <div className="w-full min-w-0 overflow-hidden rounded-[15px] sm:rounded-[16px] bg-card text-foreground p-2.5 sm:p-3.5 shadow-xl">
          {children}
        </div>
      </div>
    </DialogContent>
  );
}
