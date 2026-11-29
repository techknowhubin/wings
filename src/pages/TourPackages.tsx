import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Marquee from "@/components/Marquee";
import BackButton from "@/components/BackButton";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Star, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import SearchBar from "@/components/SearchBar";
import SEOHead from "@/components/SEOHead";

interface PackageCard {
  id: string;
  slug?: string | null;
  name: string;
  destination: string;
  adult_price: number;
  cover_image: string | null;
  category: string;
  duration: string;
}

const TourPackages = () => {
  const [cards, setCards] = useState<PackageCard[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAll = async () => {
      // First try to get published packages via hub assignments
      const { data: assignments } = await supabase
        .from("package_assignments")
        .select("tour_packages (id, slug, name, destination, adult_price, cover_image, category, duration, status, created_at)")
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
          .select("id, slug, name, destination, adult_price, cover_image, category, duration")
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

      {/* Hero */}
      <section className="bg-gradient-to-br from-primary/10 to-accent/5 py-16">
        <div className="container mx-auto px-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="text-center mb-8"
          >
            <h1 className="text-4xl md:text-5xl font-bold text-foreground mb-4">
              Unique Indian Experiences
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Immerse yourself in local culture and traditions
            </p>
          </motion.div>
          <SearchBar defaultCategory="experiences" />
        </div>
      </section>

      {/* Cards Grid */}
      <section className="container mx-auto px-4 py-16 flex-grow">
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
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {cards.map((pkg, index) => (
              <motion.div
                key={pkg.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className="bg-card rounded-2xl border border-border overflow-hidden flex flex-col group"
              >
                {/* Thumbnail */}
                <Link to={`/experiences/${pkg.slug || pkg.id}`} className="block aspect-[4/3] bg-muted relative overflow-hidden">
                  {pkg.cover_image ? (
                    <img
                      src={pkg.cover_image}
                      alt={pkg.name}
                      className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div className="flex items-center justify-center w-full h-full text-muted-foreground text-sm">
                      No Image
                    </div>
                  )}
                  <div className="absolute top-2 left-2 bg-background/80 backdrop-blur-md px-2 py-1 rounded text-xs font-semibold">
                    {pkg.category}
                  </div>
                </Link>

                {/* Info */}
                <div className="p-4 flex flex-col flex-grow">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <h3 className="font-semibold text-base line-clamp-2 flex-1">{pkg.name}</h3>
                    <span className="flex items-center gap-0.5 text-sm font-medium shrink-0">
                      <Star className="h-3.5 w-3.5 fill-primary-text text-primary-text" />
                      4.8
                    </span>
                  </div>
                  <p className="text-muted-foreground text-sm flex items-center gap-1 mb-1">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    {pkg.destination}
                  </p>
                  {pkg.duration && (
                    <p className="text-xs text-muted-foreground mb-2">⏱ {pkg.duration}</p>
                  )}
                  <p className="text-sm font-semibold mt-auto">
                    ₹{Number(pkg.adult_price).toLocaleString("en-IN")}
                    <span className="font-normal text-muted-foreground"> / person</span>
                  </p>

                  <Link
                    to={`/experiences/${pkg.slug || pkg.id}`}
                    className="mt-3 bg-primary text-primary-foreground text-center py-2 rounded-xl text-sm font-medium hover:bg-primary/90 transition-colors"
                  >
                    View Details
                  </Link>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </section>

      <Footer />
    </div>
  );
};

export default TourPackages;
