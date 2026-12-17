import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  BarChart3,
  Building2,
  Car,
  Compass,
  Eye,
  IndianRupee,
  Pencil,
  Plane,
  Plus,
  QrCode,
  RotateCcw,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import {
  type CategoryPotentialConfig,
  type DemoServiceCategory,
  type DemoTransaction,
  POTENTIAL_PRESETS,
  type ReferralDemoState,
  loadReferralDemoState,
  resetReferralDemoState,
  saveReferralDemoState,
} from "@/lib/referralDemoData";

const CATEGORY_META: Record<
  CategoryPotentialConfig["id"],
  { icon: typeof Plane; colorClass: string; barClass: string }
> = {
  airport: {
    icon: Plane,
    colorClass: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
    barClass: "bg-sky-500",
  },
  local: {
    icon: Car,
    colorClass: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    barClass: "bg-emerald-500",
  },
  outstation: {
    icon: TrendingUp,
    colorClass: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    barClass: "bg-amber-500",
  },
  packages: {
    icon: Compass,
    colorClass: "bg-purple-500/10 text-purple-600 dark:text-purple-400",
    barClass: "bg-purple-500",
  },
};

export function ReferralDemoTab() {
  const [state, setState] = useState<ReferralDemoState>(() => loadReferralDemoState());
  const [pitchMode, setPitchMode] = useState(false);

  // New demo transaction form
  const [newCustomer, setNewCustomer] = useState("");
  const [newCategory, setNewCategory] = useState<DemoServiceCategory>("Airport Cabs");
  const [newRoute, setNewRoute] = useState("");
  const [newFareValue, setNewFareValue] = useState("1550");
  const [newCreditsUsed, setNewCreditsUsed] = useState("100");
  const [newStatus, setNewStatus] = useState<"paid" | "approved" | "pending">("approved");

  useEffect(() => {
    saveReferralDemoState(state);
  }, [state]);

  const updateField = <K extends keyof ReferralDemoState>(key: K, val: ReferralDemoState[K]) => {
    setState((prev) => ({ ...prev, [key]: val }));
  };

  const updatePotentialCat = (
    id: CategoryPotentialConfig["id"],
    patch: Partial<CategoryPotentialConfig>
  ) => {
    setState((prev) => ({
      ...prev,
      potentialCategories: prev.potentialCategories.map((c) =>
        c.id === id ? { ...c, ...patch } : c
      ),
    }));
  };

  const handleApplyPreset = (presetKey: keyof typeof POTENTIAL_PRESETS) => {
    const preset = POTENTIAL_PRESETS[presetKey];
    setState((prev) => ({
      ...prev,
      potentialCategories: preset.categories.map((c) => ({ ...c })),
    }));
    toast.success(`Loaded "${preset.label}" potential scenario`);
  };

  const handleReset = () => {
    const fresh = resetReferralDemoState();
    setState(fresh);
    toast.success("Demo data reset to default HSR Hub preset");
  };

  const handleAddTransaction = () => {
    const fare = Math.max(0, Number(newFareValue) || 0);
    const credits = Math.max(0, Math.min(fare, Number(newCreditsUsed) || 0));
    const amt = Math.max(0, fare - credits);
    if (!newCustomer.trim() || !newRoute.trim() || amt <= 0) {
      toast.error("Enter customer name, route/package, and a valid fare value.");
      return;
    }
    const netExclGst = Math.round(amt / 1.05);
    const comm = Math.round(((netExclGst * (state.commissionRate || 3)) / 100) * 100) / 100;
    const tx: DemoTransaction = {
      id: `demo-tx-${Date.now()}`,
      customerLabel: newCustomer.trim(),
      category: newCategory,
      routeOrPackage: newRoute.trim(),
      fareValue: fare,
      wingCreditsUsed: credits,
      bookingAmount: amt,
      commissionEarned: comm,
      status: newStatus,
      dateLabel: "Just now",
    };
    setState((prev) => ({
      ...prev,
      bookings: prev.bookings + 1,
      revenue: prev.revenue + amt,
      pendingCommission:
        newStatus === "paid" ? prev.pendingCommission : prev.pendingCommission + comm,
      paidCommission: newStatus === "paid" ? prev.paidCommission + comm : prev.paidCommission,
      transactions: [tx, ...prev.transactions],
    }));
    setNewCustomer("");
    setNewRoute("");
    toast.success("Added demo booking row (local only)");
  };

  const handleDeleteTransaction = (id: string) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== id),
    }));
  };

  const scanToSignupPct = state.scans > 0 ? Math.round((state.signups / state.scans) * 100) : 0;
  const signupToBookingPct =
    state.signups > 0 ? Math.round((state.bookings / state.signups) * 100) : 0;
  const totalCommission = state.pendingCommission + state.paidCommission;

  // Potential Calculations
  const potentialBreakdown = useMemo(() => {
    return state.potentialCategories.map((c) => {
      const monthlyBookings = Math.round((c.monthlyScans * c.conversionPct) / 100);
      const grossMonthlyRevenue = monthlyBookings * c.avgTicketInr;
      const monthlyEarnings = Math.round((grossMonthlyRevenue * c.commissionPct) / 100);
      const annualEarnings = monthlyEarnings * 12;
      return {
        ...c,
        monthlyBookings,
        grossMonthlyRevenue,
        monthlyEarnings,
        annualEarnings,
      };
    });
  }, [state.potentialCategories]);

  const potentialTotals = useMemo(() => {
    return potentialBreakdown.reduce(
      (acc, item) => ({
        scans: acc.scans + item.monthlyScans,
        bookings: acc.bookings + item.monthlyBookings,
        grossRevenue: acc.grossRevenue + item.grossMonthlyRevenue,
        monthlyEarnings: acc.monthlyEarnings + item.monthlyEarnings,
        annualEarnings: acc.annualEarnings + item.annualEarnings,
      }),
      { scans: 0, bookings: 0, grossRevenue: 0, monthlyEarnings: 0, annualEarnings: 0 }
    );
  }, [potentialBreakdown]);

  const handleSyncPotentialToDemo = () => {
    setState((prev) => ({
      ...prev,
      scans: potentialTotals.scans,
      signups: Math.round(potentialTotals.scans * 0.22),
      bookings: potentialTotals.bookings,
      revenue: potentialTotals.grossRevenue,
      paidCommission: Math.round(potentialTotals.monthlyEarnings * 0.7),
      pendingCommission: Math.round(potentialTotals.monthlyEarnings * 0.3),
    }));
    toast.success("Synced projected scenario numbers into the Demo Hub KPIs");
  };

  return (
    <div className="space-y-6">
      {/* Top Banner: Pitch Mode & Safety Notice */}
      <Card className="border-amber-300/60 bg-amber-50/60 dark:bg-amber-950/20 dark:border-amber-500/30">
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Badge className="bg-amber-500 text-white border-0 shrink-0 mt-0.5">DEMO</Badge>
            <div>
              <p className="text-sm font-bold text-foreground">
                Client Demo &amp; Earnings Potential Sandbox ({state.hubName})
              </p>
              <p className="text-xs text-muted-foreground">
                100% isolated in your browser — changes here never affect live Supabase data, real partner analytics, or payouts.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={pitchMode ? "default" : "outline"}
              onClick={() => setPitchMode((p) => !p)}
              className={pitchMode ? "bg-[#005445] text-white hover:bg-[#005445]/90" : ""}
            >
              {pitchMode ? (
                <>
                  <Pencil className="h-3.5 w-3.5 mr-1.5" /> Edit Demo Data
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5 mr-1.5" /> Client Pitch View
                </>
              )}
            </Button>
            {!pitchMode && (
              <Button type="button" size="sm" variant="outline" onClick={handleReset}>
                <RotateCcw className="h-3.5 w-3.5 mr-1.5" /> Reset Preset
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* ── SECTION 1: DEMO HUB PROFILE & KPIs ──────────────────────────────── */}
      <Card className="rounded-2xl border shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#005445]/10 text-[#005445] flex items-center justify-center">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle className="text-lg">{state.hubName}</CardTitle>
                  <Badge variant="outline" className="bg-amber-100 text-amber-800 border-amber-300 text-[10px]">
                    DEMO HUB
                  </Badge>
                </div>
                <CardDescription className="text-xs">
                  Code: <span className="font-mono font-semibold">{state.partnerCode}</span> •{" "}
                  {state.channel} • {state.commissionRate}% Commission • {state.cookieDays}-Day Attribution
                </CardDescription>
              </div>
            </div>
          </div>

          {!pitchMode && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 mt-3 border-t">
              <div className="space-y-1">
                <Label className="text-[11px]">Demo Hub Name</Label>
                <Input
                  className="h-8 text-xs"
                  value={state.hubName}
                  onChange={(e) => updateField("hubName", e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Partner Code</Label>
                <Input
                  className="h-8 text-xs font-mono"
                  value={state.partnerCode}
                  onChange={(e) => updateField("partnerCode", e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Default Comm. (%)</Label>
                <Input
                  type="number"
                  step="0.5"
                  className="h-8 text-xs"
                  value={state.commissionRate}
                  onChange={(e) => updateField("commissionRate", Number(e.target.value) || 0)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Cookie Window (Days)</Label>
                <Input
                  type="number"
                  className="h-8 text-xs"
                  value={state.cookieDays}
                  onChange={(e) => updateField("cookieDays", Number(e.target.value) || 30)}
                />
              </div>
            </div>
          )}
        </CardHeader>

        <CardContent className="space-y-5">
          {/* 4 Demo KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border p-4 bg-muted/20">
              <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
                <QrCode className="h-3.5 w-3.5 text-purple-600" />
                Total QR Scans
              </div>
              {pitchMode ? (
                <p className="text-2xl font-extrabold">{state.scans.toLocaleString("en-IN")}</p>
              ) : (
                <Input
                  type="number"
                  className="h-8 text-sm font-bold mt-1"
                  value={state.scans}
                  onChange={(e) => updateField("scans", Math.max(0, Number(e.target.value) || 0))}
                />
              )}
              <p className="text-[11px] text-muted-foreground mt-1">
                {scanToSignupPct}% scan-to-signup
              </p>
            </div>

            <div className="rounded-xl border p-4 bg-muted/20">
              <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
                <Users className="h-3.5 w-3.5 text-blue-600" />
                Registered Users
              </div>
              {pitchMode ? (
                <p className="text-2xl font-extrabold">{state.signups.toLocaleString("en-IN")}</p>
              ) : (
                <Input
                  type="number"
                  className="h-8 text-sm font-bold mt-1"
                  value={state.signups}
                  onChange={(e) => updateField("signups", Math.max(0, Number(e.target.value) || 0))}
                />
              )}
              <p className="text-[11px] text-muted-foreground mt-1">
                {signupToBookingPct}% booked rides
              </p>
            </div>

            <div className="rounded-xl border p-4 bg-muted/20">
              <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
                <BarChart3 className="h-3.5 w-3.5 text-green-600" />
                Bookings &amp; Revenue
              </div>
              {pitchMode ? (
                <p className="text-2xl font-extrabold">
                  ₹{state.revenue.toLocaleString("en-IN")}
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-1.5 mt-1">
                  <Input
                    type="number"
                    className="h-8 text-xs font-bold"
                    value={state.bookings}
                    title="Completed Bookings"
                    onChange={(e) =>
                      updateField("bookings", Math.max(0, Number(e.target.value) || 0))
                    }
                  />
                  <Input
                    type="number"
                    className="h-8 text-xs font-bold"
                    value={state.revenue}
                    title="Total Revenue (INR)"
                    onChange={(e) =>
                      updateField("revenue", Math.max(0, Number(e.target.value) || 0))
                    }
                  />
                </div>
              )}
              <p className="text-[11px] text-muted-foreground mt-1">
                {state.bookings.toLocaleString("en-IN")} completed bookings
              </p>
            </div>

            <div className="rounded-xl border p-4 bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200/70">
              <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 font-medium mb-1">
                <IndianRupee className="h-3.5 w-3.5" />
                Partner Commissions
              </div>
              {pitchMode ? (
                <p className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-400">
                  ₹{totalCommission.toLocaleString("en-IN")}
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-1.5 mt-1">
                  <Input
                    type="number"
                    className="h-8 text-xs font-bold"
                    value={state.paidCommission}
                    title="Paid Commission"
                    onChange={(e) =>
                      updateField("paidCommission", Math.max(0, Number(e.target.value) || 0))
                    }
                  />
                  <Input
                    type="number"
                    className="h-8 text-xs font-bold"
                    value={state.pendingCommission}
                    title="Pending Commission"
                    onChange={(e) =>
                      updateField("pendingCommission", Math.max(0, Number(e.target.value) || 0))
                    }
                  />
                </div>
              )}
              <p className="text-[11px] text-muted-foreground mt-1">
                ₹{state.paidCommission.toLocaleString("en-IN")} paid • ₹
                {state.pendingCommission.toLocaleString("en-IN")} pending
              </p>
            </div>
          </div>

          {/* Demo Transactions Table */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold">Recent Demo Attributed Bookings</h3>
              <span className="text-xs text-muted-foreground">
                Showing {state.transactions.length} sample bookings across cab categories
              </span>
            </div>

            {!pitchMode && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-xl border bg-muted/20">
                <Input
                  placeholder="Customer (e.g. Rohan S.)"
                  className="sm:col-span-2 h-8 text-xs"
                  value={newCustomer}
                  onChange={(e) => setNewCustomer(e.target.value)}
                />
                <Select
                  value={newCategory}
                  onValueChange={(v) => setNewCategory(v as DemoServiceCategory)}
                >
                  <SelectTrigger className="sm:col-span-2 h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Airport Cabs">Airport Cabs</SelectItem>
                    <SelectItem value="Local Cabs">Local Cabs</SelectItem>
                    <SelectItem value="Outstation Cabs">Outstation Cabs</SelectItem>
                    <SelectItem value="Cab Packages">Cab Packages</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  placeholder="Route or Package (e.g. HSR → BLR Airport)"
                  className="sm:col-span-3 h-8 text-xs"
                  value={newRoute}
                  onChange={(e) => setNewRoute(e.target.value)}
                />
                <Input
                  type="number"
                  placeholder="Fare Value ₹"
                  title="Original Fare Value before Wing Credits & discounts"
                  className="sm:col-span-1 h-8 text-xs"
                  value={newFareValue}
                  onChange={(e) => setNewFareValue(e.target.value)}
                />
                <Input
                  type="number"
                  placeholder="Credits ₹"
                  title="Wing Credits / Discount deducted"
                  className="sm:col-span-2 h-8 text-xs"
                  value={newCreditsUsed}
                  onChange={(e) => setNewCreditsUsed(e.target.value)}
                />
                <Button
                  type="button"
                  size="sm"
                  onClick={handleAddTransaction}
                  className="sm:col-span-2 h-8 text-xs bg-[#005445] text-white hover:bg-[#005445]/90"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Row
                </Button>
              </div>
            )}

            <div className="rounded-xl border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Traveller</TableHead>
                    <TableHead>Service Category</TableHead>
                    <TableHead>Route / Package</TableHead>
                    <TableHead className="text-right">Fare Value</TableHead>
                    <TableHead className="text-right">Credits / Disc.</TableHead>
                    <TableHead className="text-right">Customer Paid</TableHead>
                    <TableHead className="text-right">Net (After GST)</TableHead>
                    <TableHead className="text-right">Commission Earned</TableHead>
                    <TableHead>Status</TableHead>
                    {!pitchMode && <TableHead className="w-10" />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {state.transactions.map((tx) => {
                    const netExclGst = Math.round(tx.bookingAmount / 1.05);
                    const fareVal = tx.fareValue ?? tx.bookingAmount;
                    const creditsUsed = tx.wingCreditsUsed ?? Math.max(0, fareVal - tx.bookingAmount);
                    return (
                    <TableRow key={tx.id}>
                      <TableCell className="text-xs font-semibold">
                        {tx.customerLabel}
                        <span className="block text-[10px] font-normal text-muted-foreground">
                          {tx.dateLabel}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px]">
                          {tx.category}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">{tx.routeOrPackage}</TableCell>
                      <TableCell className="text-xs text-right text-muted-foreground">
                        ₹{fareVal.toLocaleString("en-IN")}
                      </TableCell>
                      <TableCell className="text-xs text-right text-amber-600 dark:text-amber-400">
                        {creditsUsed > 0 ? `-₹${creditsUsed.toLocaleString("en-IN")}` : "—"}
                      </TableCell>
                      <TableCell className="text-xs text-right font-medium">
                        ₹{tx.bookingAmount.toLocaleString("en-IN")}
                      </TableCell>
                      <TableCell className="text-xs text-right font-semibold">
                        ₹{netExclGst.toLocaleString("en-IN")}
                      </TableCell>
                      <TableCell className="text-xs text-right font-bold text-emerald-700 dark:text-emerald-400">
                        +₹{Number(tx.commissionEarned).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={`text-[10px] capitalize ${
                            tx.status === "paid"
                              ? "bg-green-100 text-green-700 border-green-200"
                              : tx.status === "approved"
                                ? "bg-blue-100 text-blue-700 border-blue-200"
                                : "bg-amber-100 text-amber-700 border-amber-200"
                          }`}
                        >
                          {tx.status}
                        </Badge>
                      </TableCell>
                      {!pitchMode && (
                        <TableCell>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            onClick={() => handleDeleteTransaction(tx.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── SECTION 2: CATEGORY-WISE POTENTIAL EARNINGS SIMULATOR ───────────── */}
      <Card className="rounded-2xl border shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[#005445]" />
                Category-Wise Partner Earnings Potential
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Showcase projected monthly &amp; annual partner earnings across Airport Wing, Local, Outstation &amp; Cab Packages — calculated transparently on net fare paid (after GST, discounts &amp; Wing Credits).
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(Object.keys(POTENTIAL_PRESETS) as Array<keyof typeof POTENTIAL_PRESETS>).map(
                (key) => (
                  <Button
                    key={key}
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={() => handleApplyPreset(key)}
                  >
                    {POTENTIAL_PRESETS[key].label}
                  </Button>
                )
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {/* Executive Potential Summary Banner */}
          <div className="rounded-2xl bg-gradient-to-r from-[#005445] to-[#003b30] text-white p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 flex-1 min-w-[260px]">
              <div>
                <p className="text-[11px] text-white/75">Est. Monthly Scans</p>
                <p className="text-xl font-extrabold">
                  {potentialTotals.scans.toLocaleString("en-IN")}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-white/75">Est. Monthly Bookings</p>
                <p className="text-xl font-extrabold">
                  {potentialTotals.bookings.toLocaleString("en-IN")}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#E5F76D]/90 font-semibold">
                  Partner Monthly Earnings
                </p>
                <p className="text-2xl font-black text-[#E5F76D]">
                  ₹{potentialTotals.monthlyEarnings.toLocaleString("en-IN")}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-white/75">Projected Annual Income</p>
                <p className="text-2xl font-black">
                  ₹{potentialTotals.annualEarnings.toLocaleString("en-IN")}
                </p>
              </div>
            </div>

            {!pitchMode && (
              <Button
                type="button"
                size="sm"
                onClick={handleSyncPotentialToDemo}
                className="bg-[#E5F76D] text-[#005445] hover:bg-[#E5F76D]/90 font-bold shrink-0"
              >
                Sync to Demo KPIs
              </Button>
            )}
          </div>

          {/* Visual Share Bar */}
          {potentialTotals.monthlyEarnings > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>Monthly Earnings Mix by Category</span>
                <span>
                  Gross Booking Volume: ₹
                  {potentialTotals.grossRevenue.toLocaleString("en-IN")}/mo
                </span>
              </div>
              <div className="h-3 w-full rounded-full overflow-hidden flex bg-muted">
                {potentialBreakdown.map((item) => {
                  const pct = (item.monthlyEarnings / potentialTotals.monthlyEarnings) * 100;
                  if (pct <= 0) return null;
                  return (
                    <div
                      key={item.id}
                      style={{ width: `${pct}%` }}
                      className={CATEGORY_META[item.id].barClass}
                      title={`${item.label}: ₹${item.monthlyEarnings.toLocaleString("en-IN")} (${Math.round(pct)}%)`}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* 4 Category Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {potentialBreakdown.map((cat) => {
              const meta = CATEGORY_META[cat.id];
              const Icon = meta.icon;
              const sharePct =
                potentialTotals.monthlyEarnings > 0
                  ? Math.round((cat.monthlyEarnings / potentialTotals.monthlyEarnings) * 100)
                  : 0;

              return (
                <div key={cat.id} className="rounded-xl border p-4 space-y-3 bg-card">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${meta.colorClass}`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold leading-tight">{cat.label}</h4>
                        <p className="text-[11px] text-muted-foreground">{cat.subtitle}</p>
                      </div>
                    </div>
                    <Badge variant="outline" className="text-[10px] shrink-0">
                      {sharePct}% share
                    </Badge>
                  </div>

                  {!pitchMode && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                      <div className="space-y-1">
                        <Label className="text-[10px] text-muted-foreground">Scans / mo</Label>
                        <Input
                          type="number"
                          className="h-7 text-xs"
                          value={cat.monthlyScans}
                          onChange={(e) =>
                            updatePotentialCat(cat.id, {
                              monthlyScans: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[10px] text-muted-foreground">Conv. (%)</Label>
                        <Input
                          type="number"
                          step="0.5"
                          className="h-7 text-xs"
                          value={cat.conversionPct}
                          onChange={(e) =>
                            updatePotentialCat(cat.id, {
                              conversionPct: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[10px] text-muted-foreground">Net Avg Fare (₹)</Label>
                        <Input
                          type="number"
                          className="h-7 text-xs"
                          value={cat.avgTicketInr}
                          onChange={(e) =>
                            updatePotentialCat(cat.id, {
                              avgTicketInr: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[10px] text-muted-foreground">Comm. (%)</Label>
                        <Input
                          type="number"
                          step="0.5"
                          className="h-7 text-xs"
                          value={cat.commissionPct}
                          onChange={(e) =>
                            updatePotentialCat(cat.id, {
                              commissionPct: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t text-xs">
                    <div>
                      <span className="text-[10px] text-muted-foreground block">
                        Est. Bookings
                      </span>
                      <span className="font-bold">{cat.monthlyBookings} / mo</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-muted-foreground block">
                        Monthly Earnings
                      </span>
                      <span className="font-extrabold text-[#005445] dark:text-[#E5F76D]">
                        ₹{cat.monthlyEarnings.toLocaleString("en-IN")}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-muted-foreground block">
                        Annual Potential
                      </span>
                      <span className="font-bold">
                        ₹{cat.annualEarnings.toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
