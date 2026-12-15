import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Header from "@/components/Header";
import Marquee from "@/components/Marquee";
import Footer from "@/components/Footer";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  ArrowLeft,
  BedDouble,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  MapPin,
  ShieldCheck,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getReferralCode } from "@/lib/referral";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useListings";
import { WingPassModal } from "@/components/flock/WingPassModal";
import { FlockChatPanel } from "@/components/flock/FlockChatPanel";
import {
  computeFlockPriceTiers,
  DEFAULT_FLOCK_SETTINGS,
  fetchFlockSettings,
  flockDb,
  formatINR,
  type FlockMemberRecord,
  type FlockPublicRosterMember,
  type FlockRecord,
  type FlockSettings,
  type FlockWingPass,
} from "@/lib/flock";

interface RazorpayWindow {
  Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
}

function loadRazorpayCheckout(): Promise<boolean> {
  return new Promise((resolve) => {
    if ((window as unknown as RazorpayWindow).Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function FlockDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { data: profile } = useProfile(user?.id);

  const [flock, setFlock] = useState<FlockRecord | null>(null);
  const [settings, setSettings] = useState<FlockSettings>(DEFAULT_FLOCK_SETTINGS);
  const [roster, setRoster] = useState<FlockPublicRosterMember[]>([]);
  const [myMember, setMyMember] = useState<FlockMemberRecord | null>(null);
  const [wingPass, setWingPass] = useState<FlockWingPass | null>(null);
  const [loading, setLoading] = useState(true);

  const [privateRoom, setPrivateRoom] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [paying, setPaying] = useState(false);
  const [wingPassOpen, setWingPassOpen] = useState(false);

  const loadData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [{ data: flockData }, settingsRes, { data: rosterData }] = await Promise.all([
        flockDb.from<FlockRecord>("flocks").select("*").eq("id", id).maybeSingle<FlockRecord>(),
        fetchFlockSettings(),
        flockDb.rpc<FlockPublicRosterMember[]>("get_flock_public_roster", { p_flock_id: id }),
      ]);

      setFlock(flockData ?? null);
      setSettings(settingsRes.settings);
      setRoster(rosterData ?? []);

      if (user?.id) {
        const [{ data: memData }, { data: wpData }] = await Promise.all([
          flockDb
            .from<FlockMemberRecord>("flock_members")
            .select("*")
            .eq("flock_id", id)
            .eq("user_id", user.id)
            .maybeSingle<FlockMemberRecord>(),
          flockDb
            .from<FlockWingPass>("flock_wing_pass")
            .select("*")
            .eq("user_id", user.id)
            .maybeSingle<FlockWingPass>(),
        ]);
        setMyMember(memData ?? null);
        setWingPass(wpData ?? null);
      } else {
        setMyMember(null);
        setWingPass(null);
      }
    } finally {
      setLoading(false);
    }
  }, [id, user?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Realtime sync on flock & members
  useEffect(() => {
    if (!id) return;
    const channel = supabase
      .channel(`flock-detail-${id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "flocks", filter: `id=eq.${id}` },
        () => void loadData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "flock_members", filter: `flock_id=eq.${id}` },
        () => void loadData()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [id, loadData]);

  const handleJoin = async () => {
    if (!flock || !user) return;
    if (!termsAccepted) {
      toast.error("Please accept the Flock Terms and Conditions to join.");
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await flockDb.rpc<{ status: string }>("join_flock", {
        p_flock_id: flock.id,
        p_private_room: privateRoom,
      });
      if (error) throw new Error(error.message || "Could not join Flock");

      toast.success(
        data?.status === "awaiting_payment"
          ? "Minimum headcount reached! Payment window is now open."
          : data?.status === "waitlisted"
            ? "Added to the Flock waitlist."
            : "Joined the Flock queue for free!"
      );
      await loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to join Flock");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLeaveOrCancel = async () => {
    if (!flock || !myMember) return;
    const confirmMsg =
      myMember.status === "paid"
        ? "Cancel your paid seat? Refunds follow the departure window slabs unless a waitlisted explorer takes your seat."
        : "Leave this Flock queue?";
    if (!window.confirm(confirmMsg)) return;

    setSubmitting(true);
    try {
      const { data, error } = await flockDb.rpc<{ refund_amount?: number }>("leave_or_cancel_flock", {
        p_flock_id: flock.id,
        p_reason: "User requested cancellation",
      });
      if (error) throw new Error(error.message || "Cancellation failed");

      toast.success(
        data?.refund_amount && data.refund_amount > 0
          ? `Seat cancelled. Refund of ${formatINR(data.refund_amount)} queued to your original payment method.`
          : "Removed from Flock."
      );
      await loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not cancel");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayNow = async () => {
    if (!flock || !myMember) return;
    setPaying(true);
    try {
      const { data: orderData, error: orderErr } = await supabase.functions.invoke("flock-payment", {
        body: { action: "create-order", flockId: flock.id },
      });

      if (orderErr || !orderData?.id) {
        throw new Error(orderErr?.message || orderData?.error || "Could not initialize payment");
      }

      const verifyAndComplete = async (paymentRes: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        const { data: vData, error: vErr } = await supabase.functions.invoke("flock-payment", {
          body: {
            action: "verify-payment",
            flockId: flock.id,
            referral_code: getReferralCode() || undefined,
            ...paymentRes,
          },
        });
        if (vErr || !vData?.success) {
          throw new Error(vErr?.message || vData?.error || "Payment verification failed");
        }
        toast.success("Seat confirmed! Welcome to the Flock.");
        await loadData();
      };

      if (orderData.mock) {
        const ok = window.confirm(
          `[TEST MODE] Simulate Flock seat payment of ${formatINR(orderData.amount / 100)}?`
        );
        if (!ok) {
          setPaying(false);
          return;
        }
        await verifyAndComplete({
          razorpay_order_id: orderData.id,
          razorpay_payment_id: `pay_mock_${Math.random().toString(36).slice(2, 10)}`,
          razorpay_signature: `sig_mock_${Math.random().toString(36).slice(2, 10)}`,
        });
        return;
      }

      const loaded = await loadRazorpayCheckout();
      if (!loaded) throw new Error("Failed to load Razorpay script");

      const Rzp = (window as unknown as RazorpayWindow).Razorpay;
      if (!Rzp) throw new Error("Razorpay unavailable");

      const rzp = new Rzp({
        key: orderData.key || import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount: orderData.amount,
        currency: orderData.currency || "INR",
        name: "Xplorwing Flock",
        description: flock.title,
        order_id: orderData.id,
        prefill: {
          name: wingPass?.full_name || profile?.full_name || "",
          email: user?.email || "",
          contact: wingPass?.phone || profile?.phone || "",
        },
        handler: async (res: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await verifyAndComplete(res);
          } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : "Verification failed");
          } finally {
            setPaying(false);
          }
        },
        modal: {
          ondismiss: () => setPaying(false),
        },
        theme: { color: "#005445" },
      });
      rzp.open();
      return;
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Payment failed");
      setPaying(false);
    }
  };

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

  if (!flock) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Marquee />
        <Header />
        <div className="flex-1 flex flex-col items-center justify-center py-20 gap-3 px-4 text-center">
          <h1 className="text-2xl font-bold">Flock Not Found</h1>
          <Button asChild variant="outline">
            <Link to="/flocks">Back to All Flocks</Link>
          </Button>
        </div>
        <Footer />
      </div>
    );
  }

  const activeMembers = roster.filter(
    (m) => m.status === "queued" || m.status === "awaiting_payment" || m.status === "paid"
  );
  const paidMembers = roster.filter((m) => m.status === "paid");
  const tiers = computeFlockPriceTiers(flock.total_pool_cost, flock.min_members, flock.max_members);
  const currentMaxShare = flock.current_per_person_price || flock.per_person_max_price;
  const isParticipant = myMember?.status === "paid" || flock.organizer_id === user?.id;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Marquee />
      <Header />

      <main className="flex-1 container mx-auto max-w-6xl px-4 py-8 space-y-6">
        <Link
          to="/flocks"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Flocks
        </Link>

        {/* Top Banner */}
        <div className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#005445] to-[#022a22] text-white min-h-[240px] flex items-end">
          {flock.cover_image && (
            <img
              src={flock.cover_image}
              alt={flock.title}
              className="absolute inset-0 w-full h-full object-cover opacity-55"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />
          <div className="relative z-10 p-6 sm:p-8 w-full space-y-3">
            <div className="flex flex-wrap gap-2">
              <Badge className="bg-[#E5F76D] text-[#005445] capitalize">{flock.status}</Badge>
              <Badge variant="outline" className="border-white/30 text-white">
                {flock.flock_type === "led" ? "Led Flock (With Organizer)" : "Small Flock (Driver Only)"}
              </Badge>
              <Badge variant="outline" className="border-white/30 text-white capitalize">
                {flock.trip_scope === "day_trip" ? "Same-Day Excursion" : flock.trip_scope === "local" ? "Local City Trip" : "Outstation Trip"}
              </Badge>
              {flock.women_only && <Badge className="bg-pink-600 text-white">Women-Only</Badge>}
              {flock.age_band_restriction && (
                <Badge variant="outline" className="border-white/30 text-white">
                  Age {flock.age_band_restriction}
                </Badge>
              )}
            </div>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight">{flock.title}</h1>
            <div className="flex flex-wrap gap-4 text-xs sm:text-sm text-white/85">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#E5F76D]" />
                {flock.origin_city} → {flock.destination}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-[#E5F76D]" />
                {flock.departure_date} ({flock.departure_time || "06:00"}) to {flock.return_date} ({flock.return_time || "21:00"})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-[#E5F76D]" />
                Cutoff: {new Date(flock.cutoff_at).toLocaleDateString()}
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Details, Pricing Tiers, Roster, Chat */}
          <div className="lg:col-span-7 space-y-6">
            {/* Supply & Overview */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Trip Setup &amp; Equal-Split Inclusions</CardTitle>
                {flock.description && <CardDescription>{flock.description}</CardDescription>}
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {flock.vehicle_included !== false && (
                    <div className="p-3 rounded-xl bg-muted/40 border border-border flex items-start gap-2.5">
                      <Car className="h-4 w-4 text-[#005445] shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold">Vehicle</p>
                        <p className="text-muted-foreground">{flock.vehicle_type}</p>
                      </div>
                    </div>
                  )}
                  {flock.stay_included !== false ? (
                    <div className="p-3 rounded-xl bg-muted/40 border border-border flex items-start gap-2.5">
                      <BedDouble className="h-4 w-4 text-[#005445] shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold">Stay &amp; Occupancy</p>
                        <p className="text-muted-foreground">
                          {flock.stay_type} · {flock.stay_occupancy}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-muted/40 border border-border flex items-start gap-2.5">
                      <BedDouble className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold">Stay</p>
                        <p className="text-muted-foreground">No overnight stay required (Local / Day trip)</p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <p className="font-semibold mb-1.5 text-emerald-700">Included in Equal Split</p>
                    <ul className="space-y-1 text-muted-foreground list-disc pl-4">
                      {(flock.inclusions ?? []).map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="font-semibold mb-1.5 text-amber-700">Not Included</p>
                    <ul className="space-y-1 text-muted-foreground list-disc pl-4">
                      {(flock.exclusions ?? []).map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {(flock.itinerary ?? []).length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-border">
                    <p className="text-xs font-semibold">Itinerary Outline</p>
                    <div className="space-y-2">
                      {flock.itinerary.map((d) => (
                        <div key={d.day} className="p-2.5 rounded-lg bg-muted/30 text-xs">
                          <span className="font-bold text-[#005445]">Day {d.day}: {d.title}</span>
                          <p className="text-muted-foreground mt-0.5">{d.details}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Equal-Split Pricing Tiers (Part A2) */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Transparent Equal-Split Pricing</CardTitle>
                <CardDescription className="text-xs">
                  Total pool ({formatINR(flock.total_pool_cost)} ={" "}
                  {flock.vehicle_included !== false ? `Vehicle ${formatINR(flock.vehicle_cost)} + ` : ""}
                  {flock.stay_included !== false ? `Stay ${formatINR(flock.stay_cost)} + ` : ""}
                  Fee {formatINR(flock.platform_fee)}
                  {flock.flock_type === "led" ? ` + Organizer ${formatINR(flock.organizer_cost)}` : ""}) split equally. The price shown at join is the most you will pay.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {tiers.map((t) => (
                    <div
                      key={t.headcount}
                      className={`p-3 rounded-xl border text-center ${
                        t.headcount === Math.max(paidMembers.length, flock.min_members)
                          ? "border-[#005445] bg-[#005445]/5"
                          : "border-border"
                      }`}
                    >
                      <p className="text-[11px] text-muted-foreground">{t.headcount} Explorers</p>
                      <p className="text-base font-black text-[#005445] mt-0.5">
                        {formatINR(t.perPerson)}
                      </p>
                      <p className="text-[10px] text-muted-foreground">per person</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Privacy-safe Explorer Roster (Part A6) */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#005445]" />
                  Flock Explorers ({activeMembers.length} / {flock.max_members})
                </CardTitle>
                <CardDescription className="text-xs">
                  Privacy-protected roster: members only see first name, age band, photo, and short bio.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {roster.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4 text-center">
                    Be the first verified explorer to join this Flock!
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {roster.map((m) => (
                      <div
                        key={m.member_id}
                        className="flex items-center gap-3 p-2.5 rounded-xl border border-border bg-muted/20"
                      >
                        <Avatar className="h-9 w-9 shrink-0">
                          <AvatarImage src={m.profile_photo_url ?? undefined} />
                          <AvatarFallback className="bg-[#005445] text-[#E5F76D] text-xs">
                            {m.first_name.slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold truncate">{m.first_name}</span>
                            <span className="text-[10px] text-muted-foreground">({m.age_band})</span>
                            <Badge variant="outline" className="text-[9px] ml-auto capitalize">
                              {m.status.replace("_", " ")}
                            </Badge>
                          </div>
                          {m.short_bio && (
                            <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                              {m.short_bio}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Moderated Group Chat */}
            <FlockChatPanel
              flockId={flock.id}
              flockStatus={flock.status}
              currentUserId={user?.id ?? null}
              canParticipate={Boolean(isParticipant)}
              senderRole={flock.organizer_id === user?.id ? "organizer" : "explorer"}
              roster={roster}
            />
          </div>

          {/* Right: Join / Checkout / Cancellation Card */}
          <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-24">
            <Card className="border-2 border-[#005445]/20">
              <CardHeader className="pb-3">
                <div className="flex items-baseline justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground">Current Max Share</p>
                    <p className="text-3xl font-black text-[#005445]">{formatINR(currentMaxShare)}</p>
                  </div>
                  <Badge variant="outline" className="text-xs">
                    {paidMembers.length} paid · {activeMembers.length}/{flock.max_members} spots
                  </Badge>
                </div>
                <Progress
                  value={Math.min(100, Math.round((activeMembers.length / Math.max(flock.max_members, 1)) * 100))}
                  className="h-2 mt-2"
                />
                <p className="text-[11px] text-muted-foreground mt-1">
                  Minimum required: {flock.min_members} · Payment window: {settings.payment_window_hours}h
                </p>
              </CardHeader>

              <CardContent className="space-y-4">
                {!user ? (
                  <Button asChild className="w-full bg-[#005445] text-[#E5F76D]">
                    <Link to="/auth">Sign In to Join Flock</Link>
                  </Button>
                ) : !wingPass || wingPass.verification_status !== "verified" ? (
                  <Alert>
                    <ShieldCheck className="h-4 w-4" />
                    <AlertTitle className="text-sm">
                      {wingPass
                        ? `Wing Pass Status: ${wingPass.verification_status.toUpperCase()}`
                        : "Wing Pass Verification Required"}
                    </AlertTitle>
                    <AlertDescription className="space-y-2 text-xs">
                      <p>
                        {wingPass?.verification_status === "pending"
                          ? "Your Wing Pass is submitted and awaiting Admin verification before you can join."
                          : "Complete your 18+ Wing Pass (ID, phone, photo, age band, emergency contact) to join any Flock."}
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setWingPassOpen(true)}
                        className="bg-[#005445] text-[#E5F76D]"
                      >
                        {wingPass ? "View / Update Wing Pass" : "Complete Wing Pass"}
                      </Button>
                    </AlertDescription>
                  </Alert>
                ) : myMember && myMember.status === "paid" ? (
                  <div className="space-y-3">
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-1">
                      <p className="font-bold flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4" /> Seat Confirmed &amp; Paid
                      </p>
                      <p>Amount paid: {formatINR(myMember.amount_paid)}</p>
                      {myMember.tier_drop_refund_amount > 0 && (
                        <p className="font-semibold">
                          Tier-drop difference refund: {formatINR(myMember.tier_drop_refund_amount)} (
                          {myMember.tier_drop_refund_status} ·{" "}
                          {settings.tier_drop_refund_mode === "original_payment"
                            ? "original payment method"
                            : "Wing Credits"}
                          )
                        </p>
                      )}
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      disabled={submitting}
                      onClick={handleLeaveOrCancel}
                      className="w-full text-destructive border-destructive/30 hover:bg-destructive/5"
                    >
                      <XCircle className="h-4 w-4 mr-1.5" /> Cancel Seat
                    </Button>
                  </div>
                ) : myMember && myMember.status === "awaiting_payment" ? (
                  <div className="space-y-3">
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs space-y-1">
                      <p className="font-bold">Payment Window Open</p>
                      <p>Amount due: {formatINR(myMember.amount_due)}</p>
                      {myMember.discount_applied > 0 && (
                        <p className="text-emerald-700 font-semibold">
                          Creator seat discount applied: -{formatINR(myMember.discount_applied)}
                        </p>
                      )}
                      {myMember.payment_due_at && (
                        <p>Pay before: {new Date(myMember.payment_due_at).toLocaleString()}</p>
                      )}
                    </div>

                    <Button
                      type="button"
                      disabled={paying}
                      onClick={handlePayNow}
                      className="w-full bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90"
                    >
                      {paying ? (
                        <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                      ) : (
                        <CreditCard className="h-4 w-4 mr-1.5" />
                      )}
                      Pay {formatINR(myMember.amount_due)} to Lock Seat
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={submitting}
                      onClick={handleLeaveOrCancel}
                      className="w-full text-xs text-muted-foreground"
                    >
                      Release Spot Free
                    </Button>
                  </div>
                ) : myMember && (myMember.status === "queued" || myMember.status === "waitlisted") ? (
                  <div className="space-y-3">
                    <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-950 text-xs space-y-1">
                      <p className="font-bold capitalize">
                        Status: {myMember.status} (Position #{myMember.queue_position})
                      </p>
                      <p>
                        {myMember.status === "waitlisted"
                          ? "You will automatically enter the payment queue if an earlier spot opens."
                          : `You won't be charged until ${flock.min_members} explorers join.`}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={submitting}
                      onClick={handleLeaveOrCancel}
                      className="w-full"
                    >
                      Leave {myMember.status === "waitlisted" ? "Waitlist" : "Queue"} (Free)
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {flock.stay_included !== false && flock.private_room_enabled && flock.private_room_supplement > 0 && (
                      <div className="flex items-start gap-2 p-2.5 rounded-lg border border-border text-xs">
                        <Checkbox
                          id="private-room"
                          checked={privateRoom}
                          onCheckedChange={(v) => setPrivateRoom(Boolean(v))}
                        />
                        <Label htmlFor="private-room" className="leading-snug cursor-pointer">
                          Request Private Room Supplement (+{formatINR(flock.private_room_supplement)}, separate from equal split)
                        </Label>
                      </div>
                    )}

                    <div className="flex items-start gap-2 text-xs">
                      <Checkbox
                        id="accept-terms"
                        checked={termsAccepted}
                        onCheckedChange={(v) => setTermsAccepted(Boolean(v))}
                      />
                      <Label htmlFor="accept-terms" className="leading-snug cursor-pointer text-muted-foreground">
                        I agree to the{" "}
                        <Link to="/flocks/terms" className="underline text-[#005445] font-medium">
                          Flock Terms and Conditions
                        </Link>
                        .
                      </Label>
                    </div>

                    <Button
                      type="button"
                      disabled={submitting || !termsAccepted}
                      onClick={handleJoin}
                      className="w-full bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90"
                    >
                      {submitting && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                      {activeMembers.length >= flock.max_members
                        ? "Join Waitlist (Free)"
                        : flock.status === "confirming" || flock.status === "confirmed"
                          ? "Join & Proceed to Payment"
                          : "Join Flock Queue (Free)"}
                    </Button>
                  </div>
                )}

                {/* Cancellation policy summary */}
                <div className="pt-3 border-t border-border text-[11px] text-muted-foreground space-y-1">
                  <p className="font-semibold text-foreground">Cancellation &amp; Refund Policy</p>
                  <p>• Before payment: Free to leave anytime</p>
                  <p>• 15+ days before departure: {settings.refund_15_plus_days_pct}% refund</p>
                  <p>• 7–14 days before departure: {settings.refund_7_to_14_days_pct}% refund</p>
                  <p>• &lt; 7 days / no-show: {settings.refund_under_7_days_pct}% (100% less gateway fee if waitlisted seat fills)</p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      <Footer />

      {user && (
        <WingPassModal
          open={wingPassOpen}
          onOpenChange={setWingPassOpen}
          userId={user.id}
          existingPass={wingPass}
          defaultName={profile?.full_name || ""}
          defaultPhone={profile?.phone || ""}
          onSubmitted={(saved) => setWingPass(saved)}
        />
      )}
    </div>
  );
}
