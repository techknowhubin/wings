import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Expand, MapPin, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
const defaultFallbackImg = "/cab-spots/fallback-bangalore.jpg";

export interface SplitCoverPlace {
  id?: string;
  name: string;
  imageUrl?: string | null;
  subtitle?: string | null;
  bestTime?: string | null;
}

interface CabPackageSplitCoverProps {
  places: SplitCoverPlace[];
  fallbackImage?: string | null;
  packageName: string;
  /** Cap strips on narrow cards (e.g. 5). Leave undefined on detail page to show all. */
  maxStrips?: number;
  /** Only true on CabPackageDetail so clicking a strip opens that place's full image */
  interactive?: boolean;
  /** Optional className for outer wrapper */
  className?: string;
  /** Hide vertical text labels if desired */
  showVerticalLabels?: boolean;
}

export default function CabPackageSplitCover({
  places,
  fallbackImage,
  packageName,
  maxStrips,
  interactive = false,
  className = "",
  showVerticalLabels = true,
}: CabPackageSplitCoverProps) {
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const safeFallback = fallbackImage || defaultFallbackImg;
  const rawPlaces =
    places.length > 0
      ? places
      : [{ id: "default", name: packageName, imageUrl: safeFallback }];

  const displayed =
    typeof maxStrips === "number" && maxStrips > 0
      ? rawPlaces.slice(0, maxStrips)
      : rawPlaces;

  const extraCount = rawPlaces.length - displayed.length;
  const activePlace =
    lightboxIdx !== null ? rawPlaces[lightboxIdx] ?? rawPlaces[0] : null;

  const handleStripClick = (idx: number) => {
    if (!interactive) return;
    setLightboxIdx(idx);
  };

  useEffect(() => {
    if (!interactive || lightboxIdx === null || rawPlaces.length <= 1) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setLightboxIdx((prev) =>
          prev === null ? 0 : (prev - 1 + rawPlaces.length) % rawPlaces.length
        );
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setLightboxIdx((prev) =>
          prev === null ? 0 : (prev + 1) % rawPlaces.length
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [interactive, lightboxIdx, rawPlaces.length]);

  return (
    <>
      <div
        className={`relative w-full h-full overflow-hidden bg-muted select-none ${className}`}
      >
        {/* Equal-width vertical destination strips */}
        <div
          className="grid w-full h-full"
          style={{
            gridTemplateColumns: `repeat(${displayed.length}, minmax(0, 1fr))`,
          }}
        >
          {displayed.map((place, idx) => {
            const imgSrc = place.imageUrl || safeFallback;
            const shortLabel = place.name
              .replace(/\s*\(.*?\)\s*/g, "")
              .trim()
              .slice(0, 18);

            return (
              <div
                key={place.id || `${place.name}-${idx}`}
                role={interactive ? "button" : undefined}
                tabIndex={interactive ? 0 : undefined}
                aria-label={interactive ? `View full image of ${place.name}` : undefined}
                onClick={
                  interactive
                    ? (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleStripClick(idx);
                      }
                    : undefined
                }
                onKeyDown={
                  interactive
                    ? (e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          e.stopPropagation();
                          handleStripClick(idx);
                        }
                      }
                    : undefined
                }
                className={`relative h-full w-full overflow-hidden ${
                  idx > 0
                    ? "border-l border-[#E5F76D]/75 shadow-[inset_1px_0_8px_rgba(229,247,109,0.55)]"
                    : ""
                } ${
                  interactive
                    ? "group/strip cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5F76D]"
                    : ""
                }`}
              >
                <img
                  src={imgSrc}
                  alt={place.name}
                  loading="eager"
                  decoding="async"
                  fetchPriority={interactive ? "high" : undefined}
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.src !== safeFallback) img.src = safeFallback;
                  }}
                  className={`w-full h-full object-cover object-center transition-transform duration-500 ${
                    interactive
                      ? "group-hover/strip:scale-110 group-hover/strip:brightness-110"
                      : "group-hover:scale-105"
                  }`}
                />

                {/* Subtle top-to-bottom readability scrim */}
                <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/35 pointer-events-none" />

                {/* Vertical place label blended softly into the photo */}
                {showVerticalLabels && displayed.length >= 1 && (
                  <span
                    style={{
                      writingMode: "vertical-rl",
                      transform: "rotate(180deg)",
                    }}
                    className={`pointer-events-none absolute right-1 sm:right-1.5 z-10 text-[7px] sm:text-[8px] font-semibold uppercase tracking-[0.18em] drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)] overflow-hidden whitespace-nowrap ${
                      interactive
                        ? "top-3 text-white/75 max-h-[65%]"
                        : "top-10 text-white/60 max-h-[46%]"
                    }`}
                  >
                    {shortLabel}
                  </span>
                )}

                {/* Hover expand cue on interactive detail page */}
                {interactive && (
                  <span className="pointer-events-none absolute top-2 left-1.5 z-10 opacity-0 group-hover/strip:opacity-100 transition-opacity bg-black/60 text-white rounded-full p-1 backdrop-blur-xs">
                    <Expand className="h-2.5 w-2.5" />
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* +N more badge if card preview is capped */}
        {extraCount > 0 && (
          <span className="pointer-events-none absolute bottom-2 right-2 z-20 px-1.5 py-0.5 rounded-full bg-black/70 text-[#E5F76D] text-[9px] font-bold backdrop-blur-xs">
            +{extraCount} more
          </span>
        )}
      </div>

      {/* Full-image Lightbox (Detail page only) */}
      {interactive && (
        <Dialog
          open={lightboxIdx !== null}
          onOpenChange={(open) => {
            if (!open) setLightboxIdx(null);
          }}
        >
          <DialogContent className="w-[calc(100vw-1.5rem)] sm:w-[92vw] max-w-2xl max-h-[90dvh] p-0 gap-0 overflow-hidden rounded-2xl bg-zinc-950 border border-white/15 text-white shadow-2xl [&>button]:hidden">
            {activePlace && (
              <div className="relative flex flex-col w-full min-w-0 max-w-full">
                <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b border-white/10 min-w-0">
                  <div className="flex-1 min-w-0">
                    <DialogTitle className="text-sm font-extrabold text-white flex items-center gap-1.5 min-w-0">
                      <MapPin className="h-3.5 w-3.5 text-[#E5F76D] shrink-0" />
                      <span className="truncate">{activePlace.name}</span>
                    </DialogTitle>
                    <DialogDescription className="text-[11px] text-white/70 truncate block">
                      {activePlace.subtitle || packageName}
                      {activePlace.bestTime ? ` · Best time: ${activePlace.bestTime}` : ""}
                    </DialogDescription>
                  </div>
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <span className="text-[11px] font-bold text-[#E5F76D] bg-white/10 px-2 sm:px-2.5 py-0.5 rounded-full whitespace-nowrap">
                      {(lightboxIdx ?? 0) + 1} / {rawPlaces.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setLightboxIdx(null)}
                      aria-label="Close image preview"
                      className="h-7 w-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors shrink-0"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Fixed, consistent 4-sided image stage across all places */}
                <div className="relative w-full h-[46dvh] sm:h-[58vh] max-h-[500px] min-h-[240px] bg-black overflow-hidden">
                  <img
                    src={activePlace.imageUrl || safeFallback}
                    alt={activePlace.name}
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (img.src !== safeFallback) img.src = safeFallback;
                    }}
                    className="w-full h-full object-cover object-center"
                  />

                  {rawPlaces.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label="Previous place"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLightboxIdx((prev) =>
                            prev === null
                              ? 0
                              : (prev - 1 + rawPlaces.length) % rawPlaces.length
                          );
                        }}
                        className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 z-20 h-9 w-9 rounded-full bg-black/65 hover:bg-black/85 border border-white/25 flex items-center justify-center text-white transition-colors shadow-md"
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Next place"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLightboxIdx((prev) =>
                            prev === null ? 0 : (prev + 1) % rawPlaces.length
                          );
                        }}
                        className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 z-20 h-9 w-9 rounded-full bg-black/65 hover:bg-black/85 border border-white/25 flex items-center justify-center text-white transition-colors shadow-md"
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
