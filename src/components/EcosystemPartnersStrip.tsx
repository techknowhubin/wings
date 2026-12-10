import techknowhubLogo from "@/assets/techknowhub - logo-2353443546.png";

const LOGO_REPEAT_COUNT = 6;

/**
 * Clean, background-free full-width scrolling logo marquee for ecosystem partners.
 */
export default function EcosystemPartnersStrip() {
  return (
    <section
      aria-label="Startup Ecosystem Partners"
      className="w-full py-8 sm:py-10 overflow-hidden"
    >
      <div className="w-full px-4 mb-6 sm:mb-7 text-center">
        <h2 className="font-['Public_Sans','Plus_Jakarta_Sans',sans-serif] text-xs sm:text-sm font-bold uppercase tracking-[0.2em] text-muted-foreground">
          Startup Ecosystem Partners
        </h2>
      </div>

      {/* Seamless full-width pure-logo marquee (uniform logo size, no background) */}
      <div className="relative w-full overflow-hidden group">
        <div className="pointer-events-none absolute inset-y-0 left-0 w-12 sm:w-24 bg-gradient-to-r from-background to-transparent z-10" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-12 sm:w-24 bg-gradient-to-l from-background to-transparent z-10" />

        <div
          className="flex w-max items-center animate-marquee group-hover:[animation-play-state:paused]"
          style={{ animationDuration: "32s" }}
        >
          {[0, 1].map((dupIdx) => (
            <div
              key={`partner-logo-track-${dupIdx}`}
              aria-hidden={dupIdx === 1}
              className="flex items-center gap-12 sm:gap-16 lg:gap-24 pr-12 sm:pr-16 lg:pr-24"
            >
              {Array.from({ length: LOGO_REPEAT_COUNT }).map((_, idx) => (
                <div
                  key={`${dupIdx}-techknowhub-${idx}`}
                  className="flex items-center justify-center shrink-0"
                >
                  <img
                    src={techknowhubLogo}
                    alt="TechKnowHub"
                    loading="eager"
                    className="h-10 sm:h-11 md:h-12 w-auto object-contain select-none transition-transform duration-300 hover:scale-105"
                  />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
