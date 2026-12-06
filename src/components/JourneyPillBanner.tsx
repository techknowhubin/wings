import { motion } from "framer-motion";
import pillExplorerImg from "@/assets/pill-explorer.jpg";
import pillCarMotionImg from "@/assets/pill-car-motion.jpg";
import xplorwingLimeLogo from "@/assets/xplorwing-lime-logo.png";

/**
 * Full-width editorial pill-image typographic banner
 * ("Let's Start [pill] your Exploring / Journey [pill] with [Xplorwing® logo]")
 * displayed above the FAQ section on /premium-cabs.
 */
const JourneyPillBanner = () => {
  return (
    <section
      aria-label="Let's Start your Exploring Journey with Xplorwing"
      className="w-full bg-[#004d3f] dark:bg-[#03261f] py-8 sm:py-12 md:py-14 px-3 sm:px-6 overflow-hidden select-none"
    >
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.45 }}
        style={{ fontFamily: "'Public Sans', sans-serif" }}
        className="w-full max-w-6xl mx-auto flex flex-col items-center justify-center gap-2 sm:gap-3 text-center font-bold tracking-[-0.025em] leading-[1.12]"
      >
        {/* Row 1 (smaller): Let's Start [explorer pill] your Exploring */}
        <div className="flex flex-wrap items-center justify-center gap-x-2 sm:gap-x-3 md:gap-x-4 gap-y-1.5 text-[clamp(1.05rem,3.6vw,2.75rem)]">
          <span className="text-[#E5F76D]">Let&rsquo;s Start</span>

          <span className="inline-flex items-center justify-center h-[0.95em] w-[2.1em] rounded-full overflow-hidden shadow-md ring-1 ring-white/15 shrink-0">
            <img
              src={pillExplorerImg}
              alt="Traveler welcoming the sunrise with birds"
              loading="lazy"
              className="w-full h-full object-cover object-[center_38%]"
            />
          </span>

          <span className="text-[#E5F76D]">your</span>
          <span className="text-[#9ef048]">Exploring</span>
        </div>

        {/* Row 2 (larger): Journey [car motion pill] with [Xplorwing® logo] */}
        <div className="flex flex-wrap items-center justify-center gap-x-2 sm:gap-x-3.5 md:gap-x-4 gap-y-1.5 text-[clamp(1.25rem,4.55vw,3.55rem)]">
          <span className="text-[#E5F76D]">Journey</span>

          <span className="inline-flex items-center justify-center h-[0.95em] w-[2.3em] rounded-full overflow-hidden shadow-md ring-1 ring-white/15 shrink-0">
            <img
              src={pillCarMotionImg}
              alt="Silver car driving smoothly on the highway"
              loading="lazy"
              className="w-full h-full object-cover object-center"
            />
          </span>

          <span className="text-[#E5F76D]">with</span>

          <img
            src={xplorwingLimeLogo}
            alt="Xplorwing"
            loading="lazy"
            className="inline-block h-[1.58em] w-auto object-contain translate-y-[0.17em] shrink-0"
          />
        </div>
      </motion.div>
    </section>
  );
};

export default JourneyPillBanner;
