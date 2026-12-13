import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import CabPackageCard from "@/components/CabPackageCard";
import { fetchCabPackageCatalog } from "@/lib/cabPackageStorage";
import {
  type CabItineraryPackage,
  type CabPackageFareBreakdown,
  calculateCabPackageFare,
} from "@/lib/cabPackageEstimator";

interface EnrichedHomeCabPkg {
  pkg: CabItineraryPackage;
  distKm: number;
  breakdown: CabPackageFareBreakdown;
}

export default function CabPackagesHomeSection() {
  const [items, setItems] = useState<EnrichedHomeCabPkg[]>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { packages: pkgs, fareComponents: components } =
          await fetchCabPackageCatalog(false);
        if (!active) return;

        const sorted = [...pkgs]
          .filter((p) => p.is_active)
          .sort((a, b) => {
            if (a.is_featured !== b.is_featured) return a.is_featured ? -1 : 1;
            return a.display_order - b.display_order;
          })
          .slice(0, 4);

        const enriched: EnrichedHomeCabPkg[] = sorted.map((pkg) => {
          const distKm = Number(pkg.approx_distance_km || 0);
          const breakdown = calculateCabPackageFare({
            totalDistanceKm: distKm,
            days: pkg.duration_days,
            nights: pkg.duration_nights,
            travellers: 4,
            vehicleCategory: "Sedan",
            fareComponents: components,
          });

          return {
            pkg,
            distKm,
            breakdown,
          };
        });

        setItems(enriched);
      } catch (err) {
        console.warn("[CabPackagesHomeSection] load error:", err);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <section className="py-6 md:py-10 px-4">
      <div className="w-full md:w-[90%] mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.45 }}
          className="text-center mb-5 md:mb-7"
        >
          <h2 className="text-2xl md:text-3xl font-bold text-foreground mb-2">
            Curated Cab Packages
          </h2>
          <p className="text-sm md:text-base text-muted-foreground max-w-2xl mx-auto">
            Pre-planned sightseeing circuits from Bengaluru with live road distances and transparent round-trip fares.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {items.map(({ pkg, distKm, breakdown }) => (
            <CabPackageCard
              key={pkg.id}
              pkg={pkg}
              distKm={distKm}
              breakdown={breakdown}
            />
          ))}
        </div>

        <div className="flex justify-center mt-5">
          <Link
            to="/cab-packages"
            className="inline-flex items-center gap-1 rounded-full bg-[#005445] text-[#E5F76D] hover:bg-[#004236] px-5 py-2 text-xs md:text-sm font-bold transition-colors shadow-sm"
          >
            Show All Cab Packages <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
