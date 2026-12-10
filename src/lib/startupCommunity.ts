import { supabase } from "@/integrations/supabase/client";
import { createNotification } from "@/lib/supabase-helpers";

export interface StartupMembershipPlan {
  id: string;
  name: string;
  code: string;
  description: string | null;
  eligibility: string | null;
  min_team_size: number;
  max_team_size: number | null;
  monthly_price: number | null;
  annual_price: number;
  employee_limit: number | null;
  duration_days: number;
  trial_eligible: boolean;
  trial_days: number;
  included_benefits: string[];
  status: "active" | "inactive" | "archived";
  display_order: number;
  created_at: string;
  updated_at: string;
}

export type OrganisationType =
  | "startup"
  | "vc_firm"
  | "angel_network"
  | "incubator_accelerator"
  | "ecosystem_enabler";

export type MemberPersonaType =
  | "founder"
  | "mentor"
  | "angel_investor"
  | "advisor"
  | "fractional_cxo"
  | "vc_partner"
  | "enabler_team"
  | "startup_team";

export const ORGANISATION_TYPE_LABELS: Record<OrganisationType, string> = {
  startup: "Startup",
  vc_firm: "VC Firm / Micro-VC",
  angel_network: "Angel Network",
  incubator_accelerator: "Incubator / Accelerator",
  ecosystem_enabler: "Ecosystem Enabler",
};

export const PERSONA_TYPE_LABELS: Record<MemberPersonaType, string> = {
  founder: "Founder",
  mentor: "Mentor",
  angel_investor: "Angel Investor",
  advisor: "Advisor",
  fractional_cxo: "Fractional CXO",
  vc_partner: "VC / Fund Partner",
  enabler_team: "Enabler Team Member",
  startup_team: "Startup Team Member",
};

export interface StartupOrganisation {
  id: string;
  name: string;
  org_identifier: string;
  organisation_type?: OrganisationType;
  founder_user_id: string | null;
  industry: string | null;
  startup_stage: string | null;
  team_size: number;
  website: string | null;
  location: string | null;
  incorporation_number: string | null;
  registration_status: "registered" | "pending" | "incomplete";
  membership_plan_id: string | null;
  verification_status: "submitted" | "under_review" | "info_required" | "approved" | "rejected";
  account_status: "active" | "suspended" | "inactive";
  created_at: string;
  updated_at: string;
  founder_profile?: { id: string; full_name: string | null; phone: string | null } | null;
  plan?: StartupMembershipPlan | null;
}

export interface StartupMember {
  id: string;
  user_id: string;
  organisation_id: string | null;
  plan_id: string | null;
  member_code?: string | null;
  member_role: "founder" | "org_admin" | "member";
  persona_type?: MemberPersonaType;
  membership_tier: string | null;
  verification_status: "submitted" | "under_review" | "info_required" | "approved" | "rejected";
  membership_status: "active" | "trial" | "expired" | "suspended" | "pending";
  invited_email: string | null;
  invite_status: "accepted" | "invited" | "removed";
  joined_at: string;
  created_at: string;
  profile?: { id: string; full_name: string | null; phone: string | null; avatar_url?: string | null } | null;
  organisation?: StartupOrganisation | null;
  plan?: StartupMembershipPlan | null;
}

export interface StartupSubscription {
  id: string;
  member_id: string | null;
  organisation_id: string | null;
  user_id: string | null;
  plan_id: string;
  billing_cycle: "monthly" | "annual" | "trial";
  status: "trial" | "active" | "grace" | "expired" | "cancelled" | "pending";
  amount: number;
  currency: string;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  payment_status: "pending" | "paid" | "failed" | "refunded" | "free_trial";
  starts_at: string;
  renewal_date: string | null;
  expires_at: string | null;
  trial_ends_at: string | null;
  grace_ends_at: string | null;
  cancelled_at: string | null;
  notes: string | null;
  created_at: string;
  plan?: StartupMembershipPlan | null;
  organisation?: StartupOrganisation | null;
  profile?: { id: string; full_name: string | null; phone: string | null } | null;
}

export interface StartupVerification {
  id: string;
  organisation_id: string | null;
  member_id: string | null;
  user_id: string;
  applicant_type: "individual_founder" | "organisation";
  enabler_category?: string | null;
  status: "submitted" | "under_review" | "info_required" | "approved" | "rejected";
  company_name: string | null;
  website_or_linkedin: string | null;
  pitch_or_proof_url: string | null;
  supporting_notes: string | null;
  admin_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  profile?: { id: string; full_name: string | null; phone: string | null } | null;
  organisation?: StartupOrganisation | null;
}

export interface ExistingOfferCouponItem {
  id: string;
  source_table: "host_coupons" | "public_coupons" | "coupons";
  code: string;
  title: string;
  discountLabel: string;
  services: string[];
  isActive: boolean;
}

export interface StartupMemberBenefit {
  id: string;
  benefit_kind: "coupon_offer" | "privilege";
  source_table: "host_coupons" | "public_coupons" | "coupons" | null;
  source_coupon_id: string | null;
  title: string;
  description: string | null;
  privilege_category: string | null;
  eligible_plan_ids: string[];
  eligible_services: string[];
  eligibility_conditions: string | null;
  tier_restrictions: string | null;
  is_active: boolean;
  created_at: string;
  coupon_meta?: ExistingOfferCouponItem | null;
}

export interface StartupCommunityActivity {
  id: string;
  title: string;
  activity_type: "founder_meetup" | "networking" | "community_gathering" | "team_outing" | "founder_travel";
  description: string | null;
  location: string | null;
  event_date: string | null;
  capacity: number | null;
  eligible_plan_ids: string[];
  requires_travel_booking: boolean;
  linked_package_id: string | null;
  status: "upcoming" | "open" | "completed" | "cancelled";
  created_at: string;
}

export interface StartupCommunitySettings {
  id: number;
  intro_free_access_days: number;
  intro_pass_discount_ceiling?: number;
  intro_pass_eligibility?: "all_registrants" | "founder_tier_only" | "first_100_startups";
  growth_default_employee_limit?: number;
  trial_enabled: boolean;
  default_plan_id: string | null;
  require_verification_for_benefits: boolean;
  allow_individual_founder_without_incorporation: boolean;
  enforce_team_size_limits: boolean;
  renewal_reminder_days: number;
  membership_policies: string | null;
  access_rules: Record<string, unknown>;
}

export interface StartupDiscountRule {
  id: string;
  plan_id: string;
  service_category: "outstation_cabs" | "airport_transfers" | "local_rentals" | "packages" | "experiences";
  discount_type: "percentage" | "fixed_amount" | "fixed_member_fare" | "free_addon" | "wing_credits_cashback" | "buy_more_save_more";
  discount_value: number;
  max_discount_amount: number | null;
  min_booking_amount: number;
  applicable_cities: string[];
  usage_limit_per_month: number | null;
  allow_coupon_stacking: boolean;
  is_active: boolean;
  notes: string | null;
  plan?: StartupMembershipPlan | null;
}

export interface StartupRedemption {
  id: string;
  organisation_id: string | null;
  member_id: string | null;
  user_id: string;
  plan_id: string | null;
  booking_id: string | null;
  booking_ref: string | null;
  service_category: string;
  original_amount: number;
  membership_discount_amount: number;
  coupon_discount_amount: number;
  final_amount_paid: number;
  booking_status: string;
  created_at: string;
  organisation?: StartupOrganisation | null;
  plan?: StartupMembershipPlan | null;
  profile?: { id: string; full_name: string | null; phone: string | null } | null;
}

export const DISCOUNT_SERVICE_CATEGORIES = [
  { id: "outstation_cabs", label: "Outstation Cabs" },
  { id: "airport_transfers", label: "Airport & Station Transfers" },
  { id: "local_rentals", label: "Local Hourly Rentals" },
  { id: "packages", label: "Packages" },
  { id: "experiences", label: "Experiences" },
] as const;

export const SERVICE_CATEGORY_OPTIONS = [
  { id: "cabs", label: "Cabs (Airport / Local / Outstation)" },
  { id: "cab_packages", label: "Cab Packages" },
  { id: "stays", label: "Stays & Homestays" },
  { id: "hotels", label: "Hotels & Resorts" },
  { id: "experiences", label: "Experiences & Flocks" },
  { id: "cars_bikes", label: "Self-Drive Cars & Bikes" },
] as const;

export async function recordStartupAuditLog(
  entityType: string,
  entityId: string | null,
  action: string,
  actorId: string | null,
  metadata: Record<string, unknown> = {}
) {
  try {
    await (supabase as any).from("startup_audit_logs").insert({
      entity_type: entityType,
      entity_id: entityId,
      action,
      actor_id: actorId,
      metadata,
    });
  } catch (err) {
    console.warn("[StartupCommunity] audit log failed:", err);
  }
}

/**
 * Reuse existing Xplorwing Offers & Coupons modules (host_coupons, public_coupons, coupons).
 * Never duplicates coupon code generation or discount validation.
 */
export async function fetchExistingOffersAndCoupons(): Promise<ExistingOfferCouponItem[]> {
  const results: ExistingOfferCouponItem[] = [];
  const [hostRes, pubRes, expRes] = await Promise.allSettled([
    (supabase as any).from("host_coupons").select("id, code, discount_type, discount_value, discount_percent, is_enabled, is_active, listing_types").order("created_at", { ascending: false }).limit(100),
    (supabase as any).from("public_coupons").select("id, code, title, discount_type, discount_value, discount_percent, is_active, listing_types").limit(100),
    (supabase as any).from("coupons").select("id, code, title, discount_type, discount_value, is_active").order("created_at", { ascending: false }).limit(100),
  ]);

  if (hostRes.status === "fulfilled" && Array.isArray(hostRes.value.data)) {
    for (const c of hostRes.value.data) {
      const pct = c.discount_percent ?? (c.discount_type === "percent" ? c.discount_value : null);
      const flat = c.discount_type === "flat" ? c.discount_value : null;
      results.push({
        id: c.id,
        source_table: "host_coupons",
        code: c.code,
        title: `VIP / Host Coupon: ${c.code}`,
        discountLabel: pct ? `${pct}% OFF` : flat ? `₹${flat} OFF` : "Special Offer",
        services: Array.isArray(c.listing_types) ? c.listing_types : [],
        isActive: c.is_enabled !== false && c.is_active !== false,
      });
    }
  }

  if (pubRes.status === "fulfilled" && Array.isArray(pubRes.value.data)) {
    for (const c of pubRes.value.data) {
      const pct = c.discount_percent ?? (c.discount_type === "percent" ? c.discount_value : null);
      const flat = c.discount_type === "flat" ? c.discount_value : null;
      results.push({
        id: c.id,
        source_table: "public_coupons",
        code: c.code,
        title: c.title || `Public Offer: ${c.code}`,
        discountLabel: pct ? `${pct}% OFF` : flat ? `₹${flat} OFF` : "Offer",
        services: Array.isArray(c.listing_types) ? c.listing_types : [],
        isActive: c.is_active !== false,
      });
    }
  }

  if (expRes.status === "fulfilled" && Array.isArray(expRes.value.data)) {
    for (const c of expRes.value.data) {
      results.push({
        id: c.id,
        source_table: "coupons",
        code: c.code,
        title: c.title || `Experience Coupon: ${c.code}`,
        discountLabel:
          c.discount_type === "percentage" || c.discount_type === "percent"
            ? `${c.discount_value}% OFF`
            : `₹${c.discount_value} OFF`,
        services: ["experiences"],
        isActive: c.is_active !== false,
      });
    }
  }

  return results;
}

/**
 * Retrieve booking and savings analytics from existing bookings + package_bookings tables
 * for a list of Xplorwing user IDs belonging to Startup Community members.
 */
export async function fetchMemberBookingsAndSavings(userIds: string[]) {
  const cleanIds = Array.from(new Set(userIds.filter(Boolean)));
  if (cleanIds.length === 0) {
    return {
      totalBookings: 0,
      confirmedBookings: 0,
      totalSpend: 0,
      totalSavings: 0,
      byService: {} as Record<string, number>,
      recentBookings: [] as any[],
    };
  }

  const [bRes, pRes] = await Promise.all([
    supabase
      .from("bookings")
      .select("id, user_id, listing_type, total_price, wing_credits_used, booking_status, payment_status, notes, created_at, start_date")
      .in("user_id", cleanIds)
      .order("created_at", { ascending: false })
      .limit(500),
    (supabase as any)
      .from("package_bookings")
      .select("id, user_id, total_amount, amount_paid, discount_amount, booking_status, payment_status, created_at, travel_date")
      .in("user_id", cleanIds)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  const bookings = (bRes.data || []) as any[];
  const pkgBookings = (pRes.data || []) as any[];

  let confirmedBookings = 0;
  let totalSpend = 0;
  let totalSavings = 0;
  const byService: Record<string, number> = {};

  for (const b of bookings) {
    const payOk = ["paid", "completed", "captured", "success"].includes(String(b.payment_status || "").toLowerCase());
    const statusOk = ["confirmed", "completed"].includes(String(b.booking_status || "").toLowerCase());
    const svc = String(b.listing_type || "other");
    byService[svc] = (byService[svc] || 0) + 1;

    if (payOk && statusOk) {
      confirmedBookings += 1;
      totalSpend += Number(b.total_price || 0);
      totalSavings += Number(b.wing_credits_used || 0);
      try {
        if (b.notes) {
          const parsed = JSON.parse(b.notes);
          totalSavings += Number(parsed?.pricing?.couponDiscount || 0) + Number(parsed?.pricing?.hostDiscount || 0);
        }
      } catch {
        /* ignore plain notes */
      }
    }
  }

  for (const pb of pkgBookings) {
    const payOk = ["paid", "completed", "captured", "success"].includes(String(pb.payment_status || "").toLowerCase());
    const statusOk = ["confirmed", "completed"].includes(String(pb.booking_status || "").toLowerCase());
    byService["experiences"] = (byService["experiences"] || 0) + 1;
    if (payOk && statusOk) {
      confirmedBookings += 1;
      totalSpend += Number(pb.amount_paid ?? pb.total_amount ?? 0);
      totalSavings += Number(pb.discount_amount || 0);
    }
  }

  const recentBookings = [
    ...bookings.map((b) => ({ ...b, source: "bookings" })),
    ...pkgBookings.map((pb) => ({
      ...pb,
      listing_type: "experiences",
      total_price: pb.amount_paid ?? pb.total_amount,
      source: "package_bookings",
    })),
  ]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 50);

  return {
    totalBookings: bookings.length + pkgBookings.length,
    confirmedBookings,
    totalSpend,
    totalSavings,
    byService,
    recentBookings,
  };
}

export async function notifyStartupUser(
  userId: string,
  title: string,
  message: string,
  link = "/startup-community"
) {
  try {
    await createNotification({
      user_id: userId,
      title,
      message,
      type: "system",
      link,
    });
  } catch (err) {
    console.warn("[StartupCommunity] notification failed:", err);
  }
}

/**
 * Fetches the logged-in user's active Startup Community membership, org, subscription & mapped benefits.
 */
export async function fetchUserStartupDashboard(userId: string) {
  const [memberRes, plansRes, benefitsRes, activitiesRes, settingsRes, rulesRes] = await Promise.all([
    (supabase as any)
      .from("startup_members")
      .select("*, organisation:startup_organisations(*), plan:startup_membership_plans(*)")
      .eq("user_id", userId)
      .maybeSingle(),
    (supabase as any)
      .from("startup_membership_plans")
      .select("*")
      .eq("status", "active")
      .order("display_order", { ascending: true }),
    (supabase as any)
      .from("startup_member_benefits")
      .select("*")
      .eq("is_active", true)
      .order("created_at", { ascending: false }),
    (supabase as any)
      .from("startup_community_activities")
      .select("*")
      .in("status", ["upcoming", "open"])
      .order("event_date", { ascending: true }),
    (supabase as any).from("startup_community_settings").select("*").eq("id", 1).maybeSingle(),
    (supabase as any).from("startup_discount_rules").select("*").eq("is_active", true),
  ]);

  const member: StartupMember | null = memberRes.data || null;
  let subscriptions: StartupSubscription[] = [];
  let teamMembers: StartupMember[] = [];
  let verifications: StartupVerification[] = [];
  let redemptions: StartupRedemption[] = [];

  if (member) {
    const [subRes, verRes, redRes] = await Promise.all([
      (supabase as any)
        .from("startup_subscriptions")
        .select("*, plan:startup_membership_plans(*)")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
      (supabase as any)
        .from("startup_verifications")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
      (supabase as any)
        .from("startup_redemptions")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
    ]);
    subscriptions = subRes.data || [];
    verifications = verRes.data || [];
    redemptions = redRes.data || [];

    if (member.organisation_id) {
      const { data: teamData } = await (supabase as any)
        .from("startup_members")
        .select("*, profile:profiles(id, full_name, phone, avatar_url)")
        .eq("organisation_id", member.organisation_id)
        .neq("invite_status", "removed");
      teamMembers = teamData || [];
    }
  }

  const rawBenefits = (benefitsRes.data || []) as StartupMemberBenefit[];
  const existingOffers = await fetchExistingOffersAndCoupons();
  const offerMap = new Map(existingOffers.map((o) => [`${o.source_table}::${o.id}`, o]));
  const enrichedBenefits = rawBenefits.map((b) => ({
    ...b,
    coupon_meta:
      b.benefit_kind === "coupon_offer" && b.source_table && b.source_coupon_id
        ? offerMap.get(`${b.source_table}::${b.source_coupon_id}`) || null
        : null,
  }));

  return {
    member,
    plans: (plansRes.data || []) as StartupMembershipPlan[],
    benefits: enrichedBenefits,
    activities: (activitiesRes.data || []) as StartupCommunityActivity[],
    settings: (settingsRes.data || null) as StartupCommunitySettings | null,
    discountRules: (rulesRes.data || []) as StartupDiscountRule[],
    subscriptions,
    teamMembers,
    verifications,
    redemptions,
  };
}

/**
 * Resolves Startup Community mapped coupon codes eligible for a logged-in user at checkout.
 */
export async function fetchUserStartupEligibleCoupons(userId: string) {
  try {
    const { data: member } = await (supabase as any)
      .from("startup_members")
      .select("id, plan_id, membership_status, verification_status")
      .eq("user_id", userId)
      .maybeSingle();

    if (!member || !["active", "trial"].includes(member.membership_status)) {
      return { member: null, coupons: [] as ExistingOfferCouponItem[] };
    }

    const { data: cfg } = await (supabase as any)
      .from("startup_community_settings")
      .select("require_verification_for_benefits")
      .eq("id", 1)
      .maybeSingle();

    if (cfg?.require_verification_for_benefits && member.verification_status !== "approved") {
      return { member, coupons: [] as ExistingOfferCouponItem[] };
    }

    const [benefitsRes, existingOffers] = await Promise.all([
      (supabase as any)
        .from("startup_member_benefits")
        .select("*")
        .eq("is_active", true)
        .eq("benefit_kind", "coupon_offer"),
      fetchExistingOffersAndCoupons(),
    ]);

    const offerMap = new Map(existingOffers.map((o) => [`${o.source_table}::${o.id}`, o]));
    const eligibleCoupons: ExistingOfferCouponItem[] = [];

    for (const b of (benefitsRes.data || []) as StartupMemberBenefit[]) {
      const planMatch =
        !Array.isArray(b.eligible_plan_ids) ||
        b.eligible_plan_ids.length === 0 ||
        (member.plan_id && b.eligible_plan_ids.includes(member.plan_id));
      if (!planMatch || !b.source_table || !b.source_coupon_id) continue;
      const meta = offerMap.get(`${b.source_table}::${b.source_coupon_id}`);
      if (meta && meta.isActive) {
        eligibleCoupons.push(meta);
      }
    }

    return { member, coupons: eligibleCoupons };
  } catch (err) {
    console.warn("[StartupCommunity] fetchUserStartupEligibleCoupons failed:", err);
    return { member: null, coupons: [] as ExistingOfferCouponItem[] };
  }
}

/**
 * Seeds sample Organisations, Member Benefits, and Community Activities from the Admin Panel.
 */
export async function seedSampleStartupCommunityData(currentUserId?: string | null) {
  const { data: plans } = await (supabase as any)
    .from("startup_membership_plans")
    .select("id, code, name")
    .order("display_order", { ascending: true });

  const allPlanIds = (plans || []).map((p: any) => p.id);
  const teamPlan = (plans || []).find((p: any) => p.code === "STARTUP_TEAM") || plans?.[0];
  const growthPlan = (plans || []).find((p: any) => p.code === "GROWTH") || plans?.[0];

  const { data: existingOrgs } = await (supabase as any)
    .from("startup_organisations")
    .select("id, org_identifier")
    .in("org_identifier", ["techknowhub-ecosystem", "apex-ai-labs"]);

  const existingIds = new Set((existingOrgs || []).map((o: any) => o.org_identifier));
  let firstOrgId: string | null = existingOrgs?.[0]?.id || null;

  if (!existingIds.has("techknowhub-ecosystem")) {
    const { data: org1 } = await (supabase as any)
      .from("startup_organisations")
      .insert({
        name: "TechKnowHub Ecosystem",
        org_identifier: "techknowhub-ecosystem",
        organisation_type: "ecosystem_enabler",
        founder_user_id: currentUserId || null,
        industry: "Startup Ecosystem & Venture Building",
        startup_stage: "Series A+",
        team_size: 15,
        website: "https://techknowhub.in",
        location: "Bengaluru",
        membership_plan_id: growthPlan?.id || null,
        verification_status: "approved",
        account_status: "active",
      })
      .select("id")
      .maybeSingle();
    if (org1?.id) firstOrgId = org1.id;
  }

  if (!existingIds.has("apex-ai-labs")) {
    await (supabase as any).from("startup_organisations").insert({
      name: "Apex AI Labs",
      org_identifier: "apex-ai-labs",
      organisation_type: "startup",
      industry: "Artificial Intelligence / SaaS",
      startup_stage: "Seed",
      team_size: 6,
      website: "https://apexailabs.example.com",
      location: "Bengaluru",
      membership_plan_id: teamPlan?.id || null,
      verification_status: "approved",
      account_status: "active",
    });
  }

  // Link up to 2 existing Xplorwing profiles if no members exist yet
  const { count: memCount } = await (supabase as any)
    .from("startup_members")
    .select("id", { count: "exact", head: true });
  if ((memCount || 0) === 0) {
    const { data: sampleProfiles } = await supabase
      .from("profiles")
      .select("id")
      .limit(2);
    if (sampleProfiles && sampleProfiles.length > 0) {
      for (let i = 0; i < sampleProfiles.length; i++) {
        await (supabase as any).from("startup_members").upsert(
          {
            user_id: sampleProfiles[i].id,
            organisation_id: i === 0 ? firstOrgId : null,
            plan_id: i === 0 ? growthPlan?.id || null : plans?.[0]?.id || null,
            member_role: "founder",
            persona_type: i === 0 ? "founder" : "mentor",
            membership_tier: i === 0 ? growthPlan?.name || "Growth" : plans?.[0]?.name || "Founder – Individual",
            verification_status: "approved",
            membership_status: "active",
            invite_status: "accepted",
          },
          { onConflict: "user_id" }
        );
      }
    }
  }

  const { count: benCount } = await (supabase as any)
    .from("startup_member_benefits")
    .select("id", { count: "exact", head: true });
  if ((benCount || 0) === 0) {
    await (supabase as any).from("startup_member_benefits").insert([
      {
        benefit_kind: "privilege",
        title: "Priority Founder & Team Booking Support",
        description: "24x7 priority support for airport transfers, outstation cabs, and team offsites.",
        privilege_category: "Priority booking support",
        eligible_plan_ids: allPlanIds,
        eligible_services: ["cabs", "cab_packages", "stays", "experiences"],
        eligibility_conditions: "All verified Startup Community members",
        is_active: true,
      },
      {
        benefit_kind: "privilege",
        title: "Corporate & Team Offsite Itinerary Assistance",
        description: "Custom multi-day team retreat & corporate travel planning with negotiated group rates.",
        privilege_category: "Custom itinerary assistance",
        eligible_plan_ids: [teamPlan?.id, growthPlan?.id].filter(Boolean),
        eligible_services: ["cab_packages", "stays", "hotels", "experiences"],
        eligibility_conditions: "Startup Team (2-10) and Growth (11+) plans",
        is_active: true,
      },
    ]);
  }

  const { count: actCount } = await (supabase as any)
    .from("startup_community_activities")
    .select("id", { count: "exact", head: true });
  if ((actCount || 0) === 0) {
    const in14Days = new Date(Date.now() + 14 * 86400_000).toISOString();
    const in25Days = new Date(Date.now() + 25 * 86400_000).toISOString();
    await (supabase as any).from("startup_community_activities").insert([
      {
        title: "Bengaluru Founders, Mentors & VC Mixer",
        activity_type: "founder_meetup",
        description: "Curated evening networking session connecting early-stage founders, independent mentors, and seed investors.",
        location: "Indiranagar, Bengaluru",
        event_date: in14Days,
        capacity: 60,
        eligible_plan_ids: allPlanIds,
        requires_travel_booking: false,
        status: "open",
      },
      {
        title: "Startup Leadership Nandi Hills Sunrise Retreat",
        activity_type: "team_outing",
        description: "Morning founder & team networking drive to Nandi Hills + breakfast roundtable.",
        location: "Nandi Hills, Karnataka",
        event_date: in25Days,
        capacity: 40,
        eligible_plan_ids: allPlanIds,
        requires_travel_booking: true,
        status: "upcoming",
      },
    ]);
  }
}
