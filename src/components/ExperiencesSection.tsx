import { useState, useEffect, useRef, useCallback } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { ChevronRight, MapPin } from "lucide-react";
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
  const [activeDot, setActiveDot] = useState(0);
  const sliderRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const loadPackages = async () => {
      try {
        const [{ data: assignments }, { data: allPkgs }] = await Promise.all([
          supabase
            .from("package_assignments")
            .select("tour_packages (id, slug, name, destination, adult_price, cover_image, category, duration, status)")
            .eq("status", "published")
            .limit(12),
          supabase
            .from("tour_packages")
            .select("id, slug, name, destination, adult_price, cover_image, category, duration")
            .eq("status", "published")
            .order("created_at", { ascending: false })
            .limit(12),
        ]);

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

        if (allPkgs && allPkgs.length > 0) {
          setPackages(allPkgs as PackageCard[]);
        }
      } catch (err) {
        console.warn("ExperiencesSection: failed to load packages", err);
      }
    };
    loadPackages();
  }, []);

  const handleSliderScroll = useCallback(() => {
    const el = sliderRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 4) {
      setActiveDot(0);
      return;
    }
    const ratio = el.scrollLeft / maxScroll;
    setActiveDot(ratio < 0.33 ? 0 : ratio < 0.67 ? 1 : 2);
  }, []);

  const scrollToDot = (dotIndex: number) => {
    setActiveDot(dotIndex);
    const el = sliderRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    el.scrollTo({ left: (maxScroll * dotIndex) / 2, behavior: "smooth" });
  };

  if (packages.length === 0) return null;

  return (
    <section className="container mx-auto px-4 py-10 md:py-12">
      <div>
        <div className="flex items-center justify-between mb-6 md:mb-8">
          <div>
            <h2 className="text-2xl md:text-3xl font-bold text-foreground">Featured Experiences</h2>
            <p className="text-xs md:text-sm text-muted-foreground mt-1">
              Handcrafted day tours, heritage trails, and weekend group getaways
            </p>
          </div>
          <Link
            to="/experiences"
            className="flex items-center gap-1 text-sm font-medium text-primary-text hover:underline shrink-0"
          >
            See all <ChevronRight className="h-4 w-4" />
          </Link>
        </div>

        <div
          ref={sliderRef}
          onScroll={handleSliderScroll}
          className="flex gap-4 sm:gap-5 overflow-x-auto hide-scrollbar scroll-smooth snap-x snap-mandatory py-1"
        >
          {packages.map((pkg, index) => (
            <Link
              key={pkg.id}
              to={`/experiences/${pkg.slug || pkg.id}`}
              className="w-[calc((100%-16px)/2)] sm:w-[calc((100%-20px)/2)] md:w-[calc((100%-40px)/3)] lg:w-[calc((100%-60px)/4)] xl:w-[calc((100%-100px)/6)] shrink-0 snap-start"
            >
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: index * 0.05 }}
                className="group cursor-pointer"
              >
                <div className="relative overflow-hidden rounded-2xl mb-2.5 aspect-square bg-muted">
                  {pkg.cover_image ? (
                    <img
                      src={pkg.cover_image}
                      alt={pkg.name}
                      loading="lazy"
                      decoding="async"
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
                  <h3 className="font-semibold text-foreground line-clamp-1 text-xs sm:text-sm">{pkg.name}</h3>
                  <p className="text-[11px] sm:text-xs text-muted-foreground flex items-center gap-0.5 truncate">
                    <MapPin className="h-3 w-3 shrink-0" />{pkg.destination}
                  </p>
                  {pkg.duration && (
                    <p className="text-[11px] text-muted-foreground">⏱ {pkg.duration}</p>
                  )}
                  <p className="text-xs sm:text-sm">
                    <span className="font-semibold text-foreground">₹{Number(pkg.adult_price).toLocaleString("en-IN")}</span>
                    <span className="text-muted-foreground"> / person</span>
                  </p>
                </div>
              </motion.div>
            </Link>
          ))}
        </div>

        {/* Three-dot slider indicator across all devices */}
        <div className="flex justify-center items-center gap-2 mt-5">
          {[0, 1, 2].map((dot) => (
            <button
              key={dot}
              type="button"
              onClick={() => scrollToDot(dot)}
              aria-label={`Slide ${dot + 1}`}
              className={`h-2 rounded-full transition-all duration-300 ${
                activeDot === dot
                  ? "w-6 bg-[#005445] dark:bg-[#E5F76D]"
                  : "w-2 bg-[#005445]/25 dark:bg-[#E5F76D]/25 hover:bg-[#005445]/50"
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
