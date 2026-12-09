import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface OutstationRouteOverride {
  id: string;
  originCity: "bangalore" | "hyderabad";
  state: string;
  fromCode: string;
  fromCity: string;
  toCode: string;
  toCity: string;
  distanceKm: number;
  roundTripBufferKm: number;
  oneWayBufferKm: number;
  placeType?: string;
  dropLat?: number;
  dropLng?: number;
  dropPlaceId?: string;
  active: boolean;
}

export const OUTSTATION_ROUTES_UPDATED_EVENT = "wings:outstation-routes-updated";
const LOCAL_STORAGE_KEY = "wings_outstation_routes_v1";
const PLATFORM_SETTINGS_ID = "00000000-0000-0000-0000-000000000001";

export function normalizeRouteKey(originCity: string, toCity: string, toCode?: string) {
  const o = originCity.trim().toLowerCase();
  const c = (toCode || toCity).trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  return `${o}::${c}`;
}

export function readCachedOutstationRoutes(): OutstationRouteOverride[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

let inFlightRoutesFetch: Promise<{
  routes: OutstationRouteOverride[];
  columnMissing: boolean;
}> | null = null;

export async function fetchOutstationRoutes(): Promise<{
  routes: OutstationRouteOverride[];
  columnMissing: boolean;
}> {
  if (inFlightRoutesFetch) return inFlightRoutesFetch;
  inFlightRoutesFetch = (async () => {
    try {
      const { data, error } = await supabase
        .from("platform_settings" as any)
        .select("outstation_routes")
        .limit(1)
        .maybeSingle();

      if (error) {
        const msg = error.message?.toLowerCase() || "";
        const columnMissing = msg.includes("outstation_routes") || error.code === "42703";
        return { routes: readCachedOutstationRoutes(), columnMissing };
      }

      const raw = (data as any)?.outstation_routes;
      if (Array.isArray(raw)) {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(raw));
        return { routes: raw as OutstationRouteOverride[], columnMissing: false };
      }
      return { routes: readCachedOutstationRoutes(), columnMissing: false };
    } catch {
      return { routes: readCachedOutstationRoutes(), columnMissing: false };
    } finally {
      inFlightRoutesFetch = null;
    }
  })();
  return inFlightRoutesFetch;
}

export async function saveOutstationRoutes(
  routes: OutstationRouteOverride[]
): Promise<{ savedToDb: boolean; columnMissing: boolean }> {
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(routes));
  window.dispatchEvent(new CustomEvent(OUTSTATION_ROUTES_UPDATED_EVENT, { detail: routes }));

  try {
    const { data: existing } = await supabase
      .from("platform_settings" as any)
      .select("id")
      .limit(1)
      .maybeSingle();

    const targetId = (existing as any)?.id || PLATFORM_SETTINGS_ID;
    const { error } = await supabase
      .from("platform_settings" as any)
      .upsert(
        { id: targetId, outstation_routes: routes, updated_at: new Date().toISOString() },
        { onConflict: "id" }
      );

    if (error) {
      const msg = error.message?.toLowerCase() || "";
      const columnMissing = msg.includes("outstation_routes") || error.code === "42703";
      return { savedToDb: false, columnMissing };
    }

    return { savedToDb: true, columnMissing: false };
  } catch {
    return { savedToDb: false, columnMissing: false };
  }
}

export function useOutstationRoutes(): OutstationRouteOverride[] {
  const [routes, setRoutes] = useState<OutstationRouteOverride[]>(() =>
    readCachedOutstationRoutes()
  );

  useEffect(() => {
    let active = true;
    fetchOutstationRoutes().then(({ routes: loaded }) => {
      if (active) setRoutes(loaded);
    });
    const onUpdate = (e: Event) => {
      const detail = (e as CustomEvent<OutstationRouteOverride[]>).detail;
      if (Array.isArray(detail)) setRoutes(detail);
    };
    window.addEventListener(OUTSTATION_ROUTES_UPDATED_EVENT, onUpdate);
    return () => {
      active = false;
      window.removeEventListener(OUTSTATION_ROUTES_UPDATED_EVENT, onUpdate);
    };
  }, []);

  return routes;
}
