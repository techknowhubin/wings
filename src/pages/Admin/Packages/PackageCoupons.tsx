import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePickerPopover } from "@/components/ui/date-picker";
import {
  Plus,
  Pencil,
  Copy,
  Power,
  PowerOff,
  Trash2,
  Loader2,
  Tag,
  BarChart3,
  Clock,
  ShieldAlert,
  Star,
} from "lucide-react";
import { toast } from "sonner";
import { PACKAGE_CATEGORIES } from "@/lib/package-helpers";

interface CouponForm {
  id?: string;
  code: string;
  title: string;
  short_description: string;
  reward_type: "discount" | "wing_credits" | "both";
  type: "percent" | "flat";
  value: string;
  bonus_wing_credits: string;
  max_discount_cap: string;
  min_booking_amount: string;
  min_pax: string;
  pax_discount_basis: "total" | "per_pax";
  applies_to: "all" | "specific" | "category" | "destination";
  target_category: string;
  target_destination: string;
  package_ids: string[];
  booking_type: "group" | "custom" | "both";
  variant_filter: string;
  valid_from: string;
  valid_to: string;
  departure_date_from: string;
  departure_date_to: string;
  total_usage_limit: string;
  per_user_limit: string;
  first_booking_only: boolean;
  disable_wing_credits: boolean;
  auto_display: boolean;
  auto_apply: boolean;
  is_featured: boolean;
  priority: string;
  status: "active" | "paused";
  terms_text: string;
}

const toLocalDatetimeInput = (iso?: string) => {
  const d = iso ? new Date(iso) : new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const emptyCouponForm = (): CouponForm => {
  const now = new Date();
  const nextMonth = new Date(now.getTime() + 30 * 86400_000);
  return {
    code: "",
    title: "",
    short_description: "",
    reward_type: "discount",
    type: "percent",
    value: "10",
    bonus_wing_credits: "0",
    max_discount_cap: "",
    min_booking_amount: "0",
    min_pax: "",
    pax_discount_basis: "total",
    applies_to: "all",
    target_category: PACKAGE_CATEGORIES[0],
    target_destination: "",
    package_ids: [],
    booking_type: "both",
    variant_filter: "any",
    valid_from: toLocalDatetimeInput(now.toISOString()),
    valid_to: toLocalDatetimeInput(nextMonth.toISOString()),
    departure_date_from: "",
    departure_date_to: "",
    total_usage_limit: "",
    per_user_limit: "1",
    first_booking_only: false,
    disable_wing_credits: false,
    auto_display: true,
    auto_apply: false,
    is_featured: false,
    priority: "10",
    status: "active",
    terms_text: "",
  };
};

export default function PackageCoupons() {
  const [coupons, setCoupons] = useState<any[]>([]);
  const [packages, setPackages] = useState<any[]>([]);
  const [groupTiers, setGroupTiers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<CouponForm>(emptyCouponForm);
  const [saving, setSaving] = useState(false);

  // Analytics state
  const [redemptions, setRedemptions] = useState<any[]>([]);
  const [topPackages, setTopPackages] = useState<any[]>([]);
  const [closingDepartures, setClosingDepartures] = useState<any[]>([]);

  // Global cutoff settings
  const [cutoffDays, setCutoffDays] = useState("2");
  const [cutoffTime, setCutoffTime] = useState("23:59");
  const [urgencyThreshold, setUrgencyThreshold] = useState("5");
  const [fillingFastPct, setFillingFastPct] = useState("70");
  const [savingSettings, setSavingSettings] = useState(false);

  // Manual Admin Override Booking
  const [overridePkgId, setOverridePkgId] = useState("");
  const [overrideDate, setOverrideDate] = useState("");
  const [overridePax, setOverridePax] = useState("1");
  const [overrideAmount, setOverrideAmount] = useState("");
  const [overrideNote, setOverrideNote] = useState("");
  const [overrideName, setOverrideName] = useState("");
  const [overridePhone, setOverridePhone] = useState("");
  const [creatingOverride, setCreatingOverride] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cRes, mapRes, pkgRes, redRes, bkRes, depRes, setRes, tierRes] = await Promise.all([
        supabase.from("coupons" as any).select("*").order("created_at", { ascending: false }),
        supabase.from("coupon_packages" as any).select("*"),
        supabase.from("tour_packages").select("id, name, destination, category, adult_price").order("name"),
        supabase.from("coupon_redemptions" as any).select("*"),
        supabase.from("package_bookings").select("package_id, total_amount, coupon_code, coupon_discount, booking_status"),
        supabase.from("package_departures").select("id, package_id, departure_date, capacity, booked_seats, booking_closes_at, status").order("departure_date"),
        supabase.from("platform_settings").select("*").limit(1).maybeSingle(),
        supabase.from("package_group_discount_tiers" as any).select("*").eq("is_active", true).order("min_pax"),
      ]);

      if (cRes.error) {
        const msg = String(cRes.error.message || "").toLowerCase();
        if (msg.includes("does not exist") || msg.includes("could not find the table") || cRes.error.code === "42P01") {
          setMigrationMissing(true);
        }
      } else {
        setMigrationMissing(false);
      }

      const mapByCoupon = new Map<string, string[]>();
      (mapRes.data || []).forEach((m: any) => {
        const arr = mapByCoupon.get(m.coupon_id) || [];
        arr.push(m.package_id);
        mapByCoupon.set(m.coupon_id, arr);
      });

      setCoupons(
        (cRes.data || []).map((c: any) => ({
          ...c,
          package_ids: mapByCoupon.get(c.id) || [],
        }))
      );
      const pkgList = pkgRes.data || [];
      setPackages(pkgList);
      const pkgMapForTiers = new Map(pkgList.map((p: any) => [p.id, p.name]));
      setGroupTiers(
        (tierRes.data || []).map((t: any) => ({
          ...t,
          package_name: pkgMapForTiers.get(t.package_id) || "Package",
        }))
      );
      setRedemptions(redRes.data || []);

      // Top packages by bookings
      const pkgNameMap = new Map(pkgList.map((p: any) => [p.id, p.name]));
      const pkgCounts = new Map<string, { name: string; count: number; revenue: number }>();
      (bkRes.data || []).forEach((b: any) => {
        if (b.booking_status === "cancelled") return;
        const cur = pkgCounts.get(b.package_id) || { name: pkgNameMap.get(b.package_id) || "Package", count: 0, revenue: 0 };
        cur.count += 1;
        cur.revenue += Number(b.total_amount || 0);
        pkgCounts.set(b.package_id, cur);
      });
      setTopPackages(Array.from(pkgCounts.values()).sort((a, b) => b.count - a.count).slice(0, 5));

      // Departures closing in next 7 days
      const now = Date.now();
      const in7Days = now + 7 * 86400_000;
      const closing = (depRes.data || [])
        .filter((d: any) => {
          const closeMs = d.booking_closes_at
            ? new Date(d.booking_closes_at).getTime()
            : new Date(d.departure_date + "T23:59:00+05:30").getTime() - 2 * 86400_000;
          return closeMs >= now && closeMs <= in7Days;
        })
        .map((d: any) => ({ ...d, package_name: pkgNameMap.get(d.package_id) || "Package" }));
      setClosingDepartures(closing);

      if (setRes.data) {
        const s: any = setRes.data;
        setCutoffDays(String(s.package_booking_cutoff_days ?? 2));
        setCutoffTime(s.package_booking_cutoff_time || "23:59");
        setUrgencyThreshold(String(s.seats_urgency_threshold ?? 5));
        setFillingFastPct(String(s.filling_fast_percent ?? 70));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.code.trim() || !form.title.trim()) {
      toast.error("Coupon code and title are required");
      return;
    }
    setSaving(true);
    try {
      const payload: any = {
        code: form.code.trim().toUpperCase(),
        title: form.title.trim(),
        short_description: form.short_description.trim() || null,
        reward_type: form.reward_type,
        type: form.type,
        value: Number(form.value) || 0,
        bonus_wing_credits: form.reward_type === "both" ? Number(form.bonus_wing_credits || 0) : 0,
        max_discount_cap: form.max_discount_cap ? Number(form.max_discount_cap) : null,
        min_booking_amount: form.min_booking_amount ? Number(form.min_booking_amount) : 0,
        min_pax: form.min_pax ? Number(form.min_pax) : null,
        pax_discount_basis: form.pax_discount_basis || "total",
        applies_to: form.applies_to,
        target_category: form.applies_to === "category" ? form.target_category : null,
        target_destination: form.applies_to === "destination" ? form.target_destination : null,
        booking_type: form.booking_type,
        variant_filter: form.variant_filter || "any",
        valid_from: new Date(form.valid_from).toISOString(),
        valid_to: new Date(form.valid_to).toISOString(),
        departure_date_from: form.departure_date_from || null,
        departure_date_to: form.departure_date_to || null,
        total_usage_limit: form.total_usage_limit ? Number(form.total_usage_limit) : null,
        per_user_limit: form.per_user_limit ? Number(form.per_user_limit) : null,
        first_booking_only: form.first_booking_only,
        disable_wing_credits: form.disable_wing_credits,
        auto_display: form.auto_display,
        auto_apply: form.auto_apply,
        is_featured: form.is_featured,
        priority: Number(form.priority) || 0,
        status: form.status,
        terms_text: form.terms_text.trim() || null,
      };

      let couponId = form.id;
      const saveMutation = async (body: any) => {
        if (couponId) {
          const { error } = await supabase.from("coupons" as any).update(body).eq("id", couponId);
          return { data: null, error };
        }
        return await supabase.from("coupons" as any).insert(body).select("id").single();
      };

      let res = await saveMutation(payload);
      if (res.error && String(res.error.message || "").includes("disable_wing_credits")) {
        const { disable_wing_credits: _omit, ...fallbackPayload } = payload;
        res = await saveMutation(fallbackPayload);
        if (!res.error) {
          toast.info("Saved coupon (run migration 20261210000000_coupon_disable_wing_credits.sql to persist Disable Wing Credits in DB).");
        }
      }
      if (res.error) throw res.error;
      if (!couponId && res.data) {
        couponId = (res.data as any).id;
      }

      await supabase.from("coupon_packages" as any).delete().eq("coupon_id", couponId);
      if (form.applies_to === "specific" && form.package_ids.length > 0) {
        await supabase.from("coupon_packages" as any).insert(
          form.package_ids.map((pid) => ({ coupon_id: couponId, package_id: pid }))
        );
      }

      toast.success(form.id ? "Coupon updated" : "Coupon created");
      setDialogOpen(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.message || "Failed to save coupon");
    } finally {
      setSaving(false);
    }
  };

  const toggleFeatured = async (c: any) => {
    const next = !Boolean(c.is_featured);
    if (next) {
      await supabase.from("coupons" as any).update({ is_featured: false }).neq("id", c.id);
    }
    const { error } = await supabase.from("coupons" as any).update({ is_featured: next }).eq("id", c.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(next ? `${c.code} set as Featured Coupon` : `${c.code} removed from Featured`);
    loadAll();
  };

  const toggleStatus = async (c: any) => {
    const next = c.status === "active" ? "paused" : "active";
    const { error } = await supabase.from("coupons" as any).update({ status: next }).eq("id", c.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`Coupon ${next}`);
    loadAll();
  };

  const handleDuplicate = (c: any) => {
    setForm({
      code: `${c.code}_COPY`,
      title: `${c.title} (Copy)`,
      short_description: c.short_description || "",
      reward_type: c.reward_type || "discount",
      type: c.type,
      value: String(c.value),
      max_discount_cap: c.max_discount_cap ? String(c.max_discount_cap) : "",
      min_booking_amount: String(c.min_booking_amount ?? 0),
      min_pax: c.min_pax ? String(c.min_pax) : "",
      pax_discount_basis: c.pax_discount_basis || "total",
      applies_to: c.applies_to,
      target_category: c.target_category || PACKAGE_CATEGORIES[0],
      target_destination: c.target_destination || "",
      package_ids: c.package_ids || [],
      booking_type: c.booking_type || "both",
      variant_filter: c.variant_filter || "any",
      valid_from: toLocalDatetimeInput(c.valid_from),
      valid_to: toLocalDatetimeInput(c.valid_to),
      total_usage_limit: c.total_usage_limit ? String(c.total_usage_limit) : "",
      per_user_limit: c.per_user_limit ? String(c.per_user_limit) : "1",
      first_booking_only: Boolean(c.first_booking_only),
      disable_wing_credits: Boolean(c.disable_wing_credits),
      auto_display: Boolean(c.auto_display),
      auto_apply: Boolean(c.auto_apply),
      is_featured: false,
      priority: String(c.priority ?? 10),
      status: "paused",
      terms_text: c.terms_text || "",
    });
    setDialogOpen(true);
  };

  const handleDeleteCoupon = async (id: string) => {
    const { error } = await supabase.from("coupons" as any).delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Coupon deleted");
    loadAll();
  };

  const handleSaveGlobalSettings = async () => {
    setSavingSettings(true);
    try {
      const { data: existing } = await supabase.from("platform_settings").select("id").limit(1).maybeSingle();
      const payload: any = {
        package_booking_cutoff_days: Number(cutoffDays) || 2,
        package_booking_cutoff_time: cutoffTime || "23:59",
        seats_urgency_threshold: Number(urgencyThreshold) || 5,
        filling_fast_percent: Number(fillingFastPct) || 70,
      };
      if (existing) {
        const { error } = await supabase.from("platform_settings").update(payload).eq("id", existing.id);
        if (error) throw error;
      }
      toast.success("Global cutoff & urgency settings saved");
    } catch (err: any) {
      toast.error(err.message || "Failed to save settings");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCreateAdminOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overridePkgId || !overrideDate || !overrideNote.trim() || !overrideName.trim()) {
      toast.error("Package, date, traveller name, and audit note are required");
      return;
    }
    setCreatingOverride(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const refId = `XP-OVR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const { data: booking, error } = await supabase
        .from("package_bookings")
        .insert({
          booking_ref: refId,
          package_id: overridePkgId,
          user_id: user?.id || null,
          total_amount: Number(overrideAmount) || 0,
          payment_status: "completed",
          booking_status: "confirmed",
          travel_date: overrideDate,
          pax_count: Number(overridePax) || 1,
          admin_override: true,
          override_note: overrideNote.trim(),
        } as any)
        .select()
        .single();
      if (error) throw error;

      await supabase.from("package_travellers").insert({
        booking_id: booking.id,
        name: overrideName.trim(),
        age: 25,
        gender: "Other",
        mobile: overridePhone.trim() || null,
      });

      toast.success(`Override booking ${refId} created`);
      setOverrideNote("");
      setOverrideName("");
      setOverridePhone("");
      loadAll();
    } catch (err: any) {
      toast.error(err.message || "Failed to create override booking");
    } finally {
      setCreatingOverride(false);
    }
  };

  const computeEffectiveStatus = (c: any) => {
    if (new Date(c.valid_to).getTime() < Date.now()) return "expired";
    return c.status;
  };

  // Compute coupon revenue & redemptions
  const couponStats = coupons.map((c) => {
    const matches = redemptions.filter((r) => r.coupon_id === c.id);
    const totalSaved = matches.reduce((s, r) => s + Number(r.amount || 0), 0);
    return { code: c.code, count: matches.length, totalSaved };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Experience Coupons &amp; Marketing</h1>
          <p className="text-sm text-muted-foreground">
            Manage rule-based package discounts, booking cutoffs, urgency thresholds, and marketing analytics.
          </p>
        </div>
        <Button
          onClick={() => {
            setForm(emptyCouponForm());
            setDialogOpen(true);
          }}
          className="bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90"
        >
          <Plus className="h-4 w-4 mr-1.5" /> Create Coupon
        </Button>
      </div>

      {migrationMissing && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <strong>Database migration pending:</strong> The <code>coupons</code> table was not found in Supabase. Please run{" "}
          <code>supabase/migrations/20261127000000_package_marketing_coupons_cutoff.sql</code> in your Supabase SQL Editor before creating coupons.
        </div>
      )}

      <Tabs defaultValue="coupons" className="space-y-4">
        <TabsList>
          <TabsTrigger value="coupons"><Tag className="h-3.5 w-3.5 mr-1.5" /> Coupons ({coupons.length})</TabsTrigger>
          <TabsTrigger value="analytics"><BarChart3 className="h-3.5 w-3.5 mr-1.5" /> Analytics</TabsTrigger>
          <TabsTrigger value="cutoff"><Clock className="h-3.5 w-3.5 mr-1.5" /> Cutoff & Override</TabsTrigger>
        </TabsList>

        <TabsContent value="coupons">
          <Card>
            <CardContent className="pt-6">
              {loading ? (
                <div className="flex justify-center p-8"><Loader2 className="h-6 w-6 animate-spin" /></div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Code</TableHead>
                      <TableHead>Discount</TableHead>
                      <TableHead>Scope</TableHead>
                      <TableHead>Flags</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {coupons.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                          No package coupons created yet.
                        </TableCell>
                      </TableRow>
                    ) : (
                      coupons.map((c) => {
                        const eff = computeEffectiveStatus(c);
                        return (
                          <TableRow key={c.id}>
                            <TableCell>
                              <div className="font-bold">{c.code}</div>
                              <div className="text-xs text-muted-foreground">{c.title}</div>
                            </TableCell>
                            <TableCell className="text-sm">
                              <div>
                                {c.type === "percent" ? `${c.value}%` : `₹${c.value}`}
                                {c.max_discount_cap ? ` (cap ₹${c.max_discount_cap})` : ""}
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                {c.reward_type === "wing_credits"
                                  ? "Wing Credits"
                                  : c.reward_type === "both"
                                    ? `Discount + ${Number(c.bonus_wing_credits || 0)} Wing Credits`
                                    : "Instant Discount"}
                              </div>
                            </TableCell>
                            <TableCell className="text-xs">
                              <div className="capitalize">{c.applies_to} • {c.booking_type}</div>
                              <div className="text-muted-foreground">Variant: {c.variant_filter}</div>
                            </TableCell>
                            <TableCell className="space-x-1">
                              {c.is_featured && <Badge className="bg-[#005445] text-[#E5F76D] text-[10px]">Featured</Badge>}
                              {c.auto_display && <Badge variant="outline" className="text-[10px]">Display</Badge>}
                              {c.auto_apply && <Badge className="bg-[#E5F76D] text-[#005445] text-[10px]">Auto-Apply</Badge>}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={
                                  eff === "active"
                                    ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                                    : eff === "expired"
                                      ? "bg-red-100 text-red-700 border-red-300"
                                      : "bg-amber-100 text-amber-800 border-amber-300"
                                }
                              >
                                {eff}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-1">
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  title="Edit"
                                  onClick={() => {
                                    setForm({
                                      id: c.id,
                                      code: c.code,
                                      title: c.title,
                                      short_description: c.short_description || "",
                                      reward_type: c.reward_type || "discount",
                                      type: c.type,
                                      value: String(c.value),
                                      bonus_wing_credits: String(c.bonus_wing_credits ?? 0),
                                      max_discount_cap: c.max_discount_cap ? String(c.max_discount_cap) : "",
                                      min_booking_amount: String(c.min_booking_amount ?? 0),
                                      min_pax: c.min_pax ? String(c.min_pax) : "",
                                      pax_discount_basis: c.pax_discount_basis || "total",
                                      applies_to: c.applies_to,
                                      target_category: c.target_category || PACKAGE_CATEGORIES[0],
                                      target_destination: c.target_destination || "",
                                      package_ids: c.package_ids || [],
                                      booking_type: c.booking_type || "both",
                                      variant_filter: c.variant_filter || "any",
                                      valid_from: toLocalDatetimeInput(c.valid_from),
                                      valid_to: toLocalDatetimeInput(c.valid_to),
                                      departure_date_from: c.departure_date_from ? String(c.departure_date_from).slice(0, 10) : "",
                                      departure_date_to: c.departure_date_to ? String(c.departure_date_to).slice(0, 10) : "",
                                      total_usage_limit: c.total_usage_limit ? String(c.total_usage_limit) : "",
                                      per_user_limit: c.per_user_limit ? String(c.per_user_limit) : "1",
                                      first_booking_only: Boolean(c.first_booking_only),
                                      disable_wing_credits: Boolean(c.disable_wing_credits),
                                      auto_display: Boolean(c.auto_display),
                                      auto_apply: Boolean(c.auto_apply),
                                      is_featured: Boolean(c.is_featured),
                                      priority: String(c.priority ?? 10),
                                      status: c.status,
                                      terms_text: c.terms_text || "",
                                    });
                                    setDialogOpen(true);
                                  }}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  title={c.is_featured ? "Unfeature" : "Set as Featured"}
                                  onClick={() => toggleFeatured(c)}
                                >
                                  <Star className={`h-4 w-4 ${c.is_featured ? "fill-amber-400 text-amber-500" : "text-muted-foreground"}`} />
                                </Button>
                                <Button size="icon" variant="ghost" title="Duplicate" onClick={() => handleDuplicate(c)}>
                                  <Copy className="h-4 w-4" />
                                </Button>
                                <Button size="icon" variant="ghost" title={c.status === "active" ? "Pause" : "Activate"} onClick={() => toggleStatus(c)}>
                                  {c.status === "active" ? <PowerOff className="h-4 w-4 text-amber-600" /> : <Power className="h-4 w-4 text-emerald-600" />}
                                </Button>
                                <Button size="icon" variant="ghost" className="text-destructive" onClick={() => handleDeleteCoupon(c.id)}>
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="analytics" className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Coupon Redemptions & Discount Given</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {couponStats.length === 0 ? (
                <p className="text-muted-foreground">No coupon data yet.</p>
              ) : (
                couponStats.map((s) => (
                  <div key={s.code} className="flex justify-between border-b py-1.5">
                    <span className="font-bold">{s.code}</span>
                    <span>{s.count} uses • ₹{s.totalSaved.toLocaleString("en-IN")} saved</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Top Experiences by Bookings</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {topPackages.length === 0 ? (
                <p className="text-muted-foreground">No bookings recorded yet.</p>
              ) : (
                topPackages.map((p, i) => (
                  <div key={i} className="flex justify-between border-b py-1.5">
                    <span className="font-medium truncate pr-2">{p.name}</span>
                    <span className="shrink-0">{p.count} bookings • ₹{p.revenue.toLocaleString("en-IN")}</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="md:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">Departures Closing in Next 7 Days</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {closingDepartures.length === 0 ? (
                <p className="text-muted-foreground">No departures closing in the next 7 days.</p>
              ) : (
                closingDepartures.map((d) => (
                  <div key={d.id} className="flex justify-between border-b py-1.5">
                    <span><strong>{d.package_name}</strong> — Departs {d.departure_date}</span>
                    <span>{d.booked_seats || 0} / {d.capacity} seats booked</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="cutoff" className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Global Booking Cutoff & Urgency Rules</CardTitle>
              <CardDescription>Default cutoff applied unless overridden per package.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Cutoff Days Before Departure</Label>
                  <Input type="number" min={0} value={cutoffDays} onChange={(e) => setCutoffDays(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Cutoff Time (IST, HH:MM)</Label>
                  <Input value={cutoffTime} placeholder="23:59" onChange={(e) => setCutoffTime(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Low Seats Threshold</Label>
                  <Input type="number" min={1} value={urgencyThreshold} onChange={(e) => setUrgencyThreshold(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Filling Fast (%)</Label>
                  <Input type="number" min={1} max={100} value={fillingFastPct} onChange={(e) => setFillingFastPct(e.target.value)} />
                </div>
              </div>
              <Button onClick={handleSaveGlobalSettings} disabled={savingSettings} className="bg-[#005445] text-[#E5F76D]">
                {savingSettings && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                Save Global Rules
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-600" /> Admin Post-Cutoff Booking Override
              </CardTitle>
              <CardDescription>Manually add a confirmed booking after cutoff with an audit note.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateAdminOverride} className="space-y-3">
                <Select value={overridePkgId} onValueChange={setOverridePkgId}>
                  <SelectTrigger><SelectValue placeholder="Select Package *" /></SelectTrigger>
                  <SelectContent>
                    {packages.map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="grid grid-cols-3 gap-2">
                  <DatePickerPopover value={overrideDate} onChange={setOverrideDate} placeholder="Select date" />
                  <Input type="number" min={1} placeholder="Pax" value={overridePax} onChange={(e) => setOverridePax(e.target.value)} required />
                  <Input type="number" min={0} placeholder="Amount ₹" value={overrideAmount} onChange={(e) => setOverrideAmount(e.target.value)} required />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Input placeholder="Traveller Name *" value={overrideName} onChange={(e) => setOverrideName(e.target.value)} required />
                  <Input placeholder="Phone" value={overridePhone} onChange={(e) => setOverridePhone(e.target.value)} />
                </div>
                <Textarea rows={2} placeholder="Audit Note (reason for post-cutoff override) *" value={overrideNote} onChange={(e) => setOverrideNote(e.target.value)} required />
                <Button type="submit" disabled={creatingOverride} className="w-full">
                  {creatingOverride && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                  Create Override Booking
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Create / Edit Coupon Modal */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{form.id ? "Edit Coupon" : "Create Coupon"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveCoupon} className="space-y-4">
            {!form.id && groupTiers.length > 0 && (
              <div className="rounded-xl bg-muted/40 border p-3 space-y-1.5">
                <Label className="text-xs font-semibold">Create from Group Discount Tier (Shortcut)</Label>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const tier = groupTiers.find((t) => t.id === e.target.value);
                    if (!tier) return;
                    setForm((prev) => ({
                      ...prev,
                      code: (tier.coupon_code || `GROUP${tier.min_pax}`).toUpperCase(),
                      title: `Group ${tier.min_pax}+ Travelers Offer`,
                      type: tier.discount_type,
                      value: String(tier.discount_value),
                      min_pax: String(tier.min_pax),
                      pax_discount_basis: tier.pax_discount_basis || "total",
                      applies_to: "specific",
                      package_ids: [tier.package_id],
                    }));
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1.5 text-xs"
                >
                  <option value="">-- Select a group discount tier to pre-fill --</option>
                  {groupTiers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.package_name} • {t.min_pax}+ pax • {t.discount_type === "percent" ? `${t.discount_value}%` : `₹${t.discount_value}`} ({t.pax_discount_basis})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Code (Uppercase) *</Label>
                <Input value={form.code} placeholder="XPLOR10" onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} required />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Title *</Label>
                <Input value={form.title} placeholder="10% Weekend Offer" onChange={(e) => setForm({ ...form, title: e.target.value })} required />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Short Description</Label>
                <Input value={form.short_description} placeholder="Save up to ₹500 on weekend group departures" onChange={(e) => setForm({ ...form, short_description: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Reward Type</Label>
                <select
                  value={form.reward_type}
                  onChange={(e) => setForm({ ...form, reward_type: e.target.value as "discount" | "wing_credits" | "both" })}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <option value="discount">Instant Discount (₹ / % off)</option>
                  <option value="wing_credits">Wing Credits Cashback (Earn on booking)</option>
                  <option value="both">Both (Instant Discount + Bonus Wing Credits)</option>
                </select>
              </div>
            </div>

            {form.reward_type === "both" && (
              <div className="space-y-1">
                <Label className="text-xs">Bonus Wing Credits Earned (₹ / Credits) *</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.bonus_wing_credits}
                  placeholder="e.g. 250"
                  onChange={(e) => setForm({ ...form, bonus_wing_credits: e.target.value })}
                />
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Type</Label>
                <select
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value as "percent" | "flat" })}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <option value="percent">Percent (%)</option>
                  <option value="flat">Flat (₹)</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Value *</Label>
                <Input type="number" min={1} value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} required />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Max Cap (₹)</Label>
                <Input type="number" min={0} value={form.max_discount_cap} placeholder="Optional" onChange={(e) => setForm({ ...form, max_discount_cap: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Min Amount (₹)</Label>
                <Input type="number" min={0} value={form.min_booking_amount} onChange={(e) => setForm({ ...form, min_booking_amount: e.target.value })} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Minimum Travelers (Group Coupon)</Label>
                <Input type="number" min={1} value={form.min_pax} placeholder="Optional (e.g. 4)" onChange={(e) => setForm({ ...form, min_pax: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Discount Basis</Label>
                <select
                  value={form.pax_discount_basis}
                  onChange={(e) => setForm({ ...form, pax_discount_basis: e.target.value as "total" | "per_pax" })}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <option value="total">Total Booking Amount</option>
                  <option value="per_pax">Per Traveler (for flat discount)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Applies To</Label>
                <select
                  value={form.applies_to}
                  onChange={(e) => setForm({ ...form, applies_to: e.target.value as CouponForm["applies_to"] })}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <option value="all">All Experiences</option>
                  <option value="specific">Specific Experiences</option>
                  <option value="category">Category</option>
                  <option value="destination">Destination</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Booking Type</Label>
                <select
                  value={form.booking_type}
                  onChange={(e) => setForm({ ...form, booking_type: e.target.value as CouponForm["booking_type"] })}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <option value="both">Both (Group & Custom)</option>
                  <option value="group">Group Only</option>
                  <option value="custom">Custom Cab Only</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Variant Filter</Label>
                <select
                  value={form.variant_filter}
                  onChange={(e) => setForm({ ...form, variant_filter: e.target.value })}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <option value="any">Any Variant</option>
                  <option value="Standard">Standard Only</option>
                  <option value="Premium">Premium Only</option>
                </select>
              </div>
            </div>

            {form.applies_to === "category" && (
              <div className="space-y-1">
                <Label className="text-xs">Target Category</Label>
                <select
                  value={form.target_category}
                  onChange={(e) => setForm({ ...form, target_category: e.target.value })}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  {PACKAGE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            )}
            {form.applies_to === "destination" && (
              <Input placeholder="Target Destination (e.g. Coorg)" value={form.target_destination} onChange={(e) => setForm({ ...form, target_destination: e.target.value })} />
            )}
            {form.applies_to === "specific" && (
              <div className="border rounded-xl p-3 max-h-36 overflow-y-auto space-y-2">
                {packages.map((p) => (
                  <label key={p.id} className="flex items-center gap-2 text-xs cursor-pointer">
                    <Checkbox
                      checked={form.package_ids.includes(p.id)}
                      onCheckedChange={(chk) => {
                        setForm((prev) => ({
                          ...prev,
                          package_ids: chk
                            ? [...prev.package_ids, p.id]
                            : prev.package_ids.filter((id) => id !== p.id),
                        }));
                      }}
                    />
                    <span>{p.name}</span>
                  </label>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Valid From (IST)</Label>
                <Input type="datetime-local" value={form.valid_from} onChange={(e) => setForm({ ...form, valid_from: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Valid To (IST)</Label>
                <Input type="datetime-local" value={form.valid_to} onChange={(e) => setForm({ ...form, valid_to: e.target.value })} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Eligible Departures From (Optional)</Label>
                <DatePickerPopover
                  value={form.departure_date_from}
                  onChange={(ymd) => setForm({ ...form, departure_date_from: ymd })}
                  placeholder="Any departure start date"
                  portalled={false}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Eligible Departures To (Optional)</Label>
                <DatePickerPopover
                  value={form.departure_date_to}
                  onChange={(ymd) => setForm({ ...form, departure_date_to: ymd })}
                  placeholder="Any departure end date"
                  portalled={false}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Total Limit</Label>
                <Input type="number" min={1} value={form.total_usage_limit} placeholder="Unlimited" onChange={(e) => setForm({ ...form, total_usage_limit: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Per-User Limit</Label>
                <Input type="number" min={1} value={form.per_user_limit} onChange={(e) => setForm({ ...form, per_user_limit: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Priority</Label>
                <Input type="number" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="flex items-center justify-between border rounded-lg p-2.5 text-xs">
                <span>Auto Display</span>
                <Switch checked={form.auto_display} onCheckedChange={(v) => setForm({ ...form, auto_display: v })} />
              </label>
              <label className="flex items-center justify-between border rounded-lg p-2.5 text-xs">
                <span>Auto Apply</span>
                <Switch checked={form.auto_apply} onCheckedChange={(v) => setForm({ ...form, auto_apply: v })} />
              </label>
              <label className="flex items-center justify-between border rounded-lg p-2.5 text-xs">
                <span>First Booking Only</span>
                <Switch checked={form.first_booking_only} onCheckedChange={(v) => setForm({ ...form, first_booking_only: v })} />
              </label>
              <label className="flex items-center justify-between border rounded-lg p-2.5 text-xs">
                <span>Featured Coupon</span>
                <Switch checked={form.is_featured} onCheckedChange={(v) => setForm({ ...form, is_featured: v })} />
              </label>
            </div>

            <label className="flex items-center justify-between border border-amber-500/30 bg-amber-500/5 rounded-lg p-3 text-xs">
              <div>
                <p className="font-semibold text-foreground">Disable Wing Credits Redemption</p>
                <p className="text-[11px] text-muted-foreground">
                  Prevent travellers from using Wing Credits at checkout when this coupon is applied (avoids double-discount loss).
                </p>
              </div>
              <Switch
                checked={form.disable_wing_credits}
                onCheckedChange={(v) => setForm({ ...form, disable_wing_credits: v })}
              />
            </label>

            <div className="space-y-1">
              <Label className="text-xs">Terms (press Enter for a new line)</Label>
              <Textarea
                rows={4}
                value={form.terms_text}
                placeholder={"One term per line...\nNot combinable with other offers\nValid on selected departures"}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.stopPropagation();
                }}
                onChange={(e) => setForm({ ...form, terms_text: e.target.value })}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving} className="bg-[#005445] text-[#E5F76D]">
                {saving && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                Save Coupon
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
