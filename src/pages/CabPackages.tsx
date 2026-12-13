import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Calendar,
  Car,
  ChevronRight,
  Compass,
  Filter,
  MapPin,
  Navigation,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Marquee from "@/components/Marquee";
import SEOHead from "@/components/SEOHead";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CabItineraryPackage,
  CabPackageCategory,
  CabPackageFareComponent,
  DEFAULT_FARE_COMPONENTS,
  PACKAGE_VEHICLES,
  calculateCabPackageFare,
} from "@/lib/cabPackageEstimator";
import {
  CAB_PACKAGES_UPDATED_EVENT,
  fetchCabPackageCatalog,
} from "@/lib/cabPackageStorage";
import fallbackImg from "@/assets/destinations/bangalore.jpg";
import CabPackageCard from "@/components/CabPackageCard";

const NEARBY_PILLS = [
  "Nandi Hills",
  "Skandagiri",
  "Savandurga",
  "Shivagange",
  "Lepakshi",
  "Anthargange",
  "Ramanagara",
  "Hogenakkal",
];

const OUTSTATION_PILLS = [
  "Mysuru",
  "Coorg",
  "Ooty",
  "Chikmagalur",
  "Wayanad",
  "Yercaud",
  "Kodaikanal",
  "Gokarna",
];

const CATEGORY_META: Record<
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
    badgeClass: "bg-[#005445] text-white border-0",
    subtitle: "Classic multi-day hill stations, beaches & heritage towns",
  },
  multi_destination: {
    label: "Multi-Destination",
    badgeClass: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30",
    subtitle: "Curated South India road-trip circuits & experiences",
  },
};

export default function CabPackages() {
  const [packages, setPackages] = useState<CabItineraryPackage[]>([]);
  const [fareComponents, setFareComponents] = useState<CabPackageFareComponent[]>(
    DEFAULT_FARE_COMPONENTS
  );
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | CabPackageCategory>("all");
  const [durationFilter, setDurationFilter] = useState<"all" | "1" | "2" | "3plus">("all");
  const [destTypeFilter, setDestTypeFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"popularity" | "distance_asc" | "fare_asc">("popularity");
  const [travellers, setTravellers] = useState<number>(4);

  useEffect(() => {
    let active = true;
    const load = () => {
      fetchCabPackageCatalog(false)
        .then((res) => {
          if (!active) return;
          setPackages(res.packages);
          setFareComponents(res.fareComponents);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    load();
    window.addEventListener(CAB_PACKAGES_UPDATED_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(CAB_PACKAGES_UPDATED_EVENT, load);
    };
  }, []);

  const destinationCategories = useMemo(() => {
    const set = new Set<string>();
    for (const p of packages) {
      for (const s of p.stops) {
        if (s.destination?.category) set.add(s.destination.category);
      }
    }
    return Array.from(set).sort();
  }, [packages]);

  // Unique covered places for the staggered hero mosaic
  const heroPlaceTiles = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ id: string; name: string; city: string; imageUrl: string }> = [];
    for (const p of packages) {
      for (const s of p.stops) {
        const d = s.destination;
        if (!d?.name) continue;
        const key = d.name.trim().toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({
          id: d.id || `${p.id}-${key}`,
          name: d.name,
          city: d.city || "",
          imageUrl: d.image_url || p.image_url || fallbackImg,
        });
      }
    }
    return list;
  }, [packages]);

  const enrichedPackages = useMemo(() => {
    return packages.map((pkg) => {
      const distKm = Number(pkg.approx_distance_km || 0);
      const breakdown = calculateCabPackageFare({
        totalDistanceKm: distKm,
        days: pkg.duration_days,
        nights: pkg.duration_nights,
        travellers,
        vehicleCategory: "Sedan",
        fareComponents,
      });
      const stopNames = pkg.stops
        .map((s) => s.destination?.name)
        .filter((x): x is string => Boolean(x));
      const routeText = [pkg.starting_location, ...stopNames, pkg.starting_location].join(" → ");
      const primaryDest = stopNames[stopNames.length - 1] || pkg.name;
      return {
        pkg,
        distKm,
        breakdown,
        stopNames,
        routeText,
        primaryDest,
      };
    });
  }, [packages, fareComponents, travellers]);

  const filteredPackages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = enrichedPackages.filter(({ pkg, stopNames }) => {
      if (categoryFilter !== "all" && pkg.category !== categoryFilter) return false;
      if (durationFilter === "1" && pkg.duration_days !== 1) return false;
      if (durationFilter === "2" && pkg.duration_days !== 2) return false;
      if (durationFilter === "3plus" && pkg.duration_days < 3) return false;
      if (destTypeFilter !== "all") {
        const hasCat = pkg.stops.some((s) => s.destination?.category === destTypeFilter);
        if (!hasCat) return false;
      }
      if (q) {
        const hay = [
          pkg.name,
          pkg.starting_location,
          pkg.description,
          CATEGORY_META[pkg.category].label,
          ...stopNames,
          ...pkg.stops.map((s) => s.destination?.city || ""),
          ...pkg.stops.map((s) => s.destination?.category || ""),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "distance_asc") return a.distKm - b.distKm;
      if (sortBy === "fare_asc") {
        return (a.breakdown?.totalFare ?? 999999) - (b.breakdown?.totalFare ?? 999999);
      }
      // Popularity: featured first, nearby first, then display_order
      if (a.pkg.is_featured !== b.pkg.is_featured) return a.pkg.is_featured ? -1 : 1;
      return a.pkg.display_order - b.pkg.display_order;
    });
  }, [enrichedPackages, searchQuery, categoryFilter, durationFilter, destTypeFilter, sortBy]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    categoryFilter !== "all" ||
    durationFilter !== "all" ||
    destTypeFilter !== "all";

  const renderCard = (item: (typeof enrichedPackages)[number]) => {
    const { pkg, distKm, breakdown } = item;
    return (
      <CabPackageCard
        key={pkg.id}
        pkg={pkg}
        distKm={distKm}
        breakdown={breakdown}
        perPersonLabel={`₹${breakdown.perPersonFare.toLocaleString("en-IN")}/pax`}
      />
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SEOHead
        title="Explore Cab Packages & South India Itinerary Estimator | Xplorwing"
        description="Discover 30+ curated South India cab itineraries from Bengaluru. Customize stops, compare Sedan, SUV & Innova fares with Ola Maps road distances, and book instantly."
        url="/cab-packages"
      />
      <Marquee />
      <Header />

      {/* Full-Bleed Flowing Covered-Places Mosaic Hero + Search Overlay */}
      <section className="relative overflow-hidden bg-[#002921] text-white pt-8 pb-10 px-4 sm:px-6">
        <style>{`
          @keyframes cabHeroFlowLtr {
            0% { transform: translate3d(-50%, 0, 0); }
            100% { transform: translate3d(0%, 0, 0); }
          }
          @keyframes cabHeroFlowRtl {
            0% { transform: translate3d(0%, 0, 0); }
            100% { transform: translate3d(-50%, 0, 0); }
          }
        `}</style>

        {/* Full-Bleed Seamless Alternating Left/Right Flowing Mosaic (covers 100% of hero background) */}
        {heroPlaceTiles.length > 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 overflow-hidden flex flex-col gap-1"
          >
            {[0, 1, 2, 3].map((rowIdx) => {
              const rowTiles = heroPlaceTiles.filter((_, i) => i % 4 === rowIdx);
              const baseTiles = rowTiles.length > 0 ? rowTiles : heroPlaceTiles;
              // Ensure each half-track is wider than any desktop viewport so -50% <-> 0% wraps seamlessly
              const minTilesPerTrack = Math.max(12, baseTiles.length);
              const trackTiles: typeof baseTiles = [];
              while (trackTiles.length < minTilesPerTrack) {
                trackTiles.push(...baseTiles);
              }
              const widths = [
                "w-28 sm:w-36",
                "w-40 sm:w-52",
                "w-24 sm:w-32",
                "w-36 sm:w-44",
                "w-32 sm:w-40",
              ];
              const durations = [160, 185, 170, 195];
              const animName = rowIdx % 2 === 0 ? "cabHeroFlowLtr" : "cabHeroFlowRtl";

              const optimizeTileSrc = (url: string) => {
                if (url.includes("images.unsplash.com")) {
                  try {
                    const u = new URL(url);
                    u.searchParams.set("auto", "format");
                    u.searchParams.set("fit", "crop");
                    u.searchParams.set("w", "360");
                    u.searchParams.set("q", "65");
                    return u.toString();
                  } catch {
                    return url;
                  }
                }
                return url;
              };

              return (
                <div key={`mosaic-row-${rowIdx}`} className="flex-1 min-h-0 overflow-hidden">
                  <div
                    className="flex h-full w-max will-change-transform"
                    style={{
                      animation: `${animName} ${durations[rowIdx]}s linear infinite`,
                    }}
                  >
                    {[0, 1].map((dup) => (
                      <div
                        key={`r${rowIdx}-track-${dup}`}
                        className="flex h-full gap-1 pr-1 shrink-0"
                      >
                        {trackTiles.map((place, idx) => (
                          <div
                            key={`r${rowIdx}-d${dup}-${place.id}-${idx}`}
                            className={`h-full shrink-0 overflow-hidden bg-[#003b30]/40 ${widths[(idx + rowIdx * 2) % widths.length]}`}
                          >
                            <img
                              src={optimizeTileSrc(place.imageUrl)}
                              alt=""
                              loading={idx < 8 ? "eager" : "lazy"}
                              decoding="async"
                              onError={(e) => {
                                const img = e.currentTarget;
                                if (img.src !== fallbackImg) img.src = fallbackImg;
                              }}
                              className="w-full h-full object-cover object-center"
                            />
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Balanced 42–50% Scrim Over Flowing Mosaic for Stronger Photo Visibility */}
        <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-b from-[#00241d]/50 via-[#003b30]/42 to-[#00241d]/55" />

        {/* Foreground Content Overlay */}
        <div className="relative z-20 max-w-6xl mx-auto space-y-6">
          <div className="text-center max-w-3xl mx-auto space-y-2.5">
            <Badge className="bg-[#E5F76D] text-[#005445] border-0 font-bold text-[11px] px-3 py-1 rounded-full shadow-md">
              <Sparkles className="h-3.5 w-3.5 mr-1 inline" />
              Itinerary-Based Cab Package Estimator
            </Badge>
            <h1 className="font-['Public_Sans','Plus_Jakarta_Sans',sans-serif] text-2xl sm:text-4xl font-extrabold tracking-tight drop-shadow-md">
              Explore Cab Packages &amp; Plan Your Journey
            </h1>
            <p className="text-xs sm:text-sm text-white/90 max-w-2xl mx-auto leading-relaxed drop-shadow-sm">
              Curated South India road trips from Bengaluru with live Ola Maps distances, custom stops, and transparent round-trip fares.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/35 border border-white/20 backdrop-blur-sm text-white">
                <Compass className="h-3.5 w-3.5 text-[#E5F76D]" />
                {packages.length || 30}+ Curated Circuits
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/35 border border-white/20 backdrop-blur-sm text-white">
                <MapPin className="h-3.5 w-3.5 text-[#E5F76D]" />
                {heroPlaceTiles.length || 100}+ Covered Places
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/35 border border-white/20 backdrop-blur-sm text-white">
                <Navigation className="h-3.5 w-3.5 text-[#E5F76D]" />
                Live Ola Maps Routing
              </span>
            </div>
          </div>

          {/* Search & Filters Card */}
          <div className="rounded-2xl bg-card text-foreground p-4 sm:p-5 shadow-2xl border border-border/60 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <div className="md:col-span-4 relative">
                <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search destination, package, city, or category..."
                  className="pl-9 h-10 text-xs sm:text-sm rounded-xl"
                />
              </div>

              <div className="md:col-span-2">
                <Select
                  value={categoryFilter}
                  onValueChange={(v) => setCategoryFilter(v as typeof categoryFilter)}
                >
                  <SelectTrigger className="h-10 text-xs rounded-xl">
                    <Filter className="h-3.5 w-3.5 mr-1 text-muted-foreground shrink-0" />
                    <SelectValue placeholder="Category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Categories</SelectItem>
                    <SelectItem value="nearby_100km">Nearby (≤100 KM)</SelectItem>
                    <SelectItem value="popular_outstation">Popular Outstation</SelectItem>
                    <SelectItem value="multi_destination">Multi-Destination</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="md:col-span-2">
                <Select
                  value={durationFilter}
                  onValueChange={(v) => setDurationFilter(v as typeof durationFilter)}
                >
                  <SelectTrigger className="h-10 text-xs rounded-xl">
                    <SelectValue placeholder="Duration" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Any Duration</SelectItem>
                    <SelectItem value="1">1 Day Trip</SelectItem>
                    <SelectItem value="2">2 Days (2D/1N)</SelectItem>
                    <SelectItem value="3plus">3+ Days</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="md:col-span-2">
                <Select value={destTypeFilter} onValueChange={setDestTypeFilter}>
                  <SelectTrigger className="h-10 text-xs rounded-xl">
                    <SelectValue placeholder="Destination Type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    {destinationCategories.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="md:col-span-2">
                <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
                  <SelectTrigger className="h-10 text-xs rounded-xl">
                    <SelectValue placeholder="Sort by" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="popularity">Sort: Popularity</SelectItem>
                    <SelectItem value="distance_asc">Shortest Distance</SelectItem>
                    <SelectItem value="fare_asc">Lowest Est. Fare</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-muted-foreground font-medium">
                  <Users className="h-3.5 w-3.5 text-[#005445] dark:text-[#E5F76D]" />
                  Travellers for per-person estimate:
                </span>
                <div className="inline-flex items-center border rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setTravellers((t) => Math.max(1, t - 1))}
                    className="px-2 py-0.5 hover:bg-muted font-bold"
                  >
                    -
                  </button>
                  <span className="px-2.5 py-0.5 font-bold">{travellers}</span>
                  <button
                    type="button"
                    onClick={() => setTravellers((t) => Math.min(20, t + 1))}
                    className="px-2 py-0.5 hover:bg-muted font-bold"
                  >
                    +
                  </button>
                </div>
              </div>

              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearchQuery("");
                    setCategoryFilter("all");
                    setDurationFilter("all");
                    setDestTypeFilter("all");
                  }}
                  className="h-7 text-xs text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5 mr-1" />
                  Clear filters
                </Button>
              )}
            </div>
          </div>

          {/* Popular Destination Pills (Nearby first, then Outstation) */}
          <div className="space-y-2.5">
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#E5F76D]">
                Nearby &amp; One-Day Trips
              </p>
              <div className="flex items-center gap-2 overflow-x-auto pb-1 hide-scrollbar">
                {NEARBY_PILLS.map((pill) => {
                  const active = searchQuery.toLowerCase() === pill.toLowerCase();
                  return (
                    <button
                      key={pill}
                      type="button"
                      onClick={() => setSearchQuery(active ? "" : pill)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all border shrink-0 ${
                        active
                          ? "bg-[#E5F76D] text-[#005445] border-[#E5F76D] shadow-sm"
                          : "bg-white/10 text-white border-white/20 hover:bg-white/20"
                      }`}
                    >
                      {pill}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-white/75">
                Popular Outstation
              </p>
              <div className="flex items-center gap-2 overflow-x-auto pb-1 hide-scrollbar">
                {OUTSTATION_PILLS.map((pill) => {
                  const active = searchQuery.toLowerCase() === pill.toLowerCase();
                  return (
                    <button
                      key={pill}
                      type="button"
                      onClick={() => setSearchQuery(active ? "" : pill)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all border shrink-0 ${
                        active
                          ? "bg-[#E5F76D] text-[#005445] border-[#E5F76D] shadow-sm"
                          : "bg-white/10 text-white border-white/20 hover:bg-white/20"
                      }`}
                    >
                      {pill}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Packages Listing */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10">
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-80 rounded-2xl bg-muted animate-pulse" />
            ))}
          </div>
        ) : filteredPackages.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center space-y-3">
            <Compass className="h-8 w-8 mx-auto text-muted-foreground" />
            <h2 className="font-bold text-lg">No matching itineraries found</h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Try clearing your search filters or pick a popular destination pill above.
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSearchQuery("");
                setCategoryFilter("all");
                setDurationFilter("all");
                setDestTypeFilter("all");
              }}
            >
              Show All {packages.length} Packages
            </Button>
          </div>
        ) : hasActiveFilters || sortBy !== "popularity" ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg sm:text-xl font-bold">
                Matching Itineraries ({filteredPackages.length})
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredPackages.map(renderCard)}
            </div>
          </div>
        ) : (
          // Default grouped view prioritizing Nearby <= 100 KM first
          (["nearby_100km", "popular_outstation", "multi_destination"] as CabPackageCategory[]).map(
            (cat) => {
              const items = filteredPackages.filter((x) => x.pkg.category === cat);
              if (items.length === 0) return null;
              const meta = CATEGORY_META[cat];
              return (
                <section key={cat} className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-border/70 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                          {cat === "nearby_100km"
                            ? "Local & Nearby Getaways (Within 100 KM)"
                            : cat === "popular_outstation"
                            ? "Popular Outstation Packages"
                            : "Multi-Destination & Experience Circuits"}
                        </h2>
                        <Badge variant="outline" className="text-xs font-bold">
                          {items.length}
                        </Badge>
                      </div>
                      <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                        {meta.subtitle}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {items.map(renderCard)}
                  </div>
                </section>
              );
            }
          )
        )}
      </main>

      <Footer />
    </div>
  );
}
