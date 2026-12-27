import { useEffect, useMemo, useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { Link, useSearchParams } from "react-router-dom";
import Header from "@/components/Header";
import Marquee from "@/components/Marquee";
import Footer from "@/components/Footer";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Camera,
  Check,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Facebook,
  Globe,
  IndianRupee,
  Instagram,
  Link2,
  Loader2,
  Mail,
  MapPin,
  Palette,
  Phone,
  Plus,
  QrCode,
  Save,
  Sparkles,
  TrendingUp,
  Twitter,
  Users,
  Youtube,
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { buildReferralLink } from "@/lib/referral";
import airportCarImg from "@/assets/pill-car-motion.jpg";
import outstationCarImg from "@/assets/car.jpeg";
import resortStayImg from "@/assets/resort.jpg";
import {
  DEFAULT_PRIORITY_STYLES,
  LINK_STYLE_OPTIONS,
  LinkInBioCardItem,
  type LinkInBioCardStyle,
  type PriorityLinkStyles,
} from "@/components/LinkInBioCardItem";

export interface CreatorFeaturedItem {
  id: string;
  kind: "experience" | "flock" | "cab_package" | "service" | "stay";
  title: string;
  subtitle?: string;
  image?: string;
  priceLabel?: string;
  url: string;
}

export interface CreatorPlatformItems {
  ownTrips: CreatorFeaturedItem[];
  otherTrips: CreatorFeaturedItem[];
  services: CreatorFeaturedItem[];
}

export const DEFAULT_PLATFORM_SERVICES: CreatorFeaturedItem[] = [
  {
    id: "svc-airport-cabs",
    kind: "service",
    title: "Airport Cabs (BLR Transfers)",
    subtitle: "Fixed fares · Zero surge · 24/7 pickups & drops",
    image: airportCarImg,
    url: "/premium-cabs",
  },
  {
    id: "svc-outstation-cabs",
    kind: "service",
    title: "Outstation Cabs",
    subtitle: "One-way & round-trip intercity rides",
    image: outstationCarImg,
    url: "/",
  },
  {
    id: "svc-cab-packages",
    kind: "service",
    title: "Curated Cab Packages",
    subtitle: "South India road trips with live route pricing",
    image: "/cab-spots/coorg.jpg",
    url: "/cab-packages",
  },
  {
    id: "svc-stays",
    kind: "service",
    title: "Stays, Hotels & Resorts",
    subtitle: "Handpicked stays across India",
    image: resortStayImg,
    url: "/stays",
  },
];

export default function CreatorDashboard() {
  const { user, getUserRole } = useAuth();
  const [searchParams] = useSearchParams();
  const paramPartnerId = searchParams.get("partnerId");

  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [partner, setPartner] = useState<any>(null);
  const [bioPageId, setBioPageId] = useState<string | null>(null);

  // Link-in-bio settings
  const [slug, setSlug] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [tagline, setTagline] = useState("Travel Creator & Trip Curator");
  const [bio, setBio] = useState("");
  const [theme, setTheme] = useState<"forest" | "minimal" | "luxury" | "electric">("forest");
  const [priorityStyles, setPriorityStyles] = useState<PriorityLinkStyles>(DEFAULT_PRIORITY_STYLES);
  const [instagram, setInstagram] = useState("");
  const [youtube, setYoutube] = useState("");
  const [facebook, setFacebook] = useState("");
  const [twitter, setTwitter] = useState("");
  const [website, setWebsite] = useState("");
  const [email, setEmail] = useState("");
  const [showEmail, setShowEmail] = useState(true);
  const [showPhone, setShowPhone] = useState(false);
  const [showLocation, setShowLocation] = useState(true);
  const [avatarUrl, setAvatarUrl] = useState<string>("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [platformItems, setPlatformItems] = useState<CreatorPlatformItems>({
    ownTrips: [],
    otherTrips: [],
    services: [DEFAULT_PLATFORM_SERVICES[0], DEFAULT_PLATFORM_SERVICES[2]],
  });
  const [savingBio, setSavingBio] = useState(false);

  // Catalog options
  const [experiences, setExperiences] = useState<CreatorFeaturedItem[]>([]);
  const [flocks, setFlocks] = useState<CreatorFeaturedItem[]>([]);
  const [cabPackages, setCabPackages] = useState<CreatorFeaturedItem[]>([]);
  const [catalogSearch, setCatalogSearch] = useState("");

  // Trip Organizer Manual P&L Ledgers
  const [ledgers, setLedgers] = useState<any[]>([]);
  const [optingIn, setOptingIn] = useState(false);

  // Manual Ledger Entry Form (for Admin / Organizer P&L)
  const [tripTitle, setTripTitle] = useState("");
  const [tripSource, setTripSource] = useState<"experience" | "flock" | "custom">("experience");
  const [departureDate, setDepartureDate] = useState("");
  const [travellerCount, setTravellerCount] = useState("10");
  const [grossCollected, setGrossCollected] = useState("50000");
  const [gstCredits, setGstCredits] = useState("4500");
  const [tripExpenses, setTripExpenses] = useState("22000");
  const [organizerExpenses, setOrganizerExpenses] = useState("3500");
  const [sharePct, setSharePct] = useState("40");
  const [savingLedger, setSavingLedger] = useState(false);

  useEffect(() => {
    getUserRole().then((r) => setIsAdmin(r === "admin"));
  }, [getUserRole]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        // 1. Load partner record
        let rp: any = null;
        if (paramPartnerId) {
          const { data } = await (supabase as any)
            .from("referral_partners")
            .select("*")
            .eq("id", paramPartnerId)
            .maybeSingle();
          rp = data;
        } else if (user?.id) {
          const { data } = await (supabase as any)
            .from("referral_partners")
            .select("*")
            .or(`owner_user_id.eq.${user.id},partner_email.eq.${user.email ?? ""}`)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          rp = data;
        }

        if (!active) return;
        setPartner(rp);
        if (rp) {
          setSharePct(String(rp.organizer_net_share_pct ?? 40));
          const defaultSlug =
            rp.link_in_bio_slug ||
            (rp.creator_handle || rp.business_name || rp.referral_id || "creator")
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/^-|-$/g, "");
          setSlug(defaultSlug);
          setBusinessName(rp.business_name || rp.partner_name || "Travel Creator");
          setEmail(rp.partner_email || user?.email || "");

          // 2. Load existing Link in Bio page
          const targetOwnerId = rp.owner_user_id || user?.id;
          let bioData: any = null;
          if (rp.id) {
            const { data: byPartner } = await (supabase as any)
              .from("link_in_bio_pages")
              .select("*")
              .eq("creator_partner_id", rp.id)
              .maybeSingle();
            bioData = byPartner;
          }
          if (!bioData && targetOwnerId) {
            const { data: byUser } = await (supabase as any)
              .from("link_in_bio_pages")
              .select("*")
              .eq("user_id", targetOwnerId)
              .maybeSingle();
            bioData = byUser;
          }
          if (bioData && active) {
            setBioPageId(bioData.id);
            if (bioData.slug) setSlug(bioData.slug);
            const s = bioData.settings || {};
            if (s.businessName) setBusinessName(s.businessName);
            if (s.tagline) setTagline(s.tagline);
            if (s.bio) setBio(s.bio);
            if (s.theme) setTheme(s.theme);
            if (s.priorityStyles) {
              setPriorityStyles({
                ownTrips: s.priorityStyles.ownTrips || s.linkStyle || DEFAULT_PRIORITY_STYLES.ownTrips,
                otherTrips: s.priorityStyles.otherTrips || s.linkStyle || DEFAULT_PRIORITY_STYLES.otherTrips,
                services: s.priorityStyles.services || s.linkStyle || DEFAULT_PRIORITY_STYLES.services,
              });
            } else if (s.linkStyle) {
              setPriorityStyles({
                ownTrips: s.linkStyle,
                otherTrips: s.linkStyle,
                services: s.linkStyle,
              });
            }
            if (s.instagram) setInstagram(s.instagram);
            if (s.youtube) setYoutube(s.youtube);
            if (s.facebook) setFacebook(s.facebook);
            if (s.twitter) setTwitter(s.twitter);
            if (s.website) setWebsite(s.website);
            if (s.email) setEmail(s.email);
            if (typeof s.showEmail === "boolean") setShowEmail(s.showEmail);
            if (typeof s.showPhone === "boolean") setShowPhone(s.showPhone);
            if (typeof s.showLocation === "boolean") setShowLocation(s.showLocation);
            if (bioData.featured_platform_items) {
              const fpi = bioData.featured_platform_items;
              const hydrateItem = (items: CreatorFeaturedItem[]) =>
                items.map((it) => {
                  const def = DEFAULT_PLATFORM_SERVICES.find((d) => d.id === it.id);
                  let url = it.url;
                  if (url.startsWith("/packages/")) url = url.replace("/packages/", "/experiences/");
                  if (url === "/airport-cabs") url = "/premium-cabs";
                  if (url === "/outstation-cabs") url = "/";
                  const rawImg = it.image?.trim();
                  const isStaleBundleUrl =
                    !rawImg ||
                    rawImg.startsWith("/src/assets/") ||
                    rawImg.startsWith("/assets/") ||
                    /^https?:\/\/localhost[:/]/i.test(rawImg);
                  return {
                    ...it,
                    url,
                    image: isStaleBundleUrl && def?.image ? def.image : rawImg || def?.image,
                  };
                });
              setPlatformItems({
                ownTrips: Array.isArray(fpi.ownTrips) ? hydrateItem(fpi.ownTrips) : [],
                otherTrips: Array.isArray(fpi.otherTrips) ? hydrateItem(fpi.otherTrips) : [],
                services: Array.isArray(fpi.services) ? hydrateItem(fpi.services) : [],
              });
            }
          }
          if (targetOwnerId) {
            const { data: profData } = await supabase
              .from("profiles")
              .select("profile_image")
              .eq("id", targetOwnerId)
              .maybeSingle();
            if (active && profData?.profile_image) setAvatarUrl(profData.profile_image);
          }

          // 3. Load manual trip ledgers
          const { data: ledgerRows } = await (supabase as any)
            .from("creator_trip_ledgers")
            .select("*")
            .eq("partner_id", rp.id)
            .order("created_at", { ascending: false });
          if (active) setLedgers(ledgerRows || []);
        }

        // 4. Load platform catalog (Experiences, Flocks, Cab Packages)
        const [pkgRes, flockRes, cabPkgRes] = await Promise.all([
          supabase
            .from("tour_packages")
            .select("id, name, slug, destination, duration, adult_price, cover_image")
            .eq("status", "published")
            .limit(40),
          (supabase as any)
            .from("flocks")
            .select("id, title, destination, departure_date, price_per_person, cover_image, status")
            .in("status", ["open", "confirmed"])
            .limit(40),
          (supabase as any)
            .from("cab_itinerary_packages")
            .select("id, name, slug, starting_location, duration_label, approx_distance_km, image_url")
            .eq("is_active", true)
            .limit(30),
        ]);

        if (!active) return;
        setExperiences(
          (pkgRes.data || []).map((p: any) => ({
            id: `exp-${p.id}`,
            kind: "experience",
            title: p.name,
            subtitle: `${p.destination || "India"} • ${p.duration || ""}`.trim(),
            image: p.cover_image || undefined,
            priceLabel: p.adult_price ? `From ₹${Number(p.adult_price).toLocaleString("en-IN")}` : undefined,
            url: `/experiences/${p.slug || p.id}`,
          }))
        );
        setFlocks(
          (flockRes.data || []).map((f: any) => ({
            id: `flock-${f.id}`,
            kind: "flock",
            title: f.title,
            subtitle: `${f.destination || "Group Trip"}${f.departure_date ? ` • ${f.departure_date}` : ""}`,
            image: f.cover_image || undefined,
            priceLabel: f.price_per_person
              ? `₹${Number(f.price_per_person).toLocaleString("en-IN")}/pax`
              : undefined,
            url: `/troops/${f.id}`,
          }))
        );
        setCabPackages(
          (cabPkgRes.data || []).map((c: any) => ({
            id: `cabpkg-${c.id}`,
            kind: "cab_package",
            title: c.name,
            subtitle: `${c.duration_label || ""} • ${c.approx_distance_km || 0} km`,
            image: c.image_url || undefined,
            url: `/cab-packages/${c.slug}`,
          }))
        );
      } catch (err) {
        console.error("[CreatorDashboard] load error:", err);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
  }, [paramPartnerId, user?.id, user?.email]);

  const refCode = partner?.referral_id || partner?.qr_tracking_id || "";
  const bioPublicUrl = slug ? `${window.location.origin}/p/${slug}` : "";
  const refUrl = refCode ? buildReferralLink(refCode) : "";

  const toggleItemInTier = (
    tier: keyof CreatorPlatformItems,
    item: CreatorFeaturedItem
  ) => {
    setPlatformItems((prev) => {
      const list = prev[tier] || [];
      const exists = list.some((x) => x.id === item.id);
      const next = exists ? list.filter((x) => x.id !== item.id) : [...list, item];
      return { ...prev, [tier]: next };
    });
  };

  const handleSaveLinkInBio = async () => {
    if (!partner) return;
    const cleanSlug = slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-|-$/g, "");
    if (!cleanSlug) {
      toast.error("Please enter a valid Link-in-Bio slug.");
      return;
    }
    setSavingBio(true);
    try {
      const targetUserId = partner.owner_user_id || user?.id;
      if (!targetUserId) {
        toast.error("Please sign in to save your Link-in-Bio page.");
        return;
      }
      const settingsPayload = {
        businessName: businessName.trim() || partner.business_name,
        tagline: tagline.trim(),
        bio: bio.trim(),
        theme,
        linkStyle: priorityStyles.ownTrips,
        priorityStyles,
        showEmail,
        showPhone,
        showLocation,
        instagram: instagram.trim(),
        youtube: youtube.trim(),
        facebook: facebook.trim(),
        twitter: twitter.trim(),
        website: website.trim(),
        email: email.trim(),
        featuredListings: [],
      };

      const upsertPayload: any = {
        ...(bioPageId ? { id: bioPageId } : {}),
        user_id: targetUserId,
        creator_partner_id: partner.id,
        referral_code: refCode || null,
        slug: cleanSlug,
        settings: settingsPayload,
        featured_platform_items: platformItems,
        is_active: true,
      };

      const { data: saved, error } = await (supabase as any)
        .from("link_in_bio_pages")
        .upsert(upsertPayload, { onConflict: "user_id" })
        .select("id, slug")
        .single();

      if (error) throw error;
      if (saved?.id) setBioPageId(saved.id);
      setSlug(cleanSlug);

      await (supabase as any)
        .from("referral_partners")
        .update({ link_in_bio_slug: cleanSlug })
        .eq("id", partner.id);

      toast.success("Link-in-Bio page saved & published!");
    } catch (err: any) {
      toast.error(err.message || "Failed to save Link-in-Bio page");
    } finally {
      setSavingBio(false);
    }
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetUserId = partner?.owner_user_id || user?.id;
    if (!file || !targetUserId) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Image must be under 2MB.");
      return;
    }
    setUploadingAvatar(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64 = reader.result as string;
      try {
        const { error } = await supabase
          .from("profiles")
          .update({ profile_image: base64 })
          .eq("id", targetUserId);
        if (error) throw error;
        setAvatarUrl(base64);
        toast.success("Creator profile photo updated!");
      } catch {
        toast.error("Failed to save profile photo.");
      } finally {
        setUploadingAvatar(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadBioQr = () => {
    const canvas = document.getElementById("creator-bio-qr-canvas") as HTMLCanvasElement | null;
    if (!canvas) return;
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `qr-${slug || "creator"}.png`;
    a.click();
    toast.success("QR code downloaded!");
  };

  const BIO_THEME_STYLES = {
    forest: {
      name: "Forest",
      bg: "bg-gradient-to-br from-[#005445] to-[#0a4a32]",
      text: "text-white",
      card: "bg-white/10 backdrop-blur-sm border-white/20",
      muted: "text-white/75",
      swatch: ["#005445", "#e5f76e"],
    },
    minimal: {
      name: "Minimal",
      bg: "bg-white",
      text: "text-gray-900",
      card: "bg-gray-100/70 border-gray-200",
      muted: "text-gray-500",
      swatch: ["#ffffff", "#111827"],
    },
    luxury: {
      name: "Luxury",
      bg: "bg-[#0a0a0a]",
      text: "text-white",
      card: "bg-zinc-900 border-zinc-800",
      muted: "text-zinc-400",
      swatch: ["#0a0a0a", "#e5f76e"],
    },
    electric: {
      name: "Electric",
      bg: "bg-[#e5f76e]",
      text: "text-[#065f46]",
      card: "bg-white/60 border-[#065f46]/15",
      muted: "text-[#065f46]/75",
      swatch: ["#e5f76e", "#065f46"],
    },
  } as const;
  const activeBioTheme = BIO_THEME_STYLES[theme];

  const handleOptInOrganizer = async () => {
    if (!partner) return;
    setOptingIn(true);
    try {
      const { error } = await (supabase as any)
        .from("referral_partners")
        .update({ is_trip_organizer: true })
        .eq("id", partner.id);
      if (error) throw error;
      setPartner((p: any) => ({ ...p, is_trip_organizer: true }));
      toast.success("Trip Organizer mode enabled! You can now lead Experiences & Flocks.");
    } catch (err: any) {
      toast.error(err.message || "Failed to opt in as Trip Organizer");
    } finally {
      setOptingIn(false);
    }
  };

  const handleAddLedger = async () => {
    if (!partner || !tripTitle.trim()) {
      toast.error("Please enter a Trip Title.");
      return;
    }
    setSavingLedger(true);
    try {
      const { data, error } = await (supabase as any)
        .from("creator_trip_ledgers")
        .insert({
          partner_id: partner.id,
          trip_title: tripTitle.trim(),
          trip_source: tripSource,
          departure_date: departureDate || null,
          traveller_count: Number(travellerCount) || 0,
          gross_collected: Number(grossCollected) || 0,
          gst_and_credits_deducted: Number(gstCredits) || 0,
          trip_expenses: Number(tripExpenses) || 0,
          organizer_expenses: Number(organizerExpenses) || 0,
          share_pct: Number(sharePct) || Number(partner.organizer_net_share_pct ?? 40),
          payout_status: "pending",
        })
        .select("*")
        .single();
      if (error) throw error;
      setLedgers((prev) => [data, ...prev]);
      setTripTitle("");
      toast.success("Trip P&L ledger added!");
    } catch (err: any) {
      toast.error(err.message || "Failed to save trip ledger");
    } finally {
      setSavingLedger(false);
    }
  };

  const previewNetMargin = Math.max(
    0,
    (Number(grossCollected) || 0) -
      (Number(gstCredits) || 0) -
      (Number(tripExpenses) || 0) -
      (Number(organizerExpenses) || 0)
  );
  const previewCreatorShare = Math.round((previewNetMargin * (Number(sharePct) || 0)) / 100);

  const totalLedgerShare = useMemo(
    () => ledgers.reduce((sum, l) => sum + Number(l.creator_share_amount || 0), 0),
    [ledgers]
  );

  const searchLower = catalogSearch.trim().toLowerCase();
  const filterBySearch = (list: CreatorFeaturedItem[]) =>
    !searchLower
      ? list
      : list.filter(
          (i) =>
            i.title.toLowerCase().includes(searchLower) ||
            (i.subtitle || "").toLowerCase().includes(searchLower)
        );

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Marquee />
        <Header />
        <div className="flex-1 flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-[#005445]" />
        </div>
        <Footer />
      </div>
    );
  }

  if (!user) {
    const redirectTarget = paramPartnerId
      ? `/creator/dashboard?partnerId=${encodeURIComponent(paramPartnerId)}`
      : "/creator/dashboard";
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Marquee />
        <Header />
        <main className="flex-1 max-w-lg mx-auto px-4 py-16 text-center space-y-4">
          <Sparkles className="h-12 w-12 mx-auto text-[#005445]" />
          <h1 className="text-2xl font-extrabold">Sign In to Content Creator Studio</h1>
          <p className="text-sm text-muted-foreground">
            Log in with your Xplorwing creator account to customize your Link-in-Bio page, track commissions, and manage your hosted trips.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Button asChild className="bg-[#005445] text-white">
              <Link to={`/auth?redirect=${encodeURIComponent(redirectTarget)}`}>
                Login / Sign Up
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/">Back Home</Link>
            </Button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (!partner) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Marquee />
        <Header />
        <main className="flex-1 max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
          <Sparkles className="h-12 w-12 mx-auto text-[#005445]" />
          <h1 className="text-2xl font-extrabold">Content Creator Studio</h1>
          <p className="text-sm text-muted-foreground">
            Your account is not yet linked to a Content Creator referral profile. Ask the admin team to onboard you under Referrals → Content Creator, or explore Trip Organizer Flocks.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Button asChild className="bg-[#005445] text-white">
              <Link to="/organizer/troops">Explore Flocks Organizer</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/">Back Home</Link>
            </Button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Marquee />
      <Header />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-8 space-y-6">
        {/* Top Creator Identity Bar */}
        <div className="rounded-2xl bg-gradient-to-r from-[#005445] to-[#003b30] text-white p-6 flex flex-wrap items-center justify-between gap-4 shadow-md">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-[#E5F76D] text-[#005445] border-0 font-bold text-[10px]">
                CONTENT CREATOR STUDIO
              </Badge>
              {partner.is_trip_organizer && (
                <Badge className="bg-white/15 text-white border border-white/25 text-[10px]">
                  Trip Organizer · {partner.organizer_net_share_pct ?? 40}% Net Margin Share
                </Badge>
              )}
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">{partner.business_name}</h1>
            <p className="text-xs text-white/80">
              {partner.creator_handle || partner.partner_name} · Referral Code:{" "}
              <span className="font-mono font-bold text-[#E5F76D]">{refCode}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {bioPublicUrl && (
              <Button
                size="sm"
                variant="secondary"
                className="bg-white/15 text-white hover:bg-white/25 border-0"
                asChild
              >
                <Link to={`/p/${slug}`} target="_blank">
                  <ExternalLink className="h-3.5 w-3.5 mr-1.5" /> View /p/{slug}
                </Link>
              </Button>
            )}
            {refUrl && (
              <Button
                size="sm"
                className="bg-[#E5F76D] text-[#005445] hover:bg-[#E5F76D]/90 font-bold"
                onClick={() => {
                  navigator.clipboard.writeText(bioPublicUrl || refUrl);
                  toast.success("Creator Link-in-Bio URL copied!");
                }}
              >
                <Copy className="h-3.5 w-3.5 mr-1.5" /> Copy Bio Link
              </Button>
            )}
          </div>
        </div>

        {/* Creator Tabs */}
        <Tabs defaultValue="link-in-bio">
          <TabsList className="flex-wrap h-auto gap-1 p-1">
            <TabsTrigger value="overview">Overview &amp; Earnings</TabsTrigger>
            <TabsTrigger value="link-in-bio">Link in Bio Studio</TabsTrigger>
            <TabsTrigger value="organizer">
              Trip Organizer &amp; Flocks
              {partner.is_trip_organizer && (
                <Badge className="ml-1.5 bg-[#005445] text-white text-[9px] px-1.5 py-0">
                  {partner.organizer_net_share_pct ?? 40}%
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>

          {/* ── TAB 1: OVERVIEW ───────────────────────────────────────────── */}
          <TabsContent value="overview" className="space-y-4 mt-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <QrCode className="h-3.5 w-3.5 text-purple-600" /> Bio Clicks / Scans
                  </p>
                  <p className="text-2xl font-extrabold mt-1">
                    {Number(partner.qr_scans ?? 0).toLocaleString("en-IN")}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-blue-600" /> Affiliate Bookings
                  </p>
                  <p className="text-2xl font-extrabold mt-1">
                    {Number(partner.total_referrals ?? 0).toLocaleString("en-IN")}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <TrendingUp className="h-3.5 w-3.5 text-emerald-600" /> Affiliate Commission ({partner.commission_rate}%)
                  </p>
                  <p className="text-2xl font-extrabold mt-1 text-emerald-700">
                    ₹{Number(partner.total_commission ?? 0).toLocaleString("en-IN")}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <IndianRupee className="h-3.5 w-3.5 text-amber-600" /> Organizer Net Share
                  </p>
                  <p className="text-2xl font-extrabold mt-1 text-[#005445]">
                    ₹{totalLedgerShare.toLocaleString("en-IN")}
                  </p>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardContent className="p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold">Full Partner Analytics &amp; Payouts</p>
                  <p className="text-xs text-muted-foreground">
                    View detailed net-after-GST booking history and settlements on your Partner Portal.
                  </p>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link to={`/partner/${partner.id}`}>
                    Open Partner Portal <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ── TAB 2: LINK IN BIO STUDIO ─────────────────────────────────── */}
          <TabsContent value="link-in-bio" className="space-y-5 mt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold flex items-center gap-2">
                  <Link2 className="h-4 w-4 text-[#005445]" /> Link-in-Bio Studio
                </h2>
                <p className="text-xs text-muted-foreground">
                  Every link on <span className="font-mono">/p/{slug}</span> automatically attaches{" "}
                  <span className="font-mono font-semibold">?ref={refCode}</span> for 30-day attribution.
                </p>
              </div>
              <Button
                onClick={handleSaveLinkInBio}
                disabled={savingBio}
                className="bg-[#005445] text-white hover:bg-[#005445]/90"
              >
                {savingBio ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Save className="h-4 w-4 mr-1.5" />}
                Save &amp; Publish Bio
              </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left 7 cols: Full Studio Controls */}
              <div className="lg:col-span-7 space-y-4">
                <Tabs defaultValue="profile">
                  <TabsList className="grid w-full grid-cols-5">
                    <TabsTrigger value="profile" className="text-xs">Profile</TabsTrigger>
                    <TabsTrigger value="theme" className="text-xs">Theme</TabsTrigger>
                    <TabsTrigger value="socials" className="text-xs">Socials</TabsTrigger>
                    <TabsTrigger value="catalog" className="text-xs">Catalog</TabsTrigger>
                    <TabsTrigger value="qr" className="text-xs">QR</TabsTrigger>
                  </TabsList>

                  {/* Sub-tab 1: Profile & Avatar */}
                  <TabsContent value="profile" className="mt-4">
                    <Card>
                      <CardContent className="p-5 space-y-4">
                        <div className="flex items-center gap-4">
                          <div className="h-16 w-16 rounded-full bg-muted border flex items-center justify-center overflow-hidden shrink-0">
                            {avatarUrl ? (
                              <img src={avatarUrl} alt="Creator avatar" className="h-full w-full object-cover" />
                            ) : (
                              <span className="text-lg font-bold text-muted-foreground">
                                {(businessName || "C").charAt(0).toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div className="space-y-1">
                            <input
                              ref={fileInputRef}
                              type="file"
                              accept="image/jpeg,image/png,image/gif,image/webp"
                              className="hidden"
                              onChange={handleAvatarUpload}
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => fileInputRef.current?.click()}
                              disabled={uploadingAvatar}
                            >
                              <Camera className="h-3.5 w-3.5 mr-1.5" />
                              {uploadingAvatar ? "Uploading..." : "Upload Photo"}
                            </Button>
                            <p className="text-[11px] text-muted-foreground">JPG, PNG, WebP · Max 2MB</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <Label className="text-xs">Bio URL Slug (/p/...)</Label>
                            <Input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="your-name" />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Display Name</Label>
                            <Input value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs">Tagline</Label>
                          <Input value={tagline} onChange={(e) => setTagline(e.target.value)} />
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs">Bio</Label>
                          <Textarea
                            rows={3}
                            value={bio}
                            onChange={(e) => setBio(e.target.value)}
                            placeholder="Curating weekend getaways & group road trips..."
                          />
                        </div>

                        <div className="space-y-2.5 pt-3 border-t">
                          <div className="flex items-center justify-between">
                            <Label className="text-xs flex items-center gap-2">
                              <Mail className="h-3.5 w-3.5 text-muted-foreground" /> Show Email
                            </Label>
                            <Switch checked={showEmail} onCheckedChange={setShowEmail} />
                          </div>
                          <div className="flex items-center justify-between">
                            <Label className="text-xs flex items-center gap-2">
                              <Phone className="h-3.5 w-3.5 text-muted-foreground" /> Show Phone
                            </Label>
                            <Switch checked={showPhone} onCheckedChange={setShowPhone} />
                          </div>
                          <div className="flex items-center justify-between">
                            <Label className="text-xs flex items-center gap-2">
                              <MapPin className="h-3.5 w-3.5 text-muted-foreground" /> Show Location
                            </Label>
                            <Switch checked={showLocation} onCheckedChange={setShowLocation} />
                          </div>
                        </div>
                        <div className="pt-4 mt-4 border-t space-y-3">
                          <Label className="text-xs font-semibold block">
                            Link Card Style per Priority Section
                          </Label>
                          {[
                            { key: "ownTrips" as const, label: "Priority 1 — My Hosted Trips" },
                            { key: "otherTrips" as const, label: "Priority 2 — Experiences & Group Trips" },
                            { key: "services" as const, label: "Priority 3 — Cabs, Stays & Services" },
                          ].map((tier) => (
                            <div key={tier.key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border p-2.5 bg-muted/20">
                              <span className="text-xs font-semibold">{tier.label}</span>
                              <Select
                                value={priorityStyles[tier.key]}
                                onValueChange={(v) =>
                                  setPriorityStyles((prev) => ({
                                    ...prev,
                                    [tier.key]: v as LinkInBioCardStyle,
                                  }))
                                }
                              >
                                <SelectTrigger className="w-full sm:w-52 h-8 text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {LINK_STYLE_OPTIONS.map((opt) => (
                                    <SelectItem key={opt.value} value={opt.value} className="text-xs">
                                      {opt.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  </TabsContent>

                  {/* Sub-tab 2: Theme Swatches */}
                  <TabsContent value="theme" className="mt-4">
                    <Card>
                      <CardContent className="p-5 space-y-3">
                        <Label className="text-xs font-semibold flex items-center gap-1.5">
                          <Palette className="h-3.5 w-3.5 text-[#005445]" /> Choose Bio Page Theme
                        </Label>
                        <div className="grid grid-cols-2 gap-3">
                          {(Object.keys(BIO_THEME_STYLES) as Array<keyof typeof BIO_THEME_STYLES>).map((key) => {
                            const t = BIO_THEME_STYLES[key];
                            const selected = theme === key;
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() => setTheme(key)}
                                className={`p-3 rounded-xl border text-left transition flex items-center justify-between ${
                                  selected
                                    ? "border-[#005445] ring-2 ring-[#005445]/30 bg-[#005445]/5"
                                    : "hover:border-[#005445]/50"
                                }`}
                              >
                                <div>
                                  <p className="text-sm font-semibold flex items-center gap-1.5">
                                    {t.name}
                                    {selected && <Check className="h-3.5 w-3.5 text-[#005445]" />}
                                  </p>
                                  <div className="flex items-center gap-1.5 mt-1.5">
                                    <span className="h-4 w-4 rounded-full border" style={{ backgroundColor: t.swatch[0] }} />
                                    <span className="h-4 w-4 rounded-full border" style={{ backgroundColor: t.swatch[1] }} />
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                        <div className="pt-4 mt-4 border-t space-y-3">
                          <Label className="text-xs font-semibold block">
                            Link Card Style per Priority Section
                          </Label>
                          {[
                            { key: "ownTrips" as const, label: "Priority 1 — My Hosted Trips" },
                            { key: "otherTrips" as const, label: "Priority 2 — Experiences & Group Trips" },
                            { key: "services" as const, label: "Priority 3 — Cabs, Stays & Services" },
                          ].map((tier) => (
                            <div key={tier.key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border p-2.5 bg-muted/20">
                              <span className="text-xs font-semibold">{tier.label}</span>
                              <Select
                                value={priorityStyles[tier.key]}
                                onValueChange={(v) =>
                                  setPriorityStyles((prev) => ({
                                    ...prev,
                                    [tier.key]: v as LinkInBioCardStyle,
                                  }))
                                }
                              >
                                <SelectTrigger className="w-full sm:w-52 h-8 text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {LINK_STYLE_OPTIONS.map((opt) => (
                                    <SelectItem key={opt.value} value={opt.value} className="text-xs">
                                      {opt.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  </TabsContent>

                  {/* Sub-tab 3: Socials */}
                  <TabsContent value="socials" className="mt-4">
                    <Card>
                      <CardContent className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <Label className="text-xs flex items-center gap-1.5">
                            <Instagram className="h-3.5 w-3.5" /> Instagram
                          </Label>
                          <Input value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@creator" />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs flex items-center gap-1.5">
                            <Youtube className="h-3.5 w-3.5" /> YouTube
                          </Label>
                          <Input value={youtube} onChange={(e) => setYoutube(e.target.value)} placeholder="https://youtube.com/@..." />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs flex items-center gap-1.5">
                            <Facebook className="h-3.5 w-3.5" /> Facebook
                          </Label>
                          <Input value={facebook} onChange={(e) => setFacebook(e.target.value)} placeholder="https://facebook.com/..." />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs flex items-center gap-1.5">
                            <Twitter className="h-3.5 w-3.5" /> X / Twitter
                          </Label>
                          <Input value={twitter} onChange={(e) => setTwitter(e.target.value)} placeholder="@handle" />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs flex items-center gap-1.5">
                            <Mail className="h-3.5 w-3.5" /> Contact Email
                          </Label>
                          <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="creator@email.com" />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs flex items-center gap-1.5">
                            <Globe className="h-3.5 w-3.5" /> Website
                          </Label>
                          <Input value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://..." />
                        </div>
                        <div className="pt-4 mt-4 border-t space-y-3">
                          <Label className="text-xs font-semibold block">
                            Link Card Style per Priority Section
                          </Label>
                          {[
                            { key: "ownTrips" as const, label: "Priority 1 — My Hosted Trips" },
                            { key: "otherTrips" as const, label: "Priority 2 — Experiences & Group Trips" },
                            { key: "services" as const, label: "Priority 3 — Cabs, Stays & Services" },
                          ].map((tier) => (
                            <div key={tier.key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border p-2.5 bg-muted/20">
                              <span className="text-xs font-semibold">{tier.label}</span>
                              <Select
                                value={priorityStyles[tier.key]}
                                onValueChange={(v) =>
                                  setPriorityStyles((prev) => ({
                                    ...prev,
                                    [tier.key]: v as LinkInBioCardStyle,
                                  }))
                                }
                              >
                                <SelectTrigger className="w-full sm:w-52 h-8 text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {LINK_STYLE_OPTIONS.map((opt) => (
                                    <SelectItem key={opt.value} value={opt.value} className="text-xs">
                                      {opt.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  </TabsContent>

                  {/* Sub-tab 4: 3-Tier Priority Catalog Picker */}
                  <TabsContent value="catalog" className="mt-4">
                    <Card>
                      <CardHeader className="pb-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <CardTitle className="text-sm">Priority Catalog Picker</CardTitle>
                            <CardDescription className="text-[11px]">
                              Priority 1 (Your Trips) shows first, then Experiences &amp; Flocks, then Cabs &amp; Stays.
                            </CardDescription>
                          </div>
                          <Input
                            className="w-full sm:w-52 h-8 text-xs"
                            placeholder="Filter trips & packages..."
                            value={catalogSearch}
                            onChange={(e) => setCatalogSearch(e.target.value)}
                          />
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-5">
                        {/* Priority 1 */}
                        <div className="space-y-2">
                          <Label className="text-[11px] font-bold uppercase tracking-wider text-[#005445]">
                            Priority 1 — My Own Hosted / Led Trips ({platformItems.ownTrips.length})
                          </Label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto p-1">
                            {filterBySearch([...flocks, ...experiences]).map((item) => {
                              const active = platformItems.ownTrips.some((x) => x.id === item.id);
                              return (
                                <button
                                  key={`own-${item.id}`}
                                  type="button"
                                  onClick={() => toggleItemInTier("ownTrips", item)}
                                  className={`flex items-center justify-between gap-2 p-2 rounded-xl border text-left text-xs transition ${
                                    active ? "border-[#005445] bg-[#005445]/10 font-semibold" : "hover:border-[#005445]/40"
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <p className="truncate">{item.title}</p>
                                    <p className="text-[10px] text-muted-foreground truncate">
                                      {item.kind === "flock" ? "Flock" : "Experience"} • {item.subtitle}
                                    </p>
                                  </div>
                                  {active && <Check className="h-3.5 w-3.5 text-[#005445] shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Priority 2 */}
                        <div className="space-y-2 pt-3 border-t">
                          <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                            Priority 2 — Other Experiences &amp; Organizer Trips ({platformItems.otherTrips.length})
                          </Label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto p-1">
                            {filterBySearch([...experiences, ...flocks]).map((item) => {
                              const active = platformItems.otherTrips.some((x) => x.id === item.id);
                              return (
                                <button
                                  key={`other-${item.id}`}
                                  type="button"
                                  onClick={() => toggleItemInTier("otherTrips", item)}
                                  className={`flex items-center justify-between gap-2 p-2 rounded-xl border text-left text-xs transition ${
                                    active ? "border-[#005445] bg-[#005445]/10 font-semibold" : "hover:border-[#005445]/40"
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <p className="truncate">{item.title}</p>
                                    <p className="text-[10px] text-muted-foreground truncate">
                                      {item.kind === "flock" ? "Flock" : "Experience"} • {item.priceLabel || item.subtitle}
                                    </p>
                                  </div>
                                  {active && <Check className="h-3.5 w-3.5 text-[#005445] shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Priority 3 */}
                        <div className="space-y-2 pt-3 border-t">
                          <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                            Priority 3 — Other Services &amp; Cab Packages ({platformItems.services.length})
                          </Label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto p-1">
                            {filterBySearch([...DEFAULT_PLATFORM_SERVICES, ...cabPackages]).map((item) => {
                              const active = platformItems.services.some((x) => x.id === item.id);
                              return (
                                <button
                                  key={`svc-${item.id}`}
                                  type="button"
                                  onClick={() => toggleItemInTier("services", item)}
                                  className={`flex items-center justify-between gap-2 p-2 rounded-xl border text-left text-xs transition ${
                                    active ? "border-[#005445] bg-[#005445]/10 font-semibold" : "hover:border-[#005445]/40"
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <p className="truncate">{item.title}</p>
                                    <p className="text-[10px] text-muted-foreground truncate">{item.subtitle}</p>
                                  </div>
                                  {active && <Check className="h-3.5 w-3.5 text-[#005445] shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        <div className="pt-4 mt-4 border-t space-y-3">
                          <Label className="text-xs font-semibold block">
                            Link Card Style per Priority Section
                          </Label>
                          {[
                            { key: "ownTrips" as const, label: "Priority 1 — My Hosted Trips" },
                            { key: "otherTrips" as const, label: "Priority 2 — Experiences & Group Trips" },
                            { key: "services" as const, label: "Priority 3 — Cabs, Stays & Services" },
                          ].map((tier) => (
                            <div key={tier.key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border p-2.5 bg-muted/20">
                              <span className="text-xs font-semibold">{tier.label}</span>
                              <Select
                                value={priorityStyles[tier.key]}
                                onValueChange={(v) =>
                                  setPriorityStyles((prev) => ({
                                    ...prev,
                                    [tier.key]: v as LinkInBioCardStyle,
                                  }))
                                }
                              >
                                <SelectTrigger className="w-full sm:w-52 h-8 text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {LINK_STYLE_OPTIONS.map((opt) => (
                                    <SelectItem key={opt.value} value={opt.value} className="text-xs">
                                      {opt.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  </TabsContent>

                  {/* Sub-tab 5: QR & Share */}
                  <TabsContent value="qr" className="mt-4">
                    <Card>
                      <CardContent className="p-6 flex flex-col items-center gap-4 text-center">
                        <div className="p-4 bg-white rounded-2xl border">
                          <QRCodeCanvas
                            id="creator-bio-qr-canvas"
                            value={bioPublicUrl || refUrl || window.location.origin}
                            size={180}
                            bgColor="#ffffff"
                            fgColor="#005445"
                            level="H"
                            includeMargin
                          />
                        </div>
                        <p className="text-xs font-mono text-muted-foreground break-all">{bioPublicUrl}</p>
                        <div className="flex gap-2">
                          <Button type="button" size="sm" onClick={handleDownloadBioQr} className="bg-[#005445] text-white">
                            <Download className="h-3.5 w-3.5 mr-1.5" /> Download QR PNG
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              navigator.clipboard.writeText(bioPublicUrl);
                              toast.success("Bio link copied!");
                            }}
                          >
                            <Copy className="h-3.5 w-3.5 mr-1.5" /> Copy Link
                          </Button>
                        </div>
                        <div className="pt-4 mt-4 border-t space-y-3">
                          <Label className="text-xs font-semibold block">
                            Link Card Style per Priority Section
                          </Label>
                          {[
                            { key: "ownTrips" as const, label: "Priority 1 — My Hosted Trips" },
                            { key: "otherTrips" as const, label: "Priority 2 — Experiences & Group Trips" },
                            { key: "services" as const, label: "Priority 3 — Cabs, Stays & Services" },
                          ].map((tier) => (
                            <div key={tier.key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border p-2.5 bg-muted/20">
                              <span className="text-xs font-semibold">{tier.label}</span>
                              <Select
                                value={priorityStyles[tier.key]}
                                onValueChange={(v) =>
                                  setPriorityStyles((prev) => ({
                                    ...prev,
                                    [tier.key]: v as LinkInBioCardStyle,
                                  }))
                                }
                              >
                                <SelectTrigger className="w-full sm:w-52 h-8 text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {LINK_STYLE_OPTIONS.map((opt) => (
                                    <SelectItem key={opt.value} value={opt.value} className="text-xs">
                                      {opt.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  </TabsContent>
                </Tabs>
              </div>

              {/* Right 5 cols: Live Mobile Phone Preview */}
              <div className="lg:col-span-5 lg:sticky lg:top-24 flex justify-center">
                <div className="w-full max-w-[320px] rounded-[2.25rem] border-[6px] border-zinc-900 bg-zinc-900 shadow-2xl overflow-hidden">
                  <div className={`min-h-[520px] max-h-[600px] overflow-y-auto p-5 space-y-4 ${activeBioTheme.bg} ${activeBioTheme.text}`}>
                    <div className="text-center space-y-2 pt-2">
                      <div className="h-16 w-16 mx-auto rounded-full bg-white/15 border border-white/25 overflow-hidden flex items-center justify-center">
                        {avatarUrl ? (
                          <img src={avatarUrl} alt={businessName} className="h-full w-full object-cover" />
                        ) : (
                          <span className="text-xl font-bold">{(businessName || "C").charAt(0).toUpperCase()}</span>
                        )}
                      </div>
                      <div>
                        <p className="font-bold text-base leading-tight">{businessName || "Creator Name"}</p>
                        {tagline && <p className={`text-[11px] mt-0.5 ${activeBioTheme.muted}`}>{tagline}</p>}
                        {bio && <p className={`text-[11px] mt-1.5 line-clamp-3 ${activeBioTheme.muted}`}>{bio}</p>}
                      </div>
                    </div>

                    {[
                      { label: "My Hosted Trips", items: platformItems.ownTrips, style: priorityStyles.ownTrips, badge: "Hosted" },
                      { label: "Experiences & Group Trips", items: platformItems.otherTrips, style: priorityStyles.otherTrips, badge: undefined },
                      { label: "Cabs, Stays & Services", items: platformItems.services, style: priorityStyles.services, badge: undefined },
                    ]
                      .filter((g) => g.items.length > 0)
                      .map((g) => (
                        <div key={g.label} className="space-y-1.5">
                          <p className={`text-[10px] font-bold uppercase tracking-wider ${activeBioTheme.muted}`}>
                            {g.label}
                          </p>
                          <div className={g.style === "two_col_card" ? "grid grid-cols-2 gap-2" : "space-y-2"}>
                            {g.items.map((item) => (
                              <LinkInBioCardItem
                                key={`mob-${g.label}-${item.id}`}
                                styleMode={g.style}
                                title={item.title}
                                subtitle={item.subtitle}
                                image={item.image}
                                priceText={item.priceLabel}
                                cardClass={activeBioTheme.card}
                                mutedClass={activeBioTheme.muted}
                                badgeText={g.badge}
                              />
                            ))}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            </div>
          </TabsContent>

          {/* ── TAB 3: TRIP ORGANIZER & FLOCKS ────────────────────────────── */}
          <TabsContent value="organizer" className="space-y-5 mt-4">
            {!partner.is_trip_organizer ? (
              <Card className="border-[#005445]/25 bg-[#005445]/[0.03]">
                <CardContent className="p-6 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1.5 max-w-xl">
                    <Badge className="bg-[#E5F76D] text-[#005445] border-0 font-bold text-[10px]">
                      OPTIONAL UPGRADE
                    </Badge>
                    <h2 className="text-lg font-extrabold">
                      Opt In as a Trip Organizer / On-Ground Guide
                    </h2>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Lead Experiences or Flocks on-ground and earn a customizable{" "}
                      <strong>{partner.organizer_net_share_pct ?? 40}% Net Margin Share</strong>{" "}
                      (calculated after all trip expenses including organizer travel &amp; stay). Even if you stay affiliate-only, your Link-in-Bio Studio remains active.
                    </p>
                  </div>
                  <Button
                    onClick={handleOptInOrganizer}
                    disabled={optingIn}
                    className="bg-[#005445] text-white hover:bg-[#005445]/90"
                  >
                    {optingIn ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Compass className="h-4 w-4 mr-1.5" />}
                    Opt In as Trip Organizer
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <>
                {/* Flocks Integration Card */}
                <Card>
                  <CardContent className="p-5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold flex items-center gap-2">
                        <Compass className="h-4 w-4 text-[#005445]" /> Flocks Trip Organizer &amp; Departures
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        Join open Flocks as a Trip Organizer, propose new group trips, or submit post-trip reports.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button asChild size="sm" variant="outline">
                        <Link to="/troops/propose">Propose a Troop</Link>
                      </Button>
                      <Button asChild size="sm" className="bg-[#005445] text-white">
                        <Link to="/organizer/troops">Open Flocks Organizer Hub</Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {/* Manual Net Margin Ledger */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">
                      Trip Net-Margin P&amp;L Ledger (Manual Calculation)
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Net Margin = Gross Collected − GST &amp; Credits − All Trip Expenses (incl. Organizer&apos;s). Creator earns their customizable share ({partner.organizer_net_share_pct ?? 40}% default).
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {isAdmin && (
                      <div className="p-3.5 rounded-xl border bg-muted/20 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                          <Input
                            placeholder="Trip / Experience Name *"
                            className="sm:col-span-2 h-8 text-xs"
                            value={tripTitle}
                            onChange={(e) => setTripTitle(e.target.value)}
                          />
                          <Select value={tripSource} onValueChange={(v: any) => setTripSource(v)}>
                            <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="experience">Experience</SelectItem>
                              <SelectItem value="flock">Wing Troop</SelectItem>
                              <SelectItem value="custom">Custom Creator Trip</SelectItem>
                            </SelectContent>
                          </Select>
                          <Input
                            type="date"
                            className="h-8 text-xs"
                            value={departureDate}
                            onChange={(e) => setDepartureDate(e.target.value)}
                          />
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
                          <div className="space-y-1">
                            <Label className="text-[10px]">Pax</Label>
                            <Input type="number" className="h-8 text-xs" value={travellerCount} onChange={(e) => setTravellerCount(e.target.value)} />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[10px]">Gross Paid (₹)</Label>
                            <Input type="number" className="h-8 text-xs" value={grossCollected} onChange={(e) => setGrossCollected(e.target.value)} />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[10px]">GST &amp; Credits (₹)</Label>
                            <Input type="number" className="h-8 text-xs" value={gstCredits} onChange={(e) => setGstCredits(e.target.value)} />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[10px]">Trip Expenses (₹)</Label>
                            <Input type="number" className="h-8 text-xs" value={tripExpenses} onChange={(e) => setTripExpenses(e.target.value)} />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[10px]">Org. Expenses (₹)</Label>
                            <Input type="number" className="h-8 text-xs" value={organizerExpenses} onChange={(e) => setOrganizerExpenses(e.target.value)} />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[10px]">Share (%)</Label>
                            <Input type="number" className="h-8 text-xs" value={sharePct} onChange={(e) => setSharePct(e.target.value)} />
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                          <span>
                            Preview Net Margin: <strong>₹{previewNetMargin.toLocaleString("en-IN")}</strong> → Creator Share ({sharePct}%):{" "}
                            <strong className="text-[#005445]">₹{previewCreatorShare.toLocaleString("en-IN")}</strong>
                          </span>
                          <Button size="sm" onClick={handleAddLedger} disabled={savingLedger} className="h-8 bg-[#005445] text-white">
                            <Plus className="h-3.5 w-3.5 mr-1" /> Record Trip P&amp;L
                          </Button>
                        </div>
                      </div>
                    )}

                    <div className="rounded-xl border overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Trip</TableHead>
                            <TableHead className="text-right">Gross Paid</TableHead>
                            <TableHead className="text-right">GST &amp; Credits</TableHead>
                            <TableHead className="text-right">All Expenses</TableHead>
                            <TableHead className="text-right">Net Margin</TableHead>
                            <TableHead className="text-right">Creator Share</TableHead>
                            <TableHead>Status</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {ledgers.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={7} className="text-center py-8 text-xs text-muted-foreground">
                                No trip P&amp;L entries recorded yet.
                              </TableCell>
                            </TableRow>
                          ) : (
                            ledgers.map((l) => (
                              <TableRow key={l.id}>
                                <TableCell className="text-xs font-semibold">
                                  {l.trip_title}
                                  <span className="block text-[10px] font-normal text-muted-foreground capitalize">
                                    {l.trip_source} {l.departure_date ? `• ${l.departure_date}` : ""} • {l.traveller_count} pax
                                  </span>
                                </TableCell>
                                <TableCell className="text-xs text-right">
                                  ₹{Number(l.gross_collected).toLocaleString("en-IN")}
                                </TableCell>
                                <TableCell className="text-xs text-right text-amber-600">
                                  -₹{Number(l.gst_and_credits_deducted).toLocaleString("en-IN")}
                                </TableCell>
                                <TableCell className="text-xs text-right text-muted-foreground">
                                  -₹{(Number(l.trip_expenses) + Number(l.organizer_expenses)).toLocaleString("en-IN")}
                                </TableCell>
                                <TableCell className="text-xs text-right font-semibold">
                                  ₹{Number(l.net_margin).toLocaleString("en-IN")}
                                </TableCell>
                                <TableCell className="text-xs text-right font-bold text-emerald-700">
                                  ₹{Number(l.creator_share_amount).toLocaleString("en-IN")} ({l.share_pct}%)
                                </TableCell>
                                <TableCell>
                                  <Badge variant="outline" className="text-[10px] capitalize">
                                    {l.payout_status}
                                  </Badge>
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </CardContent>
                </Card>
              </>
            )}
          </TabsContent>
        </Tabs>
      </main>

      <Footer />
    </div>
  );
}
