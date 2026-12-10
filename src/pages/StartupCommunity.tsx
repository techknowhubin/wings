import { motion } from "framer-motion";
import Marquee from "@/components/Marquee";
import Header from "@/components/Header";
import BackButton from "@/components/BackButton";
import Footer from "@/components/Footer";
import SEOHead from "@/components/SEOHead";
import PremiumCabsSplitShowcase from "@/components/PremiumCabsSplitShowcase";
import EcosystemPartnersStrip from "@/components/EcosystemPartnersStrip";
import OffersSection from "@/components/OffersSection";
import LocalAirportCabsSection from "@/components/LocalAirportCabsSection";
import ExperiencesSection from "@/components/ExperiencesSection";
import StartupCommunityPortal from "@/components/startup/StartupCommunityPortal";
import CustomerTestimonials from "@/components/CustomerTestimonials";
import HomeFAQ from "@/components/HomeFAQ";
import JourneyCTA from "@/components/JourneyCTA";
import type { PremiumCabSlideItem } from "@/lib/olaMaps";
import startupBuildersImg from "@/assets/startup/startup-community-builders.jpg";
import startupMeetupImg from "@/assets/startup/startup-community-meetup.jpg";
import startupSummitImg from "@/assets/startup-summits-expo-23534646.avif";

const STARTUP_COMMUNITY_SLIDES: PremiumCabSlideItem[] = [
  {
    id: "startup-slide-1",
    enabled: true,
    service: "outstation",
    pill: "Startup Perks",
    imageUrl: startupBuildersImg,
    alt: "Startup founders and product builders collaborating together with laptops",
    headline: "Built for Founders, Teams & Builders",
    subline: "Exclusive Perks with Startup Karnataka & The Builders Club",
    description:
      "Helping fast-moving startup teams coordinate city sprints, founder visits, and offsites with verified stays and reliable mobility across India.",
  },
  {
    id: "startup-slide-2",
    enabled: true,
    service: "airport",
    pill: "Founder Meetups",
    imageUrl: startupMeetupImg,
    alt: "Founders and community members in an interactive fireside meetup discussion",
    headline: "Founder Firesides, Meetups & Demo Days",
    subline: "Connecting Operators, Angel Investors & Ecosystem Enablers",
    description:
      "From intimate founder roundtables to evening pitch mixers, unlock curated member benefits for visiting speakers, mentors, and cohorts.",
  },
  {
    id: "startup-slide-3",
    enabled: true,
    service: "local",
    pill: "Summits & Retreats",
    imageUrl: startupSummitImg,
    alt: "Startup summit and conference audience gathered for keynote presentations",
    headline: "Startup Summits, Hackathons & Retreats",
    subline: "End-to-End Group Stays, Event Logistics & Team Offsites",
    description:
      "Built for incubators, accelerators, and growing startup cohorts traveling together for pitch events, leadership sprints, and annual retreats.",
  },
];

export default function StartupCommunity() {
  return (
    <div className="min-h-screen flex flex-col">
      <SEOHead
        title="Startup Community Perks – Xplorwing"
        description="Supporting the startup community with exclusive perks on team experiences, airport transfers, local hourly rentals, and outstation cabs."
        canonicalPath="/startup-community"
      />
      <Marquee />
      <Header />
      <BackButton />

      {/* ~90% Width Desktop Hero Split Layout: Left = Aspect-Preserving Startup Slider, Right = Cab Booking Card */}
      <PremiumCabsSplitShowcase
        customSlides={STARTUP_COMMUNITY_SLIDES}
        fullWidthDesktop={true}
        cardOnRight={true}
        preserveSlideAspectRatio={true}
        stickyLeftCard={false}
        showSlideshowOnMobile={true}
        showRightFeaturesAndRules={false}
        cardBadgeText="Startup Perks"
      />

      {/* Full-Width Marquee Scrolling Startup Ecosystem Enablers */}
      <EcosystemPartnersStrip />

      <main className="flex-grow flex flex-col">
        <StartupCommunityPortal />
        <LocalAirportCabsSection
          hideBookButtons={true}
          showOutstationCard={true}
          showAutomatedCalculator={false}
        />
        <OffersSection variant="startup-community" />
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
