import * as React from "react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

const Checkbox = React.forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>
>(({ className, ...props }, ref) => (
  <CheckboxPrimitive.Root
    ref={ref}
    className={cn(
      "peer h-4 w-4 shrink-0 rounded-sm border-2 border-[#0d2318]/45 bg-white ring-offset-background hover:border-[#0d2318] data-[state=checked]:bg-[#0d2318] data-[state=checked]:border-[#0d2318] data-[state=checked]:text-[#E5F76D] data-[state=indeterminate]:bg-[#0d2318] data-[state=indeterminate]:border-[#0d2318] data-[state=indeterminate]:text-[#E5F76D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0d2318] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
      className,
    )}
    {...props}
  >
    <CheckboxPrimitive.Indicator className={cn("flex items-center justify-center text-current")}>
      <Check className="h-4 w-4" />
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
));
Checkbox.displayName = CheckboxPrimitive.Root.displayName;

export { Checkbox };
