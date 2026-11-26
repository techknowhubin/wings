import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { ChevronRight, Star, MapPin } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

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

export default function ExperiencesSection() {
  const [packages, setPackages] = useState<PackageCard[]>([]);

  useEffect(() => {
    const fetch = async () => {
      try {
        // Show packages that are published via assignments AND have status === 'published'
        const { data: assignments } = await supabase
          .from("package_assignments")
          .select("tour_packages (id, slug, name, destination, adult_price, cover_image, category, duration, status)")
          .eq("status", "published")
          .limit(6);

        if (assignments && assignments.length > 0) {
          const seen = new Set<string>();
          const pkgs: PackageCard[] = [];
          assignments.forEach((a: any) => {
            if (a.tour_packages && a.tour_packages.status === "published" && !seen.has(a.tour_packages.id)) {
              seen.add(a.tour_packages.id);
              pkgs.push(a.tour_packages);
            }
          });
          if (pkgs.length > 0) {
            setPackages(pkgs);
            return;
          }
        }

        // Fallback: show published tour packages even without hub assignment
        const { data: allPkgs } = await supabase
          .from("tour_packages")
          .select("id, slug, name, destination, adult_price, cover_image, category, duration")
          .eq("status", "published")
          .order("created_at", { ascending: false })
          .limit(6);

        if (allPkgs && allPkgs.length > 0) {
          setPackages(allPkgs as PackageCard[]);
        }
      } catch (err) {
        console.warn("ExperiencesSection: failed to load packages", err);
      }
    };
    fetch();
  }, []);

  if (packages.length === 0) return null;

  return (
    <section className="container mx-auto px-4 py-16">
      <motion.div
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        transition={{ duration: 0.5 }}
        viewport={{ once: true }}
      >
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-3xl font-bold text-foreground">Featured Experiences</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Handcrafted day tours, heritage trails, and weekend group getaways
            </p>
          </div>
          <Link
            to="/experiences"
            className="flex items-center gap-1 text-sm font-medium text-primary-text hover:underline"
          >
            See all <ChevronRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-6">
          {packages.map((pkg, index) => (
            <Link key={pkg.id} to={`/experiences/${pkg.slug || pkg.id}`}>
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: index * 0.05 }}
                className="group cursor-pointer"
              >
                <div className="relative overflow-hidden rounded-2xl mb-3 aspect-square bg-muted">
                  {pkg.cover_image ? (
                    <img
                      src={pkg.cover_image}
                      alt={pkg.name}
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-muted-foreground">
                      No Image
                    </div>
                  )}
                  <div className="absolute top-2 left-2 bg-background/80 backdrop-blur-md px-2 py-0.5 rounded text-[10px] font-semibold">
                    {pkg.category}
                  </div>
                </div>
                <div className="space-y-0.5">
                  <h3 className="font-semibold text-foreground line-clamp-1 text-sm">{pkg.name}</h3>
                  <p className="text-xs text-muted-foreground flex items-center gap-0.5">
                    <MapPin className="h-3 w-3 shrink-0" />{pkg.destination}
                  </p>
                  {pkg.duration && (
                    <p className="text-[11px] text-muted-foreground">⏱ {pkg.duration}</p>
                  )}
                  <p className="text-sm">
                    <span className="font-semibold text-foreground">₹{Number(pkg.adult_price).toLocaleString("en-IN")}</span>
                    <span className="text-muted-foreground"> / person</span>
                  </p>
                </div>
              </motion.div>
            </Link>
          ))}
        </div>
      </motion.div>
    </section>
  );
}
