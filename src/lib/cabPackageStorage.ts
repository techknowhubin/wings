import { supabase } from "@/integrations/supabase/client";
import { olaRouteDistance } from "@/lib/olaMaps";
import {
  CabDestination,
  CabItineraryPackage,
  CabPackageFareComponent,
  CabPackageStop,
  CabRouteDistanceOverride,
  DEFAULT_FARE_COMPONENTS,
} from "@/lib/cabPackageEstimator";
import { SEED_DESTINATIONS, SEED_ITINERARY_PACKAGES } from "@/lib/cabPackageSeed";

export const CAB_PACKAGES_UPDATED_EVENT = "wings:cab-packages-updated";

const LS_DESTINATIONS = "wings_cab_pkg_destinations_v2";
const LS_PACKAGES = "wings_cab_pkg_itineraries_v2";
const LS_COMPONENTS = "wings_cab_pkg_fare_components_v1";
const LS_OVERRIDES = "wings_cab_pkg_route_overrides_v1";
const LEG_CACHE_PREFIX = "wings_pkg_leg_v2_";

export const BENGALURU_PICKUP_PRESETS = [
  { label: "Bengaluru (Center)", address: "Bengaluru, Karnataka", lat: 12.9716, lng: 77.5946 },
  { label: "HSR Layout", address: "HSR Layout, Bengaluru, Karnataka", lat: 12.9121, lng: 77.6446 },
  { label: "Whitefield", address: "Whitefield, Bengaluru, Karnataka", lat: 12.9698, lng: 77.75 },
  { label: "Indiranagar", address: "Indiranagar, Bengaluru, Karnataka", lat: 12.9784, lng: 77.6408 },
  { label: "Electronic City", address: "Electronic City, Bengaluru, Karnataka", lat: 12.8452, lng: 77.6602 },
  { label: "Koramangala", address: "Koramangala, Bengaluru, Karnataka", lat: 12.9352, lng: 77.6245 },
  { label: "Hebbal / Airport Rd", address: "Hebbal, Bengaluru, Karnataka", lat: 13.0354, lng: 77.5988 },
];

function readLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeLS<T>(key: string, val: T) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore storage quota
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isUuid(val?: string | null): val is string {
  return Boolean(val && UUID_RE.test(val));
}

export interface CabPackageCatalogData {
  destinations: CabDestination[];
  packages: CabItineraryPackage[];
  fareComponents: CabPackageFareComponent[];
  overrides: CabRouteDistanceOverride[];
  fromSupabase: boolean;
  dbReachable: boolean;
}

const SEED_DEST_BY_SLUG = new Map(SEED_DESTINATIONS.map((d) => [d.slug, d]));
const SEED_PKG_BY_SLUG = new Map(SEED_ITINERARY_PACKAGES.map((p) => [p.slug, p]));

function isStaleBuildOrDevAssetUrl(url?: string | null): boolean {
  if (!url) return true;
  const u = url.trim();
  if (!u) return true;
  // Vite dev-mode paths (/src/...) or hashed /assets/... paths stored in DB break across builds/environments
  return u.startsWith("/src/") || u.startsWith("/assets/");
}

function isWikimediaUrl(url: string): boolean {
  return url.includes("wikimedia.org");
}

function enrichDestination(d: CabDestination): CabDestination {
  const seed = SEED_DEST_BY_SLUG.get(d.slug);
  const seedImg = seed?.image_url || null;
  const dbImg = d.image_url?.trim() || "";
  const useSeed =
    Boolean(seedImg) &&
    (isStaleBuildOrDevAssetUrl(dbImg) ||
      isWikimediaUrl(dbImg) ||
      (String(seedImg).includes("xw-spot-") && !dbImg.includes("xw-spot-")));
  return {
    ...d,
    image_url: useSeed ? seedImg : dbImg || seedImg,
    best_time_to_visit: d.best_time_to_visit || seed?.best_time_to_visit || null,
    opening_timings: d.opening_timings || seed?.opening_timings || null,
    highlights: d.highlights || seed?.highlights || null,
  };
}

function enrichPackage(p: CabItineraryPackage): CabItineraryPackage {
  const seed = SEED_PKG_BY_SLUG.get(p.slug);
  const firstStopImg = p.stops?.find((s) => s.destination?.image_url)?.destination?.image_url || null;
  const dbImg = p.image_url?.trim() || "";
  const resolvedImg = !isStaleBuildOrDevAssetUrl(dbImg)
    ? dbImg
    : seed?.image_url || firstStopImg || null;
  return {
    ...p,
    image_url: resolvedImg,
    approx_distance_km:
      Number(p.approx_distance_km) > 0
        ? Number(p.approx_distance_km)
        : Number(seed?.approx_distance_km || 0),
    highlights: p.highlights?.length ? p.highlights : seed?.highlights || null,
    inclusions: p.inclusions?.length ? p.inclusions : seed?.inclusions || null,
    exclusions: p.exclusions?.length ? p.exclusions : seed?.exclusions || null,
    terms_conditions: p.terms_conditions || seed?.terms_conditions || null,
  };
}

export async function fetchCabPackageCatalog(includeInactive = false): Promise<CabPackageCatalogData> {
  const lsDest = readLS<CabDestination[]>(LS_DESTINATIONS, SEED_DESTINATIONS);
  const lsPkgs = readLS<CabItineraryPackage[]>(LS_PACKAGES, SEED_ITINERARY_PACKAGES);
  const lsComps = readLS<CabPackageFareComponent[]>(LS_COMPONENTS, DEFAULT_FARE_COMPONENTS);
  const lsOverrides = readLS<CabRouteDistanceOverride[]>(LS_OVERRIDES, []);

  try {
    const [destRes, pkgRes, stopRes, compRes, ovRes] = await Promise.all([
      supabase.from("cab_destinations" as any).select("*").order("name", { ascending: true }),
      supabase.from("cab_itinerary_packages" as any).select("*").order("display_order", { ascending: true }),
      supabase.from("cab_package_stops" as any).select("*").order("stop_sequence", { ascending: true }),
      supabase.from("cab_package_fare_components" as any).select("*").order("sort_order", { ascending: true }),
      supabase.from("cab_route_distance_overrides" as any).select("*"),
    ]);

    const dbReachable = !destRes.error && !pkgRes.error && !compRes.error;

    if (dbReachable && Array.isArray(pkgRes.data) && pkgRes.data.length > 0) {
      const destinations = ((destRes.data as any[]) as CabDestination[]).map(enrichDestination);
      const destById = new Map(destinations.map((d) => [d.id, d]));
      const stopsByPkg = new Map<string, CabPackageStop[]>();

      for (const s of (stopRes.data || []) as any[]) {
        const arr = stopsByPkg.get(s.package_id) || [];
        arr.push({
          ...s,
          suggested_halt_hours: Number(s.suggested_halt_hours ?? 2),
          destination: destById.get(s.destination_id),
        });
        stopsByPkg.set(s.package_id, arr);
      }

      const packages: CabItineraryPackage[] = (pkgRes.data as any[]).map((p) =>
        enrichPackage({
          ...p,
          stops: (stopsByPkg.get(p.id) || []).sort((a, b) => a.stop_sequence - b.stop_sequence),
        })
      );

      const rawComps: CabPackageFareComponent[] =
        !compRes.error && Array.isArray(compRes.data) && compRes.data.length > 0
          ? (compRes.data as any[]).map((c) => ({ ...c, amount: Number(c.amount) || 0 }))
          : lsComps;
      const existingCompKeys = new Set(rawComps.map((c) => c.component_key));
      const fareComponents: CabPackageFareComponent[] = [
        ...rawComps,
        ...DEFAULT_FARE_COMPONENTS.filter((dc) => !existingCompKeys.has(dc.component_key)),
      ].sort((a, b) => a.sort_order - b.sort_order);

      const overrides: CabRouteDistanceOverride[] =
        !ovRes.error && Array.isArray(ovRes.data)
          ? (ovRes.data as any[]).map((o) => ({
              ...o,
              manual_distance_km: Number(o.manual_distance_km) || 0,
            }))
          : lsOverrides;

      return {
        destinations: includeInactive ? destinations : destinations.filter((d) => d.is_active),
        packages: includeInactive ? packages : packages.filter((p) => p.is_active),
        fareComponents,
        overrides,
        fromSupabase: true,
        dbReachable: true,
      };
    }

    // Even if packages aren't seeded yet, use DB fare components if present
    const dbComps: CabPackageFareComponent[] =
      !compRes.error && Array.isArray(compRes.data) && compRes.data.length > 0
        ? (compRes.data as any[]).map((c) => ({ ...c, amount: Number(c.amount) || 0 }))
        : lsComps;

    return {
      destinations: includeInactive ? lsDest : lsDest.filter((d) => d.is_active),
      packages: includeInactive ? lsPkgs : lsPkgs.filter((p) => p.is_active),
      fareComponents: dbComps,
      overrides: lsOverrides,
      fromSupabase: false,
      dbReachable,
    };
  } catch {
    // Tables not reachable; use local/seed fallback
  }

  return {
    destinations: includeInactive ? lsDest : lsDest.filter((d) => d.is_active),
    packages: includeInactive ? lsPkgs : lsPkgs.filter((p) => p.is_active),
    fareComponents: lsComps,
    overrides: lsOverrides,
    fromSupabase: false,
    dbReachable: false,
  };
}

/**
 * Seeds the 105 destinations, 30 curated itinerary packages, their stops,
 * and any missing fare components into Supabase when the DB is freshly migrated.
 */
export async function seedCatalogToSupabase(): Promise<{ ok: boolean; error?: string }> {
  try {
    // 1. Upsert all seed destinations by slug and get real UUIDs
    const destPayload = SEED_DESTINATIONS.map((d) => ({
      name: d.name,
      slug: d.slug,
      city: d.city,
      state: d.state,
      latitude: d.latitude,
      longitude: d.longitude,
      category: d.category,
      image_url: d.image_url || null,
      is_active: d.is_active,
    }));

    const { data: upDests, error: destErr } = await supabase
      .from("cab_destinations" as any)
      .upsert(destPayload as any, { onConflict: "slug" })
      .select("id, slug");

    if (destErr) return { ok: false, error: destErr.message };

    const destUuidBySlug = new Map<string, string>(
      ((upDests || []) as any[]).map((d) => [d.slug, d.id])
    );
    const seedIdToSlug = new Map<string, string>(
      SEED_DESTINATIONS.map((d) => [d.id, d.slug])
    );

    // 2. Upsert all seed packages by slug and get real UUIDs
    const pkgPayload = SEED_ITINERARY_PACKAGES.map((pkg) => ({
      name: pkg.name,
      slug: pkg.slug,
      starting_location: pkg.starting_location,
      starting_lat: pkg.starting_lat,
      starting_lng: pkg.starting_lng,
      category: pkg.category,
      description: pkg.description,
      duration_days: pkg.duration_days,
      duration_nights: pkg.duration_nights,
      duration_label: pkg.duration_label,
      image_url: pkg.image_url || null,
      is_featured: pkg.is_featured,
      display_order: pkg.display_order,
      is_active: pkg.is_active,
    }));

    const { data: upPkgs, error: pkgErr } = await supabase
      .from("cab_itinerary_packages" as any)
      .upsert(pkgPayload as any, { onConflict: "slug" })
      .select("id, slug");

    if (pkgErr) return { ok: false, error: pkgErr.message };

    const pkgUuidBySlug = new Map<string, string>(
      ((upPkgs || []) as any[]).map((p) => [p.slug, p.id])
    );

    // 3. Insert stops for each package using real UUIDs
    for (const pkg of SEED_ITINERARY_PACKAGES) {
      const dbPkgId = pkgUuidBySlug.get(pkg.slug);
      if (!dbPkgId || !Array.isArray(pkg.stops)) continue;

      const resolvedStops = pkg.stops
        .map((s, idx) => {
          const destSlug = s.destination?.slug || seedIdToSlug.get(s.destination_id);
          const dbDestId = destSlug ? destUuidBySlug.get(destSlug) : undefined;
          if (!dbDestId) return null;
          return {
            package_id: dbPkgId,
            destination_id: dbDestId,
            stop_sequence: idx + 1,
            suggested_halt_hours: s.suggested_halt_hours,
            is_optional: s.is_optional,
          };
        })
        .filter(Boolean);

      await supabase.from("cab_package_stops" as any).delete().eq("package_id", dbPkgId);
      if (resolvedStops.length > 0) {
        const { error: stopErr } = await supabase
          .from("cab_package_stops" as any)
          .insert(resolvedStops as any);
        if (stopErr) return { ok: false, error: stopErr.message };
      }
    }

    // 4. Ensure default fare components exist without overwriting existing edits
    const compPayload = DEFAULT_FARE_COMPONENTS.map((c) => ({
      component_key: c.component_key,
      component_name: c.component_name,
      charge_type: c.charge_type,
      amount: c.amount,
      vehicle_category: c.vehicle_category,
      is_enabled: c.is_enabled,
      is_core: Boolean(c.is_core),
      effective_date: c.effective_date || null,
      notes: c.notes || null,
      sort_order: c.sort_order,
    }));
    await supabase
      .from("cab_package_fare_components" as any)
      .upsert(compPayload as any, { onConflict: "component_key", ignoreDuplicates: true });

    window.dispatchEvent(new CustomEvent(CAB_PACKAGES_UPDATED_EVENT));
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || "Failed to seed catalog" };
  }
}

export async function saveLocalFareComponents(
  components: CabPackageFareComponent[]
): Promise<{ savedToDb: boolean; data?: CabPackageFareComponent[]; error?: string }> {
  writeLS(LS_COMPONENTS, components);
  window.dispatchEvent(new CustomEvent(CAB_PACKAGES_UPDATED_EVENT));
  try {
    // Omit id so PostgREST batch upsert has uniform keys and matches on component_key
    const payload = components.map((c) => ({
      component_key: c.component_key,
      component_name: c.component_name,
      charge_type: c.charge_type,
      amount: c.amount,
      vehicle_category: c.vehicle_category,
      is_enabled: c.is_enabled,
      is_core: Boolean(c.is_core),
      effective_date: c.effective_date || null,
      notes: c.notes || null,
      sort_order: c.sort_order,
    }));
    const { data, error } = await supabase
      .from("cab_package_fare_components" as any)
      .upsert(payload as any, { onConflict: "component_key" })
      .select("*")
      .order("sort_order", { ascending: true });
    if (!error) {
      const normalized = (data as any[])?.map((c) => ({ ...c, amount: Number(c.amount) || 0 }));
      return { savedToDb: true, data: normalized };
    }
    return { savedToDb: false, error: error.message };
  } catch (err: any) {
    return { savedToDb: false, error: err?.message };
  }
}

export async function deleteFareComponentFromDb(id: string): Promise<{ ok: boolean; error?: string }> {
  if (!isUuid(id)) return { ok: true };
  try {
    const { error } = await supabase.from("cab_package_fare_components" as any).delete().eq("id", id);
    if (error) return { ok: false, error: error.message };
    window.dispatchEvent(new CustomEvent(CAB_PACKAGES_UPDATED_EVENT));
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message };
  }
}

export async function saveDestinationsCatalog(
  destinations: CabDestination[]
): Promise<{ savedToDb: boolean; data?: CabDestination[]; error?: string }> {
  writeLS(LS_DESTINATIONS, destinations);
  window.dispatchEvent(new CustomEvent(CAB_PACKAGES_UPDATED_EVENT));
  try {
    const basePayload = destinations.map((d) => ({
      name: d.name,
      slug: d.slug,
      city: d.city,
      state: d.state,
      latitude: d.latitude,
      longitude: d.longitude,
      category: d.category,
      image_url: d.image_url || null,
      is_active: d.is_active,
    }));
    const fullPayload = destinations.map((d, idx) => ({
      ...basePayload[idx],
      best_time_to_visit: d.best_time_to_visit || null,
      opening_timings: d.opening_timings || null,
      highlights: d.highlights || null,
    }));
    let { data, error } = await supabase
      .from("cab_destinations" as any)
      .upsert(fullPayload as any, { onConflict: "slug" })
      .select("*")
      .order("name", { ascending: true });
    if (error && error.message?.includes("column")) {
      const retry = await supabase
        .from("cab_destinations" as any)
        .upsert(basePayload as any, { onConflict: "slug" })
        .select("*")
        .order("name", { ascending: true });
      data = retry.data;
      error = retry.error;
    }
    if (!error) {
      return { savedToDb: true, data: ((data as any[]) as CabDestination[]).map(enrichDestination) };
    }
    return { savedToDb: false, error: error.message };
  } catch (err: any) {
    return { savedToDb: false, error: err?.message };
  }
}

export async function deleteDestinationFromDb(id: string): Promise<{ ok: boolean; error?: string }> {
  if (!isUuid(id)) return { ok: true };
  try {
    const { error } = await supabase.from("cab_destinations" as any).delete().eq("id", id);
    if (error) return { ok: false, error: error.message };
    window.dispatchEvent(new CustomEvent(CAB_PACKAGES_UPDATED_EVENT));
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message };
  }
}

export async function savePackagesCatalog(
  packages: CabItineraryPackage[],
  destinations: CabDestination[] = []
): Promise<{ savedToDb: boolean; error?: string }> {
  writeLS(LS_PACKAGES, packages);
  window.dispatchEvent(new CustomEvent(CAB_PACKAGES_UPDATED_EVENT));
  try {
    // Build destination slug -> UUID map from Supabase, and upsert any unsaved stop destinations first
    const { data: existingDests, error: fetchDestErr } = await supabase
      .from("cab_destinations" as any)
      .select("id, slug");
    if (fetchDestErr) return { savedToDb: false, error: fetchDestErr.message };

    const destUuidBySlug = new Map<string, string>(
      ((existingDests || []) as any[]).map((d) => [d.slug, d.id])
    );
    const localDestById = new Map(destinations.map((d) => [d.id, d]));

    // Ensure any stop destinations not yet in DB are upserted first
    const missingDests: CabDestination[] = [];
    for (const pkg of packages) {
      for (const s of pkg.stops || []) {
        const destObj = s.destination || localDestById.get(s.destination_id);
        if (destObj && !destUuidBySlug.has(destObj.slug)) {
          if (!missingDests.some((m) => m.slug === destObj.slug)) {
            missingDests.push(destObj);
          }
        }
      }
    }
    if (missingDests.length > 0) {
      const { data: addedDests, error: addDestErr } = await supabase
        .from("cab_destinations" as any)
        .upsert(
          missingDests.map((d) => ({
            name: d.name,
            slug: d.slug,
            city: d.city,
            state: d.state,
            latitude: d.latitude,
            longitude: d.longitude,
            category: d.category,
            image_url: d.image_url || null,
            is_active: d.is_active,
          })) as any,
          { onConflict: "slug" }
        )
        .select("id, slug");
      if (addDestErr) return { savedToDb: false, error: addDestErr.message };
      for (const d of (addedDests || []) as any[]) {
        destUuidBySlug.set(d.slug, d.id);
      }
    }

    for (const pkg of packages) {
      const { data: upPkg, error: pkgErr } = await supabase
        .from("cab_itinerary_packages" as any)
        .upsert(
          {
            name: pkg.name,
            slug: pkg.slug,
            starting_location: pkg.starting_location,
            starting_lat: pkg.starting_lat,
            starting_lng: pkg.starting_lng,
            category: pkg.category,
            description: pkg.description,
            duration_days: pkg.duration_days,
            duration_nights: pkg.duration_nights,
            duration_label: pkg.duration_label,
            image_url: pkg.image_url || null,
            is_featured: pkg.is_featured,
            display_order: pkg.display_order,
            is_active: pkg.is_active,
          } as any,
          { onConflict: "slug" }
        )
        .select("id")
        .maybeSingle();
      if (pkgErr) return { savedToDb: false, error: pkgErr.message };
      const dbPkgId = (upPkg as any)?.id;
      if (dbPkgId && Array.isArray(pkg.stops)) {
        await supabase.from("cab_package_stops" as any).delete().eq("package_id", dbPkgId);
        const validStops = pkg.stops
          .map((s, idx) => {
            const destObj = s.destination || localDestById.get(s.destination_id);
            const resolvedDestId = isUuid(s.destination_id)
              ? s.destination_id
              : destObj
              ? destUuidBySlug.get(destObj.slug)
              : undefined;
            if (!resolvedDestId) return null;
            return {
              package_id: dbPkgId,
              destination_id: resolvedDestId,
              stop_sequence: idx + 1,
              suggested_halt_hours: s.suggested_halt_hours,
              is_optional: s.is_optional,
            };
          })
          .filter(Boolean);
        if (validStops.length > 0) {
          const { error: stopErr } = await supabase
            .from("cab_package_stops" as any)
            .insert(validStops as any);
          if (stopErr) return { savedToDb: false, error: stopErr.message };
        }
      }
    }
    return { savedToDb: true };
  } catch (err: any) {
    return { savedToDb: false, error: err?.message };
  }
}

export async function deletePackageFromDb(id: string): Promise<{ ok: boolean; error?: string }> {
  if (!isUuid(id)) return { ok: true };
  try {
    const { error } = await supabase.from("cab_itinerary_packages" as any).delete().eq("id", id);
    if (error) return { ok: false, error: error.message };
    window.dispatchEvent(new CustomEvent(CAB_PACKAGES_UPDATED_EVENT));
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message };
  }
}

export async function saveRouteOverrides(
  overrides: CabRouteDistanceOverride[]
): Promise<{ savedToDb: boolean; data?: CabRouteDistanceOverride[]; error?: string }> {
  writeLS(LS_OVERRIDES, overrides);
  window.dispatchEvent(new CustomEvent(CAB_PACKAGES_UPDATED_EVENT));
  try {
    if (overrides.length === 0) return { savedToDb: true, data: [] };
    const { data, error } = await supabase
      .from("cab_route_distance_overrides" as any)
      .upsert(
        overrides.map((o) => ({
          origin_key: o.origin_key,
          destination_key: o.destination_key,
          manual_distance_km: o.manual_distance_km,
          distance_source: o.distance_source,
        })) as any,
        { onConflict: "origin_key,destination_key" }
      )
      .select("*");
    if (!error) {
      return {
        savedToDb: true,
        data: (data as any[])?.map((o) => ({ ...o, manual_distance_km: Number(o.manual_distance_km) || 0 })),
      };
    }
    return { savedToDb: false, error: error.message };
  } catch (err: any) {
    return { savedToDb: false, error: err?.message };
  }
}

export async function deleteRouteOverrideFromDb(id: string): Promise<{ ok: boolean; error?: string }> {
  if (!isUuid(id)) return { ok: true };
  try {
    const { error } = await supabase.from("cab_route_distance_overrides" as any).delete().eq("id", id);
    if (error) return { ok: false, error: error.message };
    window.dispatchEvent(new CustomEvent(CAB_PACKAGES_UPDATED_EVENT));
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message };
  }
}

export interface RouteLegPoint {
  key: string;
  name: string;
  lat: number;
  lng: number;
}

export interface CalculatedRouteLeg {
  id: string;
  from: RouteLegPoint;
  to: RouteLegPoint;
  mapDistanceKm: number | null;
  manualDistanceKm: number | null;
  effectiveDistanceKm: number;
  durationMins: number | null;
  source: "ola_maps" | "manual" | "unavailable";
  polylineCoords?: [number, number][];
}

export function makeRouteKey(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

export async function resolveLegDistances(
  points: RouteLegPoint[],
  overrides: CabRouteDistanceOverride[],
  manualLegEdits: Record<string, number | null> = {}
): Promise<CalculatedRouteLeg[]> {
  if (points.length < 2) return [];

  const overrideMap = new Map(
    overrides.map((o) => [`${makeRouteKey(o.origin_key)}__${makeRouteKey(o.destination_key)}`, o])
  );

  const legs: CalculatedRouteLeg[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i];
    const to = points[i + 1];
    const legId = `${from.key}__${to.key}__${i}`;
    const manualUserVal = manualLegEdits[legId];
    const dbOv = overrideMap.get(`${makeRouteKey(from.name)}__${makeRouteKey(to.name)}`);

    let mapDistanceKm: number | null = null;
    let durationMins: number | null = null;
    let mapSource: "ola_maps" | "unavailable" = "unavailable";
    let polylineCoords: [number, number][] | undefined;

    const cacheKey = `${LEG_CACHE_PREFIX}${from.lat.toFixed(3)}_${from.lng.toFixed(3)}_${to.lat.toFixed(3)}_${to.lng.toFixed(3)}`;
    let cachedHit = false;
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (
          parsed?.km > 0 &&
          Array.isArray(parsed?.poly) &&
          parsed.poly.length > 1 &&
          Date.now() - (parsed.ts || 0) < 7 * 24 * 60 * 60 * 1000
        ) {
          mapDistanceKm = Number(parsed.km);
          durationMins = Number(parsed.mins || 0) || null;
          polylineCoords = parsed.poly as [number, number][];
          mapSource = "ola_maps";
          cachedHit = true;
        }
      }
    } catch {
      // ignore
    }

    if (!cachedHit) {
      try {
        const res = await olaRouteDistance(
          { lat: from.lat, lng: from.lng },
          { lat: to.lat, lng: to.lng },
          undefined,
          { includePolyline: true }
        );
        if (res && res.distanceKm > 0) {
          mapDistanceKm = Math.round(res.distanceKm * 10) / 10;
          durationMins = res.durationMins;
          polylineCoords = res.polylineCoords;
          mapSource = "ola_maps";
          if (res.provider !== "haversine") {
            try {
              localStorage.setItem(
                cacheKey,
                JSON.stringify({
                  km: mapDistanceKm,
                  mins: durationMins,
                  poly: polylineCoords,
                  ts: Date.now(),
                })
              );
            } catch {
              // ignore
            }
          }
        }
      } catch {
        // Fall back to Haversine road-factor estimate so nearby/unmapped spots (e.g. Hampi) never block creation
        const toRad = (deg: number) => (deg * Math.PI) / 180;
        const dLat = toRad(to.lat - from.lat);
        const dLng = toRad(to.lng - from.lng);
        const a =
          Math.sin(dLat / 2) ** 2 +
          Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLng / 2) ** 2;
        const straightKm = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        const estKm = Math.max(1, Math.round(straightKm * 1.3 * 10) / 10);
        mapDistanceKm = estKm;
        durationMins = Math.max(5, Math.round((estKm / 35) * 60));
        mapSource = "ola_maps";
      }
    }

    const manualVal =
      typeof manualUserVal === "number" && manualUserVal > 0
        ? manualUserVal
        : dbOv && dbOv.manual_distance_km > 0
        ? dbOv.manual_distance_km
        : null;

    const source: CalculatedRouteLeg["source"] =
      manualVal !== null ? "manual" : mapSource;
    const effectiveDistanceKm =
      manualVal !== null ? manualVal : mapDistanceKm ?? 0;

    legs.push({
      id: legId,
      from,
      to,
      mapDistanceKm,
      manualDistanceKm: manualVal,
      effectiveDistanceKm,
      durationMins,
      source,
      polylineCoords,
    });
  }

  return legs;
}
