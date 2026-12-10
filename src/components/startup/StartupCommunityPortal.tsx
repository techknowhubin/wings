import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { initiateRazorpayPayment } from "@/lib/razorpay";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Check,
  Copy,
  CreditCard,
  Gift,
  IndianRupee,
  LogIn,
  Rocket,
  ShieldCheck,
  Sparkles,
  Tag,
  UserPlus,
  X,
} from "lucide-react";
import {
  fetchMemberBookingsAndSavings,
  fetchUserStartupDashboard,
  ORGANISATION_TYPE_LABELS,
  PERSONA_TYPE_LABELS,
  type MemberPersonaType,
  type OrganisationType,
  type StartupCommunityActivity,
  type StartupCommunitySettings,
  type StartupDiscountRule,
  type StartupMember,
  type StartupMemberBenefit,
  type StartupMembershipPlan,
  type StartupRedemption,
  type StartupSubscription,
  type StartupVerification,
} from "@/lib/startupCommunity";

export default function StartupCommunityPortal() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [plans, setPlans] = useState<StartupMembershipPlan[]>([]);
  const [benefits, setBenefits] = useState<StartupMemberBenefit[]>([]);
  const [activities, setActivities] = useState<StartupCommunityActivity[]>([]);
  const [settings, setSettings] = useState<StartupCommunitySettings | null>(null);
  const [member, setMember] = useState<StartupMember | null>(null);
  const [subscriptions, setSubscriptions] = useState<StartupSubscription[]>([]);
  const [teamMembers, setTeamMembers] = useState<StartupMember[]>([]);
  const [verifications, setVerifications] = useState<StartupVerification[]>([]);
  const [discountRules, setDiscountRules] = useState<StartupDiscountRule[]>([]);
  const [redemptions, setRedemptions] = useState<StartupRedemption[]>([]);
  const [bookingStats, setBookingStats] = useState({
    totalBookings: 0,
    confirmedBookings: 0,
    totalSpend: 0,
    totalSavings: 0,
    recentBookings: [] as any[],
  });

  const [billingCycle, setBillingCycle] = useState<"annual" | "monthly">("annual");
  const [registerOpen, setRegisterOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<StartupMembershipPlan | null>(null);
  const [regMode, setRegMode] = useState<"individual_founder" | "organisation">("individual_founder");
  const [submitting, setSubmitting] = useState(false);
  const [regForm, setRegForm] = useState({
    personaType: "founder" as MemberPersonaType,
    orgType: "startup" as OrganisationType,
    orgName: "",
    industry: "",
    stage: "Seed",
    teamSize: 1,
    websiteOrLinkedin: "",
    location: "Bengaluru",
    useTrial: true,
  });

  // Self-service Team Invite
  const [teamPhoneSearch, setTeamPhoneSearch] = useState("");
  const [foundProfiles, setFoundProfiles] = useState<any[]>([]);
  const [invitingTeam, setInvitingTeam] = useState(false);

  // Self-service Verification Resubmission
  const [resubmitLink, setResubmitLink] = useState("");
  const [resubmitNotes, setResubmitNotes] = useState("");

  const loadPortal = useCallback(async () => {
    setLoading(true);
    try {
      if (user) {
        const dash = await fetchUserStartupDashboard(user.id);
        setPlans(dash.plans);
        setBenefits(dash.benefits);
        setActivities(dash.activities);
        setSettings(dash.settings);
        setMember(dash.member);
        setSubscriptions(dash.subscriptions);
        setTeamMembers(dash.teamMembers);
        setVerifications(dash.verifications);
        setDiscountRules(dash.discountRules || []);
        setRedemptions(dash.redemptions || []);
        const stats = await fetchMemberBookingsAndSavings([user.id]);
        setBookingStats(stats);
      } else {
        const [pRes, bRes, aRes, sRes, rRes] = await Promise.all([
          (supabase as any).from("startup_membership_plans").select("*").eq("status", "active").order("display_order", { ascending: true }),
          (supabase as any).from("startup_member_benefits").select("*").eq("is_active", true),
          (supabase as any).from("startup_community_activities").select("*").in("status", ["upcoming", "open"]).order("event_date", { ascending: true }),
          (supabase as any).from("startup_community_settings").select("*").eq("id", 1).maybeSingle(),
          (supabase as any).from("startup_discount_rules").select("*").eq("is_active", true),
        ]);
        setPlans(pRes.data || []);
        setBenefits(bRes.data || []);
        setActivities(aRes.data || []);
        setSettings(sRes.data || null);
        setDiscountRules(rRes.data || []);
      }
    } catch (err) {
      console.warn("[StartupCommunityPortal] load error:", err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  const handleOpenJoin = (plan: StartupMembershipPlan) => {
    if (!user) {
      toast.info("Please sign in or create an Xplorwing account to join Startup Community.");
      navigate("/auth");
      return;
    }
    setSelectedPlan(plan);
    const isIndividual = plan.max_team_size === 1;
    setRegMode(isIndividual ? "individual_founder" : "organisation");
    setRegForm((f) => ({
      ...f,
      personaType: isIndividual ? "founder" : "vc_partner",
      teamSize: plan.min_team_size || 1,
      useTrial: Boolean(plan.trial_eligible && (settings?.trial_enabled ?? true)),
    }));
    setRegisterOpen(true);
  };

  const completeMembershipEnrollment = async (
    plan: StartupMembershipPlan,
    cycle: "monthly" | "annual" | "trial",
    amount: number,
    paymentMeta?: { razorpay_payment_id?: string; razorpay_order_id?: string }
  ) => {
    if (!user) return;
    let orgId: string | null = member?.organisation_id || null;

    if (regMode === "organisation" && !orgId) {
      const slug =
        regForm.orgName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") +
        "-" +
        Math.floor(1000 + Math.random() * 9000);
      const { data: orgData, error: orgErr } = await (supabase as any)
        .from("startup_organisations")
        .insert({
          name: regForm.orgName.trim() || "Startup Organisation",
          org_identifier: slug,
          organisation_type: regForm.orgType,
          founder_user_id: user.id,
          industry: regForm.industry.trim() || null,
          startup_stage: regForm.stage,
          team_size: Number(regForm.teamSize) || 2,
          website: regForm.websiteOrLinkedin.trim() || null,
          location: regForm.location.trim() || "Bengaluru",
          membership_plan_id: plan.id,
          verification_status: "submitted",
        })
        .select()
        .single();
      if (orgErr) throw orgErr;
      orgId = orgData.id;
    }

    const { data: memberData, error: memErr } = await (supabase as any)
      .from("startup_members")
      .upsert(
        {
          user_id: user.id,
          organisation_id: orgId,
          plan_id: plan.id,
          member_role: "founder",
          persona_type: regMode === "individual_founder" ? regForm.personaType : "founder",
          membership_tier: plan.name,
          verification_status: "submitted",
          membership_status: cycle === "trial" ? "trial" : "active",
          invite_status: "accepted",
        },
        { onConflict: "user_id" }
      )
      .select()
      .single();
    if (memErr) throw memErr;

    const now = new Date();
    const days =
      cycle === "trial"
        ? settings?.intro_free_access_days || plan.trial_days || 14
        : cycle === "monthly"
        ? 30
        : 365;
    const expiresAt = new Date(now.getTime() + days * 86400_000).toISOString();

    await (supabase as any).from("startup_subscriptions").insert({
      member_id: memberData.id,
      organisation_id: orgId,
      user_id: user.id,
      plan_id: plan.id,
      billing_cycle: cycle,
      status: cycle === "trial" ? "trial" : "active",
      amount,
      razorpay_payment_id: paymentMeta?.razorpay_payment_id || null,
      razorpay_order_id: paymentMeta?.razorpay_order_id || null,
      payment_status: cycle === "trial" ? "free_trial" : "paid",
      starts_at: now.toISOString(),
      renewal_date: expiresAt,
      expires_at: expiresAt,
      trial_ends_at: cycle === "trial" ? expiresAt : null,
    });

    await (supabase as any).from("startup_verifications").insert({
      organisation_id: orgId,
      member_id: memberData.id,
      user_id: user.id,
      applicant_type: regMode,
      enabler_category:
        regMode === "individual_founder"
          ? PERSONA_TYPE_LABELS[regForm.personaType]
          : ORGANISATION_TYPE_LABELS[regForm.orgType],
      status: "submitted",
      company_name:
        regMode === "organisation"
          ? regForm.orgName.trim()
          : PERSONA_TYPE_LABELS[regForm.personaType],
      website_or_linkedin: regForm.websiteOrLinkedin.trim() || null,
    });
  };

  const handleConfirmJoin = async () => {
    if (!user || !selectedPlan) return;
    if (regMode === "organisation" && !regForm.orgName.trim()) {
      toast.error("Please enter your startup / VC / enabler organisation name.");
      return;
    }

    const useTrial = regForm.useTrial && selectedPlan.trial_eligible;
    const chosenCycle: "monthly" | "annual" | "trial" = useTrial
      ? "trial"
      : billingCycle === "monthly" && selectedPlan.monthly_price != null
      ? "monthly"
      : "annual";
    const payable =
      chosenCycle === "trial"
        ? 0
        : chosenCycle === "monthly"
        ? Number(selectedPlan.monthly_price || selectedPlan.annual_price)
        : Number(selectedPlan.annual_price);

    setSubmitting(true);
    try {
      if (payable <= 0) {
        await completeMembershipEnrollment(selectedPlan, "trial", 0);
        toast.success("Startup Community trial activated!");
        setRegisterOpen(false);
        await loadPortal();
      } else {
        await initiateRazorpayPayment({
          amount: payable,
          title: `Xplorwing Startup Community — ${selectedPlan.name}`,
          description: `${chosenCycle.toUpperCase()} Membership`,
          onSuccess: async (resp) => {
            await completeMembershipEnrollment(selectedPlan, chosenCycle, payable, resp);
            toast.success("Welcome to Xplorwing Startup Community!");
            setRegisterOpen(false);
            await loadPortal();
          },
          onFailure: () => {
            toast.error("Payment cancelled or failed.");
          },
        });
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to complete enrollment");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpgradeOrRenew = async (targetPlan: StartupMembershipPlan) => {
    if (!user || !member) return;
    const cycle: "monthly" | "annual" =
      billingCycle === "monthly" && targetPlan.monthly_price != null ? "monthly" : "annual";
    const targetPrice =
      cycle === "monthly"
        ? Number(targetPlan.monthly_price || targetPlan.annual_price)
        : Number(targetPlan.annual_price);

    // Support paying only the applicable upgrade difference if currently on a paid active plan
    const activePaidSub = subscriptions.find(
      (s) => s.status === "active" && s.payment_status === "paid"
    );
    const currentPaidAmount = activePaidSub ? Number(activePaidSub.amount || 0) : 0;
    const isUpgradeWithDifference =
      activePaidSub && targetPlan.id !== member.plan_id && targetPrice > currentPaidAmount;
    const amount = isUpgradeWithDifference ? targetPrice - currentPaidAmount : targetPrice;

    await initiateRazorpayPayment({
      amount,
      title: `Startup Community ${targetPlan.name}`,
      description: isUpgradeWithDifference
        ? `Upgrade Difference (${cycle.toUpperCase()})`
        : `${cycle.toUpperCase()} Plan Activation`,
      onSuccess: async (resp) => {
        const now = new Date();
        const days = cycle === "monthly" ? 30 : 365;
        const expiresAt = new Date(now.getTime() + days * 86400_000).toISOString();

        await (supabase as any).from("startup_subscriptions").insert({
          member_id: member.id,
          organisation_id: member.organisation_id,
          user_id: user.id,
          plan_id: targetPlan.id,
          billing_cycle: cycle,
          status: "active",
          amount,
          razorpay_payment_id: resp.razorpay_payment_id,
          razorpay_order_id: resp.razorpay_order_id,
          payment_status: "paid",
          starts_at: now.toISOString(),
          renewal_date: expiresAt,
          expires_at: expiresAt,
        });

        await (supabase as any)
          .from("startup_members")
          .update({
            plan_id: targetPlan.id,
            membership_tier: targetPlan.name,
            membership_status: "active",
            updated_at: now.toISOString(),
          })
          .eq("id", member.id);

        if (member.organisation_id) {
          await (supabase as any)
            .from("startup_organisations")
            .update({ membership_plan_id: targetPlan.id, updated_at: now.toISOString() })
            .eq("id", member.organisation_id);
        }

        toast.success(`Subscribed to ${targetPlan.name}!`);
        await loadPortal();
      },
      onFailure: () => toast.error("Payment was not completed."),
    });
  };

  const handleCancelSubscription = async (subId: string) => {
    if (!confirm("Cancel this subscription? Your current benefits will remain until expiry.")) return;
    await (supabase as any)
      .from("startup_subscriptions")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
      .eq("id", subId);
    toast.success("Subscription cancelled.");
    await loadPortal();
  };

  const handleSearchTeammate = async () => {
    if (!teamPhoneSearch.trim()) return;
    const { data } = await supabase
      .from("profiles")
      .select("id, full_name, phone")
      .or(`full_name.ilike.%${teamPhoneSearch}%,phone.ilike.%${teamPhoneSearch}%`)
      .limit(8);
    setFoundProfiles(data || []);
  };

  const handleAddTeammate = async (profileId: string) => {
    if (!member?.organisation_id) return;
    const limit = member.plan?.employee_limit;
    if (limit && teamMembers.length >= limit) {
      toast.error(`Team seat limit reached (${limit} members). Upgrade to Growth for unlimited seats.`);
      return;
    }
    setInvitingTeam(true);
    try {
      const { error } = await (supabase as any)
        .from("startup_members")
        .upsert(
          {
            user_id: profileId,
            organisation_id: member.organisation_id,
            plan_id: member.plan_id,
            member_role: "member",
            persona_type: "startup_team",
            membership_tier: member.plan?.name || member.membership_tier,
            membership_status: member.membership_status,
            verification_status: member.verification_status,
            invite_status: "accepted",
          },
          { onConflict: "user_id" }
        );
      if (error) throw error;
      toast.success("Teammate added to your organisation!");
      setTeamPhoneSearch("");
      setFoundProfiles([]);
      await loadPortal();
    } catch (err: any) {
      toast.error(err?.message || "Failed to add teammate");
    } finally {
      setInvitingTeam(false);
    }
  };

  const handleRemoveTeammate = async (tm: StartupMember) => {
    if (tm.user_id === user?.id) return;
    await (supabase as any)
      .from("startup_members")
      .update({ organisation_id: null, invite_status: "removed" })
      .eq("id", tm.id);
    toast.success("Teammate removed from organisation");
    await loadPortal();
  };

  const handleResubmitVerification = async () => {
    if (!user || !member) return;
    await (supabase as any).from("startup_verifications").insert({
      organisation_id: member.organisation_id,
      member_id: member.id,
      user_id: user.id,
      applicant_type: member.organisation_id ? "organisation" : "individual_founder",
      enabler_category: member.persona_type ? PERSONA_TYPE_LABELS[member.persona_type] : "Founder",
      status: "submitted",
      company_name: member.organisation?.name || "Individual Ecosystem Member",
      website_or_linkedin: resubmitLink.trim() || null,
      supporting_notes: resubmitNotes.trim() || null,
    });
    await (supabase as any)
      .from("startup_members")
      .update({ verification_status: "submitted" })
      .eq("id", member.id);
    toast.success("Updated verification details submitted for review!");
    setResubmitLink("");
    setResubmitNotes("");
    await loadPortal();
  };

  const handleActivityRSVP = async (activity: StartupCommunityActivity) => {
    if (!user) {
      navigate("/auth");
      return;
    }
    try {
      const { error } = await (supabase as any).from("startup_activity_registrations").upsert(
        {
          activity_id: activity.id,
          user_id: user.id,
          organisation_id: member?.organisation_id || null,
          status: "registered",
        },
        { onConflict: "activity_id,user_id" }
      );
      if (error) throw error;
      toast.success(`Registered for ${activity.title}`);
    } catch (err: any) {
      toast.error(err?.message || "Could not register");
    }
  };

  const eligibleBenefits = benefits.filter(
    (b) =>
      b.eligible_plan_ids.length === 0 ||
      (member?.plan_id && b.eligible_plan_ids.includes(member.plan_id))
  );
  const latestVerification = verifications[0] || null;
  const canManageOrgTeam =
    Boolean(member?.organisation_id) &&
    (member?.member_role === "founder" || member?.member_role === "org_admin");

  const activeSubscription = subscriptions.find((s) =>
    ["active", "trial", "grace"].includes(s.status)
  );
  const memberRules = discountRules.filter((r) => r.plan_id === member?.plan_id);
  const totalRedeemedSavings =
    redemptions.reduce((sum, r) => sum + Number(r.membership_discount_amount || 0), 0) +
    Number(bookingStats.totalSavings || 0);
  const totalBenefitsRedeemed = redemptions.length + bookingStats.confirmedBookings;

  return (
    <section className="container mx-auto px-4 py-12 space-y-10" id="startup-community-portal">
      {/* Member Dashboard (when logged in and enrolled) */}
      {user && member && (
        <Card className="border-primary/30 shadow-sm overflow-hidden">
          <CardHeader className="pb-4 bg-gradient-to-r from-primary/10 via-background to-background border-b border-border/60">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Rocket className="h-5 w-5 text-emerald-900 dark:text-primary" />
                  <span className="text-[11px] font-bold uppercase tracking-widest text-emerald-900 dark:text-primary">
                    Xplorwing Startup Community · {member.membership_status === "trial" ? "90-Day Access Pass" : "Active Member"}
                  </span>
                </div>
                <CardTitle className="text-xl sm:text-2xl mt-1">
                  {member.plan?.name || member.membership_tier || "Member"} —{" "}
                  {member.organisation?.name ||
                    (member.persona_type ? PERSONA_TYPE_LABELS[member.persona_type] : "Individual Founder")}
                </CardTitle>
                <CardDescription className="mt-1 font-mono text-xs">
                  MEMBER ID · <span className="font-bold text-foreground">{member.member_code || `XW-SC-${member.id.slice(0, 5).toUpperCase()}`}</span>
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="capitalize">
                  Membership: {member.membership_status}
                </Badge>
                <Badge variant="secondary" className="capitalize">
                  Verification: {member.verification_status.replace(/_/g, " ")}
                </Badge>
              </div>
            </div>

            {/* Key Member Snapshot KPIs (Section 5) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4">
              <div className="rounded-xl border bg-background/80 px-3 py-2.5">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Valid Until</p>
                <p className="text-sm font-bold text-foreground mt-0.5">
                  {activeSubscription?.expires_at
                    ? new Date(activeSubscription.expires_at).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })
                    : "Active"}
                </p>
              </div>
              <div className="rounded-xl border bg-background/80 px-3 py-2.5">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Team Members</p>
                <p className="text-sm font-bold text-foreground mt-0.5">
                  {member.organisation_id
                    ? `${teamMembers.length} / ${member.plan?.employee_limit ?? "∞"}`
                    : "1 / 1 (Solo)"}
                </p>
              </div>
              <div className="rounded-xl border bg-emerald-500/5 border-emerald-500/30 px-3 py-2.5">
                <p className="text-[10px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400">Savings So Far</p>
                <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                  ₹{Math.round(totalRedeemedSavings).toLocaleString("en-IN")}
                </p>
              </div>
              <div className="rounded-xl border bg-background/80 px-3 py-2.5">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Benefits Redeemed</p>
                <p className="text-sm font-bold text-foreground mt-0.5">{totalBenefitsRedeemed}</p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            {/* Explore Member Benefits Service Privilege Cards */}
            {memberRules.length > 0 && (
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
                {memberRules.map((rule) => {
                  const routeMap: Record<string, string> = {
                    outstation_cabs: "/outstation-cabs",
                    airport_transfers: "/airport-cabs",
                    local_rentals: "/airport-cabs",
                    packages: "/cab-packages",
                    experiences: "/experiences",
                  };
                  return (
                    <button
                      type="button"
                      key={rule.id}
                      onClick={() => navigate(routeMap[rule.service_category] || "/")}
                      className="text-left rounded-xl border border-border bg-muted/20 hover:border-primary/50 hover:bg-primary/5 transition-all p-3"
                    >
                      <p className="text-xs font-semibold capitalize text-foreground">
                        {rule.service_category.replace(/_/g, " ")}
                      </p>
                      <p className="text-sm font-bold text-emerald-900 dark:text-primary mt-0.5">
                        {rule.discount_type === "percentage"
                          ? `${rule.discount_value}% Member Off`
                          : `₹${rule.discount_value} Off`}
                      </p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        {rule.max_discount_amount ? `Up to ₹${rule.max_discount_amount}` : "Member pricing"}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
            {/* Verification feedback / resubmission banner */}
            {latestVerification &&
              ["info_required", "rejected"].includes(latestVerification.status) && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3">
                  <div className="text-xs">
                    <p className="font-semibold text-amber-800 dark:text-amber-300">
                      Verification Update: {latestVerification.status.replace(/_/g, " ").toUpperCase()}
                    </p>
                    {latestVerification.admin_notes && (
                      <p className="text-muted-foreground mt-1">
                        Admin Note: {latestVerification.admin_notes}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <Input
                      placeholder="Updated LinkedIn / Website / Pitch URL"
                      value={resubmitLink}
                      onChange={(e) => setResubmitLink(e.target.value)}
                      className="h-9 text-xs bg-background"
                    />
                    <Input
                      placeholder="Additional verification notes..."
                      value={resubmitNotes}
                      onChange={(e) => setResubmitNotes(e.target.value)}
                      className="h-9 text-xs bg-background"
                    />
                    <Button size="sm" onClick={handleResubmitVerification} className="shrink-0">
                      Resubmit
                    </Button>
                  </div>
                </div>
              )}

            <Tabs defaultValue="benefits">
              <TabsList className="flex flex-wrap h-auto gap-1 mb-4">
                <TabsTrigger value="benefits">Mapped Benefits & Offers</TabsTrigger>
                <TabsTrigger value="subscription">Subscription</TabsTrigger>
                {member.organisation_id && <TabsTrigger value="team">Team ({teamMembers.length})</TabsTrigger>}
                <TabsTrigger value="bookings">Bookings & Savings</TabsTrigger>
                <TabsTrigger value="activities">Activities</TabsTrigger>
              </TabsList>

              <TabsContent value="benefits" className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {eligibleBenefits.map((b) => (
                    <div key={b.id} className="border rounded-xl p-4 space-y-2 bg-background flex flex-col justify-between">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm flex items-center gap-1.5">
                            {b.benefit_kind === "coupon_offer" ? (
                              <Tag className="h-4 w-4 text-emerald-900 dark:text-primary" />
                            ) : (
                              <Gift className="h-4 w-4 text-emerald-900 dark:text-primary" />
                            )}
                            {b.title}
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {b.benefit_kind === "coupon_offer" ? "Offer" : "Privilege"}
                          </Badge>
                        </div>
                        {b.description && <p className="text-xs text-muted-foreground">{b.description}</p>}
                        {b.eligible_services.length > 0 && (
                          <p className="text-[11px] text-muted-foreground">
                            Services: {b.eligible_services.join(", ")}
                          </p>
                        )}
                      </div>
                      {b.coupon_meta?.code && (
                        <div className="pt-2 flex items-center justify-between gap-2 border-t border-border">
                          <span className="font-mono text-xs font-bold text-emerald-900 dark:text-primary">
                            {b.coupon_meta.code} · {b.coupon_meta.discountLabel}
                          </span>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs gap-1"
                            onClick={() => {
                              navigator.clipboard.writeText(b.coupon_meta!.code);
                              toast.success(`Copied ${b.coupon_meta!.code}`);
                            }}
                          >
                            <Copy className="h-3 w-3" /> Copy
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                  {eligibleBenefits.length === 0 && (
                    <p className="text-sm text-muted-foreground col-span-full">
                      Your active membership includes priority support & curated Startup Perks shown below.
                    </p>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="subscription" className="space-y-3">
                {subscriptions.map((s) => (
                  <div key={s.id} className="border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 text-sm">
                      <p className="font-semibold flex items-center gap-2">
                        <CreditCard className="h-4 w-4 text-emerald-900 dark:text-primary" />
                        {s.plan?.name || "Membership"} ({s.billing_cycle})
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Amount: ₹{Number(s.amount || 0).toLocaleString("en-IN")} · Valid until{" "}
                        {s.expires_at ? new Date(s.expires_at).toLocaleDateString("en-IN") : "—"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="capitalize">
                        {s.status}
                      </Badge>
                      {["active", "trial", "grace"].includes(s.status) && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive text-xs h-7"
                          onClick={() => handleCancelSubscription(s.id)}
                        >
                          Cancel
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </TabsContent>

              {member.organisation_id && (
                <TabsContent value="team" className="space-y-3">
                  {canManageOrgTeam && (
                    <div className="border rounded-xl p-3 bg-muted/20 space-y-2">
                      <Label className="text-xs font-semibold flex items-center gap-1.5">
                        <UserPlus className="h-3.5 w-3.5" /> Add Existing Xplorwing User to Your Team (
                        {teamMembers.length} / {member.plan?.employee_limit ?? "∞"} seats)
                      </Label>
                      <div className="flex gap-2">
                        <Input
                          placeholder="Search by teammate name or phone..."
                          value={teamPhoneSearch}
                          onChange={(e) => setTeamPhoneSearch(e.target.value)}
                          className="h-9 text-xs"
                        />
                        <Button size="sm" variant="outline" onClick={handleSearchTeammate}>
                          Search
                        </Button>
                      </div>
                      {foundProfiles.length > 0 && (
                        <div className="border rounded-lg divide-y bg-background">
                          {foundProfiles.map((fp) => (
                            <div key={fp.id} className="flex items-center justify-between px-3 py-2 text-xs">
                              <span>{fp.full_name || "User"} ({fp.phone || fp.id.slice(0, 8)})</span>
                              <Button
                                size="sm"
                                className="h-7 text-xs"
                                disabled={invitingTeam}
                                onClick={() => handleAddTeammate(fp.id)}
                              >
                                Add
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {teamMembers.map((tm) => (
                    <div key={tm.id} className="border rounded-xl px-4 py-3 flex items-center justify-between text-sm">
                      <div>
                        <p className="font-semibold">{tm.profile?.full_name || "Team Member"}</p>
                        <p className="text-xs text-muted-foreground capitalize">{tm.member_role.replace("_", " ")}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="secondary" className="capitalize">{tm.membership_status}</Badge>
                        {canManageOrgTeam && tm.user_id !== user?.id && (
                          <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => handleRemoveTeammate(tm)}>
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </TabsContent>
              )}

              <TabsContent value="bookings" className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="border rounded-xl p-3">
                    <p className="text-xs text-muted-foreground">Confirmed Bookings</p>
                    <p className="text-xl font-bold mt-0.5">{bookingStats.confirmedBookings}</p>
                  </div>
                  <div className="border rounded-xl p-3">
                    <p className="text-xs text-muted-foreground">Total Travel Spend</p>
                    <p className="text-xl font-bold mt-0.5">₹{Math.round(bookingStats.totalSpend).toLocaleString("en-IN")}</p>
                  </div>
                  <div className="border rounded-xl p-3 bg-emerald-500/5 border-emerald-500/30">
                    <p className="text-xs text-emerald-700 dark:text-emerald-400">Total Savings Unlocked</p>
                    <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400 mt-0.5 flex items-center gap-1">
                      <IndianRupee className="h-4 w-4" />
                      {Math.round(bookingStats.totalSavings).toLocaleString("en-IN")}
                    </p>
                  </div>
                </div>
                <div className="space-y-2">
                  {bookingStats.recentBookings.slice(0, 6).map((b) => (
                    <div key={b.id} className="border rounded-lg px-3 py-2 flex justify-between text-xs">
                      <span className="capitalize font-medium">{b.listing_type} · {b.booking_status}</span>
                      <span className="font-semibold">₹{Number(b.total_price || 0).toLocaleString("en-IN")}</span>
                    </div>
                  ))}
                </div>
              </TabsContent>

              <TabsContent value="activities" className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {activities.map((a) => (
                    <div key={a.id} className="border rounded-xl p-4 flex flex-col justify-between gap-3">
                      <div>
                        <p className="font-semibold text-sm">{a.title}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {a.location || "Bengaluru"} · {a.event_date ? new Date(a.event_date).toLocaleDateString("en-IN") : "TBA"}
                        </p>
                        {a.description && <p className="text-xs text-muted-foreground mt-2">{a.description}</p>}
                      </div>
                      <Button size="sm" variant="outline" onClick={() => handleActivityRSVP(a)}>
                        RSVP / Join Activity
                      </Button>
                    </div>
                  ))}
                  {activities.length === 0 && (
                    <p className="text-sm text-muted-foreground">Upcoming founder meetups & activities will appear here.</p>
                  )}
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      )}

      {/* Membership Plans & Join Section */}
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <Badge className="mb-2" variant="secondary">
              <Sparkles className="h-3 w-3 mr-1" /> TechKnowHub × Xplorwing Ecosystem
            </Badge>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Plans for Founders, Mentors, Investors & VC Teams
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              {settings?.trial_enabled !== false
                ? `Start with a ${settings?.intro_free_access_days || 14}-day free trial or activate annual/monthly access.`
                : "Unlock verified startup, mentor, investor, and VC travel & stay benefits across Xplorwing."}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant={billingCycle === "annual" ? "default" : "outline"}
              onClick={() => setBillingCycle("annual")}
            >
              Annual
            </Button>
            <Button
              size="sm"
              variant={billingCycle === "monthly" ? "default" : "outline"}
              onClick={() => setBillingCycle("monthly")}
            >
              Monthly
            </Button>
            {!user && (
              <Button size="sm" variant="secondary" onClick={() => navigate("/auth")} className="gap-1.5">
                <LogIn className="h-3.5 w-3.5" /> Member Login
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {plans.map((p) => {
            const showMonthly = billingCycle === "monthly" && p.monthly_price != null;
            const displayPrice = showMonthly ? Number(p.monthly_price) : Number(p.annual_price);
            const isCurrent = member?.plan_id === p.id;
            return (
              <Card
                key={p.id}
                className={`flex flex-col justify-between ${isCurrent ? "border-primary ring-1 ring-primary/30" : ""}`}
              >
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-lg">{p.name}</CardTitle>
                    {isCurrent && <Badge>Current Plan</Badge>}
                  </div>
                  <CardDescription className="text-xs">{p.description}</CardDescription>
                  <div className="pt-3">
                    <span className="text-3xl font-extrabold">₹{displayPrice.toLocaleString("en-IN")}</span>
                    <span className="text-xs text-muted-foreground ml-1">
                      /{showMonthly ? "month" : "year"}
                    </span>
                  </div>
                  {p.eligibility && (
                    <p className="text-[11px] text-muted-foreground pt-1">{p.eligibility}</p>
                  )}
                </CardHeader>
                <CardContent className="space-y-4">
                  <ul className="space-y-2 text-xs">
                    {(p.included_benefits || []).map((b, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <Check className="h-3.5 w-3.5 text-emerald-900 dark:text-primary shrink-0 mt-0.5" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                  <Button
                    className="w-full"
                    variant={isCurrent ? "outline" : "default"}
                    disabled={isCurrent || loading}
                    onClick={() => (member ? handleUpgradeOrRenew(p) : handleOpenJoin(p))}
                  >
                    {isCurrent
                      ? "Active Plan"
                      : member
                      ? "Switch / Upgrade to Plan"
                      : p.trial_eligible && (settings?.trial_enabled ?? true)
                      ? `Start ${p.trial_days || 14}-Day Trial / Join`
                      : "Select Plan"}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Registration / Enrollment Dialog */}
      <Dialog open={registerOpen} onOpenChange={setRegisterOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-900 dark:text-primary" />
              Join {selectedPlan?.name}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div>
              <Label>Registration Category</Label>
              <Select value={regMode} onValueChange={(v: any) => setRegMode(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="individual_founder">
                    Individual (Founder / Mentor / Angel Investor / Advisor)
                  </SelectItem>
                  <SelectItem value="organisation">
                    Organisation (Startup / VC Firm / Accelerator / Enabler)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {regMode === "individual_founder" ? (
              <div>
                <Label>Your Ecosystem Role</Label>
                <Select
                  value={regForm.personaType}
                  onValueChange={(v: MemberPersonaType) => setRegForm({ ...regForm, personaType: v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="founder">Solo Founder / Builder</SelectItem>
                    <SelectItem value="mentor">Independent Mentor</SelectItem>
                    <SelectItem value="angel_investor">Angel Investor</SelectItem>
                    <SelectItem value="advisor">Startup Advisor</SelectItem>
                    <SelectItem value="fractional_cxo">Fractional CXO</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <>
                <div>
                  <Label>Organisation Type</Label>
                  <Select
                    value={regForm.orgType}
                    onValueChange={(v: OrganisationType) => setRegForm({ ...regForm, orgType: v })}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {(Object.entries(ORGANISATION_TYPE_LABELS) as [OrganisationType, string][]).map(
                        ([k, lbl]) => (
                          <SelectItem key={k} value={k}>{lbl}</SelectItem>
                        )
                      )}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Organisation Name *</Label>
                  <Input
                    value={regForm.orgName}
                    onChange={(e) => setRegForm({ ...regForm, orgName: e.target.value })}
                    placeholder="e.g., Acme Labs or Peak Ventures"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label>Sector / Focus</Label>
                    <Input
                      value={regForm.industry}
                      onChange={(e) => setRegForm({ ...regForm, industry: e.target.value })}
                      placeholder="SaaS, DeepTech, VC..."
                    />
                  </div>
                  <div>
                    <Label>Team Size</Label>
                    <Input
                      type="number"
                      min={1}
                      value={regForm.teamSize}
                      onChange={(e) => setRegForm({ ...regForm, teamSize: Number(e.target.value) })}
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <Label>Website / LinkedIn / AngelList Profile</Label>
              <Input
                value={regForm.websiteOrLinkedin}
                onChange={(e) => setRegForm({ ...regForm, websiteOrLinkedin: e.target.value })}
                placeholder="https://linkedin.com/in/..."
              />
            </div>

            {selectedPlan?.trial_eligible && (settings?.trial_enabled ?? true) && (
              <label className="flex items-center gap-2 text-xs border rounded-lg p-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={regForm.useTrial}
                  onChange={(e) => setRegForm({ ...regForm, useTrial: e.target.checked })}
                />
                <span>
                  Start with {settings?.intro_free_access_days || selectedPlan.trial_days || 14}-day free trial (₹0 today)
                </span>
              </label>
            )}

            <Button onClick={handleConfirmJoin} disabled={submitting} className="w-full">
              {submitting
                ? "Processing..."
                : regForm.useTrial && selectedPlan?.trial_eligible
                ? "Activate Free Trial"
                : "Proceed to Razorpay Payment"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
