import { useId } from "react";
import { cn } from "@/lib/utils";

interface OfferSealIconProps {
  className?: string;
}

const SEAL_PATH = (() => {
  const cx = 50;
  const cy = 50;
  const points = 10;
  const rOut = 42;
  const rIn = 33.5;
  const coords: string[] = [];

  for (let i = 0; i < points * 2; i++) {
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const r = i % 2 === 0 ? rOut : rIn;
    const x = (cx + r * Math.cos(angle)).toFixed(2);
    const y = (cy + r * Math.sin(angle)).toFixed(2);
    coords.push(`${i === 0 ? "M" : "L"}${x},${y}`);
  }

  return `${coords.join(" ")} Z`;
})();

/**
 * Scalloped discount seal icon in Xplorwing's forest-to-emerald gradient green theme.
 */
export function OfferSealIcon({ className }: OfferSealIconProps) {
  const gradId = useId().replace(/:/g, "");

  return (
    <svg
      viewBox="0 0 100 100"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      <defs>
        <linearGradient id={gradId} x1="12%" y1="10%" x2="88%" y2="90%">
          <stop offset="0%" stopColor="#2d7a53" />
          <stop offset="52%" stopColor="#17442d" />
          <stop offset="100%" stopColor="#0d2318" />
        </linearGradient>
      </defs>

      <path
        d={SEAL_PATH}
        fill={`url(#${gradId})`}
        stroke={`url(#${gradId})`}
        strokeWidth="9"
        strokeLinejoin="round"
      />

      {/* Bold percent symbol */}
      <circle
        cx="37.5"
        cy="37.5"
        r="6.2"
        fill="none"
        stroke="#E5F76D"
        strokeWidth="5.2"
      />
      <line
        x1="63.5"
        y1="32.5"
        x2="36.5"
        y2="67.5"
        stroke="#E5F76D"
        strokeWidth="5.6"
        strokeLinecap="round"
      />
      <circle
        cx="62.5"
        cy="62.5"
        r="6.2"
        fill="none"
        stroke="#E5F76D"
        strokeWidth="5.2"
      />
    </svg>
  );
}
