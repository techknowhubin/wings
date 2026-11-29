import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Marquee from "@/components/Marquee";
import SEOHead from "@/components/SEOHead";
import LocalAirportCabsSection from "@/components/LocalAirportCabsSection";
import CabFareSection from "@/components/CabFareSection";
import HomeFAQ from "@/components/HomeFAQ";
import { motion } from "framer-motion";
import { ShieldCheck, Clock, Plane, Sparkles, CheckCircle2 } from "lucide-react";

const PREMIUM_FEATURES = [
  {
    icon: ShieldCheck,
    title: "Verified Chauffeurs",
    desc: "Background-checked, uniformed drivers trained for safe and courteous highway & city travel.",
  },
  {
    icon: Plane,
    title: "24/7 Flight Tracking",
    desc: "Real-time flight monitoring ensures punctual airport pickups and zero waiting stress.",
  },
  {
    icon: Clock,
    title: "Transparent Fixed Fares",
    desc: "Upfront pricing with zero hidden surges across local hourly, airport, and outstation rides.",
  },
  {
    icon: Sparkles,
    title: "Sanitized Executive Fleet",
    desc: "Well-maintained Sedans, MUVs, and SUVs inspected before every trip for comfort.",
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
      {/* About Premium Cabs Section */}
      <section className="container mx-auto px-4 pt-10 pb-6 md:pt-14 md:pb-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="rounded-3xl border border-border bg-card/70 backdrop-blur-sm p-6 md:p-10 text-center max-w-4xl mx-auto"
        >
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E5F76D]/55 border border-[#005445]/10 text-[#005445] text-xs font-bold mb-4">
            About Xplorwing Premium Cabs
          </span>
          <h1 className="text-3xl md:text-4xl font-bold text-foreground tracking-tight mb-3">
            Seamless Chauffeur-Driven Rides Across India
          </h1>
          <p className="text-sm md:text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed mb-5">
            Whether you need an on-time airport pickup, flexible local hourly rental, or a comfortable intercity outstation trip, Xplorwing Premium Cabs pairs clean executive vehicles with verified local drivers and upfront pricing.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs md:text-sm font-medium text-foreground/85">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-primary-text" /> On-Time Guarantee
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-primary-text" /> Instant Online &amp; WhatsApp Booking
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-primary-text" /> 24/7 Live Trip Support
            </span>
          </div>
        </motion.div>
      </section>

      {/* Key Features of Premium Cabs */}
      <section className="container mx-auto px-4 py-8 md:py-10">
        <div className="text-center mb-6 md:mb-8">
          <h2 className="text-2xl md:text-3xl font-bold text-foreground">
            Why Ride With Premium Cabs
          </h2>
          <p className="text-sm md:text-base text-muted-foreground mt-1">
            Built for comfort, reliability, and peace of mind on every kilometer.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
          {PREMIUM_FEATURES.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.35, delay: i * 0.08 }}
              className="glass-effect rounded-2xl p-5 md:p-6 text-center hover-lift border border-border/60"
            >
              <div className="w-11 h-11 rounded-xl bg-primary/15 flex items-center justify-center mx-auto mb-3.5">
                <f.icon className="h-5 w-5 text-primary-text" />
              </div>
              <h3 className="text-base font-bold text-foreground mb-1.5">{f.title}</h3>
              <p className="text-xs md:text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <LocalAirportCabsSection />
      <div className="pt-2 md:pt-16">
        <CabFareSection />
      </div>
      <HomeFAQ variant="outstation-cabs" />
    </main>

    <Footer />
  </div>
);

export default AirportCabs;
