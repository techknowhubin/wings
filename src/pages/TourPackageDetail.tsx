import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Marquee from "@/components/Marquee";
import BackButton from "@/components/BackButton";
import { supabase } from "@/integrations/supabase/client";
import {
  MapPin,
  Clock,
  Users,
  ShieldCheck,
  Heart,
  Share2,
  Download,
  Images,
  ChevronLeft,
  ChevronRight,
  Star,
  MessageCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  DEFAULT_CAB_INCLUSIONS,
  DEFAULT_CANCELLATION_POLICY,
  DEFAULT_REFUND_POLICY,
  DEFAULT_TERMS_NOTES,
  DEFAULT_WHY_XPLORWING,
  getInclusionIcon,
} from "@/lib/package-helpers";
import {
  PackageCarryItem,
  PackageCustomVehicleItem,
  PackageDeparture,
  PackageFactItem,
  PackageFaqItem,
  PackageGroupDiscountTier,
  PackageHighlightItem,
  PackageInclusionItem,
  PackageItineraryDayFull,
  PackagePickupItem,
  PackageReview,
  PackageVariantItem,
} from "@/types/tour-packages";
import { BookingCard } from "@/components/package-detail/BookingCard";
import {
  EnquirySection,
  FaqsSection,
  HighlightsSection,
  InclusionsExclusionsSection,
  ItinerarySection,
  NavTabItem,
  OverviewSection,
  PickupsSection,
  PoliciesSection,
  RelatedPackagesSection,
  ReviewsSection,
  StickySectionNav,
  ThingsToCarrySection,
  TransportFleetSection,
  TripCaptainSection,
  UpcomingDeparturesStrip,
  WhyXplorwingSection,
  OffersSection,
  parseTripDaysCount,
  parseTripNightsCount,
} from "@/components/package-detail/PackageSections";
import { CountdownTimer } from "@/components/package-detail/CountdownTimer";
import {
  EXPERIENCE_URGENCY_UPDATED_EVENT,
  ExperienceUrgencyConfig,
  computeDisplaySeatUrgency,
  fetchExperienceUrgencyConfig,
  readCachedExperienceUrgencyConfig,
} from "@/lib/experienceUrgency";
import { computeCouponSaving, isCouponEligible, PublicCoupon } from "@/hooks/usePricing";
import { getDepartureCutoffMs, getServerNowMs, syncServerTimeOffset } from "@/lib/server-time";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function TourPackageDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isPreview = searchParams.get("preview") === "1";

  const [loading, setLoading] = useState(true);
  const [pkg, setPkg] = useState<any>(null);
  const [gallery, setGallery] = useState<string[]>([]);
  const [brochureUrl, setBrochureUrl] = useState<string>("");
  const [highlights, setHighlights] = useState<PackageHighlightItem[]>([]);
  const [facts, setFacts] = useState<PackageFactItem[]>([]);
  const [days, setDays] = useState<PackageItineraryDayFull[]>([]);
  const [inclusions, setInclusions] = useState<PackageInclusionItem[]>([]);
  const [variants, setVariants] = useState<PackageVariantItem[]>([]);
  const [departures, setDepartures] = useState<PackageDeparture[]>([]);
  const [customVehicles, setCustomVehicles] = useState<PackageCustomVehicleItem[]>([]);
  const [pickups, setPickups] = useState<PackagePickupItem[]>([]);
  const [carryItems, setCarryItems] = useState<PackageCarryItem[]>([]);
  const [faqs, setFaqs] = useState<PackageFaqItem[]>([]);
  const [reviews, setReviews] = useState<PackageReview[]>([]);
  const [relatedPackages, setRelatedPackages] = useState<any[]>([]);
  const [coupons, setCoupons] = useState<PublicCoupon[]>([]);
  const [groupTiers, setGroupTiers] = useState<PackageGroupDiscountTier[]>([]);
  const [externalCouponTrigger, setExternalCouponTrigger] = useState<{ code: string; ts: number } | null>(null);
  const [appliedCouponCode, setAppliedCouponCode] = useState<string>("");
  const [globalSettings, setGlobalSettings] = useState({
    cutoffDays: 2,
    cutoffTime: "23:59",
    urgencyThreshold: 5,
    fillingFastPercent: 70,
    wingCreditsEnabled: true,
    wingCreditsEarnPct: 5,
  });

  const [selectedDepartureId, setSelectedDepartureId] = useState<string>("");
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [wishlisted, setWishlisted] = useState(false);

  useEffect(() => {
    const loadAll = async () => {
      if (!id) return;
      setLoading(true);
      try {
        const isUuid = UUID_REGEX.test(id);
        let query = supabase.from("tour_packages").select("*");
        query = isUuid ? query.eq("id", id) : query.eq("slug", id);
        if (!isPreview) {
          query = query.eq("status", "published");
        }
        const { data: pkgRow, error } = await query.maybeSingle();

        if (error || !pkgRow) {
          setPkg(null);
          setLoading(false);
          return;
        }

        // Redirect UUID URL to configured clean slug URL if present
        if (isUuid && (pkgRow as any).slug) {
          navigate(`/experiences/${(pkgRow as any).slug}${isPreview ? "?preview=1" : ""}`, { replace: true });
        }

        const packageId = pkgRow.id;
        setPkg(pkgRow);

        const [
          galleryRes,
          docsRes,
          daysRes,
          highlightsRes,
          factsRes,
          inclusionsRes,
          variantsRes,
          departuresRes,
          vehiclesRes,
          pickupsRes,
          carryRes,
          faqsRes,
          reviewsRes,
          relatedRes,
          couponsRes,
          settingsRes,
          walletSettingsRes,
          tiersRes,
        ] = await Promise.all([
          supabase.from("package_gallery").select("*").eq("package_id", packageId),
          supabase.from("package_itineraries").select("*").eq("package_id", packageId),
          supabase.from("package_itinerary_days").select("*").eq("package_id", packageId).order("day_number", { ascending: true }),
          supabase.from("package_highlights" as any).select("*").eq("package_id", packageId).order("sort_order", { ascending: true }),
          supabase.from("package_facts" as any).select("*").eq("package_id", packageId).order("sort_order", { ascending: true }),
          supabase.from("package_inclusions" as any).select("*").eq("package_id", packageId).order("sort_order", { ascending: true }),
          supabase.from("package_variants" as any).select("*").eq("package_id", packageId).order("sort_order", { ascending: true }),
          supabase.from("package_departures").select("*").eq("package_id", packageId).order("departure_date", { ascending: true }),
          supabase.from("package_custom_vehicles" as any).select("*").eq("package_id", packageId),
          supabase.from("package_pickups" as any).select("*").eq("package_id", packageId).order("sort_order", { ascending: true }),
          supabase.from("package_carry_items" as any).select("*").eq("package_id", packageId).order("sort_order", { ascending: true }),
          supabase.from("package_faqs" as any).select("*").eq("package_id", packageId).order("sort_order", { ascending: true }),
          supabase.from("package_reviews" as any).select("*").eq("package_id", packageId).order("created_at", { ascending: false }),
          supabase
            .from("tour_packages")
            .select("id, name, slug, destination, duration, adult_price, cover_image, category")
            .eq("status", "published")
            .neq("id", packageId)
            .limit(6),
          supabase.from("public_coupons" as any).select("*"),
          supabase.from("platform_settings").select("*").limit(1).maybeSingle(),
          supabase.from("wallet_settings").select("*").limit(1).maybeSingle(),
          supabase.from("package_group_discount_tiers" as any).select("*").eq("package_id", packageId).eq("is_active", true).order("min_pax", { ascending: true }),
        ]);
        await syncServerTimeOffset();

        // Gallery
        const imgs: string[] = [];
        if (pkgRow.cover_image) imgs.push(pkgRow.cover_image);
        (galleryRes.data || []).forEach((g: any) => {
          if (g.image_url && !imgs.includes(g.image_url)) imgs.push(g.image_url);
        });
        setGallery(imgs);

        // Brochure PDF
        const pdfDoc = (docsRes.data || []).find(
          (d: any) => d.file_type === "application/pdf" || d.file_url?.toLowerCase().endsWith(".pdf")
        );
        setBrochureUrl((pkgRow as any).brochure_url || pdfDoc?.file_url || "");

        // Days + timeline items + places
        const dayRows: any[] = daysRes.data || [];
        const dayIds = dayRows.map((d) => d.id);
        let itemsMap = new Map<string, any[]>();
        let placesMap = new Map<string, any[]>();
        if (dayIds.length > 0) {
          const [itRes, plRes] = await Promise.all([
            supabase.from("package_day_items" as any).select("*").in("day_id", dayIds).order("sort_order", { ascending: true }),
            supabase.from("package_places" as any).select("*").in("day_id", dayIds).order("sort_order", { ascending: true }),
          ]);
          (itRes.data || []).forEach((it: any) => {
            const arr = itemsMap.get(it.day_id) || [];
            arr.push(it);
            itemsMap.set(it.day_id, arr);
          });
          (plRes.data || []).forEach((pl: any) => {
            const arr = placesMap.get(pl.day_id) || [];
            arr.push(pl);
            placesMap.set(pl.day_id, arr);
          });
        }
        setDays(
          dayRows.map((d) => ({
            id: d.id,
            day_number: d.day_number,
            title: d.title,
            description: d.description,
            meals: d.meals || [],
            stay_details: d.stay_details,
            images: d.images || [],
            items: itemsMap.get(d.id) || [],
            places: placesMap.get(d.id) || [],
          }))
        );

        setHighlights((highlightsRes.data || []) as any);
        setFacts((factsRes.data || []) as any);

        // Inclusions fallback to legacy arrays
        let incList: PackageInclusionItem[] = (inclusionsRes.data || []) as any;
        if (incList.length === 0) {
          incList = [
            ...(pkgRow.inclusions || []).map((t: string) => ({ type: "include" as const, text: t, icon: "check" })),
            ...(pkgRow.exclusions || []).map((t: string) => ({ type: "exclude" as const, text: t, icon: "check" })),
          ];
        }
        setInclusions(incList);

        // Variants fallback to legacy adult_price
        let varList: PackageVariantItem[] = (variantsRes.data || []) as any;
        if (varList.length === 0 && Number(pkgRow.adult_price) > 0) {
          varList = [
            {
              name: "Standard Package",
              has_meals: false,
              regular_price: Number(pkgRow.adult_price),
              discounted_price: null,
            },
          ];
        }
        setVariants(varList);

        const gs: any = settingsRes.data || {};
        const ws: any = walletSettingsRes.data || {};
        const effCutoffDays = Number((pkgRow as any).booking_cutoff_days ?? gs.package_booking_cutoff_days ?? 2);
        const effCutoffTime = (pkgRow as any).booking_cutoff_time || gs.package_booking_cutoff_time || "23:59";
        setGlobalSettings({
          cutoffDays: effCutoffDays,
          cutoffTime: effCutoffTime,
          urgencyThreshold: Number((pkgRow as any).seats_urgency_threshold ?? gs.seats_urgency_threshold ?? 5),
          fillingFastPercent: Number((pkgRow as any).filling_fast_percent ?? gs.filling_fast_percent ?? 70),
          wingCreditsEnabled: Boolean(ws.program_enabled ?? true),
          wingCreditsEarnPct: Number(ws.package_earn_percent ?? 5),
        });

        const today = new Date().toISOString().split("T")[0];
        const rawDeps: PackageDeparture[] = (departuresRes.data || []) as any;
        const depByDate = new Map<string, PackageDeparture>();
        for (const d of rawDeps) {
          if (d.status === "cancelled" || (d.departure_date || "") < today) continue;
          const prev = depByDate.get(d.departure_date);
          if (!prev || Number(d.booked_seats || 0) > Number(prev.booked_seats || 0)) {
            depByDate.set(d.departure_date, d);
          }
        }
        const deps = Array.from(depByDate.values()).sort((a, b) =>
          a.departure_date.localeCompare(b.departure_date)
        );
        setDepartures(deps);
        const nowMs = getServerNowMs();
        const firstOpen = deps.find((d) => {
          const left = Number(d.capacity) - Number(d.booked_seats || 0);
          const cMs = getDepartureCutoffMs(d.departure_date, effCutoffDays, effCutoffTime, (d as any).booking_closes_at);
          return (
            d.departure_date >= today &&
            d.status !== "sold_out" &&
            d.status !== "closed" &&
            d.status !== "cancelled" &&
            left > 0 &&
            cMs > nowMs
          );
        });
        if (firstOpen) setSelectedDepartureId(firstOpen.id);

        setCoupons((couponsRes.data || []) as any);
        setGroupTiers((tiersRes.data || []) as any);

        setCustomVehicles((vehiclesRes.data || []) as any);
        setPickups((pickupsRes.data || []) as any);
        setCarryItems((carryRes.data || []) as any);
        setFaqs((faqsRes.data || []) as any);
        setReviews((reviewsRes.data || []) as any);
        setRelatedPackages(relatedRes.data || []);
      } finally {
        setLoading(false);
      }
    };
    loadAll();
  }, [id, isPreview]);

  // Quick feature icon pills derived from inclusions (distinguishing Breakfast Only vs Meals)
  const featurePills = useMemo(() => {
    const map = new Map<string, { iconKey: string; label: string }>();
    inclusions
      .filter((i) => i.type === "include" && i.icon && i.icon !== "check")
      .forEach((i) => {
        const rawKey = i.icon!;
        const txt = (i.text || "").toLowerCase();
        if (rawKey === "breakfast" || (rawKey === "meal" && /breakfast/.test(txt) && !/(lunch|dinner|all\s*meals)/.test(txt))) {
          if (!map.has("meal_group")) {
            map.set("meal_group", { iconKey: "breakfast", label: "Breakfast" });
          }
        } else if (rawKey === "meal") {
          map.set("meal_group", { iconKey: "meal", label: "Meals" });
        } else if (!map.has(rawKey)) {
          map.set(rawKey, { iconKey: rawKey, label: rawKey });
        }
      });
    return Array.from(map.values()).slice(0, 6);
  }, [inclusions]);

  const lowestOfferPrice = useMemo(() => {
    if (variants.length > 0) {
      return Math.min(
        ...variants.map((v) =>
          v.discounted_price && Number(v.discounted_price) > 0 ? Number(v.discounted_price) : Number(v.regular_price)
        )
      );
    }
    return Number(pkg?.adult_price || 0);
  }, [variants, pkg]);

  const eligibleOffersForSection = useMemo(() => {
    if (!pkg) return [];
    const now = getServerNowMs();
    return coupons
      .map((c) => {
        const minPax = c.min_pax && Number(c.min_pax) > 1 ? Number(c.min_pax) : 1;
        const amtAtMin = lowestOfferPrice * minPax;
        return {
          coupon: c,
          check: isCouponEligible(c, pkg, "group", variants[0]?.name || "Standard", amtAtMin, now, minPax),
          saving: computeCouponSaving(c, amtAtMin, minPax),
        };
      })
      .filter((x) => x.check.eligible && x.saving > 0)
      .sort((a, b) => b.saving - a.saving);
  }, [coupons, pkg, variants, lowestOfferPrice]);

  // Sticky section nav tabs (only sections that have content)
  const navTabs = useMemo<NavTabItem[]>(() => {
    const tabs: NavTabItem[] = [];
    if (highlights.length > 0) tabs.push({ id: "highlights", label: "Highlights" });
    if (pkg?.tagline || pkg?.description || facts.length > 0) tabs.push({ id: "overview", label: "Overview" });
    if (eligibleOffersForSection.length > 0) tabs.push({ id: "offers", label: "Offers" });
    if (days.length > 0) tabs.push({ id: "itinerary", label: "Itinerary" });
    if (inclusions.length > 0) tabs.push({ id: "inclusions", label: "Inclusions" });
    if (pickups.length > 0) tabs.push({ id: "pickups", label: "Pickup Points" });
    if (carryItems.length > 0) tabs.push({ id: "carry", label: "Things to Carry" });
    tabs.push({ id: "reviews", label: "Reviews" });
    if (faqs.length > 0) tabs.push({ id: "faqs", label: "FAQs" });
    tabs.push({ id: "policies", label: "Policies" });
    return tabs;
  }, [pkg, facts, eligibleOffersForSection, highlights, days, inclusions, pickups, carryItems, faqs]);

  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((s, r) => s + Number(r.rating), 0) / reviews.length).toFixed(1)
      : null;

  const [urgencyConfig, setUrgencyConfig] = useState<ExperienceUrgencyConfig>(() =>
    readCachedExperienceUrgencyConfig()
  );

  useEffect(() => {
    let active = true;
    fetchExperienceUrgencyConfig().then((cfg) => {
      if (active) setUrgencyConfig(cfg);
    });
    const onUrgencyUpdate = (e: Event) => {
      const detail = (e as CustomEvent<ExperienceUrgencyConfig>).detail;
      if (detail) setUrgencyConfig(detail);
    };
    window.addEventListener(EXPERIENCE_URGENCY_UPDATED_EVENT, onUrgencyUpdate);
    return () => {
      active = false;
      window.removeEventListener(EXPERIENCE_URGENCY_UPDATED_EVENT, onUrgencyUpdate);
    };
  }, []);

  const selectedDepObj = departures.find((d) => d.id === selectedDepartureId) || null;
  const heroUrgency = useMemo(() => {
    if (!selectedDepObj) return null;
    const cMs = getDepartureCutoffMs(
      selectedDepObj.departure_date,
      globalSettings.cutoffDays,
      globalSettings.cutoffTime,
      (selectedDepObj as any).booking_closes_at
    );
    return computeDisplaySeatUrgency({
      departureId: selectedDepObj.id,
      departureDate: selectedDepObj.departure_date,
      capacity: Number(selectedDepObj.capacity || 0),
      realBookedSeats: Number(selectedDepObj.booked_seats || 0),
      cutoffMs: cMs,
      nowMs: getServerNowMs(),
      config: urgencyConfig,
    });
  }, [selectedDepObj, globalSettings.cutoffDays, globalSettings.cutoffTime, urgencyConfig]);

  const heroSeatsLeft = heroUrgency ? heroUrgency.displaySeatsLeft : null;
  const heroBookedPct = heroUrgency ? heroUrgency.displayBookedPct : 0;
  const topHeroOffer = eligibleOffersForSection[0] || null;

  const seoTitle = pkg?.meta_title || (pkg?.name ? `${pkg.name} | Xplorwing` : "Experience Details | Xplorwing");
  const seoDescription =
    pkg?.meta_description ||
    pkg?.tagline ||
    (pkg ? `Book ${pkg.name} in ${pkg.destination} (${pkg.duration}) with Xplorwing.` : "Explore curated travel experiences with Xplorwing.");
  const seoImage = pkg?.og_image || gallery[0] || "https://xplorwing.com/hero-xplorwing.jpg";
  const canonicalUrl = `https://xplorwing.com/experiences/${pkg?.slug || pkg?.id || id || ""}`;

  const productJsonLd = pkg
    ? {
        "@context": "https://schema.org",
        "@type": "TouristTrip",
        name: pkg.name,
        description: seoDescription,
        image: gallery,
        touristType: pkg.category,
        offers: {
          "@type": "Offer",
          priceCurrency: "INR",
          price: lowestOfferPrice,
          availability: "https://schema.org/InStock",
          url: canonicalUrl,
        },
      }
    : null;

  const faqJsonLd =
    faqs.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqs.map((f) => ({
            "@type": "Question",
            name: f.question,
            acceptedAnswer: { "@type": "Answer", text: f.answer },
          })),
        }
      : null;

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: pkg.name, url: window.location.href });
      } else {
        await navigator.clipboard.writeText(window.location.href);
        toast.success("Link copied to clipboard!");
      }
    } catch {
      /* user cancelled */
    }
  };

  const scrollToEnquiry = () => {
    const el = document.getElementById("enquiry");
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  const cabInclusions =
    Array.isArray(pkg?.custom_cab_inclusions) && pkg.custom_cab_inclusions.length > 0
      ? pkg.custom_cab_inclusions
      : DEFAULT_CAB_INCLUSIONS;

  const whyItems =
    Array.isArray(pkg?.why_xplorwing) && pkg.why_xplorwing.length > 0
      ? pkg.why_xplorwing
      : DEFAULT_WHY_XPLORWING;

  return (
    <div className="min-h-screen flex flex-col bg-[#f8faf7] pb-20 lg:pb-0">
      <Helmet>
        <title>{seoTitle}</title>
        <meta name="description" content={seoDescription} />
        <link rel="canonical" href={canonicalUrl} />
        <meta property="og:title" content={seoTitle} />
        <meta property="og:description" content={seoDescription} />
        <meta property="og:image" content={seoImage} />
        <meta property="og:url" content={canonicalUrl} />
        {productJsonLd && <script type="application/ld+json">{JSON.stringify(productJsonLd)}</script>}
        {faqJsonLd && <script type="application/ld+json">{JSON.stringify(faqJsonLd)}</script>}
      </Helmet>

      <Marquee />
      <Header />

      {loading ? (
        <div className="container mx-auto px-4 py-12 space-y-6 flex-1 animate-pulse">
          <div className="h-8 w-2/3 bg-muted rounded-xl" />
          <div className="h-[380px] bg-muted rounded-3xl" />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 h-64 bg-muted rounded-2xl" />
            <div className="h-80 bg-muted rounded-2xl" />
          </div>
        </div>
      ) : !pkg ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
          <h1 className="font-bold text-2xl text-[#005445] mb-2">Experience Not Found</h1>
          <p className="text-muted-foreground text-sm">This package may be unpublished or no longer available.</p>
        </div>
      ) : (
        <>
      <BackButton />

      {isPreview && pkg.status !== "published" && (
        <div className="bg-[#E5F76D] text-[#005445] text-center py-2 px-4 text-xs font-bold">
          ADMIN PREVIEW MODE — This package is currently "{pkg.status}" and not visible to the public.
        </div>
      )}

      {/* TOP HERO SECTION */}
      <div className="container mx-auto px-4 pt-6 pb-8 space-y-6">
        {/* Title & Action Bar */}
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-[#005445] text-[#E5F76D] font-bold">{pkg.category}</Badge>
              {pkg.difficulty && <Badge variant="outline">{pkg.difficulty}</Badge>}
              <Badge variant="outline" className="border-emerald-300 text-emerald-800 bg-emerald-50">
                <ShieldCheck className="h-3 w-3 mr-1" /> No hidden charges
              </Badge>
            </div>
            <h1 className="font-bold text-3xl md:text-4xl lg:text-5xl text-[#005445] tracking-tight">
              {pkg.name}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
              <span className="flex items-center gap-1 font-medium text-[#005445]">
                <MapPin className="h-4 w-4" /> {pkg.destination}
                {pkg.state ? `, ${pkg.state}` : ""}
              </span>
              <span className="flex items-center gap-1">
                <Clock className="h-4 w-4" /> {pkg.duration}
              </span>
              {pkg.min_age && (
                <span className="flex items-center gap-1">
                  <Users className="h-4 w-4" /> Min Age {pkg.min_age}+
                </span>
              )}
              {avgRating && (
                <span className="flex items-center gap-1 font-bold text-[#005445]">
                  <Star className="h-4 w-4 fill-[#005445]" /> {avgRating} ({reviews.length})
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {brochureUrl && (
              <Button variant="outline" size="sm" asChild className="rounded-xl border-[#005445]/20">
                <a href={brochureUrl} target="_blank" rel="noreferrer">
                  <Download className="h-4 w-4 mr-1.5" /> Brochure
                </a>
              </Button>
            )}
            <Button
              variant="outline"
              size="icon"
              onClick={() => setWishlisted(!wishlisted)}
              aria-label="Save to wishlist"
              className="rounded-xl border-[#005445]/20"
            >
              <Heart className={`h-4 w-4 ${wishlisted ? "fill-red-500 text-red-500" : ""}`} />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={handleShare}
              aria-label="Share experience"
              className="rounded-xl border-[#005445]/20"
            >
              <Share2 className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Hero Image Gallery Grid */}
        {gallery.length > 0 && (
          <div
            className={`relative grid grid-cols-1 ${
              gallery.length === 1 ? "" : "md:grid-cols-4"
            } gap-3 rounded-3xl overflow-hidden`}
          >
            <button
              type="button"
              onClick={() => setLightboxIndex(0)}
              className={`${
                gallery.length === 1 ? "w-full h-64 md:h-[420px]" : "md:col-span-2 md:row-span-2 h-64 md:h-[400px]"
              } bg-muted overflow-hidden group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5F76D]`}
            >
              <img
                src={gallery[0]}
                alt={pkg.name}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
            </button>
            {gallery.slice(1, 5).map((imgUrl, idx) => (
              <button
                key={imgUrl + idx}
                type="button"
                onClick={() => setLightboxIndex(idx + 1)}
                className="hidden md:block h-[194px] bg-muted overflow-hidden group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5F76D]"
              >
                <img
                  src={imgUrl}
                  alt={`${pkg.name} ${idx + 2}`}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
              </button>
            ))}
            {featurePills.length > 0 && (
              <div className="absolute bottom-3 left-3 right-36 flex flex-wrap gap-1.5 pointer-events-none z-10">
                {featurePills.slice(0, 4).map((pill) => {
                  const Icon = getInclusionIcon(pill.iconKey);
                  return (
                    <div
                      key={pill.iconKey + pill.label}
                      className="inline-flex items-center gap-1.5 rounded-md bg-black/50 backdrop-blur-md border border-white/20 px-2.5 py-1 text-[11px] font-medium text-white shadow-sm"
                    >
                      <Icon className="h-3.5 w-3.5 text-[#E5F76D] shrink-0" />
                      <span className="capitalize">{pill.label}</span>
                    </div>
                  );
                })}
              </div>
            )}
            <button
              type="button"
              onClick={() => setLightboxIndex(0)}
              className="absolute bottom-3 right-3 bg-[#005445]/90 text-[#E5F76D] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md hover:bg-[#005445]"
            >
              <Images className="h-4 w-4" /> {gallery.length === 1 ? "View photo" : `View all photos (${gallery.length})`}
            </button>
          </div>
        )}

        {/* Hero Countdown + Visual Colorful Offers & Urgency Chips */}
        {(selectedDepObj || eligibleOffersForSection.length > 0) && (
          <div className="flex flex-wrap items-center gap-2.5">
            {selectedDepObj && (
              <CountdownTimer
                departureDate={selectedDepObj.departure_date}
                cutoffDays={globalSettings.cutoffDays}
                cutoffTime={globalSettings.cutoffTime}
                bookingClosesAt={(selectedDepObj as any).booking_closes_at}
              />
            )}
            {eligibleOffersForSection.length > 0 && (() => {
              const mid = Math.ceil(eligibleOffersForSection.length / 2);
              const leftOffers = eligibleOffersForSection.slice(0, mid);
              const rightOffers = eligibleOffersForSection.slice(mid);

              const getOfferParts = ({ coupon, saving }: { coupon: any; saving: number }) => {
                const isCredits = coupon.reward_type === "wing_credits";
                const isBoth = coupon.reward_type === "both";
                const bonus = Number(coupon.bonus_wing_credits || 0);
                const amountInt = Math.round(saving);
                const headline = isCredits
                  ? `EARN ₹${amountInt} Credits`
                  : isBoth && bonus > 0
                    ? `SAVE ₹${amountInt} + ${bonus} Cr`
                    : `SAVE ₹${amountInt}`;

                const isGroup =
                  Number(coupon.min_pax || 0) > 1 ||
                  String(coupon.code || "").toUpperCase().includes("GROUP");
                const contextLabel = isGroup
                  ? "on Group Bookings"
                  : coupon.first_booking_only
                    ? "on First Booking"
                    : "on This Experience";

                return { headline, contextLabel, code: coupon.code };
              };

              const shareAllText = [
                `*Offers at a Glance* — ${pkg.name}`,
                ...eligibleOffersForSection.map((o) => {
                  const { headline, contextLabel, code } = getOfferParts(o);
                  return `• *${headline}* ${contextLabel}. Apply *${code}*\*`;
                }),
                window.location.href,
              ].join("\n");

              const renderOfferRow = (offer: { coupon: any; saving: number }) => {
                const { headline, contextLabel, code } = getOfferParts(offer);
                return (
                  <button
                    key={offer.coupon.id}
                    type="button"
                    onClick={() => document.getElementById("offers")?.scrollIntoView({ behavior: "smooth" })}
                    className="w-full flex items-start gap-1 rounded-lg px-0 sm:px-1.5 py-1 hover:bg-[#005445]/[0.05] transition-colors cursor-pointer text-left text-xs sm:text-[11px] font-medium text-[#005445] leading-snug"
                  >
                    <span>
                      <strong className="font-extrabold">{headline}</strong> {contextLabel}. Apply{" "}
                      <strong className="font-extrabold">{code}</strong>
                      <span className="text-red-500 font-extrabold ml-0.5">*</span>
                    </span>
                  </button>
                );
              };

              return (
                <div className="rounded-2xl border border-[#005445]/10 bg-white/70 backdrop-blur-md px-3.5 py-3 shadow-sm flex flex-col gap-2 w-full sm:w-auto sm:min-w-[380px]">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5">
                      <span className="h-5 w-5 rounded-full flex items-center justify-center bg-gradient-to-br from-[#e5fe96]/80 to-[#aef45f]/80 text-[#005445] text-[10px] font-black">
                        %
                      </span>
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#005445]">
                        Offers at a Glance
                      </span>
                    </div>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(shareAllText)}`}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="Share offers on WhatsApp"
                      className="inline-flex items-center gap-1 rounded-full bg-[#005445]/[0.06] hover:bg-[#005445]/[0.12] px-2 py-0.5 text-[10px] font-semibold text-[#005445] transition-colors"
                    >
                      <Share2 className="h-3 w-3" /> Share
                    </a>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 sm:divide-x sm:divide-[#005445]/12">
                    <div className="sm:pr-2.5 space-y-1">
                      {leftOffers.map(renderOfferRow)}
                    </div>
                    <div className="sm:pl-2.5 space-y-1 mt-1 sm:mt-0">
                      {rightOffers.map(renderOfferRow)}
                    </div>
                  </div>
                </div>
              );
            })()}
            {heroUrgency && heroSeatsLeft !== null && heroSeatsLeft > 0 && (urgencyConfig.enabled || heroSeatsLeft <= globalSettings.urgencyThreshold) && (
              <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800 px-3 py-1.5 text-xs font-bold">
                {heroUrgency.label}
              </Badge>
            )}
            {heroSeatsLeft !== null && heroSeatsLeft > globalSettings.urgencyThreshold && heroBookedPct >= globalSettings.fillingFastPercent && !urgencyConfig.enabled && (
              <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800 px-3 py-1.5 text-xs font-bold">
                Filling fast
              </Badge>
            )}
          </div>
        )}

        {/* Upcoming Departures Visual Strip */}
        <UpcomingDeparturesStrip
          departures={departures}
          selectedDepartureId={selectedDepartureId}
          onSelect={setSelectedDepartureId}
          onEnquire={scrollToEnquiry}
          tripDays={parseTripDaysCount(pkg.duration, days)}
          tripNights={parseTripNightsCount(pkg.duration)}
          cutoffDays={globalSettings.cutoffDays}
          cutoffTime={globalSettings.cutoffTime}
          urgencyThreshold={globalSettings.urgencyThreshold}
          fillingFastPercent={globalSettings.fillingFastPercent}
        />
      </div>

      {/* STICKY SCROLL-SPY SECTION NAVIGATION */}
      <StickySectionNav tabs={navTabs} />

      {/* MAIN SPLIT LAYOUT (wide content left + 442px booking card right) */}
      <div className="container mx-auto px-4 py-10 flex-1">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_442px] gap-8">
          {/* Left Content */}
          <div className="min-w-0 space-y-12">
            <HighlightsSection highlights={highlights} />
            <OverviewSection tagline={pkg.tagline} description={pkg.description} facts={facts} />
            <OffersSection
              eligibleCoupons={eligibleOffersForSection}
              appliedCode={appliedCouponCode}
              onApplyCoupon={(code) => {
                setExternalCouponTrigger({ code, ts: Date.now() });
              }}
              packageName={pkg.name}
            />
            <ItinerarySection days={days} />
            <InclusionsExclusionsSection items={inclusions} />
            <PickupsSection pickups={pickups} />
            <TransportFleetSection customVehicles={customVehicles} />
            <ThingsToCarrySection items={carryItems} />
            <TripCaptainSection name={pkg.captain_name} photo={pkg.captain_photo} bio={pkg.captain_bio} />
            <ReviewsSection
              packageId={pkg.id}
              reviews={reviews}
              onReviewAdded={(r) => setReviews((prev) => [r, ...prev])}
            />
            <FaqsSection faqs={faqs} />
            <PoliciesSection
              cancellation={pkg.cancellation_policy || DEFAULT_CANCELLATION_POLICY}
              refund={pkg.refund_policy || DEFAULT_REFUND_POLICY}
              terms={pkg.terms_notes || DEFAULT_TERMS_NOTES}
            />
            <WhyXplorwingSection items={whyItems} />
            <EnquirySection packageId={pkg.id} packageName={pkg.name} />
            <RelatedPackagesSection packages={relatedPackages} />
          </div>

          {/* Right Sticky Booking Card (442px) */}
          <div className="min-w-0">
            <BookingCard
              pkg={pkg}
              variants={variants}
              departures={departures}
              selectedDepartureId={selectedDepartureId}
              onSelectDepartureId={setSelectedDepartureId}
              pickups={pickups}
              customVehicles={customVehicles}
              cabInclusions={cabInclusions}
              coupons={coupons}
              groupTiers={groupTiers}
              externalCouponTrigger={externalCouponTrigger}
              onAppliedCouponChange={setAppliedCouponCode}
              cutoffDays={globalSettings.cutoffDays}
              cutoffTime={globalSettings.cutoffTime}
              urgencyThreshold={globalSettings.urgencyThreshold}
              fillingFastPercent={globalSettings.fillingFastPercent}
              wingCreditsEnabled={globalSettings.wingCreditsEnabled}
              wingCreditsEarnPct={globalSettings.wingCreditsEarnPct}
              onScrollToEnquiry={scrollToEnquiry}
            />
          </div>
        </div>
      </div>

      {/* Photo Lightbox */}
      <Dialog open={lightboxIndex !== null} onOpenChange={(o) => !o && setLightboxIndex(null)}>
        <DialogContent className="max-w-4xl w-full p-0 bg-black border-0 overflow-hidden">
          {lightboxIndex !== null && (
            <div className="relative flex items-center justify-center min-h-[60vh]">
              <img
                src={gallery[lightboxIndex]}
                alt={`${pkg.name} ${lightboxIndex + 1}`}
                className="max-h-[80vh] max-w-full object-contain"
              />
              {gallery.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setLightboxIndex((lightboxIndex - 1 + gallery.length) % gallery.length)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 bg-black/60 hover:bg-black/80 text-white rounded-full p-2"
                  >
                    <ChevronLeft className="h-6 w-6" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightboxIndex((lightboxIndex + 1) % gallery.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 bg-black/60 hover:bg-black/80 text-white rounded-full p-2"
                  >
                    <ChevronRight className="h-6 w-6" />
                  </button>
                </>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
        </>
      )}

      <Footer />
    </div>
  );
}
