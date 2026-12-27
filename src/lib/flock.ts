import { supabase } from "@/integrations/supabase/client";

export type FlockType = "small" | "led";
export type FlockTripScope = "outstation" | "local" | "day_trip";
export type FlockVehicleSource =
  | "none"
  | "predefined_cab"
  | "outstation_route"
  | "car_listing"
  | "fleet_vehicle"
  | "custom";
export type FlockStaySource =
  | "none"
  | "stay_listing"
  | "hotel_listing"
  | "resort_listing"
  | "custom";
export type FlockStatus =
  | "draft"
  | "forming"
  | "confirming"
  | "confirmed"
  | "in_progress"
  | "completed"
  | "cancelled";

export type FlockMemberStatus =
  | "queued"
  | "waitlisted"
  | "awaiting_payment"
  | "paid"
  | "cancelled"
  | "removed"
  | "expired";

export type CreatorRewardMode = "wing_credits" | "discounted_seat" | "none";
export type OrganizerFeeMode = "percentage" | "fixed_tier";
export type TierDropRefundMode = "original_payment" | "wing_credits";

export interface FlockSettings {
  id: string;
  payment_window_hours: number;
  cutoff_days_before_departure: number;
  payment_cutoff_days_before?: number;
  max_active_flocks_per_explorer: number;
  proposal_review_sla_days: number;
  post_trip_report_hours: number;
  organizer_withdrawal_penalty_hours: number;
  organizer_settlement_days: number;
  organizer_weekly_lock_limit: number;
  small_flock_min: number;
  small_flock_max: number;
  led_flock_min: number;
  led_flock_max: number;
  refund_15_plus_days_pct: number;
  refund_7_to_14_days_pct: number;
  refund_under_7_days_pct: number;
  refund_processing_days: number;
  tier_drop_refund_mode: TierDropRefundMode;
  creator_confirm_reward_mode: CreatorRewardMode;
  creator_confirm_wing_credits_pct: number;
  creator_confirm_discount_pct: number;
  creator_complete_reward_mode: CreatorRewardMode;
  creator_complete_wing_credits_pct: number;
  creator_complete_discount_pct: number;
  organizer_fee_mode: OrganizerFeeMode;
  organizer_fee_pct: number;
  organizer_fixed_tier_fees: {
    small: number;
    medium: number;
    large: number;
  };
}

export const DEFAULT_FLOCK_SETTINGS: FlockSettings = {
  id: "00000000-0000-0000-0000-000000000001",
  payment_window_hours: 48,
  cutoff_days_before_departure: 3,
  payment_cutoff_days_before: 2,
  max_active_flocks_per_explorer: 5,
  proposal_review_sla_days: 3,
  post_trip_report_hours: 48,
  organizer_withdrawal_penalty_hours: 72,
  organizer_settlement_days: 7,
  organizer_weekly_lock_limit: 5,
  small_flock_min: 3,
  small_flock_max: 7,
  led_flock_min: 15,
  led_flock_max: 25,
  refund_15_plus_days_pct: 90,
  refund_7_to_14_days_pct: 50,
  refund_under_7_days_pct: 0,
  refund_processing_days: 7,
  tier_drop_refund_mode: "original_payment",
  creator_confirm_reward_mode: "wing_credits",
  creator_confirm_wing_credits_pct: 5,
  creator_confirm_discount_pct: 10,
  creator_complete_reward_mode: "wing_credits",
  creator_complete_wing_credits_pct: 5,
  creator_complete_discount_pct: 10,
  organizer_fee_mode: "percentage",
  organizer_fee_pct: 25,
  organizer_fixed_tier_fees: { small: 3500, medium: 6000, large: 9000 },
};

export interface FlockWingPass {
  id?: string;
  user_id: string;
  full_name: string;
  first_name: string;
  date_of_birth: string;
  gender: "woman" | "man" | "non_binary" | "prefer_not_to_say";
  age_band: "18-24" | "25-34" | "35-44" | "45+";
  phone: string;
  phone_verified: boolean;
  govt_id_type: "aadhaar" | "passport" | "driving_licence" | "voter_id";
  govt_id_last4: string;
  govt_id_doc_url?: string | null;
  profile_photo_url?: string | null;
  short_bio?: string | null;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  emergency_contact_relation?: string | null;
  health_notes?: string | null;
  verification_status: "pending" | "verified" | "rejected";
  rejection_reason?: string | null;
}

export type FlockVisibility = "public" | "private";

export type FlockDepartureStatus = "Scheduled" | "Open" | "Filling" | "Full" | "Cancelled" | "Completed";
export type FlockDepartureBookingStatus = "open" | "closing_soon" | "closed" | "paused";

export interface FlockDeparture {
  id: string;
  flock_id: string;
  itinerary_id: string | null;
  departure_date: string;
  return_date: string | null;
  min_capacity?: number;
  max_capacity: number;
  joined_members: number;
  available_capacity: number;
  pricing: number;
  other_expenses?: number;
  cutoff_at?: string | null;
  payment_window_hours?: number;
  departure_status: FlockDepartureStatus;
  vehicle_allocation: string;
  booking_status: FlockDepartureBookingStatus;
  created_at?: string;
}

export interface FlockRecord {
  id: string;
  slug: string;
  title: string;
  destination: string;
  origin_city: string;
  flock_type: FlockType;
  trip_scope: FlockTripScope;
  visibility?: FlockVisibility;
  invite_code?: string | null;
  status: FlockStatus;
  departure_date: string;
  departure_time: string;
  return_date: string;
  return_time: string;
  cutoff_at: string;
  cutoff_extended: boolean;
  join_cutoff_days_before?: number | null;
  payment_cutoff_days_before?: number | null;
  payment_window_opens_at: string | null;
  payment_window_closes_at: string | null;
  min_members: number;
  max_members: number;
  age_band_restriction: string | null;
  women_only: boolean;
  men_only?: boolean;
  vehicle_included: boolean;
  vehicle_source: FlockVehicleSource;
  vehicle_id: string | null;
  vehicle_rate_mode: "outstation_route" | "local_package" | "per_day" | "fixed";
  vehicle_base_rate: number;
  vehicle_type: string;
  stay_included: boolean;
  stay_source: FlockStaySource;
  stay_listing_id: string | null;
  stay_type: string;
  stay_occupancy: string;
  private_room_enabled: boolean;
  private_room_supplement: number;
  distance_km: number | null;
  vehicle_cost: number;
  stay_cost: number;
  platform_fee: number;
  organizer_cost: number;
  total_pool_cost: number;
  per_person_max_price: number;
  current_per_person_price: number;
  inclusions: string[];
  exclusions: string[];
  itinerary: Array<{ day: number; title: string; details: string }>;
  cover_image: string | null;
  description: string | null;
  creator_user_id: string | null;
  credit_creator_name: string | null;
  proposal_id: string | null;
  organizer_id: string | null;
  organizer_lock_status: "unassigned" | "requested" | "locked";
  organizer_locked_at: string | null;
  terms_version?: string | null;
  created_at: string;
}

export interface FlockMemberRecord {
  id: string;
  flock_id: string;
  departure_id?: string | null;
  user_id: string;
  status: FlockMemberStatus;
  queue_position: number;
  booking_reference?: string | null;
  policy_version?: string | null;
  locked_price?: number | null;
  private_room: boolean;
  private_room_amount: number;
  discount_applied: number;
  amount_due: number;
  amount_paid: number;
  final_share_amount: number;
  tier_drop_refund_amount: number;
  tier_drop_refund_status: "none" | "pending" | "processed";
  cancellation_refund_amount: number;
  cancellation_refund_status: "none" | "pending" | "processed";
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  razorpay_refund_id: string | null;
  payment_due_at: string | null;
  paid_at: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  wing_credits_awarded: number;
}

export interface FlockPublicRosterMember {
  member_id: string;
  departure_id?: string | null;
  user_id: string;
  status: FlockMemberStatus;
  queue_position: number;
  first_name: string;
  age_band: string;
  profile_photo_url: string | null;
  short_bio: string | null;
}

export interface FlockProposal {
  id: string;
  creator_user_id: string;
  title: string;
  destination: string;
  origin_city: string;
  departure_date: string;
  return_date: string;
  preferred_group_size: number;
  flock_type: FlockType;
  women_only: boolean;
  visibility?: FlockVisibility;
  age_band_restriction: string | null;
  itinerary_idea: string;
  notes: string | null;
  status: "submitted" | "under_review" | "approved" | "rejected";
  admin_notes: string | null;
  created_flock_id: string | null;
  creator_confirm_reward_issued: boolean;
  creator_complete_reward_issued: boolean;
  created_at: string;
}

export interface FlockOrganizerProfile {
  id: string;
  user_id: string;
  experience_years: number;
  specialties: string | null;
  reference_details: string | null;
  training_completed: boolean;
  agreement_accepted: boolean;
  agreement_accepted_at: string | null;
  onboarding_status: "pending" | "approved" | "suspended" | "terminated";
  rating: number;
  completed_trips: number;
  penalty_points: number;
  withdrawal_notice_at: string | null;
  admin_notes: string | null;
}

export interface FlockMessage {
  id: string;
  flock_id: string;
  sender_user_id: string;
  sender_role: "explorer" | "organizer" | "admin";
  message: string;
  is_deleted: boolean;
  moderated_reason: string | null;
  created_at: string;
}

export interface FlockOrganizerLock {
  id: string;
  flock_id: string;
  organizer_user_id: string;
  status: "requested" | "approved" | "rejected" | "withdrawn" | "released";
  handover_notes: string | null;
  withdrawn_within_penalty_window: boolean;
  requested_at: string;
  decided_at: string | null;
}

export interface FlockPostTripReport {
  id: string;
  flock_id: string;
  organizer_user_id: string;
  summary: string;
  incidents_reported: string | null;
  feedback_score: number | null;
  submitted_at: string;
  within_48h_sla: boolean;
}

export interface FlockPayout {
  id: string;
  flock_id: string;
  organizer_user_id: string;
  eligible_trip_contribution: number;
  fee_mode: string;
  fee_rate_pct: number;
  payout_amount: number;
  status: "pending" | "approved" | "paid";
  statement_notes: string | null;
  settlement_due_at: string | null;
  paid_at: string | null;
}

interface QueryResult<T> {
  data: T | null;
  error: { message?: string } | null;
  count?: number | null;
}

interface FilterQuery<T = Record<string, unknown>> extends PromiseLike<QueryResult<T>> {
  select: (cols?: string, opts?: { count?: "exact"; head?: boolean }) => FilterQuery<T>;
  eq: (col: string, val: unknown) => FilterQuery<T>;
  neq: (col: string, val: unknown) => FilterQuery<T>;
  in: (col: string, vals: unknown[]) => FilterQuery<T>;
  gt: (col: string, val: unknown) => FilterQuery<T>;
  is: (col: string, val: null) => FilterQuery<T>;
  order: (col: string, opts?: { ascending?: boolean }) => FilterQuery<T>;
  limit: (n: number) => FilterQuery<T>;
  maybeSingle: <R = T>() => Promise<QueryResult<R>>;
  single: <R = T>() => Promise<QueryResult<R>>;
  insert: (values: object | object[]) => FilterQuery<T>;
  update: (values: object) => FilterQuery<T>;
  upsert: (
    values: object | object[],
    options?: { onConflict?: string; ignoreDuplicates?: boolean }
  ) => FilterQuery<T>;
  delete: () => FilterQuery<T>;
}

interface DynamicSupabase {
  from: <T = Record<string, unknown>[]>(table: string) => FilterQuery<T>;
  rpc: <T = unknown>(fn: string, params?: Record<string, unknown>) => Promise<QueryResult<T>>;
}

export const flockDb = supabase as unknown as DynamicSupabase;

export function isFlockSchemaMissing(error: { message?: string } | null | undefined): boolean {
  const msg = error?.message ?? "";
  return (
    msg.includes("does not exist") ||
    msg.includes("schema cache") ||
    msg.includes("Could not find the table") ||
    msg.includes("42P01")
  );
}

/**
 * Computes per-person price tiers from min_members up to max_members.
 * Price shown at minimum headcount is the ceiling ("most you will pay").
 */
export function computeFlockPriceTiers(
  totalPoolCost: number,
  minMembers: number,
  maxMembers: number
): Array<{ headcount: number; perPerson: number }> {
  const safeMin = Math.max(1, minMembers);
  const safeMax = Math.max(safeMin, maxMembers);
  const steps = new Set<number>([safeMin, safeMax]);
  if (safeMax - safeMin >= 2) {
    steps.add(Math.round((safeMin + safeMax) / 2));
  }
  if (safeMax - safeMin >= 4) {
    steps.add(safeMin + 2);
    steps.add(safeMax - 2);
  }
  return Array.from(steps)
    .sort((a, b) => a - b)
    .map((headcount) => ({
      headcount,
      perPerson: Math.round(totalPoolCost / headcount),
    }));
}

/**
 * Computes organizer cost for a Led Flock according to Admin settings.
 */
export function computeOrganizerFee(
  settings: FlockSettings,
  baseContribution: number,
  maxMembers: number
): number {
  if (settings.organizer_fee_mode === "fixed_tier") {
    if (maxMembers >= 22) return Number(settings.organizer_fixed_tier_fees?.large ?? 9000);
    if (maxMembers >= 15) return Number(settings.organizer_fixed_tier_fees?.medium ?? 6000);
    return Number(settings.organizer_fixed_tier_fees?.small ?? 3500);
  }
  return Math.round((baseContribution * Number(settings.organizer_fee_pct || 25)) / 100);
}

export async function fetchFlockSettings(): Promise<{
  settings: FlockSettings;
  schemaMissing: boolean;
}> {
  const { data, error } = await flockDb
    .from<FlockSettings>("flock_settings")
    .select("*")
    .limit(1)
    .maybeSingle<FlockSettings>();

  if (error) {
    return {
      settings: DEFAULT_FLOCK_SETTINGS,
      schemaMissing: isFlockSchemaMissing(error),
    };
  }

  if (!data) {
    return { settings: DEFAULT_FLOCK_SETTINGS, schemaMissing: false };
  }

  return {
    settings: {
      ...DEFAULT_FLOCK_SETTINGS,
      ...data,
      organizer_fixed_tier_fees: {
        ...DEFAULT_FLOCK_SETTINGS.organizer_fixed_tier_fees,
        ...(data.organizer_fixed_tier_fees || {}),
      },
    },
    schemaMissing: false,
  };
}

export async function saveFlockSettings(settings: Partial<FlockSettings>): Promise<void> {
  const { error } = await flockDb.from("flock_settings").upsert({
    id: DEFAULT_FLOCK_SETTINGS.id,
    ...settings,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message || "Failed to save Flock settings");
}

export function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

export async function enrichRosterWithProfiles(
  roster: FlockPublicRosterMember[],
  currentUser?: { id: string; avatarUrl?: string | null; fullName?: string | null }
): Promise<FlockPublicRosterMember[]> {
  if (roster.length === 0) return roster;

  const missingIds = Array.from(
    new Set(
      roster
        .filter((m) => !m.profile_photo_url || !m.first_name || m.first_name === "Explorer")
        .map((m) => m.user_id)
        .filter(Boolean)
    )
  );

  const profileMap = new Map<string, { full_name?: string | null; profile_image?: string | null }>();
  if (missingIds.length > 0) {
    try {
      const { data, error } = await flockDb
        .from<Array<{ id: string; full_name?: string | null; profile_image?: string | null }>>("profiles")
        .select("id, full_name, profile_image")
        .in("id", missingIds);
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          profileMap.set(row.id, row);
        }
      }
    } catch {
      // Gracefully fall back to existing roster fields if profiles RLS restricts read
    }
  }

  return roster.map((m) => {
    const prof = profileMap.get(m.user_id);
    const isSelf = Boolean(currentUser?.id && m.user_id === currentUser.id);
    const resolvedPhoto =
      m.profile_photo_url ||
      prof?.profile_image ||
      (isSelf ? currentUser?.avatarUrl : null) ||
      null;
    const rawName =
      m.first_name && m.first_name !== "Explorer"
        ? m.first_name
        : prof?.full_name?.trim().split(/\s+/)[0] ||
          (isSelf ? currentUser?.fullName?.trim().split(/\s+/)[0] : "") ||
          m.first_name ||
          "Explorer";
    return {
      ...m,
      first_name: rawName,
      profile_photo_url: resolvedPhoto,
    };
  });
}

export {
  applyGroupPreferenceToInclusions,
  buildDepartureBookingReference,
  buildDestinationOptions,
  buildFlockTermsMetadata,
  calculateAgeFromDob,
  computeCurrentPerPersonShare,
  computeDynamicPriceRange,
  computeEffectivePoolCost,
  DEPARTURES_BACKUP_PREFIX,
  extractDepartureDateFromReference,
  extractIncludedMiscCost,
  filterAndSortFlocks,
  FLOCK_AGE_GROUP_OPTIONS,
  FLOCK_DATE_RANGE_OPTIONS,
  flockMatchesDateRange,
  generateBulkDepartureBundles,
  getDateRangeBounds,
  getFlockDateLockState,
  getLocalTodayIso,
  isMenOnlyFlock,
  isUserCreatedFlock,
  MEN_ONLY_INCLUSION_TAG,
  parseDeparturesBackup,
  parseIncludedMiscBreakdown,
  parseVehicleTiers,
  resolveDynamicVehicleTier,
  resolveVehicleCostForHeadcount,
  serializeDeparturesBackup,
  summarizeFlockDepartures,
  validateWingPassInput,
  type BulkDepartureBundle,
  type DynamicVehicleTier,
  type FilterableFlock,
  type FlockAgeGroupFilter,
  type FlockDateRangeFilter,
  type FlockDateLockState,
  type FlockDepartureSummary,
  type FlockDepartureSummaryItem,
  type FlockFilterCategory,
  type FlockFilterType,
  type FlockGroupFilter,
  type FlockSortOption,
  type ParsedMiscBreakdown,
  type SerializedFlockDeparture,
  type VehicleTierCosts,
  type WingPassValidationInput,
} from "./flock-utils";
