import { useMemo, useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getLinkInBioPageBySlug, formatPrice } from "@/lib/supabase-helpers";
import { parseListingDiscountConfig } from "@/lib/discounts";
import type { BookingDetails } from "@/types/booking";
import { calculateLongStayPricing } from "@/lib/pricing";
import {
  Globe, Instagram, Facebook, Twitter, Mail, Phone, MapPin, Youtube,
  ArrowUpRight, ChevronLeft, Star, Users, BedDouble, Bath,
  CalendarDays, Minus, Plus, Share2, Heart, MoreHorizontal,
  Wifi, Tv, Coffee, Wind, Utensils, Snowflake, Dumbbell, ParkingCircle, Camera,
  type LucideIcon,
} from "lucide-react";
import logo from "@/assets/logo.png";
import logoLight from "@/assets/logo-light.png";
import { differenceInDays, format, addDays, startOfDay } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import Header from "@/components/Header";
import Marquee from "@/components/Marquee";
import { LinkInBioCardItem, type LinkInBioCardStyle, type PriorityLinkStyles, DEFAULT_PRIORITY_STYLES } from "@/components/LinkInBioCardItem";
import { captureReferral } from "@/lib/referral";
import airportCarImg from "@/assets/pill-car-motion.jpg";
import outstationCarImg from "@/assets/car.jpeg";
import resortStayImg from "@/assets/resort.jpg";

const SERVICE_FALLBACK_IMAGES: Record<string, string> = {
  "svc-airport-cabs": airportCarImg,
  "svc-outstation-cabs": outstationCarImg,
  "svc-cab-packages": "/cab-spots/coorg.jpg",
  "svc-stays": resortStayImg,
};

function getServiceFallbackImage(item: { id?: string; url?: string; title?: string }): string | undefined {
  if (item.id && SERVICE_FALLBACK_IMAGES[item.id]) return SERVICE_FALLBACK_IMAGES[item.id];
  const url = (item.url || "").toLowerCase();
  const title = (item.title || "").toLowerCase();
  if (url.includes("premium-cabs") || url.includes("airport") || title.includes("airport")) return airportCarImg;
  if (url.includes("cab-packages") || title.includes("curated") || title.includes("package")) return "/cab-spots/coorg.jpg";
  if (url === "/" || url.includes("outstation") || url.includes("/cabs") || title.includes("outstation") || title.includes("cab")) return outstationCarImg;
  if (url.includes("stays") || title.includes("stay")) return resortStayImg;
  return undefined;
}

function resolveServiceImage(item: { id?: string; url?: string; title?: string; image?: string }): string | undefined {
  const fallback = getServiceFallbackImage(item);
  const raw = item.image?.trim();
  if (!raw) return fallback;
  // Saved DB records often hold stale Vite bundle URLs (/assets/foo-OLDHASH.jpg or /src/assets/...)
  const isStaleBundleUrl =
    raw.startsWith("/src/assets/") ||
    raw.startsWith("/assets/") ||
    /^https?:\/\/localhost[:/]/i.test(raw);
  if (isStaleBundleUrl && fallback) return fallback;
  return raw;
}

// ── Types ─────────────────────────────────────────────────────────────────

interface LinkInBioSettings {
  businessName: string; tagline: string; bio: string;
  theme: "forest" | "minimal" | "luxury" | "electric";
  linkStyle?: LinkInBioCardStyle;
  priorityStyles?: Partial<PriorityLinkStyles>;
  showEmail: boolean; showPhone: boolean; showLocation: boolean;
  instagram: string; facebook: string; twitter: string; website: string;
  youtube: string; email: string;
  featuredListings: string[];
}

interface Listing {
  id: string; title: string; location: string; images: string[];
  type: string; unit: string; price: number; discountedPrice: number;
  hostDiscountPercent: number; description?: string; rating?: number;
  total_reviews?: number; amenities?: any; currency?: string;
  host_id?: string; max_guests?: number; bedrooms?: number;
  bathrooms?: number; group_size?: number; seating_capacity?: number;
  brand?: string; model?: string; property_type?: string;
  long_stay_discount_7?: number; long_stay_discount_14?: number; long_stay_discount_30?: number;
}

// ── Themes ────────────────────────────────────────────────────────────────

const themes = {
  forest: { bg: "bg-gradient-to-br from-[#005445] to-[#0a4a32]", text: "text-white", socialChip: "bg-white/10 border-white/20", card: "bg-white/10 backdrop-blur-sm border-white/20", muted: "text-white/75", footer: "text-white/70 border-white/20", discount: "text-[#e5f76e]" },
  minimal: { bg: "bg-white", text: "text-gray-900", socialChip: "bg-gray-100 border-gray-200", card: "bg-gray-100/50 border-gray-200", muted: "text-gray-500", footer: "text-gray-600 border-gray-200", discount: "text-[#065f46]" },
  luxury: { bg: "bg-[#0a0a0a]", text: "text-white", socialChip: "bg-zinc-800 border-zinc-700", card: "bg-zinc-900 border-zinc-800", muted: "text-zinc-400", footer: "text-zinc-500 border-zinc-900", discount: "text-[#e5f76e]" },
  electric: { bg: "bg-[#e5f76e]", text: "text-[#065f46]", socialChip: "bg-[#065f46]/10 border-[#065f46]/20", card: "bg-white/50 border-[#065f46]/10", muted: "text-[#065f46]/70", footer: "text-[#065f46]/40 border-[#065f46]/10", discount: "text-[#065f46]" },
};

// ── Helpers ───────────────────────────────────────────────────────────────

const isNightBased = (t: string) => ["stay", "hotel", "resort"].includes(t);
const isDayBased = (t: string) => ["car", "bike"].includes(t);

const typeLabel = (t: string) => ({ stay: "Homestay", hotel: "Hotel", resort: "Resort", car: "Car Rental", bike: "Bike Rental", experience: "Tour Package" }[t] ?? t);

const getAmenityIcon = (amenity: string): LucideIcon => {
  const a = amenity.toLowerCase();
  if (a.includes("wifi") || a.includes("internet")) return Wifi;
  if (a.includes("tv") || a.includes("television")) return Tv;
  if (a.includes("coffee") || a.includes("kitchen")) return Coffee;
  if (a.includes("air") || a.includes("ac")) return Wind;
  if (a.includes("breakfast") || a.includes("meal")) return Utensils;
  if (a.includes("fridge") || a.includes("refrigerator")) return Snowflake;
  if (a.includes("gym") || a.includes("fitness")) return Dumbbell;
  if (a.includes("parking")) return ParkingCircle;
  if (a.includes("security") || a.includes("camera")) return Camera;
  return Wifi;
};

// ── Detail Screen matching marketplace layout ─────────────────────────────

function DetailScreen({
  listing, onBack, goToConfirm,
}: { listing: Listing; onBack: () => void; goToConfirm: (b: BookingDetails) => void; }) {
  const today = useMemo(() => startOfDay(new Date()), []);
  const tomorrow = useMemo(() => addDays(today, 1), []);
  const [pricingOption, setPricingOption] = useState<"daily" | "weekly" | "monthly">("weekly");
  const [checkIn, setCheckIn] = useState<Date>(tomorrow);
  const [checkOut, setCheckOut] = useState<Date>(addDays(tomorrow, 7));
  const [guests, setGuests] = useState(1);
  const [wishlisted, setWishlisted] = useState(false);
  const [imgIdx, setImgIdx] = useState(0);

  const getDurationDays = (o: "daily" | "weekly" | "monthly") =>
    o === "daily" ? 1 : o === "weekly" ? 7 : 30;

  useEffect(() => {
    setCheckOut(addDays(checkIn, getDurationDays(pricingOption)));
  }, [pricingOption, checkIn]);

  const symb = listing.currency === "INR" ? "₹" : "$";
  const pricePerUnit = listing.discountedPrice;
  const discountPct = listing.hostDiscountPercent;
  const imgs = listing.images?.filter(Boolean) ?? [];
  const amenities: string[] = Array.isArray(listing.amenities)
    ? listing.amenities
    : typeof listing.amenities === "object" && listing.amenities !== null
      ? Object.values(listing.amenities).flat() as string[]
      : [];

  let nights = 1;
  let unitLabel = "night";
  if (isNightBased(listing.type)) {
    nights = Math.max(differenceInDays(checkOut, checkIn), 1);
    unitLabel = nights === 1 ? "night" : "nights";
  } else if (isDayBased(listing.type)) {
    nights = Math.max(differenceInDays(checkOut, checkIn), 1);
    unitLabel = nights === 1 ? "day" : "days";
  } else {
    nights = guests;
    unitLabel = guests === 1 ? "guest" : "guests";
  }

  const basePrice = listing.price; // original price
  const pricing = calculateLongStayPricing(basePrice, nights, {
    discount7: listing.long_stay_discount_7 || 0,
    discount14: listing.long_stay_discount_14 || 0,
    discount30: listing.long_stay_discount_30 || 0,
  });
  const subtotal = pricing.finalTotal;
  
  // If there's an additional hostDiscountPercent (e.g. from general configuration), apply on top
  const hostDiscountAmount = Math.round((subtotal * discountPct) / 100);
  const serviceFee = 0;
  const total = subtotal - hostDiscountAmount + serviceFee;

  const maxG = listing.max_guests ?? listing.group_size ?? 10;
  const propType = listing.property_type ?? typeLabel(listing.type);

  const handleBook = () => {
    const booking: BookingDetails = {
      listingType: isNightBased(listing.type) ? "stay" : listing.type === "experience" ? "experience" : "vehicle",
      listingCouponType: ({ stay: "stays", hotel: "hotels", resort: "resorts", car: "cars", bike: "bikes", experience: "experiences" } as any)[listing.type],
      hostId: listing.host_id,
      listingTitle: listing.title,
      listingImage: imgs[0],
      currencySymbol: symb,
      unitLabel,
      unitPrice: basePrice,
      quantity: nights,
      startDate: checkIn.toISOString(),
      endDate: checkOut.toISOString(),
      description: `${nights} ${unitLabel} at ${listing.title}`,
      subtotal,
      discount: hostDiscountAmount,
      serviceFee,
      total,
      hostDiscountPercent: discountPct,
    };
    goToConfirm(booking);
  };

  return (
    <div
      className="fixed sm:absolute inset-0 z-10 bg-background text-foreground flex flex-col overflow-hidden"
      style={{ animation: "slideInUp 0.28s cubic-bezier(.4,0,.2,1)" }}
    >
      <style>{`
        @keyframes slideInUp { from { transform:translateY(100%); opacity:0; } to { transform:translateY(0); opacity:1; } }
        .thin-scrollbar::-webkit-scrollbar { width: 2px !important; }
        .thin-scrollbar::-webkit-scrollbar-track { background: transparent !important; }
        .thin-scrollbar::-webkit-scrollbar-thumb { background: rgba(150, 150, 150, 0.4) !important; border-radius: 4px !important; border: none !important; }
        .thin-scrollbar { scrollbar-width: thin !important; scrollbar-color: rgba(150, 150, 150, 0.4) transparent !important; }
      `}</style>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto thin-scrollbar">

        {/* ── Title & meta ── */}
        <div className="px-4 pt-4 pb-2">
          {/* Back */}
          <button
            onClick={onBack}
            className="flex items-center gap-1 text-xs text-muted-foreground mb-3 hover:text-foreground transition-colors"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Back
          </button>

          {/* Title */}
          <h1 className="text-xl font-bold text-foreground leading-tight mb-2">{listing.title}</h1>

          {/* Badge + location + rating row */}
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <Badge variant="outline" className="bg-accent/10 text-accent border-accent/30 text-[10px] font-semibold">
              {propType}
            </Badge>
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <MapPin className="h-3 w-3" />{listing.location}
            </span>
            <span className="text-xs flex items-center gap-1">
              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
              <span className="font-semibold text-foreground">{Number(listing.rating ?? 0).toFixed(1)}</span>
              <span className="text-muted-foreground">({listing.total_reviews ?? 0} reviews)</span>
            </span>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2 mb-4">
            {[
              { icon: <Share2 className="h-3.5 w-3.5" />, onClick: undefined },
              {
                icon: <Heart className={`h-3.5 w-3.5 ${wishlisted ? "fill-destructive text-destructive" : ""}`} />,
                onClick: () => setWishlisted(w => !w),
              },
              { icon: <MoreHorizontal className="h-3.5 w-3.5" />, onClick: undefined },
            ].map((btn, i) => (
              <button
                key={i}
                onClick={btn.onClick}
                className={`h-8 w-8 rounded-full border border-border flex items-center justify-center text-muted-foreground hover:bg-secondary transition-colors ${i === 1 && wishlisted ? "bg-destructive/10 border-destructive/30" : ""}`}
              >
                {btn.icon}
              </button>
            ))}
          </div>
        </div>

        {/* ── Image ── */}
        <div className="mx-4 mb-4 relative rounded-2xl overflow-hidden bg-muted" style={{ height: "180px" }}>
          {imgs.length > 0 ? (
            <img src={imgs[imgIdx]} alt={listing.title} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-muted-foreground text-xs">No image</div>
          )}
          {imgs.length > 1 && (
            <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1">
              {imgs.slice(0, 5).map((_, i) => (
                <button key={i} onClick={() => setImgIdx(i)}
                  className={`h-1.5 rounded-full transition-all ${i === imgIdx ? "w-4 bg-white" : "w-1.5 bg-white/60"}`}
                />
              ))}
            </div>
          )}
        </div>

        {/* ── Property specs ── */}
        <div className="px-4 pb-4 border-b border-border">
          <h2 className="text-sm font-semibold text-foreground mb-2">
            {isNightBased(listing.type) ? `Entire ${propType} Details` :
              isDayBased(listing.type) ? "Vehicle Details" : "Tour Package Details"}
          </h2>
          <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            {listing.max_guests && (
              <span className="flex items-center gap-1.5"><Users className="h-3.5 w-3.5" />{listing.max_guests} Guests</span>
            )}
            {listing.bedrooms && (
              <span className="flex items-center gap-1.5"><BedDouble className="h-3.5 w-3.5" />{listing.bedrooms} {listing.bedrooms === 1 ? "Bedroom" : "Bedrooms"}</span>
            )}
            {listing.bathrooms && (
              <span className="flex items-center gap-1.5"><Bath className="h-3.5 w-3.5" />{listing.bathrooms} Private {listing.bathrooms === 1 ? "bath" : "baths"}</span>
            )}
            {listing.seating_capacity && (
              <span className="flex items-center gap-1.5"><Users className="h-3.5 w-3.5" />{listing.seating_capacity} Seats</span>
            )}
            {listing.group_size && (
              <span className="flex items-center gap-1.5"><Users className="h-3.5 w-3.5" />Group of {listing.group_size}</span>
            )}
            {(listing.brand || listing.model) && (
              <span className="flex items-center gap-1.5">{[listing.brand, listing.model].filter(Boolean).join(" ")}</span>
            )}
          </div>
        </div>


        {/* ── Amenities ── */}
        {amenities.length > 0 && (
          <div className="px-4 py-4 border-b border-border">
            <h2 className="text-sm font-semibold text-foreground mb-3">What this place offers</h2>
            <div className="grid grid-cols-2 gap-2">
              {amenities.slice(0, 6).map((a: string, i: number) => {
                const Icon = getAmenityIcon(a);
                return (
                  <div key={i} className="flex items-center gap-1.5 text-xs text-foreground">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span>{a}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Booking Panel (marketplace style) ── */}
        <div className="mx-4 my-4 border border-border rounded-2xl p-3 bg-card shadow-sm">

          {/* Price */}
          <div className="mb-2">
            <span className="text-xl font-bold text-foreground">{symb}{basePrice.toLocaleString()}</span>
            <span className="text-xs text-muted-foreground font-medium">/{isNightBased(listing.type) ? "Night" : isDayBased(listing.type) ? "Day" : "Person"}</span>
          </div>

          {/* Stay summary */}
          {!listing.type.includes("experience") && (
            <div className="bg-secondary/50 rounded-lg px-2.5 py-2 mb-3">
              <p className="text-xs text-foreground">
                <span className="font-bold">{nights} {unitLabel}</span>
                <span className="text-muted-foreground"> in {listing.title}</span>
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                {format(checkIn, "MMM dd, yyyy")} - {format(checkOut, "MMM dd, yyyy")}
              </p>
            </div>
          )}

          {/* Date pickers + Guests — identical to StayBookingPanel */}
          <div className="grid grid-cols-3 gap-1.5 mb-3">
            {/* Check-in / pickup */}
            <div>
              <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">
                {isNightBased(listing.type) ? "Check in" : isDayBased(listing.type) ? "Pickup" : "Date"}
              </label>
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    className={cn(
                      "w-full flex items-center h-9 rounded-full border border-border px-2 gap-1 text-left bg-background text-xs",
                      !checkIn && "text-muted-foreground"
                    )}
                  >
                    <CalendarDays className="h-3.5 w-3.5 text-accent flex-shrink-0" />
                    <span className="truncate">{checkIn ? format(checkIn, "MMM dd") : "Select"}</span>
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start" style={{ zIndex: 9999 }}>
                  <Calendar
                    mode="single"
                    selected={checkIn}
                    onSelect={(d) => d && setCheckIn(d)}
                    disabled={(d) => d < today}
                    initialFocus
                    className={cn("p-3 pointer-events-auto")}
                  />
                </PopoverContent>
              </Popover>
            </div>

            {/* Check-out / drop-off */}
            {listing.type !== "experience" ? (
              <div>
                <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">
                  {isNightBased(listing.type) ? "Check out" : "Drop-off"}
                </label>
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      className={cn(
                        "w-full flex items-center h-9 rounded-full border border-border px-2 gap-1 text-left bg-background text-xs",
                        !checkOut && "text-muted-foreground"
                      )}
                    >
                      <CalendarDays className="h-3.5 w-3.5 text-accent flex-shrink-0" />
                      <span className="truncate">{checkOut ? format(checkOut, "MMM dd") : "Select"}</span>
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start" style={{ zIndex: 9999 }}>
                    <Calendar
                      mode="single"
                      selected={checkOut}
                      onSelect={(d) => d && setCheckOut(d)}
                      disabled={(d) => isNightBased(listing.type) ? d <= checkIn : d < checkIn}
                      initialFocus
                      className={cn("p-3 pointer-events-auto")}
                    />
                  </PopoverContent>
                </Popover>
              </div>
            ) : (
              <div /> /* placeholder */
            )}

            {/* Guests */}
            <div>
              <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">Guests</label>
              <div className="flex items-center justify-between h-9 border border-border rounded-full px-2 bg-background">
                <button
                  onClick={() => setGuests(g => Math.max(1, g - 1))}
                  disabled={guests <= 1}
                  className="h-6 w-6 rounded flex items-center justify-center text-muted-foreground hover:bg-secondary disabled:opacity-30 transition-colors"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="text-sm font-semibold text-foreground">{guests}</span>
                <button
                  onClick={() => setGuests(g => Math.min(maxG, g + 1))}
                  disabled={guests >= maxG}
                  className="h-6 w-6 rounded flex items-center justify-center text-accent hover:bg-accent/10 disabled:opacity-30 transition-colors"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>


          {/* Pricing Summary */}
          <div className="bg-secondary/20 rounded-xl p-3 mb-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Original Price:</span>
              <span className={pricing.discountPercent > 0 ? "line-through text-muted-foreground" : "font-semibold text-foreground"}>
                {symb}{pricing.originalTotal.toLocaleString()}
              </span>
            </div>
            
            {pricing.discountPercent > 0 && (
              <>
                <div className="flex justify-between text-sm text-green-600 font-medium bg-green-50 p-1.5 rounded">
                  <span>{pricing.discountPercent}% Long Stay Discount Applied</span>
                  <span>-{symb}{pricing.discountAmount.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-sm font-semibold text-foreground">
                  <span>Final Price:</span>
                  <span>{symb}{pricing.finalTotal.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-xs text-accent font-bold">
                  <span>You Save:</span>
                  <span>{symb}{pricing.discountAmount.toLocaleString()}</span>
                </div>
              </>
            )}
          </div>

          {/* Book Now button */}
          <button
            onClick={handleBook}
            className="w-full bg-primary hover:bg-primary/90 text-primary-foreground h-10 rounded-full text-sm font-bold transition-colors"
          >
            Book Now
          </button>
          <p className="text-[10px] text-center text-muted-foreground mt-1.5 mb-3">You won't be charged yet</p>

          {/* Price breakdown */}
          <div className="space-y-1.5 pt-3 border-t border-border">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">{symb}{basePrice.toLocaleString()} × {nights} {unitLabel}</span>
              <span className="text-foreground font-medium">{symb}{pricing.originalTotal.toLocaleString()}</span>
            </div>
            {pricing.discountPercent > 0 && (
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Long stay discount ({pricing.discountPercent}%)</span>
                <span className="text-accent font-medium">-{symb}{pricing.discountAmount.toLocaleString()}</span>
              </div>
            )}
            {discountPct > 0 && (
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Host discount ({discountPct}%)</span>
                <span className="text-accent font-medium">-{symb}{hostDiscountAmount.toLocaleString()}</span>
              </div>
            )}
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Service fee</span>
              <span className="text-foreground font-medium">{symb}{serviceFee}</span>
            </div>
            <div className="flex justify-between text-xs font-bold pt-2 border-t border-border">
              <span className="text-foreground">Total before taxes</span>
              <span className="text-foreground">{symb}{total.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Bottom padding */}
        <div className="h-4" />

        {/* Footer inside Detail View */}
        <div className="mt-4 pt-4 pb-8 text-center border-t border-border space-y-2">
          <div className="flex items-center justify-center gap-1.5">
            <span className="text-[10px] text-muted-foreground uppercase font-semibold">Powered by</span>
            <a href="/" className="hover:opacity-80 transition-opacity">
              <img src={logo} alt="Xplorwing" className="h-4 dark:hidden" />
              <img src={logoLight} alt="Xplorwing" className="h-4 hidden dark:block" />
            </a>
          </div>
          <p className="text-[10px] opacity-60 text-muted-foreground">
            &copy; {new Date().getFullYear()} WINGSNNESTS ECO SOLUTIONS PVT LTD. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────

export default function PublicLinkInBio() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [selectedListing, setSelectedListing] = useState<Listing | null>(null);

  const withDiscount = (basePrice: number, rawDiscounts: unknown) => {
    const { hostDiscountPercent } = parseListingDiscountConfig(rawDiscounts as any);
    const discountedPrice = Math.max(0, basePrice - (basePrice * hostDiscountPercent) / 100);
    return { price: basePrice, discountedPrice, hostDiscountPercent };
  };

  const { data: page, isLoading } = useQuery({
    queryKey: ["link-in-bio-public", slug],
    queryFn: () => getLinkInBioPageBySlug(slug!),
    enabled: !!slug,
  });

  const { data: hostProfile } = useQuery({
    queryKey: ["link-in-bio-host-profile", page?.user_id],
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("profile_image, full_name").eq("id", page!.user_id).maybeSingle();
      return data;
    },
    enabled: !!page?.user_id,
  });

  const settings = useMemo(() => {
    if (!page?.settings || typeof page.settings !== "object" || Array.isArray(page.settings)) return null;
    return page.settings as unknown as LinkInBioSettings;
  }, [page]);

  const featuredIds = settings?.featuredListings ?? [];
  const hostUserId = page?.user_id;
  const creatorRefCode = (page as any)?.referral_code as string | undefined;
  const creatorItems = useMemo(() => {
    const raw = (page as any)?.featured_platform_items;
    if (!raw || typeof raw !== "object") return null;
    const ownTrips = Array.isArray(raw.ownTrips) ? raw.ownTrips : [];
    const otherTrips = Array.isArray(raw.otherTrips) ? raw.otherTrips : [];
    const services = Array.isArray(raw.services) ? raw.services : [];
    if (ownTrips.length === 0 && otherTrips.length === 0 && services.length === 0) return null;
    return { ownTrips, otherTrips, services };
  }, [page]);

  const withCreatorRef = (url: string) => {
    let fixed = url || "/";
    if (fixed.startsWith("/packages/")) fixed = fixed.replace("/packages/", "/experiences/");
    if (fixed === "/airport-cabs") fixed = "/premium-cabs";
    if (fixed === "/outstation-cabs") fixed = "/";
    if (!creatorRefCode) return fixed;
    const sep = fixed.includes("?") ? "&" : "?";
    return `${fixed}${sep}ref=${encodeURIComponent(creatorRefCode)}`;
  };

  const { data: listings = [] } = useQuery<Listing[]>({
    queryKey: ["link-in-bio-public-listings", featuredIds, hostUserId],
    queryFn: async () => {
      const staysCols = "id,title,location,price_per_night,images,availability_status,discounts,description,rating,total_reviews,amenities,currency,host_id,max_guests,bedrooms,bathrooms,property_type,long_stay_discount_7,long_stay_discount_14,long_stay_discount_30";
      const carsCols = "id,title,location,price_per_day,images,availability_status,discounts,description,rating,total_reviews,amenities,currency,host_id,seating_capacity,brand,model,long_stay_discount_7,long_stay_discount_14,long_stay_discount_30";
      const bikesCols = "id,title,location,price_per_day,images,availability_status,discounts,description,rating,total_reviews,currency,host_id,brand,model,long_stay_discount_7,long_stay_discount_14,long_stay_discount_30";
      const expCols = "id,title,location,price_per_person,images,availability_status,discounts,description,rating,total_reviews,currency,host_id,group_size,long_stay_discount_7,long_stay_discount_14,long_stay_discount_30";
      const hotelCols = "id,title,location,price_per_night,images,availability_status,discounts,description,rating,total_reviews,currency,host_id,long_stay_discount_7,long_stay_discount_14,long_stay_discount_30";

      const byId = featuredIds.length > 0;

      const [stays, hotels, resorts, cars, bikes, experiences] = await Promise.all([
        byId ? supabase.from("stays").select(staysCols).in("id", featuredIds)
          : supabase.from("stays").select(staysCols).eq("host_id", hostUserId!).eq("availability_status", true),
        byId ? (supabase as any).from("hotels").select(hotelCols).in("id", featuredIds)
          : (supabase as any).from("hotels").select(hotelCols).eq("host_id", hostUserId!).eq("availability_status", true),
        byId ? (supabase as any).from("resorts").select(hotelCols).in("id", featuredIds)
          : (supabase as any).from("resorts").select(hotelCols).eq("host_id", hostUserId!).eq("availability_status", true),
        byId ? supabase.from("cars").select(carsCols).in("id", featuredIds)
          : supabase.from("cars").select(carsCols).eq("host_id", hostUserId!).eq("availability_status", true),
        byId ? supabase.from("bikes").select(bikesCols).in("id", featuredIds)
          : supabase.from("bikes").select(bikesCols).eq("host_id", hostUserId!).eq("availability_status", true),
        byId ? supabase.from("experiences").select(expCols).in("id", featuredIds)
          : supabase.from("experiences").select(expCols).eq("host_id", hostUserId!).eq("availability_status", true),
      ]);

      return [
        ...(stays.data ?? []).map((i: any) => ({ ...i, type: "stay", unit: "/night", ...withDiscount(Number(i.price_per_night), i.discounts) })),
        ...((hotels.data ?? []) as any[]).map((i) => ({ ...i, type: "hotel", unit: "/night", ...withDiscount(Number(i.price_per_night), i.discounts) })),
        ...((resorts.data ?? []) as any[]).map((i) => ({ ...i, type: "resort", unit: "/night", ...withDiscount(Number(i.price_per_night), i.discounts) })),
        ...(cars.data ?? []).map((i: any) => ({ ...i, type: "car", unit: "/day", ...withDiscount(Number(i.price_per_day), i.discounts) })),
        ...(bikes.data ?? []).map((i: any) => ({ ...i, type: "bike", unit: "/day", ...withDiscount(Number(i.price_per_day), i.discounts) })),
        ...(experiences.data ?? []).map((i: any) => ({ ...i, type: "experience", unit: "/person", ...withDiscount(Number(i.price_per_person), i.discounts) })),
      ] as Listing[];
    },
    enabled: !!hostUserId,
  });

  if (isLoading) {
    return (
      <>
        <div className="min-h-screen flex items-center justify-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary" />
        </div>
      </>
    );
  }
  if (!page || !settings) {
    return (
      <>
        <div className="min-h-screen flex items-center justify-center text-muted-foreground">Link not found.</div>
      </>
    );
  }

  const T = themes[settings.theme] ?? themes.forest;

  const formatSocialLink = (val: string, type: "ig" | "fb" | "tw" | "yt" | "email" | "web") => {
    if (!val) return "";
    if (val.startsWith("http") || val.startsWith("mailto:")) return val;
    const clean = val.startsWith("@") ? val.slice(1) : val;
    if (type === "ig") return `https://instagram.com/${clean}`;
    if (type === "fb") return `https://facebook.com/${clean}`;
    if (type === "tw") return `https://twitter.com/${clean}`;
    if (type === "yt") return `https://youtube.com/@${clean}`;
    if (type === "email") return `mailto:${val}`;
    return val.startsWith("www") ? `https://${val}` : `https://${val}`;
  };

  return (
    <>
      <div className="min-h-screen sm:bg-stone-100 sm:dark:bg-stone-900 sm:flex sm:items-center sm:justify-center sm:p-6">
        <div
          className={`w-full min-h-screen sm:min-h-0 sm:h-[667px] sm:max-w-[375px] sm:rounded-3xl sm:border-[8px] sm:border-gray-900/90 sm:overflow-hidden sm:shadow-2xl shadow-none relative bg-background ${
            selectedListing ? "h-screen overflow-hidden" : ""
          }`}
        >
          <div
            className={`w-full min-h-screen sm:min-h-0 sm:h-full flex flex-col ${T.bg} ${T.text} relative ${
              selectedListing
                ? "overflow-hidden"
                : "sm:overflow-y-auto sm:thin-scrollbar scroll-smooth"
            }`}
            style={{ WebkitOverflowScrolling: "touch" }}
          >

            {/* ── Detail screen overlaid ── */}
            {selectedListing && (
              <DetailScreen
                listing={selectedListing}
                onBack={() => setSelectedListing(null)}
                goToConfirm={(booking) => navigate("/confirm-and-pay", { state: { booking } })}
              />
            )}

            {/* ── Main bio content + non-sticky footer ── */}
            <div className="flex-1 flex flex-col">
              <div className="px-3 py-5 flex-1">
                {/* Profile */}
                <div className="text-center mb-5">
                  <div className="w-24 h-24 mx-auto rounded-full bg-white/20 border-4 border-white/30 overflow-hidden mb-4 flex items-center justify-center text-3xl font-bold">
                    {hostProfile?.profile_image
                      ? <img src={hostProfile.profile_image} alt={settings.businessName} className="w-full h-full object-cover" />
                      : settings.businessName?.charAt(0)?.toUpperCase() || "X"}
                  </div>
                  <h1 className="text-3xl font-bold">{settings.businessName}</h1>
                  <p className={`mt-1 text-sm ${T.muted}`}>{settings.tagline}</p>
                  <p className={`mt-3 text-xs ${T.muted} px-4`}>{settings.bio}</p>
                  <div className="flex items-center justify-center gap-1.5 mt-3">
                    <p className={`text-[10px] flex items-center gap-1.5 ${T.muted}`}>
                      <Phone className="h-3 w-3" />
                      Phone available after booking
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-3 mt-3">
                    {settings.instagram && (
                      <a href={formatSocialLink(settings.instagram, "ig")} target="_blank" rel="noopener noreferrer" className={`p-2 rounded-full border ${T.socialChip} hover:opacity-80 transition-opacity`}>
                        <Instagram className="h-4 w-4" />
                      </a>
                    )}
                    {settings.facebook && (
                      <a href={formatSocialLink(settings.facebook, "fb")} target="_blank" rel="noopener noreferrer" className={`p-2 rounded-full border ${T.socialChip} hover:opacity-80 transition-opacity`}>
                        <Facebook className="h-4 w-4" />
                      </a>
                    )}
                    {settings.twitter && (
                      <a href={formatSocialLink(settings.twitter, "tw")} target="_blank" rel="noopener noreferrer" className={`p-2 rounded-full border ${T.socialChip} hover:opacity-80 transition-opacity`}>
                        <Twitter className="h-4 w-4" />
                      </a>
                    )}
                    {settings.youtube && (
                      <a href={formatSocialLink(settings.youtube, "yt")} target="_blank" rel="noopener noreferrer" className={`p-2 rounded-full border ${T.socialChip} hover:opacity-80 transition-opacity`}>
                        <Youtube className="h-4 w-4" />
                      </a>
                    )}
                    {settings.email && (
                      <a href={formatSocialLink(settings.email, "email")} className={`p-2 rounded-full border ${T.socialChip} hover:opacity-80 transition-opacity`}>
                        <Mail className="h-4 w-4" />
                      </a>
                    )}
                    {settings.website && (
                      <a href={formatSocialLink(settings.website, "web")} target="_blank" rel="noopener noreferrer" className={`p-2 rounded-full border ${T.socialChip} hover:opacity-80 transition-opacity`}>
                        <Globe className="h-4 w-4" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Creator Priority Showcase (Own Trips → Other Experiences/Flocks → Other Services) */}
                {creatorItems && (
                  <div className="space-y-4">
                    {[
                      {
                        key: "ownTrips",
                        label: "My Hosted Trips",
                        items: creatorItems.ownTrips,
                        style: settings.priorityStyles?.ownTrips ?? settings.linkStyle ?? DEFAULT_PRIORITY_STYLES.ownTrips,
                        badge: "Hosted",
                      },
                      {
                        key: "otherTrips",
                        label: "Curated Experiences & Group Trips",
                        items: creatorItems.otherTrips,
                        style: settings.priorityStyles?.otherTrips ?? settings.linkStyle ?? DEFAULT_PRIORITY_STYLES.otherTrips,
                        badge: undefined,
                      },
                      {
                        key: "services",
                        label: "Cabs, Stays & Travel Services",
                        items: creatorItems.services,
                        style: settings.priorityStyles?.services ?? settings.linkStyle ?? DEFAULT_PRIORITY_STYLES.services,
                        badge: undefined,
                      },
                    ]
                      .filter((g) => g.items.length > 0)
                      .map((group) => (
                        <div key={group.key} className="space-y-2">
                          <p className={`text-[11px] font-bold uppercase tracking-wider px-1 ${T.muted}`}>
                            {group.label}
                          </p>
                          <div className={group.style === "two_col_card" ? "grid grid-cols-2 gap-2.5" : "space-y-2.5"}>
                            {group.items.map((item: any) => (
                              <a
                                key={`${group.key}-${item.id}`}
                                href={withCreatorRef(item.url)}
                                onClick={() => {
                                  if (creatorRefCode) captureReferral(creatorRefCode);
                                }}
                                className="block w-full text-left"
                              >
                                <LinkInBioCardItem
                                  styleMode={group.style}
                                  title={item.title}
                                  subtitle={item.subtitle}
                                  image={resolveServiceImage(item)}
                                  fallbackImage={getServiceFallbackImage(item)}
                                  priceText={item.priceLabel}
                                  cardClass={T.card}
                                  mutedClass={T.muted}
                                  discountClass={T.discount}
                                  badgeText={group.badge}
                                />
                              </a>
                            ))}
                          </div>
                        </div>
                      ))}
                  </div>
                )}

                {/* Listings */}
                <div className={settings.linkStyle === "two_col_card" ? "grid grid-cols-2 gap-2.5" : "space-y-2.5"}>
                  {listings.map((listing) => (
                    <button
                      key={`${listing.type}-${listing.id}`}
                      onClick={() => setSelectedListing(listing)}
                      className="w-full text-left"
                    >
                      <LinkInBioCardItem
                        styleMode={settings.linkStyle ?? "compact"}
                        title={listing.title}
                        subtitle={listing.location}
                        image={listing.images?.[0]}
                        priceText={`${formatPrice(listing.discountedPrice)} ${listing.unit}`}
                        discountText={listing.hostDiscountPercent > 0 ? `−${listing.hostDiscountPercent}%` : undefined}
                        cardClass={T.card}
                        mutedClass={T.muted}
                        discountClass={T.discount}
                      />
                    </button>
                  ))}
                </div>
              </div>

              {/* ── Footer at bottom of content (non-sticky) ── */}
              <div className={`mt-auto pt-3 pb-5 text-center border-t ${T.footer}`}>
                <div className="flex items-center justify-center gap-1.5">
                  <span className="text-xs">Powered by</span>
                  <a href="/" className="hover:opacity-80 transition-opacity">
                    <img src={logo} alt="Xplorwing" className="h-4 dark:hidden" />
                    <img src={logoLight} alt="Xplorwing" className="h-4 hidden dark:block" />
                  </a>
                </div>
                <p className="text-[10px] opacity-60">
                  &copy; {new Date().getFullYear()} WINGSNNESTS ECO SOLUTIONS PVT LTD. All rights reserved.
                </p>
              </div>
            </div>

          </div>
        </div>
      </div>
    </>
  );
}
