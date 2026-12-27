import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";

export type LinkInBioCardStyle =
  | "compact"
  | "full_image"
  | "full_image_compact"
  | "full_button"
  | "featured_card"
  | "two_col_card";

export interface PriorityLinkStyles {
  ownTrips: LinkInBioCardStyle;
  otherTrips: LinkInBioCardStyle;
  services: LinkInBioCardStyle;
}

export const DEFAULT_PRIORITY_STYLES: PriorityLinkStyles = {
  ownTrips: "full_image",
  otherTrips: "two_col_card",
  services: "full_button",
};

export const LINK_STYLE_OPTIONS: {
  value: LinkInBioCardStyle;
  label: string;
  description: string;
}[] = [
  {
    value: "compact",
    label: "Compact Card",
    description: "Square thumbnail on left with title & price",
  },
  {
    value: "full_image",
    label: "Full Image Button 1",
    description: "Tall full-bleed image banner with overlay text & link",
  },
  {
    value: "full_image_compact",
    label: "Full Image Button 2",
    description: "Minimal-height rectangular button with rounded corners & full-bleed image",
  },
  {
    value: "full_button",
    label: "Full-Width Button",
    description: "Clean full-width pill/button style without thumbnail",
  },
  {
    value: "featured_card",
    label: "Large Media Card",
    description: "Wide image banner on top with details below",
  },
  {
    value: "two_col_card",
    label: "2-Column Grid Card",
    description: "2 cards side-by-side on mobile for a compact showcase",
  },
];

interface LinkInBioCardItemProps {
  styleMode?: LinkInBioCardStyle;
  title: string;
  subtitle?: string;
  image?: string | null;
  fallbackImage?: string | null;
  priceText?: string;
  discountText?: string;
  cardClass: string;
  mutedClass?: string;
  discountClass?: string;
  badgeText?: string;
}

const ELEVATED_SHADOW =
  "shadow-[0_6px_20px_-4px_rgba(0,0,0,0.16)] hover:shadow-[0_10px_28px_-4px_rgba(0,0,0,0.24)] hover:-translate-y-0.5 transition-all duration-200 active:scale-[0.98]";

export function LinkInBioCardItem({
  styleMode = "compact",
  title,
  subtitle,
  image,
  fallbackImage,
  priceText,
  discountText,
  cardClass,
  mutedClass = "opacity-75",
  discountClass = "text-[#e5f76e]",
  badgeText,
}: LinkInBioCardItemProps) {
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => {
    setImgFailed(false);
  }, [image]);
  const resolvedImage = (!imgFailed ? image : undefined) || fallbackImage || null;
  // 1. 2-Column Grid Card (mobile-friendly 2-col card)
  if (styleMode === "two_col_card") {
    return (
      <div
        className={`h-full flex flex-col rounded-2xl overflow-hidden border border-black/5 dark:border-white/10 ${cardClass} ${ELEVATED_SHADOW}`}
      >
        <div className="relative h-24 w-full overflow-hidden bg-black/15 shrink-0">
          {resolvedImage ? (
            <img
              src={resolvedImage}
              alt={title}
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover object-center"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#005445]/60 to-[#002921]/80" />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
          {badgeText && (
            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-xs text-[#e5f76e] text-[9px] font-bold">
              {badgeText}
            </span>
          )}
          <span
            className="absolute top-2 right-2 inline-flex items-center justify-center rounded-full p-1 shadow-sm"
            style={{ backgroundColor: "#e5f76e", color: "#000" }}
          >
            <ArrowUpRight className="h-3 w-3" />
          </span>
        </div>
        <div className="p-2.5 flex-1 flex flex-col justify-between gap-1 text-left">
          <div>
            <p className="font-semibold text-xs leading-snug line-clamp-2">{title}</p>
            {subtitle && (
              <p className={`text-[10px] truncate mt-0.5 ${mutedClass}`}>{subtitle}</p>
            )}
          </div>
          {priceText && (
            <div className="flex items-center gap-1 pt-0.5">
              <p className="text-xs font-bold">{priceText}</p>
              {discountText && (
                <p className={`text-[9px] font-bold ${discountClass}`}>
                  {discountText}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 2. Full Image Button (when image exists, full-bleed background; otherwise clean full button)
  if (styleMode === "full_image" && resolvedImage) {
    return (
      <div
        className={`relative w-full h-24 sm:h-28 rounded-2xl overflow-hidden border border-white/10 ${ELEVATED_SHADOW}`}
      >
        <img
          src={resolvedImage}
          alt={title}
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/15" />
        {badgeText && (
          <span className="absolute top-2.5 left-3 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-xs text-[#e5f76e] text-[9px] font-bold z-10">
            {badgeText}
          </span>
        )}
        <span
          className="absolute top-2.5 right-2.5 inline-flex items-center justify-center rounded-full p-1.5 shadow-sm z-10"
          style={{ backgroundColor: "#e5f76e", color: "#000" }}
        >
          <ArrowUpRight className="h-3.5 w-3.5" />
        </span>
        <div className="relative z-10 h-full flex flex-col justify-end p-3 pr-10 text-white">
          <p className="font-bold text-sm leading-snug truncate drop-shadow-sm">
            {title}
          </p>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            {subtitle && (
              <span className="text-[10px] text-white/85 truncate max-w-[70%]">
                {subtitle}
              </span>
            )}
            {priceText && (
              <span className="text-xs font-extrabold text-[#e5f76e]">
                {priceText}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 2b. Full Image Button 2 (Compact, minimal-height rounded-rectangle image button)
  if (styleMode === "full_image_compact" && resolvedImage) {
    return (
      <div
        className={`relative w-full h-12 sm:h-14 rounded-xl overflow-hidden border border-white/15 flex items-center justify-between px-4 gap-3 ${ELEVATED_SHADOW}`}
      >
        <img
          src={resolvedImage}
          alt={title}
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/55 to-black/35" />
        <div className="relative z-10 min-w-0 flex-1 flex items-center gap-2 text-white">
          {badgeText && (
            <span className="px-2 py-0.5 rounded-full bg-white/20 backdrop-blur-xs text-[#e5f76e] text-[9px] font-bold shrink-0">
              {badgeText}
            </span>
          )}
          <p className="font-semibold text-xs sm:text-sm truncate drop-shadow-sm">
            {title}
          </p>
        </div>
        <div className="relative z-10 flex items-center gap-2 shrink-0">
          {priceText && (
            <span className="text-[11px] font-extrabold text-[#e5f76e] drop-shadow-sm">
              {priceText}
            </span>
          )}
          <span
            className="inline-flex items-center justify-center rounded-full p-1 shadow-sm"
            style={{ backgroundColor: "#e5f76e", color: "#000" }}
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>
    );
  }

  // 3. Full-Width Button (also fallback if full_image / full_image_compact has no image)
  if (
    styleMode === "full_button" ||
    ((styleMode === "full_image" || styleMode === "full_image_compact") && !resolvedImage)
  ) {
    return (
      <div
        className={`w-full px-4 py-3 border border-black/5 dark:border-white/10 rounded-full flex items-center justify-between gap-3 ${cardClass} ${ELEVATED_SHADOW}`}
      >
        <div className="min-w-0 flex-1 text-left">
          <p className="font-semibold text-sm leading-snug truncate">{title}</p>
          {(subtitle || priceText) && (
            <p className={`text-[11px] truncate ${mutedClass}`}>
              {[subtitle, priceText].filter(Boolean).join(" • ")}
            </p>
          )}
        </div>
        <span
          className="inline-flex items-center justify-center rounded-full p-1.5 shrink-0 shadow-sm"
          style={{ backgroundColor: "#e5f76e", color: "#000" }}
        >
          <ArrowUpRight className="h-3.5 w-3.5" />
        </span>
      </div>
    );
  }

  // 4. Large Media Card
  if (styleMode === "featured_card" && resolvedImage) {
    return (
      <div
        className={`border border-black/5 dark:border-white/10 rounded-2xl overflow-hidden relative ${cardClass} ${ELEVATED_SHADOW}`}
      >
        <div className="relative h-28 w-full overflow-hidden bg-white/10">
          <img
            src={resolvedImage}
            alt={title}
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center"
          />
          {badgeText && (
            <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-xs text-[#e5f76e] text-[9px] font-bold">
              {badgeText}
            </span>
          )}
          <span
            className="absolute top-2.5 right-2.5 inline-flex items-center justify-center rounded-full p-1.5 shadow-sm"
            style={{ backgroundColor: "#e5f76e", color: "#000" }}
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
          </span>
        </div>
        <div className="p-3">
          <p className="font-semibold text-sm leading-snug truncate">{title}</p>
          {subtitle && (
            <p className={`text-[11px] truncate mt-0.5 ${mutedClass}`}>{subtitle}</p>
          )}
          {priceText && (
            <div className="flex items-center gap-1.5 mt-1">
              <p className="text-sm font-bold">{priceText}</p>
              {discountText && (
                <p className={`text-[10px] font-bold ${discountClass}`}>
                  {discountText}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 5. Default Compact Card
  return (
    <div
      className={`p-2 border border-black/5 dark:border-white/10 rounded-2xl relative ${cardClass} ${ELEVATED_SHADOW}`}
    >
      <span
        className="absolute top-2 right-2 inline-flex items-center justify-center rounded-full border-none p-1.5 shadow-sm"
        style={{ backgroundColor: "#e5f76e", color: "#000" }}
      >
        <ArrowUpRight className="h-3.5 w-3.5" />
      </span>
      <div className="flex gap-2.5 pr-8 items-center">
        {resolvedImage && (
          <div className="h-14 w-14 sm:h-16 sm:w-16 rounded-xl overflow-hidden bg-white/10 shrink-0">
            <img
              src={resolvedImage}
              alt={title}
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          </div>
        )}
        <div className="flex-1 min-w-0 flex flex-col justify-center">
          <p className="font-semibold text-sm leading-snug truncate">{title}</p>
          {subtitle && (
            <p className={`text-[10px] truncate ${mutedClass}`}>{subtitle}</p>
          )}
          {priceText && (
            <div className="mt-1 flex items-center gap-1.5">
              <p className="text-sm font-bold">{priceText}</p>
              {discountText && (
                <p className={`text-[10px] font-bold ${discountClass}`}>
                  {discountText}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
