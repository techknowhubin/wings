import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Marquee from "@/components/Marquee";
import { WingCreditsOffersBanner } from "@/components/WingCreditsOffersBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  ArrowLeft,
  BadgePercent,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Loader2,
  MessageCircle,
  Search,
  Sparkles,
  Tag,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

interface UnifiedOffer {
  id: string;
  code: string;
  title: string;
  description?: string;
  category: "Packages" | "Cabs" | "Stays" | "Wing Credits";
  badgeLabel: string;
  benefitLabel: string;
  validityLabel: string;
  isFeatured?: boolean;
  terms: string[];
  ctaLink: string;
  ctaLabel: string;
  isWingCredits?: boolean;
  minPax?: number | null;
}

function formatValidity(dateStr?: string | null): string {
  if (!dateStr) return "Valid indefinitely";
  const dt = new Date(dateStr);
  const diff = dt.getTime() - Date.now();
  if (diff <= 0) return "Expired";
  const threeDays = 3 * 86400_000;
  if (diff <= threeDays) {
    const d = Math.floor(diff / 86400_000);
    const h = Math.floor((diff % 86400_000) / 3600_000);
    return `Ends in ${d}d ${h}h`;
  }
  return `Valid till ${dt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`;
}

function mapHostCategory(types: string[] | null): "Packages" | "Cabs" | "Stays" {
  if (!types || types.length === 0) return "Stays";
  if (types.includes("experiences")) return "Packages";
  if (types.includes("cars") || types.includes("bikes")) return "Cabs";
  return "Stays";
}

const FILTERS = ["All", "Featured", "Packages", "Wing Credits", "Cabs", "Stays"] as const;

export default function Offers() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [offers, setOffers] = useState<UnifiedOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<(typeof FILTERS)[number]>("All");
  const [search, setSearch] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedOffer, setSelectedOffer] = useState<UnifiedOffer | null>(null);

  useEffect(() => {
    async function loadAllOffers() {
      setLoading(true);
      try {
        const [{ data: viewCoupons, error: viewErr }, { data: hostPlatform }] = await Promise.all([
          supabase.from("public_coupons" as any).select("*"),
          supabase
            .from("host_coupons" as any)
            .select("*")
            .eq("is_platform_offer", true)
            .eq("is_active", true),
        ]);

        let pkgCoupons: any[] = viewCoupons || [];
        if (viewErr || pkgCoupons.length === 0) {
          const { data: directCoupons } = await supabase
            .from("coupons" as any)
            .select("*")
            .eq("status", "active");
          if (directCoupons) {
            const nowMs = Date.now();
            pkgCoupons = directCoupons.filter(
              (c: any) => !c.valid_to || new Date(c.valid_to).getTime() >= nowMs
            );
          }
        }

        // Logged-in VIP host coupons
        let vipHostCoupons: any[] = [];
        if (user) {
          const { data: assigned } = await supabase
            .from("host_coupons" as any)
            .select("*, assignments!inner(user_id)")
            .eq("is_active", true)
            .eq("assignments.user_id", user.id);
          vipHostCoupons = assigned || [];
        }

        const mappedPkg: UnifiedOffer[] = [...pkgCoupons]
          .sort((a: any, b: any) => Number(b.priority || 0) - Number(a.priority || 0))
          .map((c: any) => {
            const isFlat = c.type === "flat";
            const val = Number(c.value || 0);
            const isCredits = c.reward_type === "wing_credits";
            const isBoth = c.reward_type === "both";
            const bonusCredits = Number(c.bonus_wing_credits || 0);
            const capText =
              !isFlat && c.max_discount_cap && Number(c.max_discount_cap) > 0
                ? ` (up to ₹${Number(c.max_discount_cap).toLocaleString("en-IN")})`
                : "";
            const baseLabel = isFlat
              ? `${isCredits ? "Earn" : "Save"} ₹${val.toLocaleString("en-IN")}${isCredits ? " Wing Credits" : " OFF"}`
              : `${isCredits ? "Earn" : "Save"} ${val}%${capText}${isCredits ? " Wing Credits" : " OFF"}`;
            const benefitLabel =
              isBoth && bonusCredits > 0
                ? `${baseLabel} + ${bonusCredits.toLocaleString("en-IN")} Credits`
                : baseLabel;

            return {
              id: `pkg-${c.id}`,
              code: c.code,
              title: c.title || benefitLabel,
              description: c.short_description || undefined,
              category: isCredits ? "Wing Credits" : "Packages",
              badgeLabel: isCredits
                ? "Wing Credits"
                : isBoth && bonusCredits > 0
                  ? "Discount + Credits"
                  : c.min_pax && Number(c.min_pax) > 1
                    ? `Group ${c.min_pax}+`
                    : "Packages",
              benefitLabel,
              validityLabel: formatValidity(c.valid_to),
              isFeatured: Boolean(c.is_featured),
              terms: [
                c.short_description,
                `Use code ${c.code} on Experience Packages.`,
                c.min_pax && Number(c.min_pax) > 1 ? `Requires ${c.min_pax} or more travelers.` : null,
                c.min_booking_amount && Number(c.min_booking_amount) > 0
                  ? `Minimum booking value: ₹${Number(c.min_booking_amount).toLocaleString("en-IN")}.`
                  : null,
                c.first_booking_only ? "Valid on first package booking only." : null,
                ...(c.terms_text ? String(c.terms_text).split(/\r?\n/) : []),
              ].filter(Boolean) as string[],
              ctaLink: "/experiences",
              ctaLabel: "Browse Packages",
              isWingCredits: isCredits || isBoth,
              minPax: c.min_pax ? Number(c.min_pax) : null,
            };
          });

        const seenHost = new Set<string>();
        const mappedHost: UnifiedOffer[] = [...(hostPlatform || []), ...vipHostCoupons]
          .filter((h: any) => {
            if (seenHost.has(h.id)) return false;
            seenHost.add(h.id);
            if (h.ends_at && new Date(h.ends_at) < new Date()) return false;
            if (h.usage_limit && h.used_count >= h.usage_limit) return false;
            return true;
          })
          .map((h: any) => {
            const cat = mapHostCategory(h.listing_types);
            const isFlat = h.discount_type === "flat";
            const val = Number(isFlat ? h.discount_value : h.discount_percent ?? h.discount_value ?? 0);
            const benefitLabel = isFlat ? `Save ₹${val.toLocaleString("en-IN")} OFF` : `Save ${val}% OFF`;
            return {
              id: `host-${h.id}`,
              code: h.code,
              title: h.title || benefitLabel,
              category: cat,
              badgeLabel: cat,
              benefitLabel,
              validityLabel: formatValidity(h.ends_at),
              isFeatured: Boolean(h.is_featured),
              terms: Array.isArray(h.terms) && h.terms.length > 0 ? h.terms : [`Use code ${h.code} at checkout.`],
              ctaLink: cat === "Cabs" ? "/outstation-cabs" : cat === "Packages" ? "/experiences" : "/stays",
              ctaLabel: cat === "Cabs" ? "Book a Cab" : cat === "Packages" ? "Browse Packages" : "Explore Stays",
            };
          });

        const combined = [...mappedPkg, ...mappedHost].sort(
          (a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured))
        );
        setOffers(combined);
      } catch (err) {
        console.error("[Offers] Failed to load offers:", err);
      } finally {
        setLoading(false);
      }
    }
    loadAllOffers();
  }, [user?.id]);

  const visibleFilters = useMemo(() => {
    return FILTERS.filter((filter) => {
      if (filter === "All") return true;
      if (filter === "Featured") return offers.some((o) => Boolean(o.isFeatured));
      if (filter === "Packages") {
        return offers.some((o) => o.category === "Packages" || o.isWingCredits);
      }
      return offers.some((o) => o.category === filter);
    });
  }, [offers]);

  useEffect(() => {
    if (!loading && !visibleFilters.includes(activeFilter)) {
      setActiveFilter("All");
    }
  }, [loading, visibleFilters, activeFilter]);

  const filteredOffers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return offers.filter((o) => {
      const matchesTab =
        activeFilter === "All" ||
        (activeFilter === "Featured" ? Boolean(o.isFeatured) : false) ||
        o.category === activeFilter ||
        (activeFilter === "Packages" && o.isWingCredits);
      const matchesSearch =
        !q ||
        o.code.toLowerCase().includes(q) ||
        o.title.toLowerCase().includes(q) ||
        (o.description || "").toLowerCase().includes(q);
      return matchesTab && matchesSearch;
    });
  }, [offers, activeFilter, search]);

  const handleCopy = (offer: UnifiedOffer) => {
    navigator.clipboard.writeText(offer.code);
    setCopiedId(offer.id);
    toast.success(`Copied code ${offer.code}`);
    setTimeout(() => setCopiedId((prev) => (prev === offer.id ? null : prev)), 2000);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f8faf7]">
      <Helmet>
        <title>Offers and Coupon Codes | Xplorwing</title>
        <meta
          name="description"
          content="Browse active Xplorwing promo codes, group discounts, and Wing Credits offers for curated packages, cabs, and stays."
        />
      </Helmet>

      <Marquee />
      <Header />

      <main className="flex-1 container mx-auto px-4 py-8 md:py-12 max-w-7xl space-y-8">
        <div>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-[#005445] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
        </div>

        {/* Hero Banner */}
        <section className="rounded-3xl bg-[#005445] text-white p-6 md:p-10 shadow-sm relative overflow-hidden">
          <div className="relative z-10 max-w-2xl space-y-3">
            <Badge className="bg-[#E5F76D] text-[#005445] font-bold hover:bg-[#E5F76D]">
              <Sparkles className="h-3 w-3 mr-1" /> Xplorwing Deals
            </Badge>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight">
              Offers and Coupon Codes
            </h1>
            <p className="text-white/80 text-sm md:text-base">
              Save on curated group experiences, unlock extra savings for groups, and earn Wing Credits on eligible bookings.
            </p>
          </div>
        </section>

        {/* Dynamic Wing Credits, Welcome Bonus & Referral Program */}
        <WingCreditsOffersBanner />

        {/* Filter Bar + Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 hide-scrollbar">
            {visibleFilters.map((filter) => {
              const active = activeFilter === filter;
              return (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setActiveFilter(filter)}
                  className={`whitespace-nowrap rounded-full px-4 py-2 text-xs md:text-sm font-semibold transition-colors border ${
                    active
                      ? "bg-[#005445] text-[#E5F76D] border-[#005445]"
                      : "bg-white text-[#005445]/80 border-[#005445]/15 hover:border-[#005445]/40"
                  }`}
                >
                  {filter}
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code or offer..."
              className="pl-9 rounded-full bg-white border-[#005445]/15"
            />
          </div>
        </div>

        {/* Coupons Grid */}
        {loading ? (
          <div className="flex justify-center items-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-[#005445]" />
          </div>
        ) : filteredOffers.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#005445]/10 p-12 text-center space-y-3">
            <Tag className="h-8 w-8 text-muted-foreground mx-auto" />
            <h2 className="text-lg font-bold text-[#005445]">No matching offers right now</h2>
            <p className="text-sm text-muted-foreground">
              Try switching category filters or explore our upcoming curated packages.
            </p>
            <Button asChild className="bg-[#005445] text-[#E5F76D] rounded-full">
              <Link to="/experiences">Explore Experiences</Link>
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredOffers.map((offer) => {
              const waText = `Use code ${offer.code} on Xplorwing (${offer.benefitLabel})! ${window.location.origin}${offer.ctaLink}`;
              const feat = Boolean(offer.isFeatured);
              return (
                <div
                  key={offer.id}
                  className="relative overflow-hidden rounded-2xl border p-5 flex flex-col justify-between gap-4 backdrop-blur-md shadow-none hover:-translate-y-1.5 transition-all duration-300 bg-white/55 border-[#005445]/[0.07] hover:bg-white/75 hover:border-[#005445]/12 hover:shadow-sm"
                >
                  <div className="relative z-10 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-8 w-8 rounded-full flex items-center justify-center bg-gradient-to-br from-[#e5fe96]/75 to-[#aef45f]/75 text-[#005445]">
                        <BadgePercent className="h-4 w-4" />
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          feat
                            ? "bg-[#005445] text-[#E5F76D]"
                            : "bg-[#e5fe96]/55 border border-[#005445]/8 text-[#005445]"
                        }`}>
                          {feat ? "★ Featured" : offer.badgeLabel}
                        </span>
                        <span className="text-[11px] font-semibold text-muted-foreground">
                          {offer.validityLabel}
                        </span>
                      </div>
                    </div>

                    <div>
                      <p className="text-base sm:text-lg font-black uppercase tracking-tight text-[#005445] dark:text-[#E5F76D] mb-0.5">{offer.benefitLabel}</p>
                      <h2 className="font-bold text-sm text-[#005445] leading-snug">{offer.title}</h2>
                    </div>

                    {offer.description && (
                      <p className="text-xs leading-relaxed text-muted-foreground">{offer.description}</p>
                    )}

                    {/* Frosted Coupon Code Button (Destinations Explore Now style) */}
                    <button
                      type="button"
                      onClick={() => handleCopy(offer)}
                      aria-label={`Copy ${offer.code}`}
                      className="w-full flex items-center justify-center gap-1.5 backdrop-blur-sm rounded-lg px-3 py-2 text-xs font-medium transition-colors bg-[#005445]/[0.06] hover:bg-[#005445]/[0.11] text-[#005445]"
                    >
                      {copiedId === offer.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                          <span className="font-bold">Copied {offer.code}!</span>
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

                    {offer.terms.slice(0, 2).length > 0 && (
                      <ul className="space-y-1">
                        {offer.terms.slice(0, 2).map((t, idx) => (
                          <li key={idx} className="flex items-center gap-1.5 text-xs text-[#005445]/80">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                            <span className="truncate">{t}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="relative z-10 flex items-center gap-2 pt-2">
                    <Button
                      asChild
                      size="sm"
                      variant="ghost"
                      className="flex-1 h-9 text-xs rounded-lg font-semibold backdrop-blur-sm border transition-all shadow-none bg-gradient-to-r from-[#e5fe96]/55 to-[#aef45f]/55 hover:from-[#e5fe96]/80 hover:to-[#aef45f]/80 text-[#005445] border-[#005445]/10"
                    >
                      <Link to={offer.ctaLink}>{offer.ctaLabel}</Link>
                    </Button>
                    <button
                      type="button"
                      onClick={() => setSelectedOffer(offer)}
                      className="px-3 h-9 rounded-lg border text-[11px] font-semibold text-[#005445] transition-colors bg-[#005445]/[0.04] hover:bg-[#005445]/[0.08] border-[#005445]/10"
                    >
                      T&amp;C
                    </button>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(waText)}`}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Share ${offer.code} on WhatsApp`}
                      className="h-9 w-9 rounded-lg border inline-flex items-center justify-center text-[#005445]/75 hover:text-[#005445] transition-colors bg-[#005445]/[0.04] hover:bg-[#005445]/[0.08] border-[#005445]/10"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <Dialog open={Boolean(selectedOffer)} onOpenChange={(o) => !o && setSelectedOffer(null)}>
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
                  onClick={() => handleCopy(selectedOffer)}
                  className="text-[#005445]/75 dark:text-foreground/75 hover:text-[#005445] transition-colors shrink-0 inline-flex items-center gap-1 text-xs font-semibold"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy</span>
                </button>
              </div>

              <ul className="space-y-1.5">
                {selectedOffer.terms.map((t, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs text-[#005445]/85 dark:text-foreground/80">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleCopy(selectedOffer)}
                  className="flex-1 rounded-xl border-[#005445]/20 text-xs font-bold"
                >
                  <Copy className="h-3.5 w-3.5 mr-1.5" /> Copy Code
                </Button>
                <Link
                  to={selectedOffer.ctaLink}
                  onClick={() => setSelectedOffer(null)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#005445] via-[#173c29] to-[#23583c] hover:from-[#123021] hover:to-[#2b6b49] text-[#E5F76D] text-xs font-bold shadow-[0_8px_20px_-4px_rgba(13,35,24,0.45)] transition-all"
                >
                  <span>{selectedOffer.ctaLabel}</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Footer />
    </div>
  );
}
