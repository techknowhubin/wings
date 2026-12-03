import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  AdaptiveCtaColors,
  ExclusiveFeaturesConfig,
  MobileCarouselConfig,
  MobileCarouselSlide,
  XplorwingFeedConfig,
  extractDominantColor,
  fetchExclusiveFeatures,
  getAspectClass,
  getContrastTextColor,
  getResolvedFeedPosts,
  parseFormattedText,
} from "@/lib/exclusiveFeatures";

function SlideCard({
  slide,
  index,
  total,
  aspectClass,
}: {
  slide: MobileCarouselSlide;
  index: number;
  total: number;
  aspectClass: string;
}) {
  const [loaded, setLoaded] = useState(false);

  const media = (
    <div className={`relative ${aspectClass} w-full overflow-hidden bg-slate-200/70`}>
      {!loaded && <div className="absolute inset-0 animate-pulse bg-slate-200/80" />}
      <img
        src={slide.imageUrl}
        alt={slide.caption || `Highlight ${index + 1}`}
        loading={index === 0 ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={index === 0 ? "high" : "auto"}
        onLoad={() => setLoaded(true)}
        className={`w-full h-full object-cover select-none block transition-opacity duration-300 ${
          loaded ? "opacity-100" : "opacity-0"
        }`}
      />
      {total > 1 && (
        <div className="absolute top-3 right-3 px-2.5 py-0.5 rounded-full bg-black/65 backdrop-blur-sm text-white text-[11px] font-medium tracking-wide">
          {index + 1}/{total}
        </div>
      )}
    </div>
  );

  const wrapperClass = "w-full shrink-0 snap-center";

  if (!slide.linkUrl) {
    return <div className={wrapperClass}>{media}</div>;
  }

  const isExternal = /^https?:\/\//i.test(slide.linkUrl);
  if (isExternal) {
    return (
      <a
        href={slide.linkUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={`block ${wrapperClass}`}
      >
        {media}
      </a>
    );
  }

  return (
    <Link to={slide.linkUrl} className={`block ${wrapperClass}`}>
      {media}
    </Link>
  );
}

export default function MobileExclusiveCarousel() {
  const [fullConfig, setFullConfig] = useState<ExclusiveFeaturesConfig | null>(null);
  const [carousel, setCarousel] = useState<MobileCarouselConfig | null>(null);
  const [feed, setFeed] = useState<XplorwingFeedConfig | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [slideColors, setSlideColors] = useState<Record<string, AdaptiveCtaColors>>({});
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchExclusiveFeatures().then(({ config }) => {
      setFullConfig(config);
      setCarousel(config.mobileCarousel);
      setFeed(config.xplorwingFeed);
    });
  }, []);

  useEffect(() => {
    if (!carousel?.slides?.length) return;
    let cancelled = false;
    carousel.slides.forEach((slide) => {
      if (!slide.linkUrl) return;
      extractDominantColor(slide.imageUrl).then((colors) => {
        if (!cancelled) {
          setSlideColors((prev) => ({ ...prev, [slide.id]: colors }));
        }
      });
    });
    return () => {
      cancelled = true;
    };
  }, [carousel]);

  // Preload next slide for instant smooth swiping
  useEffect(() => {
    const slides = carousel?.slides;
    if (!slides || slides.length <= 1) return;
    const nextIdx = (activeIndex + 1) % slides.length;
    const nextUrl = slides[nextIdx]?.imageUrl;
    if (nextUrl) {
      const pre = new window.Image();
      pre.src = nextUrl;
    }
  }, [carousel, activeIndex]);

  useEffect(() => {
    if (!carousel?.enabled || !carousel.autoPlay || carousel.slides.length <= 1) return;
    const intervalMs = Math.max(1.5, Number(carousel.autoPlaySeconds || 4.5)) * 1000;
    const timer = setInterval(() => {
      setActiveIndex((prev) => {
        const next = (prev + 1) % carousel.slides.length;
        const el = scrollRef.current;
        if (el) {
          el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
        }
        return next;
      });
    }, intervalMs);
    return () => clearInterval(timer);
  }, [carousel]);

  const hasFeedPosts = Boolean(fullConfig && feed?.enabled && getResolvedFeedPosts(fullConfig).length > 0);

  if ((!carousel || !carousel.enabled || carousel.slides.length === 0) && !hasFeedPosts) {
    return null;
  }

  const showCarousel = Boolean(carousel?.enabled && carousel.slides.length > 0);
  const aspectClass = getAspectClass(carousel?.aspectRatio ?? "4:5");
  const total = carousel?.slides.length ?? 0;
  const activeSlide = carousel?.slides[activeIndex];

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || total <= 1 || el.clientWidth === 0) return;
    const nextIdx = Math.round(el.scrollLeft / el.clientWidth);
    const clamped = Math.max(0, Math.min(total - 1, nextIdx));
    if (clamped !== activeIndex) {
      setActiveIndex(clamped);
    }
  };

  const scrollToSlide = (idx: number) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ left: idx * el.clientWidth, behavior: "smooth" });
    setActiveIndex(idx);
  };

  return (
    <section className="block md:hidden w-full bg-background" aria-label={carousel?.title || "Featured Highlights"}>
      {showCarousel && (
        <>
          {carousel?.title && (
            <div className="px-3.5 py-2.5 flex items-center justify-between">
              <h2 className="text-sm font-bold text-foreground tracking-tight">{carousel.title}</h2>
            </div>
          )}

          {/* Edge-to-edge Instagram-style horizontal pager */}
          <div className="relative w-full">
            <div
              ref={scrollRef}
              onScroll={handleScroll}
              className="flex w-full overflow-x-auto overflow-y-hidden snap-x snap-mandatory hide-scrollbar"
            >
              {carousel!.slides.map((slide, idx) => (
                <SlideCard
                  key={slide.id}
                  slide={slide}
                  index={idx}
                  total={total}
                  aspectClass={aspectClass}
                />
              ))}
            </div>

            {/* Instagram-style left/right arrows (hidden at first/last slide) */}
            {activeIndex > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  scrollToSlide(activeIndex - 1);
                }}
                aria-label="Previous slide"
                className="absolute left-2.5 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-sm text-white flex items-center justify-center shadow-sm transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
            {activeIndex < total - 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  scrollToSlide(activeIndex + 1);
                }}
                aria-label="Next slide"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-sm text-white flex items-center justify-center shadow-sm transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Instagram-style full-width CTA link bar directly below image */}
          {activeSlide?.linkUrl && (() => {
            const customHex = activeSlide.buttonColor?.trim();
            const colors: AdaptiveCtaColors = customHex
              ? { bgColor: customHex, textColor: getContrastTextColor(customHex) }
              : slideColors[activeSlide.id] ?? { bgColor: "#065f46", textColor: "#ffffff" };
            const ctaStyle: React.CSSProperties = {
              backgroundColor: colors.bgColor,
              color: colors.textColor,
            };
            const ctaClass =
              "flex items-center justify-between w-full px-3.5 py-2.5 text-[13px] font-semibold transition-colors duration-300 hover:brightness-95 active:brightness-90";

            return /^https?:\/\//i.test(activeSlide.linkUrl) ? (
              <a
                href={activeSlide.linkUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={ctaStyle}
                className={ctaClass}
              >
                <span className="truncate">{activeSlide.linkLabel?.trim() || "Learn more"}</span>
                <ChevronRight className="w-4 h-4 shrink-0" />
              </a>
            ) : (
              <Link to={activeSlide.linkUrl} style={ctaStyle} className={ctaClass}>
                <span className="truncate">{activeSlide.linkLabel?.trim() || "Learn more"}</span>
                <ChevronRight className="w-4 h-4 shrink-0" />
              </Link>
            );
          })()}

          {/* Instagram-style small circular pagination dots */}
          {total > 1 && (
            <div className="flex items-center justify-center gap-1.5 py-2.5">
              {carousel!.slides.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => scrollToSlide(idx)}
                  aria-label={`Go to slide ${idx + 1}`}
                  className={`w-1.5 h-1.5 rounded-full transition-colors duration-200 ${
                    idx === activeIndex ? "bg-[#0095F6]" : "bg-muted-foreground/30"
                  }`}
                />
              ))}
            </div>
          )}

          {/* Clean Instagram-style caption below dots (if set) */}
          {activeSlide?.caption && (
            <p className="px-3.5 pb-2.5 text-xs text-foreground/90 leading-snug whitespace-pre-line">
              {parseFormattedText(activeSlide.caption).map((seg, i) =>
                seg.bold ? <strong key={i} className="font-bold">{seg.text}</strong> : <span key={i}>{seg.text}</span>
              )}
            </p>
          )}
        </>
      )}

      {/* Small theme-matched button below carousel linking to dedicated mobile Xplorwing Feed */}
      {hasFeedPosts && (
        <div className="px-3.5 py-2.5 flex justify-center">
          <Link
            to="/feed"
            className="inline-flex items-center gap-1 rounded-full bg-[#005445] text-[#E5F76D] hover:bg-[#004236] px-5 py-2 text-xs md:text-sm font-bold transition-colors shadow-sm"
          >
            {feed?.buttonLabel || "Explore Xplorwing Feed"} <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      )}
    </section>
  );
}
