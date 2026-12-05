import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Marquee from "@/components/Marquee";
import Header from "@/components/Header";
import BackButton from "@/components/BackButton";
import Footer from "@/components/Footer";
import SEOHead from "@/components/SEOHead";
import OffersSection from "@/components/OffersSection";
import LocalAirportCabsSection from "@/components/LocalAirportCabsSection";
import CabFareSection from "@/components/CabFareSection";
import ExperiencesSection from "@/components/ExperiencesSection";
import CustomerTestimonials from "@/components/CustomerTestimonials";
import HomeFAQ from "@/components/HomeFAQ";
import JourneyCTA from "@/components/JourneyCTA";
import heroXplorwing from "@/assets/hero-xplorwing.jpg";
import heroOutstationCabs1 from "@/assets/hero-outstation-cabs-1.jpg";
import heroPlaces from "@/assets/hero-places-235345345.jpg";

export default function StartupCommunity() {
  const [heroSlide, setHeroSlide] = useState(0);
  const heroImages = [heroXplorwing, heroOutstationCabs1, heroPlaces];

  useEffect(() => {
    const timer = setInterval(() => {
      setHeroSlide((p) => (p + 1) % heroImages.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [heroImages.length]);

  return (
    <div className="min-h-screen">
      <SEOHead
        title="Startup Community Perks – Xplorwing"
        description="Supporting the startup community with higher exclusive discounts on curated team experiences, airport transfers, local hourly rentals, and outstation cabs."
        canonicalPath="/startup-community"
      />
      <Marquee />
      <Header />
      <BackButton />

      {/* Hero Section with Slider */}
      <section className="w-full max-w-[1440px] mx-auto pt-4 px-4">
        <div className="relative w-full rounded-2xl overflow-hidden">
          <img src={heroImages[0]} alt="" className="w-full block opacity-0 pointer-events-none" />

          {heroImages.map((img, i) => (
            <motion.div
              key={i}
              initial={false}
              animate={{ opacity: i === heroSlide ? 1 : 0 }}
              transition={{ duration: 1.2, ease: "easeInOut" }}
              className="absolute inset-0"
            >
              <img
                src={img}
                alt={`Startup Community Slide ${i + 1}`}
                className="w-full h-full object-fill"
              />
            </motion.div>
          ))}

          <button
            onClick={() => setHeroSlide((heroSlide - 1 + heroImages.length) % heroImages.length)}
            aria-label="Previous slide"
            className="absolute left-4 top-1/2 -translate-y-1/2 z-20 bg-black/30 hover:bg-black/50 text-white rounded-full p-2 backdrop-blur-sm transition-all duration-200"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <button
            onClick={() => setHeroSlide((heroSlide + 1) % heroImages.length)}
            aria-label="Next slide"
            className="absolute right-4 top-1/2 -translate-y-1/2 z-20 bg-black/30 hover:bg-black/50 text-white rounded-full p-2 backdrop-blur-sm transition-all duration-200"
          >
            <ChevronRight className="h-6 w-6" />
          </button>

          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 flex gap-2">
            {heroImages.map((_, i) => (
              <button
                key={i}
                onClick={() => setHeroSlide(i)}
                aria-label={`Go to slide ${i + 1}`}
                className={`h-2 rounded-full transition-all duration-300 ${
                  i === heroSlide ? "w-6 bg-white" : "w-2 bg-white/50"
                }`}
              />
            ))}
          </div>
        </div>
      </section>

      <main className="flex-grow flex flex-col">
        <OffersSection variant="startup-community" />
        <LocalAirportCabsSection />
        <div className="pt-2 md:pt-16">
          <CabFareSection />
        </div>
        <ExperiencesSection />
      </main>

      <CustomerTestimonials variant="startup-community" />
      <HomeFAQ variant="startup-community" />

      <section className="container mx-auto px-4 py-24">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          viewport={{ once: true }}
        >
          <JourneyCTA />
        </motion.div>
      </section>

      <Footer />
    </div>
  );
}
