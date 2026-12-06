import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Marquee from "@/components/Marquee";
import SEOHead from "@/components/SEOHead";
import LocalAirportCabsSection from "@/components/LocalAirportCabsSection";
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

const AirportCabs = () => (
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
      {/* Headline & Subline Section (matching Experiences page) */}
      <section className="bg-gradient-to-br from-primary/10 to-accent/5 py-10 md:py-14">
        <div className="container mx-auto px-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="text-center"
          >
            <h1 className="text-3xl md:text-5xl font-bold text-foreground mb-3 leading-tight">
              Premium Chauffeur Cabs.
              <br />
              Built for every journey.
            </h1>
            <p className="text-sm md:text-lg text-muted-foreground max-w-2xl mx-auto">
              On-time airport pickups, flexible local hourly rentals, and comfortable intercity outstation rides with verified drivers and transparent pricing.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Why Ride With Premium Cabs Features Section (2x3 Square Grid matching Experiences page) */}
      <section className="container mx-auto px-4 pt-10 pb-6 md:pt-14 md:pb-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.45 }}
          className="text-center mb-8"
        >
          <h2 className="text-2xl md:text-4xl font-bold text-foreground mb-2">
            Why ride with Xplorwing
          </h2>
          <p className="text-sm md:text-base text-muted-foreground max-w-xl mx-auto">
            Reliable, comfortable, and transparent rides on every kilometer.
          </p>
        </motion.div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 md:gap-5 justify-items-center w-fit mx-auto">
          {PREMIUM_FEATURES.map((f, i) => {
            const isDark = i % 2 === 0;
            return (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.35, delay: i * 0.06 }}
                className={`rounded-2xl w-[165px] sm:w-[215px] aspect-square p-4 sm:p-5 border shadow-md hover:shadow-xl hover:-translate-y-1.5 hover:scale-[1.03] active:scale-[0.98] transition-all duration-300 dark:ring-1 dark:ring-white/5 flex flex-col justify-between text-left shrink-0 ${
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

      <LocalAirportCabsSection />
      <FleetShowcaseSection />
      <div className="pt-2 md:pt-16 pb-10 md:pb-14">
        <CabFareSection />
      </div>
      <JourneyPillBanner />
      <HomeFAQ variant="premium-cabs" withSchema />
    </main>

    <Footer />
  </div>
);

export default AirportCabs;
