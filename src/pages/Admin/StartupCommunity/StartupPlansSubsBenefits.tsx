import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar, Gift, Plus, Settings2, Sparkles, Tag, Trash2 } from "lucide-react";
import {
  DISCOUNT_SERVICE_CATEGORIES,
  fetchExistingOffersAndCoupons,
  recordStartupAuditLog,
  SERVICE_CATEGORY_OPTIONS,
  type ExistingOfferCouponItem,
  type StartupCommunityActivity,
  type StartupCommunitySettings,
  type StartupDiscountRule,
  type StartupMember,
  type StartupMemberBenefit,
  type StartupMembershipPlan,
  type StartupOrganisation,
  type StartupSubscription,
} from "@/lib/startupCommunity";

interface Props {
  tab: "plans" | "subscriptions" | "benefits" | "activities" | "settings";
  plans: StartupMembershipPlan[];
  subscriptions: StartupSubscription[];
  benefits: StartupMemberBenefit[];
  discountRules: StartupDiscountRule[];
  activities: StartupCommunityActivity[];
  settings: StartupCommunitySettings | null;
  members: StartupMember[];
  organisations: StartupOrganisation[];
  onRefresh: () => Promise<void>;
}

const PRIVILEGE_TYPES = [
  "Dedicated booking assistance",
  "Priority booking support",
  "Exclusive event invitations",
  "Corporate travel coordination",
  "Custom itinerary assistance",
];

export function StartupPlansSubsBenefits({
  tab,
  plans,
  subscriptions,
  benefits,
  discountRules,
  activities,
  settings,
  members,
  organisations,
  onRefresh,
}: Props) {
  const { user } = useAuth();
  const [saving, setSaving] = useState(false);

  // Plan Modal
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<StartupMembershipPlan | null>(null);
  const [planServiceDiscounts, setPlanServiceDiscounts] = useState<
    Record<string, { discount_value: number; max_discount_amount: string; is_active: boolean }>
  >({});
  const [planForm, setPlanForm] = useState({
    name: "",
    code: "",
    description: "",
    eligibility: "",
    min_team_size: 1,
    max_team_size: "",
    monthly_price: "",
    annual_price: 999,
    employee_limit: "",
    duration_days: 365,
    trial_eligible: true,
    trial_days: 14,
    included_benefits: "",
    status: "active" as "active" | "inactive" | "archived",
  });

  // Subscription Modal
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [subForm, setSubForm] = useState({
    user_id: "",
    organisation_id: "none",
    plan_id: "",
    billing_cycle: "annual" as "monthly" | "annual" | "trial",
    status: "active" as StartupSubscription["status"],
    amount: 999,
    razorpay_payment_id: "",
    payment_status: "paid" as StartupSubscription["payment_status"],
    notes: "",
  });

  // Benefits & Existing Coupons/Offers
  const [existingOffers, setExistingOffers] = useState<ExistingOfferCouponItem[]>([]);
  const [benefitModalOpen, setBenefitModalOpen] = useState(false);
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [ruleForm, setRuleForm] = useState({
    plan_id: "",
    service_category: "outstation_cabs" as StartupDiscountRule["service_category"],
    discount_type: "percentage" as StartupDiscountRule["discount_type"],
    discount_value: 5,
    max_discount_amount: "250",
    min_booking_amount: 1500,
    usage_limit_per_month: "5",
    applicable_cities: "",
    allow_coupon_stacking: false,
    is_active: true,
  });
  const [benefitForm, setBenefitForm] = useState({
    benefit_kind: "coupon_offer" as "coupon_offer" | "privilege",
    selected_offer_key: "",
    title: "",
    description: "",
    privilege_category: PRIVILEGE_TYPES[0],
    eligible_plan_ids: [] as string[],
    eligible_services: [] as string[],
    eligibility_conditions: "",
    tier_restrictions: "",
    is_active: true,
  });

  // Activities
  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [activityForm, setActivityForm] = useState({
    title: "",
    activity_type: "founder_meetup" as StartupCommunityActivity["activity_type"],
    description: "",
    location: "Bengaluru",
    event_date: "",
    capacity: 50,
    eligible_plan_ids: [] as string[],
    requires_travel_booking: false,
    status: "open" as StartupCommunityActivity["status"],
  });

  // Settings
  const [cfg, setCfg] = useState<StartupCommunitySettings | null>(settings);
  useEffect(() => {
    if (settings) setCfg(settings);
  }, [settings]);

  useEffect(() => {
    if (tab === "benefits") {
      fetchExistingOffersAndCoupons().then(setExistingOffers);
    }
  }, [tab]);

  const handleSavePlan = async () => {
    if (!planForm.name.trim() || !planForm.code.trim()) {
      toast.error("Plan name and code are required");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: planForm.name.trim(),
        code: planForm.code.trim().toUpperCase(),
        description: planForm.description.trim() || null,
        eligibility: planForm.eligibility.trim() || null,
        min_team_size: Number(planForm.min_team_size) || 1,
        max_team_size: planForm.max_team_size ? Number(planForm.max_team_size) : null,
        monthly_price: planForm.monthly_price ? Number(planForm.monthly_price) : null,
        annual_price: Number(planForm.annual_price) || 0,
        employee_limit: planForm.employee_limit ? Number(planForm.employee_limit) : null,
        duration_days: Number(planForm.duration_days) || 365,
        trial_eligible: planForm.trial_eligible,
        trial_days: Number(planForm.trial_days) || 14,
        included_benefits: planForm.included_benefits
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
        status: planForm.status,
        updated_at: new Date().toISOString(),
      };
      let savedPlanId = editingPlan?.id || "";
      if (editingPlan) {
        const { error } = await (supabase as any)
          .from("startup_membership_plans")
          .update(payload)
          .eq("id", editingPlan.id);
        if (error) throw error;
        toast.success("Membership plan updated");
      } else {
        const { data: created, error } = await (supabase as any)
          .from("startup_membership_plans")
          .insert({ ...payload, display_order: plans.length + 1 })
          .select("id")
          .single();
        if (error) throw error;
        savedPlanId = created?.id || "";
        toast.success("Membership plan created");
      }

      // Persist per-service tier discounts directly from Plan Modal
      if (savedPlanId && Object.keys(planServiceDiscounts).length > 0) {
        const ruleUpserts = Object.entries(planServiceDiscounts).map(([svc, cfg]) => ({
          plan_id: savedPlanId,
          service_category: svc,
          discount_type: "percentage",
          discount_value: Number(cfg.discount_value) || 0,
          max_discount_amount: cfg.max_discount_amount ? Number(cfg.max_discount_amount) : null,
          is_active: cfg.is_active,
          updated_at: new Date().toISOString(),
        }));
        await (supabase as any)
          .from("startup_discount_rules")
          .upsert(ruleUpserts, { onConflict: "plan_id,service_category" });
      }
      setPlanModalOpen(false);
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save plan");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateSubscription = async () => {
    if (!subForm.plan_id || !subForm.user_id) {
      toast.error("Select a member and a membership plan");
      return;
    }
    setSaving(true);
    try {
      const plan = plans.find((p) => p.id === subForm.plan_id);
      const now = new Date();
      const days =
        subForm.billing_cycle === "trial"
          ? plan?.trial_days || 14
          : subForm.billing_cycle === "monthly"
          ? 30
          : 365;
      const expiresAt = new Date(now.getTime() + days * 86400_000).toISOString();
      const member = members.find((m) => m.user_id === subForm.user_id);

      const { data, error } = await (supabase as any)
        .from("startup_subscriptions")
        .insert({
          member_id: member?.id || null,
          organisation_id: subForm.organisation_id === "none" ? null : subForm.organisation_id,
          user_id: subForm.user_id,
          plan_id: subForm.plan_id,
          billing_cycle: subForm.billing_cycle,
          status: subForm.status,
          amount: Number(subForm.amount) || 0,
          razorpay_payment_id: subForm.razorpay_payment_id.trim() || null,
          payment_status: subForm.payment_status,
          starts_at: now.toISOString(),
          renewal_date: expiresAt,
          expires_at: expiresAt,
          trial_ends_at: subForm.billing_cycle === "trial" ? expiresAt : null,
          notes: subForm.notes.trim() || null,
        })
        .select()
        .single();
      if (error) throw error;

      if (member) {
        await (supabase as any)
          .from("startup_members")
          .update({
            plan_id: subForm.plan_id,
            membership_tier: plan?.name || null,
            membership_status: subForm.status === "trial" ? "trial" : "active",
            updated_at: now.toISOString(),
          })
          .eq("id", member.id);
      }

      await recordStartupAuditLog("subscription", data?.id || null, "created", user?.id || null);
      toast.success("Subscription saved");
      setSubModalOpen(false);
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save subscription");
    } finally {
      setSaving(false);
    }
  };

  const handleSubscriptionAction = async (
    sub: StartupSubscription,
    nextStatus: StartupSubscription["status"],
    newPlanId?: string
  ) => {
    try {
      const patch: any = { status: nextStatus, updated_at: new Date().toISOString() };
      if (nextStatus === "cancelled") patch.cancelled_at = new Date().toISOString();
      if (newPlanId) patch.plan_id = newPlanId;
      const { error } = await (supabase as any)
        .from("startup_subscriptions")
        .update(patch)
        .eq("id", sub.id);
      if (error) throw error;
      await recordStartupAuditLog("subscription", sub.id, `status_${nextStatus}`, user?.id || null);
      toast.success("Subscription updated");
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update subscription");
    }
  };

  const handleSaveBenefit = async () => {
    if (benefitForm.benefit_kind === "coupon_offer" && !benefitForm.selected_offer_key) {
      toast.error("Select an existing offer or coupon to map");
      return;
    }
    setSaving(true);
    try {
      let source_table: any = null;
      let source_coupon_id: string | null = null;
      let title = benefitForm.title.trim();

      if (benefitForm.benefit_kind === "coupon_offer") {
        const [tbl, id] = benefitForm.selected_offer_key.split("::");
        source_table = tbl;
        source_coupon_id = id;
        const matched = existingOffers.find((o) => o.source_table === tbl && o.id === id);
        if (!title) title = matched ? `${matched.code} (${matched.discountLabel})` : "Mapped Coupon";
      } else if (!title) {
        title = benefitForm.privilege_category;
      }

      const { error } = await (supabase as any).from("startup_member_benefits").insert({
        benefit_kind: benefitForm.benefit_kind,
        source_table,
        source_coupon_id,
        title,
        description: benefitForm.description.trim() || null,
        privilege_category:
          benefitForm.benefit_kind === "privilege" ? benefitForm.privilege_category : null,
        eligible_plan_ids: benefitForm.eligible_plan_ids,
        eligible_services: benefitForm.eligible_services,
        eligibility_conditions: benefitForm.eligibility_conditions.trim() || null,
        tier_restrictions: benefitForm.tier_restrictions.trim() || null,
        is_active: benefitForm.is_active,
      });
      if (error) throw error;
      toast.success("Member benefit mapped");
      setBenefitModalOpen(false);
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save benefit");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleBenefit = async (b: StartupMemberBenefit) => {
    await (supabase as any)
      .from("startup_member_benefits")
      .update({ is_active: !b.is_active, updated_at: new Date().toISOString() })
      .eq("id", b.id);
    await onRefresh();
  };

  const handleDeleteBenefit = async (id: string) => {
    await (supabase as any).from("startup_member_benefits").delete().eq("id", id);
    toast.success("Benefit mapping removed");
    await onRefresh();
  };

  const handleCreateActivity = async () => {
    if (!activityForm.title.trim()) {
      toast.error("Activity title is required");
      return;
    }
    setSaving(true);
    try {
      const { error } = await (supabase as any).from("startup_community_activities").insert({
        title: activityForm.title.trim(),
        activity_type: activityForm.activity_type,
        description: activityForm.description.trim() || null,
        location: activityForm.location.trim() || null,
        event_date: activityForm.event_date ? new Date(activityForm.event_date).toISOString() : null,
        capacity: Number(activityForm.capacity) || 50,
        eligible_plan_ids: activityForm.eligible_plan_ids,
        requires_travel_booking: activityForm.requires_travel_booking,
        status: activityForm.status,
      });
      if (error) throw error;
      toast.success("Community activity created");
      setActivityModalOpen(false);
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to create activity");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRule = async () => {
    if (!ruleForm.plan_id) {
      toast.error("Select a membership plan");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        plan_id: ruleForm.plan_id,
        service_category: ruleForm.service_category,
        discount_type: ruleForm.discount_type,
        discount_value: Number(ruleForm.discount_value) || 0,
        max_discount_amount: ruleForm.max_discount_amount ? Number(ruleForm.max_discount_amount) : null,
        min_booking_amount: Number(ruleForm.min_booking_amount) || 0,
        usage_limit_per_month: ruleForm.usage_limit_per_month ? Number(ruleForm.usage_limit_per_month) : null,
        applicable_cities: ruleForm.applicable_cities
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        allow_coupon_stacking: ruleForm.allow_coupon_stacking,
        is_active: ruleForm.is_active,
        updated_at: new Date().toISOString(),
      };
      if (editingRuleId) {
        const { error } = await (supabase as any)
          .from("startup_discount_rules")
          .update(payload)
          .eq("id", editingRuleId);
        if (error) throw error;
      } else {
        const { error } = await (supabase as any)
          .from("startup_discount_rules")
          .upsert(payload, { onConflict: "plan_id,service_category" });
        if (error) throw error;
      }
      toast.success("Discount rule saved");
      setRuleModalOpen(false);
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save discount rule");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async () => {
    if (!cfg) return;
    setSaving(true);
    try {
      const { error } = await (supabase as any)
        .from("startup_community_settings")
        .update({
          intro_free_access_days: Number(cfg.intro_free_access_days) || 90,
          intro_pass_discount_ceiling: Number(cfg.intro_pass_discount_ceiling ?? 250),
          intro_pass_eligibility: cfg.intro_pass_eligibility || "all_registrants",
          growth_default_employee_limit: Number(cfg.growth_default_employee_limit ?? 25),
          trial_enabled: cfg.trial_enabled,
          default_plan_id: cfg.default_plan_id || null,
          require_verification_for_benefits: cfg.require_verification_for_benefits,
          allow_individual_founder_without_incorporation:
            cfg.allow_individual_founder_without_incorporation,
          enforce_team_size_limits: cfg.enforce_team_size_limits,
          renewal_reminder_days: Number(cfg.renewal_reminder_days) || 7,
          membership_policies: cfg.membership_policies,
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1);
      if (error) throw error;
      await recordStartupAuditLog("settings", null, "updated_config", user?.id || null);
      toast.success("Startup Community configuration saved");
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  // ==================== D. MEMBERSHIP PLANS ====================
  if (tab === "plans") {
    return (
      <div className="space-y-4">
        <div className="flex justify-between items-center">
          <p className="text-sm text-muted-foreground">
            Configure Startup Community tiers and pricing without code changes.
          </p>
          <Button
            onClick={() => {
              setEditingPlan(null);
              setPlanForm({
                name: "",
                code: "",
                description: "",
                eligibility: "",
                min_team_size: 1,
                max_team_size: "",
                monthly_price: "",
                annual_price: 999,
                employee_limit: "",
                duration_days: 365,
                trial_eligible: true,
                trial_days: 90,
                included_benefits: "",
                status: "active",
              });
              const initDisc: Record<string, { discount_value: number; max_discount_amount: string; is_active: boolean }> = {};
              DISCOUNT_SERVICE_CATEGORIES.forEach((sc) => {
                initDisc[sc.id] = { discount_value: 5, max_discount_amount: "250", is_active: true };
              });
              setPlanServiceDiscounts(initDisc);
              setPlanModalOpen(true);
            }}
            className="gap-1.5"
          >
            <Plus className="h-4 w-4" /> Create Plan
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {plans.map((p) => (
            <Card key={p.id} className="flex flex-col">
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">{p.name}</CardTitle>
                    <p className="text-[11px] font-mono text-muted-foreground mt-0.5">{p.code}</p>
                  </div>
                  <Badge variant={p.status === "active" ? "default" : "secondary"} className="capitalize">
                    {p.status}
                  </Badge>
                </div>
                <CardDescription className="text-xs">{p.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs flex-1 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-baseline gap-3">
                    {p.monthly_price != null && (
                      <span className="text-lg font-bold">₹{Number(p.monthly_price).toLocaleString("en-IN")}/mo</span>
                    )}
                    <span className="text-lg font-bold text-emerald-900 dark:text-primary">
                      ₹{Number(p.annual_price).toLocaleString("en-IN")}/yr
                    </span>
                  </div>
                  <p className="text-muted-foreground">
                    Team: {p.min_team_size}–{p.max_team_size ?? "∞"} · Limit: {p.employee_limit ?? "Unlimited"}
                  </p>
                  {/* Tier Service Discounts */}
                  <div className="rounded-lg border border-border bg-muted/30 p-2.5 space-y-1">
                    <p className="text-[11px] font-semibold text-foreground">Tier Service Discounts</p>
                    {discountRules.filter((r) => r.plan_id === p.id && r.is_active).length > 0 ? (
                      discountRules
                        .filter((r) => r.plan_id === p.id && r.is_active)
                        .map((r) => (
                          <div key={r.id} className="flex justify-between text-[11px]">
                            <span className="capitalize text-muted-foreground">
                              {r.service_category.replace(/_/g, " ")}
                            </span>
                            <span className="font-semibold text-emerald-900 dark:text-primary">
                              {r.discount_type === "percentage" ? `${r.discount_value}%` : `₹${r.discount_value}`}
                              {r.max_discount_amount ? ` (cap ₹${r.max_discount_amount})` : ""}
                            </span>
                          </div>
                        ))
                    ) : (
                      <p className="text-[11px] text-muted-foreground">No service discounts configured yet — click Edit Plan to add.</p>
                    )}
                  </div>
                  <ul className="space-y-1 text-muted-foreground">
                    {(p.included_benefits || []).map((b, i) => (
                      <li key={i}>• {b}</li>
                    ))}
                  </ul>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full mt-3"
                  onClick={() => {
                    setEditingPlan(p);
                    setPlanForm({
                      name: p.name,
                      code: p.code,
                      description: p.description || "",
                      eligibility: p.eligibility || "",
                      min_team_size: p.min_team_size,
                      max_team_size: p.max_team_size != null ? String(p.max_team_size) : "",
                      monthly_price: p.monthly_price != null ? String(p.monthly_price) : "",
                      annual_price: Number(p.annual_price),
                      employee_limit: p.employee_limit != null ? String(p.employee_limit) : "",
                      duration_days: p.duration_days,
                      trial_eligible: p.trial_eligible,
                      trial_days: p.trial_days,
                      included_benefits: (p.included_benefits || []).join("\n"),
                      status: p.status,
                    });
                    const editDisc: Record<string, { discount_value: number; max_discount_amount: string; is_active: boolean }> = {};
                    DISCOUNT_SERVICE_CATEGORIES.forEach((sc) => {
                      const match = discountRules.find((r) => r.plan_id === p.id && r.service_category === sc.id);
                      editDisc[sc.id] = {
                        discount_value: match ? Number(match.discount_value) : 0,
                        max_discount_amount: match?.max_discount_amount != null ? String(match.max_discount_amount) : "",
                        is_active: match ? match.is_active : false,
                      };
                    });
                    setPlanServiceDiscounts(editDisc);
                    setPlanModalOpen(true);
                  }}
                >
                  Edit Plan & Discounts
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>

        <Dialog open={planModalOpen} onOpenChange={setPlanModalOpen}>
          <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingPlan ? "Edit Membership Plan" : "Create Membership Plan"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Plan Name *</Label><Input value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} /></div>
                <div><Label>Code *</Label><Input value={planForm.code} onChange={(e) => setPlanForm({ ...planForm, code: e.target.value })} /></div>
              </div>
              <div><Label>Description</Label><Input value={planForm.description} onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })} /></div>
              <div><Label>Eligibility</Label><Input value={planForm.eligibility} onChange={(e) => setPlanForm({ ...planForm, eligibility: e.target.value })} /></div>
              <div className="grid grid-cols-3 gap-2">
                <div><Label>Min Team</Label><Input type="number" value={planForm.min_team_size} onChange={(e) => setPlanForm({ ...planForm, min_team_size: Number(e.target.value) })} /></div>
                <div><Label>Max Team</Label><Input type="number" placeholder="∞" value={planForm.max_team_size} onChange={(e) => setPlanForm({ ...planForm, max_team_size: e.target.value })} /></div>
                <div><Label>Emp Limit</Label><Input type="number" placeholder="∞" value={planForm.employee_limit} onChange={(e) => setPlanForm({ ...planForm, employee_limit: e.target.value })} /></div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div><Label>Monthly (₹)</Label><Input type="number" placeholder="Optional" value={planForm.monthly_price} onChange={(e) => setPlanForm({ ...planForm, monthly_price: e.target.value })} /></div>
                <div><Label>Annual (₹)</Label><Input type="number" value={planForm.annual_price} onChange={(e) => setPlanForm({ ...planForm, annual_price: Number(e.target.value) })} /></div>
                <div><Label>Trial Days</Label><Input type="number" value={planForm.trial_days} onChange={(e) => setPlanForm({ ...planForm, trial_days: Number(e.target.value) })} /></div>
              </div>
              <div>
                <Label>Service Discounts for This Tier</Label>
                <div className="mt-1.5 space-y-2 border rounded-lg p-2.5 bg-muted/20">
                  {DISCOUNT_SERVICE_CATEGORIES.map((sc) => {
                    const row = planServiceDiscounts[sc.id] || { discount_value: 0, max_discount_amount: "", is_active: false };
                    return (
                      <div key={sc.id} className="grid grid-cols-12 gap-2 items-center text-xs">
                        <div className="col-span-5 flex items-center gap-1.5">
                          <Switch
                            checked={row.is_active}
                            onCheckedChange={(v) =>
                              setPlanServiceDiscounts((prev) => ({
                                ...prev,
                                [sc.id]: { ...row, is_active: v },
                              }))
                            }
                          />
                          <span className="truncate">{sc.label}</span>
                        </div>
                        <div className="col-span-3">
                          <Input
                            type="number"
                            className="h-7 text-xs"
                            placeholder="%"
                            value={row.discount_value}
                            onChange={(e) =>
                              setPlanServiceDiscounts((prev) => ({
                                ...prev,
                                [sc.id]: { ...row, discount_value: Number(e.target.value) },
                              }))
                            }
                          />
                        </div>
                        <div className="col-span-4">
                          <Input
                            type="number"
                            className="h-7 text-xs"
                            placeholder="Cap ₹"
                            value={row.max_discount_amount}
                            onChange={(e) =>
                              setPlanServiceDiscounts((prev) => ({
                                ...prev,
                                [sc.id]: { ...row, max_discount_amount: e.target.value },
                              }))
                            }
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div>
                <Label>Included Benefits (one per line)</Label>
                <Textarea rows={3} value={planForm.included_benefits} onChange={(e) => setPlanForm({ ...planForm, included_benefits: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Plan Status</Label>
                  <Select value={planForm.status} onValueChange={(v: any) => setPlanForm({ ...planForm, status: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                      <SelectItem value="archived">Archived</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center justify-between pt-5">
                  <Label>Trial Eligible</Label>
                  <Switch checked={planForm.trial_eligible} onCheckedChange={(v) => setPlanForm({ ...planForm, trial_eligible: v })} />
                </div>
              </div>
              <Button onClick={handleSavePlan} disabled={saving} className="w-full">
                {saving ? "Saving..." : "Save Plan"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // ==================== E. SUBSCRIPTIONS ====================
  if (tab === "subscriptions") {
    return (
      <div className="space-y-4">
        <div className="flex justify-between items-center">
          <p className="text-sm text-muted-foreground">
            Manage Startup Community subscriptions using existing Razorpay payment references.
          </p>
          <Button
            onClick={() => {
              setSubForm({
                user_id: members[0]?.user_id || "",
                organisation_id: "none",
                plan_id: plans[0]?.id || "",
                billing_cycle: "annual",
                status: "active",
                amount: plans[0]?.annual_price || 999,
                razorpay_payment_id: "",
                payment_status: "paid",
                notes: "",
              });
              setSubModalOpen(true);
            }}
            className="gap-1.5"
          >
            <Plus className="h-4 w-4" /> Assign Subscription
          </Button>
        </div>

        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Subscriber</TableHead>
                  <TableHead>Plan & Cycle</TableHead>
                  <TableHead>Amount & Razorpay Ref</TableHead>
                  <TableHead>Validity / Expiry</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {subscriptions.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>
                      <p className="font-semibold text-sm">{s.profile?.full_name || s.organisation?.name || s.user_id?.slice(0, 8)}</p>
                      <p className="text-xs text-muted-foreground">{s.organisation?.name || "Individual"}</p>
                    </TableCell>
                    <TableCell className="text-xs">
                      <p className="font-medium">{s.plan?.name || "Plan"}</p>
                      <p className="capitalize text-muted-foreground">{s.billing_cycle}</p>
                    </TableCell>
                    <TableCell className="text-xs">
                      <p className="font-semibold">₹{Number(s.amount || 0).toLocaleString("en-IN")} ({s.payment_status})</p>
                      <p className="font-mono text-[10px] text-muted-foreground">{s.razorpay_payment_id || "—"}</p>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {s.expires_at ? new Date(s.expires_at).toLocaleDateString("en-IN") : "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize text-[11px]">{s.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right space-x-1 whitespace-nowrap">
                      {s.status !== "active" && (
                        <Button size="sm" variant="outline" onClick={() => handleSubscriptionAction(s, "active")}>
                          Activate
                        </Button>
                      )}
                      {s.status === "active" && (
                        <Button size="sm" variant="ghost" onClick={() => handleSubscriptionAction(s, "grace")}>
                          Grace
                        </Button>
                      )}
                      {s.status !== "cancelled" && (
                        <Button size="sm" variant="ghost" className="text-destructive" onClick={() => handleSubscriptionAction(s, "cancelled")}>
                          Cancel
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {subscriptions.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      No subscriptions created yet.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Dialog open={subModalOpen} onOpenChange={setSubModalOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>Assign / Record Subscription</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Member</Label>
                <Select value={subForm.user_id || "none"} onValueChange={(v) => setSubForm({ ...subForm, user_id: v === "none" ? "" : v })}>
                  <SelectTrigger><SelectValue placeholder="Select member" /></SelectTrigger>
                  <SelectContent className="z-[100]">
                    <SelectItem value="none">Select a member...</SelectItem>
                    {members.map((m) => (
                      <SelectItem key={m.user_id} value={m.user_id}>{m.profile?.full_name || m.user_id.slice(0, 8)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Plan</Label>
                  <Select value={subForm.plan_id} onValueChange={(v) => {
                    const p = plans.find((x) => x.id === v);
                    setSubForm({ ...subForm, plan_id: v, amount: p?.annual_price || 0 });
                  }}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {plans.map((p) => (<SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Billing Cycle</Label>
                  <Select value={subForm.billing_cycle} onValueChange={(v: any) => setSubForm({ ...subForm, billing_cycle: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="annual">Annual</SelectItem>
                      <SelectItem value="monthly">Monthly</SelectItem>
                      <SelectItem value="trial">Free Trial</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Amount (₹)</Label><Input type="number" value={subForm.amount} onChange={(e) => setSubForm({ ...subForm, amount: Number(e.target.value) })} /></div>
                <div><Label>Razorpay Payment ID</Label><Input value={subForm.razorpay_payment_id} onChange={(e) => setSubForm({ ...subForm, razorpay_payment_id: e.target.value })} placeholder="pay_..." /></div>
              </div>
              <Button onClick={handleCreateSubscription} disabled={saving} className="w-full">
                {saving ? "Saving..." : "Save Subscription"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // ==================== G. MEMBER BENEFITS & DISCOUNT RULES ====================
  if (tab === "benefits") {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row justify-between gap-2 items-start sm:items-center">
          <p className="text-sm text-muted-foreground">
            Configure tier-based discount rules per service and map existing Xplorwing Offers/Coupons or privileges.
          </p>
          <div className="flex gap-2 shrink-0">
            <Button
              variant="outline"
              onClick={() => {
                setEditingRuleId(null);
                setRuleForm({
                  plan_id: plans[0]?.id || "",
                  service_category: "outstation_cabs",
                  discount_type: "percentage",
                  discount_value: 5,
                  max_discount_amount: "250",
                  min_booking_amount: 1500,
                  usage_limit_per_month: "5",
                  applicable_cities: "",
                  allow_coupon_stacking: false,
                  is_active: true,
                });
                setRuleModalOpen(true);
              }}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" /> Add Discount Rule
            </Button>
            <Button onClick={() => setBenefitModalOpen(true)} className="gap-1.5">
              <Plus className="h-4 w-4" /> Map Offer / Privilege
            </Button>
          </div>
        </div>

        {/* Discount Rules Engine Matrix */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Tier Discount Rules Matrix</CardTitle>
            <CardDescription className="text-xs">
              Configurable caps, minimum booking amounts, monthly limits, and stacking rules enforced server-side.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Plan</TableHead>
                  <TableHead>Service</TableHead>
                  <TableHead>Discount</TableHead>
                  <TableHead>Max Cap / Min Booking</TableHead>
                  <TableHead>Monthly Limit</TableHead>
                  <TableHead>Stacking</TableHead>
                  <TableHead>Active</TableHead>
                  <TableHead className="text-right">Edit</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {discountRules.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-semibold text-xs">{r.plan?.name || "Plan"}</TableCell>
                    <TableCell className="text-xs capitalize">{r.service_category.replace(/_/g, " ")}</TableCell>
                    <TableCell className="text-xs font-semibold text-emerald-900 dark:text-primary">
                      {r.discount_type === "percentage" ? `${r.discount_value}%` : `₹${r.discount_value}`}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      Cap: {r.max_discount_amount ? `₹${r.max_discount_amount}` : "None"} · Min: ₹{r.min_booking_amount}
                    </TableCell>
                    <TableCell className="text-xs">{r.usage_limit_per_month ?? "Unlimited"}</TableCell>
                    <TableCell className="text-xs">{r.allow_coupon_stacking ? "Allowed" : "No"}</TableCell>
                    <TableCell>
                      <Switch
                        checked={r.is_active}
                        onCheckedChange={async () => {
                          await (supabase as any)
                            .from("startup_discount_rules")
                            .update({ is_active: !r.is_active })
                            .eq("id", r.id);
                          await onRefresh();
                        }}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingRuleId(r.id);
                          setRuleForm({
                            plan_id: r.plan_id,
                            service_category: r.service_category,
                            discount_type: r.discount_type,
                            discount_value: r.discount_value,
                            max_discount_amount: r.max_discount_amount != null ? String(r.max_discount_amount) : "",
                            min_booking_amount: r.min_booking_amount,
                            usage_limit_per_month: r.usage_limit_per_month != null ? String(r.usage_limit_per_month) : "",
                            applicable_cities: (r.applicable_cities || []).join(", "),
                            allow_coupon_stacking: r.allow_coupon_stacking,
                            is_active: r.is_active,
                          });
                          setRuleModalOpen(true);
                        }}
                      >
                        Edit
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {discountRules.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-6 text-muted-foreground">
                      No discount rules configured yet.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Dialog open={ruleModalOpen} onOpenChange={setRuleModalOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>{editingRuleId ? "Edit Discount Rule" : "Add Tier Discount Rule"}</DialogTitle></DialogHeader>
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Membership Plan</Label>
                  <Select value={ruleForm.plan_id} onValueChange={(v) => setRuleForm({ ...ruleForm, plan_id: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {plans.map((p) => (<SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Service Category</Label>
                  <Select value={ruleForm.service_category} onValueChange={(v: any) => setRuleForm({ ...ruleForm, service_category: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {DISCOUNT_SERVICE_CATEGORIES.map((c) => (<SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <Label>Discount Type</Label>
                  <Select value={ruleForm.discount_type} onValueChange={(v: any) => setRuleForm({ ...ruleForm, discount_type: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="percentage">Percentage (%)</SelectItem>
                      <SelectItem value="fixed_amount">Fixed (₹)</SelectItem>
                      <SelectItem value="fixed_member_fare">Fixed Fare (₹)</SelectItem>
                      <SelectItem value="wing_credits_cashback">Wing Credits</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div><Label>Value</Label><Input type="number" value={ruleForm.discount_value} onChange={(e) => setRuleForm({ ...ruleForm, discount_value: Number(e.target.value) })} /></div>
                <div><Label>Max Cap (₹)</Label><Input type="number" placeholder="Optional" value={ruleForm.max_discount_amount} onChange={(e) => setRuleForm({ ...ruleForm, max_discount_amount: e.target.value })} /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Min Booking (₹)</Label><Input type="number" value={ruleForm.min_booking_amount} onChange={(e) => setRuleForm({ ...ruleForm, min_booking_amount: Number(e.target.value) })} /></div>
                <div><Label>Monthly Usage Limit</Label><Input type="number" placeholder="Unlimited" value={ruleForm.usage_limit_per_month} onChange={(e) => setRuleForm({ ...ruleForm, usage_limit_per_month: e.target.value })} /></div>
              </div>
              <div><Label>Applicable Cities (comma-separated, blank = all)</Label><Input value={ruleForm.applicable_cities} onChange={(e) => setRuleForm({ ...ruleForm, applicable_cities: e.target.value })} placeholder="Bengaluru, Hyderabad" /></div>
              <div className="flex items-center justify-between">
                <Label>Allow Coupon Stacking</Label>
                <Switch checked={ruleForm.allow_coupon_stacking} onCheckedChange={(v) => setRuleForm({ ...ruleForm, allow_coupon_stacking: v })} />
              </div>
              <Button onClick={handleSaveRule} disabled={saving} className="w-full">
                {saving ? "Saving..." : "Save Discount Rule"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Benefit / Mapped Offer</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Eligible Plans</TableHead>
                  <TableHead>Service Categories</TableHead>
                  <TableHead>Active</TableHead>
                  <TableHead className="text-right">Remove</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {benefits.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell>
                      <p className="font-semibold text-sm flex items-center gap-1.5">
                        {b.benefit_kind === "coupon_offer" ? <Tag className="h-3.5 w-3.5 text-emerald-900 dark:text-primary" /> : <Gift className="h-3.5 w-3.5 text-emerald-900 dark:text-primary" />}
                        {b.title}
                      </p>
                      {b.eligibility_conditions && <p className="text-xs text-muted-foreground">{b.eligibility_conditions}</p>}
                    </TableCell>
                    <TableCell className="text-xs capitalize">
                      {b.source_table ? b.source_table.replace("_", " ") : "Privilege"}
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="flex flex-wrap gap-1">
                        {b.eligible_plan_ids.map((pid) => {
                          const p = plans.find((x) => x.id === pid);
                          return <Badge key={pid} variant="secondary" className="text-[10px]">{p?.name || "Plan"}</Badge>;
                        })}
                        {b.eligible_plan_ids.length === 0 && <span className="text-muted-foreground">All Plans</span>}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      {b.eligible_services.length > 0 ? b.eligible_services.join(", ") : "All Services"}
                    </TableCell>
                    <TableCell>
                      <Switch checked={b.is_active} onCheckedChange={() => handleToggleBenefit(b)} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="icon" variant="ghost" className="text-destructive" onClick={() => handleDeleteBenefit(b.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {benefits.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      No benefits mapped yet. Click "Map Benefit / Offer" to link existing Xplorwing coupons or privileges.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Dialog open={benefitModalOpen} onOpenChange={setBenefitModalOpen}>
          <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Map Membership Benefit</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Benefit Type</Label>
                <Select value={benefitForm.benefit_kind} onValueChange={(v: any) => setBenefitForm({ ...benefitForm, benefit_kind: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="coupon_offer">Existing Offer / Coupon (Reused)</SelectItem>
                    <SelectItem value="privilege">Non-Coupon Privilege</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {benefitForm.benefit_kind === "coupon_offer" ? (
                <div>
                  <Label>Select Existing Active Offer / Coupon</Label>
                  <Select value={benefitForm.selected_offer_key} onValueChange={(v) => setBenefitForm({ ...benefitForm, selected_offer_key: v })}>
                    <SelectTrigger><SelectValue placeholder="Choose from host_coupons / public_coupons / coupons" /></SelectTrigger>
                    <SelectContent>
                      {existingOffers.map((o) => (
                        <SelectItem key={`${o.source_table}::${o.id}`} value={`${o.source_table}::${o.id}`}>
                          [{o.source_table}] {o.code} — {o.discountLabel}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <div>
                  <Label>Privilege Type</Label>
                  <Select value={benefitForm.privilege_category} onValueChange={(v) => setBenefitForm({ ...benefitForm, privilege_category: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {PRIVILEGE_TYPES.map((pt) => (<SelectItem key={pt} value={pt}>{pt}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div>
                <Label>Display Title (optional override)</Label>
                <Input value={benefitForm.title} onChange={(e) => setBenefitForm({ ...benefitForm, title: e.target.value })} />
              </div>

              <div>
                <Label>Eligible Membership Plans (leave empty for all)</Label>
                <div className="flex flex-wrap gap-2 mt-1">
                  {plans.map((p) => {
                    const active = benefitForm.eligible_plan_ids.includes(p.id);
                    return (
                      <Button
                        type="button"
                        key={p.id}
                        size="sm"
                        variant={active ? "default" : "outline"}
                        onClick={() =>
                          setBenefitForm((f) => ({
                            ...f,
                            eligible_plan_ids: active
                              ? f.eligible_plan_ids.filter((id) => id !== p.id)
                              : [...f.eligible_plan_ids, p.id],
                          }))
                        }
                      >
                        {p.name}
                      </Button>
                    );
                  })}
                </div>
              </div>

              <div>
                <Label>Eligible Service Categories</Label>
                <div className="flex flex-wrap gap-2 mt-1">
                  {SERVICE_CATEGORY_OPTIONS.map((sc) => {
                    const active = benefitForm.eligible_services.includes(sc.id);
                    return (
                      <Button
                        type="button"
                        key={sc.id}
                        size="sm"
                        variant={active ? "default" : "outline"}
                        onClick={() =>
                          setBenefitForm((f) => ({
                            ...f,
                            eligible_services: active
                              ? f.eligible_services.filter((id) => id !== sc.id)
                              : [...f.eligible_services, sc.id],
                          }))
                        }
                      >
                        {sc.label}
                      </Button>
                    );
                  })}
                </div>
              </div>

              <div>
                <Label>Eligibility Conditions / Tier Restrictions</Label>
                <Input
                  value={benefitForm.eligibility_conditions}
                  onChange={(e) => setBenefitForm({ ...benefitForm, eligibility_conditions: e.target.value })}
                  placeholder="e.g., Valid for verified Startup Team & Growth members"
                />
              </div>

              <Button onClick={handleSaveBenefit} disabled={saving} className="w-full">
                {saving ? "Saving..." : "Save Benefit Mapping"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // ==================== I. COMMUNITY ACTIVITIES ====================
  if (tab === "activities") {
    return (
      <div className="space-y-4">
        <div className="flex justify-between items-center">
          <p className="text-sm text-muted-foreground">
            Manage founder meetups, networking, team outings, and founder travel events.
          </p>
          <Button onClick={() => setActivityModalOpen(true)} className="gap-1.5">
            <Plus className="h-4 w-4" /> Create Activity
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {activities.map((a) => (
            <Card key={a.id}>
              <CardHeader>
                <div className="flex justify-between items-start gap-2">
                  <CardTitle className="text-base">{a.title}</CardTitle>
                  <Badge variant="outline" className="capitalize text-[10px]">{a.status}</Badge>
                </div>
                <CardDescription className="text-xs capitalize">
                  {a.activity_type.replace(/_/g, " ")} · {a.location || "Bengaluru"}
                </CardDescription>
              </CardHeader>
              <CardContent className="text-xs space-y-2">
                <p className="text-muted-foreground">{a.description || "Community gathering"}</p>
                <p className="flex items-center gap-1.5 font-medium">
                  <Calendar className="h-3.5 w-3.5 text-emerald-900 dark:text-primary" />
                  {a.event_date ? new Date(a.event_date).toLocaleString("en-IN") : "Date TBA"}
                </p>
                {a.requires_travel_booking && (
                  <Badge variant="secondary" className="text-[10px]">
                    Uses Xplorwing Travel Booking
                  </Badge>
                )}
                <div className="pt-2 flex items-center gap-2">
                  <Select
                    value={a.status}
                    onValueChange={async (v) => {
                      await (supabase as any)
                        .from("startup_community_activities")
                        .update({ status: v, updated_at: new Date().toISOString() })
                        .eq("id", a.id);
                      toast.success("Activity status updated");
                      await onRefresh();
                    }}
                  >
                    <SelectTrigger className="h-7 text-[11px] w-32"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="upcoming">Upcoming</SelectItem>
                      <SelectItem value="open">Open</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                      <SelectItem value="cancelled">Cancelled</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>
          ))}
          {activities.length === 0 && (
            <Card className="col-span-full">
              <CardContent className="p-8 text-center text-sm text-muted-foreground">
                No community activities scheduled yet.
              </CardContent>
            </Card>
          )}
        </div>

        <Dialog open={activityModalOpen} onOpenChange={setActivityModalOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>Create Community Activity</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label>Title *</Label><Input value={activityForm.title} onChange={(e) => setActivityForm({ ...activityForm, title: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Activity Type</Label>
                  <Select value={activityForm.activity_type} onValueChange={(v: any) => setActivityForm({ ...activityForm, activity_type: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="founder_meetup">Founder Meetup</SelectItem>
                      <SelectItem value="networking">Startup Networking</SelectItem>
                      <SelectItem value="community_gathering">Community Gathering</SelectItem>
                      <SelectItem value="team_outing">Team Outing</SelectItem>
                      <SelectItem value="founder_travel">Founder Travel Event</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div><Label>Location</Label><Input value={activityForm.location} onChange={(e) => setActivityForm({ ...activityForm, location: e.target.value })} /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Event Date & Time</Label><Input type="datetime-local" value={activityForm.event_date} onChange={(e) => setActivityForm({ ...activityForm, event_date: e.target.value })} /></div>
                <div><Label>Capacity</Label><Input type="number" value={activityForm.capacity} onChange={(e) => setActivityForm({ ...activityForm, capacity: Number(e.target.value) })} /></div>
              </div>
              <div><Label>Description</Label><Textarea rows={2} value={activityForm.description} onChange={(e) => setActivityForm({ ...activityForm, description: e.target.value })} /></div>
              <div className="flex items-center justify-between">
                <Label>Requires Xplorwing Travel Booking</Label>
                <Switch checked={activityForm.requires_travel_booking} onCheckedChange={(v) => setActivityForm({ ...activityForm, requires_travel_booking: v })} />
              </div>
              <Button onClick={handleCreateActivity} disabled={saving} className="w-full">
                {saving ? "Creating..." : "Create Activity"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // ==================== K. CONFIGURATION ====================
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Settings2 className="h-4 w-4 text-emerald-900 dark:text-primary" /> Startup Community Configuration
        </CardTitle>
        <CardDescription>
          Manage introductory free trial duration, verification rules, team size limits, and renewal reminders.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 max-w-2xl">
        {cfg && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <Label>90-Day Access Pass (Days)</Label>
                <Input
                  type="number"
                  value={cfg.intro_free_access_days}
                  onChange={(e) => setCfg({ ...cfg, intro_free_access_days: Number(e.target.value) })}
                />
              </div>
              <div>
                <Label>Intro Pass Discount Ceiling (₹)</Label>
                <Input
                  type="number"
                  value={cfg.intro_pass_discount_ceiling ?? 250}
                  onChange={(e) => setCfg({ ...cfg, intro_pass_discount_ceiling: Number(e.target.value) })}
                />
              </div>
              <div>
                <Label>Intro Pass Eligibility</Label>
                <Select
                  value={cfg.intro_pass_eligibility || "all_registrants"}
                  onValueChange={(v: any) => setCfg({ ...cfg, intro_pass_eligibility: v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all_registrants">All Registrants</SelectItem>
                    <SelectItem value="founder_tier_only">Founder Tier Only</SelectItem>
                    <SelectItem value="first_100_startups">First 100 Startups</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <Label>Growth Plan Employee Limit</Label>
                <Input
                  type="number"
                  value={cfg.growth_default_employee_limit ?? 25}
                  onChange={(e) => setCfg({ ...cfg, growth_default_employee_limit: Number(e.target.value) })}
                />
              </div>
              <div>
                <Label>Renewal Reminder (Days)</Label>
                <Input
                  type="number"
                  value={cfg.renewal_reminder_days}
                  onChange={(e) => setCfg({ ...cfg, renewal_reminder_days: Number(e.target.value) })}
                />
              </div>
              <div>
                <Label>Default Onboarding Plan</Label>
                <Select
                  value={cfg.default_plan_id || "none"}
                  onValueChange={(v) => setCfg({ ...cfg, default_plan_id: v === "none" ? null : v })}
                >
                  <SelectTrigger><SelectValue placeholder="Select default plan" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {plans.map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between border rounded-xl p-3">
                <div>
                  <p className="text-sm font-medium">Enable Free Trial Eligibility</p>
                  <p className="text-xs text-muted-foreground">Allow new founders & startups to start with an introductory trial</p>
                </div>
                <Switch checked={cfg.trial_enabled} onCheckedChange={(v) => setCfg({ ...cfg, trial_enabled: v })} />
              </div>
              <div className="flex items-center justify-between border rounded-xl p-3">
                <div>
                  <p className="text-sm font-medium">Allow Individual Founders Without Incorporation</p>
                  <p className="text-xs text-muted-foreground">Verify solo founders via LinkedIn/product link without CIN/GST</p>
                </div>
                <Switch
                  checked={cfg.allow_individual_founder_without_incorporation}
                  onCheckedChange={(v) => setCfg({ ...cfg, allow_individual_founder_without_incorporation: v })}
                />
              </div>
              <div className="flex items-center justify-between border rounded-xl p-3">
                <div>
                  <p className="text-sm font-medium">Enforce Team Size Limits per Plan</p>
                  <p className="text-xs text-muted-foreground">Prevent adding employees beyond plan employee_limit</p>
                </div>
                <Switch checked={cfg.enforce_team_size_limits} onCheckedChange={(v) => setCfg({ ...cfg, enforce_team_size_limits: v })} />
              </div>
              <div className="flex items-center justify-between border rounded-xl p-3">
                <div>
                  <p className="text-sm font-medium">Require Verification Before Accessing Benefits</p>
                  <p className="text-xs text-muted-foreground">Only approved members can unlock mapped Startup offers</p>
                </div>
                <Switch
                  checked={cfg.require_verification_for_benefits}
                  onCheckedChange={(v) => setCfg({ ...cfg, require_verification_for_benefits: v })}
                />
              </div>
            </div>

            <div>
              <Label>Membership Policies & Guidelines</Label>
              <Textarea
                rows={4}
                value={cfg.membership_policies || ""}
                onChange={(e) => setCfg({ ...cfg, membership_policies: e.target.value })}
              />
            </div>

            <Button onClick={handleSaveSettings} disabled={saving} className="gap-1.5">
              <Sparkles className="h-4 w-4" />
              {saving ? "Saving..." : "Save Configuration"}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
