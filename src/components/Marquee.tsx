import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTheme } from "@/components/ThemeProvider";
import { DEFAULT_MARQUEE_CONFIG } from "@/lib/themeConfig";
import {
  fetchMarqueeCoupons,
  filterMarqueeCoupons,
  formatMarqueeCouponText,
  readCachedMarqueeCoupons,
  type MarqueeCouponItem,
} from "@/lib/marqueeCoupons";

const MARQUEE_START_MS = Date.now();

const Marquee = () => {
  const { themeConfig, isThemeLoaded } = useTheme();
  const marquee = themeConfig.marquee ?? DEFAULT_MARQUEE_CONFIG;
  const durationSec = Math.max(10, Math.min(180, Number(marquee.speedSeconds) || 60));

  const [coupons, setCoupons] = useState<MarqueeCouponItem[]>(() =>
    readCachedMarqueeCoupons()
  );
  const [couponsFetched, setCouponsFetched] = useState<boolean>(
    () => readCachedMarqueeCoupons().length > 0
  );
  const [offsetSec] = useState(
    () => ((Date.now() - MARQUEE_START_MS) / 1000) % durationSec
  );

  useEffect(() => {
    if (marquee.mode !== "coupons") return;
    let active = true;
    fetchMarqueeCoupons("all")
      .then((items) => {
        if (active) setCoupons(items);
      })
      .finally(() => {
        if (active) setCouponsFetched(true);
      });
    return () => {
      active = false;
    };
  }, [marquee.mode, marquee.couponSource]);

  const activeItems = useMemo(() => {
    if (marquee.mode !== "coupons") return [];
    return filterMarqueeCoupons(coupons, marquee);
  }, [marquee, coupons]);

  const fallbackText = marquee.customText?.trim() || DEFAULT_MARQUEE_CONFIG.customText;

  // Avoid flashing default custom text while theme config or coupons are still loading on first visit
  const isWaitingForInitialData =
    !isThemeLoaded ||
    (marquee.mode === "coupons" && !couponsFetched && activeItems.length === 0);

  const displaySegments = useMemo(() => {
    if (isWaitingForInitialData) return [];
    if (marquee.mode === "coupons" && activeItems.length > 0) {
      return activeItems.map(formatMarqueeCouponText);
    }
    return [fallbackText];
  }, [isWaitingForInitialData, marquee.mode, activeItems, fallbackText]);

  const repeatCount =
    displaySegments.length > 0
      ? Math.max(4, Math.ceil(20 / displaySegments.length))
      : 0;
  const repeatedItems = useMemo(() => {
    const list: string[] = [];
    for (let i = 0; i < repeatCount; i++) {
      list.push(...displaySegments);
    }
    return list;
  }, [displaySegments, repeatCount]);

  const weightClass =
    marquee.fontWeight === "bold"
      ? "font-bold"
      : marquee.fontWeight === "normal"
        ? "font-normal"
        : "font-semibold";

  const textFormatClass = `text-xs tracking-wider mx-8 ${weightClass} ${
    marquee.italic ? "italic" : ""
  } ${marquee.underline ? "underline" : ""} ${marquee.uppercase ? "uppercase" : ""}`;

  const barStyle: React.CSSProperties = {
    ...(marquee.backgroundColor ? { backgroundColor: marquee.backgroundColor } : {}),
    ...(marquee.textColor ? { color: marquee.textColor } : {}),
  };

  return (
    <div
      className="sticky top-0 z-[100] h-8 bg-primary text-primary-foreground overflow-hidden flex items-center w-full"
      style={barStyle}
    >
      {repeatedItems.length > 0 && (
        <div
          className="animate-marquee whitespace-nowrap flex w-max"
          style={{
            animationDuration: `${durationSec}s`,
            animationDelay: `-${offsetSec.toFixed(3)}s`,
          }}
        >
          {repeatedItems.map((segment, i) =>
            marquee.mode === "coupons" && activeItems.length > 0 ? (
              <Link key={i} to="/offers" className={`${textFormatClass} hover:underline`}>
                {segment}
              </Link>
            ) : (
              <span key={i} className={textFormatClass}>
                {segment}
              </span>
            )
          )}
        </div>
      )}
    </div>
  );
};

export default Marquee;
