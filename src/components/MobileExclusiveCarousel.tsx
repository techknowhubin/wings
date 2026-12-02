import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  MobileCarouselConfig,
  MobileCarouselSlide,
  fetchExclusiveFeatures,
  getAspectClass,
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
  const media = (
    <div className={`relative ${aspectClass} w-full overflow-hidden bg-muted`}>
      <img
        src={slide.imageUrl}
        alt={slide.caption || `Highlight ${index + 1}`}
        loading="lazy"
        className="w-full h-full object-cover select-none block"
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
  const [carousel, setCarousel] = useState<MobileCarouselConfig | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchExclusiveFeatures().then(({ config }) => {
      setCarousel(config.mobileCarousel);
    });
  }, []);

  useEffect(() => {
    if (!carousel?.enabled || !carousel.autoPlay || carousel.slides.length <= 1) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => {
        const next = (prev + 1) % carousel.slides.length;
        const el = scrollRef.current;
        if (el) {
          el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
        }
        return next;
      });
    }, 4500);
    return () => clearInterval(timer);
  }, [carousel]);

  if (!carousel || !carousel.enabled || carousel.slides.length === 0) {
    return null;
  }

  const aspectClass = getAspectClass(carousel.aspectRatio);
  const total = carousel.slides.length;
  const activeSlide = carousel.slides[activeIndex];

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
    <section className="block md:hidden w-full bg-background" aria-label={carousel.title || "Featured Highlights"}>
      {carousel.title && (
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
          {carousel.slides.map((slide, idx) => (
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

      {/* Instagram-style small circular pagination dots */}
      {total > 1 && (
        <div className="flex items-center justify-center gap-1.5 py-2.5">
          {carousel.slides.map((slide, idx) => (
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
        <p className="px-3.5 pb-2.5 text-xs text-foreground/90 leading-snug">
          {activeSlide.caption}
        </p>
      )}
    </section>
  );
}
