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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Compass,
  FileCheck2,
  Loader2,
  Lock,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useListings";
import { WingPassModal } from "@/components/flock/WingPassModal";
import {
  DEFAULT_FLOCK_SETTINGS,
  fetchFlockSettings,
  flockDb,
  formatINR,
  type FlockOrganizerLock,
  type FlockOrganizerProfile,
  type FlockPayout,
  type FlockPostTripReport,
  type FlockRecord,
  type FlockSettings,
  type FlockWingPass,
} from "@/lib/flock";

export default function OrganizerFlocks() {
  const { user } = useAuth();
  const { data: profile } = useProfile(user?.id);

  const [settings, setSettings] = useState<FlockSettings>(DEFAULT_FLOCK_SETTINGS);
  const [wingPass, setWingPass] = useState<FlockWingPass | null>(null);
  const [wingPassOpen, setWingPassOpen] = useState(false);
  const [orgProfile, setOrgProfile] = useState<FlockOrganizerProfile | null>(null);

  const [openLedFlocks, setOpenLedFlocks] = useState<FlockRecord[]>([]);
  const [myFlocks, setMyFlocks] = useState<FlockRecord[]>([]);
  const [myLocks, setMyLocks] = useState<FlockOrganizerLock[]>([]);
  const [reports, setReports] = useState<FlockPostTripReport[]>([]);
  const [payouts, setPayouts] = useState<FlockPayout[]>([]);
  const [loading, setLoading] = useState(true);

  // Onboarding form
  const [experienceYears, setExperienceYears] = useState("1");
  const [specialties, setSpecialties] = useState("");
  const [references, setReferences] = useState("");
  const [trainingDone, setTrainingDone] = useState(false);
  const [agreementAccepted, setAgreementAccepted] = useState(false);
  const [savingOnboarding, setSavingOnboarding] = useState(false);

  // Report form
  const [reportFlockId, setReportFlockId] = useState<string | null>(null);
  const [reportSummary, setReportSummary] = useState("");
  const [reportIncidents, setReportIncidents] = useState("");
  const [reportScore, setReportScore] = useState("5");
  const [submittingReport, setSubmittingReport] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const settingsRes = await fetchFlockSettings();
      setSettings(settingsRes.settings);

      if (!user?.id) return;

      const [wpRes, orgRes, openRes, mineRes, locksRes, repRes, payRes] = await Promise.all([
        flockDb
          .from<FlockWingPass>("flock_wing_pass")
          .select("*")
          .eq("user_id", user.id)
          .maybeSingle<FlockWingPass>(),
        flockDb
          .from<FlockOrganizerProfile>("flock_organizers")
          .select("*")
          .eq("user_id", user.id)
          .maybeSingle<FlockOrganizerProfile>(),
        flockDb
          .from<FlockRecord[]>("flocks")
          .select("*")
          .eq("flock_type", "led")
          .in("status", ["forming", "confirming", "confirmed"])
          .order("departure_date", { ascending: true }),
        flockDb
          .from<FlockRecord[]>("flocks")
          .select("*")
          .eq("organizer_id", user.id)
          .order("departure_date", { ascending: true }),
        flockDb
          .from<FlockOrganizerLock[]>("flock_organizer_locks")
          .select("*")
          .eq("organizer_user_id", user.id)
          .order("requested_at", { ascending: false }),
        flockDb
          .from<FlockPostTripReport[]>("flock_post_trip_reports")
          .select("*")
          .eq("organizer_user_id", user.id),
        flockDb
          .from<FlockPayout[]>("flock_payouts")
          .select("*")
          .eq("organizer_user_id", user.id)
          .order("created_at", { ascending: false }),
      ]);

      const loadedLocks = locksRes.data ?? [];
      const latestLockStatusByFlock = new Map<string, FlockOrganizerLock["status"]>();
      for (const lock of loadedLocks) {
        if (!latestLockStatusByFlock.has(lock.flock_id)) {
          latestLockStatusByFlock.set(lock.flock_id, lock.status);
        }
      }
      setWingPass(wpRes.data ?? null);
      setOrgProfile(orgRes.data ?? null);
      setOpenLedFlocks(openRes.data ?? []);
      setMyFlocks(
        (mineRes.data ?? []).filter((f) => latestLockStatusByFlock.get(f.id) !== "withdrawn")
      );
      setMyLocks(loadedLocks);
      setReports(repRes.data ?? []);
      setPayouts(payRes.data ?? []);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleApplyOrganizer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    if (!wingPass || wingPass.verification_status !== "verified") {
      toast.error("Wing Pass verification is required first.");
      setWingPassOpen(true);
      return;
    }
    if (Number(experienceYears) < 1) {
      toast.error("At least 1 year of travel/tourism guiding experience is required.");
      return;
    }
    if (!agreementAccepted) {
      toast.error("Please accept the Freelance Organizer Agreement.");
      return;
    }

    setSavingOnboarding(true);
    try {
      const { error } = await flockDb.from("flock_organizers").upsert({
        user_id: user.id,
        experience_years: Number(experienceYears),
        specialties: specialties.trim() || null,
        reference_details: references.trim() || null,
        training_completed: trainingDone,
        agreement_accepted: agreementAccepted,
        agreement_accepted_at: new Date().toISOString(),
        onboarding_status: "pending",
        updated_at: new Date().toISOString(),
      });
      if (error) throw new Error(error.message || "Application failed");
      toast.success("Organizer application submitted for Admin approval!");
      await loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not submit application");
    } finally {
      setSavingOnboarding(false);
    }
  };

  const handleRequestLock = async (flock: FlockRecord) => {
    if (!user?.id || orgProfile?.onboarding_status !== "approved") {
      toast.error("Approved organizer status is required to lock Troops.");
      return;
    }

    // Weekly lock limit check
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const recentLocks = myLocks.filter(
      (l) =>
        new Date(l.requested_at).getTime() >= sevenDaysAgo &&
        (l.status === "requested" || l.status === "approved")
    ).length;

    if (recentLocks >= settings.organizer_weekly_lock_limit) {
      toast.error(`Weekly lock limit reached (${settings.organizer_weekly_lock_limit}/week).`);
      return;
    }

    // Overlapping travel dates check
    const hasOverlap = myFlocks.some(
      (f) =>
        f.id !== flock.id &&
        f.status !== "cancelled" &&
        f.status !== "completed" &&
        !(f.return_date < flock.departure_date || f.departure_date > flock.return_date)
    );
    if (hasOverlap) {
      toast.error("You already have a locked Troop with overlapping travel dates.");
      return;
    }

    const { error } = await flockDb.from("flock_organizer_locks").upsert({
      flock_id: flock.id,
      organizer_user_id: user.id,
      status: "requested",
      requested_at: new Date().toISOString(),
    });
    if (error) {
      toast.error(error.message || "Could not request lock");
      return;
    }
    toast.success("Lock request submitted! Xplorwing Admin will confirm shortly.");
    await loadData();
  };

  const handleWithdrawLock = async (flock: FlockRecord) => {
    if (!user?.id) return;
    const hoursUntilDeparture =
      (new Date(flock.departure_date).getTime() - Date.now()) / (1000 * 60 * 60);
    const inPenaltyWindow = hoursUntilDeparture < settings.organizer_withdrawal_penalty_hours;

    const note = window.prompt(
      inPenaltyWindow
        ? `WARNING: Withdrawing within ${settings.organizer_withdrawal_penalty_hours}h of departure incurs a penalty and lower priority. Enter handover brief for your replacement:`
        : "Enter handover brief for your replacement organizer:"
    );
    if (note === null) return;

    const { error } = await flockDb
      .from("flock_organizer_locks")
      .update({
        status: "withdrawn",
        handover_notes: note.trim() || "Organizer withdrew",
        withdrawn_within_penalty_window: inPenaltyWindow,
        decided_at: new Date().toISOString(),
      })
      .eq("flock_id", flock.id)
      .eq("organizer_user_id", user.id);

    if (error) {
      toast.error(error.message || "Failed to withdraw");
      return;
    }

    // Best-effort flock unlock; admin can also mark unassigned if RLS restricts organizer update
    try {
      await flockDb
        .from("flocks")
        .update({
          organizer_id: null,
          organizer_lock_status: "unassigned",
          organizer_locked_at: null,
        })
        .eq("id", flock.id)
        .eq("organizer_id", user.id);
    } catch {
      // ignore if restricted by RLS
    }

    toast.success(
      inPenaltyWindow
        ? "Withdrawal recorded (within penalty window). Replacement notified."
        : "Handover submitted."
    );
    await loadData();
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || !reportFlockId) return;
    setSubmittingReport(true);
    try {
      const targetFlock = myFlocks.find((f) => f.id === reportFlockId);
      const hoursSinceReturn = targetFlock
        ? (Date.now() - new Date(targetFlock.return_date).getTime()) / (1000 * 60 * 60)
        : 0;

      const { error } = await flockDb.from("flock_post_trip_reports").insert({
        flock_id: reportFlockId,
        organizer_user_id: user.id,
        summary: reportSummary.trim(),
        incidents_reported: reportIncidents.trim() || null,
        feedback_score: Number(reportScore) || 5,
        within_48h_sla: hoursSinceReturn <= settings.post_trip_report_hours,
      });
      if (error) throw new Error(error.message || "Report submission failed");

      toast.success("Post-trip report submitted!");
      setReportFlockId(null);
      setReportSummary("");
      setReportIncidents("");
      await loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not submit report");
    } finally {
      setSubmittingReport(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Marquee />
      <Header />

      <main className="flex-1 container mx-auto max-w-6xl px-4 py-8 space-y-6">
        <Link
          to="/troops"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Wing Troops
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <Badge className="bg-[#E5F76D] text-[#005445] mb-2">Part B · Freelance Organizers</Badge>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight flex items-center gap-2">
              <Compass className="h-6 w-6 text-[#005445]" />
              Organizer Troop Portal
            </h1>
            <p className="text-sm text-muted-foreground">
              Browse open Led Troops (15–25+ members), request locks (up to {settings.organizer_weekly_lock_limit}/week), submit post-trip reports, and track settlements.
            </p>
          </div>
          {orgProfile && (
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="capitalize text-xs px-3 py-1">
                Status: {orgProfile.onboarding_status}
              </Badge>
              <Badge variant="secondary" className="text-xs px-3 py-1">
                Rating: {orgProfile.rating} ★ ({orgProfile.completed_trips} trips)
              </Badge>
            </div>
          )}
        </div>

        {!user ? (
          <Card>
            <CardContent className="py-12 text-center space-y-3">
              <p className="text-sm text-muted-foreground">Sign in to access the Freelance Organizer portal.</p>
              <Button asChild className="bg-[#005445] text-[#E5F76D]">
                <Link to="/auth">Sign In</Link>
              </Button>
            </CardContent>
          </Card>
        ) : loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-7 w-7 animate-spin text-[#005445]" />
          </div>
        ) : orgProfile?.onboarding_status !== "approved" ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Freelance Organizer Onboarding</CardTitle>
              <CardDescription className="text-xs">
                Independent contractor onboarding (1+ year tourism experience, Wing Pass verification, reference check, and agreement).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {orgProfile && (
                <Alert>
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle className="text-sm capitalize">
                    Application Status: {orgProfile.onboarding_status}
                  </AlertTitle>
                  <AlertDescription className="text-xs">
                    {orgProfile.admin_notes ||
                      "Your application is under Admin review. You can browse Troops once approved."}
                  </AlertDescription>
                </Alert>
              )}

              {wingPass?.verification_status !== "verified" && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-amber-950">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>
                      Wing Pass status: <strong>{wingPass?.verification_status ?? "Required"}</strong>
                    </span>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => setWingPassOpen(true)}>
                    Verify Wing Pass
                  </Button>
                </div>
              )}

              <form onSubmit={handleApplyOrganizer} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Tourism / Guiding Experience (Years) *</Label>
                    <Input
                      type="number"
                      min={1}
                      step="0.5"
                      value={experienceYears}
                      onChange={(e) => setExperienceYears(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Regions / Specialties</Label>
                    <Input
                      value={specialties}
                      onChange={(e) => setSpecialties(e.target.value)}
                      placeholder="e.g. Western Ghats, Coorg, Goa, Trekking"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Reference Contact / Previous Tour Experience *</Label>
                  <Textarea
                    rows={3}
                    value={references}
                    onChange={(e) => setReferences(e.target.value)}
                    placeholder="Provide 1–2 tourism references and past group sizes led."
                    required
                  />
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="org-training"
                      checked={trainingDone}
                      onCheckedChange={(v) => setTrainingDone(Boolean(v))}
                    />
                    <Label htmlFor="org-training" className="cursor-pointer">
                      I have reviewed the Xplorwing Organizer Safety &amp; Operations Playbook
                    </Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="org-agreement"
                      checked={agreementAccepted}
                      onCheckedChange={(v) => setAgreementAccepted(Boolean(v))}
                    />
                    <Label htmlFor="org-agreement" className="cursor-pointer">
                      I accept the Freelance Organizer Agreement (no cash collection, no off-platform solicitation, {settings.organizer_withdrawal_penalty_hours}h withdrawal penalty,{" "}
                      <Link to="/troops/terms" className="underline text-[#005445]">
                        Troop Terms Part B
                      </Link>
                      ).
                    </Label>
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={savingOnboarding}
                  className="bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90"
                >
                  {savingOnboarding && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                  {orgProfile ? "Update Application" : "Submit Organizer Application"}
                </Button>
              </form>
            </CardContent>
          </Card>
        ) : (
          <Tabs defaultValue="open" className="space-y-4">
            <TabsList>
              <TabsTrigger value="open">Open Led Troops ({openLedFlocks.length})</TabsTrigger>
              <TabsTrigger value="locked">My Locked Troops ({myFlocks.length})</TabsTrigger>
              <TabsTrigger value="payouts">Settlements ({payouts.length})</TabsTrigger>
            </TabsList>

            <TabsContent value="open" className="space-y-3">
              {openLedFlocks.filter((f) => f.organizer_lock_status !== "locked").length === 0 ? (
                <Card>
                  <CardContent className="py-10 text-center text-sm text-muted-foreground">
                    All upcoming Led Troops currently have organizers assigned.
                  </CardContent>
                </Card>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {openLedFlocks
                    .filter((f) => f.organizer_lock_status !== "locked")
                    .map((flock) => {
                      const existingLock = myLocks.find((l) => l.flock_id === flock.id);
                      return (
                        <Card key={flock.id}>
                          <CardHeader className="pb-2">
                            <div className="flex items-start justify-between gap-2">
                              <CardTitle className="text-base">{flock.title}</CardTitle>
                              <Badge variant="outline" className="capitalize">
                                {flock.organizer_lock_status}
                              </Badge>
                            </div>
                            <CardDescription className="text-xs">
                              {flock.origin_city} → {flock.destination} · {flock.departure_date} to {flock.return_date}
                            </CardDescription>
                          </CardHeader>
                          <CardContent className="space-y-3 text-xs">
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Group Size</span>
                              <span className="font-semibold">{flock.min_members}–{flock.max_members} Explorers</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Organizer Compensation</span>
                              <span className="font-bold text-[#005445]">
                                {formatINR(flock.organizer_cost)} + Free Seat
                              </span>
                            </div>
                            <Button
                              type="button"
                              disabled={existingLock?.status === "requested"}
                              onClick={() => handleRequestLock(flock)}
                              className="w-full bg-[#005445] text-[#E5F76D]"
                            >
                              <Lock className="h-3.5 w-3.5 mr-1.5" />
                              {existingLock?.status === "requested" ? "Lock Requested" : "Request to Lock Troop"}
                            </Button>
                          </CardContent>
                        </Card>
                      );
                    })}
                </div>
              )}
            </TabsContent>

            <TabsContent value="locked" className="space-y-4">
              {myFlocks.length === 0 ? (
                <Card>
                  <CardContent className="py-10 text-center text-sm text-muted-foreground">
                    You have not locked any Led Troops yet.
                  </CardContent>
                </Card>
              ) : (
                myFlocks.map((flock) => {
                  const hasReport = reports.some((r) => r.flock_id === flock.id);
                  return (
                    <Card key={flock.id}>
                      <CardHeader className="pb-2">
                        <div className="flex items-center justify-between gap-2">
                          <CardTitle className="text-base">{flock.title}</CardTitle>
                          <Badge variant="outline" className="capitalize">{flock.status}</Badge>
                        </div>
                        <CardDescription className="text-xs flex items-center gap-2">
                          <Calendar className="h-3.5 w-3.5" />
                          {flock.departure_date} → {flock.return_date} · {flock.origin_city} to {flock.destination}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="flex flex-wrap gap-2">
                        <Button asChild size="sm" variant="outline">
                          <Link to={`/troops/${flock.id}`}>Open Trip &amp; Group Chat</Link>
                        </Button>
                        {!hasReport && (flock.status === "confirmed" || flock.status === "completed") && (
                          <Button
                            size="sm"
                            onClick={() => setReportFlockId(flock.id)}
                            className="bg-[#005445] text-[#E5F76D]"
                          >
                            <FileCheck2 className="h-3.5 w-3.5 mr-1.5" /> Submit 48h Post-Trip Report
                          </Button>
                        )}
                        {hasReport && (
                          <Badge className="bg-emerald-100 text-emerald-800 border-0">
                            Post-Trip Report Submitted
                          </Badge>
                        )}
                        {flock.status !== "completed" && flock.status !== "cancelled" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive ml-auto"
                            onClick={() => handleWithdrawLock(flock)}
                          >
                            Withdraw / Handover
                          </Button>
                        )}
                      </CardContent>
                    </Card>
                  );
                })
              )}

              {reportFlockId && (
                <Card className="border-[#005445]">
                  <CardHeader>
                    <CardTitle className="text-base">Post-Trip Report (48h SLA)</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleSubmitReport} className="space-y-3">
                      <div className="space-y-1">
                        <Label className="text-xs">Trip Summary &amp; Feedback *</Label>
                        <Textarea
                          rows={3}
                          value={reportSummary}
                          onChange={(e) => setReportSummary(e.target.value)}
                          required
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <Label className="text-xs">Incidents (if any)</Label>
                          <Input
                            value={reportIncidents}
                            onChange={(e) => setReportIncidents(e.target.value)}
                            placeholder="None"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Group Experience Score (1–5)</Label>
                          <Input
                            type="number"
                            min={1}
                            max={5}
                            step="0.5"
                            value={reportScore}
                            onChange={(e) => setReportScore(e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button type="submit" disabled={submittingReport} className="bg-[#005445] text-[#E5F76D]">
                          {submittingReport && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                          Submit Report
                        </Button>
                        <Button type="button" variant="outline" onClick={() => setReportFlockId(null)}>
                          Cancel
                        </Button>
                      </div>
                    </form>
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            <TabsContent value="payouts" className="space-y-3">
              {payouts.length === 0 ? (
                <Card>
                  <CardContent className="py-10 text-center text-sm text-muted-foreground">
                    No earnings statements yet. Settlements generate after trip completion ({settings.organizer_settlement_days}-day SLA).
                  </CardContent>
                </Card>
              ) : (
                payouts.map((p) => (
                  <Card key={p.id}>
                    <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="space-y-1">
                        <p className="font-bold flex items-center gap-1.5 text-sm">
                          <Wallet className="h-4 w-4 text-[#005445]" />
                          {formatINR(p.payout_amount)}
                        </p>
                        <p className="text-muted-foreground">
                          Eligible pool: {formatINR(p.eligible_trip_contribution)} · Mode: {p.fee_mode} ({p.fee_rate_pct}%)
                        </p>
                        {p.statement_notes && <p className="text-muted-foreground">{p.statement_notes}</p>}
                      </div>
                      <Badge variant="outline" className="capitalize">{p.status}</Badge>
                    </CardContent>
                  </Card>
                ))
              )}
            </TabsContent>
          </Tabs>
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
