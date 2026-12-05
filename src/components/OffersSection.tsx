import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { Link } from "react-router-dom";
import { BadgePercent, Check, CheckCircle2, ChevronLeft, ChevronRight, Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { WingCreditsOffersBanner } from "@/components/WingCreditsOffersBanner";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

interface HomeOffer {
  id: string;
  code: string;
  title: string;
  benefitLabel: string;
  maxSaveHeadline: string;
  subBenefit: string;
  validity: string;
  validTo?: string | null;
  isFeatured?: boolean;
  category: "Packages" | "Wing Credits" | "Cabs" | "Stays";
  badgeLabel: string;
  terms: string[];
  ctaLink: string;
}

const mapListingTypeToCategory = (types: string[] | null): "Packages" | "Cabs" | "Stays" => {
  if (!types || types.length === 0) return "Stays";
  if (types.includes("experiences")) return "Packages";
  if (types.includes("cars") || types.includes("bikes")) return "Cabs";
  return "Stays";
};

const getValidityText = (endsAt: string | null) => {
  if (!endsAt) return "Valid indefinitely";
  const date = new Date(endsAt);
  const diff = date.getTime() - Date.now();
  if (diff > 0 && diff <= 3 * 86400_000) {
    const d = Math.floor(diff / 86400_000);
    const h = Math.floor((diff % 86400_000) / 3600_000);
    return `Ends in ${d}d ${h}h`;
  }
  return `Valid till ${date.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;
};

const FILTERS = ["All", "Featured", "Packages", "Wing Credits", "Cabs", "Stays"] as const;

const OFFER_CARD_PALETTES = [
  "bg-sky-100/90 dark:bg-sky-950/60 border-sky-200/70 dark:border-white/10",
  "bg-amber-100/90 dark:bg-amber-950/60 border-amber-200/70 dark:border-white/10",
  "bg-indigo-100/90 dark:bg-indigo-950/60 border-indigo-200/70 dark:border-white/10",
  "bg-pink-100/90 dark:bg-pink-950/60 border-pink-200/70 dark:border-white/10",
  "bg-emerald-100/90 dark:bg-emerald-950/60 border-emerald-200/70 dark:border-white/10",
  "bg-purple-100/90 dark:bg-purple-950/60 border-purple-200/70 dark:border-white/10",
];

interface OffersSectionProps {
  variant?: "default" | "outstation-cabs" | "startup-community";
}

const OffersSection = ({ variant = "default" }: OffersSectionProps) => {
  const { user } = useAuth();
  const [activeFilter, setActiveFilter] = useState<(typeof FILTERS)[number]>(
    variant === "outstation-cabs" ? "Cabs" : "All"
  );
  const [selectedOffer, setSelectedOffer] = useState<HomeOffer | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [offers, setOffers] = useState<HomeOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const rowRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  useEffect(() => {
    async function fetchOffers() {
      try {
        const [{ data: platformData }, { data: viewCoupons, error: viewErr }] = await Promise.all([
          supabase
            .from("host_coupons" as any)
            .select(
              "id,code,discount_percent,discount_type,discount_value,listing_types,is_active,ends_at,usage_limit,used_count,is_platform_offer,is_featured,title,emoji,terms"
            )
            .eq("is_active", true)
            .eq("is_platform_offer", true),
          supabase.from("public_coupons" as any).select("*"),
        ]);

        let pkgCouponsData: any[] = viewCoupons || [];
        if (viewErr || pkgCouponsData.length === 0) {
          const { data: directCoupons } = await supabase
            .from("coupons" as any)
            .select("*")
            .eq("status", "active");
          if (directCoupons && directCoupons.length > 0) {
            const nowMs = Date.now();
            pkgCouponsData = directCoupons.filter(
              (c: any) => !c.valid_to || new Date(c.valid_to).getTime() >= nowMs
            );
          }
        }

        let vipCoupons: any[] = [];
        if (user) {
          const { data: assignmentsData } = await supabase
            .from("host_coupons" as any)
            .select(
              "id,code,discount_percent,discount_type,discount_value,listing_types,is_active,ends_at,usage_limit,used_count,is_platform_offer,is_featured,title,emoji,terms, assignments!inner(user_id)"
            )
            .eq("is_active", true)
            .eq("assignments.user_id", user.id);
          vipCoupons = assignmentsData || [];
        }

        const pkgOffers: HomeOffer[] = [...pkgCouponsData]
          .sort((a: any, b: any) => Number(b.priority || 0) - Number(a.priority || 0))
          .map((c: any) => {
            const isFlat = c.type === "flat";
            const val = Number(c.value || 0);
            const isCredits = c.reward_type === "wing_credits";
            const isBoth = c.reward_type === "both";
            const bonusCredits = Number(c.bonus_wing_credits || 0);
            const cap = !isFlat && c.max_discount_cap && Number(c.max_discount_cap) > 0
              ? Number(c.max_discount_cap)
              : 0;
            const baseBenefit = isFlat
              ? `${isCredits ? "Earn" : "Save"} ₹${val.toLocaleString("en-IN")}${isCredits ? " Wing Credits" : " OFF"}`
              : `${isCredits ? "Earn" : "Save"} ${val}%${cap ? ` (up to ₹${cap.toLocaleString("en-IN")})` : ""}${isCredits ? " Wing Credits" : " OFF"}`;
            const benefitLabel =
              isBoth && bonusCredits > 0
                ? `${baseBenefit} + ${bonusCredits.toLocaleString("en-IN")} Credits`
                : baseBenefit;
            const maxSaveHeadline = cap
              ? `Up to ₹${cap.toLocaleString("en-IN")}`
              : isFlat
                ? `${isCredits ? "Earn" : "Save"} ₹${val.toLocaleString("en-IN")}`
                : `${isCredits ? "Earn" : "Save"} ${val}%`;
            const subBenefit =
              isBoth && bonusCredits > 0
                ? `+ ${bonusCredits} Credits`
                : cap
                  ? `${val}% ${isCredits ? "Credits" : "OFF"}`
                  : isFlat
                    ? isCredits ? "Wing Credits" : "Flat OFF"
                    : isCredits ? "Wing Credits" : "OFF";

            return {
              id: `pkg-${c.id}`,
              code: c.code,
              title: c.title || benefitLabel,
              benefitLabel,
              maxSaveHeadline,
              subBenefit,
              validity: getValidityText(c.valid_to),
              validTo: c.valid_to || null,
              isFeatured: Boolean(c.is_featured),
              category: isCredits ? "Wing Credits" : "Packages",
              badgeLabel: isCredits
                ? "Wing Credits"
                : c.min_pax && Number(c.min_pax) > 1
                  ? `Group ${c.min_pax}+`
                  : "Packages",
              terms: [
                c.short_description,
                `Use code ${c.code} on Experience Packages.`,
                c.min_pax && Number(c.min_pax) > 1 ? `Requires ${c.min_pax} or more travelers.` : null,
                c.min_booking_amount && Number(c.min_booking_amount) > 0
                  ? `Minimum booking amount ₹${Number(c.min_booking_amount).toLocaleString("en-IN")}.`
                  : null,
                ...(c.terms_text ? String(c.terms_text).split(/\r?\n/) : []),
              ].filter(Boolean) as string[],
              ctaLink: "/experiences",
            };
          });

        const seen = new Set<string>();
        const hostOffers: HomeOffer[] = [...(platformData || []), ...vipCoupons]
          .filter((c: any) => {
            if (seen.has(c.id)) return false;
            seen.add(c.id);
            if (c.ends_at && new Date(c.ends_at) < new Date()) return false;
            if (c.usage_limit && c.used_count >= c.usage_limit) return false;
            return true;
          })
          .map((c: any) => {
            const cat = mapListingTypeToCategory(c.listing_types);
            const isFlat = c.discount_type === "flat";
            const val = Number(isFlat ? c.discount_value ?? 0 : c.discount_percent ?? c.discount_value ?? 0);
            const benefitLabel = isFlat ? `Save ₹${val.toLocaleString("en-IN")} OFF` : `Save ${val}% OFF`;
            const maxSaveHeadline = isFlat ? `Save ₹${val.toLocaleString("en-IN")}` : `Save ${val}%`;
            const subBenefit = isFlat ? "Flat OFF" : "Instant OFF";
            return {
              id: `host-${c.id}`,
              code: c.code,
              title: c.title || benefitLabel,
              benefitLabel,
              maxSaveHeadline,
              subBenefit,
              validity: getValidityText(c.ends_at),
              validTo: c.ends_at || null,
              isFeatured: Boolean(c.is_featured),
              category: cat,
              badgeLabel: cat,
              terms:
                Array.isArray(c.terms) && c.terms.length > 0
                  ? c.terms
                  : [`Use code ${c.code} at checkout to avail ${benefitLabel}.`],
              ctaLink: cat === "Cabs" ? "/outstation-cabs" : cat === "Packages" ? "/experiences" : "/stays",
            };
          });

        const combined = [...pkgOffers, ...hostOffers].sort(
          (a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured))
        );
        setOffers(combined);
      } catch (err) {
        console.error("[OffersSection] Error loading offers:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchOffers();
  }, [user?.id]);

  const visibleFilters = useMemo(() => {
    return FILTERS.filter((filter) => {
      if (filter === "All") return true;
      if (filter === "Featured") return offers.some((o) => Boolean(o.isFeatured));
      if (filter === "Packages") {
        return offers.some((o) => o.category === "Packages" || o.category === "Wing Credits");
      }
      return offers.some((o) => o.category === filter);
    });
  }, [offers]);

  useEffect(() => {
    if (!loading && !visibleFilters.includes(activeFilter)) {
      setActiveFilter("All");
    }
  }, [loading, visibleFilters, activeFilter]);

  const filteredOffers = useMemo(
    () =>
      offers.filter((offer) => {
        if (activeFilter === "All") return true;
        if (activeFilter === "Featured") return Boolean(offer.isFeatured);
        return (
          offer.category === activeFilter ||
          (activeFilter === "Packages" && offer.category === "Wing Credits")
        );
      }),
    [offers, activeFilter]
  );

  const syncScrollArrows = useCallback(() => {
    const el = rowRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    syncScrollArrows();
    window.addEventListener("resize", syncScrollArrows);
    return () => window.removeEventListener("resize", syncScrollArrows);
  }, [filteredOffers, loading, syncScrollArrows]);

  const scrollRow = (dir: "left" | "right") => {
    const el = rowRef.current;
    if (!el) return;
    const step = Math.max(280, el.clientWidth * 0.8);
    el.scrollBy({ left: dir === "left" ? -step : step, behavior: "smooth" });
  };

  const handleCopy = (e: React.MouseEvent, offer: HomeOffer) => {
    e.stopPropagation();
    navigator.clipboard.writeText(offer.code);
    setCopiedId(offer.id);
    toast.success(`Copied ${offer.code}`);
    setTimeout(() => setCopiedId((prev) => (prev === offer.id ? null : prev)), 1800);
  };

  return (
    <section className="container mx-auto px-4 py-8 md:py-12">
      <div className="mb-5">
        <h2 className="text-2xl md:text-3xl font-bold text-foreground">
          {variant === "startup-community"
            ? "Startup Community Offers & Perks"
            : "Offers and Coupon Codes"}
        </h2>
        <p className="text-xs md:text-sm text-muted-foreground mt-0.5">
          {variant === "startup-community"
            ? "Exclusive higher discounts for startup founders and teams—better savings than standard rates."
            : "Apply promo codes at checkout on curated packages, cabs, and stays."}
        </p>
      </div>

      {/* Category Bubbles */}
      {visibleFilters.length > 1 && (
        <div className="flex gap-2 mb-5 overflow-x-auto pb-1 hide-scrollbar">
          {visibleFilters.map((filter) => {
            const active = activeFilter === filter;
            return (
              <button
                key={filter}
                type="button"
                onClick={() => setActiveFilter(filter)}
                className={`whitespace-nowrap rounded-full px-4 py-1.5 text-xs md:text-sm font-semibold transition-colors border ${
                  active
                    ? "bg-[#005445] text-[#E5F76D] border-[#005445]"
                    : "bg-transparent text-foreground/80 border-foreground/15 hover:border-foreground/35 hover:bg-foreground/[0.04]"
                }`}
              >
                {filter}
              </button>
            );
          })}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center items-center h-32">
          <Loader2 className="h-6 w-6 animate-spin text-[#005445]" />
        </div>
      ) : filteredOffers.length === 0 ? (
        <div className="rounded-2xl border border-foreground/10 bg-foreground/[0.02] p-6 text-center text-sm text-muted-foreground">
          No active coupons in this category right now.{" "}
          <Link to="/offers" className="font-semibold text-foreground underline">
            See all offers
          </Link>
        </div>
      ) : (
        <div className="relative group/carousel">
          {canScrollLeft && (
            <button
              type="button"
              onClick={() => scrollRow("left")}
              aria-label="Previous coupons"
              className="hidden sm:flex items-center justify-center absolute -left-3 top-1/2 -translate-y-1/2 z-20 h-9 w-9 rounded-full bg-background/80 hover:bg-background backdrop-blur-md border border-foreground/15 text-foreground shadow-sm transition-all hover:scale-105"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
          {canScrollRight && (
            <button
              type="button"
              onClick={() => scrollRow("right")}
              aria-label="Next coupons"
              className="hidden sm:flex items-center justify-center absolute -right-3 top-1/2 -translate-y-1/2 z-20 h-9 w-9 rounded-full bg-background/80 hover:bg-background backdrop-blur-md border border-foreground/15 text-foreground shadow-sm transition-all hover:scale-105"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
          <div
            ref={rowRef}
            onScroll={syncScrollArrows}
            className="flex gap-4 overflow-x-auto hide-scrollbar scroll-smooth snap-x snap-mandatory py-6 -my-5 px-2 -mx-2"
          >
            {filteredOffers.map((offer, idx) => {
              const feat = Boolean(offer.isFeatured);
              const cardPalette = OFFER_CARD_PALETTES[idx % OFFER_CARD_PALETTES.length];
              return (
              <div
                key={offer.id}
                onClick={() => setSelectedOffer(offer)}
                className={`w-[82%] sm:w-[calc((100%-16px)/2)] md:w-[calc((100%-32px)/3)] lg:w-[calc((100%-48px)/4)] shrink-0 snap-start relative overflow-hidden rounded-2xl border p-4 hover:-translate-y-1.5 transition-all duration-300 cursor-pointer group flex flex-col justify-between gap-2.5 shadow-md hover:shadow-lg dark:border-white/10 dark:ring-1 dark:ring-white/5 text-foreground ${cardPalette}`}
              >
              {/* Subtle decorative corner circle matching multicolor service card style */}
              <div className="pointer-events-none absolute -right-6 -bottom-6 h-24 w-24 rounded-full bg-white/35 dark:bg-white/5" />
              <div className="pointer-events-none absolute -right-2 -top-8 h-20 w-20 rounded-full bg-white/25 dark:bg-white/5" />
              <div className="relative z-10 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="h-7 w-7 rounded-full flex items-center justify-center bg-[#005445] text-[#E5F76D] shadow-sm">
                    <BadgePercent className="h-3.5 w-3.5" />
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    feat
                      ? "bg-[#005445] text-[#E5F76D]"
                      : "bg-[#E5F76D]/55 border border-[#005445]/10 text-[#005445]"
                  }`}>
                    {feat ? "★ Featured" : offer.badgeLabel}
                  </span>
                </div>

                <div className="flex items-baseline gap-1.5 flex-wrap">
                  <span className="text-xl sm:text-2xl font-black uppercase tracking-tight text-[#005445] dark:text-[#E5F76D] leading-none">
                    {offer.maxSaveHeadline}
                  </span>
                  <span className="text-[11px] font-semibold text-muted-foreground">
                    {offer.subBenefit}
                  </span>
                </div>
              </div>

              <div className="relative z-10 space-y-2">
                <button
                  type="button"
                  onClick={(e) => handleCopy(e, offer)}
                  aria-label={`Copy ${offer.code}`}
                  className="mx-auto flex items-center justify-center gap-1.5 backdrop-blur-sm rounded-lg px-3 py-2 w-[95%] text-xs font-medium transition-colors bg-white/60 hover:bg-white/85 dark:bg-white/15 dark:hover:bg-white/25 text-[#005445] dark:text-foreground shadow-xs"
                >
                  {copiedId === offer.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                      <span className="font-bold">Copied!</span>
                    </>
                  ) : (
                    <>
                      <span className="truncate">
                        Code: <strong className="font-bold tracking-wide">{offer.code}</strong>
                      </span>
                      <Copy className="h-3.5 w-3.5 opacity-75 shrink-0" />
                    </>
                  )}
                </button>

                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                    {offer.validity}
                  </span>
                  <span className="font-semibold text-foreground">T&amp;C</span>
                </div>
              </div>
            </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Dynamic Wing Credits, Welcome Bonus & Referral Program */}
      <WingCreditsOffersBanner compact />

      {/* View All Coupons button below Offers & Welcome Bonus / Referral cards, center-aligned */}
      <div className="flex justify-center mt-6">
        <Link
          to="/offers"
          className="inline-flex items-center gap-1 rounded-full bg-[#005445] text-[#E5F76D] hover:bg-[#004236] px-5 py-2 text-xs md:text-sm font-bold transition-colors shadow-sm"
        >
          View All Coupons <ChevronRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Terms & Conditions Modal (unified Xplorwing popup template) */}
      <Dialog open={Boolean(selectedOffer)} onOpenChange={(open) => !open && setSelectedOffer(null)}>
        <DialogContent className="sm:max-w-md">
          {selectedOffer && (
            <div className="relative z-10 space-y-4">
              <div className="pr-8 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle className="text-base">{selectedOffer.title}</DialogTitle>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#E5F76D]/55 border border-[#005445]/10 text-[#005445] text-[11px] font-bold shrink-0">
                    {selectedOffer.benefitLabel}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#005445]/12 bg-[#f8faf7] dark:bg-white/5 px-3.5 py-2.5">
                <div className="text-xs truncate">
                  <span className="text-muted-foreground mr-1.5">Code:</span>
                  <strong className="font-bold text-[#005445] dark:text-[#E5F76D] tracking-wide">
                    {selectedOffer.code}
                  </strong>
                </div>
                <button
                  type="button"
                  onClick={(e) => handleCopy(e, selectedOffer)}
                  aria-label={`Copy ${selectedOffer.code}`}
                  className="text-[#005445]/75 dark:text-foreground/75 hover:text-[#005445] transition-colors shrink-0 inline-flex items-center gap-1 text-xs font-semibold"
                >
                  {copiedId === selectedOffer.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span className="text-emerald-600">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>

              <ul className="space-y-1.5">
                {selectedOffer.terms.map((t, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs text-[#005445]/85 dark:text-foreground/80">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <button
                  type="button"
                  onClick={(e) => handleCopy(e, selectedOffer)}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-[#005445]/20 dark:border-white/15 text-xs font-bold text-[#005445] dark:text-foreground hover:bg-[#005445]/5 transition-colors"
                >
                  Copy Code
                </button>
                <Link
                  to={selectedOffer.ctaLink}
                  onClick={() => setSelectedOffer(null)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#005445] via-[#173c29] to-[#23583c] hover:from-[#123021] hover:to-[#2b6b49] text-[#E5F76D] text-xs font-bold shadow-[0_8px_20px_-4px_rgba(13,35,24,0.45)] transition-all"
                >
                  <span>Book Now</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
};

export default OffersSection;
