export type FlockFilterCategory = "all" | "in_house" | "user_created";
export type FlockFilterType = "all" | "small" | "led";
export type FlockGroupFilter = "all" | "women" | "men";
export type FlockAgeGroupFilter = "all" | "18-24" | "25-34" | "35-44" | "45+";
export type FlockDateRangeFilter =
  | "all"
  | "this_week"
  | "this_weekend"
  | "next_week"
  | "next_weekend"
  | "this_month"
  | "next_month"
  | "custom";
export type FlockSortOption =
  | "departure_asc"
  | "departure_desc"
  | "price_asc"
  | "price_desc"
  | "seats_asc";

export const FLOCK_DATE_RANGE_OPTIONS: ReadonlyArray<{
  value: FlockDateRangeFilter;
  label: string;
}> = [
  { value: "all", label: "All Dates" },
  { value: "this_week", label: "This Week" },
  { value: "this_weekend", label: "This Weekend" },
  { value: "next_week", label: "Next Week" },
  { value: "next_weekend", label: "Next Weekend" },
  { value: "this_month", label: "This Month" },
  { value: "next_month", label: "Next Month" },
];

export const FLOCK_AGE_GROUP_OPTIONS: ReadonlyArray<{
  value: FlockAgeGroupFilter;
  label: string;
}> = [
  { value: "all", label: "Open to All" },
  { value: "18-24", label: "18–24" },
  { value: "25-34", label: "25–34" },
  { value: "35-44", label: "35–44" },
  { value: "45+", label: "45+" },
];

export interface MinimalFlockOwnership {
  creator_user_id?: string | null;
  proposal_id?: string | null;
}

export interface MinimalFlockPool {
  total_pool_cost: number;
  vehicle_included?: boolean;
  vehicle_cost: number;
  stay_included?: boolean;
  stay_cost: number;
  platform_fee: number;
  flock_type: "small" | "led";
  organizer_cost: number;
  inclusions?: string[] | null;
  terms_version?: string | null;
}

export interface VehicleTierCosts {
  sedan: number;
  muv: number;
  suv: number;
  mode?: "fixed" | "dynamic";
}

export interface DynamicVehicleTier {
  vehicleName: "Sedan" | "MUV" | "SUV";
  capacity: 3 | 5 | 7;
  vehicleCost: number;
}

export interface MinimalFlockPricing extends MinimalFlockPool {
  min_members: number;
  max_members: number;
  current_per_person_price: number;
  per_person_max_price: number;
}

export interface FilterableFlock extends MinimalFlockPricing, MinimalFlockOwnership {
  id: string;
  slug?: string | null;
  title?: string | null;
  destination?: string | null;
  origin_city?: string | null;
  status: string;
  visibility?: "public" | "private" | null;
  women_only?: boolean | null;
  men_only?: boolean | null;
  inclusions?: string[] | null;
  description?: string | null;
  age_band_restriction?: string | null;
  departure_date?: string | null;
  departure_dates?: string[] | null;
  active_member_count: number;
}

export function calculateAgeFromDob(dob: string): number {
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return 0;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age;
}

/**
 * Identifies whether a Flock was created by a user (directly or via approved proposal)
 * vs. an in-house Admin-created Flock.
 */
export function isUserCreatedFlock(flock: MinimalFlockOwnership): boolean {
  return Boolean(flock.creator_user_id || flock.proposal_id);
}

export interface ParsedMiscBreakdown {
  entryTickets: Array<{ name: string; price: number }>;
  activities: Array<{ name: string; price: number }>;
  entryTicketsTotal: number;
  activitiesTotal: number;
}

/**
 * Parses individual Entry Ticket and Activity items & totals from `inclusions`.
 */
export function parseIncludedMiscBreakdown(inclusions?: string[] | null): ParsedMiscBreakdown {
  const entryTickets: Array<{ name: string; price: number }> = [];
  const activities: Array<{ name: string; price: number }> = [];
  let entryTicketsTotal = 0;
  let activitiesTotal = 0;

  if (!Array.isArray(inclusions)) {
    return { entryTickets, activities, entryTicketsTotal, activitiesTotal };
  }

  for (const raw of inclusions) {
    if (typeof raw !== "string") continue;
    const item = raw.trim();
    const ticketMatch = item.match(/^Entry Ticket:\s*(.+?)\s*(?:\(₹\s*([\d,]+(?:\.\d+)?)\))?$/i);
    if (ticketMatch) {
      const price = ticketMatch[2] ? Number(ticketMatch[2].replace(/,/g, "")) || 0 : 0;
      entryTickets.push({ name: ticketMatch[1].trim(), price });
      entryTicketsTotal += price;
      continue;
    }
    const actMatch = item.match(/^Activity:\s*(.+?)\s*(?:\(₹\s*([\d,]+(?:\.\d+)?)\))?$/i);
    if (actMatch) {
      const price = actMatch[2] ? Number(actMatch[2].replace(/,/g, "")) || 0 : 0;
      activities.push({ name: actMatch[1].trim(), price });
      activitiesTotal += price;
    }
  }

  return { entryTickets, activities, entryTicketsTotal, activitiesTotal };
}

/**
 * Sums numeric ₹ amounts from included Entry Ticket / Activity strings in `inclusions`.
 * Example: "Entry Ticket: Zoo (₹100)" -> 100
 */
export function extractIncludedMiscCost(inclusions?: string[] | null): number {
  const { entryTicketsTotal, activitiesTotal } = parseIncludedMiscBreakdown(inclusions);
  return entryTicketsTotal + activitiesTotal;
}

/**
 * Parses `{ sedan, muv, suv }` vehicle tier costs stored in `flocks.terms_version` (`|TIERS:{...}`).
 */
export function parseVehicleTiers(termsVersion?: string | null): VehicleTierCosts | null {
  if (!termsVersion || typeof termsVersion !== "string") return null;
  const marker = "|TIERS:";
  const start = termsVersion.indexOf(marker);
  if (start === -1) return null;
  const after = termsVersion.slice(start + marker.length);
  const nextPipe = after.indexOf("|");
  const rawJson = (nextPipe === -1 ? after : after.slice(0, nextPipe)).trim();
  if (!rawJson) return null;
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    const sedan = Number(parsed.sedan);
    const muv = Number(parsed.muv);
    const suv = Number(parsed.suv);
    if (!Number.isFinite(sedan) || !Number.isFinite(muv) || !Number.isFinite(suv)) return null;
    if (sedan <= 0 && muv <= 0 && suv <= 0) return null;
    return {
      sedan: Math.max(0, Math.round(sedan)),
      muv: Math.max(0, Math.round(muv)),
      suv: Math.max(0, Math.round(suv)),
      mode: parsed.mode === "dynamic" ? "dynamic" : "fixed",
    };
  } catch {
    return null;
  }
}

/**
 * Merges `|TIERS:...` and `|DEPS:...` metadata into `flocks.terms_version` without losing either.
 */
export function buildFlockTermsMetadata(opts: {
  baseTermsVersion?: string | null;
  tiers?: VehicleTierCosts | null;
  depsSerialized?: string | null;
}): string {
  const base = "v0.1";
  const resolvedTiers = opts.tiers !== undefined ? opts.tiers : parseVehicleTiers(opts.baseTermsVersion);
  let depsPart = "";
  if (opts.depsSerialized && opts.depsSerialized.includes("|DEPS:")) {
    depsPart = opts.depsSerialized.slice(opts.depsSerialized.indexOf("|DEPS:"));
  } else if (opts.baseTermsVersion && opts.baseTermsVersion.includes("|DEPS:")) {
    depsPart = opts.baseTermsVersion.slice(opts.baseTermsVersion.indexOf("|DEPS:"));
  }
  const tiersPart = resolvedTiers
    ? `|TIERS:${JSON.stringify({
        sedan: Math.max(0, Math.round(resolvedTiers.sedan)),
        muv: Math.max(0, Math.round(resolvedTiers.muv)),
        suv: Math.max(0, Math.round(resolvedTiers.suv)),
        ...(resolvedTiers.mode === "dynamic" ? { mode: "dynamic" } : {}),
      })}`
    : "";
  return `${base}${tiersPart}${depsPart}`;
}

/**
 * Resolves the active dynamic vehicle tier for a given joined headcount:
 * - 0..3 pax -> Sedan (limit 3)
 * - 4..5 pax -> MUV (limit 5)
 * - 6..7+ pax -> SUV (limit 7)
 */
export function resolveDynamicVehicleTier(
  flock: Pick<MinimalFlockPool, "vehicle_included" | "vehicle_cost" | "terms_version"> & {
    max_members?: number | null;
    flock_type?: "small" | "led";
  },
  joinedCount: number
): DynamicVehicleTier | null {
  if (flock.vehicle_included === false) return null;
  const tiers = parseVehicleTiers(flock.terms_version);
  if (!tiers) return null;
  const isUpTo7 = (flock.max_members ?? 7) <= 7;
  if (tiers.mode !== "dynamic" && !(flock.flock_type === "small" && isUpTo7)) return null;
  const fallback = Number(flock.vehicle_cost) || 0;
  const count = Math.max(0, joinedCount);
  if (count <= 3) {
    return { vehicleName: "Sedan", capacity: 3, vehicleCost: tiers.sedan || fallback };
  }
  if (count <= 5) {
    return { vehicleName: "MUV", capacity: 5, vehicleCost: tiers.muv || fallback };
  }
  return { vehicleName: "SUV", capacity: 7, vehicleCost: tiers.suv || fallback };
}

/**
 * Resolves the active vehicle cost for a given headcount:
 * - <= 3 pax -> Sedan
 * - 4..5 pax -> MUV
 * - 6+ pax -> SUV
 * Automatically applies when `mode === "dynamic"` or `small` troop up to 7 pax.
 */
export function resolveVehicleCostForHeadcount(
  flock: Pick<MinimalFlockPool, "flock_type" | "vehicle_included" | "vehicle_cost" | "terms_version"> & {
    max_members?: number | null;
  },
  headcount?: number
): number {
  if (flock.vehicle_included === false) return 0;
  const fallback = Number(flock.vehicle_cost) || 0;
  if (!headcount || headcount <= 0) return fallback;
  const tiers = parseVehicleTiers(flock.terms_version);
  if (!tiers) return fallback;
  const isUpTo7 = (flock.max_members ?? 7) <= 7;
  if (tiers.mode !== "dynamic" && !(flock.flock_type === "small" && isUpTo7)) return fallback;
  if (headcount <= 3) return tiers.sedan || fallback;
  if (headcount <= 5) return tiers.muv || fallback;
  return tiers.suv || fallback;
}

/**
 * Computes the effective total pool cost excluding separate platform_fee
 * (platform fee is already covered inside Cab / Vehicle pricing).
 */
export function computeEffectivePoolCost(flock: MinimalFlockPool, headcount?: number): number {
  const vehicle = resolveVehicleCostForHeadcount(flock, headcount);
  const stay = flock.stay_included !== false ? Number(flock.stay_cost) || 0 : 0;
  const organizer = flock.flock_type === "led" ? Number(flock.organizer_cost) || 0 : 0;
  const misc = extractIncludedMiscCost(flock.inclusions);
  const componentSum = vehicle + stay + organizer + misc;
  if (componentSum > 0) return componentSum;
  return Math.max(0, (Number(flock.total_pool_cost) || 0) - (Number(flock.platform_fee) || 0));
}

/**
 * Computes the rounded per-person share given the active member count,
 * clamped between [minMembers, maxMembers].
 */
export function computeCurrentPerPersonShare(
  flock: MinimalFlockPricing,
  activeMemberCount: number,
  minOverride?: number,
  maxOverride?: number
): number {
  const dynamicTier = resolveDynamicVehicleTier(flock, activeMemberCount);
  if (dynamicTier) {
    const safeMax = Math.max(3, maxOverride ?? flock.max_members ?? 7);
    const divisor = Math.min(safeMax, Math.max(3, activeMemberCount));
    const effectivePool = computeEffectivePoolCost(flock, divisor);
    if (effectivePool <= 0) {
      return Math.round(Number(flock.current_per_person_price || flock.per_person_max_price || 0));
    }
    return Math.round(effectivePool / divisor);
  }
  const safeMin = Math.max(1, minOverride ?? flock.min_members ?? 1);
  const safeMax = Math.max(safeMin, maxOverride ?? flock.max_members ?? safeMin);
  const splitHeadcount = Math.min(safeMax, Math.max(safeMin, Math.max(0, activeMemberCount)));
  const effectivePool = computeEffectivePoolCost(flock, splitHeadcount);
  if (effectivePool <= 0) {
    return Math.round(Number(flock.current_per_person_price || flock.per_person_max_price || 0));
  }
  return Math.round(effectivePool / splitHeadcount);
}

/**
 * Computes the per-person starting price range for a Troop:
 * - For Dynamic mode: [SUV/max-tier share (minShare), Sedan 3-pax share (maxShare)]
 * - For Fixed mode: single full-capacity share (minShare === maxShare)
 */
export function computeDynamicPriceRange(
  flock: MinimalFlockPricing,
  minOverride?: number,
  maxOverride?: number
): { isDynamic: boolean; minShare: number; maxShare: number } {
  const tiers = parseVehicleTiers(flock.terms_version);
  const effectiveMax = maxOverride ?? flock.max_members ?? 7;
  const isAutoDynamic =
    tiers !== null &&
    flock.vehicle_included !== false &&
    (tiers.mode === "dynamic" || (flock.flock_type === "small" && effectiveMax <= 7));
  if (isAutoDynamic) {
    const maxCap = Math.max(3, effectiveMax);
    const maxTierCap = maxCap >= 6 ? 7 : maxCap >= 4 ? 5 : 3;
    const sedanShare = Math.round(computeEffectivePoolCost(flock, 3) / 3);
    const maxTierShare = Math.round(computeEffectivePoolCost(flock, maxTierCap) / maxTierCap);
    return {
      isDynamic: true,
      minShare: Math.min(sedanShare, maxTierShare),
      maxShare: Math.max(sedanShare, maxTierShare),
    };
  }
  const safeMax = Math.max(1, maxOverride ?? flock.max_members ?? 1);
  const singleShare = computeCurrentPerPersonShare(flock, safeMax, minOverride, safeMax);
  return { isDynamic: false, minShare: singleShare, maxShare: singleShare };
}

/**
 * Identifies whether a Flock is restricted to men only (explicit flag or metadata tag).
 */
export function isMenOnlyFlock(
  flock: Pick<FilterableFlock, "men_only" | "inclusions" | "age_band_restriction" | "description" | "title">
): boolean {
  if (flock.men_only) return true;
  const text = [
    ...(Array.isArray(flock.inclusions) ? flock.inclusions : []),
    flock.age_band_restriction ?? "",
    flock.description ?? "",
    flock.title ?? "",
  ]
    .join(" ")
    .toLowerCase();
  return /\bmen[\s-]+only\b/.test(text);
}

/**
 * Normalizes common city spelling aliases so Bengaluru/Bangalore and Mysuru/Mysore match seamlessly.
 */
function normalizePlaceToken(value: string): string {
  const cleaned = value.trim().toLowerCase().replace(/\s+/g, " ");
  if (cleaned === "bangalore") return "bengaluru";
  if (cleaned === "mysore") return "mysuru";
  return cleaned;
}

/**
 * Checks whether a flock text value contains a selected destination token (alias-aware).
 */
function flockMatchesDestinationToken(
  flock: Pick<FilterableFlock, "destination" | "origin_city" | "title">,
  token: string
): boolean {
  const needle = normalizePlaceToken(token);
  if (!needle) return true;
  const haystacks = [flock.destination ?? "", flock.origin_city ?? "", flock.title ?? ""];
  for (const h of haystacks) {
    const normalized = h
      .toLowerCase()
      .replace(/\bbangalore\b/g, "bengaluru")
      .replace(/\bmysore\b/g, "mysuru");
    if (normalized.includes(needle)) return true;
  }
  return false;
}

/**
 * Builds a sorted, case-insensitively deduplicated list of destination names
 * from database `cab_destinations` rows and Flock records.
 */
export function buildDestinationOptions(
  cabDestinations: Array<{ city?: string | null; name?: string | null }>,
  flocks: Array<{ destination?: string | null; origin_city?: string | null }>
): string[] {
  const map = new Map<string, string>();
  const add = (raw?: string | null) => {
    if (!raw || typeof raw !== "string") return;
    const trimmed = raw.trim();
    if (!trimmed) return;
    const key = normalizePlaceToken(trimmed);
    if (!map.has(key)) {
      map.set(key, key === "bengaluru" ? "Bengaluru" : key === "mysuru" ? "Mysuru" : trimmed);
    }
  };

  for (const d of cabDestinations) {
    if (d.city && d.city.trim()) {
      add(d.city);
    } else if (d.name && d.name.trim()) {
      add(d.name);
    }
  }
  for (const f of flocks) {
    if (f.origin_city) {
      for (const part of f.origin_city.split(",")) add(part);
    }
    if (f.destination) {
      for (const part of f.destination.split(",")) add(part);
    }
  }

  return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
}

function normalizeAgeBand(raw?: string | null): string {
  if (!raw) return "";
  return raw.trim().toLowerCase().replace(/[–—]/g, "-").replace(/\s+/g, "");
}

function toLocalIsoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

function addLocalDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatShortDayMonth(date: Date): string {
  return `${date.getDate()} ${SHORT_MONTHS[date.getMonth()]}`;
}

/**
 * Computes inclusive local calendar YYYY-MM-DD bounds for a quick date range filter
 * (weeks run Monday–Sunday, weekends run Saturday–Sunday).
 */
export function getDateRangeBounds(
  range: FlockDateRangeFilter,
  referenceDate: Date = new Date()
): { start: string; end: string; label: string } | null {
  if (range === "all") return null;

  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const dow = today.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  const thisMonday = addLocalDays(today, diffToMonday);
  const thisSaturday = addLocalDays(thisMonday, 5);
  const thisSunday = addLocalDays(thisMonday, 6);

  let startDate: Date;
  let endDate: Date;

  switch (range) {
    case "this_week":
      startDate = thisMonday;
      endDate = thisSunday;
      break;
    case "this_weekend":
      startDate = thisSaturday;
      endDate = thisSunday;
      break;
    case "next_week":
      startDate = addLocalDays(thisMonday, 7);
      endDate = addLocalDays(thisMonday, 13);
      break;
    case "next_weekend":
      startDate = addLocalDays(thisSaturday, 7);
      endDate = addLocalDays(thisSunday, 7);
      break;
    case "this_month":
      startDate = new Date(today.getFullYear(), today.getMonth(), 1);
      endDate = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      break;
    case "next_month":
      startDate = new Date(today.getFullYear(), today.getMonth() + 1, 1);
      endDate = new Date(today.getFullYear(), today.getMonth() + 2, 0);
      break;
    default:
      return null;
  }

  return {
    start: toLocalIsoDate(startDate),
    end: toLocalIsoDate(endDate),
    label:
      range === "this_month" || range === "next_month"
        ? `${SHORT_MONTHS[startDate.getMonth()]} ${startDate.getFullYear()}`
        : `${formatShortDayMonth(startDate)} – ${formatShortDayMonth(endDate)}`,
  };
}

/**
 * Checks whether a Flock's primary departure_date or any scheduled departure date
 * falls within the selected date range filter.
 */
export function flockMatchesDateRange(
  flock: Pick<FilterableFlock, "departure_date" | "departure_dates">,
  range: FlockDateRangeFilter,
  referenceDate: Date = new Date(),
  customBounds?: { start?: string; end?: string }
): boolean {
  const candidates: string[] = [];
  if (flock.departure_date) candidates.push(flock.departure_date);
  if (Array.isArray(flock.departure_dates)) {
    for (const d of flock.departure_dates) {
      if (typeof d === "string" && d.trim()) candidates.push(d);
    }
  }

  if (range === "custom") {
    const start = (customBounds?.start || "").trim().slice(0, 10);
    const end = (customBounds?.end || "").trim().slice(0, 10);
    if (!start && !end) return true;
    return candidates.some((raw) => {
      const iso = raw.trim().slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
      if (start && iso < start) return false;
      if (end && iso > end) return false;
      return true;
    });
  }

  const bounds = getDateRangeBounds(range, referenceDate);
  if (!bounds) return true;

  return candidates.some((raw) => {
    const iso = raw.trim().slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(iso) && iso >= bounds.start && iso <= bounds.end;
  });
}

export interface FlockDepartureSummaryItem {
  id: string;
  departure_date: string;
  return_date: string | null;
  label: string;
  joined: number;
  maxCapacity: number;
  seatsLeft: number;
  isFull: boolean;
  isCancelled: boolean;
}

export interface FlockDepartureSummary {
  items: FlockDepartureSummaryItem[];
  totalCount: number;
  openCount: number;
  fullCount: number;
  nextOpen: FlockDepartureSummaryItem | null;
  displayDeparture: FlockDepartureSummaryItem | null;
  hasFullBeforeOpen: boolean;
  allFull: boolean;
}

function formatShortIsoDate(iso: string): string {
  const parts = iso.slice(0, 10).split("-");
  if (parts.length !== 3) return iso;
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (!Number.isFinite(monthIdx) || !Number.isFinite(day) || monthIdx < 0 || monthIdx > 11) {
    return iso;
  }
  return `${day} ${SHORT_MONTHS[monthIdx]}`;
}

/**
 * Summarizes upcoming departures for listing cards so users can immediately see
 * open alternate dates even when the earliest departure is full.
 */
export function summarizeFlockDepartures(
  departures: Array<{
    id: string;
    departure_date: string;
    return_date?: string | null;
    max_capacity?: number | null;
    joined_members?: number | null;
    departure_status?: string | null;
  }>,
  activeRoster: Array<{ departure_id?: string | null }>,
  fallbackMaxMembers: number,
  todayIso: string
): FlockDepartureSummary {
  const sorted = [...departures]
    .filter((d) => typeof d.departure_date === "string" && d.departure_date.trim().length > 0)
    .sort((a, b) => a.departure_date.localeCompare(b.departure_date));

  const upcoming = sorted.filter((d) => d.departure_date.slice(0, 10) >= todayIso);
  const target = upcoming.length > 0 ? upcoming : sorted;

  const rosterCountByDep = new Map<string, number>();
  let hasScopedRoster = false;
  for (const m of activeRoster) {
    if (m.departure_id) {
      hasScopedRoster = true;
      rosterCountByDep.set(m.departure_id, (rosterCountByDep.get(m.departure_id) ?? 0) + 1);
    }
  }

  const items: FlockDepartureSummaryItem[] = target.map((d) => {
    const maxCapacity = Math.max(1, Number(d.max_capacity) || Number(fallbackMaxMembers) || 1);
    const dbJoined = Math.max(0, Number(d.joined_members) || 0);
    const rosterJoined = hasScopedRoster ? rosterCountByDep.get(d.id) ?? 0 : 0;
    const joined = Math.max(dbJoined, rosterJoined);
    const seatsLeft = Math.max(0, maxCapacity - joined);
    const statusNorm = String(d.departure_status || "Open").toLowerCase();
    const isCancelled = statusNorm === "cancelled" || statusNorm === "completed";
    const isFull = !isCancelled && (statusNorm === "full" || seatsLeft === 0);
    return {
      id: d.id,
      departure_date: d.departure_date.slice(0, 10),
      return_date: d.return_date ? d.return_date.slice(0, 10) : null,
      label: formatShortIsoDate(d.departure_date),
      joined,
      maxCapacity,
      seatsLeft,
      isFull,
      isCancelled,
    };
  });

  const nonCancelled = items.filter((d) => !d.isCancelled);
  const openItems = nonCancelled.filter((d) => !d.isFull);
  const fullItems = nonCancelled.filter((d) => d.isFull);
  const nextOpen = openItems[0] ?? null;
  const displayDeparture = nextOpen ?? nonCancelled[0] ?? null;
  const hasFullBeforeOpen = Boolean(
    nextOpen && nonCancelled.length > 0 && nonCancelled[0].isFull
  );
  const allFull = nonCancelled.length > 0 && openItems.length === 0;

  return {
    items: nonCancelled,
    totalCount: nonCancelled.length,
    openCount: openItems.length,
    fullCount: fullItems.length,
    nextOpen,
    displayDeparture,
    hasFullBeforeOpen,
    allFull,
  };
}

export interface FlockDateLockState {
  isPastDate: boolean;
  isJoiningClosed: boolean;
  isPaymentClosed: boolean;
  daysUntilDeparture: number;
  joinCutoffDays: number;
  paymentCutoffDays: number;
  statusLabel: string | null;
  badgeClassName: string;
}

export function getLocalTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/**
 * Evaluates joining (default 3d before journey) and payment (default 2d before journey)
 * lock states for a Flock departure date.
 */
export function getFlockDateLockState(
  departureDateIso: string | null | undefined,
  todayIso: string = getLocalTodayIso(),
  joinCutoffDays = 3,
  paymentCutoffDays = 2
): FlockDateLockState {
  const safeJoinDays = Math.max(0, Number(joinCutoffDays) || 0);
  const safePayDays = Math.max(0, Number(paymentCutoffDays) || 0);
  const cleanDep = (departureDateIso || "").slice(0, 10);

  if (!cleanDep) {
    return {
      isPastDate: false,
      isJoiningClosed: false,
      isPaymentClosed: false,
      daysUntilDeparture: 999,
      joinCutoffDays: safeJoinDays,
      paymentCutoffDays: safePayDays,
      statusLabel: null,
      badgeClassName: "",
    };
  }

  const depMs = new Date(`${cleanDep}T00:00:00`).getTime();
  const todayMs = new Date(`${todayIso.slice(0, 10)}T00:00:00`).getTime();
  const daysUntilDeparture = Math.round((depMs - todayMs) / (24 * 60 * 60 * 1000));

  const isPastDate = daysUntilDeparture < 0;
  const isPaymentClosed = isPastDate || daysUntilDeparture < safePayDays;
  const isJoiningClosed = isPastDate || daysUntilDeparture < safeJoinDays;

  let statusLabel: string | null = null;
  let badgeClassName = "";

  if (isPastDate) {
    statusLabel = "Past Date";
    badgeClassName = "bg-slate-800/90 text-slate-200 border-0";
  } else if (isPaymentClosed) {
    statusLabel = "Joining & Payment Closed";
    badgeClassName = "bg-red-600/90 text-white border-0";
  } else if (isJoiningClosed) {
    statusLabel = "Joining Closed";
    badgeClassName = "bg-amber-500/95 text-zinc-950 border-0";
  }

  return {
    isPastDate,
    isJoiningClosed,
    isPaymentClosed,
    daysUntilDeparture,
    joinCutoffDays: safeJoinDays,
    paymentCutoffDays: safePayDays,
    statusLabel,
    badgeClassName,
  };
}

export interface BulkDepartureBundle {
  departureDate: string;
  returnDate: string;
  days: number;
}

/**
 * Generates One-Day or Multi-Day departure bundles across a date range:
 * - "one_day": each matching weekday becomes a single-day departure (departureDate === returnDate).
 * - "multi_day": contiguous runs of selected weekdays (e.g. Mon–Thu or Sat–Sun) are grouped
 *   into recurring multi-day packages across all selected months.
 */
export function generateBulkDepartureBundles(opts: {
  mode: "one_day" | "multi_day";
  weekdays: number[];
  fromDate: string;
  toDate: string;
  durationDays?: number;
  maxBundles?: number;
}): BulkDepartureBundle[] {
  const { mode, weekdays, fromDate, toDate, durationDays, maxBundles = 60 } = opts;
  if (!fromDate || !toDate) return [];
  const start = new Date(`${fromDate.slice(0, 10)}T00:00:00`);
  const end = new Date(`${toDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return [];

  const allowed = new Set(weekdays.filter((d) => d >= 0 && d <= 6));
  const bundles: BulkDepartureBundle[] = [];

  if (mode === "one_day") {
    if (allowed.size === 0) return [];
    const cur = new Date(start);
    while (cur <= end && bundles.length < maxBundles) {
      if (allowed.has(cur.getDay())) {
        const ds = toLocalIsoDate(cur);
        bundles.push({ departureDate: ds, returnDate: ds, days: 1 });
      }
      cur.setDate(cur.getDate() + 1);
    }
    return bundles;
  }

  // multi_day with explicit circuit durationDays (e.g. 2-day or 3-day preset)
  const fixedDuration = Math.max(0, Math.round(Number(durationDays) || 0));
  if (fixedDuration >= 2) {
    const cur = new Date(start);
    while (cur <= end && bundles.length < maxBundles) {
      if (allowed.size === 0 || allowed.has(cur.getDay())) {
        const ret = new Date(cur);
        ret.setDate(ret.getDate() + (fixedDuration - 1));
        bundles.push({
          departureDate: toLocalIsoDate(cur),
          returnDate: toLocalIsoDate(ret),
          days: fixedDuration,
        });
        if (allowed.size === 0) {
          cur.setDate(cur.getDate() + fixedDuration);
          continue;
        }
      }
      cur.setDate(cur.getDate() + 1);
    }
    return bundles;
  }

  if (allowed.size === 0) return [];

  // multi_day fallback: group contiguous matching weekdays into package bundles
  const cur = new Date(start);
  let runStart: Date | null = null;
  let runEnd: Date | null = null;
  let runDays = 0;

  while (cur <= end && bundles.length < maxBundles) {
    if (allowed.has(cur.getDay())) {
      if (!runStart) {
        runStart = new Date(cur);
        runEnd = new Date(cur);
        runDays = 1;
      } else {
        runEnd = new Date(cur);
        runDays += 1;
      }
    } else if (runStart && runEnd) {
      bundles.push({
        departureDate: toLocalIsoDate(runStart),
        returnDate: toLocalIsoDate(runEnd),
        days: runDays,
      });
      runStart = null;
      runEnd = null;
      runDays = 0;
    }
    cur.setDate(cur.getDate() + 1);
  }

  if (runStart && runEnd && bundles.length < maxBundles) {
    bundles.push({
      departureDate: toLocalIsoDate(runStart),
      returnDate: toLocalIsoDate(runEnd),
      days: runDays,
    });
  }

  return bundles;
}

/**
 * Strictly excludes private Flocks and applies category, type, status, group preference,
 * age group, date range, multi-select destinations, null-safe case-insensitive search, and deterministic sorting.
 */
export function filterAndSortFlocks<T extends FilterableFlock>(
  flocks: T[],
  opts: {
    category: FlockFilterCategory;
    type: FlockFilterType;
    status: string;
    groupFilter?: FlockGroupFilter;
    ageGroup?: FlockAgeGroupFilter;
    dateRange?: FlockDateRangeFilter;
    customStartDate?: string;
    customEndDate?: string;
    referenceDate?: Date;
    destinations?: string[];
    womenOnly?: boolean;
    search: string;
    sortBy: FlockSortOption;
  }
): T[] {
  const q = opts.search.trim().toLowerCase();
  const effectiveGroup: FlockGroupFilter =
    opts.groupFilter ?? (opts.womenOnly ? "women" : "all");
  const effectiveAge = opts.ageGroup ?? "all";
  const effectiveDateRange = opts.dateRange ?? "all";
  const selectedDestinations = (opts.destinations ?? []).map((d) => d.trim()).filter(Boolean);

  const filtered = flocks.filter((f) => {
    // Private trips must NEVER appear in public listings or search results
    if (f.visibility === "private") return false;

    const userCreated = isUserCreatedFlock(f);
    if (opts.category === "in_house" && userCreated) return false;
    if (opts.category === "user_created" && !userCreated) return false;

    if (opts.type !== "all" && f.flock_type !== opts.type) return false;
    if (opts.status !== "all" && f.status !== opts.status) return false;
    if (effectiveGroup === "women" && !f.women_only) return false;
    if (effectiveGroup === "men" && !isMenOnlyFlock(f)) return false;

    if (effectiveAge !== "all") {
      const normalizedFlockAge = normalizeAgeBand(f.age_band_restriction);
      if (normalizedFlockAge !== effectiveAge) return false;
    }

    if (effectiveDateRange !== "all") {
      if (
        !flockMatchesDateRange(f, effectiveDateRange, opts.referenceDate, {
          start: opts.customStartDate,
          end: opts.customEndDate,
        })
      ) {
        return false;
      }
    }

    if (selectedDestinations.length > 0) {
      const matchesAny = selectedDestinations.some((dest) =>
        flockMatchesDestinationToken(f, dest)
      );
      if (!matchesAny) return false;
    }

    if (q) {
      const haystack = [
        f.title ?? "",
        f.destination ?? "",
        f.origin_city ?? "",
        f.slug ?? "",
        f.status.replace(/_/g, " "),
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    switch (opts.sortBy) {
      case "departure_desc":
        return (b.departure_date ?? "").localeCompare(a.departure_date ?? "");
      case "price_asc":
        return (
          computeCurrentPerPersonShare(a, a.active_member_count) -
          computeCurrentPerPersonShare(b, b.active_member_count)
        );
      case "price_desc":
        return (
          computeCurrentPerPersonShare(b, b.active_member_count) -
          computeCurrentPerPersonShare(a, a.active_member_count)
        );
      case "seats_asc": {
        const seatsA = Math.max(0, (a.max_members || 0) - a.active_member_count);
        const seatsB = Math.max(0, (b.max_members || 0) - b.active_member_count);
        if (seatsA !== seatsB) return seatsA - seatsB;
        return (a.departure_date ?? "").localeCompare(b.departure_date ?? "");
      }
      case "departure_asc":
      default:
        return (a.departure_date ?? "").localeCompare(b.departure_date ?? "");
    }
  });

  return sorted;
}

export interface WingPassValidationInput {
  fullName: string;
  dob: string;
  phone: string;
  govtIdLast4: string;
  emergencyName: string;
  emergencyPhone: string;
}

/**
 * Validates Wing Pass identity & contact fields before submission.
 * Returns a user-facing error message or null when valid.
 */
export function validateWingPassInput(input: WingPassValidationInput): string | null {
  if (!input.fullName.trim()) {
    return "Full legal name is required.";
  }
  if (!input.dob.trim()) {
    return "Date of birth is required.";
  }
  const birth = new Date(input.dob);
  if (Number.isNaN(birth.getTime())) {
    return "Please enter a valid date of birth.";
  }
  const age = calculateAgeFromDob(input.dob);
  if (age < 18) {
    return "Explorers must be 18 or older to complete Wing Pass verification.";
  }
  if (age > 110) {
    return "Please enter a valid date of birth (age must be 110 or younger).";
  }
  const phoneDigits = input.phone.replace(/\D/g, "");
  if (phoneDigits.length < 10) {
    return "Please enter a valid phone number with at least 10 digits.";
  }
  if (!/^\d{4}$/.test(input.govtIdLast4.trim())) {
    return "Please enter the last 4 digits of your government ID.";
  }
  if (!input.emergencyName.trim()) {
    return "Emergency contact name is required.";
  }
  const emergencyDigits = input.emergencyPhone.replace(/\D/g, "");
  if (emergencyDigits.length < 10) {
    return "Please enter a valid emergency phone number with at least 10 digits.";
  }
  return null;
}

export type SerializedDepartureStatus =
  | "Scheduled"
  | "Open"
  | "Filling"
  | "Full"
  | "Cancelled"
  | "Completed";

export type SerializedDepartureBookingStatus =
  | "open"
  | "closing_soon"
  | "closed"
  | "paused";

export interface SerializedFlockDeparture {
  id: string;
  flock_id: string;
  itinerary_id: string | null;
  departure_date: string;
  return_date: string | null;
  max_capacity: number;
  joined_members: number;
  available_capacity: number;
  pricing: number;
  departure_status: SerializedDepartureStatus;
  vehicle_allocation: string;
  booking_status: SerializedDepartureBookingStatus;
}

export const DEPARTURES_BACKUP_PREFIX = "v0.1|DEPS:";

/**
 * Serializes scheduled departures into the unused `flocks.terms_version` column
 * as a zero-migration cross-browser persistence layer until `flock_departures` is applied.
 */
export function serializeDeparturesBackup(
  deps: Array<{
    id?: string;
    flock_id: string;
    itinerary_id?: string | null;
    departure_date: string;
    return_date?: string | null;
    max_capacity: number;
    joined_members: number;
    pricing: number;
    departure_status: SerializedDepartureStatus;
    vehicle_allocation: string;
    booking_status: SerializedDepartureBookingStatus;
  }>,
  existingTermsVersion?: string | null
): string {
  const compact = deps.map((d) => ({
    id: d.id || `dep-${d.flock_id}-${d.departure_date}`,
    flock_id: d.flock_id,
    itinerary_id: d.itinerary_id ?? null,
    departure_date: d.departure_date,
    return_date: d.return_date ?? null,
    max_capacity: Number(d.max_capacity) || 0,
    joined_members: Number(d.joined_members) || 0,
    pricing: Number(d.pricing) || 0,
    departure_status: d.departure_status || "Open",
    vehicle_allocation: d.vehicle_allocation || "Xplorwing Cab",
    booking_status: d.booking_status || "open",
  }));
  const depsSerialized = `${DEPARTURES_BACKUP_PREFIX}${JSON.stringify(compact)}`;
  if (!existingTermsVersion) return depsSerialized;
  return buildFlockTermsMetadata({
    baseTermsVersion: existingTermsVersion,
    depsSerialized,
  });
}

/**
 * Safely parses departures stored in `flocks.terms_version` (`"v0.1|DEPS:[...]"`).
 */
export function parseDeparturesBackup(
  termsVersion: string | null | undefined,
  flockId: string
): SerializedFlockDeparture[] {
  if (!termsVersion || typeof termsVersion !== "string") return [];
  const markerIndex = termsVersion.indexOf("|DEPS:");
  if (markerIndex === -1) return [];
  const rawJson = termsVersion.slice(markerIndex + "|DEPS:".length).trim();
  if (!rawJson) return [];
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    const validStatuses = new Set<SerializedDepartureStatus>([
      "Scheduled",
      "Open",
      "Filling",
      "Full",
      "Cancelled",
      "Completed",
    ]);
    const validBookingStatuses = new Set<SerializedDepartureBookingStatus>([
      "open",
      "closing_soon",
      "closed",
      "paused",
    ]);
    return parsed
      .filter(
        (item): item is Record<string, unknown> =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as Record<string, unknown>).departure_date === "string" &&
          String((item as Record<string, unknown>).departure_date).trim().length > 0
      )
      .map((item, idx) => {
        const maxCapacity = Math.max(0, Number(item.max_capacity) || 0);
        const joinedMembers = Math.max(0, Number(item.joined_members) || 0);
        const rawStatus = String(item.departure_status || "Open") as SerializedDepartureStatus;
        const rawBooking = String(item.booking_status || "open") as SerializedDepartureBookingStatus;
        return {
          id:
            typeof item.id === "string" && item.id.trim()
              ? item.id
              : `dep-bk-${flockId}-${idx}`,
          flock_id:
            typeof item.flock_id === "string" && item.flock_id.trim()
              ? item.flock_id
              : flockId,
          itinerary_id: typeof item.itinerary_id === "string" ? item.itinerary_id : null,
          departure_date: String(item.departure_date),
          return_date: typeof item.return_date === "string" ? item.return_date : null,
          max_capacity: maxCapacity,
          joined_members: joinedMembers,
          available_capacity: Math.max(0, maxCapacity - joinedMembers),
          pricing: Number(item.pricing) || 0,
          departure_status: validStatuses.has(rawStatus) ? rawStatus : "Open",
          vehicle_allocation:
            typeof item.vehicle_allocation === "string" && item.vehicle_allocation.trim()
              ? item.vehicle_allocation
              : "Xplorwing Cab",
          booking_status: validBookingStatuses.has(rawBooking) ? rawBooking : "open",
        };
      });
  } catch {
    return [];
  }
}

export const MEN_ONLY_INCLUSION_TAG = "Men-only group";

/**
 * Keeps the internal "Men-only group" inclusion tag in sync with the selected
 * group preference without modifying or losing any other inclusion entries.
 */
export function applyGroupPreferenceToInclusions(
  inclusions: string[],
  preference: "open" | "women" | "men"
): string[] {
  const cleaned = inclusions
    .map((line) => line.trim())
    .filter((line) => Boolean(line) && !/^men[-\s]+only(\s+group|\s+trip)?$/i.test(line));
  if (preference === "men") {
    cleaned.push(MEN_ONLY_INCLUSION_TAG);
  }
  return cleaned;
}

/**
 * Generates a unique booking reference prefixed with the selected departure date
 * (`FLK-YYYYMMDD-XXXX`) so non-UUID synthetic departures remain strictly scoped.
 */
export function buildDepartureBookingReference(departureDate?: string | null): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  const cleanDate = (departureDate || "").trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    return `FLK-${cleanDate.replace(/-/g, "")}-${suffix}`;
  }
  return `FLK-${suffix}`;
}

/**
 * Extracts a `YYYY-MM-DD` departure date from a `FLK-YYYYMMDD-XXXX` booking reference.
 */
export function extractDepartureDateFromReference(
  bookingReference?: string | null
): string | null {
  if (!bookingReference || typeof bookingReference !== "string") return null;
  const match = bookingReference.trim().toUpperCase().match(/^FLK-(\d{4})(\d{2})(\d{2})-[A-Z0-9]+$/);
  if (!match) return null;
  const [, yyyy, mm, dd] = match;
  const month = Number(mm);
  const day = Number(dd);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${yyyy}-${mm}-${dd}`;
}
