import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, CheckCircle2, ChevronRight, Copy, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { OfferSealIcon } from "@/components/ui/offer-seal-icon";

const POPUP_COOKIE_NAME = "xplorwing_offers_popup_seen";
const ONE_WEEK_SECONDS = 7 * 24 * 60 * 60;

function hasCookie(name: string): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie.split(";").some((c) => c.trim().startsWith(`${name}=`));
}

function setSevenDayCookie(name: string, value: string) {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=${encodeURIComponent(value)}; max-age=${ONE_WEEK_SECONDS}; path=/; SameSite=Lax`;
}

interface FeaturedOfferData {
  code: string;
  title: string;
  description: string;
  benefitLabel: string;
  bullets: string[];
  ctaLink: string;
}

const HIDDEN_PREFIXES = ["/admin", "/host", "/hub", "/auth", "/login", "/signup", "/offers", "/kyc"];

export function FloatingOffersButton() {
  const location = useLocation();
  const { user, loading: authLoading } = useAuth();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [featured, setFeatured] = useState<FeaturedOfferData | null>(null);

  const isHiddenRoute = HIDDEN_PREFIXES.some((p) => location.pathname.startsWith(p));

  useEffect(() => {
    if (isHiddenRoute || authLoading) return;

    let active = true;
    async function loadFeatured() {
      try {
        const [{ data: pkgCoupons }, { data: hostCoupons }] = await Promise.all([
          supabase.from("public_coupons" as any).select("*"),
          supabase
            .from("host_coupons" as any)
            .select("*")
            .eq("is_platform_offer", true)
            .eq("is_active", true),
        ]);

        let pkgList: any[] = pkgCoupons || [];
        if (pkgList.length === 0) {
          const { data: direct } = await supabase
            .from("coupons" as any)
            .select("*")
            .eq("status", "active");
          const nowMs = Date.now();
          pkgList = (direct || []).filter(
            (c: any) => !c.valid_to || new Date(c.valid_to).getTime() >= nowMs
          );
        }

        const hostList = (hostCoupons || []).filter(
          (h: any) => !h.ends_at || new Date(h.ends_at).getTime() >= Date.now()
        );

        const explicitPkg = pkgList.find((c: any) => c.is_featured);
        const explicitHost = hostList.find((h: any) => h.is_featured);

        let chosen: FeaturedOfferData | null = null;
        if (explicitPkg || (!explicitHost && pkgList.length > 0)) {
          const c = explicitPkg || [...pkgList].sort((a, b) => Number(b.priority || 0) - Number(a.priority || 0))[0];
          const isFlat = c.type === "flat";
          const val = Number(c.value || 0);
          const isCredits = c.reward_type === "wing_credits";
          const benefitLabel = isFlat
            ? `${isCredits ? "+" : ""}₹${val.toLocaleString("en-IN")} ${isCredits ? "Credits" : "Off"}`
            : `${val}% ${isCredits ? "Credits" : "Off"}`;
          const bullets: string[] = [];
          if (c.min_pax && Number(c.min_pax) > 1) {
            bullets.push(`Valid for ${c.min_pax}+ travelers`);
          } else {
            bullets.push("Works on eligible Experience Packages");
          }
          if (c.min_booking_amount && Number(c.min_booking_amount) > 0) {
            bullets.push(`Min. booking ₹${Number(c.min_booking_amount).toLocaleString("en-IN")}`);
          } else {
            bullets.push("Instant savings at checkout");
          }
          chosen = {
            code: c.code,
            title: c.title || "Unlock exclusive offer",
            description:
              c.short_description ||
              `Apply code ${c.code} at checkout to enjoy ${benefitLabel} on your booking.`,
            benefitLabel,
            bullets,
            ctaLink: "/experiences",
          };
        } else if (explicitHost || hostList.length > 0) {
          const h = explicitHost || hostList[0];
          const isFlat = h.discount_type === "flat";
          const val = Number(isFlat ? h.discount_value ?? 0 : h.discount_percent ?? h.discount_value ?? 0);
          const benefitLabel = isFlat ? `₹${val.toLocaleString("en-IN")} Off` : `${val}% Off`;
          chosen = {
            code: h.code,
            title: h.title || "Unlock exclusive offer",
            description: `Use code ${h.code} at checkout and save ${benefitLabel} on Xplorwing.`,
            benefitLabel,
            bullets: ["Valid on eligible Xplorwing bookings", "Limited time platform offer"],
            ctaLink: "/offers",
          };
        }

        if (!active || !chosen) return;
        setFeatured(chosen);
        // Only auto-open once per 7 days for first-time, non-signed-in visitors
        if (!user && !hasCookie(POPUP_COOKIE_NAME)) {
          setOpen(true);
          setSevenDayCookie(POPUP_COOKIE_NAME, "1");
        }
      } catch {
        /* non-fatal */
      }
    }

    loadFeatured();
    return () => {
      active = false;
    };
  }, [isHiddenRoute, authLoading, user]);

  if (isHiddenRoute || !featured) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(featured.code);
    setCopied(true);
    toast.success(`Copied ${featured.code}`);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed bottom-20 lg:bottom-6 left-4 z-[75]">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.94 }}
            transition={{ duration: 0.22 }}
            className="relative mb-3 w-[310px] rounded-3xl bg-white p-5 shadow-[0_20px_50px_rgba(13,35,24,0.18)] border border-[#005445]/10 overflow-hidden"
          >
            {/* Soft top-right Xplorwing gradient glow */}
            <div
              className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full blur-2xl opacity-75"
              style={{
                background: "radial-gradient(circle, #E5F76D 0%, #4d9b6a 55%, transparent 80%)",
              }}
            />

            {/* Top row: scalloped offer seal + close button */}
            <div className="relative z-10 flex items-start justify-between mb-3.5">
              <OfferSealIcon className="h-11 w-11 drop-shadow-[0_6px_12px_rgba(13,35,24,0.28)]" />
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close featured coupon"
                className="p-1.5 rounded-full bg-white/80 backdrop-blur-sm text-[#005445]/70 hover:text-[#005445] hover:bg-white transition-colors shadow-sm"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Title + benefit pill */}
            <div className="relative z-10 flex flex-wrap items-center gap-2 mb-1.5">
              <h3 className="text-[15px] font-bold text-[#005445] leading-snug">
                {featured.title}
              </h3>
              <span className="px-2.5 py-0.5 rounded-full bg-[#E5F76D]/55 border border-[#005445]/10 text-[#005445] text-[11px] font-bold shrink-0">
                {featured.benefitLabel}
              </span>
            </div>

            {/* Description */}
            <p className="relative z-10 text-xs text-muted-foreground leading-relaxed mb-3.5 line-clamp-2">
              {featured.description}
            </p>

            {/* Code Input-style Box */}
            <div className="relative z-10 flex items-center justify-between gap-2 rounded-xl border border-[#005445]/12 bg-[#f8faf7] px-3.5 py-2.5 mb-3.5">
              <div className="text-xs truncate">
                <span className="text-muted-foreground mr-1.5">Code:</span>
                <strong className="font-bold text-[#005445] tracking-wide">{featured.code}</strong>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                aria-label={`Copy ${featured.code}`}
                className="text-[#005445]/70 hover:text-[#005445] transition-colors shrink-0"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>

            {/* Feature Checkmarks */}
            <ul className="relative z-10 space-y-1.5 mb-4">
              {featured.bullets.map((b, idx) => (
                <li key={idx} className="flex items-center gap-2 text-xs text-[#005445]/85">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  <span className="truncate">{b}</span>
                </li>
              ))}
            </ul>

            {/* Gradient CTA Button */}
            <Link
              to="/offers"
              onClick={() => setOpen(false)}
              className="relative z-10 w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#005445] via-[#173c29] to-[#23583c] hover:from-[#123021] hover:to-[#2b6b49] text-[#E5F76D] py-2.5 px-4 text-xs font-bold shadow-[0_8px_20px_-4px_rgba(13,35,24,0.45)] transition-all"
            >
              See All Coupons <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Toggle Featured Offer"
        title="Offers and Coupon Codes"
        className="hover:scale-105 active:scale-95 flex items-center justify-center transition-transform focus:outline-none"
      >
        {open ? (
          <span className="h-12 w-12 rounded-full bg-gradient-to-br from-[#245c3f] via-[#173c29] to-[#005445] text-[#E5F76D] border-2 border-[#E5F76D]/70 shadow-xl flex items-center justify-center">
            <X className="h-5 w-5" />
          </span>
        ) : (
          <OfferSealIcon className="h-14 w-14 drop-shadow-[0_10px_22px_rgba(13,35,24,0.38)]" />
        )}
      </button>
    </div>
  );
}
