import { useCallback, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Database, RefreshCw, Rocket } from "lucide-react";
import {
  fetchMemberBookingsAndSavings,
  seedSampleStartupCommunityData,
  type StartupCommunityActivity,
  type StartupCommunitySettings,
  type StartupDiscountRule,
  type StartupMember,
  type StartupMemberBenefit,
  type StartupMembershipPlan,
  type StartupOrganisation,
  type StartupRedemption,
  type StartupSubscription,
  type StartupVerification,
} from "@/lib/startupCommunity";
import { StartupOverviewAndReports } from "./StartupOverviewAndReports";
import { StartupOrgsMembersTeams } from "./StartupOrgsMembersTeams";
import { StartupPlansSubsBenefits } from "./StartupPlansSubsBenefits";

export type StartupAdminTab =
  | "overview"
  | "organisations"
  | "members"
  | "plans"
  | "subscriptions"
  | "verification"
  | "benefits"
  | "teams"
  | "activities"
  | "reports"
  | "settings";

const TAB_ROUTES: Record<StartupAdminTab, string> = {
  overview: "/admin/startup-community",
  organisations: "/admin/startup-community/organisations",
  members: "/admin/startup-community/members",
  plans: "/admin/startup-community/plans",
  subscriptions: "/admin/startup-community/subscriptions",
  verification: "/admin/startup-community/verification",
  benefits: "/admin/startup-community/benefits",
  teams: "/admin/startup-community/teams",
  activities: "/admin/startup-community/activities",
  reports: "/admin/startup-community/reports",
  settings: "/admin/startup-community/settings",
};

const TAB_LABELS: Record<StartupAdminTab, string> = {
  overview: "Overview",
  organisations: "Organisations",
  members: "Members",
  plans: "Membership Plans",
  subscriptions: "Subscriptions",
  verification: "Verification",
  benefits: "Member Benefits",
  teams: "Team Management",
  activities: "Community Activities",
  reports: "Community Reports",
  settings: "Configuration",
};

export default function AdminStartupCommunity({
  defaultTab,
}: {
  defaultTab?: StartupAdminTab;
}) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [seeding, setSeeding] = useState(false);

  const resolvedTab: StartupAdminTab = (() => {
    if (defaultTab) return defaultTab;
    const match = (Object.entries(TAB_ROUTES) as [StartupAdminTab, string][]).find(
      ([, path]) => location.pathname === path
    );
    return match ? match[0] : "overview";
  })();

  const fetchAllStartupData = useCallback(async () => {
    const [orgRes, memRes, planRes, subRes, verRes, benRes, actRes, cfgRes, ruleRes, redRes] =
      await Promise.all([
        (supabase as any).from("startup_organisations").select("*").order("created_at", { ascending: false }),
        (supabase as any).from("startup_members").select("*").order("created_at", { ascending: false }),
        (supabase as any).from("startup_membership_plans").select("*").order("display_order", { ascending: true }),
        (supabase as any).from("startup_subscriptions").select("*").order("created_at", { ascending: false }),
        (supabase as any).from("startup_verifications").select("*").order("created_at", { ascending: false }),
        (supabase as any).from("startup_member_benefits").select("*").order("created_at", { ascending: false }),
        (supabase as any).from("startup_community_activities").select("*").order("event_date", { ascending: true }),
        (supabase as any).from("startup_community_settings").select("*").eq("id", 1).maybeSingle(),
        (supabase as any).from("startup_discount_rules").select("*").order("created_at", { ascending: true }),
        (supabase as any).from("startup_redemptions").select("*").order("created_at", { ascending: false }).limit(100),
      ]);

    const firstErr = [orgRes, memRes, planRes, subRes, verRes, benRes, actRes, cfgRes, ruleRes, redRes].find((r) => r.error)?.error;
    if (firstErr) {
      console.error("[AdminStartupCommunity] Query error:", firstErr);
      toast.error(firstErr.message || "Failed to load Startup Community data");
    }

    const rawOrgs = (orgRes.data || []) as any[];
    const rawMembers = (memRes.data || []) as any[];
    const rawPlans = (planRes.data || []) as StartupMembershipPlan[];
    const rawSubs = (subRes.data || []) as any[];
    const rawVerifs = (verRes.data || []) as any[];
    const rawRules = (ruleRes.data || []) as any[];
    const rawRedemptions = (redRes.data || []) as any[];

    const planMap = new Map(rawPlans.map((p) => [p.id, p]));

    const allUserIds = Array.from(
      new Set([
        ...rawOrgs.map((o) => o.founder_user_id),
        ...rawMembers.map((m) => m.user_id),
        ...rawSubs.map((s) => s.user_id),
        ...rawVerifs.map((v) => v.user_id),
        ...rawRedemptions.map((r) => r.user_id),
      ].filter(Boolean))
    );

    const profileMap = new Map<string, any>();
    if (allUserIds.length > 0) {
      const { data: profData } = await supabase
        .from("profiles")
        .select("id, full_name, phone, avatar_url")
        .in("id", allUserIds);
      (profData || []).forEach((p: any) => profileMap.set(p.id, p));
    }

    const organisations: StartupOrganisation[] = rawOrgs.map((o) => ({
      ...o,
      founder_profile: o.founder_user_id ? profileMap.get(o.founder_user_id) || null : null,
      plan: o.membership_plan_id ? planMap.get(o.membership_plan_id) || null : null,
    }));
    const orgMap = new Map(organisations.map((o) => [o.id, o]));

    const members: StartupMember[] = rawMembers.map((m) => ({
      ...m,
      profile: profileMap.get(m.user_id) || null,
      organisation: m.organisation_id ? orgMap.get(m.organisation_id) || null : null,
      plan: m.plan_id ? planMap.get(m.plan_id) || null : null,
    }));

    const subscriptions: StartupSubscription[] = rawSubs.map((s) => ({
      ...s,
      plan: s.plan_id ? planMap.get(s.plan_id) || null : null,
      organisation: s.organisation_id ? orgMap.get(s.organisation_id) || null : null,
      profile: s.user_id ? profileMap.get(s.user_id) || null : null,
    }));

    const verifications: StartupVerification[] = rawVerifs.map((v) => ({
      ...v,
      profile: profileMap.get(v.user_id) || null,
      organisation: v.organisation_id ? orgMap.get(v.organisation_id) || null : null,
    }));

    const discountRules: StartupDiscountRule[] = rawRules.map((r) => ({
      ...r,
      plan: r.plan_id ? planMap.get(r.plan_id) || null : null,
    }));

    const redemptions: StartupRedemption[] = rawRedemptions.map((r) => ({
      ...r,
      organisation: r.organisation_id ? orgMap.get(r.organisation_id) || null : null,
      plan: r.plan_id ? planMap.get(r.plan_id) || null : null,
      profile: profileMap.get(r.user_id) || null,
    }));

    const userIds = members.map((m) => m.user_id).filter(Boolean);
    const stats = await fetchMemberBookingsAndSavings(userIds);

    return {
      organisations,
      members,
      plans: rawPlans,
      subscriptions,
      verifications,
      benefits: (benRes.data || []) as StartupMemberBenefit[],
      activities: (actRes.data || []) as StartupCommunityActivity[],
      settings: (cfgRes.data || null) as StartupCommunitySettings | null,
      discountRules,
      redemptions,
      bookingStats: stats,
    };
  }, []);

  const { data, isFetching: loading, refetch } = useQuery({
    queryKey: ["admin-startup-community-all"],
    queryFn: fetchAllStartupData,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const organisations = data?.organisations ?? [];
  const members = data?.members ?? [];
  const plans = data?.plans ?? [];
  const subscriptions = data?.subscriptions ?? [];
  const verifications = data?.verifications ?? [];
  const benefits = data?.benefits ?? [];
  const activities = data?.activities ?? [];
  const settings = data?.settings ?? null;
  const discountRules = data?.discountRules ?? [];
  const redemptions = data?.redemptions ?? [];
  const bookingStats = data?.bookingStats ?? {
    totalBookings: 0,
    confirmedBookings: 0,
    totalSpend: 0,
    totalSavings: 0,
    byService: {} as Record<string, number>,
    recentBookings: [] as any[],
  };

  const loadAll = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const handleNavigateTab = (tab: string) => {
    const t = tab as StartupAdminTab;
    navigate(TAB_ROUTES[t] || TAB_ROUTES.overview);
  };

  const handleSeedSampleData = async () => {
    setSeeding(true);
    try {
      await seedSampleStartupCommunityData(user?.id);
      await refetch();
      toast.success("Sample organisations, members, benefits & activities loaded!");
    } catch (err: any) {
      toast.error(err?.message || "Failed to load sample data (ensure SQL migrations are applied)");
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Rocket className="h-5 w-5 text-emerald-900 dark:text-primary" />
            <h1 className="text-2xl font-bold tracking-tight">
              Startup Community — {TAB_LABELS[resolvedTab]}
            </h1>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Manage startup organisations, founders, membership plans, verifications, and mapped Xplorwing benefits.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start">
          <Button variant="outline" size="sm" onClick={handleSeedSampleData} disabled={seeding} className="gap-1.5">
            <Database className="h-3.5 w-3.5 text-emerald-900 dark:text-primary" />
            {seeding ? "Seeding..." : "Load Sample Data"}
          </Button>
          <Button variant="outline" size="sm" onClick={loadAll} disabled={loading} className="gap-1.5">
            <RefreshCw className={`h-3.5 w-3.5 text-emerald-900 dark:text-primary ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {(resolvedTab === "overview" || resolvedTab === "reports") && (
        <StartupOverviewAndReports
          mode={resolvedTab}
          organisations={organisations}
          members={members}
          plans={plans}
          subscriptions={subscriptions}
          verifications={verifications}
          redemptions={redemptions}
          bookingStats={bookingStats}
          onNavigateTab={handleNavigateTab}
        />
      )}

      {(resolvedTab === "organisations" ||
        resolvedTab === "members" ||
        resolvedTab === "verification" ||
        resolvedTab === "teams") && (
        <StartupOrgsMembersTeams
          tab={resolvedTab}
          organisations={organisations}
          members={members}
          plans={plans}
          subscriptions={subscriptions}
          verifications={verifications}
          onRefresh={loadAll}
        />
      )}

      {(resolvedTab === "plans" ||
        resolvedTab === "subscriptions" ||
        resolvedTab === "benefits" ||
        resolvedTab === "activities" ||
        resolvedTab === "settings") && (
        <StartupPlansSubsBenefits
          tab={resolvedTab}
          plans={plans}
          subscriptions={subscriptions}
          benefits={benefits}
          discountRules={discountRules}
          activities={activities}
          settings={settings}
          members={members}
          organisations={organisations}
          onRefresh={loadAll}
        />
      )}
    </div>
  );
}
