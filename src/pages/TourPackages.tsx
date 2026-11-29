import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Marquee from "@/components/Marquee";
import BackButton from "@/components/BackButton";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, ChevronRight, MapPin, Clock, Navigation, Compass, UserCheck, Car, BadgePercent, ShieldCheck, Users } from "lucide-react";
import { Link } from "react-router-dom";
import SEOHead from "@/components/SEOHead";
import HomeFAQ from "@/components/HomeFAQ";

const WHY_CHOOSE_FEATURES = [
  {
    icon: Compass,
    eyebrow: "CURATED STOPS",
    title: "Handpicked Experiences",
    desc: "Every stop is curated by us.",
    pill: "✓ Curated by us",
    variant: "dark" as const,
  },
  {
    icon: UserCheck,
    eyebrow: "GUIDED ALL DAY",
    title: "Trip Organizer Led",
    desc: "A guide with your group all day.",
    pill: "✓ Full-day guide",
    variant: "white-amber" as const,
  },
  {
    icon: Car,
    eyebrow: "EXECUTIVE FLEET",
    title: "Comfortable Rides",
    desc: "AC Tempo Traveller or Urbania for groups. Sedan, MUV or SUV for custom trips.",
    pill: "✓ AC Vehicles",
    variant: "lime" as const,
  },
  {
    icon: BadgePercent,
    eyebrow: "TRANSPARENT",
    title: "Clear Pricing",
    desc: "No surprises at checkout.",
    pill: "✓ Zero hidden fees",
    variant: "white-lime" as const,
  },
  {
    icon: ShieldCheck,
    eyebrow: "VERIFIED BOARDING",
    title: "Safe and Verified",
    desc: "KYC check-in with Wing Pass.",
    pill: "✓ Wing Pass KYC",
    variant: "dark" as const,
  },
  {
    icon: Users,
    eyebrow: "BETTER RATES",
    title: "Group Savings",
    desc: "Bigger group, better rate.",
    pill: "✓ Tiered discounts",
    variant: "lime" as const,
  },
];

interface PackageCard {
  id: string;
  slug?: string | null;
  name: string;
  destination: string;
  adult_price: number;
  cover_image: string | null;
  category: string;
  duration: string;
  distance_km?: number | string | null;
  distance?: number | string | null;
  max_capacity?: number | null;
}

const TourPackages = () => {
  const [cards, setCards] = useState<PackageCard[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAll = async () => {
      // First try to get published packages via hub assignments
      const { data: assignments } = await supabase
        .from("package_assignments")
        .select("tour_packages (*)")
        .eq("status", "published");

      let packages: PackageCard[] = [];

      if (assignments && assignments.length > 0) {
        const seen = new Set<string>();
        assignments.forEach((a: any) => {
          if (a.tour_packages && a.tour_packages.status === "published" && !seen.has(a.tour_packages.id)) {
            seen.add(a.tour_packages.id);
            packages.push(a.tour_packages);
          }
        });
      }

      // Fallback: show published tour_packages even without hub assignment
      if (packages.length === 0) {
        const { data: allPkgs } = await supabase
          .from("tour_packages")
          .select("*")
          .eq("status", "published")
          .order("created_at", { ascending: false });
        if (allPkgs) packages = allPkgs as PackageCard[];
      } else {
        packages.sort((a: any, b: any) =>
          new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
        );
      }

      setCards(packages);
      setLoading(false);
    };

    fetchAll();
  }, []);

  return (
    <div className="min-h-screen flex flex-col">
      <SEOHead
        title="Curated Experiences & Day Trips"
        description="Book local day trips, guided experiences, and curated group tours across India with Xplorwing."
        canonicalPath="/experiences"
        breadcrumbs={[
          { name: "Home", url: "/" },
          { name: "Experiences", url: "/experiences" },
        ]}
      />
      <Marquee />
      <Header />
      <BackButton />

      {/* Headline & Subline Section */}
      <section className="bg-gradient-to-br from-primary/10 to-accent/5 py-10 md:py-14">
        <div className="container mx-auto px-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="text-center"
          >
            <h1 className="text-3xl md:text-5xl font-bold text-foreground mb-3 leading-tight">
              India's finest places.
              <br />
              Curated under one roof.
            </h1>
            <p className="text-sm md:text-lg text-muted-foreground max-w-2xl mx-auto">
              Sunrises, temples, laser shows, artisan villages. Handpicked experiences, starting from Bangalore. More experiences on the way.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Why Choose Xplorwing Features Section */}
      <section className="container mx-auto px-4 pt-10 pb-6 md:pt-14 md:pb-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.45 }}
          className="text-center mb-8"
        >
          <h2 className="text-2xl md:text-4xl font-bold text-foreground mb-2">
            Why choose Xplorwing
          </h2>
          <p className="text-sm md:text-base text-muted-foreground max-w-xl mx-auto">
            Trips that feel planned, because they are.
          </p>
        </motion.div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 md:gap-5 justify-items-center w-fit mx-auto">
          {WHY_CHOOSE_FEATURES.map((f, i) => {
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

      {/* Cards Grid */}
      <section className="container mx-auto px-4 py-10 md:py-14 flex-grow">
        {loading ? (
          <div className="flex justify-center p-8">
            <Loader2 className="h-8 w-8 animate-spin" />
          </div>
        ) : cards.length === 0 ? (
          <div className="text-center py-16">
            <p className="text-muted-foreground text-lg">No experiences available at the moment.</p>
            <p className="text-sm text-muted-foreground mt-2">Check back soon — new group tours are being added.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 md:gap-5">
            {cards.map((pkg, index) => (
              <Link key={pkg.id} to={`/experiences/${pkg.slug || pkg.id}`}>
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: index * 0.04 }}
                  whileHover={{ y: -6 }}
                  className="rounded-2xl overflow-hidden cursor-pointer group relative aspect-[3/4] shadow-lg hover:shadow-2xl transition-shadow"
                >
                  {/* Full-bleed image */}
                  {pkg.cover_image ? (
                    <img
                      src={pkg.cover_image}
                      alt={pkg.name}
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                    />
                  ) : (
                    <div className="flex items-center justify-center w-full h-full bg-muted text-muted-foreground text-sm">
                      No Image
                    </div>
                  )}

                  {/* Gradient overlay */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/10" />

                  {/* Top left & right key info pills */}
                  <div className="absolute top-2.5 left-2.5 right-2.5 flex items-start justify-between gap-1.5 z-10">
                    {pkg.category && (
                      <span className="px-2 py-0.5 rounded-full bg-white/95 text-[#005445] text-[10px] font-bold shadow-sm truncate max-w-[48%]">
                        {pkg.category}
                      </span>
                    )}
                    <div className="flex flex-col items-end gap-1 ml-auto shrink-0">
                      {(pkg.distance_km || pkg.distance) && (
                        <span className="px-2 py-0.5 rounded-full bg-black/60 text-white text-[10px] font-medium inline-flex items-center gap-1">
                          <Navigation className="h-2.5 w-2.5 shrink-0" />
                          {pkg.distance_km || pkg.distance} km
                        </span>
                      )}
                      {pkg.duration && (
                        <span className="px-2 py-0.5 rounded-full bg-black/60 text-white text-[10px] font-medium inline-flex items-center gap-1">
                          <Clock className="h-2.5 w-2.5 shrink-0" />
                          {pkg.duration}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Content at bottom */}
                  <div className="absolute bottom-0 left-0 right-0 p-3 flex flex-col items-center gap-1">
                    <h3 className="font-bold text-white text-sm sm:text-base leading-tight w-full line-clamp-1">
                      {pkg.name}
                    </h3>
                    <p className="text-[11px] text-white/80 w-full flex items-center gap-1 truncate">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">{pkg.destination}</span>
                      {pkg.max_capacity ? <span className="shrink-0">• Max {pkg.max_capacity}</span> : null}
                    </p>
                    <p className="w-full text-white leading-tight mt-0.5">
                      <span className="text-lg sm:text-xl font-black tracking-tight text-[#E5F76D]">
                        ₹{Number(pkg.adult_price).toLocaleString("en-IN")}
                      </span>
                      <span className="text-[10px] sm:text-[11px] font-normal text-white/75">
                        {" "}/ person
                      </span>
                    </p>

                    {/* Explore Now button */}
                    <div className="mt-1.5 flex items-center justify-center gap-1 bg-white/20 backdrop-blur-sm rounded-lg px-3 py-2 w-[95%] text-white text-xs font-medium group-hover:bg-white/30 transition-colors">
                      <span>Explore Now</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </div>
                  </div>
                </motion.div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Experiences FAQ Section */}
      <HomeFAQ variant="experiences" />

      <Footer />
    </div>
  );
};

export default TourPackages;
