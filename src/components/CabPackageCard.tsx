import { Link } from "react-router-dom";
import { Car, ChevronRight, MapPin, Navigation } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import CabPackageSplitCover from "@/components/CabPackageSplitCover";
import {
  type CabItineraryPackage,
  type CabPackageCategory,
  type CabPackageFareBreakdown,
  PACKAGE_VEHICLES,
  formatDurationLabel,
} from "@/lib/cabPackageEstimator";
import fallbackImg from "@/assets/destinations/bangalore.jpg";

export const CAB_PACKAGE_CATEGORY_META: Record<
  CabPackageCategory,
  { label: string; badgeClass: string; subtitle: string }
> = {
  nearby_100km: {
    label: "Nearby ≤100 KM",
    badgeClass: "bg-[#E5F76D] text-[#005445] border-0",
    subtitle: "Quick one-day sunrise & weekend getaways around Bengaluru",
  },
  popular_outstation: {
    label: "Popular Outstation",
    badgeClass: "bg-white/95 text-[#005445] border-0",
    subtitle: "Classic multi-day hill stations, beaches & heritage towns",
  },
  multi_destination: {
    label: "Multi-Destination",
    badgeClass: "bg-amber-400 text-zinc-950 border-0",
    subtitle: "Curated South India road-trip circuits & experiences",
  },
};

interface CabPackageCardProps {
  pkg: CabItineraryPackage;
  distKm: number;
  breakdown: CabPackageFareBreakdown;
  perPersonLabel?: string;
}

export default function CabPackageCard({
  pkg,
  distKm,
  breakdown,
  perPersonLabel,
}: CabPackageCardProps) {
  const meta =
    CAB_PACKAGE_CATEGORY_META[pkg.category] ||
    CAB_PACKAGE_CATEGORY_META.popular_outstation;
  const durationLabel =
    pkg.duration_label ||
    formatDurationLabel(pkg.duration_days, pkg.duration_nights);
  const baseVehicle = PACKAGE_VEHICLES[0];

  return (
    <Link to={`/cab-packages/${pkg.slug}`} className="block">
      <div className="relative w-full h-[225px] sm:h-[235px] rounded-2xl overflow-hidden shadow-md hover:shadow-xl hover:-translate-y-1.5 transition-all duration-300 dark:border dark:border-white/10 dark:ring-1 dark:ring-white/5 group bg-zinc-900">
        {/* Full-Bleed Split Destination Collage */}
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

        {/* Smooth Bottom Dark Scrim for Razor-Sharp Text Readability */}
        <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-black/85 via-black/35 to-black/10" />

        {/* Top Badges: Category + Popular left, Distance + Duration right */}
        <div className="absolute top-2.5 left-3 right-3 flex items-start justify-between gap-2 z-20">
          <div className="flex flex-col items-start gap-1 max-w-[58%]">
            <Badge
              className={`text-[10px] sm:text-[11px] font-bold px-2.5 py-0.5 rounded-full shadow-sm ${meta.badgeClass}`}
            >
              {meta.label}
            </Badge>
            {pkg.is_featured && (
              <Badge className="bg-black/65 text-[#E5F76D] border border-white/15 text-[9.5px] font-bold px-2 py-0.5 rounded-full backdrop-blur-sm">
                Popular
              </Badge>
            )}
          </div>

          <div className="flex flex-col items-end gap-1 shrink-0">
            {distKm > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-black/60 text-white text-[10px] sm:text-[11px] font-medium inline-flex items-center gap-1 backdrop-blur-xs">
                <Navigation className="h-2.5 w-2.5 shrink-0" />
                {distKm} km
              </span>
            )}
            <span className="px-2 py-0.5 rounded-full bg-black/60 text-white text-[10px] sm:text-[11px] font-medium shrink-0 backdrop-blur-xs">
              ⏱ {durationLabel}
            </span>
          </div>
        </div>

        {/* Bottom Overlay: Title, Origin/Vehicle Info, Starting From Price + Frosted View Package CTA */}
        <div className="absolute inset-x-3.5 bottom-3.5 flex items-end justify-between gap-2.5 z-20">
          <div className="text-white leading-tight min-w-0">
            <h3 className="font-bold text-sm sm:text-base text-white line-clamp-1 drop-shadow-sm">
              {pkg.name}
            </h3>
            <p className="text-[11px] text-white/85 flex items-center gap-1 mt-0.5 truncate">
              <MapPin className="h-3 w-3 shrink-0 text-[#E5F76D]" />
              <span className="truncate">From {pkg.starting_location}</span>
            </p>
            <p className="text-[10px] text-white/80 flex items-center gap-1 mt-0.5 truncate font-medium">
              <Car className="h-3 w-3 shrink-0 text-[#E5F76D]" />
              <span className="truncate">
                {baseVehicle.modelName} · For {baseVehicle.seats} people
                {perPersonLabel ? ` · ${perPersonLabel}` : ""}
              </span>
            </p>

            <div className="mt-2 flex items-end gap-1">
              <span className="text-[7.5px] sm:text-[9px] font-medium leading-[1.05] text-white/90 drop-shadow-sm shrink-0 pb-[2px] sm:pb-[3px]">
                Starting
                <br />
                from
              </span>
              <span className="text-[26px] sm:text-[30px] font-black leading-none tracking-tight text-[#E5F76D] drop-shadow-sm">
                ₹{breakdown.totalFare.toLocaleString("en-IN")}
              </span>
            </div>
          </div>

          <div className="inline-flex items-center justify-center gap-1 bg-white/25 rounded-lg px-3 py-1.5 text-white text-[11px] sm:text-xs font-medium group-hover:bg-white/35 transition-colors shrink-0">
            <span>View Package</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </div>
        </div>
      </div>
    </Link>
  );
}
