import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

interface OlaCredentials {
  apiKey?: string;
  clientId?: string;
  clientSecret?: string;
  source: "env" | "db" | "none";
}

let cachedOAuthToken: { token: string; expiresAt: number; clientId: string } | null = null;

async function resolveCredentials(
  admin: ReturnType<typeof createClient>
): Promise<OlaCredentials> {
  const envKey = (Deno.env.get("OLA_MAPS_API_KEY") ?? "").trim();
  const envClientId = (Deno.env.get("OLA_MAPS_CLIENT_ID") ?? "").trim();
  const envClientSecret = (Deno.env.get("OLA_MAPS_CLIENT_SECRET") ?? "").trim();

  if (envKey) return { apiKey: envKey, source: "env" };
  if (envClientId && envClientSecret) {
    return { clientId: envClientId, clientSecret: envClientSecret, source: "env" };
  }

  try {
    const { data } = await admin
      .from("ola_maps_credentials")
      .select("api_key, client_id, client_secret")
      .limit(1)
      .maybeSingle();

    const dbKey = (data?.api_key ?? "").trim();
    const dbClientId = (data?.client_id ?? "").trim();
    const dbClientSecret = (data?.client_secret ?? "").trim();

    if (dbKey) return { apiKey: dbKey, source: "db" };
    if (dbClientId && dbClientSecret) {
      return { clientId: dbClientId, clientSecret: dbClientSecret, source: "db" };
    }
  } catch {
    // Table may not exist yet before migration
  }

  return { source: "none" };
}

async function getOAuthToken(clientId: string, clientSecret: string): Promise<string | null> {
  if (
    cachedOAuthToken &&
    cachedOAuthToken.clientId === clientId &&
    Date.now() < cachedOAuthToken.expiresAt - 60_000
  ) {
    return cachedOAuthToken.token;
  }

  const form = new URLSearchParams({
    grant_type: "client_credentials",
    scope: "openid",
    client_id: clientId,
    client_secret: clientSecret,
  });

  const res = await fetch("https://account.olamaps.io/realms/olamaps/protocol/openid-connect/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  }).catch(() => null);

  let data = res && res.ok ? await res.json().catch(() => null) : null;

  // Fallback to api.olamaps.io auth endpoint if realm URL differs
  if (!data?.access_token) {
    const altRes = await fetch("https://api.olamaps.io/auth/v1/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: clientId,
        client_secret: clientSecret,
      }).toString(),
    }).catch(() => null);
    if (altRes && altRes.ok) {
      data = await altRes.json().catch(() => null);
    }
  }

  if (!data?.access_token) return null;

  const expiresInSec = Number(data.expires_in ?? 1800);
  cachedOAuthToken = {
    token: String(data.access_token),
    expiresAt: Date.now() + expiresInSec * 1000,
    clientId,
  };
  return cachedOAuthToken.token;
}

async function olaFetch(
  url: URL,
  creds: OlaCredentials,
  init: RequestInit = {}
): Promise<Response | null> {
  const headers = new Headers(init.headers);
  headers.set("X-Request-Id", crypto.randomUUID());

  if (creds.apiKey) {
    url.searchParams.set("api_key", creds.apiKey);
    return fetch(url.toString(), { ...init, headers });
  }

  if (creds.clientId && creds.clientSecret) {
    const token = await getOAuthToken(creds.clientId, creds.clientSecret);
    if (!token) return null;
    headers.set("Authorization", `Bearer ${token}`);
    return fetch(url.toString(), { ...init, headers });
  }

  return null;
}

function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey);

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? "");
    const creds = await resolveCredentials(admin);
    const configured = creds.source !== "none";

    if (action === "status") {
      const authMode = creds.apiKey ? "api_key" : creds.clientId ? "oauth" : "none";
      return json({
        configured,
        authMode,
        mode: authMode,
        hasApiKey: Boolean(creds.apiKey),
        hasOAuth: Boolean(creds.clientId && creds.clientSecret),
        dbConfigured: creds.source === "db",
        envConfigured: creds.source === "env",
        source: creds.source,
      });
    }

    if (action === "map-config") {
      let bearerToken = "";
      if (!creds.apiKey && creds.clientId && creds.clientSecret) {
        bearerToken = (await getOAuthToken(creds.clientId, creds.clientSecret)) ?? "";
      }
      return json({
        configured,
        apiKey: creds.apiKey || "",
        bearerToken,
        styleUrl: creds.apiKey
          ? `https://api.olamaps.io/tiles/vector/v1/styles/default-light-standard/style.json?api_key=${encodeURIComponent(creds.apiKey)}`
          : bearerToken
          ? `https://api.olamaps.io/tiles/vector/v1/styles/default-light-standard/style.json`
          : "",
      });
    }

    if (action === "autocomplete") {
      const input = String(body?.input ?? "").trim();
      const biasCity = String(body?.biasCity ?? "").toLowerCase();
      const loc = body?.location as { lat?: number; lng?: number } | undefined;
      if (input.length < 2) return json({ predictions: [], provider: "ola_maps" });

      if (!configured) {
        return json({ unconfigured: true, predictions: [], provider: "none" });
      }

      const url = new URL("https://api.olamaps.io/places/v1/autocomplete");
      url.searchParams.set("input", input);
      url.searchParams.set("language", "en");
      if (typeof loc?.lat === "number" && typeof loc?.lng === "number") {
        url.searchParams.set("location", `${loc.lat},${loc.lng}`);
      } else if (biasCity === "bangalore") {
        url.searchParams.set("location", "12.9716,77.5946");
      } else if (biasCity === "hyderabad") {
        url.searchParams.set("location", "17.3850,78.4867");
      }

      const res = await olaFetch(url, creds);
      if (!res || !res.ok) {
        return json({ predictions: [], provider: "ola_maps_error", status: res?.status });
      }

      const data = await res.json().catch(() => ({}));
      const rawPreds = Array.isArray(data?.predictions) ? data.predictions : [];
      const predictions = rawPreds.map((p: Record<string, unknown>) => {
        const geom = p.geometry as { location?: { lat?: number; lng?: number } } | undefined;
        const sf = p.structured_formatting as { main_text?: string; secondary_text?: string } | undefined;
        return {
          description: String(p.description ?? ""),
          placeId: String(p.place_id ?? ""),
          mainText: sf?.main_text ? String(sf.main_text) : undefined,
          secondaryText: sf?.secondary_text ? String(sf.secondary_text) : undefined,
          lat: geom?.location?.lat,
          lng: geom?.location?.lng,
        };
      }).filter((p: { description: string }) => p.description.length > 0);

      return json({ predictions, provider: "ola_maps" });
    }

    if (action === "details") {
      const placeId = String(body?.placeId ?? "").trim();
      if (!placeId) return json({ error: "placeId required" }, 400);
      if (!configured) return json({ unconfigured: true }, 200);

      const url = new URL("https://api.olamaps.io/places/v1/details");
      url.searchParams.set("place_id", placeId);

      const res = await olaFetch(url, creds);
      if (!res || !res.ok) {
        return json({ error: "Ola Maps place details failed", status: res?.status }, 502);
      }

      const data = await res.json().catch(() => ({}));
      const result = data?.result ?? data;
      const loc = result?.geometry?.location;
      if (typeof loc?.lat !== "number" || typeof loc?.lng !== "number") {
        return json({ error: "Coordinates not found for place" }, 404);
      }

      return json({
        address: String(result?.formatted_address || result?.name || ""),
        lat: loc.lat,
        lng: loc.lng,
        placeId,
        provider: "ola_maps",
      });
    }

    if (action === "reverse-geocode") {
      const lat = Number(body?.lat);
      const lng = Number(body?.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return json({ error: "Valid lat and lng required" }, 400);
      }
      if (!configured) return json({ unconfigured: true }, 200);

      const url = new URL("https://api.olamaps.io/places/v1/reverse-geocode");
      url.searchParams.set("latlng", `${lat},${lng}`);
      url.searchParams.set("language", "en");

      const res = await olaFetch(url, creds);
      if (!res || !res.ok) {
        return json({ error: "Reverse geocode failed" }, 502);
      }
      const data = await res.json().catch(() => ({}));
      const formatted = data?.results?.[0]?.formatted_address || "";
      return json({ formatted_address: formatted, provider: "ola_maps" });
    }

    if (action === "distance") {
      const decodePolyline = (encoded: string): Array<[number, number]> => {
        if (!encoded) return [];
        const coords: Array<[number, number]> = [];
        let index = 0;
        let lat = 0;
        let lng = 0;
        while (index < encoded.length) {
          let b = 0;
          let shift = 0;
          let result = 0;
          do {
            b = encoded.charCodeAt(index++) - 63;
            result |= (b & 0x1f) << shift;
            shift += 5;
          } while (b >= 0x20 && index < encoded.length);
          const dlat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
          lat += dlat;

          shift = 0;
          result = 0;
          do {
            b = encoded.charCodeAt(index++) - 63;
            result |= (b & 0x1f) << shift;
            shift += 5;
          } while (b >= 0x20 && index < encoded.length);
          const dlng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
          lng += dlng;

          coords.push([lng / 1e5, lat / 1e5]);
        }
        return coords;
      };

      const origin = body?.origin as { lat?: number; lng?: number } | undefined;
      const destination = body?.destination as { lat?: number; lng?: number } | undefined;
      const includePolyline = Boolean(body?.includePolyline);
      const departureTime = Number(body?.departureTime) || Math.floor(Date.now() / 1000);
      const rawWaypoints = Array.isArray(body?.waypoints)
        ? (body.waypoints as Array<{ lat?: number; lng?: number }>)
        : [];
      const waypoints = rawWaypoints
        .map((w) => ({ lat: Number(w?.lat), lng: Number(w?.lng) }))
        .filter((w) => Number.isFinite(w.lat) && Number.isFinite(w.lng));

      if (
        !origin ||
        !destination ||
        !Number.isFinite(Number(origin.lat)) ||
        !Number.isFinite(Number(origin.lng)) ||
        !Number.isFinite(Number(destination.lat)) ||
        !Number.isFinite(Number(destination.lng))
      ) {
        return json({ error: "Valid origin and destination coordinates required" }, 400);
      }

      const oLat = Number(origin.lat);
      const oLng = Number(origin.lng);
      const dLat = Number(destination.lat);
      const dLng = Number(destination.lng);

      const points = [{ lat: oLat, lng: oLng }, ...waypoints, { lat: dLat, lng: dLng }];

      const originKey = `${oLat.toFixed(3)},${oLng.toFixed(3)}`;
      const wpHash =
        waypoints.length > 0
          ? `|wp:${waypoints.map((w) => `${w.lat.toFixed(3)},${w.lng.toFixed(3)}`).join(";")}`
          : "";
      const destKey = `${dLat.toFixed(3)},${dLng.toFixed(3)}${wpHash}`;

      // 1. Check cache (skip when road polyline is explicitly requested)
      if (!includePolyline) {
        try {
          const { data: cached } = await admin
            .from("ola_distance_cache")
            .select("distance_km, duration_mins, provider")
            .eq("origin_key", originKey)
            .eq("dest_key", destKey)
            .maybeSingle();

          if (cached && Number(cached.distance_km) > 0 && cached.provider !== "haversine") {
            return json({
              distanceKm: Number(cached.distance_km),
              durationMins: Number(cached.duration_mins),
              provider: cached.provider,
              cached: true,
            });
          }
        } catch {
          // Cache table might not exist yet
        }
      }

      let distanceKm = 0;
      let durationMins = 0;
      let provider = "haversine";
      let polylineCoords: Array<[number, number]> | undefined;

      // 2. Try Ola Maps Directions API first (traffic-aware duration + real road geometry)
      if (configured) {
        const dirUrl = new URL("https://api.olamaps.io/routing/v1/directions");
        dirUrl.searchParams.set("origin", `${oLat},${oLng}`);
        dirUrl.searchParams.set("destination", `${dLat},${dLng}`);
        if (waypoints.length > 0) {
          dirUrl.searchParams.set(
            "waypoints",
            waypoints.map((w) => `${w.lat},${w.lng}`).join("|")
          );
        }
        dirUrl.searchParams.set("mode", "driving");
        dirUrl.searchParams.set("alternatives", "false");
        dirUrl.searchParams.set("steps", "false");
        dirUrl.searchParams.set("overview", includePolyline ? "full" : "simplified");
        dirUrl.searchParams.set("departure_time", String(departureTime));

        const dirRes = await olaFetch(dirUrl, creds, { method: "POST" });
        if (dirRes && dirRes.ok) {
          const dirData = await dirRes.json().catch(() => null);
          const route = dirData?.routes?.[0];
          const legs = Array.isArray(route?.legs)
            ? (route.legs as Array<{
                distance?: number | { value?: number };
                duration?: number | { value?: number };
              }>)
            : [];
          const totalMeters = legs.reduce(
            (sum, l) =>
              sum +
              Number(typeof l?.distance === "number" ? l.distance : l?.distance?.value ?? 0),
            0
          );
          const totalSec = legs.reduce(
            (sum, l) =>
              sum +
              Number(typeof l?.duration === "number" ? l.duration : l?.duration?.value ?? 0),
            0
          );
          if (totalMeters > 0) {
            distanceKm = Number((totalMeters / 1000).toFixed(1));
            durationMins = Math.max(1, Math.round(totalSec / 60));
            provider = "ola_maps";
            if (includePolyline && typeof route?.overview_polyline === "string") {
              const decoded = decodePolyline(route.overview_polyline);
              if (decoded.length > 1) polylineCoords = decoded;
            }
          }
        }

        // Fallback: leg-by-leg Ola Distance Matrix if Directions failed
        if (distanceKm === 0) {
          let sumMeters = 0;
          let sumSec = 0;
          let allLegsOk = true;
          for (let i = 0; i < points.length - 1; i++) {
            const p1 = points[i];
            const p2 = points[i + 1];
            const dmUrl = new URL("https://api.olamaps.io/routing/v1/distanceMatrix");
            dmUrl.searchParams.set("origins", `${p1.lat},${p1.lng}`);
            dmUrl.searchParams.set("destinations", `${p2.lat},${p2.lng}`);
            dmUrl.searchParams.set("mode", "driving");

            const dmRes = await olaFetch(dmUrl, creds);
            if (dmRes && dmRes.ok) {
              const dmData = await dmRes.json().catch(() => null);
              const el = dmData?.rows?.[0]?.elements?.[0];
              const legMeters = Number(el?.distance?.value ?? el?.distance ?? 0);
              const legSec = Number(el?.duration?.value ?? el?.duration ?? 0);
              if (legMeters > 0) {
                sumMeters += legMeters;
                sumSec += legSec;
              } else {
                allLegsOk = false;
                break;
              }
            } else {
              allLegsOk = false;
              break;
            }
          }
          if (allLegsOk && sumMeters > 0) {
            distanceKm = Number((sumMeters / 1000).toFixed(1));
            durationMins = Math.max(1, Math.round(sumSec / 60));
            provider = "ola_maps";
          }
        }
      }

      // 3. Fallback to OSRM real road network (multi-stop compatible + geometry)
      if (distanceKm === 0) {
        const osrmCoords = points.map((p) => `${p.lng},${p.lat}`).join(";");
        const osrmRes = await fetch(
          `https://router.project-osrm.org/route/v1/driving/${osrmCoords}?overview=${
            includePolyline ? "full" : "false"
          }&geometries=geojson`
        ).catch(() => null);

        if (osrmRes && osrmRes.ok) {
          const osrmData = await osrmRes.json().catch(() => null);
          const route = osrmData?.routes?.[0];
          if (route?.distance > 0) {
            distanceKm = Number((Number(route.distance) / 1000).toFixed(1));
            durationMins = Math.max(1, Math.round(Number(route.duration) / 60));
            provider = "osrm";
            if (
              includePolyline &&
              Array.isArray(route?.geometry?.coordinates) &&
              route.geometry.coordinates.length > 1
            ) {
              polylineCoords = route.geometry.coordinates as Array<[number, number]>;
            }
          }
        }
      }

      // 4. Final straight-line × 1.3 fallback across all legs
      if (distanceKm === 0) {
        let sumRawKm = 0;
        for (let i = 0; i < points.length - 1; i++) {
          sumRawKm += haversineKm(points[i], points[i + 1]) * 1.3;
        }
        distanceKm = Number(Math.max(1, sumRawKm).toFixed(1));
        durationMins = Math.max(5, Math.round(distanceKm * 1.4));
        provider = "haversine";
      }

      // Store in cache when real road distance was resolved
      if (provider !== "haversine") {
        try {
          await admin.from("ola_distance_cache").upsert({
            origin_key: originKey,
            dest_key: destKey,
            distance_km: distanceKm,
            duration_mins: durationMins,
            provider,
            updated_at: new Date().toISOString(),
          });
        } catch {
          // Ignore cache write errors
        }
      }

      return json({
        distanceKm,
        durationMins,
        provider,
        ...(polylineCoords && polylineCoords.length > 1 ? { polylineCoords } : {}),
      });
    }

    return json({ error: `Unknown action: ${action}` }, 400);
  } catch (err: unknown) {
    return json({ error: err instanceof Error ? err.message : "Internal error" }, 500);
  }
});
