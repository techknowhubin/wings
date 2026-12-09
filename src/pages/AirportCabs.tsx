import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Marquee from "@/components/Marquee";
import SEOHead from "@/components/SEOHead";
import PremiumCabsSplitShowcase from "@/components/PremiumCabsSplitShowcase";
import CabFareSection from "@/components/CabFareSection";
import FleetShowcaseSection from "@/components/FleetShowcaseSection";
import JourneyPillBanner from "@/components/JourneyPillBanner";
import HomeFAQ from "@/components/HomeFAQ";
import { motion } from "framer-motion";
import { ShieldCheck, Clock, Plane, Sparkles, MapPin, Headphones } from "lucide-react";

const PREMIUM_FEATURES = [
  {
    icon: ShieldCheck,
    eyebrow: "VERIFIED DRIVERS",
    title: "Verified Chauffeurs",
    desc: "Background-checked, uniformed drivers trained for safe highway & city travel.",
    pill: "✓ Verified",
  },
  {
    icon: Plane,
    eyebrow: "FLIGHT TRACKING",
    title: "24/7 Airport Tracking",
    desc: "Real-time flight monitoring ensures punctual pickups with zero waiting stress.",
    pill: "✓ On-Time",
  },
  {
    icon: Clock,
    eyebrow: "FIXED FARES",
    title: "Transparent Pricing",
    desc: "Upfront pricing with zero hidden surges across local, airport & outstation rides.",
    pill: "✓ No Surges",
  },
  {
    icon: Sparkles,
    eyebrow: "EXECUTIVE FLEET",
    title: "Sanitized Comfort Fleet",
    desc: "Clean Sedans, MUVs & SUVs inspected before every trip for comfort.",
    pill: "✓ AC Vehicles",
  },
  {
    icon: MapPin,
    eyebrow: "DOORSTEP PICKUP",
    title: "Local & Outstation",
    desc: "Book hourly city rentals, airport transfers, or intercity outstation rides.",
    pill: "✓ Flexible",
  },
  {
    icon: Headphones,
    eyebrow: "LIVE ASSISTANCE",
    title: "24/7 Trip Support",
    desc: "Instant online & WhatsApp booking with round-the-clock trip assistance.",
    pill: "✓ 24/7 Help",
  },
];

const AirportCabs = () => {
  return (
    <div className="min-h-screen flex flex-col">
      <SEOHead
        title="Premium Cabs"
        description="Book reliable local, airport transfer, and outstation premium cab services across India. Available 24/7 with verified chauffeurs and transparent pricing."
        canonicalPath="/premium-cabs"
        breadcrumbs={[{ name: "Home", url: "/" }, { name: "Premium Cabs", url: "/premium-cabs" }]}
      />
      <Marquee />
      <Header />

      <main className="flex-grow flex flex-col">
        {/* Split Layout: Fixed Scrollable Left Booking Card + All Remaining Content on Right Column */}
        <PremiumCabsSplitShowcase
          rightColumnExtra={
            <>
              {/* Why Ride With Premium Cabs Features Section */}
              <section className="space-y-6">
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.45 }}
                  className="text-left"
                >
                  <h2 className="text-2xl md:text-3xl font-bold text-foreground mb-1.5">
                    Why ride with Xplorwing
                  </h2>
                  <p className="text-sm text-muted-foreground max-w-xl">
                    Reliable, comfortable, and transparent rides on every kilometer.
                  </p>
                </motion.div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                  {PREMIUM_FEATURES.map((f, i) => {
                    const isDark = i % 2 === 0;
                    return (
                      <motion.div
                        key={f.title}
                        initial={{ opacity: 0, y: 16 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.35, delay: i * 0.06 }}
                        className={`rounded-2xl min-h-[152px] p-4 sm:p-5 border shadow-md hover:shadow-xl hover:-translate-y-1 transition-all duration-300 dark:ring-1 dark:ring-white/5 flex flex-col justify-between gap-3 text-left ${
                          isDark
                            ? "bg-[#005445]/90 border-[#005445]/90 text-white"
                            : "bg-[#dffb5f]/90 border-[#005445]/10 text-[#005445]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider truncate ${
                              isDark ? "text-white/75" : "text-[#005445]/75"
                            }`}
                          >
                            {f.eyebrow}
                          </span>
                          <f.icon
                            className={`h-4 w-4 shrink-0 ${
                              isDark ? "text-[#E5F76D]" : "text-[#005445]"
                            }`}
                          />
                        </div>

                        <div>
                          <h3
                            className={`text-sm sm:text-base font-extrabold leading-tight mb-1 ${
                              isDark ? "text-[#E5F76D]" : "text-[#005445]"
                            }`}
                          >
                            {f.title}
                          </h3>
                          <p
                            className={`text-[10px] sm:text-xs leading-snug line-clamp-3 ${
                              isDark ? "text-white/80" : "text-[#005445]/80"
                            }`}
                          >
                            {f.desc}
                          </p>
                        </div>

                        <div>
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              isDark
                                ? "bg-white/15 text-[#E5F76D]"
                                : "bg-[#005445] text-[#E5F76D]"
                            }`}
                          >
                            {f.pill}
                          </span>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </section>

              <FleetShowcaseSection />

              <div className="sm:rounded-3xl sm:overflow-hidden sm:border sm:border-border/60">
                <CabFareSection variant="split" withContainer={false} showAutomatedCalculator={false} />
              </div>

              <div className="rounded-3xl overflow-hidden">
                <JourneyPillBanner />
              </div>

              <HomeFAQ variant="premium-cabs" withSchema />
            </>
          }
        />
      </main>

      <Footer />
    </div>
  );
};

export default AirportCabs;
