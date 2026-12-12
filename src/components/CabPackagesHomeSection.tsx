import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import {
  Calendar,
  Car,
  ChevronRight,
  MapPin,
  Navigation,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { fetchCabPackageCatalog } from "@/lib/cabPackageStorage";
import {
  type CabItineraryPackage,
  type CabPackageCategory,
  PACKAGE_VEHICLES,
  calculateCabPackageFare,
  formatDurationLabel,
} from "@/lib/cabPackageEstimator";
import fallbackImg from "@/assets/destinations/bangalore.jpg";
import CabPackageSplitCover from "@/components/CabPackageSplitCover";

interface EnrichedHomeCabPkg {
  pkg: CabItineraryPackage;
  distKm: number;
  startingFare: number;
  routeText: string;
  primaryDest: string;
}

const CATEGORY_META: Record<
  CabPackageCategory,
  { label: string; badgeClass: string }
> = {
  nearby_100km: {
    label: "Nearby ≤100 KM",
    badgeClass: "bg-[#E5F76D] text-[#005445] border-0",
  },
  popular_outstation: {
    label: "Popular Outstation",
    badgeClass: "bg-[#005445] text-white border-0",
  },
  multi_destination: {
    label: "Multi-Destination",
    badgeClass: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30",
  },
};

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
            travellers: 2,
            vehicleCategory: "Sedan",
            fareComponents: components,
          });

          const stopNames = pkg.stops
            .map((s) => s.destination?.name)
            .filter((x): x is string => Boolean(x));
          const routeText = [
            pkg.starting_location,
            ...stopNames,
            pkg.starting_location,
          ].join(" → ");
          const primaryDest = stopNames[stopNames.length - 1] || pkg.name;

          return {
            pkg,
            distKm,
            startingFare: breakdown.totalFare,
            routeText,
            primaryDest,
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
          {items.map(({ pkg, distKm, startingFare, routeText, primaryDest }) => {
            const meta =
              CATEGORY_META[pkg.category] || CATEGORY_META.popular_outstation;
            const durationLabel =
              pkg.duration_label ||
              formatDurationLabel(pkg.duration_days, pkg.duration_nights);

            return (
              <div
                key={pkg.id}
                className="group bg-card border border-border rounded-2xl overflow-hidden shadow-sm hover:shadow-lg transition-all flex flex-col"
              >
                <div className="relative h-44 w-full overflow-hidden bg-muted">
                  <CabPackageSplitCover
                    places={pkg.stops.map((s) => ({
                      id: s.id,
                      name: s.destination?.name || pkg.name,
                      imageUrl: s.destination?.image_url,
                      subtitle: s.destination?.city || null,
                      bestTime: s.destination?.best_time_to_visit || null,
                    }))}
                    fallbackImage={pkg.image_url || fallbackImg}
                    packageName={pkg.name}
                    maxStrips={5}
                    interactive={false}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent pointer-events-none z-10" />
                  <div className="absolute top-3 left-3 flex items-center gap-1.5 z-20">
                    <Badge
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </Badge>
                    <Badge className="bg-black/65 text-white border-0 text-[10px] font-semibold px-2 py-0.5 rounded-full backdrop-blur-sm">
                      {durationLabel}
                    </Badge>
                  </div>
                  {pkg.is_featured && (
                    <Badge className="absolute top-3 right-3 bg-white/90 text-[#005445] border-0 text-[10px] font-bold px-2 py-0.5 rounded-full z-20">
                      Popular
                    </Badge>
                  )}
                  <div className="absolute bottom-3 left-3 right-3 text-white z-20">
                    <h3 className="font-bold text-base leading-snug line-clamp-1">
                      {pkg.name}
                    </h3>
                    <p className="text-[11px] text-white/85 flex items-center gap-1 mt-0.5">
                      <MapPin className="h-3 w-3 shrink-0 text-[#E5F76D]" />
                      <span className="truncate">
                        {pkg.starting_location} → {primaryDest}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-2.5">
                    <p className="text-xs font-medium text-foreground/85 leading-relaxed line-clamp-2">
                      {routeText}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1 bg-muted/60 px-2 py-0.5 rounded-md font-medium">
                        <Navigation className="h-3 w-3 text-[#005445] dark:text-[#E5F76D]" />
                        {distKm > 0 ? `~${distKm} km` : "Custom route"}
                      </span>
                      <span className="inline-flex items-center gap-1 bg-muted/60 px-2 py-0.5 rounded-md font-medium">
                        <Calendar className="h-3 w-3 text-[#005445] dark:text-[#E5F76D]" />
                        {durationLabel}
                      </span>
                      <span className="inline-flex items-center gap-1 bg-muted/60 px-2 py-0.5 rounded-md font-medium">
                        <Car className="h-3 w-3 text-[#005445] dark:text-[#E5F76D]" />
                        {PACKAGE_VEHICLES.map((v) => v.modelName).join(" · ")}
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-border/70 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-end gap-1">
                        <span className="text-[8px] sm:text-[9px] font-medium leading-[1.05] text-muted-foreground shrink-0 pb-[2px]">
                          Starting
                          <br />
                          from
                        </span>
                        <span className="text-[22px] sm:text-[24px] font-black leading-none tracking-tight text-[#005445] dark:text-[#E5F76D]">
                          ₹{startingFare.toLocaleString("en-IN")}
                        </span>
                      </div>
                    </div>
                    <Link to={`/cab-packages/${pkg.slug}`} className="shrink-0">
                      <div className="inline-flex items-center justify-center gap-1 bg-[#005445]/10 hover:bg-[#005445]/20 dark:bg-white/20 dark:hover:bg-white/30 rounded-lg px-3 py-1.5 text-[#005445] dark:text-white text-[11px] sm:text-xs font-medium transition-colors shrink-0">
                        <span>View Package</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </div>
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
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
