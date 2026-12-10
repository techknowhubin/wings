import { useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  IndianRupee,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import {
  ORGANISATION_TYPE_LABELS,
  PERSONA_TYPE_LABELS,
  type OrganisationType,
  type MemberPersonaType,
  type StartupMember,
  type StartupMembershipPlan,
  type StartupOrganisation,
  type StartupRedemption,
  type StartupSubscription,
  type StartupVerification,
} from "@/lib/startupCommunity";

interface Props {
  mode: "overview" | "reports";
  organisations: StartupOrganisation[];
  members: StartupMember[];
  plans: StartupMembershipPlan[];
  subscriptions: StartupSubscription[];
  verifications: StartupVerification[];
  redemptions: StartupRedemption[];
  bookingStats: {
    totalBookings: number;
    confirmedBookings: number;
    totalSpend: number;
    totalSavings: number;
    byService: Record<string, number>;
    recentBookings: any[];
  };
  onNavigateTab: (tab: string) => void;
}

export function StartupOverviewAndReports({
  mode,
  organisations,
  members,
  plans,
  subscriptions,
  verifications,
  redemptions,
  bookingStats,
  onNavigateTab,
}: Props) {
  const metrics = useMemo(() => {
    const individualFounders = members.filter(
      (m) => m.member_role === "founder" && !m.organisation_id
    ).length;
    const linkedTeamMembers = members.filter((m) => Boolean(m.organisation_id)).length;
    const activeMemberships = members.filter((m) =>
      ["active", "trial"].includes(m.membership_status)
    ).length;
    const trialMemberships = subscriptions.filter((s) => s.status === "trial").length;
    const paidSubs = subscriptions.filter(
      (s) => s.status === "active" && s.payment_status === "paid"
    );
    const pendingVerifications = verifications.filter((v) =>
      ["submitted", "under_review", "info_required"].includes(v.status)
    ).length;

    const now = Date.now();
    const in14Days = now + 14 * 86400_000;
    const expiringMemberships = subscriptions.filter((s) => {
      if (!s.expires_at || !["active", "trial", "grace"].includes(s.status)) return false;
      const exp = new Date(s.expires_at).getTime();
      return exp >= now && exp <= in14Days;
    }).length;

    const subscriptionRevenue = paidSubs.reduce(
      (sum, s) => sum + Number(s.amount || 0),
      0
    );

    const tierCounts: Record<string, number> = {};
    for (const p of plans) tierCounts[p.name] = 0;
    for (const m of members) {
      const pName = m.plan?.name || m.membership_tier || "Unassigned";
      tierCounts[pName] = (tierCounts[pName] || 0) + 1;
    }

    const totalTrials = subscriptions.filter(
      (s) => s.billing_cycle === "trial" || s.status === "trial"
    ).length;
    const trialConversionRate =
      totalTrials + paidSubs.length > 0
        ? Math.round((paidSubs.length / (totalTrials + paidSubs.length)) * 100)
        : 0;

    const avgSavings =
      activeMemberships > 0
        ? Math.round(bookingStats.totalSavings / activeMemberships)
        : 0;

    const orgTypeCounts: Record<string, number> = {};
    for (const o of organisations) {
      const t = ORGANISATION_TYPE_LABELS[(o.organisation_type || "startup") as OrganisationType] || "Startup";
      orgTypeCounts[t] = (orgTypeCounts[t] || 0) + 1;
    }

    const personaCounts: Record<string, number> = {};
    for (const m of members) {
      const p = PERSONA_TYPE_LABELS[(m.persona_type || "founder") as MemberPersonaType] || "Founder";
      personaCounts[p] = (personaCounts[p] || 0) + 1;
    }

    return {
      totalStartups: organisations.length + individualFounders,
      individualFounders,
      totalOrganisations: organisations.length,
      linkedTeamMembers,
      activeMemberships,
      trialMemberships,
      paidSubscriptions: paidSubs.length,
      pendingVerifications,
      expiringMemberships,
      subscriptionRevenue,
      tierCounts,
      orgTypeCounts,
      personaCounts,
      trialConversionRate,
      avgSavings,
    };
  }, [organisations, members, plans, subscriptions, verifications, bookingStats]);

  const handleExportCsv = () => {
    const rows = [
      ["Metric", "Value"],
      ["Total Startups & Individual Enablers", String(metrics.totalStartups)],
      ["Total Organisations", String(metrics.totalOrganisations)],
      ["Active Memberships", String(metrics.activeMemberships)],
      ["Paid Subscriptions", String(metrics.paidSubscriptions)],
      ["Subscription Revenue (INR)", String(metrics.subscriptionRevenue)],
      ["Trial-to-Paid Conversion (%)", String(metrics.trialConversionRate)],
      ["Confirmed Member Bookings", String(bookingStats.confirmedBookings)],
      ["Confirmed Member Spend (INR)", String(Math.round(bookingStats.totalSpend))],
      ["Total Member Savings (INR)", String(Math.round(bookingStats.totalSavings))],
      ["Average Savings per Active Member (INR)", String(metrics.avgSavings)],
    ];
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `xplorwing-startup-community-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (mode === "overview") {
    const kpis = [
      { label: "Total Registered Startups", value: metrics.totalStartups, icon: Sparkles, tab: "organisations" },
      { label: "Individual Founders", value: metrics.individualFounders, icon: UserCheck, tab: "members" },
      { label: "Organisation Accounts", value: metrics.totalOrganisations, icon: Building2, tab: "organisations" },
      { label: "Linked Team Members", value: metrics.linkedTeamMembers, icon: Users, tab: "teams" },
      { label: "Active Memberships", value: metrics.activeMemberships, icon: CheckCircle2, tab: "members" },
      { label: "Free Trial Memberships", value: metrics.trialMemberships, icon: Clock, tab: "subscriptions" },
      { label: "Paid Subscriptions", value: metrics.paidSubscriptions, icon: CreditCard, tab: "subscriptions" },
      { label: "Pending Verifications", value: metrics.pendingVerifications, icon: ShieldAlert, tab: "verification" },
      { label: "Expiring (14 Days)", value: metrics.expiringMemberships, icon: Clock, tab: "subscriptions" },
      {
        label: "Subscription Revenue",
        value: `₹${metrics.subscriptionRevenue.toLocaleString("en-IN")}`,
        icon: IndianRupee,
        tab: "subscriptions",
      },
      {
        label: "Total Member Bookings",
        value: bookingStats.confirmedBookings,
        icon: TrendingUp,
        tab: "reports",
      },
      {
        label: "Member Savings Generated",
        value: `₹${Math.round(bookingStats.totalSavings).toLocaleString("en-IN")}`,
        icon: IndianRupee,
        tab: "reports",
      },
    ];

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {kpis.map((k) => {
            const Icon = k.icon;
            return (
              <Card
                key={k.label}
                className="cursor-pointer hover:border-primary/50 transition-colors"
                onClick={() => onNavigateTab(k.tab)}
              >
                <CardContent className="p-4 flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-muted-foreground font-medium">{k.label}</p>
                    <p className="text-2xl font-bold text-foreground mt-1">{k.value}</p>
                  </div>
                  <div className="h-9 w-9 rounded-lg bg-emerald-950/10 text-emerald-900 dark:bg-primary/15 dark:text-primary flex items-center justify-center shrink-0">
                    <Icon className="h-4 w-4" />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Tier Distribution</CardTitle>
              <CardDescription>Active and pending members across membership plans</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {Object.entries(metrics.tierCounts).map(([tier, count]) => (
                <div key={tier} className="flex items-center justify-between text-sm">
                  <span className="font-medium text-foreground">{tier}</span>
                  <Badge variant="secondary">{count} members</Badge>
                </div>
              ))}
              {Object.keys(metrics.tierCounts).length === 0 && (
                <p className="text-sm text-muted-foreground">No members enrolled yet.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recent Member Bookings (Existing Bookings)</CardTitle>
              <CardDescription>
                Live records pulled from Xplorwing bookings & package_bookings
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {bookingStats.recentBookings.slice(0, 6).map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between text-xs border-b border-border pb-2 last:border-0 last:pb-0"
                >
                  <div>
                    <p className="font-semibold capitalize text-foreground">
                      {b.listing_type || "booking"} · {b.booking_status}
                    </p>
                    <p className="text-muted-foreground">
                      {new Date(b.created_at).toLocaleDateString("en-IN")}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-foreground">
                      ₹{Number(b.total_price || 0).toLocaleString("en-IN")}
                    </p>
                    <Badge variant="outline" className="text-[10px] capitalize">
                      {b.payment_status}
                    </Badge>
                  </div>
                </div>
              ))}
              {bookingStats.recentBookings.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No linked member bookings recorded yet.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // Reports Mode
  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={handleExportCsv} className="gap-1.5">
          <Download className="h-4 w-4" /> Export CSV Report
        </Button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Trial-to-Paid Conversion</p>
            <p className="text-2xl font-bold mt-1">{metrics.trialConversionRate}%</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Membership Revenue</p>
            <p className="text-2xl font-bold mt-1">
              ₹{metrics.subscriptionRevenue.toLocaleString("en-IN")}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Confirmed Member Spend</p>
            <p className="text-2xl font-bold mt-1">
              ₹{Math.round(bookingStats.totalSpend).toLocaleString("en-IN")}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Avg Savings / Active Member</p>
            <p className="text-2xl font-bold mt-1">
              ₹{metrics.avgSavings.toLocaleString("en-IN")}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Bookings by Service Category</CardTitle>
            <CardDescription>Aggregated from existing Xplorwing booking records</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {Object.entries(bookingStats.byService).map(([service, count]) => (
              <div key={service} className="flex items-center justify-between text-sm">
                <span className="capitalize font-medium">{service}</span>
                <Badge variant="secondary">{count} bookings</Badge>
              </div>
            ))}
            {Object.keys(bookingStats.byService).length === 0 && (
              <p className="text-sm text-muted-foreground">No service bookings yet.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Growth & Renewal Summary</CardTitle>
            <CardDescription>Organisations, members, and subscription health</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Organisations</span>
              <span className="font-semibold">{metrics.totalOrganisations}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Members (Founders + Team)</span>
              <span className="font-semibold">{members.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Member Discounts & Credits</span>
              <span className="font-semibold">
                ₹{Math.round(bookingStats.totalSavings).toLocaleString("en-IN")}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Expiring Within 14 Days</span>
              <span className="font-semibold">{metrics.expiringMemberships}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Tier 1 — Individual Personas</CardTitle>
            <CardDescription>Founders, Mentors, Angel Investors & Advisors</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {Object.entries(metrics.personaCounts).map(([persona, count]) => (
              <div key={persona} className="flex items-center justify-between text-sm">
                <span className="font-medium">{persona}</span>
                <Badge variant="secondary">{count}</Badge>
              </div>
            ))}
            {Object.keys(metrics.personaCounts).length === 0 && (
              <p className="text-sm text-muted-foreground">No members enrolled yet.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Tier 2/3 — Organisation Types</CardTitle>
            <CardDescription>Startups, VC Firms, Accelerators & Ecosystem Enablers</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {Object.entries(metrics.orgTypeCounts).map(([orgType, count]) => (
              <div key={orgType} className="flex items-center justify-between text-sm">
                <span className="font-medium">{orgType}</span>
                <Badge variant="secondary">{count}</Badge>
              </div>
            ))}
            {Object.keys(metrics.orgTypeCounts).length === 0 && (
              <p className="text-sm text-muted-foreground">No organisations registered yet.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Module F — Booking & Redemption Tracking */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Booking & Redemption Tracking</CardTitle>
          <CardDescription>
            Every booking redeemed using a Startup Community membership privilege
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {redemptions.slice(0, 20).map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border rounded-lg px-3 py-2">
              <div>
                <p className="font-semibold text-foreground">
                  {r.profile?.full_name || "Member"} · {r.organisation?.name || "Individual"} ({r.plan?.name || "Tier"})
                </p>
                <p className="text-muted-foreground capitalize">
                  {r.service_category.replace(/_/g, " ")} · Ref: {r.booking_ref || r.booking_id?.slice(0, 8) || "—"}
                </p>
              </div>
              <div className="text-right">
                <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                  Saved ₹{Number(r.membership_discount_amount || 0).toLocaleString("en-IN")}
                </p>
                <p className="text-muted-foreground">
                  Paid ₹{Number(r.final_amount_paid || 0).toLocaleString("en-IN")} / ₹{Number(r.original_amount || 0).toLocaleString("en-IN")}
                </p>
              </div>
            </div>
          ))}
          {redemptions.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No membership discount redemptions recorded yet.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
