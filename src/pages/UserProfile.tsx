import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { WalletSection } from "@/components/dashboard/WalletSection";
import { ReferralJourney } from "@/components/dashboard/EarningsJourney";
import {
  User, Users, Calendar, ShieldCheck, Lock, Bell, HelpCircle, LogOut,
  Camera, Edit2, Save, Check, Clock, Upload, X, Eye, EyeOff,
  FileText, ChevronRight, ExternalLink, MessageSquare, Loader2, Ticket, Wallet,
  Gift, Copy, Share2, Link, MapPin, Plus, Trash2
} from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useRef } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useProfile, useUpdateProfile } from "@/hooks/useListings";
import { uploadImage } from "@/lib/r2-upload";
import { useTheme } from "@/components/ThemeProvider";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { generateInvoicePDF, isBookingInvoiceEligible } from "@/lib/invoice";
import { formatOrderNumber, getChannelBadgeLabel } from "@/lib/orderNumber";
import { getCategoryModelMeta, type OutstationCabCategory } from "@/lib/cabFleetConfig";
import { DynamicLogo } from "@/components/DynamicLogo";
import { DpdpDataRightsCard } from "@/components/DpdpDataRightsCard";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO, isValid } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { createNotification } from "@/lib/supabase-helpers";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarPicker } from "@/components/ui/calendar";
import { CalendarIcon } from "lucide-react";
import { PasswordStrengthMeter } from "@/components/PasswordStrengthMeter";
import { useRole, isNonTravelerRole } from "@/hooks/useRole";

// ======================== Types ========================

type Section = "profile" | "travellers" | "bookings" | "documents" | "kyc" | "security" | "notifications" | "help" | "coupons" | "wallet" | "referral";

interface KYCDoc {
  name: string;
  type: "aadhaar" | "pan" | "driving_license";
  status: string;
  doc_number?: string | null;
}

// ======================== Sidebar Nav ========================

const navItems: { icon: typeof User; label: string; section: Section }[] = [
  { icon: User, label: "My Profile", section: "profile" },
  { icon: Users, label: "Saved Travellers", section: "travellers" },
  { icon: Wallet, label: "Wing Credits", section: "wallet" },
  { icon: Gift, label: "Refer & Earn", section: "referral" },
  { icon: Calendar, label: "Booking History", section: "bookings" },
  { icon: Ticket, label: "My Coupons", section: "coupons" },
  { icon: ShieldCheck, label: "KYC Review", section: "kyc" },
  { icon: Lock, label: "Security & Password", section: "security" },
  { icon: Bell, label: "Notifications", section: "notifications" },
  { icon: HelpCircle, label: "Help & Support", section: "help" },
];

// ======================== Masked Input ========================

function MaskedInput({
  value, onChange, placeholder,
}: {
  value: string; onChange: (v: string) => void; placeholder: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

// PasswordStrength is now provided by the shared PasswordStrengthMeter component.

// ======================== DOB Picker ========================

const MONTHS = [
  "January","February","March","April","May","June",
  "July","August","September","October","November","December",
];

function DOBPicker({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (val: string) => void;
  disabled?: boolean;
}) {
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: currentYear - 1939 }, (_, i) => currentYear - i);

  // Parse initial value from parent
  const parse = (v: string) => {
    const p = v ? v.split("-") : [];
    return {
      y: p[0] ? Number(p[0]) : 0,
      m: p[1] ? Number(p[1]) : 0,
      d: p[2] ? Number(p[2]) : 0,
    };
  };

  const [year,  setYear]  = useState(() => parse(value).y);
  const [month, setMonth] = useState(() => parse(value).m);
  const [day,   setDay]   = useState(() => parse(value).d);

  // Sync when parent reloads an existing value (e.g. profile loads from DB)
  useEffect(() => {
    const { y, m, d } = parse(value);
    setYear(y); setMonth(m); setDay(d);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const daysInMonth = year && month ? new Date(year, month, 0).getDate() : 31;
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  const emit = (y: number, m: number, d: number) => {
    if (y && m && d)
      onChange(`${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  };

  const onMonth = (m: number) => {
    const max = year && m ? new Date(year, m, 0).getDate() : 31;
    const safeDay = day > max ? max : day;
    setMonth(m); setDay(safeDay);
    emit(year, m, safeDay);
  };

  const onDay = (d: number) => {
    setDay(d);
    emit(year, month, d);
  };

  const onYear = (y: number) => {
    const max = month && y ? new Date(y, month, 0).getDate() : 31;
    const safeDay = day > max ? max : day;
    setYear(y); setDay(safeDay);
    emit(y, month, safeDay);
  };

  const sel = cn(
    "h-10 rounded-md border border-input bg-background px-2 text-sm text-foreground",
    "focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
    "disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
  );

  return (
    <div className="flex gap-2">
      <select aria-label="Year" value={year} disabled={disabled}
        className={cn(sel, "w-[82px] shrink-0")} onChange={(e) => onYear(Number(e.target.value))}>
        <option value={0}>Year</option>
        {years.map((y) => (
          <option key={y} value={y}>{y}</option>
        ))}
      </select>

      <select aria-label="Month" value={month} disabled={disabled}
        className={cn(sel, "flex-1")} onChange={(e) => onMonth(Number(e.target.value))}>
        <option value={0}>Month</option>
        {MONTHS.map((name, i) => (
          <option key={i + 1} value={i + 1}>{name}</option>
        ))}
      </select>

      <select aria-label="Day" value={day} disabled={disabled}
        className={cn(sel, "w-[68px] shrink-0")} onChange={(e) => onDay(Number(e.target.value))}>
        <option value={0}>Day</option>
        {days.map((d) => (
          <option key={d} value={d}>{d}</option>
        ))}
      </select>
    </div>
  );
}

// ======================== Main Component ========================

export default function UserProfile() {
  const { user, loading: authLoading, signOut } = useAuth();
  const queryClient = useQueryClient();
  const { theme } = useTheme();
  const { role } = useRole();
  const navigate = useNavigate();
  const location = useLocation();
  const { data: profile, isLoading: profileLoading } = useProfile(user?.id);
  const updateProfile = useUpdateProfile();
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);

  useEffect(() => {
    if (profile?.role === 'hub_partner' && user?.id) {
      const fetchHubAndRedirect = async () => {
        const { data } = await supabase.from('hubs').select('uuid').eq('id', user.id).maybeSingle();
        if (data?.uuid) {
          navigate(`/hub/${data.uuid}`);
        } else {
          // Fallback if no hub record found yet
          navigate('/');
        }
      };
      fetchHubAndRedirect();
    }
  }, [profile?.role, user?.id, navigate]);

  // Determine section from URL
  const pathSection = location.pathname.split("/profile/")[1] || "profile";
  const [activeSection, setActiveSection] = useState<Section>(
    navItems.find((n) => n.section === pathSection)?.section || "profile"
  );

  useEffect(() => {
    const s = location.pathname.split("/profile/")[1] || "profile";
    const match = navItems.find((n) => n.section === s);
    if (match) setActiveSection(match.section);
  }, [location.pathname]);

  // Profile form
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    full_name: "",
    display_name: "",
    phone: "",
    dob: "",
    gender: "prefer_not_to_say",
    city: "",
    state: "",
  });

  useEffect(() => {
    if (profile) {
      setForm({
        full_name: profile.full_name || "",
        display_name: (profile as any).display_name || "",
        // Strip +91 prefix for the editable 10-digit input
        phone: (profile.phone || "").replace(/^\+91/, "").replace(/\D/g, "").slice(0, 10),
        dob: (profile as any).date_of_birth || "",
        gender: (profile as any).gender || "prefer_not_to_say",
        city: (profile as any).city || "",
        state: (profile as any).state || "",
      });
    }
  }, [profile]);

  // Password form
  const [passwords, setPasswords] = useState({ current: "", newPw: "", confirm: "" });
  const [selectedBooking, setSelectedBooking] = useState<any>(null);

  // Saved Travellers mapped to account
  const [savedTravellers, setSavedTravellers] = useState<
    { name: string; age: string; gender: string; email?: string; mobile?: string }[]
  >([]);
  const [newTraveller, setNewTraveller] = useState({
    name: "",
    age: "",
    gender: "",
    email: "",
    mobile: "",
  });
  const [savingTraveller, setSavingTraveller] = useState(false);

  useEffect(() => {
    const metaList = Array.isArray(user?.user_metadata?.saved_travellers)
      ? user.user_metadata.saved_travellers
      : [];
    setSavedTravellers(metaList);
  }, [user?.user_metadata]);

  const handleAddTraveller = async () => {
    if (!newTraveller.name.trim() || !newTraveller.age.trim() || !newTraveller.gender) {
      toast.error("Please enter name, age, and gender for the traveller.");
      return;
    }
    setSavingTraveller(true);
    try {
      const updated = [
        ...savedTravellers,
        {
          name: newTraveller.name.trim(),
          age: newTraveller.age.trim(),
          gender: newTraveller.gender,
          email: newTraveller.email.trim(),
          mobile: newTraveller.mobile.trim(),
        },
      ];
      const { error } = await supabase.auth.updateUser({
        data: { saved_travellers: updated },
      });
      if (error) throw error;
      setSavedTravellers(updated);
      setNewTraveller({ name: "", age: "", gender: "", email: "", mobile: "" });
      toast.success("Traveller saved to your profile!");
    } catch (err: any) {
      toast.error(err.message || "Failed to save traveller");
    } finally {
      setSavingTraveller(false);
    }
  };

  const handleRemoveTraveller = async (idx: number) => {
    setSavingTraveller(true);
    try {
      const updated = savedTravellers.filter((_, i) => i !== idx);
      const { error } = await supabase.auth.updateUser({
        data: { saved_travellers: updated },
      });
      if (error) throw error;
      setSavedTravellers(updated);
      toast.success("Traveller removed.");
    } catch (err: any) {
      toast.error(err.message || "Failed to remove traveller");
    } finally {
      setSavingTraveller(false);
    }
  };

  // Referral
  const [referralCode, setReferralCode] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    supabase.from('profiles').select('referral_code').eq('id', user.id).maybeSingle()
      .then(({ data }) => { if (data?.referral_code) setReferralCode(data.referral_code); });
  }, [user?.id]);

  const buildReferralMessage = () => {
    const link = `${window.location.origin}/signup?ref=${referralCode}`;
    const ws: any = walletSettings || {};
    const signupBonus = Number(ws.signup_bonus || 0);
    const refSignupBonus = Number(ws.referral_bonus || 0);
    const refPkgFriend = Number(ws.package_referral_referee_bonus || 0);
    const welcomeLocal = Number(ws.welcome_local_bonus || 0);
    const welcomeOut = Number(ws.welcome_outstation_bonus || 0);
    const welcomePkg = Number(ws.welcome_package_bonus || 0);

    const signupTotal = signupBonus + refSignupBonus;
    const totalFriendEarn = signupTotal + refPkgFriend + welcomeLocal + welcomeOut + welcomePkg;

    if (totalFriendEarn > 0) {
      const lines: string[] = [
        `Join me on Xplorwing and earn up to ₹${totalFriendEarn.toLocaleString("en-IN")} in Wing Credits!`,
      ];
      if (signupTotal > 0) {
        const parts = [
          signupBonus > 0 ? `₹${signupBonus.toLocaleString("en-IN")} Welcome` : null,
          refSignupBonus > 0 ? `₹${refSignupBonus.toLocaleString("en-IN")} Referral` : null,
        ].filter(Boolean);
        lines.push(`• ₹${signupTotal.toLocaleString("en-IN")} on verified signup (${parts.join(" + ")})`);
      }
      if (welcomeLocal > 0 || welcomeOut > 0) {
        const cabParts = [
          welcomeLocal > 0 ? `₹${welcomeLocal.toLocaleString("en-IN")} on 1st local/airport cab` : null,
          welcomeOut > 0 ? `₹${welcomeOut.toLocaleString("en-IN")} on 1st outstation cab` : null,
        ].filter(Boolean);
        lines.push(`• ${cabParts.join(" & ")}`);
      }
      if (refPkgFriend > 0 || welcomePkg > 0) {
        const pkgTotal = refPkgFriend + welcomePkg;
        const pkgParts = [
          refPkgFriend > 0 ? `₹${refPkgFriend.toLocaleString("en-IN")} Referral` : null,
          welcomePkg > 0 ? `₹${welcomePkg.toLocaleString("en-IN")} Welcome` : null,
        ].filter(Boolean);
        lines.push(`• ₹${pkgTotal.toLocaleString("en-IN")} on your 1st package trip${pkgParts.length > 1 ? ` (${pkgParts.join(" + ")})` : ""}`);
      }
      lines.push(`Sign up with my code ${referralCode}:\n${link}`);
      return lines.join("\n");
    }

    return `Join me on Xplorwing! Sign up with my referral code ${referralCode} to explore curated trips & cabs:\n${link}`;
  };

  const handleCopyReferral = () => {
    if (!referralCode) return;
    navigator.clipboard.writeText(referralCode);
    toast.success('Referral code copied!');
  };

  const getReferralLink = () => `${window.location.origin}/signup?ref=${referralCode}`;

  const handleCopyReferralLink = () => {
    if (!referralCode) return;
    navigator.clipboard.writeText(buildReferralMessage());
    toast.success('Referral link copied!');
  };

  const handleShareReferralWhatsApp = () => {
    if (!referralCode) return;
    window.open(`https://wa.me/?text=${encodeURIComponent(buildReferralMessage())}`, '_blank', 'noreferrer');
  };
  const [isModifyingDates, setIsModifyingDates] = useState(false);
  const [newStartDate, setNewStartDate] = useState<Date | undefined>(undefined);
  const [newEndDate, setNewEndDate] = useState<Date | undefined>(undefined);

  // Notifications
  const [notifs, setNotifs] = useState({
    emailBooking: true,
    emailPromo: false,
    emailKyc: true,
    emailPrice: false,
    emailSecurity: true,
    pushBooking: true,
    pushPromo: false,
    pushKyc: true,
    pushPrice: false,
    pushSecurity: true,
  });

  useEffect(() => {
    if (profile?.preferences && typeof profile.preferences === 'object') {
      const prefs = profile.preferences as any;
      if (prefs.notifications) {
        setNotifs((prev) => ({ ...prev, ...prefs.notifications }));
      }
    }
  }, [profile?.preferences]);

  const handleNotificationChange = async (key: string, value: boolean) => {
    const newNotifs = { ...notifs, [key]: value };
    setNotifs(newNotifs);
    
    if (user && profile) {
      try {
        const currentPrefs = typeof profile.preferences === 'object' && profile.preferences !== null 
          ? profile.preferences 
          : {};
          
        await updateProfile.mutateAsync({
          userId: user.id,
          updates: {
            preferences: {
              ...currentPrefs,
              notifications: newNotifs
            }
          } as any
        });
        toast.success("Preferences saved");
      } catch (err: any) {
        toast.error("Failed to save preferences");
        setNotifs(notifs); // revert
      }
    }
  };

  // Real KYC State fetching using useQuery
  const { data: kycData, isLoading: kycLoading, error: kycError } = useQuery({
    queryKey: ["user-kyc-docs", user?.id],
    queryFn: async () => {
      if (!user) return null;
      console.log("Fetching KYC for:", user.id);
      
      const { data: docs, error: dErr } = await (supabase as any).from("user_documents").select("*").eq("user_id", user.id);
      if (dErr) {
        console.error("KYC Docs Fetch Error:", dErr);
        throw dErr;
      }

      const { data: profile, error: pErr } = await supabase.from("profiles").select("kyc_status").eq("id", user.id).maybeSingle();
      if (pErr) console.error("Profile KYC Status Error:", pErr);

      return {
        documents: docs || [],
        overallStatus: profile?.kyc_status || "not_started"
      };
    },
    enabled: !!user,
    staleTime: 60 * 1000,
  });

  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase
      .channel(`user-kyc-docs-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "user_documents",
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ["user-kyc-docs", user.id] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, queryClient]);

  useEffect(() => {
    if (kycError) {
      toast.error("Failed to load KYC documents. Please refresh.");
    }
  }, [kycError]);

  const kycDocs = [
    { name: "Aadhaar Card", type: "aadhaar" as const },
    { name: "PAN Card", type: "pan" as const },
    { name: "Driving License", type: "driving_license" as const },
  ].map(doc => {
    const match = kycData?.documents.find((d: any) => d.document_type === doc.type);
    return {
      ...doc,
      status: match?.status || "not_submitted",
      doc_number: match?.document_number || null,
    };
  });

  const maskDocNumber = (num?: string | null) => {
    if (!num) return "";
    if (num.length <= 4) return num;
    return `•••• ${num.slice(-4)}`;
  };

  useEffect(() => {
    if (!authLoading && !user) navigate("/login");
  }, [user, authLoading, navigate]);

  // Dynamic bookings fetching
  const { data: bookings = [], isLoading: bookingsLoading } = useQuery({
    queryKey: ["user-bookings", user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data: bookingsData, error: bErr } = await supabase
        .from("bookings")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (bErr) throw bErr;
      if (!bookingsData) return [];

      // Batch-fetch cab_bookings metadata for any cab/vehicle/outstation bookings
      const cabBookingIds = bookingsData
        .filter((b) => ["cab", "vehicle", "outstation", "cab_package"].includes(String(b.listing_type)))
        .map((b) => b.id);
      const cabBookingMap = new Map<string, any>();
      if (cabBookingIds.length > 0) {
        try {
          const { data: cabRows } = await supabase
            .from("cab_bookings")
            .select("booking_id, pickup_location, drop_location, cab_type, booking_source, distance_km, travel_date, return_date")
            .in("booking_id", cabBookingIds);
          (cabRows || []).forEach((row: any) => {
            if (row?.booking_id) cabBookingMap.set(row.booking_id, row);
          });
        } catch (cabErr) {
          console.warn("[UserProfile] cab_bookings fetch failed:", cabErr);
        }
      }

      // Fetch details in parallel groups for efficiency
      const results = await Promise.all(bookingsData.map(async (b) => {
        let parsedNotes: any = null;
        try {
          if (b.notes) parsedNotes = JSON.parse(b.notes);
        } catch {
          /* plain text notes */
        }

        if (
          ["cab", "vehicle", "outstation", "cab_package"].includes(String(b.listing_type)) ||
          Boolean(parsedNotes?.cabDetails) ||
          cabBookingMap.has(b.id)
        ) {
          const cabDetails = parsedNotes?.cabDetails;
          const cabRow = cabBookingMap.get(b.id);
          const pickup = cabDetails?.pickup_location || cabRow?.pickup_location || "";
          const drop = cabDetails?.drop_location || cabRow?.drop_location || "";
          const rawCabType = String(cabDetails?.cab_type || cabRow?.cab_type || "Sedan");
          const matchedCategory: OutstationCabCategory =
            rawCabType === "MUV" || rawCabType === "SUV" || rawCabType === "Tempo Traveller" || rawCabType === "Urbania"
              ? rawCabType
              : "Sedan";
          const source = cabDetails?.booking_source || cabRow?.booking_source || parsedNotes?.orderServiceType || "";
          const title =
            cabDetails?.package_name
              ? `${cabDetails.package_name}${rawCabType ? ` (${rawCabType})` : ""}`
              : cabDetails?.booking_type
              ? cabDetails.booking_type
              : pickup && drop
              ? `${pickup} → ${drop}${rawCabType ? ` (${rawCabType})` : ""}`
              : source === "cab_package"
              ? `Cab Package (${rawCabType})`
              : source === "outstation_cab" || source === "outstation"
              ? `Outstation Cab (${rawCabType})`
              : `Cab Booking (${rawCabType})`;

          return {
            ...b,
            listing_title: title,
            listing_image: getCategoryModelMeta(null, matchedCategory).img,
            listing_location: pickup && drop ? `${pickup} → ${drop}` : pickup || drop || "Bengaluru",
          };
        }

        let table = "";
        if (b.listing_type === "stay") table = "stays";
        else if (b.listing_type === "car") table = "cars";
        else if (b.listing_type === "bike") table = "bikes";
        else if (b.listing_type === "experience") table = "experiences";
        else if (b.listing_type === "hotel") table = "hotels";
        else if (b.listing_type === "resort") table = "resorts";

        if (!table) return { ...b, listing_title: "Deleted Listing", listing_image: null };

        // Cast to any to bypass table strictness in this polymorphic scenario
        const { data } = await (supabase as any).from(table).select("title, images, location").eq("id", b.listing_id).maybeSingle();
        return {
          ...b,
          listing_title: (data as any)?.title || "Deleted Listing",
          listing_image: (data as any)?.images?.[0] || null,
          listing_location: (data as any)?.location || "N/A"
        };
      }));

      // Also fetch package bookings from package_bookings
      let pkgResults: any[] = [];
      try {
        const { data: pkgBookingsData } = await supabase
          .from("package_bookings" as any)
          .select("*, tour_packages(name, cover_image, destination, duration), package_departures(departure_date), package_travellers(*)")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false });

        pkgResults = (pkgBookingsData || []).map((pb: any) => {
          const depDate =
            pb.package_departures?.departure_date ||
            pb.travel_date ||
            pb.created_at;
          const pkgTravellers = Array.isArray(pb.package_travellers)
            ? pb.package_travellers
            : [];
          const totalGuests =
            Number(pb.pax_count || 0) ||
            Number(pb.adults_count || 0) + Number(pb.children_count || 0) ||
            pkgTravellers.length ||
            1;
          return {
            ...pb,
            is_package_booking: true,
            listing_type: "package",
            listing_title: pb.tour_packages?.name || "Experience Package",
            listing_image: pb.tour_packages?.cover_image || null,
            listing_location: pb.tour_packages?.destination || "India",
            booking_status: pb.booking_status || "confirmed",
            payment_status: pb.payment_status || "paid",
            start_date: depDate,
            end_date: depDate,
            total_price: Number(pb.total_amount ?? pb.amount_paid ?? 0),
            guests_count: totalGuests,
            travellers: pkgTravellers,
          };
        });
      } catch (pkgErr) {
        console.warn("[UserProfile] package_bookings fetch failed:", pkgErr);
      }

      return [...results, ...pkgResults].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    },
    enabled: !!user
  });

  // Fetch Wallet Settings for Referral text
  const { data: walletSettings } = useQuery({
    queryKey: ['wallet-settings-global'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('wallet_settings')
        .select('*')
        .maybeSingle();
      if (error && error.code !== 'PGRST116') throw error;
      return data || { program_enabled: false, referral_bonus: 0 };
    },
  });

  // Fetch User's Live Wallet Balance (auto-expiring due credits first)
  const { data: userWallet } = useQuery({
    queryKey: ["user-wallet-summary", user?.id],
    queryFn: async () => {
      if (!user) return null;
      try {
        const { error: rpcErr } = await supabase.rpc("expire_due_wallet_credits" as any, {
          p_user_id: user.id,
        });
        if (rpcErr) {
          await supabase.functions.invoke("expire-wallet-credits");
        }
      } catch {
        /* non-fatal */
      }
      const { data } = await supabase
        .from("wallets")
        .select("id, balance, lifetime_earned, lifetime_redeemed")
        .eq("user_id", user.id)
        .maybeSingle();
      return data || { id: null, balance: 0, lifetime_earned: 0, lifetime_redeemed: 0 };
    },
    enabled: !!user,
  });

  // Fetch user's referrals & wallet transactions for Referral Journey
  const { data: userReferrals = [] } = useQuery({
    queryKey: ["user-referrals-list", user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from("referrals")
        .select("*")
        .eq("referrer_id", user.id)
        .order("created_at", { ascending: false });
      if (error) return [];
      return data || [];
    },
    enabled: !!user,
  });

  const { data: referralWalletTransactions = [] } = useQuery({
    queryKey: ["wallet-transactions", userWallet?.id],
    queryFn: async () => {
      if (!userWallet?.id) return [];
      const { data, error } = await supabase
        .from("wallet_transactions")
        .select("*")
        .eq("wallet_id", userWallet.id)
        .order("created_at", { ascending: false });
      if (error) return [];
      return data || [];
    },
    enabled: !!userWallet?.id,
  });

  // My Coupons: fetch coupons from hosts the user has booked with
  const { data: myCoupons = [], isLoading: couponsLoading } = useQuery({
    queryKey: ["my-coupons", user?.id],
    queryFn: async () => {
      if (!user) return [];
      // Query 1: New multi-user assignments
      const { data: data1 } = await supabase
        .from("host_coupons" as any)
        .select("*, host_coupon_assignments!inner(user_id)")
        .eq("host_coupon_assignments.user_id", user.id)
        .eq("is_active", true);

      // Query 2: Legacy single-user assignments
      const { data: data2 } = await supabase
        .from("host_coupons" as any)
        .select("*")
        .or(`target_user_id.eq.${user.id},target_email.eq.${user.email},target_phone.eq.${user.phone}`)
        .eq("is_active", true);

      // Merge and deduplicate
      const combinedData = [...(data1 || []), ...(data2 || [])];
      const uniqueDataMap = new Map();
      combinedData.forEach(c => uniqueDataMap.set(c.id, c));
      const finalData = Array.from(uniqueDataMap.values());

      const now = new Date();
      return finalData.filter((c: any) => {
        const exp = c.expires_at ?? c.ends_at;
        if (exp && new Date(exp) < now) return false;
        return true;
      });
    },
    enabled: !!user,
  });

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setAvatarUploading(true);
    try {
      const { publicUrl } = await uploadImage(file, `profiles/${user.id}`);
      await updateProfile.mutateAsync({
        userId: user.id,
        updates: { profile_image: publicUrl } as any,
      });
      // Immediately patch the cache so Avatar re-renders without waiting for refetch
      queryClient.setQueryData(['profile', user.id], (old: any) =>
        old ? { ...old, profile_image: publicUrl } : old
      );
      toast.success("Profile photo updated!");
    } catch (err: any) {
      toast.error(err.message || "Failed to upload photo");
    } finally {
      setAvatarUploading(false);
      if (avatarInputRef.current) avatarInputRef.current.value = "";
    }
  };

  const handleSaveProfile = async () => {
    if (!user) return;
    setEditing(false);
    const phone = form.phone
      ? (form.phone.startsWith('+') ? form.phone : `+91${form.phone}`)
      : null;
    const updates = {
      full_name: form.full_name,
      display_name: form.display_name,
      phone,
      date_of_birth: form.dob || null,
      gender: form.gender,
      city: form.city,
      state: form.state,
    };
    try {
      await updateProfile.mutateAsync({ userId: user.id, updates: updates as any });
      // Immediately patch the cache so the name/phone updates without waiting for refetch
      queryClient.setQueryData(['profile', user.id], (old: any) =>
        old ? { ...old, ...updates } : old
      );
      toast.success("Profile updated successfully!");
    } catch (err: any) {
      console.error("Profile Update Error:", err);
      toast.error(err.message || "Failed to update profile");
      setEditing(true);
    }
  };

  const handleChangePassword = async () => {
    if (passwords.newPw !== passwords.confirm) {
      toast.error("Passwords don't match");
      return;
    }
    if (passwords.newPw.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    
    try {
      const { error } = await supabase.auth.updateUser({
        password: passwords.newPw,
        current_password: passwords.current
      } as any);
      
      if (error) throw error;

      await createNotification({
        user_id: user.id,
        title: "Password Changed Successfully 🔒",
        message: "Your account password was recently changed. If you didn't perform this action, please contact support immediately.",
        type: "security",
        link: "/profile/security",
      });
      
      toast.success("Password changed successfully!");
      setPasswords({ current: "", newPw: "", confirm: "" });
    } catch (error: any) {
      console.error("Password Update Error:", error);
      toast.error(error.message || "Failed to update password");
    }
  };

  const handleSignOut = async () => {
    await signOut();
    window.location.href = '/';
  };

  const navigateSection = (section: Section) => {
    setActiveSection(section);
    if (section === "profile") navigate("/profile");
    else navigate(`/profile/${section}`);
  };

  if (authLoading || profileLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary-text" />
      </div>
    );
  }

  const kycVerifiedCount = kycDocs.filter((d) => d.status === "verified").length;
  const kycProgress = (kycVerifiedCount / kycDocs.length) * 100;
  const overallKycStatus = kycData?.overallStatus || "not_started";

  const statusColor: Record<string, string> = {
    confirmed: "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-800",
    pending: "bg-yellow-100 text-yellow-700 border-yellow-200 dark:bg-yellow-950/40 dark:text-yellow-400 dark:border-yellow-800",
    completed: "bg-green-100 text-green-800 border-green-200 dark:bg-green-950/40 dark:text-green-400 dark:border-green-800",
    cancelled: "bg-destructive/10 text-destructive border-destructive/20",
    failed: "bg-destructive/10 text-destructive border-destructive/20",
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="border-b border-border bg-card">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <button onClick={() => navigate("/")} className="transition-transform hover:scale-105 active:scale-95">
            <DynamicLogo />
          </button>
          <Button variant="ghost" size="sm" onClick={handleSignOut} className="text-muted-foreground">
            <LogOut className="h-4 w-4 mr-2" /> Sign Out
          </Button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-6 flex flex-col lg:flex-row gap-6">
        {/* Sidebar (desktop only; mobile uses horizontal nav below) */}
        <aside className="hidden lg:block lg:w-64 shrink-0">
          <Card className="sticky top-6">
            <CardContent className="p-4">
              {/* Profile card */}
              <div className="flex items-center gap-3 mb-4 pb-4 border-b border-border">
                <Avatar className="h-12 w-12">
                  <AvatarImage src={profile?.profile_image || ""} />
                  <AvatarFallback className="bg-primary text-primary-foreground font-semibold">
                    {(form.display_name || form.full_name)?.charAt(0) || "U"}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <p className="font-semibold text-foreground text-sm truncate">
                    {profile?.display_name || profile?.full_name || "Guest User"}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">{(profile as any)?.email || user?.email}</p>
                </div>
              </div>

              {/* Nav */}
              <nav className="space-y-1">
                {navItems.map((item) => (
                  <button
                    key={item.section}
                    onClick={() => navigateSection(item.section)}
                    className={cn(
                      "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all",
                      activeSection === item.section
                        ? "bg-primary text-primary-foreground font-medium"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                    )}
                  >
                    <item.icon className="h-4 w-4" />
                    {item.label}
                  </button>
                ))}
                <Separator className="my-2" />
                <button
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-destructive hover:bg-destructive/10 transition-all"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </nav>
            </CardContent>
          </Card>
        </aside>

        {/* Mobile bottom nav — hidden */}

        {/* Mobile horizontal section nav */}
        <div className="lg:hidden flex items-center gap-2 overflow-x-auto pb-1 hide-scrollbar">
          {navItems.map((item) => (
            <button
              key={item.section}
              type="button"
              onClick={() => navigateSection(item.section)}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-medium whitespace-nowrap border transition-colors shrink-0",
                activeSection === item.section
                  ? "bg-[#005445] text-[#E5F76D] border-[#005445]"
                  : "bg-card text-muted-foreground border-border hover:text-foreground"
              )}
            >
              <item.icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          ))}
        </div>

        {/* Main Content */}
        <main className="flex-1 min-w-0">
          <motion.div
            key={activeSection}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            {/* ====== My Profile ====== */}
            {activeSection === "profile" && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h1 className="text-2xl font-bold text-foreground">My Profile</h1>
                    <p className="text-xs sm:text-sm text-muted-foreground">
                      Manage your account details, saved travellers, bookings, and rewards.
                    </p>
                  </div>
                  <Button
                    variant={editing ? "default" : "outline"}
                    size="sm"
                    onClick={() => editing ? handleSaveProfile() : setEditing(true)}
                  >
                    {editing ? <><Save className="h-4 w-4 mr-1" /> Save Changes</> : <><Edit2 className="h-4 w-4 mr-1" /> Edit</>}
                  </Button>
                </div>

                {/* Account Overview Quick Stats */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <button
                    type="button"
                    onClick={() => navigateSection("bookings")}
                    className="p-4 rounded-2xl border border-border bg-card hover:border-primary-text/40 text-left transition-all"
                  >
                    <p className="text-xs text-muted-foreground">Total Bookings</p>
                    <p className="text-xl font-bold text-foreground mt-1">{bookings.length}</p>
                    <span className="text-[11px] text-primary-text font-medium inline-flex items-center gap-0.5 mt-1">
                      View history <ChevronRight className="h-3 w-3" />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateSection("wallet")}
                    className="p-4 rounded-2xl border border-border bg-card hover:border-primary-text/40 text-left transition-all"
                  >
                    <p className="text-xs text-muted-foreground">Wing Credits</p>
                    <p className="text-xl font-bold text-primary-text mt-1">
                      ₹{Number(userWallet?.balance || 0).toLocaleString("en-IN")}
                    </p>
                    <span className="text-[11px] text-primary-text font-medium inline-flex items-center gap-0.5 mt-1">
                      View wallet <ChevronRight className="h-3 w-3" />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateSection("kyc")}
                    className="p-4 rounded-2xl border border-border bg-card hover:border-primary-text/40 text-left transition-all"
                  >
                    <p className="text-xs text-muted-foreground">KYC Verification</p>
                    <p className="text-base font-bold text-foreground mt-1 capitalize">
                      {overallKycStatus.replace(/_/g, " ")}
                    </p>
                    <span className="text-[11px] text-primary-text font-medium inline-flex items-center gap-0.5 mt-1">
                      {kycVerifiedCount}/{kycDocs.length} docs <ChevronRight className="h-3 w-3" />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateSection("travellers")}
                    className="p-4 rounded-2xl border border-border bg-card hover:border-primary-text/40 text-left transition-all"
                  >
                    <p className="text-xs text-muted-foreground">Saved Travellers</p>
                    <p className="text-xl font-bold text-foreground mt-1">{savedTravellers.length}</p>
                    <span className="text-[11px] text-primary-text font-medium inline-flex items-center gap-0.5 mt-1">
                      Manage <ChevronRight className="h-3 w-3" />
                    </span>
                  </button>
                </div>

                {/* Recent Bookings Snapshot */}
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                    <div>
                      <CardTitle className="text-base">Recent Bookings</CardTitle>
                      <CardDescription>Your latest trips and reservations</CardDescription>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => navigateSection("bookings")}>
                      View All
                    </Button>
                  </CardHeader>
                  <CardContent>
                    {bookings.length === 0 ? (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2">
                        <p className="text-sm text-muted-foreground">
                          No bookings yet. Explore packages and cab transfers to plan your next trip.
                        </p>
                        <Button size="sm" onClick={() => navigate("/experiences")} className="shrink-0">
                          Explore Packages
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {bookings.slice(0, 2).map((b: any) => (
                          <div
                            key={b.id}
                            onClick={() => setSelectedBooking(b)}
                            className="p-3 rounded-xl border border-border bg-muted/20 hover:bg-muted/40 cursor-pointer flex items-center justify-between gap-3 transition-colors"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-sm text-foreground truncate">{b.listing_title}</p>
                              <p className="text-xs text-muted-foreground mt-0.5">
                                {format(new Date(b.start_date), "MMM d, yyyy")} · ₹{Number(b.total_price || 0).toLocaleString("en-IN")}
                              </p>
                            </div>
                            <Badge variant="outline" className={cn("text-[10px] capitalize shrink-0", statusColor[b.booking_status] || "")}>
                              {b.booking_status}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-6">
                    {/* Avatar */}
                    <div className="flex items-center gap-4 mb-6">
                      <div className="relative">
                        <Avatar className="h-20 w-20">
                          <AvatarImage src={profile?.profile_image || ""} />
                          <AvatarFallback className="bg-primary text-primary-foreground text-2xl font-bold">
                            {(form.display_name || form.full_name)?.charAt(0) || "U"}
                          </AvatarFallback>
                        </Avatar>
                        <input
                          ref={avatarInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={handleAvatarChange}
                        />
                        <button
                          type="button"
                          onClick={() => avatarInputRef.current?.click()}
                          disabled={avatarUploading}
                          className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center disabled:opacity-60"
                        >
                          {avatarUploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                      <div>
                        <h2 className="text-lg font-semibold text-foreground">
                          {profile?.display_name || profile?.full_name || "Guest User"}
                        </h2>
                        <p className="text-sm text-muted-foreground">{(profile as any)?.email || user?.email}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Full Name</Label>
                        <Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} disabled={!editing} />
                      </div>
                      <div className="space-y-2">
                        <Label>Display Name</Label>
                        <Input value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} disabled={!editing} placeholder="How others see you" />
                      </div>
                      <div className="space-y-2">
                        <Label>Email</Label>
                        <Input value={(profile as any)?.email || user?.email || ""} disabled className="bg-muted/30" />
                        <Badge variant="outline" className="text-[10px] text-accent border-accent/30">Verified</Badge>
                      </div>
                      <div className="space-y-2">
                        <Label>WhatsApp Number</Label>
                        <div className="flex gap-2 items-center">
                          <Input value={user?.phone || form.phone || "Not linked"} disabled className="bg-muted/30 flex-1" />
                          {user?.phone ? (
                            <Badge variant="outline" className="text-[10px] text-accent border-accent/30 shrink-0">Verified</Badge>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              className="shrink-0 bg-[#25D366] text-white hover:bg-[#25D366]/90"
                              onClick={() => toast({ title: "Link WhatsApp", description: "To link your WhatsApp, please log out and sign in using your WhatsApp number. Your accounts will be securely merged based on your email." })}
                            >
                              Link WhatsApp
                            </Button>
                          )}
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label>Date of Birth</Label>
                        <DOBPicker
                          value={form.dob}
                          onChange={(val) => setForm({ ...form, dob: val })}
                          disabled={!editing}
                        />
                        {form.dob && isValid(parseISO(form.dob)) && !editing && (
                          <p className="text-xs text-muted-foreground">
                            {format(parseISO(form.dob), "MMMM d, yyyy")}
                          </p>
                        )}
                      </div>
                      <div className="space-y-2">
                        <Label>Gender</Label>
                        <RadioGroup value={form.gender} onValueChange={(v) => setForm({ ...form, gender: v })} disabled={!editing} className="flex gap-4 pt-2">
                          {[["male", "Male"], ["female", "Female"], ["other", "Other"]].map(([val, label]) => (
                            <div key={val} className="flex items-center gap-2">
                              <RadioGroupItem value={val} id={val} disabled={!editing} />
                              <Label htmlFor={val} className="cursor-pointer text-sm">{label}</Label>
                            </div>
                          ))}
                        </RadioGroup>
                      </div>
                      <div className="space-y-2">
                        <Label>City</Label>
                        <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} disabled={!editing} />
                      </div>
                      <div className="space-y-2">
                        <Label>State</Label>
                        <Input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} disabled={!editing} />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Saved Travellers Summary inside Profile Settings */}
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                    <div>
                      <CardTitle className="text-base">Saved Travellers</CardTitle>
                      <CardDescription>
                        Co-travellers mapped to your account for quick multi-traveller package booking.
                      </CardDescription>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => setActiveSection("travellers")}>
                      Manage ({savedTravellers.length})
                    </Button>
                  </CardHeader>
                  <CardContent>
                    {savedTravellers.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        No saved travellers yet. Book a multi-traveller package or add co-travellers in{" "}
                        <button
                          type="button"
                          onClick={() => setActiveSection("travellers")}
                          className="text-primary-text font-medium underline"
                        >
                          Saved Travellers
                        </button>
                        .
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {savedTravellers.slice(0, 4).map((t, idx) => (
                          <div key={idx} className="p-3 rounded-xl border border-border bg-muted/30 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold text-sm text-foreground truncate">{t.name}</p>
                              <p className="text-xs text-muted-foreground">
                                {[t.age ? `Age ${t.age}` : null, t.gender].filter(Boolean).join(" · ")}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

              </div>
            )}

            {/* ====== Saved Travellers ====== */}
            {activeSection === "travellers" && (
              <div className="space-y-6">
                <div>
                  <h1 className="text-2xl font-bold text-foreground">Saved Travellers</h1>
                  <p className="text-sm text-muted-foreground mt-1">
                    Traveller details mapped to your account from bookings or added here for faster checkout.
                  </p>
                </div>

                {/* Add New Traveller */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Add Traveller</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="space-y-1.5">
                        <Label>Full Name *</Label>
                        <Input
                          value={newTraveller.name}
                          onChange={(e) => setNewTraveller({ ...newTraveller, name: e.target.value })}
                          placeholder="Full name"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Age *</Label>
                        <Input
                          type="number"
                          value={newTraveller.age}
                          onChange={(e) => setNewTraveller({ ...newTraveller, age: e.target.value })}
                          placeholder="Age"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Gender *</Label>
                        <Select
                          value={newTraveller.gender}
                          onValueChange={(v) => setNewTraveller({ ...newTraveller, gender: v })}
                        >
                          <SelectTrigger><SelectValue placeholder="Select gender" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Male">Male</SelectItem>
                            <SelectItem value="Female">Female</SelectItem>
                            <SelectItem value="Other">Other</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label>Email (optional)</Label>
                        <Input
                          type="email"
                          value={newTraveller.email}
                          onChange={(e) => setNewTraveller({ ...newTraveller, email: e.target.value })}
                          placeholder="Email address"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Mobile (optional)</Label>
                        <Input
                          type="tel"
                          value={newTraveller.mobile}
                          onChange={(e) => setNewTraveller({ ...newTraveller, mobile: e.target.value })}
                          placeholder="Mobile number"
                        />
                      </div>
                    </div>
                    <Button onClick={handleAddTraveller} disabled={savingTraveller} size="sm" className="gap-1.5">
                      <Plus className="h-4 w-4" />
                      {savingTraveller ? "Saving…" : "Save Traveller"}
                    </Button>
                  </CardContent>
                </Card>

                {/* Saved Travellers List */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Your Travellers ({savedTravellers.length})</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {savedTravellers.length === 0 ? (
                      <p className="text-sm text-muted-foreground py-4 text-center">
                        No travellers saved yet.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {savedTravellers.map((t, idx) => (
                          <div
                            key={idx}
                            className="p-3.5 rounded-xl border border-border bg-muted/20 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-sm text-foreground">{t.name}</p>
                              <p className="text-xs text-muted-foreground mt-0.5">
                                {[t.age ? `Age ${t.age}` : null, t.gender, t.email, t.mobile].filter(Boolean).join(" · ")}
                              </p>
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={savingTraveller}
                              onClick={() => handleRemoveTraveller(idx)}
                              aria-label={`Remove ${t.name}`}
                              className="text-muted-foreground hover:text-destructive shrink-0"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}

            {/* ====== My Coupons ====== */}
            {activeSection === "coupons" && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h1 className="text-2xl font-bold text-foreground">🎁 Your Coupons</h1>
                    <p className="text-sm text-muted-foreground mt-1">Exclusive discounts assigned to your account.</p>
                  </div>
                  <Ticket className="h-8 w-8 text-primary-text/20" />
                </div>

                {couponsLoading ? (
                  <div className="flex items-center justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary-text" /></div>
                ) : myCoupons.length === 0 ? (
                  <Card className="border-border/50 bg-muted/20 border-dashed">
                    <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                      <Ticket className="h-12 w-12 text-muted-foreground/30 mb-4" />
                      <h3 className="text-lg font-semibold mb-1">No coupons available</h3>
                      <p className="text-sm text-muted-foreground max-w-sm mx-auto">
                        You don't have any VIP coupons assigned to your account right now. Keep exploring and booking to unlock exclusive offers!
                      </p>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {myCoupons.map((coupon: any) => (
                      <Card key={coupon.id} className="relative overflow-hidden border-emerald-500/30 bg-emerald-50/50 shadow-sm transition-transform hover:scale-[1.02]">
                        <div className="absolute top-0 right-0 w-16 h-16 bg-emerald-500/10 rounded-bl-full" />
                        <CardContent className="p-5 flex flex-col h-full justify-between">
                          <div className="flex justify-between items-start mb-4">
                            <div>
                              <Badge variant="outline" className="text-emerald-700 border-emerald-200 bg-emerald-100/50 mb-2 font-semibold">VIP OFFER</Badge>
                              <h3 className="text-2xl font-black text-emerald-800 tracking-tight">
                                {coupon.discount_percent ? `${coupon.discount_percent}% OFF` : `₹${coupon.discount_value} OFF`}
                              </h3>
                            </div>
                            <div className="h-10 w-10 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-600">
                              <Ticket className="h-5 w-5" />
                            </div>
                          </div>
                          
                          <div className="space-y-4">
                            <div className="bg-white/60 p-3 rounded-lg border border-emerald-100 flex items-center justify-between">
                              <span className="font-mono text-lg font-bold text-foreground tracking-wider">{coupon.code}</span>
                              <Button size="sm" variant="ghost" className="h-8 px-2 text-emerald-700 hover:text-emerald-800 hover:bg-emerald-100" onClick={() => {
                                navigator.clipboard.writeText(coupon.code);
                                toast.success("Coupon code copied!");
                              }}>
                                <Copy className="h-4 w-4" />
                              </Button>
                            </div>
                            
                            <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium">
                              <Clock className="h-3.5 w-3.5" />
                              {coupon.expires_at || coupon.ends_at 
                                ? `Valid until: ${format(new Date(coupon.expires_at || coupon.ends_at), 'dd MMM yyyy')}`
                                : 'No expiry date'}
                            </div>
                          </div>
                        </CardContent>
                        {/* Ticket perforations */}
                        <div className="absolute -left-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-background border-r border-emerald-500/30" />
                        <div className="absolute -right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-background border-l border-emerald-500/30" />
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ====== Booking History ====== */}
            {activeSection === "bookings" && (
              <div className="space-y-6">
                <h1 className="text-2xl font-bold text-foreground">Booking History</h1>
                <Tabs defaultValue="all">
                  <TabsList className="w-full sm:w-auto grid grid-cols-4 sm:inline-flex">
                    <TabsTrigger value="all" className="text-xs sm:text-sm">All</TabsTrigger>
                    <TabsTrigger value="active" className="text-xs sm:text-sm">Active</TabsTrigger>
                    <TabsTrigger value="completed" className="text-xs sm:text-sm">Completed</TabsTrigger>
                    <TabsTrigger value="cancelled" className="text-xs sm:text-sm">Cancelled</TabsTrigger>
                  </TabsList>

                  {([
                    { value: "all",       filter: (b: any) => true },
                    { value: "active",    filter: (b: any) => b.booking_status === "confirmed" || b.booking_status === "pending" },
                    { value: "completed", filter: (b: any) => b.booking_status === "completed" },
                    { value: "cancelled", filter: (b: any) => b.booking_status === "cancelled" },
                  ] as const).map(({ value, filter }) => (
                    <TabsContent key={value} value={value} className="space-y-4 mt-4">
                      {bookingsLoading ? (
                        <div className="space-y-4">
                          {[1, 2].map(i => (
                            <div key={i} className="h-28 w-full bg-muted animate-pulse rounded-xl" />
                          ))}
                        </div>
                      ) : (
                        <>
                          {bookings.filter(filter).map((booking) => (
                            <Card key={booking.id} className="overflow-hidden">
                              <CardContent className="p-0 flex flex-col sm:flex-row">
                                <div className="sm:w-32 h-24 sm:h-auto bg-muted flex items-center justify-center overflow-hidden">
                                  {booking.listing_image ? (
                                    <img src={booking.listing_image} alt={booking.listing_title} className="w-full h-full object-cover" />
                                  ) : (
                                    <Calendar className="h-8 w-8 text-muted-foreground" />
                                  )}
                                </div>
                                <div className="flex-1 p-4">
                                  <div className="flex items-start justify-between gap-2">
                                    <div>
                                      <p className="font-semibold text-foreground text-sm line-clamp-1">{booking.listing_title}</p>
                                      <p className="text-[10px] text-muted-foreground mt-0.5 font-mono">
                                        {booking.booking_ref || booking.id}
                                      </p>
                                    </div>
                                    <Badge
                                      variant="outline"
                                      className={cn(
                                        "text-[10px] capitalize shrink-0",
                                        booking.payment_status === "failed"
                                          ? statusColor.failed
                                          : statusColor[booking.booking_status] || "bg-muted text-muted-foreground"
                                      )}
                                    >
                                      {booking.payment_status === "failed" ? "Payment Failed" : booking.booking_status}
                                    </Badge>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-xs text-muted-foreground">
                                    <span className="flex items-center gap-1">
                                      <Calendar className="h-3 w-3" />
                                      {booking.is_package_booking
                                        ? format(new Date(booking.start_date), "MMM d, yyyy")
                                        : `${format(new Date(booking.start_date), "MMM d")} – ${format(new Date(booking.end_date), "MMM d, yyyy")}`}
                                    </span>
                                    {booking.is_package_booking && (
                                      <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                                        Package · {booking.guests_count} {booking.guests_count === 1 ? "Traveller" : "Travellers"}
                                      </Badge>
                                    )}
                                    <span className="font-semibold text-foreground">₹{Number(booking.total_price || 0).toLocaleString("en-IN")}</span>
                                  </div>
                                  <Button variant="outline" size="sm" className="mt-2 text-xs h-8" onClick={() => setSelectedBooking(booking)}>
                                    View Details <ChevronRight className="h-3 w-3 ml-1" />
                                  </Button>
                                </div>
                              </CardContent>
                            </Card>
                          ))}
                          {bookings.filter(filter).length === 0 && (
                            <Card>
                              <CardContent className="p-8 sm:p-12 text-center">
                                <Calendar className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                                <p className="text-muted-foreground mb-4">No {value !== "all" ? value : ""} bookings found</p>
                                <Button onClick={() => navigate("/experiences")}>Start Exploring</Button>
                              </CardContent>
                            </Card>
                          )}
                        </>
                      )}
                    </TabsContent>
                  ))}
                </Tabs>

                {/* Booking Details Dialog */}
                <Dialog open={!!selectedBooking} onOpenChange={(open) => { if (!open) setSelectedBooking(null); }}>
                  <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
                    {selectedBooking && (() => {
                      let parsed: any = null;
                      try { if (selectedBooking.notes) parsed = JSON.parse(selectedBooking.notes); } catch { /* plain text */ }
                      const primary = parsed?.primaryGuest;
                      const extras = parsed?.additionalGuests?.filter((g: any) => g.name?.trim()) ?? [];
                      const totalAmount = Number(selectedBooking.total_price) || 0;

                      return (
                        <>
                          <DialogHeader>
                            <DialogTitle className="text-lg">Booking Details</DialogTitle>
                          </DialogHeader>

                          {/* Listing Info */}
                          <div className="space-y-5 mt-2">
                            <div className="flex gap-4">
                              {selectedBooking.listing_image ? (
                                <img src={selectedBooking.listing_image} alt={selectedBooking.listing_title} className="w-24 h-20 rounded-xl object-cover shrink-0" />
                              ) : (
                                <div className="w-24 h-20 rounded-xl bg-muted flex items-center justify-center shrink-0">
                                  <Calendar className="h-6 w-6 text-muted-foreground" />
                                </div>
                              )}
                                <div>
                                <p className="font-semibold text-foreground">{selectedBooking.listing_title}</p>
                                {selectedBooking.listing_location && (
                                  <p className="text-xs text-muted-foreground mt-0.5">{selectedBooking.listing_location}</p>
                                )}
                                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                  <Badge variant="outline" className="capitalize text-[10px]">{selectedBooking.listing_type}</Badge>
                                  <Badge variant="secondary" className="font-mono text-[10px]">{formatOrderNumber(selectedBooking)}</Badge>
                                  {selectedBooking.booking_channel && (
                                    <Badge variant="outline" className="text-[10px]">{getChannelBadgeLabel(selectedBooking.booking_channel)}</Badge>
                                  )}
                                </div>
                              </div>
                            </div>

                            <Separator />

                            {/* Dates & Status */}
                            <div className="grid grid-cols-2 gap-4">
                              {selectedBooking.is_package_booking ? (
                                <>
                                  <div>
                                    <p className="text-xs text-muted-foreground">Departure Date</p>
                                    <p className="font-medium text-sm">{format(new Date(selectedBooking.start_date), "MMM d, yyyy")}</p>
                                  </div>
                                  {selectedBooking.pickup_point && (
                                    <div>
                                      <p className="text-xs text-muted-foreground">Pickup Point</p>
                                      <p className="font-medium text-sm">{selectedBooking.pickup_point}</p>
                                    </div>
                                  )}
                                </>
                              ) : (
                                <>
                                  <div>
                                    <p className="text-xs text-muted-foreground">Check-in</p>
                                    <p className="font-medium text-sm">{format(new Date(selectedBooking.start_date), "MMM d, yyyy")}</p>
                                  </div>
                                  <div>
                                    <p className="text-xs text-muted-foreground">Check-out</p>
                                    <p className="font-medium text-sm">{format(new Date(selectedBooking.end_date), "MMM d, yyyy")}</p>
                                  </div>
                                </>
                              )}
                              <div>
                                <p className="text-xs text-muted-foreground">Booking Status</p>
                                <Badge variant="outline" className={cn("mt-1 capitalize text-[10px]", statusColor[selectedBooking.booking_status] || "")}>
                                  {selectedBooking.booking_status}
                                </Badge>
                              </div>
                              <div>
                                <p className="text-xs text-muted-foreground">Payment Status</p>
                                <Badge variant="outline" className={cn("mt-1 capitalize text-[10px]", selectedBooking.payment_status === 'completed' ? 'bg-green-100 text-green-700 border-green-200' : 'bg-yellow-100 text-yellow-700 border-yellow-200')}>
                                  {selectedBooking.payment_status || 'pending'}
                                </Badge>
                              </div>
                            </div>

                            <Separator />

                            {/* Pricing */}
                            <div>
                              <p className="text-sm font-semibold text-foreground mb-3">Pricing</p>
                              <div className="space-y-2 text-sm">
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">{selectedBooking.is_package_booking ? "Total Amount" : "Total Rent"}</span>
                                  <span className="font-semibold text-foreground">₹{totalAmount.toLocaleString("en-IN")}</span>
                                </div>
                                {selectedBooking.is_package_booking && Number(selectedBooking.amount_paid || 0) > 0 && (
                                  <div className="flex justify-between text-emerald-600 font-medium">
                                    <span>Amount Paid</span>
                                    <span>₹{Number(selectedBooking.amount_paid).toLocaleString("en-IN")}</span>
                                  </div>
                                )}
                                {selectedBooking.is_package_booking && Number(selectedBooking.balance_due || 0) > 0 && (
                                  <div className="flex justify-between text-amber-600 font-medium">
                                    <span>Balance Due</span>
                                    <span>₹{Number(selectedBooking.balance_due).toLocaleString("en-IN")}</span>
                                  </div>
                                )}
                                {selectedBooking.is_package_booking && selectedBooking.coupon_code && (
                                  <div className="flex justify-between">
                                    <span className="text-muted-foreground">Coupon Applied</span>
                                    <span className="font-mono font-semibold text-emerald-700">{selectedBooking.coupon_code}</span>
                                  </div>
                                )}
                                {selectedBooking.is_package_booking && Number(selectedBooking.wing_credits_used || 0) > 0 && (
                                  <div className="flex justify-between text-emerald-700">
                                    <span>Wing Credits Used</span>
                                    <span>-₹{Number(selectedBooking.wing_credits_used).toLocaleString("en-IN")}</span>
                                  </div>
                                )}
                                {selectedBooking.booking_type && selectedBooking.duration_value && (
                                  <div className="flex justify-between">
                                    <span className="text-muted-foreground">Booking Type & Duration</span>
                                    <span className="capitalize">{selectedBooking.booking_type} - {selectedBooking.duration_value} {selectedBooking.booking_type === "daily" ? "Days" : selectedBooking.booking_type === "weekly" ? "Weeks" : "Months"}</span>
                                  </div>
                                )}
                                {(selectedBooking.advance_amount || selectedBooking.payment_status === "partial_paid") && (
                                  <>
                                    <div className="flex justify-between text-green-600 font-medium">
                                      <span>Advance Paid (20%)</span>
                                      <span>₹{(selectedBooking.advance_amount || (totalAmount * 0.2)).toLocaleString()}</span>
                                    </div>
                                    <div className="flex justify-between text-orange-600 font-medium">
                                      <span>Balance Due at Pickup</span>
                                      <span>₹{(selectedBooking.balance_amount || (totalAmount * 0.8)).toLocaleString()}</span>
                                    </div>
                                  </>
                                )}
                                {selectedBooking.booking_channel && (
                                  <div className="flex justify-between">
                                    <span className="text-muted-foreground">Booking Channel</span>
                                    <span className="capitalize">{selectedBooking.booking_channel}</span>
                                  </div>
                                )}
                              </div>
                            </div>

                            <Separator />

                            {/* Guest Details */}
                            <div>
                              <p className="text-sm font-semibold text-foreground mb-3">Guest Details</p>
                              {selectedBooking.is_package_booking && Array.isArray(selectedBooking.travellers) && selectedBooking.travellers.length > 0 ? (
                                <div className="space-y-2">
                                  {selectedBooking.travellers.map((t: any, idx: number) => (
                                    <div key={idx} className="p-3 rounded-xl bg-muted/40 text-sm">
                                      <p className="font-medium text-foreground">
                                        {t.name} {idx === 0 ? "(Primary)" : ""}
                                      </p>
                                      <p className="text-xs text-muted-foreground">
                                        {[t.age ? `Age ${t.age}` : null, t.gender, t.email, t.mobile].filter(Boolean).join(" · ")}
                                      </p>
                                    </div>
                                  ))}
                                </div>
                              ) : primary ? (
                                <div className="space-y-3">
                                  <div className="p-3 rounded-xl bg-muted/50">
                                    <p className="text-xs font-medium text-muted-foreground mb-1">Primary Guest</p>
                                    <p className="text-sm font-medium text-foreground">{primary.name}</p>
                                    {primary.email && <p className="text-xs text-muted-foreground">{primary.email}</p>}
                                    {primary.phone && <p className="text-xs text-muted-foreground">{primary.phone}</p>}
                                  </div>
                                  {extras.length > 0 && (
                                    <div className="p-3 rounded-xl bg-muted/30">
                                      <p className="text-xs font-medium text-muted-foreground mb-2">Additional Guests ({extras.length})</p>
                                      <div className="space-y-2">
                                        {extras.map((g: any, i: number) => (
                                          <div key={i} className="text-sm border-t border-border pt-2 first:border-0 first:pt-0">
                                            <span className="font-medium text-foreground">{g.name}</span>
                                            {g.phone && <span className="text-muted-foreground"> · {g.phone}</span>}
                                            {g.age && <span className="text-muted-foreground"> · Age {g.age}</span>}
                                            {g.id_proof && <span className="text-muted-foreground"> · ID: {g.id_proof}</span>}
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <p className="text-sm text-muted-foreground">
                                  {selectedBooking.guests_count ? `${selectedBooking.guests_count} guest${selectedBooking.guests_count > 1 ? 's' : ''}` : 'No guest details available'}
                                </p>
                              )}
                              {!parsed && selectedBooking.notes && (
                                <div className="mt-2 p-3 rounded-xl bg-muted/50">
                                  <p className="text-xs font-medium text-muted-foreground mb-1">Notes</p>
                                  <p className="text-sm text-foreground">{selectedBooking.notes}</p>
                                </div>
                              )}
                            </div>

                            <Separator />
                            {isBookingInvoiceEligible(selectedBooking) ? (
                              <Button
                                type="button"
                                variant="outline"
                                className="w-full gap-2"
                                onClick={() =>
                                  generateInvoicePDF({
                                    ...selectedBooking,
                                    service_title: selectedBooking.listing_title,
                                    base_amount:
                                      selectedBooking.base_amount ??
                                      Number(selectedBooking.total_price || 0) + Number(selectedBooking.wing_credits_used || 0),
                                    wing_credits_used: Number(selectedBooking.wing_credits_used || 0),
                                    final_amount: Number(selectedBooking.total_price || 0),
                                  })
                                }
                              >
                                <FileText className="h-4 w-4" />
                                Download GST Invoice
                              </Button>
                            ) : (
                              <div className="rounded-xl border border-border bg-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground">
                                GST invoice is generated only after payment is confirmed (current payment status:{" "}
                                <span className="font-semibold capitalize text-foreground">
                                  {selectedBooking.payment_status || "pending"}
                                </span>
                                ).
                              </div>
                            )}

                            {/* Booking ID and Actions */}
                            <div className="pt-3 border-t border-border flex flex-col gap-3">
                              <div className="flex justify-between items-start">
                                <div>
                                  <p className="text-[10px] text-muted-foreground font-mono">Booking ID: {selectedBooking.id}</p>
                                  {selectedBooking.transaction_id && (
                                    <p className="text-[10px] text-muted-foreground font-mono mt-0.5">Transaction ID: {selectedBooking.transaction_id}</p>
                                  )}
                                </div>
                                <div className="flex gap-2">
                                  {selectedBooking.is_package_booking && selectedBooking.package_id && (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => {
                                        setSelectedBooking(null);
                                        navigate(`/experiences/${selectedBooking.package_id}`);
                                      }}
                                    >
                                      View Package
                                    </Button>
                                  )}
                                  {!selectedBooking.is_package_booking &&
                                    selectedBooking.payment_status !== "failed" &&
                                    (selectedBooking.booking_status === "pending" || selectedBooking.booking_status === "confirmed") &&
                                    !isModifyingDates && (
                                    <>
                                      {!["cab", "vehicle", "outstation", "cab_package"].includes(String(selectedBooking.listing_type)) && (
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          className="h-8 text-xs border-primary text-primary-text hover:bg-primary/5"
                                          onClick={() => {
                                            setNewStartDate(new Date(selectedBooking.start_date));
                                            setNewEndDate(new Date(selectedBooking.end_date));
                                            setIsModifyingDates(true);
                                          }}
                                        >
                                          Modify Dates
                                        </Button>
                                      )}
                                      <Button
                                        variant="destructive"
                                        size="sm"
                                        className="h-8 text-xs"
                                        onClick={async () => {
                                          if (confirm("Are you sure you want to cancel this booking?")) {
                                            try {
                                              const { error } = await supabase
                                                .from("bookings")
                                                .update({ booking_status: "cancelled" } as any)
                                                .eq("id", selectedBooking.id);
                                              if (error) throw error;

                                              if (selectedBooking.host_id) {
                                                await createNotification({
                                                  user_id: selectedBooking.host_id,
                                                  title: "Booking Cancelled ❌",
                                                  message: `Booking #${selectedBooking.id} has been cancelled by the customer.`,
                                                  type: "bookings",
                                                  link: "/host/bookings",
                                                  reference_id: selectedBooking.id,
                                                  reference_type: "booking",
                                                });
                                              }

                                              toast.success("Booking cancelled successfully");
                                              setSelectedBooking(null);
                                              queryClient.invalidateQueries({ queryKey: ["user-bookings"] });
                                            } catch (err: any) {
                                              toast.error("Failed to cancel booking: " + err.message);
                                            }
                                          }
                                        }}
                                      >
                                        Cancel Booking
                                      </Button>
                                    </>
                                  )}
                                </div>
                              </div>

                              {/* Date Modification Form */}
                              {isModifyingDates && (
                                <div className="p-3 bg-muted/40 rounded-xl space-y-3 border border-border">
                                  <p className="text-xs font-semibold text-foreground">Select New Dates</p>
                                  <div className="grid grid-cols-2 gap-2">
                                    <div className="space-y-1">
                                      <Label className="text-[10px]">Start Date</Label>
                                      <Popover>
                                        <PopoverTrigger asChild>
                                          <Button variant="outline" size="sm" className="w-full text-left font-normal h-8 text-xs justify-start">
                                            <CalendarIcon className="mr-1.5 h-3.5 w-3.5 text-primary-text" />
                                            {newStartDate ? format(newStartDate, "MMM d, yyyy") : <span>Start Date</span>}
                                          </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-auto p-0" align="start">
                                          <CalendarPicker
                                            mode="single"
                                            selected={newStartDate}
                                            onSelect={setNewStartDate}
                                            disabled={(date) => date < new Date()}
                                            initialFocus
                                          />
                                        </PopoverContent>
                                      </Popover>
                                    </div>
                                    <div className="space-y-1">
                                      <Label className="text-[10px]">End Date</Label>
                                      <Popover>
                                        <PopoverTrigger asChild>
                                          <Button variant="outline" size="sm" className="w-full text-left font-normal h-8 text-xs justify-start">
                                            <CalendarIcon className="mr-1.5 h-3.5 w-3.5 text-primary-text" />
                                            {newEndDate ? format(newEndDate, "MMM d, yyyy") : <span>End Date</span>}
                                          </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-auto p-0" align="start">
                                          <CalendarPicker
                                            mode="single"
                                            selected={newEndDate}
                                            onSelect={setNewEndDate}
                                            disabled={(date) => date <= (newStartDate || new Date())}
                                            initialFocus
                                          />
                                        </PopoverContent>
                                      </Popover>
                                    </div>
                                  </div>
                                  <div className="flex gap-2 justify-end">
                                    <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setIsModifyingDates(false)}>
                                      Cancel
                                    </Button>
                                    <Button
                                      size="sm"
                                      className="h-7 text-xs bg-primary text-primary-foreground"
                                      disabled={!newStartDate || !newEndDate || newStartDate >= newEndDate}
                                      onClick={async () => {
                                        try {
                                          const startStr = format(newStartDate!, "yyyy-MM-dd");
                                          const endStr = format(newEndDate!, "yyyy-MM-dd");
                                          
                                          const { error } = await supabase
                                            .from("bookings")
                                            .update({ start_date: startStr, end_date: endStr } as any)
                                            .eq("id", selectedBooking.id);
                                          
                                          if (error) throw error;
                                          
                                          if (selectedBooking.host_id) {
                                            await createNotification({
                                              user_id: selectedBooking.host_id,
                                              title: "Booking Dates Modified 📅",
                                              message: `Customer has updated check-in/check-out dates for Booking #${selectedBooking.id} to ${format(newStartDate!, "MMM d")} — ${format(newEndDate!, "MMM d, yyyy")}.`,
                                              type: "bookings",
                                              link: "/host/bookings",
                                              reference_id: selectedBooking.id,
                                              reference_type: "booking",
                                            });
                                          }
                                          
                                          toast.success("Booking dates modified successfully!");
                                          setIsModifyingDates(false);
                                          setSelectedBooking(null);
                                          queryClient.invalidateQueries({ queryKey: ["user-bookings"] });
                                        } catch (err: any) {
                                          toast.error("Failed to modify dates: " + err.message);
                                        }
                                      }}
                                    >
                                      Save New Dates
                                    </Button>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </DialogContent>
                </Dialog>
              </div>
            )}

            {/* ====== KYC Review ====== */}
            {(activeSection === "kyc" || activeSection === "documents") && (
              <div className="space-y-6">
                <h1 className="text-2xl font-bold text-foreground">KYC Review</h1>

                {/* Overall status */}
                <Card>
                  <CardContent className="p-6">
                    {kycLoading ? (
                      <div className="space-y-3">
                         <div className="h-4 w-1/3 bg-muted animate-pulse rounded" />
                         <div className="h-2 w-full bg-muted animate-pulse rounded" />
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between mb-3">
                          <div>
                            <p className="text-sm font-medium text-foreground">
                              {overallKycStatus === "verified" ? "Fully Verified" : 
                               overallKycStatus === "submitted" ? "Under Review" : 
                               "Identity Verification"}
                            </p>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {kycVerifiedCount} of {kycDocs.length} documents verified
                            </p>
                          </div>
                          <div className="text-right">
                             <span className="text-sm font-bold text-primary-text">{Math.round(kycProgress)}%</span>
                          </div>
                        </div>
                        <Progress value={kycProgress} className="h-2" />
                      </>
                    )}
                  </CardContent>
                </Card>

                {/* Document rows */}
                <div className="space-y-3">
                  {kycLoading ? (
                    [1, 2, 3].map(i => (
                      <Card key={i} className="animate-pulse">
                        <CardContent className="p-4 h-20 bg-muted/50" />
                      </Card>
                    ))
                  ) : (
                    kycDocs.map((doc) => (
                      <Card key={doc.type}>
                        <CardContent className="p-4 flex items-center gap-4">
                          <div className={`h-10 w-10 rounded-full flex items-center justify-center ${
                            doc.status === "verified" ? "bg-primary/20" : "bg-muted"
                          }`}>
                            {doc.status === "verified" ? (
                              <ShieldCheck className="h-5 w-5 text-primary-text" />
                            ) : doc.status === "under_review" || doc.status === "pending" || doc.status === "uploading" ? (
                              <Clock className="h-5 w-5 text-muted-foreground" />
                            ) : (
                              <FileText className="h-5 w-5 text-muted-foreground" />
                            )}
                          </div>
                          <div className="flex-1">
                            <p className="font-medium text-foreground text-sm flex items-center gap-2">
                              {doc.name}
                              {doc.status === "verified" && doc.doc_number && (
                                <span className="text-xs font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                                  {maskDocNumber(doc.doc_number)}
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-muted-foreground capitalize mt-0.5">
                              {doc.status.replace("_", " ")}
                            </p>
                          </div>
                          {doc.status === "verified" ? (
                            <Badge variant="outline" className="text-green-600 border-green-200 bg-green-50 dark:bg-green-950/30 dark:border-green-800 text-[10px]">
                              <Check className="h-3 w-3 mr-1" /> Verified
                            </Badge>
                          ) : doc.status === "pending" || doc.status === "under_review" || doc.status === "uploading" ? (
                            <Badge variant="outline" className="text-yellow-600 border-yellow-200 bg-yellow-50 dark:bg-yellow-950/30 dark:border-yellow-800 text-[10px]">
                              <Clock className="h-3 w-3 mr-1" /> {doc.status === "pending" ? "Pending" : "Under Review"}
                            </Badge>
                          ) : doc.status === "skipped" ? (
                            <Badge variant="outline" className="text-muted-foreground border-border text-[10px]">
                              Skipped
                            </Badge>
                          ) : (
                            <Button 
                              size="sm" 
                              variant="outline" 
                              onClick={() => {
                                const step = doc.type === 'aadhaar' ? 2 : doc.type === 'pan' ? 3 : 4;
                                navigate(`/onboarding/user?step=${step}`);
                              }} 
                              className="text-xs h-8"
                            >
                              <Upload className="h-3 w-3 mr-1" /> Upload
                            </Button>
                          )}
                        </CardContent>
                      </Card>
                    ))
                  )}
                </div>

              </div>
            )}

            {/* ====== Security & Password ====== */}
            {activeSection === "security" && (
              <div className="space-y-6">
                <h1 className="text-2xl font-bold text-foreground">Security & Password</h1>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Change Password</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label>Current Password</Label>
                      <MaskedInput value={passwords.current} onChange={(v) => setPasswords({ ...passwords, current: v })} placeholder="Enter current password" />
                    </div>
                    <div className="space-y-2">
                      <Label>New Password</Label>
                      <MaskedInput value={passwords.newPw} onChange={(v) => setPasswords({ ...passwords, newPw: v })} placeholder="Enter new password" />
                      <PasswordStrengthMeter
                        password={passwords.newPw}
                        confirmPassword={passwords.confirm}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Confirm New Password</Label>
                      <MaskedInput value={passwords.confirm} onChange={(v) => setPasswords({ ...passwords, confirm: v })} placeholder="Re-enter new password" />
                    </div>
                    <Button onClick={handleChangePassword} disabled={!passwords.current || !passwords.newPw || !passwords.confirm}>
                      <Lock className="h-4 w-4 mr-2" /> Update Password
                    </Button>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Linked Accounts</CardTitle>
                    <CardDescription>Connect multiple sign-in methods to the same profile</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {/* Google */}
                    <div className="flex items-center justify-between p-3 rounded-xl border border-border">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center">
                          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                          </svg>
                        </div>
                        <div>
                          <p className="text-sm font-medium text-foreground">Google</p>
                          <p className="text-xs text-muted-foreground">
                            {user?.app_metadata?.providers?.includes("google") ? "Connected" : "Not linked"}
                          </p>
                        </div>
                      </div>
                      {user?.app_metadata?.providers?.includes("google") ? (
                        <Badge variant="outline" className="text-green-600 border-green-200 bg-green-50 dark:bg-green-950/30 text-[10px]">
                          <Check className="h-3 w-3 mr-1" /> Linked
                        </Badge>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs h-8"
                          onClick={async () => {
                            const { error } = await supabase.auth.linkIdentity({ provider: "google" });
                            if (error) toast.error(error.message);
                          }}
                        >
                          Link Google
                        </Button>
                      )}
                    </div>

                    {/* WhatsApp */}
                    <div className="flex items-center justify-between p-3 rounded-xl border border-border">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center">
                          <MessageSquare className="h-4 w-4 text-green-500" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-foreground">WhatsApp</p>
                          <p className="text-xs text-muted-foreground">
                            {profile?.phone ? profile.phone : "Not linked"}
                          </p>
                        </div>
                      </div>
                      {profile?.phone ? (
                        <Badge variant="outline" className="text-green-600 border-green-200 bg-green-50 dark:bg-green-950/30 text-[10px]">
                          <Check className="h-3 w-3 mr-1" /> Linked
                        </Badge>
                      ) : (
                        <Button size="sm" variant="outline" className="text-xs h-8" onClick={() => navigate("/auth")}>
                          Link WhatsApp
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>


                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Active Sessions</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex items-center justify-between p-3 rounded-xl border border-border">
                      <div>
                        <p className="text-sm font-medium text-foreground">Current Session</p>
                        <p className="text-xs text-muted-foreground">
                          {/Edg/.test(navigator.userAgent) ? "Edge" : /Chrome/.test(navigator.userAgent) ? "Chrome" : /Firefox/.test(navigator.userAgent) ? "Firefox" : /Safari/.test(navigator.userAgent) ? "Safari" : "Browser"}
                          {user?.last_sign_in_at ? ` • Last active ${format(new Date(user.last_sign_in_at), "MMM d, h:mm a")}` : " • Active now"}
                        </p>
                      </div>
                      <Badge variant="outline" className="text-accent border-accent/30 text-[10px]">Current</Badge>
                    </div>
                    <Button variant="destructive" size="sm" className="w-full">
                      <LogOut className="h-4 w-4 mr-2" /> Sign out of all devices
                    </Button>
                  </CardContent>
                </Card>

                {/* DPDP Act 2023 Data Principal Rights */}
                <DpdpDataRightsCard />
              </div>
            )}

            {/* ====== Notifications ====== */}
            {activeSection === "notifications" && (
              <div className="space-y-6">
                <h1 className="text-2xl font-bold text-foreground">Notification Preferences</h1>

                {[
                  { title: "Email Notifications", prefix: "email" as const },
                  { title: "Push Notifications", prefix: "push" as const },
                ].map(({ title, prefix }) => (
                  <Card key={prefix}>
                    <CardHeader>
                      <CardTitle className="text-base">{title}</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {[
                        { key: `${prefix}Booking` as keyof typeof notifs, label: "Booking confirmations" },
                        { key: `${prefix}Promo` as keyof typeof notifs, label: "Promotions & offers" },
                        { key: `${prefix}Kyc` as keyof typeof notifs, label: "KYC reminders" },
                        { key: `${prefix}Price` as keyof typeof notifs, label: "Price drop alerts" },
                        { key: `${prefix}Security` as keyof typeof notifs, label: "Account security alerts" },
                      ].map(({ key, label }) => (
                        <div key={key} className="flex items-center justify-between">
                          <Label className="cursor-pointer">{label}</Label>
                          <Switch
                            checked={notifs[key as keyof typeof notifs]}
                            onCheckedChange={(v) => handleNotificationChange(key, v)}
                          />
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}

            {/* ====== Help & Support ====== */}
            {activeSection === "help" && (
              <div className="space-y-6">
                <h1 className="text-2xl font-bold text-foreground">Help & Support</h1>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    { icon: HelpCircle, label: "FAQs", desc: "Find answers to common questions", link: "/help#faqs" },
                    { icon: MessageSquare, label: "Contact Support", desc: "Get help from our team", link: "/help#contact-support" },
                    { icon: FileText, label: "Terms & Conditions", desc: "Read our terms of service", link: "/terms" },
                    { icon: Lock, label: "Privacy Policy", desc: "Your data & privacy", link: "/privacy" },
                  ].map((item) => (
                    <Card key={item.label} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => navigate(item.link)}>
                      <CardContent className="p-4 flex items-center gap-4">
                        <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center shrink-0">
                          <item.icon className="h-5 w-5 text-muted-foreground" />
                        </div>
                        <div className="flex-1">
                          <p className="font-medium text-foreground text-sm">{item.label}</p>
                          <p className="text-xs text-muted-foreground">{item.desc}</p>
                        </div>
                        <ExternalLink className="h-4 w-4 text-muted-foreground" />
                      </CardContent>
                    </Card>
                  ))}
                </div>

                <Card>
                  <CardContent className="p-6 text-center">
                    <MessageSquare className="h-10 w-10 mx-auto text-accent mb-3" />
                    <h3 className="font-semibold text-foreground mb-1">Need immediate help?</h3>
                    <p className="text-sm text-muted-foreground mb-4">Our support team is available 24/7</p>
                    <Button className="bg-[#25D366] hover:bg-[#128C7E] text-white" asChild>
                      <a
                        href="https://wa.me/916362986420?text=Hello%20Xplorwing%20Support%2C%20I%20need%20assistance."
                        target="_blank"
                        rel="noreferrer"
                      >
                        <MessageSquare className="h-4 w-4 mr-2" /> Start Chat on WhatsApp
                      </a>
                    </Button>
                  </CardContent>
                </Card>
              </div>
            )}
            {/* ====== My Coupons ====== */}
            {activeSection === "coupons" && (
              <div className="space-y-6">
                <h1 className="text-2xl font-bold text-foreground">My Coupons</h1>
                <p className="text-sm text-muted-foreground">
                  Coupons available from hosts you've booked with. Apply these codes at checkout.
                </p>
                {couponsLoading ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="h-24 w-full bg-muted animate-pulse rounded-xl" />
                    ))}
                  </div>
                ) : myCoupons.length === 0 ? (
                  <Card>
                    <CardContent className="p-12 text-center">
                      <Ticket className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                      <p className="text-muted-foreground mb-2">No coupons available yet</p>
                      <p className="text-xs text-muted-foreground">Book a stay, vehicle or experience to unlock coupons from hosts.</p>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {myCoupons.map((coupon: any) => {
                      const discountType = coupon.discount_type === "flat" ? "flat" : "percent";
                      const value =
                        discountType === "flat"
                          ? Number(coupon.discount_value ?? 0)
                          : Number(coupon.discount_value ?? coupon.discount_percent ?? 0);
                      const expDate = coupon.expires_at ?? coupon.ends_at;
                      const scope =
                        coupon.listing_id
                          ? "Listing-specific"
                          : Array.isArray(coupon.listing_types) && coupon.listing_types.length > 0
                          ? coupon.listing_types.join(", ")
                          : "All listings";
                      return (
                        <Card key={coupon.id} className="border-dashed border-2 border-primary/30 bg-primary/5 hover:border-primary/60 transition-colors">
                          <CardContent className="p-4 flex items-start gap-4">
                            <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                              <Ticket className="h-6 w-6 text-primary-text" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <p className="font-bold font-mono text-foreground text-sm tracking-widest">
                                  {coupon.code}
                                </p>
                                <Badge variant="outline" className="text-primary-text border-primary/30 bg-primary/10 text-xs font-semibold">
                                  {discountType === "flat" ? `₹${value} OFF` : `${value}% OFF`}
                                </Badge>
                              </div>
                              <p className="text-xs text-muted-foreground mt-1">Scope: {scope}</p>
                              {expDate && (
                                <p className="text-xs text-muted-foreground mt-0.5">
                                  Expires: {format(new Date(expDate), "MMM d, yyyy")}
                                </p>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                className="mt-2 h-7 px-2 text-xs text-primary-text hover:bg-primary/10"
                                onClick={() => {
                                  navigator.clipboard.writeText(coupon.code);
                                  toast.success(`Coupon code "${coupon.code}" copied!`);
                                }}
                              >
                                Copy Code
                              </Button>
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

          </motion.div>

          {/* ====== Wing Credits ====== */}
          {activeSection === "wallet" && (
            <motion.div
              key="wallet"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              <WalletSection />
            </motion.div>
          )}

          {/* ====== Refer & Earn ====== */}
          {activeSection === "referral" && (
            <motion.div
              key="referral"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              <div className="space-y-6">
                <h1 className="text-2xl font-bold text-foreground">Refer &amp; Earn</h1>

                {walletSettings && walletSettings.program_enabled && (
                  <ReferralJourney
                    walletSettings={walletSettings}
                    referrals={userReferrals}
                    transactions={referralWalletTransactions}
                  />
                )}

                <Card className="overflow-hidden border-primary/20">
                  {walletSettings && !walletSettings.program_enabled ? (
                    <CardContent className="p-12 text-center">
                      <AlertCircle className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                      <h3 className="text-lg font-semibold mb-2">Referrals Disabled</h3>
                      <p className="text-muted-foreground">The referral program is currently disabled.</p>
                    </CardContent>
                  ) : (() => {
                    const ws: any = walletSettings || {};
                    const signupBonus = Number(ws.signup_bonus || 0);
                    const refSignup = Number(ws.referral_bonus || 0);
                    const refPkgReferee = Number(ws.package_referral_referee_bonus || 0);
                    const refLocal = Number(ws.referral_local_bonus || 0);
                    const refOutstation = Number(ws.referral_outstation_bonus || 0);
                    const refPkg = Number(ws.package_referral_referrer_bonus || 0);
                    const totalPerFriend = refLocal + refOutstation + refPkg;
                    const totalFriendGets = signupBonus + refSignup + refPkgReferee;
                    const maxReferrals = Number(ws.max_referrals_per_user || 0);
                    const maxTotalEarn = maxReferrals > 0 ? totalPerFriend * maxReferrals : 0;
                    const maxRedeemPct = Number(ws.max_redemption_percentage || 0);
                    const maxRedeemCap = Number(ws.max_redemption_cap || 0);
                    const minBooking = Number(ws.min_booking_value || 0);
                    const refExpiryDays = Number(ws.referral_expiry_days || ws.expiry_days || 0);

                    return (
                    <>
                      <div className="bg-primary/5 p-6 border-b border-primary/10">
                        <h3 className="text-lg font-semibold flex items-center gap-2">
                          <Gift className="h-5 w-5 text-primary-text" />
                          Invite Friends &amp; Earn up to ₹{totalPerFriend.toLocaleString("en-IN")} per Friend
                        </h3>
                        <p className="text-sm text-muted-foreground mt-1">
                          {totalPerFriend > 0
                            ? `Earn up to ₹${totalPerFriend.toLocaleString("en-IN")} per referred friend${maxTotalEarn > 0 ? ` (up to ₹${maxTotalEarn.toLocaleString("en-IN")} total across ${maxReferrals} referrals)` : ""} — and your friend gets up to ₹${totalFriendGets.toLocaleString("en-IN")}!`
                            : "Share your referral link with friends to unlock Wing Credits rewards configured by Xplorwing."}
                        </p>
                      </div>
                      <CardContent className="p-6 space-y-5">
                        {/* Clear Two-Sided Breakup: You Earn vs Friend Gets */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="rounded-xl border border-border bg-muted/25 p-4 space-y-2.5">
                            <div className="flex items-center justify-between">
                              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">You Earn (Referrer)</p>
                              <span className="text-sm font-bold text-primary-text">Up to ₹{totalPerFriend.toLocaleString("en-IN")} / friend</span>
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              <div className="rounded-lg bg-background/80 border border-border/60 p-2.5">
                                <p className="text-[11px] text-muted-foreground">Local Cab</p>
                                <p className="text-sm font-bold text-foreground mt-0.5">₹{refLocal.toLocaleString("en-IN")}</p>
                              </div>
                              <div className="rounded-lg bg-background/80 border border-border/60 p-2.5">
                                <p className="text-[11px] text-muted-foreground">Outstation</p>
                                <p className="text-sm font-bold text-foreground mt-0.5">₹{refOutstation.toLocaleString("en-IN")}</p>
                              </div>
                              <div className="rounded-lg bg-background/80 border border-border/60 p-2.5">
                                <p className="text-[11px] text-muted-foreground">Package</p>
                                <p className="text-sm font-bold text-foreground mt-0.5">₹{refPkg.toLocaleString("en-IN")}</p>
                              </div>
                            </div>
                          </div>

                          <div className="rounded-xl border border-border bg-muted/25 p-4 space-y-2.5">
                            <div className="flex items-center justify-between">
                              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Friend Gets (Referee)</p>
                              <span className="text-sm font-bold text-primary-text">Up to ₹{totalFriendGets.toLocaleString("en-IN")}</span>
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              <div className="rounded-lg bg-background/80 border border-border/60 p-2.5">
                                <p className="text-[11px] text-muted-foreground">Welcome</p>
                                <p className="text-sm font-bold text-foreground mt-0.5">₹{signupBonus.toLocaleString("en-IN")}</p>
                              </div>
                              <div className="rounded-lg bg-background/80 border border-border/60 p-2.5">
                                <p className="text-[11px] text-muted-foreground">Referral Signup</p>
                                <p className="text-sm font-bold text-foreground mt-0.5">₹{refSignup.toLocaleString("en-IN")}</p>
                              </div>
                              <div className="rounded-lg bg-background/80 border border-border/60 p-2.5">
                                <p className="text-[11px] text-muted-foreground">1st Package</p>
                                <p className="text-sm font-bold text-foreground mt-0.5">₹{refPkgReferee.toLocaleString("en-IN")}</p>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div>
                          <Label className="text-sm font-medium mb-2 block">Your Referral Code</Label>
                          <div className="flex gap-2">
                            <div className="relative flex-1">
                              <Input
                                value={referralCode || 'Loading...'}
                                readOnly
                                className="font-mono text-lg bg-muted/50 h-12 pr-12"
                              />
                              <Button
                                size="icon"
                                variant="ghost"
                                className="absolute right-1 top-1 h-10 w-10 text-muted-foreground hover:text-foreground"
                                onClick={handleCopyReferral}
                              >
                                <Copy className="h-4 w-4" />
                              </Button>
                            </div>
                            <Button
                              variant="outline"
                              onClick={handleCopyReferralLink}
                              className="h-12 px-4 gap-2 shrink-0"
                            >
                              <Link className="h-4 w-4" />
                              <span className="hidden sm:inline">Copy Link</span>
                            </Button>
                            <Button
                              onClick={handleShareReferralWhatsApp}
                              className="h-12 px-4 gap-2 bg-[#25D366] hover:bg-[#128C7E] text-white shrink-0"
                            >
                              <Share2 className="h-4 w-4" />
                              <span className="hidden sm:inline">Share on WhatsApp</span>
                              <span className="sm:hidden">Share</span>
                            </Button>
                          </div>
                        </div>

                        <div className="rounded-xl bg-muted/30 p-4 space-y-2">
                          <p className="text-sm font-semibold text-foreground">How it works</p>
                          <ol className="text-sm text-muted-foreground space-y-1 list-decimal list-inside">
                            <li>Share your unique referral link with friends who are new to Xplorwing</li>
                            <li>Friend signs up on Xplorwing using your referral link (receives ₹{(signupBonus + refSignup).toLocaleString("en-IN")} on verified signup{refPkgReferee > 0 ? ` + ₹${refPkgReferee.toLocaleString("en-IN")} on their first package trip` : ""})</li>
                            <li>
                              {totalPerFriend > 0
                                ? `You earn up to ₹${totalPerFriend.toLocaleString("en-IN")} per friend (₹${refLocal} Local + ₹${refOutstation} Outstation + ₹${refPkg} Package) once their first bookings are marked Completed`
                                : "You earn Wing Credits once their first trip is marked Completed"}
                            </li>
                            <li>Credits are automatically reversed if the referred booking is cancelled or refunded</li>
                          </ol>
                        </div>

                        <p className="text-[11px] text-muted-foreground leading-relaxed">
                          <span className="font-semibold text-foreground">T&amp;C:</span>{" "}
                          {[
                            maxRedeemPct > 0 ? `Max Redemption: ${maxRedeemPct}%${maxRedeemCap > 0 ? ` (up to ₹${maxRedeemCap.toLocaleString("en-IN")})` : ""}` : null,
                            minBooking > 0 ? `Min Booking: ₹${minBooking.toLocaleString("en-IN")}` : null,
                            refExpiryDays > 0 ? `Referral Credit Expiry: ${refExpiryDays} days` : null,
                            maxReferrals > 0 ? `Max ${maxReferrals} referrals per user (up to ₹${maxTotalEarn.toLocaleString("en-IN")} total)` : "Unlimited referrals",
                          ].filter(Boolean).join(" • ")}
                        </p>
                      </CardContent>
                    </>
                    );
                  })()}
                </Card>
              </div>
            </motion.div>
          )}

        </main>
      </div>
    </div>
  );
}
