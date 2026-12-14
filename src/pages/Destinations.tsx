import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Marquee from "@/components/Marquee";
import BackButton from "@/components/BackButton";
import DestinationCard from "@/components/DestinationCard";
import { motion } from "framer-motion";
import { useState, useEffect, useMemo } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { resolveDestinationImage, useDestinationImages } from "@/lib/destinationImagesConfig";

// Destination images - existing
import goaImg from "@/assets/destinations/goa.jpg";
import manaliImg from "@/assets/destinations/manali.jpg";
import jaipurImg from "@/assets/destinations/jaipur.jpg";
import udaipurImg from "@/assets/destinations/udaipur.jpg";
import munnarImg from "@/assets/destinations/munnar.jpg";
import rishikeshImg from "@/assets/destinations/rishikesh.jpg";

// New destination images
import jodhpurImg from "@/assets/destinations/jodhpur.jpg";
import jaisalmerImg from "@/assets/destinations/jaisalmer.jpg";
import pushkarImg from "@/assets/destinations/pushkar.jpg";
import shimlaImg from "@/assets/destinations/shimla.jpg";
import dharamshalaImg from "@/assets/destinations/dharamshala.jpg";
import kasolImg from "@/assets/destinations/kasol.jpg";
import spitiImg from "@/assets/destinations/spiti.jpg";
import alleppeyImg from "@/assets/destinations/alleppey.jpg";
import wayanadImg from "@/assets/destinations/wayanad.jpg";
import kochiImg from "@/assets/destinations/kochi.jpg";
import mussoorieImg from "@/assets/destinations/mussoorie.jpg";
import nainitalImg from "@/assets/destinations/nainital.jpg";
import auliImg from "@/assets/destinations/auli.jpg";
import coorgImg from "@/assets/destinations/coorg.jpg";
import bangaloreImg from "@/assets/destinations/bangalore.jpg";
import hampiImg from "@/assets/destinations/hampi.jpg";
import gokarnaImg from "@/assets/destinations/gokarna.jpg";
import srinagarImg from "@/assets/destinations/srinagar.jpg";
import gulmargImg from "@/assets/destinations/gulmarg.jpg";
import pahalgamImg from "@/assets/destinations/pahalgam.jpg";
import ootyImg from "@/assets/destinations/ooty.jpg";
import kodaikanalImg from "@/assets/destinations/kodaikanal.jpg";
import pondicherryImg from "@/assets/destinations/pondicherry.jpg";
import shillongImg from "@/assets/destinations/shillong.jpg";
import cherrapunjiImg from "@/assets/destinations/cherrapunji.jpg";
import lonavalaImg from "@/assets/destinations/lonavala.jpg";
import mahabaleshwarImg from "@/assets/destinations/mahabaleshwar.jpg";
import gangtokImg from "@/assets/destinations/gangtok.jpg";
import pellingImg from "@/assets/destinations/pelling.jpg";
import lehImg from "@/assets/destinations/leh.jpg";
import nubraImg from "@/assets/destinations/nubra.jpg";
// Telangana
import hyderabadImg from "@/assets/destinations/hyderabad.jpg";
import warangalImg from "@/assets/destinations/warangal.jpg";
// Andhra Pradesh
import visakhapatnamImg from "@/assets/destinations/visakhapatnam.jpg";
import tirupatiImg from "@/assets/destinations/tirupati.jpg";
import arakuImg from "@/assets/destinations/araku.jpg";
import nagarjunasagarImg from "@/assets/destinations/nagarjunasagar.jpg";

const allDestinations = [
  // Goa
  { image: goaImg, title: "North Goa", subtitle: "Beaches & nightlife", rating: 4.8, priceRange: "Starting ₹1,500/night", state: "Goa", link: "/stays" },
  { image: goaImg, title: "South Goa", subtitle: "Serene beaches & heritage", rating: 4.7, priceRange: "Starting ₹1,800/night", state: "Goa", link: "/stays" },
  // Rajasthan
  { image: jaipurImg, title: "Jaipur", subtitle: "The Pink City", rating: 4.9, priceRange: "Starting ₹1,000/night", state: "Rajasthan", link: "/stays" },
  { image: udaipurImg, title: "Udaipur", subtitle: "City of Lakes", rating: 4.8, priceRange: "Starting ₹1,800/night", state: "Rajasthan", link: "/stays" },
  { image: jodhpurImg, title: "Jodhpur", subtitle: "The Blue City", rating: 4.7, priceRange: "Starting ₹900/night", state: "Rajasthan", link: "/stays" },
  { image: jaisalmerImg, title: "Jaisalmer", subtitle: "The Golden City", rating: 4.6, priceRange: "Starting ₹1,200/night", state: "Rajasthan", link: "/stays" },
  { image: pushkarImg, title: "Pushkar", subtitle: "Sacred lake town", rating: 4.5, priceRange: "Starting ₹800/night", state: "Rajasthan", link: "/stays" },
  // Himachal Pradesh
  { image: manaliImg, title: "Manali", subtitle: "Mountain paradise", rating: 4.7, priceRange: "Starting ₹1,200/night", state: "Himachal Pradesh", link: "/stays" },
  { image: shimlaImg, title: "Shimla", subtitle: "Queen of Hills", rating: 4.6, priceRange: "Starting ₹1,100/night", state: "Himachal Pradesh", link: "/stays" },
  { image: dharamshalaImg, title: "Dharamshala", subtitle: "Home of Dalai Lama", rating: 4.7, priceRange: "Starting ₹900/night", state: "Himachal Pradesh", link: "/stays" },
  { image: kasolImg, title: "Kasol", subtitle: "Mini Israel of India", rating: 4.5, priceRange: "Starting ₹800/night", state: "Himachal Pradesh", link: "/stays" },
  { image: spitiImg, title: "Spiti Valley", subtitle: "Cold desert wonderland", rating: 4.9, priceRange: "Starting ₹1,500/night", state: "Himachal Pradesh", link: "/stays" },
  // Kerala
  { image: munnarImg, title: "Munnar", subtitle: "Tea gardens & mist", rating: 4.6, priceRange: "Starting ₹900/night", state: "Kerala", link: "/stays" },
  { image: alleppeyImg, title: "Alleppey", subtitle: "Backwater houseboat capital", rating: 4.8, priceRange: "Starting ₹2,000/night", state: "Kerala", link: "/stays" },
  { image: wayanadImg, title: "Wayanad", subtitle: "Lush green wilderness", rating: 4.5, priceRange: "Starting ₹1,200/night", state: "Kerala", link: "/stays" },
  { image: kochiImg, title: "Kochi", subtitle: "Historic port city", rating: 4.4, priceRange: "Starting ₹800/night", state: "Kerala", link: "/stays" },
  // Uttarakhand
  { image: rishikeshImg, title: "Rishikesh", subtitle: "Yoga capital of the world", rating: 4.7, priceRange: "Starting ₹800/night", state: "Uttarakhand", link: "/stays" },
  { image: mussoorieImg, title: "Mussoorie", subtitle: "Queen of the Hills", rating: 4.5, priceRange: "Starting ₹1,000/night", state: "Uttarakhand", link: "/stays" },
  { image: nainitalImg, title: "Nainital", subtitle: "Lake district of India", rating: 4.6, priceRange: "Starting ₹900/night", state: "Uttarakhand", link: "/stays" },
  { image: auliImg, title: "Auli", subtitle: "Skiing paradise", rating: 4.7, priceRange: "Starting ₹1,500/night", state: "Uttarakhand", link: "/stays" },
  // Karnataka
  { image: bangaloreImg, title: "Bangalore", subtitle: "Garden City & Silicon Valley", rating: 4.8, priceRange: "Starting ₹1,200/night", state: "Karnataka", link: "/stays" },
  { image: coorgImg, title: "Coorg", subtitle: "Scotland of India", rating: 4.7, priceRange: "Starting ₹1,300/night", state: "Karnataka", link: "/stays" },
  { image: hampiImg, title: "Hampi", subtitle: "Ancient ruins & boulders", rating: 4.6, priceRange: "Starting ₹600/night", state: "Karnataka", link: "/stays" },
  { image: gokarnaImg, title: "Gokarna", subtitle: "Pristine beaches & temples", rating: 4.5, priceRange: "Starting ₹800/night", state: "Karnataka", link: "/stays" },
  // Jammu & Kashmir
  { image: srinagarImg, title: "Srinagar", subtitle: "Paradise on Earth", rating: 4.9, priceRange: "Starting ₹2,000/night", state: "Jammu & Kashmir", link: "/stays" },
  { image: gulmargImg, title: "Gulmarg", subtitle: "Meadow of flowers", rating: 4.8, priceRange: "Starting ₹2,500/night", state: "Jammu & Kashmir", link: "/stays" },
  { image: pahalgamImg, title: "Pahalgam", subtitle: "Valley of shepherds", rating: 4.7, priceRange: "Starting ₹1,800/night", state: "Jammu & Kashmir", link: "/stays" },
  // Tamil Nadu
  { image: ootyImg, title: "Ooty", subtitle: "Queen of Nilgiris", rating: 4.5, priceRange: "Starting ₹1,000/night", state: "Tamil Nadu", link: "/stays" },
  { image: kodaikanalImg, title: "Kodaikanal", subtitle: "Princess of hill stations", rating: 4.6, priceRange: "Starting ₹1,100/night", state: "Tamil Nadu", link: "/stays" },
  { image: pondicherryImg, title: "Pondicherry", subtitle: "French colonial charm", rating: 4.7, priceRange: "Starting ₹1,200/night", state: "Tamil Nadu", link: "/stays" },
  // Meghalaya
  { image: shillongImg, title: "Shillong", subtitle: "Scotland of the East", rating: 4.6, priceRange: "Starting ₹1,000/night", state: "Meghalaya", link: "/stays" },
  { image: cherrapunjiImg, title: "Cherrapunji", subtitle: "Wettest place on Earth", rating: 4.7, priceRange: "Starting ₹1,200/night", state: "Meghalaya", link: "/stays" },
  // Maharashtra
  { image: lonavalaImg, title: "Lonavala", subtitle: "Misty hills & chikkis", rating: 4.3, priceRange: "Starting ₹1,200/night", state: "Maharashtra", link: "/stays" },
  { image: mahabaleshwarImg, title: "Mahabaleshwar", subtitle: "Strawberry country", rating: 4.5, priceRange: "Starting ₹1,000/night", state: "Maharashtra", link: "/stays" },
  // Sikkim
  { image: gangtokImg, title: "Gangtok", subtitle: "Gateway to the Himalayas", rating: 4.7, priceRange: "Starting ₹1,300/night", state: "Sikkim", link: "/stays" },
  { image: pellingImg, title: "Pelling", subtitle: "Kanchenjunga views", rating: 4.6, priceRange: "Starting ₹1,100/night", state: "Sikkim", link: "/stays" },
  // Ladakh
  { image: lehImg, title: "Leh", subtitle: "Land of high passes", rating: 4.9, priceRange: "Starting ₹2,000/night", state: "Ladakh", link: "/stays" },
  { image: nubraImg, title: "Nubra Valley", subtitle: "Desert in the mountains", rating: 4.8, priceRange: "Starting ₹2,500/night", state: "Ladakh", link: "/stays" },
  // Telangana
  { image: hyderabadImg, title: "Hyderabad", subtitle: "City of Pearls & Biryani", rating: 4.8, priceRange: "Starting ₹1,200/night", state: "Telangana", link: "/stays" },
  { image: warangalImg, title: "Warangal", subtitle: "Kakatiya heritage city", rating: 4.4, priceRange: "Starting ₹800/night", state: "Telangana", link: "/stays" },
  // Andhra Pradesh
  { image: visakhapatnamImg, title: "Visakhapatnam", subtitle: "City of Destiny", rating: 4.6, priceRange: "Starting ₹1,100/night", state: "Andhra Pradesh", link: "/stays" },
  { image: tirupatiImg, title: "Tirupati", subtitle: "Sacred temple town", rating: 4.7, priceRange: "Starting ₹900/night", state: "Andhra Pradesh", link: "/stays" },
  { image: arakuImg, title: "Araku Valley", subtitle: "Coffee plantations & tribal culture", rating: 4.5, priceRange: "Starting ₹1,000/night", state: "Andhra Pradesh", link: "/stays" },
  { image: nagarjunasagarImg, title: "Nagarjuna Sagar", subtitle: "Massive dam & Buddhist ruins", rating: 4.3, priceRange: "Starting ₹700/night", state: "Andhra Pradesh", link: "/stays" },
];

const states = [...new Set(allDestinations.map((d) => d.state))].sort();

const Destinations = ({ showAllUnfiltered = false }: { showAllUnfiltered?: boolean }) => {
  const destinationImages = useDestinationImages();
  const [selectedState, setSelectedState] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [dbStats, setDbStats] = useState<Record<string, { count: number; minPrice: number }>>({});
  const [extraDestinations, setExtraDestinations] = useState<
    { image: string; title: string; subtitle: string; rating: number; priceRange: string; state: string; link: string; liveCount: number }[]
  >([]);

  useEffect(() => {
    const loadLiveStats = async () => {
      setLoading(true);
      try {
        const [staysRes, hotelsRes, resortsRes, carsRes, bikesRes, expRes, pkgRes] = await Promise.all([
          supabase.from("stays").select("location, price_per_night, images").eq("availability_status", true).eq("marketplace_visible", true).eq("approval_status", "approved"),
          supabase.from("hotels").select("location, price_per_night, images").eq("availability_status", true).eq("marketplace_visible", true).eq("approval_status", "approved"),
          supabase.from("resorts").select("location, price_per_night, images").eq("availability_status", true).eq("marketplace_visible", true).eq("approval_status", "approved"),
          supabase.from("cars").select("location, price_per_day, images").eq("availability_status", true).eq("marketplace_visible", true).eq("approval_status", "approved"),
          supabase.from("bikes").select("location, price_per_day, images").eq("availability_status", true).eq("marketplace_visible", true).eq("approval_status", "approved"),
          supabase.from("experiences").select("location, price_per_person, images").eq("availability_status", true).eq("marketplace_visible", true).eq("approval_status", "approved"),
          supabase.from("tour_packages").select("destination, name, adult_price, cover_image").eq("status", "published"),
        ]);

        const entries: { loc: string; destName?: string; price: number; image?: string }[] = [];
        (staysRes.data || []).forEach((r: any) => entries.push({ loc: r.location || "", destName: (r.location || "").trim(), price: Number(r.price_per_night || 0), image: r.images?.[0] }));
        (hotelsRes.data || []).forEach((r: any) => entries.push({ loc: r.location || "", destName: (r.location || "").trim(), price: Number(r.price_per_night || 0), image: r.images?.[0] }));
        (resortsRes.data || []).forEach((r: any) => entries.push({ loc: r.location || "", destName: (r.location || "").trim(), price: Number(r.price_per_night || 0), image: r.images?.[0] }));
        (carsRes.data || []).forEach((r: any) => entries.push({ loc: r.location || "", destName: (r.location || "").trim(), price: Number(r.price_per_day || 0), image: r.images?.[0] }));
        (bikesRes.data || []).forEach((r: any) => entries.push({ loc: r.location || "", destName: (r.location || "").trim(), price: Number(r.price_per_day || 0), image: r.images?.[0] }));
        (expRes.data || []).forEach((r: any) => entries.push({ loc: r.location || "", destName: (r.location || "").trim(), price: Number(r.price_per_person || 0), image: r.images?.[0] }));
        (pkgRes.data || []).forEach((r: any) =>
          entries.push({
            loc: `${r.destination || ""} ${r.name || ""}`,
            destName: (r.destination || "").trim(),
            price: Number(r.adult_price || 0),
            image: r.cover_image || undefined,
          })
        );

        const nextStats: Record<string, { count: number; minPrice: number }> = {};
        allDestinations.forEach((d) => {
          const needle = d.title.toLowerCase();
          const matched = entries.filter((e) => e.loc.toLowerCase().includes(needle));
          if (matched.length > 0) {
            const prices = matched.map((m) => m.price).filter((p) => p > 0);
            nextStats[d.title] = {
              count: matched.length,
              minPrice: prices.length > 0 ? Math.min(...prices) : 0,
            };
          }
        });
        setDbStats(nextStats);

        // Auto-include any active service destination (stays, hotels, resorts, cars, bikes, experiences, tour_packages) not already in allDestinations
        const knownTitles = allDestinations.map((d) => d.title.toLowerCase());
        const dynamicMap = new Map<string, { count: number; minPrice: number; image: string }>();
        entries.forEach((e) => {
          if (!e.destName) return;
          const cleanDest = e.destName.split(",")[0].trim();
          if (!cleanDest) return;
          const lower = cleanDest.toLowerCase();
          if (knownTitles.some((k) => lower.includes(k) || k.includes(lower))) return;
          const prev = dynamicMap.get(cleanDest);
          const minP = e.price > 0 ? (prev && prev.minPrice > 0 ? Math.min(prev.minPrice, e.price) : e.price) : prev?.minPrice || 0;
          const validImage = e.image && e.image.startsWith("http") ? e.image : undefined;
          dynamicMap.set(cleanDest, {
            count: (prev?.count || 0) + 1,
            minPrice: minP,
            image: prev?.image || validImage || bangaloreImg,
          });
        });

        setExtraDestinations(
          Array.from(dynamicMap.entries()).map(([title, info]) => ({
            image: info.image,
            title,
            subtitle: `${info.count} active service${info.count === 1 ? "" : "s"}`,
            rating: 0,
            priceRange: info.minPrice > 0 ? `From ₹${info.minPrice.toLocaleString("en-IN")} (${info.count})` : `${info.count} service${info.count === 1 ? "" : "s"}`,
            state: "India",
            link: "/experiences",
            liveCount: info.count,
          }))
        );
      } catch (err) {
        console.warn("Destinations: failed to load live stats", err);
      } finally {
        setLoading(false);
      }
    };
    loadLiveStats();
  }, []);

  const activeDestinations = useMemo(() => {
    const baseList = showAllUnfiltered
      ? allDestinations
      : allDestinations.filter((d) => (dbStats[d.title]?.count || 0) > 0);

    const knownActive = baseList.map((d) => {
      const stat = dbStats[d.title];
      const priceRange =
        stat && stat.count > 0
          ? stat.minPrice > 0
            ? `From ₹${stat.minPrice.toLocaleString("en-IN")} (${stat.count})`
            : `${stat.count} service${stat.count === 1 ? "" : "s"}`
          : d.priceRange;
      return {
        ...d,
        image: resolveDestinationImage(d.title, "", d.image, destinationImages) || d.image,
        liveCount: stat?.count || 0,
        priceRange,
      };
    });

    return [
      ...knownActive,
      ...extraDestinations.map((d) => ({
        ...d,
        image: resolveDestinationImage(d.title, "", d.image, destinationImages) || d.image,
      })),
    ].sort((a, b) => b.liveCount - a.liveCount);
  }, [dbStats, extraDestinations, destinationImages, showAllUnfiltered]);

  const activeStates = useMemo(
    () => [...new Set(activeDestinations.map((d) => d.state))].sort(),
    [activeDestinations]
  );

  const filtered = activeDestinations.filter((d) => {
    const matchesState = selectedState === "All" || d.state === selectedState;
    const matchesSearch =
      d.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.state.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesState && matchesSearch;
  });

  return (
    <div className="min-h-screen flex flex-col bg-slate-50/50">
      <Marquee />
      <Header />
      <BackButton />

      <main className="flex-grow container mx-auto px-4 py-8 md:py-16 max-w-7xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <h1 className="text-4xl md:text-5xl font-bold text-foreground mb-2">
            Explore Destinations
          </h1>
          <p className="text-muted-foreground text-lg mb-8">
            Discover stunning tourist places across India
          </p>
        </motion.div>

        {/* Search + Filters */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="flex flex-col gap-4 mb-8"
        >
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search destinations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setSelectedState("All")}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-all duration-300 backdrop-blur-md border ${
                selectedState === "All"
                  ? "bg-gradient-to-r from-primary/80 to-primary/60 text-white border-primary/30 shadow-lg shadow-primary/20"
                  : "bg-muted/80 text-foreground border-border hover:bg-muted"
              }`}
            >
              All States
            </button>
            {activeStates.map((state) => (
              <button
                key={state}
                onClick={() => setSelectedState(state)}
                className={`px-4 py-2 rounded-full text-sm font-medium transition-all duration-300 backdrop-blur-md border ${
                  selectedState === state
                    ? "bg-gradient-to-r from-primary/80 to-primary/60 text-white border-primary/30 shadow-lg shadow-primary/20"
                    : "bg-muted/80 text-foreground border-border hover:bg-muted"
                }`}
              >
                {state}
              </button>
            ))}
          </div>
        </motion.div>
      </main>

      {/* Results */}
      <section className="container mx-auto px-4 pb-16">
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="aspect-[3/4] rounded-2xl bg-muted animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            <p className="text-sm text-muted-foreground mb-6">
              Showing {filtered.length} destination{filtered.length !== 1 ? "s" : ""}
              {selectedState !== "All" ? ` in ${selectedState}` : ""}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {filtered.map((dest, index) => (
                <DestinationCard
                  key={`${dest.title}-${dest.state}`}
                  image={dest.image}
                  title={dest.title}
                  subtitle={dest.subtitle}
                  rating={dest.rating}
                  priceRange={dest.priceRange}
                  link={dest.link}
                  delay={index * 0.03}
                />
              ))}
            </div>
            {filtered.length === 0 && (
              <div className="text-center py-20">
                <p className="text-muted-foreground text-lg">
                  {showAllUnfiltered
                    ? "No destinations match your search or filter."
                    : "No destinations with active services found right now."}
                </p>
              </div>
            )}
          </>
        )}
      </section>

      <Footer />
    </div>
  );
};

export default Destinations;
