import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Header from "@/components/Header";
import Marquee from "@/components/Marquee";
import Footer from "@/components/Footer";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { DatePickerPopover } from "@/components/ui/date-picker";
import { ArrowLeft, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useListings";
import { WingPassModal } from "@/components/flock/WingPassModal";
import LocationAutocomplete, { LocationData } from "@/components/LocationAutocomplete";
import {
  DEFAULT_FLOCK_SETTINGS,
  fetchFlockSettings,
  flockDb,
  type FlockProposal,
  type FlockSettings,
  type FlockType,
  type FlockWingPass,
} from "@/lib/flock";

function describeReward(mode: string, wcPct: number, discPct: number): string {
  if (mode === "wing_credits") return `${wcPct}% in Wing Credits`;
  if (mode === "discounted_seat") return `${discPct}% discounted seat`;
  return "No reward";
}

export default function FlockPropose() {
  const { user } = useAuth();
  const { data: profile } = useProfile(user?.id);

  const [settings, setSettings] = useState<FlockSettings>(DEFAULT_FLOCK_SETTINGS);
  const [wingPass, setWingPass] = useState<FlockWingPass | null>(null);
  const [wingPassOpen, setWingPassOpen] = useState(false);
  const [proposals, setProposals] = useState<FlockProposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [title, setTitle] = useState("");
  const [originCity, setOriginCity] = useState("Hyderabad");
  const [destination, setDestination] = useState("");
  const [departureDate, setDepartureDate] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [groupSize, setGroupSize] = useState(6);
  const [flockType, setFlockType] = useState<FlockType>("small");
  const [womenOnly, setWomenOnly] = useState(false);
  const [ageBand, setAgeBand] = useState("");
  const [itineraryIdea, setItineraryIdea] = useState("");
  const [notes, setNotes] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const settingsRes = await fetchFlockSettings();
      setSettings(settingsRes.settings);

      if (user?.id) {
        const [{ data: wpData }, { data: propData }] = await Promise.all([
          flockDb
            .from<FlockWingPass>("flock_wing_pass")
            .select("*")
            .eq("user_id", user.id)
            .maybeSingle<FlockWingPass>(),
          flockDb
            .from<FlockProposal[]>("flock_proposals")
            .select("*")
            .eq("creator_user_id", user.id)
            .order("created_at", { ascending: false }),
        ]);
        setWingPass(wpData ?? null);
        setProposals(propData ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error("Please sign in first");
      return;
    }
    if (!wingPass || wingPass.verification_status !== "verified") {
      toast.error("Complete Wing Pass verification first");
      setWingPassOpen(true);
      return;
    }
    if (!departureDate || !returnDate) {
      toast.error("Please select departure and return dates");
      return;
    }
    if (returnDate < departureDate) {
      toast.error("Return date must be on or after departure date");
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await flockDb.from("flock_proposals").insert({
        creator_user_id: user.id,
        title: title.trim(),
        origin_city: originCity.trim(),
        destination: destination.trim(),
        departure_date: departureDate,
        return_date: returnDate,
        preferred_group_size: Number(groupSize) || 6,
        flock_type: Number(groupSize) >= 15 ? "led" : flockType,
        women_only: womenOnly,
        age_band_restriction: ageBand.trim() || null,
        itinerary_idea: itineraryIdea.trim(),
        notes: notes.trim() || null,
      });

      if (error) throw new Error(error.message || "Could not submit proposal");

      toast.success(
        `Proposal submitted! Xplorwing reviews proposals within ${settings.proposal_review_sla_days} working days.`
      );
      setTitle("");
      setDestination("");
      setDepartureDate("");
      setReturnDate("");
      setItineraryIdea("");
      setNotes("");
      await loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to submit");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Marquee />
      <Header />

      <main className="flex-1 container mx-auto max-w-5xl px-4 py-8 space-y-6">
        <Link
          to="/flocks"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Flocks
        </Link>

        <div className="space-y-2">
          <Badge className="bg-[#E5F76D] text-[#005445]">Part A5 · Creator Proposals</Badge>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Propose Your Own Flock</h1>
          <p className="text-sm text-muted-foreground max-w-2xl">
            Suggest a destination, dates, and itinerary idea. Xplorwing checks route safety and feasibility, prices it using our cabs &amp; stays within {settings.proposal_review_sla_days} working days, and publishes it.
          </p>
        </div>

        {/* Reward Summary Banner */}
        <Alert className="border-[#005445]/30 bg-[#005445]/5">
          <Sparkles className="h-4 w-4 text-[#005445]" />
          <AlertTitle className="text-sm font-bold text-[#005445]">Creator Rewards</AlertTitle>
          <AlertDescription className="text-xs space-y-1">
            <p>
              • <strong>On Flock Confirmation:</strong>{" "}
              {describeReward(
                settings.creator_confirm_reward_mode,
                settings.creator_confirm_wing_credits_pct,
                settings.creator_confirm_discount_pct
              )}
            </p>
            <p>
              • <strong>On Trip Completion:</strong> Additional{" "}
              {describeReward(
                settings.creator_complete_reward_mode,
                settings.creator_complete_wing_credits_pct,
                settings.creator_complete_discount_pct
              )}
            </p>
            <p className="text-muted-foreground">
              Note: Creators never collect money or quote prices. Proposals for 15+ members open only after an organizer is assigned.
            </p>
          </AlertDescription>
        </Alert>

        {!user ? (
          <Card>
            <CardContent className="py-10 text-center space-y-3">
              <p className="text-sm text-muted-foreground">Sign in with your verified explorer account to propose a Flock.</p>
              <Button asChild className="bg-[#005445] text-[#E5F76D]">
                <Link to="/auth">Sign In</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle className="text-base">New Flock Proposal</CardTitle>
                <CardDescription className="text-xs">
                  {wingPass?.verification_status === "verified"
                    ? "Your Wing Pass is verified."
                    : "Wing Pass verification is required before proposing."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {wingPass?.verification_status !== "verified" && (
                  <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-amber-950">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <span>
                        Wing Pass status: <strong>{wingPass?.verification_status ?? "Not started"}</strong>
                      </span>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => setWingPassOpen(true)}>
                      {wingPass ? "Update" : "Verify Now"}
                    </Button>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-1">
                    <Label className="text-xs">Trip Title *</Label>
                    <Input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Weekend Coffee & Waterfalls Escape to Coorg"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <LocationAutocomplete
                      label="Origin Location *"
                      value={originCity}
                      onQueryChange={setOriginCity}
                      onChange={(loc: LocationData) => setOriginCity(loc.address)}
                      showMap={false}
                      placeholder="Search origin city or pickup hub..."
                    />
                    <LocationAutocomplete
                      label="Destination *"
                      value={destination}
                      onQueryChange={setDestination}
                      onChange={(loc: LocationData) => setDestination(loc.address)}
                      showMap={false}
                      placeholder="e.g. Coorg, Karnataka"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Departure Date *</Label>
                      <DatePickerPopover
                        value={departureDate}
                        onChange={(val) => {
                          setDepartureDate(val);
                          if (!returnDate || returnDate < val) setReturnDate(val);
                        }}
                        minDate={new Date()}
                        placeholder="Select departure"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Return Date *</Label>
                      <DatePickerPopover
                        value={returnDate}
                        onChange={setReturnDate}
                        minDate={departureDate ? new Date(`${departureDate}T00:00:00`) : new Date()}
                        placeholder="Select return"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Preferred Size *</Label>
                      <Input
                        type="number"
                        min={3}
                        max={40}
                        value={groupSize}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setGroupSize(v);
                          if (v >= 15) setFlockType("led");
                        }}
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Flock Format</Label>
                      <Select
                        value={flockType}
                        onValueChange={(v) => setFlockType(v as FlockType)}
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="small">Small Flock (3–8, driver only)</SelectItem>
                          <SelectItem value="led">Led Flock (15–25+, organizer)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Age Band Restriction (optional)</Label>
                      <Select value={ageBand || "any"} onValueChange={(v) => setAgeBand(v === "any" ? "" : v)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="any">All 18+ Explorers</SelectItem>
                          <SelectItem value="18-24">18–24</SelectItem>
                          <SelectItem value="25-34">25–34</SelectItem>
                          <SelectItem value="35-44">35–44</SelectItem>
                          <SelectItem value="45+">45+</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="women-only-prop"
                      checked={womenOnly}
                      onCheckedChange={(v) => setWomenOnly(Boolean(v))}
                    />
                    <Label htmlFor="women-only-prop" className="text-xs cursor-pointer">
                      Women-Only Flock
                    </Label>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Itinerary Idea *</Label>
                    <Textarea
                      rows={4}
                      value={itineraryIdea}
                      onChange={(e) => setItineraryIdea(e.target.value)}
                      placeholder="Day 1: Morning departure, estate check-in, sunset viewpoint. Day 2: Abbey Falls, coffee tour, return..."
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Notes for Xplorwing Team (optional)</Label>
                    <Input
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Preferred stay style or pace"
                    />
                  </div>

                  <Button
                    type="submit"
                    disabled={submitting}
                    className="w-full bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90"
                  >
                    {submitting && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                    Submit Flock Proposal
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* User's Submitted Proposals */}
            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle className="text-base">My Proposals ({proposals.length})</CardTitle>
                <CardDescription className="text-xs">
                  Track Xplorwing review &amp; pricing approval status.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <Loader2 className="h-5 w-5 animate-spin mx-auto" />
                ) : proposals.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-6">
                    No proposals submitted yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {proposals.map((p) => (
                      <div key={p.id} className="p-3 rounded-xl border border-border space-y-1.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-bold">{p.title}</span>
                          <Badge variant="outline" className="capitalize shrink-0">
                            {p.status.replace("_", " ")}
                          </Badge>
                        </div>
                        <p className="text-muted-foreground">
                          {p.origin_city} → {p.destination} · {p.departure_date}
                        </p>
                        {p.admin_notes && (
                          <p className="text-[11px] bg-muted p-2 rounded-md">{p.admin_notes}</p>
                        )}
                        {p.created_flock_id && (
                          <Button asChild size="sm" variant="link" className="h-auto p-0 text-[#005445]">
                            <Link to={`/flocks/${p.created_flock_id}`}>Open Live Flock →</Link>
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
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
