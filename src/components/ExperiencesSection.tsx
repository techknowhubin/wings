import { useState, useEffect, useRef, useCallback } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, MapPin, Navigation, Car, BedDouble, Coffee, Utensils, Ticket, UserCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

interface InclusionPill {
  iconKey: string;
  label: string;
}

interface PackageCard {
  id: string;
  slug?: string | null;
  name: string;
  destination: string;
  adult_price: number;
  cover_image: string | null;
  category: string;
  duration: string;
  distance_km?: number | string | null;
  distance?: number | string | null;
  inclusions?: InclusionPill[];
}

function renderInclusionIcon(iconKey: string) {
  switch (iconKey) {
    case "transport":
      return <Car className="h-3 w-3" />;
    case "stay":
      return <BedDouble className="h-3 w-3" />;
    case "breakfast":
      return <Coffee className="h-3 w-3" />;
    case "meal":
      return <Utensils className="h-3 w-3" />;
    case "guide":
      return <UserCheck className="h-3 w-3" />;
    case "entry":
      return <Ticket className="h-3 w-3" />;
    default:
      return null;
  }
}

/**
 * Downsizes supported external CDN image URLs (Unsplash) while keeping
 * Supabase Storage / R2 public object URLs intact so images always load.
 */
function getSmallCardImage(url: string | null): string | null {
  if (!url) return null;
  if (url.includes("images.unsplash.com")) {
    try {
      const u = new URL(url);
      u.searchParams.set("w", "600");
      u.searchParams.set("q", "75");
      u.searchParams.set("auto", "format");
      return u.toString();
    } catch {
      return url;
    }
  }
  return url;
}

export default function ExperiencesSection() {
  const [packages, setPackages] = useState<PackageCard[]>([]);
  const [activeDot, setActiveDot] = useState(1);
  const [hasOverflow, setHasOverflow] = useState(false);
  const sliderRef = useRef<HTMLDivElement>(null);
  const scrollEndTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initializedLoopRef = useRef(false);

  useEffect(() => {
    const loadPackages = async () => {
      try {
        const [{ data: assignments }, { data: allPkgs }] = await Promise.all([
          supabase
            .from("package_assignments")
            .select("tour_packages (*)")
            .eq("status", "published")
            .limit(12),
          supabase
            .from("tour_packages")
            .select("*")
            .eq("status", "published")
            .order("created_at", { ascending: false })
            .limit(12),
        ]);

        let resolved: PackageCard[] = [];

        if (assignments && assignments.length > 0) {
          const seen = new Set<string>();
          assignments.forEach((a: any) => {
            if (a.tour_packages && a.tour_packages.status === "published" && !seen.has(a.tour_packages.id)) {
              seen.add(a.tour_packages.id);
              resolved.push(a.tour_packages);
            }
          });
        }

        if (resolved.length === 0 && allPkgs && allPkgs.length > 0) {
          resolved = allPkgs as PackageCard[];
        }

        if (resolved.length > 0) {
          const ids = resolved.map((p) => p.id);
          const { data: incRows } = await supabase
            .from("package_inclusions" as any)
            .select("package_id, type, icon, text")
            .in("package_id", ids)
            .eq("type", "include");

          const incByPkg = new Map<string, Map<string, InclusionPill>>();
          (incRows || []).forEach((row: any) => {
            if (!row.icon || row.icon === "check") return;
            if (!incByPkg.has(row.package_id)) incByPkg.set(row.package_id, new Map());
            const m = incByPkg.get(row.package_id)!;
            const rawKey = String(row.icon);
            const txt = String(row.text || "").toLowerCase();
            if (rawKey === "breakfast" || (rawKey === "meal" && /breakfast/.test(txt) && !/(lunch|dinner|all\s*meals)/.test(txt))) {
              if (!m.has("meal_group")) m.set("meal_group", { iconKey: "breakfast", label: "Breakfast" });
            } else if (rawKey === "meal") {
              m.set("meal_group", { iconKey: "meal", label: "Meals" });
            } else if (!m.has(rawKey)) {
              m.set(rawKey, { iconKey: rawKey, label: rawKey.charAt(0).toUpperCase() + rawKey.slice(1) });
            }
          });

          resolved = resolved.map((p) => ({
            ...p,
            inclusions: Array.from(incByPkg.get(p.id)?.values() || []).slice(0, 4),
          }));
        }

        setPackages(resolved);
      } catch (err) {
        console.warn("ExperiencesSection: failed to load packages", err);
      }
    };
    loadPackages();
  }, []);

  const canLoop = packages.length > 3;
  const renderedPackages = canLoop ? [...packages, ...packages, ...packages] : packages;

  const getOneSetWidth = useCallback((el: HTMLDivElement) => {
    if (!canLoop) return 0;
    // Total scrollable content of 3 sets plus 2 inter-set gaps equals 3 * oneSetWidth approximately
    return el.scrollWidth / 3;
  }, [canLoop]);

  const normalizeLoopPosition = useCallback(() => {
    const el = sliderRef.current;
    if (!el || !canLoop) return;
    const setW = getOneSetWidth(el);
    if (setW <= 0) return;
    if (el.scrollLeft < setW * 0.45) {
      el.style.scrollBehavior = "auto";
      el.scrollLeft += setW;
      el.style.scrollBehavior = "";
    } else if (el.scrollLeft >= setW * 1.55) {
      el.style.scrollBehavior = "auto";
      el.scrollLeft -= setW;
      el.style.scrollBehavior = "";
    }
  }, [canLoop, getOneSetWidth]);

  const handleSliderScroll = useCallback(() => {
    const el = sliderRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setHasOverflow(maxScroll > 4);
    if (maxScroll <= 4) {
      setActiveDot(0);
      return;
    }

    if (canLoop) {
      const setW = getOneSetWidth(el);
      const offsetFromStart = el.scrollLeft - setW;
      const threshold = Math.max(80, el.clientWidth * 0.25);
      setActiveDot(offsetFromStart < -threshold ? 0 : offsetFromStart > threshold ? 2 : 1);

      if (scrollEndTimerRef.current) clearTimeout(scrollEndTimerRef.current);
      scrollEndTimerRef.current = setTimeout(() => {
        normalizeLoopPosition();
      }, 450);
    } else {
      const ratio = el.scrollLeft / maxScroll;
      setActiveDot(ratio <= 0.15 ? 0 : ratio >= 0.85 ? 2 : 1);
    }
  }, [canLoop, getOneSetWidth, normalizeLoopPosition]);

  useEffect(() => {
    const initPosition = () => {
      const el = sliderRef.current;
      if (!el) return;
      if (canLoop && !initializedLoopRef.current) {
        const setW = getOneSetWidth(el);
        if (setW > 0) {
          el.style.scrollBehavior = "auto";
          el.scrollLeft = setW;
          el.style.scrollBehavior = "";
          initializedLoopRef.current = true;
        }
      }
      handleSliderScroll();
    };

    const raf = requestAnimationFrame(initPosition);
    const timer = setTimeout(initPosition, 150);
    window.addEventListener("resize", handleSliderScroll);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      if (scrollEndTimerRef.current) clearTimeout(scrollEndTimerRef.current);
      window.removeEventListener("resize", handleSliderScroll);
    };
  }, [packages, canLoop, getOneSetWidth, handleSliderScroll]);

  const scrollToDot = (dotIndex: number) => {
    setActiveDot(dotIndex);
    const el = sliderRef.current;
    if (!el) return;
    if (canLoop) {
      const setW = getOneSetWidth(el);
      const step = Math.max(280, el.clientWidth * 0.8);
      const target =
        dotIndex === 0
          ? setW - step
          : dotIndex === 2
            ? setW + step
            : setW;
      el.scrollTo({ left: target, behavior: "smooth" });
    } else {
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const target =
        dotIndex === 0 ? 0 : dotIndex === 2 ? maxScroll : maxScroll / 2;
      el.scrollTo({ left: target, behavior: "smooth" });
    }
  };

  const scrollByStep = (dir: "left" | "right") => {
    const el = sliderRef.current;
    if (!el) return;
    const firstCard = el.querySelector("a") as HTMLElement | null;
    const step = firstCard ? firstCard.offsetWidth + 24 : Math.max(280, el.clientWidth / 3);
    if (canLoop) {
      const setW = getOneSetWidth(el);
      if (dir === "left" && el.scrollLeft < step) {
        el.style.scrollBehavior = "auto";
        el.scrollLeft += setW;
        el.style.scrollBehavior = "";
      } else if (dir === "right" && el.scrollLeft + el.clientWidth + step > el.scrollWidth) {
        el.style.scrollBehavior = "auto";
        el.scrollLeft -= setW;
        el.style.scrollBehavior = "";
      }
      el.scrollBy({ left: dir === "left" ? -step : step, behavior: "smooth" });
      return;
    }
    el.scrollBy({ left: dir === "left" ? -step : step, behavior: "smooth" });
  };

  if (packages.length === 0) return null;

  return (
    <section className="py-6 md:py-10 px-4">
      <div className="w-full md:w-[90%] mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="text-center mb-5 md:mb-7"
        >
          <h2 className="text-2xl md:text-3xl font-bold text-foreground mb-2">
            India's finest places.
            <br />
            Curated under one roof.
          </h2>
          <p className="text-sm md:text-base text-muted-foreground max-w-2xl mx-auto">
            Sunrises, temples, laser shows, artisan villages. Handpicked experiences, starting from Bangalore. More experiences on the way.
          </p>
        </motion.div>

        {/* Mobile: 90% swipe slider; Desktop: single-row 3-card slider */}
        <div className="relative group/exp-slider">
          {hasOverflow && (
            <>
              <button
                type="button"
                onClick={() => scrollByStep("left")}
                aria-label="Previous experiences"
                className="hidden md:flex items-center justify-center absolute -left-5 top-1/2 -translate-y-1/2 z-20 h-9 w-9 rounded-full bg-background/90 hover:bg-background backdrop-blur-md border border-foreground/15 text-foreground shadow-md transition-all hover:scale-105"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollByStep("right")}
                aria-label="Next experiences"
                className="hidden md:flex items-center justify-center absolute -right-5 top-1/2 -translate-y-1/2 z-20 h-9 w-9 rounded-full bg-background/90 hover:bg-background backdrop-blur-md border border-foreground/15 text-foreground shadow-md transition-all hover:scale-105"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}

          <div
            ref={sliderRef}
            onScroll={handleSliderScroll}
            className="flex overflow-x-auto hide-scrollbar snap-x snap-mandatory md:snap-none scroll-smooth gap-4 md:gap-6 py-10 -my-10 px-[3vw] -mx-4 md:px-6 md:-mx-6"
          >
            {renderedPackages.map((pkg, idx) => (
              <Link
                key={`${pkg.id}-${idx}`}
                to={`/experiences/${pkg.slug || pkg.id}`}
                className="flex-shrink-0 w-[94%] md:w-[calc((100%-48px)/3)] snap-center md:snap-start"
              >
                <div className="relative w-full h-[230px] sm:h-[240px] md:h-[235px] rounded-2xl overflow-hidden shadow-md hover:shadow-lg hover:-translate-y-1.5 transition-all duration-300 dark:border dark:border-white/10 dark:ring-1 dark:ring-white/5 group">
                  {pkg.cover_image ? (
                    <img
                      src={getSmallCardImage(pkg.cover_image) || pkg.cover_image}
                      alt={pkg.name}
                      width={600}
                      height={400}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover object-center block group-hover:scale-105 transition-transform duration-300 will-change-transform"
                    />
                  ) : (
                    <div className="w-full h-full bg-muted flex items-center justify-center text-xs text-muted-foreground">
                      No Image
                    </div>
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/5" />

                  <div className="absolute top-2.5 left-3 right-3 flex items-start justify-between gap-2">
                    <div className="flex flex-col items-start gap-1 max-w-[55%]">
                      <span className="px-2.5 py-0.5 rounded-full bg-white/95 text-[#005445] text-[10px] sm:text-[11px] font-bold shadow-sm truncate max-w-full">
                        {pkg.category}
                      </span>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {(pkg.distance_km || pkg.distance) && (
                        <span className="px-2 py-0.5 rounded-full bg-black/60 text-white text-[10px] sm:text-[11px] font-medium inline-flex items-center gap-1">
                          <Navigation className="h-2.5 w-2.5 shrink-0" />
                          {pkg.distance_km || pkg.distance} km
                        </span>
                      )}
                      {pkg.duration && (
                        <span className="px-2 py-0.5 rounded-full bg-black/60 text-white text-[10px] sm:text-[11px] font-medium shrink-0">
                          ⏱ {pkg.duration}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Bottom content: big pricing left + compact Destinations-style frosted button right */}
                  <div className="absolute inset-x-3.5 bottom-3.5 flex items-end justify-between gap-3">
                    <div className="text-white leading-tight min-w-0">
                      <h3 className="font-bold text-sm sm:text-base text-white line-clamp-1 drop-shadow-sm">
                        {pkg.name}
                      </h3>
                      <p className="text-[11px] sm:text-xs text-white/80 flex items-center gap-1 mt-0.5 truncate">
                        <MapPin className="h-3 w-3 shrink-0" />
                        {pkg.destination}
                      </p>
                      {pkg.inclusions && pkg.inclusions.length > 0 && (
                        <div className="flex items-center gap-1 flex-wrap mt-1.5">
                          {pkg.inclusions.map((inc) => {
                            const iconEl = renderInclusionIcon(inc.iconKey);
                            if (!iconEl) return null;
                            return (
                              <span
                                key={inc.iconKey}
                                title={inc.label}
                                aria-label={inc.label}
                                className="h-5 w-5 rounded-full bg-black/55 border border-white/15 text-white inline-flex items-center justify-center"
                              >
                                {iconEl}
                              </span>
                            );
                          })}
                        </div>
                      )}
                      <div className="mt-2 flex items-end gap-1">
                        <span className="text-[7.5px] sm:text-[9px] font-medium leading-[1.05] text-white/90 drop-shadow-sm shrink-0 pb-[2px] sm:pb-[3px]">
                          Starting<br />from
                        </span>
                        <span className="text-[27px] sm:text-[32px] font-black leading-none tracking-tight text-[#E5F76D] drop-shadow-sm">
                          ₹{Number(pkg.adult_price).toLocaleString("en-IN")}
                        </span>
                      </div>
                    </div>

                    <div className="inline-flex items-center justify-center gap-1 bg-white/25 rounded-lg px-3 py-1.5 text-white text-[11px] sm:text-xs font-medium group-hover:bg-white/35 transition-colors shrink-0">
                      <span>Explore Now</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Three-dot slider indicator across all devices */}
        <div className="flex justify-center items-center gap-2 mt-4">
          {[0, 1, 2].map((dot) => (
            <button
              key={dot}
              type="button"
              onClick={() => scrollToDot(dot)}
              aria-label={`Slide ${dot + 1}`}
              className={`h-2 rounded-full transition-all duration-300 ${
                activeDot === dot
                  ? "w-6 bg-[#005445] dark:bg-[#E5F76D]"
                  : "w-2 bg-[#005445]/25 dark:bg-[#E5F76D]/25 hover:bg-[#005445]/50"
              }`}
            />
          ))}
        </div>

        {/* Explore All Experiences button below cards, center-aligned */}
        <div className="flex justify-center mt-5">
          <Link
            to="/experiences"
            className="inline-flex items-center gap-1 rounded-full bg-[#005445] text-[#E5F76D] hover:bg-[#004236] px-5 py-2 text-xs md:text-sm font-bold transition-colors shadow-sm"
          >
            Explore All Experiences <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
