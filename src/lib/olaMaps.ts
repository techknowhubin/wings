import { supabase } from "@/integrations/supabase/client";

export type OutstationCabCategory =
  | "Sedan"
  | "MUV"
  | "SUV"
  | "Tempo Traveller"
  | "Urbania";

export type LocalCabCategory = "Sedan" | "MUV" | "SUV";

export interface OutstationRateRule {
  round_trip_per_km: number;
  standard_round_trip_per_km?: number;
  one_way_per_km: number;
  standard_one_way_per_km?: number;
  base_min_fare: number;
  extra_hr_rate?: number;
  included_hours_per_day?: number;
  one_way_enabled?: boolean;
}

export interface LocalRateRule {
  pkg_4h_40km: number;
  pkg_8h_80km: number;
  pkg_12h_120km: number;
  extra_km_rate: number;
  extra_hr_rate: number;
  p2p_base: number;
  p2p_included_km: number;
  p2p_per_km: number;
}

export type PlatformFeeModule = "outstation" | "local" | "airport";

export interface PlatformFeeRule {
  enabled: boolean;
  mode: "percent" | "flat";
  value: number;
}

export interface AirportCategoryRate {
  base_fare: number;
  extra_km_rate: number;
}

export interface TimeWindowDriverCharges {
  early_morning_charge: number;
  evening_night_charge: number;
  late_night_charge: number;
}

export interface AirportRatesConfig extends TimeWindowDriverCharges {
  included_distance_km: number;
  pickup_parking_charge: number;
  rates: Record<LocalCabCategory, AirportCategoryRate>;
}

export type CabSliderServiceKey = "airport" | "outstation" | "local" | "p2p";

export interface PremiumCabSlideItem {
  id: string;
  enabled: boolean;
  service: CabSliderServiceKey;
  pill: string;
  imageUrl: string;
  alt: string;
  headline: string;
  subline: string;
  description: string;
  ctaLabel?: string;
  ctaLink?: string;
}

export interface PremiumCabsSliderConfig {
  autoplay_enabled: boolean;
  autoplay_interval_sec: number;
  show_service_pills: boolean;
  show_thumbnails: boolean;
  slides: PremiumCabSlideItem[];
}

export const DEFAULT_PREMIUM_CABS_SLIDER: PremiumCabsSliderConfig = {
  autoplay_enabled: true,
  autoplay_interval_sec: 5.5,
  show_service_pills: true,
  show_thumbnails: true,
  slides: [
    {
      id: "slide-airport",
      enabled: true,
      service: "airport",
      pill: "Airport Cabs",
      imageUrl: "",
      alt: "Xplorwing Airport Transfer Cabs",
      headline: "Xplorwing Airport Transfers",
      subline: "Hyderabad (RGIA) · Bangalore (KIA) · Major Indian Airports",
      description:
        "Guaranteed on-time pickups and terminal drops with live flight tracking, transparent 35 km included slabs, and sanitized sedans, MUVs, and SUVs.",
      ctaLabel: "",
      ctaLink: "",
    },
    {
      id: "slide-outstation",
      enabled: true,
      service: "outstation",
      pill: "Outstation",
      imageUrl: "",
      alt: "Xplorwing Outstation Highway Cabs",
      headline: "Xplorwing Intercity Outstation",
      subline: "Curated Weekend Escapes · Corporate Intercity · Multi-Stop Tours",
      description:
        "Travel comfortably across states with verified highway chauffeurs, optional stops in between, and transparent automated per-km billing.",
      ctaLabel: "",
      ctaLink: "",
    },
    {
      id: "slide-local",
      enabled: true,
      service: "local",
      pill: "Local Hourly",
      imageUrl: "",
      alt: "Xplorwing Local Hourly Cab Rentals",
      headline: "Xplorwing City Hourly Rentals",
      subline: "Flexible 4h / 40km · 8h / 80km · 12h / 120km Packages",
      description:
        "Keep a dedicated chauffeur-driven cab at your disposal for meetings, shopping visits, weddings, or city sightseeing without booking separate point trips.",
      ctaLabel: "",
      ctaLink: "",
    },
    {
      id: "slide-p2p",
      enabled: true,
      service: "p2p",
      pill: "P2P Rides",
      imageUrl: "",
      alt: "Xplorwing Point-to-Point Direct Transfers",
      headline: "Xplorwing Point-to-Point Transfers",
      subline: "Instant Route Pricing · Zero Hidden Surges",
      description:
        "Direct A-to-B rides anywhere across city corridors with exact road distance pricing locked upfront before your chauffeur departs.",
      ctaLabel: "",
      ctaLink: "",
    },
    {
      id: "slide-exec",
      enabled: true,
      service: "outstation",
      pill: "Group & Executive",
      imageUrl: "",
      alt: "Xplorwing Group Travel & Luxury Fleet",
      headline: "Executive SUVs, Tempo & Urbania",
      subline: "Sedans · Ertiga MUVs · Innova Crysta · 12–17 Seat Vans",
      description:
        "From solo executive travel to 17-seater Tempo Travellers and Force Urbania vans for retreats and family tours, backed by 24×7 live dispatch support.",
      ctaLabel: "",
      ctaLink: "",
    },
  ],
};

export interface CabFareSettings {
  id: string;
  ola_maps_enabled: boolean;
  prefer_automated_outstation_fares: boolean;
  outstation_one_way_enabled: boolean;
  platform_fee_enabled: boolean;
  platform_fee_mode: "percent" | "flat";
  platform_fee_value: number;
  platform_fee_outstation: boolean;
  platform_fee_local: boolean;
  platform_fee_airport: boolean;
  platform_fees: Record<PlatformFeeModule, PlatformFeeRule>;
  min_km_per_day: number;
  outstation_included_hours_per_day?: number;
  driver_bata_per_day: number;
  night_charge: number;
  night_start_hour: number;
  night_end_hour: number;
  outstation_buffer_km: number;
  unused_km_discount_enabled: boolean;
  unused_km_discount_percent: number;
  low_utilization_threshold_km_per_day: number;
  min_outstation_round_trip_km: number;
  min_outstation_one_way_km: number;
  outstation_rates: Record<OutstationCabCategory, OutstationRateRule>;
  outstation_time_charges: TimeWindowDriverCharges;
  local_rates: Record<LocalCabCategory, LocalRateRule>;
  local_time_charges: TimeWindowDriverCharges;
  airport_rates: AirportRatesConfig;
  premium_cabs_slider: PremiumCabsSliderConfig;
  updated_at?: string;
}

export const CAB_FARE_SETTINGS_ID = "00000000-0000-0000-0000-000000000001";

export const DEFAULT_CAB_FARE_SETTINGS: CabFareSettings = {
  id: CAB_FARE_SETTINGS_ID,
  ola_maps_enabled: true,
  prefer_automated_outstation_fares: true,
  outstation_one_way_enabled: true,
  platform_fee_enabled: true,
  platform_fee_mode: "percent",
  platform_fee_value: 5,
  platform_fee_outstation: true,
  platform_fee_local: true,
  platform_fee_airport: true,
  platform_fees: {
    outstation: { enabled: true, mode: "percent", value: 5 },
    local: { enabled: true, mode: "percent", value: 5 },
    airport: { enabled: true, mode: "percent", value: 5 },
  },
  min_km_per_day: 250,
  outstation_included_hours_per_day: 24,
  driver_bata_per_day: 500,
  night_charge: 300,
  night_start_hour: 22,
  night_end_hour: 5,
  outstation_buffer_km: 0,
  unused_km_discount_enabled: true,
  unused_km_discount_percent: 50,
  low_utilization_threshold_km_per_day: 200,
  min_outstation_round_trip_km: 250,
  min_outstation_one_way_km: 150,
  outstation_rates: {
    Sedan: {
      round_trip_per_km: 13,
      one_way_per_km: 16,
      base_min_fare: 2200,
      extra_hr_rate: 150,
      one_way_enabled: true,
    },
    MUV: {
      round_trip_per_km: 16,
      one_way_per_km: 19,
      base_min_fare: 2800,
      extra_hr_rate: 200,
      one_way_enabled: true,
    },
    SUV: {
      round_trip_per_km: 19,
      one_way_per_km: 23,
      base_min_fare: 3400,
      extra_hr_rate: 250,
      one_way_enabled: true,
    },
    "Tempo Traveller": {
      round_trip_per_km: 26,
      one_way_per_km: 30,
      base_min_fare: 5500,
      extra_hr_rate: 350,
      one_way_enabled: false,
    },
    Urbania: {
      round_trip_per_km: 34,
      one_way_per_km: 40,
      base_min_fare: 7500,
      extra_hr_rate: 450,
      one_way_enabled: false,
    },
  },
  local_rates: {
    Sedan: {
      pkg_4h_40km: 1100,
      pkg_8h_80km: 2100,
      pkg_12h_120km: 3000,
      extra_km_rate: 15,
      extra_hr_rate: 150,
      p2p_base: 499,
      p2p_included_km: 10,
      p2p_per_km: 18,
    },
    MUV: {
      pkg_4h_40km: 1500,
      pkg_8h_80km: 2700,
      pkg_12h_120km: 3800,
      extra_km_rate: 19,
      extra_hr_rate: 200,
      p2p_base: 699,
      p2p_included_km: 10,
      p2p_per_km: 22,
    },
    SUV: {
      pkg_4h_40km: 1900,
      pkg_8h_80km: 3400,
      pkg_12h_120km: 4600,
      extra_km_rate: 22,
      extra_hr_rate: 250,
      p2p_base: 899,
      p2p_included_km: 10,
      p2p_per_km: 26,
    },
  },
  airport_rates: {
    included_distance_km: 35,
    pickup_parking_charge: 350,
    early_morning_charge: 150,
    evening_night_charge: 150,
    late_night_charge: 300,
    rates: {
      Sedan: { base_fare: 1099, extra_km_rate: 14 },
      MUV: { base_fare: 1699, extra_km_rate: 18 },
      SUV: { base_fare: 2299, extra_km_rate: 24 },
    },
  },
  local_time_charges: {
    early_morning_charge: 150,
    evening_night_charge: 150,
    late_night_charge: 300,
  },
  outstation_time_charges: {
    early_morning_charge: 150,
    evening_night_charge: 150,
    late_night_charge: 300,
  },
  premium_cabs_slider: DEFAULT_PREMIUM_CABS_SLIDER,
};

export interface OlaPrediction {
  placeId: string;
  description: string;
  mainText?: string;
  secondaryText?: string;
  lat?: number;
  lng?: number;
}

export interface OlaPlaceDetails {
  placeId: string;
  address: string;
  lat: number;
  lng: number;
}

export interface OlaRouteDistance {
  distanceKm: number;
  durationMins: number;
  provider: "ola_maps" | "ola_cache" | "osrm" | "haversine";
  cached?: boolean;
  polylineCoords?: [number, number][];
}

export interface OlaMapsStatus {
  configured: boolean;
  authMode: "api_key" | "oauth" | "none";
  hasApiKey: boolean;
  hasOAuth: boolean;
  dbConfigured?: boolean;
  envConfigured?: boolean;
  error?: string;
}

interface UntypedQuery {
  select: (cols: string) => UntypedQuery;
  eq: (col: string, val: string) => UntypedQuery;
  in: (col: string, vals: string[]) => Promise<{ data: unknown; error: { message?: string } | null }>;
  maybeSingle: () => Promise<{ data: unknown; error: { message?: string } | null }>;
  upsert: (
    values: Record<string, unknown>,
    options?: { onConflict?: string }
  ) => Promise<{ error: { message?: string } | null }>;
}

function getUntypedTable(tableName: string): UntypedQuery {
  return (supabase as unknown as { from: (name: string) => UntypedQuery }).from(
    tableName
  );
}

const CITY_CENTER_BIAS: Record<string, { lat: number; lng: number }> = {
  hyderabad: { lat: 17.385, lng: 78.4867 },
  bangalore: { lat: 12.9716, lng: 77.5946 },
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  visakhapatnam: { lat: 17.6868, lng: 83.2185 },
  vizag: { lat: 17.6868, lng: 83.2185 },
  vijayawada: { lat: 16.5062, lng: 80.648 },
  tirupati: { lat: 13.6288, lng: 79.4192 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  mumbai: { lat: 19.076, lng: 72.8777 },
  delhi: { lat: 28.6139, lng: 77.209 },
  pune: { lat: 18.5204, lng: 73.8567 },
  kochi: { lat: 9.9312, lng: 76.2673 },
};

function resolveCityBias(
  city?: string | null
): { lat: number; lng: number } | undefined {
  if (!city) return undefined;
  const key = city.trim().toLowerCase();
  return CITY_CENTER_BIAS[key];
}

function approxDistanceKm(
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(destination.lat - origin.lat);
  const dLng = toRad(destination.lng - origin.lng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(origin.lat)) *
      Math.cos(toRad(destination.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(1, Math.round(R * c * 1.3 * 10) / 10);
}

let cachedSettings: CabFareSettings | null = null;
let cachedSettingsAt = 0;
let inFlightSettingsPromise: Promise<CabFareSettings> | null = null;

function mergeFareSettings(raw: Partial<CabFareSettings>): CabFareSettings {
  const rawOut = (raw.outstation_rates ?? {}) as Partial<
    Record<OutstationCabCategory, Partial<OutstationRateRule>>
  >;
  const defOut = DEFAULT_CAB_FARE_SETTINGS.outstation_rates;
  const mergedOut: Record<OutstationCabCategory, OutstationRateRule> = {
    Sedan: { ...defOut.Sedan, ...(rawOut.Sedan ?? {}) },
    MUV: { ...defOut.MUV, ...(rawOut.MUV ?? {}) },
    SUV: { ...defOut.SUV, ...(rawOut.SUV ?? {}) },
    "Tempo Traveller": {
      ...defOut["Tempo Traveller"],
      ...(rawOut["Tempo Traveller"] ?? {}),
    },
    Urbania: { ...defOut.Urbania, ...(rawOut.Urbania ?? {}) },
  };

  const legacyMode: "percent" | "flat" =
    raw.platform_fee_mode === "flat" ? "flat" : "percent";
  const legacyValue = Number(
    raw.platform_fee_value ?? DEFAULT_CAB_FARE_SETTINGS.platform_fee_value
  );
  const rawFees = (raw.platform_fees ?? {}) as Partial<
    Record<PlatformFeeModule, Partial<PlatformFeeRule>>
  >;
  const buildFeeRule = (
    mod: PlatformFeeModule,
    legacyEnabled?: boolean
  ): PlatformFeeRule => {
    const incoming = rawFees[mod];
    if (incoming && typeof incoming === "object") {
      return {
        enabled: incoming.enabled ?? legacyEnabled ?? true,
        mode: incoming.mode === "flat" ? "flat" : "percent",
        value: Number.isFinite(Number(incoming.value))
          ? Number(incoming.value)
          : legacyValue,
      };
    }
    return {
      enabled: legacyEnabled ?? true,
      mode: legacyMode,
      value: legacyValue,
    };
  };

  return {
    ...DEFAULT_CAB_FARE_SETTINGS,
    ...raw,
    outstation_one_way_enabled:
      raw.outstation_one_way_enabled ??
      DEFAULT_CAB_FARE_SETTINGS.outstation_one_way_enabled,
    platform_fee_enabled:
      raw.platform_fee_enabled ?? DEFAULT_CAB_FARE_SETTINGS.platform_fee_enabled,
    platform_fee_mode: legacyMode,
    platform_fee_value: legacyValue,
    platform_fee_outstation:
      raw.platform_fee_outstation ??
      DEFAULT_CAB_FARE_SETTINGS.platform_fee_outstation,
    platform_fee_local:
      raw.platform_fee_local ?? DEFAULT_CAB_FARE_SETTINGS.platform_fee_local,
    platform_fee_airport:
      raw.platform_fee_airport ?? DEFAULT_CAB_FARE_SETTINGS.platform_fee_airport,
    platform_fees: {
      outstation: buildFeeRule("outstation", raw.platform_fee_outstation),
      local: buildFeeRule("local", raw.platform_fee_local),
      airport: buildFeeRule("airport", raw.platform_fee_airport),
    },
    outstation_included_hours_per_day: Number(
      raw.outstation_included_hours_per_day ??
        rawOut.Sedan?.included_hours_per_day ??
        DEFAULT_CAB_FARE_SETTINGS.outstation_included_hours_per_day ??
        24
    ),
    unused_km_discount_enabled:
      raw.unused_km_discount_enabled ??
      DEFAULT_CAB_FARE_SETTINGS.unused_km_discount_enabled,
    unused_km_discount_percent: Math.min(
      60,
      Math.max(
        0,
        Number(
          raw.unused_km_discount_percent ??
            DEFAULT_CAB_FARE_SETTINGS.unused_km_discount_percent
        )
      )
    ),
    low_utilization_threshold_km_per_day: Math.max(
      50,
      Number(
        raw.low_utilization_threshold_km_per_day ??
          DEFAULT_CAB_FARE_SETTINGS.low_utilization_threshold_km_per_day
      )
    ),
    min_outstation_round_trip_km: Math.max(
      50,
      Number(
        raw.min_outstation_round_trip_km ??
          DEFAULT_CAB_FARE_SETTINGS.min_outstation_round_trip_km
      )
    ),
    min_outstation_one_way_km: Math.max(
      50,
      Number(
        raw.min_outstation_one_way_km ??
          DEFAULT_CAB_FARE_SETTINGS.min_outstation_one_way_km
      )
    ),
    outstation_rates: mergedOut,
    outstation_time_charges: {
      early_morning_charge: Number(
        raw.outstation_time_charges?.early_morning_charge ??
          DEFAULT_CAB_FARE_SETTINGS.outstation_time_charges.early_morning_charge
      ),
      evening_night_charge: Number(
        raw.outstation_time_charges?.evening_night_charge ??
          DEFAULT_CAB_FARE_SETTINGS.outstation_time_charges.evening_night_charge
      ),
      late_night_charge: Number(
        raw.outstation_time_charges?.late_night_charge ??
          DEFAULT_CAB_FARE_SETTINGS.outstation_time_charges.late_night_charge
      ),
    },
    local_rates: {
      ...DEFAULT_CAB_FARE_SETTINGS.local_rates,
      ...(raw.local_rates ?? {}),
    },
    local_time_charges: {
      early_morning_charge: Number(
        raw.local_time_charges?.early_morning_charge ??
          DEFAULT_CAB_FARE_SETTINGS.local_time_charges.early_morning_charge
      ),
      evening_night_charge: Number(
        raw.local_time_charges?.evening_night_charge ??
          DEFAULT_CAB_FARE_SETTINGS.local_time_charges.evening_night_charge
      ),
      late_night_charge: Number(
        raw.local_time_charges?.late_night_charge ??
          DEFAULT_CAB_FARE_SETTINGS.local_time_charges.late_night_charge
      ),
    },
    airport_rates: {
      included_distance_km: Number(
        raw.airport_rates?.included_distance_km ??
          DEFAULT_CAB_FARE_SETTINGS.airport_rates.included_distance_km
      ),
      pickup_parking_charge: Number(
        raw.airport_rates?.pickup_parking_charge ??
          DEFAULT_CAB_FARE_SETTINGS.airport_rates.pickup_parking_charge
      ),
      early_morning_charge: Number(
        raw.airport_rates?.early_morning_charge ??
          DEFAULT_CAB_FARE_SETTINGS.airport_rates.early_morning_charge
      ),
      evening_night_charge: Number(
        raw.airport_rates?.evening_night_charge ??
          DEFAULT_CAB_FARE_SETTINGS.airport_rates.evening_night_charge
      ),
      late_night_charge: Number(
        raw.airport_rates?.late_night_charge ??
          DEFAULT_CAB_FARE_SETTINGS.airport_rates.late_night_charge
      ),
      rates: {
        ...DEFAULT_CAB_FARE_SETTINGS.airport_rates.rates,
        ...(raw.airport_rates?.rates ?? {}),
      },
    },
    premium_cabs_slider: {
      autoplay_enabled:
        raw.premium_cabs_slider?.autoplay_enabled ??
        DEFAULT_PREMIUM_CABS_SLIDER.autoplay_enabled,
      autoplay_interval_sec: Math.max(
        2,
        Number(
          raw.premium_cabs_slider?.autoplay_interval_sec ??
            DEFAULT_PREMIUM_CABS_SLIDER.autoplay_interval_sec
        )
      ),
      show_service_pills:
        raw.premium_cabs_slider?.show_service_pills ??
        DEFAULT_PREMIUM_CABS_SLIDER.show_service_pills,
      show_thumbnails:
        raw.premium_cabs_slider?.show_thumbnails ??
        DEFAULT_PREMIUM_CABS_SLIDER.show_thumbnails,
      slides:
        Array.isArray(raw.premium_cabs_slider?.slides) &&
        raw.premium_cabs_slider.slides.length > 0
          ? raw.premium_cabs_slider.slides.map((s, idx) => ({
              id: s.id || `slide-${idx + 1}`,
              enabled: s.enabled ?? true,
              service:
                s.service === "outstation" ||
                s.service === "local" ||
                s.service === "p2p"
                  ? s.service
                  : "airport",
              pill: s.pill ?? "",
              imageUrl: s.imageUrl ?? "",
              alt: s.alt ?? "",
              headline: s.headline ?? "",
              subline: s.subline ?? "",
              description: s.description ?? "",
              ctaLabel: s.ctaLabel ?? "",
              ctaLink: s.ctaLink ?? "",
            }))
          : DEFAULT_PREMIUM_CABS_SLIDER.slides,
    },
  };
}

export async function fetchCabFareSettings(
  forceRefresh = false
): Promise<CabFareSettings> {
  if (!forceRefresh && cachedSettings && Date.now() - cachedSettingsAt < 60_000) {
    return cachedSettings;
  }
  if (!forceRefresh && inFlightSettingsPromise) {
    return inFlightSettingsPromise;
  }

  inFlightSettingsPromise = (async () => {
    try {
      const { data, error } = await getUntypedTable("cab_fare_settings")
        .select("*")
        .eq("id", CAB_FARE_SETTINGS_ID)
        .maybeSingle();

      if (!error && data && typeof data === "object") {
        cachedSettings = mergeFareSettings(data as Partial<CabFareSettings>);
        cachedSettingsAt = Date.now();
        return cachedSettings;
      }
    } catch {
      // Fallback to defaults if migration hasn't run yet
    } finally {
      inFlightSettingsPromise = null;
    }

    return DEFAULT_CAB_FARE_SETTINGS;
  })();

  return inFlightSettingsPromise;
}

export interface CabGstRule {
  enabled: boolean;
  pct: number;
  inclusive: boolean;
}

export interface CabGstRates {
  outstation_cabs: CabGstRule;
  airport_cabs: CabGstRule;
}

export const DEFAULT_CAB_GST_RATES: CabGstRates = {
  outstation_cabs: { enabled: false, pct: 0, inclusive: false },
  airport_cabs: { enabled: false, pct: 0, inclusive: false },
};

let cachedGstRates: CabGstRates | null = null;
let cachedGstRatesAt = 0;
let inFlightGstPromise: Promise<CabGstRates> | null = null;

export async function fetchCabGstRates(
  forceRefresh = false
): Promise<CabGstRates> {
  if (!forceRefresh && cachedGstRates && Date.now() - cachedGstRatesAt < 60_000) {
    return cachedGstRates;
  }
  if (!forceRefresh && inFlightGstPromise) {
    return inFlightGstPromise;
  }

  inFlightGstPromise = (async () => {
    try {
      const { data, error } = await getUntypedTable("gst_settings")
        .select("*")
        .in("listing_type", ["GLOBAL", "outstation_cabs", "airport_cabs"]);

      if (!error && Array.isArray(data)) {
        const rows = data as Array<{
          listing_type?: string;
          is_enabled?: boolean;
          gst_percentage?: number | string;
          gst_inclusive?: boolean;
        }>;
        const globalRow = rows.find((r) => r.listing_type === "GLOBAL");
        const globalEnabled = Boolean(globalRow?.is_enabled);
        const buildRule = (key: "outstation_cabs" | "airport_cabs"): CabGstRule => {
          const row = rows.find((r) => r.listing_type === key);
          if (!globalEnabled || !row?.is_enabled) {
            return { enabled: false, pct: 0, inclusive: false };
          }
          return {
            enabled: true,
            pct: Math.max(0, Number(row.gst_percentage ?? 0)),
            inclusive: Boolean(row.gst_inclusive),
          };
        };
        cachedGstRates = {
          outstation_cabs: buildRule("outstation_cabs"),
          airport_cabs: buildRule("airport_cabs"),
        };
        cachedGstRatesAt = Date.now();
        return cachedGstRates;
      }
    } catch {
      // Fallback to defaults if gst_settings is unavailable
    } finally {
      inFlightGstPromise = null;
    }
    return DEFAULT_CAB_GST_RATES;
  })();

  return inFlightGstPromise;
}

export function computeCabDisplayGst(amount: number, rule: CabGstRule): number {
  if (!rule.enabled || rule.inclusive || rule.pct <= 0 || amount <= 0) return 0;
  return Math.round((amount * rule.pct) / 100);
}

export async function saveCabFareSettings(
  settings: Partial<CabFareSettings>
): Promise<CabFareSettings> {
  const merged = mergeFareSettings(settings);
  const payload: Record<string, unknown> = {
    id: CAB_FARE_SETTINGS_ID,
    ola_maps_enabled: merged.ola_maps_enabled,
    prefer_automated_outstation_fares: merged.prefer_automated_outstation_fares,
    outstation_one_way_enabled: merged.outstation_one_way_enabled,
    platform_fee_enabled: merged.platform_fee_enabled,
    platform_fee_mode: merged.platform_fees.outstation.mode,
    platform_fee_value: merged.platform_fees.outstation.value,
    platform_fee_outstation: merged.platform_fees.outstation.enabled,
    platform_fee_local: merged.platform_fees.local.enabled,
    platform_fee_airport: merged.platform_fees.airport.enabled,
    platform_fees: merged.platform_fees,
    min_km_per_day: merged.min_km_per_day,
    driver_bata_per_day: merged.driver_bata_per_day,
    night_charge: merged.night_charge,
    night_start_hour: merged.night_start_hour,
    night_end_hour: merged.night_end_hour,
    outstation_buffer_km: merged.outstation_buffer_km,
    unused_km_discount_enabled: merged.unused_km_discount_enabled,
    unused_km_discount_percent: merged.unused_km_discount_percent,
    low_utilization_threshold_km_per_day: merged.low_utilization_threshold_km_per_day,
    min_outstation_round_trip_km: merged.min_outstation_round_trip_km,
    min_outstation_one_way_km: merged.min_outstation_one_way_km,
    outstation_rates: merged.outstation_rates,
    outstation_time_charges: merged.outstation_time_charges,
    local_rates: merged.local_rates,
    local_time_charges: merged.local_time_charges,
    airport_rates: merged.airport_rates,
    premium_cabs_slider: merged.premium_cabs_slider,
    updated_at: new Date().toISOString(),
  };

  const { error } = await getUntypedTable("cab_fare_settings").upsert(payload, {
    onConflict: "id",
  });

  if (error) {
    throw new Error(error.message || "Failed to save cab fare settings");
  }

  cachedSettings = merged;
  cachedSettingsAt = Date.now();
  return merged;
}

export async function saveOlaMapsCredentials(creds: {
  apiKey: string;
  clientId: string;
  clientSecret: string;
}): Promise<void> {
  const { error } = await getUntypedTable("ola_maps_credentials").upsert(
    {
      id: CAB_FARE_SETTINGS_ID,
      api_key: creds.apiKey.trim(),
      client_id: creds.clientId.trim(),
      client_secret: creds.clientSecret.trim(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" }
  );

  if (error) {
    throw new Error(error.message || "Failed to save Ola Maps credentials");
  }
}

export async function fetchOlaMapsCredentialsMask(): Promise<{
  apiKey: string;
  clientId: string;
  clientSecret: string;
}> {
  const { data, error } = await getUntypedTable("ola_maps_credentials")
    .select("api_key, client_id, client_secret")
    .eq("id", CAB_FARE_SETTINGS_ID)
    .maybeSingle();

  if (error || !data || typeof data !== "object") {
    return { apiKey: "", clientId: "", clientSecret: "" };
  }

  const row = data as {
    api_key?: string;
    client_id?: string;
    client_secret?: string;
  };
  return {
    apiKey: row.api_key ?? "",
    clientId: row.client_id ?? "",
    clientSecret: row.client_secret ?? "",
  };
}

export async function checkOlaMapsStatus(): Promise<OlaMapsStatus> {
  try {
    const { data, error } = await supabase.functions.invoke("ola-maps", {
      body: { action: "status" },
    });
    if (error) {
      return {
        configured: false,
        authMode: "none",
        hasApiKey: false,
        hasOAuth: false,
        error: error.message || "Edge function unreachable",
      };
    }
    return data as OlaMapsStatus;
  } catch (err) {
    return {
      configured: false,
      authMode: "none",
      hasApiKey: false,
      hasOAuth: false,
      error: err instanceof Error ? err.message : "Failed to check Ola Maps status",
    };
  }
}

function getClientOlaApiKey(): string {
  const env = import.meta.env as Record<string, string | undefined>;
  return env.VITE_OLA_MAPS_API_KEY?.trim() ?? "";
}

let cachedMapConfig: { apiKey: string; bearerToken?: string; styleUrl: string } | null = null;

export async function getOlaMapsRenderConfig(): Promise<{
  apiKey: string;
  bearerToken?: string;
  styleUrl: string;
}> {
  if (cachedMapConfig?.styleUrl) return cachedMapConfig;

  const envKey = getClientOlaApiKey();
  if (envKey) {
    cachedMapConfig = {
      apiKey: envKey,
      styleUrl: `https://api.olamaps.io/tiles/vector/v1/styles/default-light-standard/style.json?api_key=${encodeURIComponent(envKey)}`,
    };
    return cachedMapConfig;
  }

  try {
    const { data, error } = await supabase.functions.invoke("ola-maps", {
      body: { action: "map-config" },
    });
    if (!error && data && typeof data === "object" && ((data as any).apiKey || (data as any).bearerToken)) {
      const apiKey = String((data as any).apiKey || "");
      const bearerToken = String((data as any).bearerToken || "");
      cachedMapConfig = {
        apiKey,
        bearerToken: bearerToken || undefined,
        styleUrl:
          String((data as any).styleUrl || "") ||
          (apiKey
            ? `https://api.olamaps.io/tiles/vector/v1/styles/default-light-standard/style.json?api_key=${encodeURIComponent(apiKey)}`
            : `https://api.olamaps.io/tiles/vector/v1/styles/default-light-standard/style.json`),
      };
      return cachedMapConfig;
    }
  } catch {
    // Fallback to DB credential lookup if edge function hasn't been redeployed
  }

  try {
    const { data } = await getUntypedTable("ola_maps_credentials")
      .select("api_key")
      .limit(1)
      .maybeSingle();
    const dbKey = String((data as { api_key?: string } | null)?.api_key ?? "").trim();
    if (dbKey) {
      cachedMapConfig = {
        apiKey: dbKey,
        styleUrl: `https://api.olamaps.io/tiles/vector/v1/styles/default-light-standard/style.json?api_key=${encodeURIComponent(dbKey)}`,
      };
      return cachedMapConfig;
    }
  } catch {
    // ignore
  }

  return { apiKey: "", styleUrl: "" };
}

export async function olaAutocomplete(
  input: string,
  biasCity?: string | null
): Promise<{
  predictions: OlaPrediction[];
  unconfigured: boolean;
}> {
  const trimmed = input.trim();
  if (trimmed.length < 2) {
    return { predictions: [], unconfigured: false };
  }

  const locationBias = resolveCityBias(biasCity);

  try {
    const { data, error } = await supabase.functions.invoke("ola-maps", {
      body: {
        action: "autocomplete",
        input: trimmed,
        location: locationBias,
      },
    });

    if (!error && data && typeof data === "object") {
      const payload = data as {
        predictions?: OlaPrediction[];
        unconfigured?: boolean;
      };
      if (!payload.unconfigured && Array.isArray(payload.predictions)) {
        return {
          predictions: payload.predictions,
          unconfigured: false,
        };
      }
      if (payload.unconfigured) {
        const directKey = getClientOlaApiKey();
        if (!directKey) {
          return { predictions: [], unconfigured: true };
        }
      }
    }
  } catch {
    // Fall through to optional client key fallback
  }

  const clientKey = getClientOlaApiKey();
  if (clientKey) {
    try {
      const params = new URLSearchParams({
        input: trimmed,
        language: "en",
        api_key: clientKey,
      });
      if (locationBias) {
        params.set("location", `${locationBias.lat},${locationBias.lng}`);
      }
      const res = await fetch(
        `https://api.olamaps.io/places/v1/autocomplete?${params.toString()}`
      );
      if (res.ok) {
        const raw = (await res.json()) as {
          predictions?: Array<{
            place_id?: string;
            description?: string;
            structured_formatting?: {
              main_text?: string;
              secondary_text?: string;
            };
            geometry?: { location?: { lat?: number; lng?: number } };
          }>;
        };
        const predictions: OlaPrediction[] = (raw.predictions ?? [])
          .filter((p) => Boolean(p.place_id && p.description))
          .slice(0, 7)
          .map((p) => ({
            placeId: p.place_id as string,
            description: p.description as string,
            mainText: p.structured_formatting?.main_text,
            secondaryText: p.structured_formatting?.secondary_text,
            lat: p.geometry?.location?.lat,
            lng: p.geometry?.location?.lng,
          }));
        return { predictions, unconfigured: false };
      }
    } catch {
      // Ignore direct fetch errors
    }
  }

  return { predictions: [], unconfigured: true };
}

export async function olaPlaceDetails(
  placeId: string
): Promise<OlaPlaceDetails | null> {
  if (!placeId) return null;

  try {
    const { data, error } = await supabase.functions.invoke("ola-maps", {
      body: { action: "details", placeId },
    });
    if (!error && data && typeof data === "object") {
      const result = data as {
        unconfigured?: boolean;
        lat?: number;
        lng?: number;
        address?: string;
        placeId?: string;
      };
      if (
        !result.unconfigured &&
        typeof result.lat === "number" &&
        typeof result.lng === "number"
      ) {
        return {
          placeId: result.placeId ?? placeId,
          address: result.address ?? "",
          lat: result.lat,
          lng: result.lng,
        };
      }
    }
  } catch {
    // Fall through to optional client key fallback
  }

  const clientKey = getClientOlaApiKey();
  if (clientKey) {
    try {
      const params = new URLSearchParams({
        place_id: placeId,
        api_key: clientKey,
      });
      const res = await fetch(
        `https://api.olamaps.io/places/v1/details?${params.toString()}`
      );
      if (res.ok) {
        const raw = (await res.json()) as {
          result?: {
            formatted_address?: string;
            name?: string;
            geometry?: { location?: { lat?: number; lng?: number } };
          };
        };
        const loc = raw.result?.geometry?.location;
        if (typeof loc?.lat === "number" && typeof loc?.lng === "number") {
          return {
            placeId,
            address: raw.result?.formatted_address ?? raw.result?.name ?? "",
            lat: loc.lat,
            lng: loc.lng,
          };
        }
      }
    } catch {
      // Ignore direct error
    }
  }

  return null;
}

export async function olaReverseGeocode(
  lat: number,
  lng: number
): Promise<string | null> {
  try {
    const { data, error } = await supabase.functions.invoke("ola-maps", {
      body: { action: "reverse-geocode", lat, lng },
    });
    if (!error && data && typeof data === "object") {
      const payload = data as { address?: string; unconfigured?: boolean };
      if (!payload.unconfigured && payload.address) {
        return payload.address;
      }
    }
  } catch {
    // Fall through to client key
  }

  const clientKey = getClientOlaApiKey();
  if (clientKey) {
    try {
      const params = new URLSearchParams({
        latlng: `${lat},${lng}`,
        language: "en",
        api_key: clientKey,
      });
      const res = await fetch(
        `https://api.olamaps.io/places/v1/reverse-geocode?${params.toString()}`
      );
      if (res.ok) {
        const raw = (await res.json()) as {
          results?: Array<{ formatted_address?: string }>;
        };
        const first = raw.results?.[0]?.formatted_address;
        if (first) return first;
      }
    } catch {
      // Ignore error
    }
  }

  return null;
}

export function decodeOlaPolyline(encoded: string): [number, number][] {
  if (!encoded) return [];
  const coords: [number, number][] = [];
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
}

export async function olaRouteDistance(
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number },
  waypoints?: Array<{ lat: number; lng: number }>,
  options?: { includePolyline?: boolean; departureTime?: number }
): Promise<OlaRouteDistance> {
  const cleanWaypoints = (waypoints ?? []).filter(
    (w) => Number.isFinite(w.lat) && Number.isFinite(w.lng)
  );
  const includePolyline = Boolean(options?.includePolyline);
  const departureTime = options?.departureTime || Math.floor(Date.now() / 1000);

  try {
    const { data, error } = await supabase.functions.invoke("ola-maps", {
      body: {
        action: "distance",
        origin,
        destination,
        waypoints: cleanWaypoints,
        includePolyline,
        departureTime,
      },
    });

    if (!error && data && typeof data === "object") {
      const payload = data as {
        distanceKm?: number;
        durationMins?: number;
        provider?: OlaRouteDistance["provider"];
        cached?: boolean;
        polylineCoords?: [number, number][];
      };
      const hasPoly =
        Array.isArray(payload.polylineCoords) && payload.polylineCoords.length > 1;
      if (
        typeof payload.distanceKm === "number" &&
        payload.distanceKm > 0 &&
        typeof payload.durationMins === "number" &&
        payload.provider !== "haversine" &&
        (!includePolyline || hasPoly)
      ) {
        return {
          distanceKm: payload.distanceKm,
          durationMins: payload.durationMins,
          provider: payload.provider ?? "ola_maps",
          cached: Boolean(payload.cached),
          polylineCoords: hasPoly ? payload.polylineCoords : undefined,
        };
      }
    }
  } catch {
    // Fall through to direct Ola Directions / OSRM / Haversine
  }

  // Direct Ola Maps Directions API (traffic-aware + full road polyline)
  try {
    const renderCfg = await getOlaMapsRenderConfig();
    const apiKey = renderCfg.apiKey || getClientOlaApiKey();
    const bearerToken = renderCfg.bearerToken;

    if (apiKey || bearerToken) {
      const params = new URLSearchParams({
        origin: `${origin.lat},${origin.lng}`,
        destination: `${destination.lat},${destination.lng}`,
        mode: "driving",
        alternatives: "false",
        steps: "false",
        overview: includePolyline ? "full" : "simplified",
        departure_time: String(departureTime),
      });
      if (cleanWaypoints.length > 0) {
        params.set(
          "waypoints",
          cleanWaypoints.map((w) => `${w.lat},${w.lng}`).join("|")
        );
      }
      if (apiKey) params.set("api_key", apiKey);

      const headers: Record<string, string> = {};
      if (!apiKey && bearerToken) {
        headers.Authorization = `Bearer ${bearerToken}`;
      }

      const dirRes = await fetch(
        `https://api.olamaps.io/routing/v1/directions?${params.toString()}`,
        { method: "POST", headers }
      );
      if (dirRes.ok) {
        const raw = (await dirRes.json()) as {
          routes?: Array<{
            overview_polyline?: string;
            legs?: Array<{
              distance?: number | { value?: number };
              duration?: number | { value?: number };
            }>;
          }>;
        };
        const route = raw.routes?.[0];
        const legs = Array.isArray(route?.legs) ? route.legs : [];
        const totalMeters = legs.reduce(
          (sum, l) =>
            sum +
            Number(typeof l?.distance === "number" ? l.distance : l?.distance?.value ?? 0),
          0
        );
        const totalSecs = legs.reduce(
          (sum, l) =>
            sum +
            Number(typeof l?.duration === "number" ? l.duration : l?.duration?.value ?? 0),
          0
        );
        if (totalMeters > 0) {
          const decoded =
            includePolyline && typeof route?.overview_polyline === "string"
              ? decodeOlaPolyline(route.overview_polyline)
              : undefined;
          return {
            distanceKm: Math.max(1, Math.round((totalMeters / 1000) * 10) / 10),
            durationMins: Math.max(5, Math.round(totalSecs / 60)),
            provider: "ola_maps",
            polylineCoords: decoded && decoded.length > 1 ? decoded : undefined,
          };
        }
      }
    }
  } catch {
    // Fall through to OSRM road network
  }

  // OSRM real road network fallback (with road geometry)
  const chain = [origin, ...cleanWaypoints, destination];
  try {
    const osrmCoords = chain.map((p) => `${p.lng},${p.lat}`).join(";");
    const osrmRes = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${osrmCoords}?overview=${
        includePolyline ? "full" : "false"
      }&geometries=geojson`
    );
    if (osrmRes.ok) {
      const osrmData = (await osrmRes.json()) as {
        routes?: Array<{
          distance?: number;
          duration?: number;
          geometry?: { coordinates?: [number, number][] };
        }>;
      };
      const route = osrmData.routes?.[0];
      if (route?.distance && route.distance > 0) {
        const poly =
          includePolyline &&
          Array.isArray(route.geometry?.coordinates) &&
          route.geometry.coordinates.length > 1
            ? route.geometry.coordinates
            : undefined;
        return {
          distanceKm: Math.max(1, Math.round((route.distance / 1000) * 10) / 10),
          durationMins: Math.max(5, Math.round((route.duration || 0) / 60)),
          provider: "osrm",
          polylineCoords: poly,
        };
      }
    }
  } catch {
    // Fall through to Haversine
  }

  let fallbackKm = 0;
  for (let i = 0; i < chain.length - 1; i++) {
    fallbackKm += approxDistanceKm(chain[i], chain[i + 1]);
  }
  fallbackKm = Math.max(1, Math.round(fallbackKm * 10) / 10);
  return {
    distanceKm: fallbackKm,
    durationMins: Math.max(10, Math.round((fallbackKm / 42) * 60)),
    provider: "haversine",
  };
}

export function calculateCabPlatformFee(
  baseAmount: number,
  settings: CabFareSettings,
  moduleType: PlatformFeeModule
): number {
  if (!settings.platform_fee_enabled || baseAmount <= 0) return 0;

  const rule = settings.platform_fees?.[moduleType];
  if (!rule || !rule.enabled) return 0;

  const val = Math.max(0, Number(rule.value || 0));
  if (val === 0) return 0;
  if (rule.mode === "flat") {
    return Math.round(val);
  }
  return Math.round((baseAmount * val) / 100);
}

export function isVehicleOneWayAllowed(
  category: OutstationCabCategory,
  settings: CabFareSettings
): boolean {
  if (!settings.outstation_one_way_enabled) return false;
  const rule = settings.outstation_rates[category];
  if (!rule) return true;
  if (typeof rule.one_way_enabled === "boolean") return rule.one_way_enabled;
  return category !== "Tempo Traveller" && category !== "Urbania";
}

export interface OutstationFareInput {
  oneWayDistanceKm: number;
  tripType: "one_way" | "round_trip";
  days?: number;
  pickupTime?: string; // HH:mm
  travelDate?: string; // yyyy-MM-dd
  returnDate?: string; // yyyy-MM-dd
  returnTime?: string; // HH:mm — time customer starts returning from destination
  oneWayDurationMins?: number;
  category: OutstationCabCategory;
  settings?: CabFareSettings;
}

export interface OutstationFareBreakdown {
  category: OutstationCabCategory;
  oneWayAllowed: boolean;
  oneWayDistanceKm: number;
  actualTripKm: number;
  effectiveBillableKm: number;
  unusedKm: number;
  unusedKmDiscount: number;
  avgKmPerDay: number;
  isLowUtilization: boolean;
  days: number;
  perKmRate: number;
  standardPerKmRate: number;
  distanceCharge: number;
  driverBataTotal: number;
  nightCharge: number;
  estimatedOneWayDurationMins: number;
  totalTripHours: number;
  includedHours: number;
  extraHours: number;
  extraHourRate: number;
  extraHourCharge: number;
  totalFare: number;
  standardTotalFare: number;
  platformFee: number;
  grandTotal: number;
  standardGrandTotal: number;
  rateDiscountSavings: number;
  includedKmNote: string;
}

export function isNightTimeHour(
  pickupTime: string | undefined,
  startHour: number,
  endHour: number
): boolean {
  if (!pickupTime) return false;
  const parts = pickupTime.split(":");
  const hour = Number(parts[0]);
  if (Number.isNaN(hour)) return false;
  if (startHour > endHour) {
    return hour >= startHour || hour < endHour;
  }
  return hour >= startHour && hour < endHour;
}

export function calculateOutstationFare(
  input: OutstationFareInput
): OutstationFareBreakdown {
  const settings = input.settings ?? DEFAULT_CAB_FARE_SETTINGS;
  const rule =
    settings.outstation_rates[input.category] ??
    DEFAULT_CAB_FARE_SETTINGS.outstation_rates.Sedan;

  const days = Math.max(1, Math.round(input.days ?? 1));
  const cleanDist = Math.max(1, input.oneWayDistanceKm) + Math.max(0, settings.outstation_buffer_km);

  const isRoundTrip = input.tripType === "round_trip";
  const actualTripKm = isRoundTrip ? cleanDist * 2 : cleanDist;
  const minRoundTripFloorKm = Math.max(
    0,
    Number(settings.min_outstation_round_trip_km ?? 250)
  );
  const minOneWayFloorKm = Math.max(
    0,
    Number(settings.min_outstation_one_way_km ?? 150)
  );
  // Round-trip minimum scales at min_outstation_round_trip_km (250 km) per day
  // (e.g. 3 days = 750 km); one-way enforces min_outstation_one_way_km (150 km).
  const minBillableKm = isRoundTrip
    ? minRoundTripFloorKm * days
    : minOneWayFloorKm;

  // Enforce minimum billable floor (150 km one-way, 250 km/day round trip)
  const effectiveBillableKm = Math.max(actualTripKm, minBillableKm);

  const perKmRate = isRoundTrip ? rule.round_trip_per_km : rule.one_way_per_km;
  const rawDistanceCharge = Math.round(effectiveBillableKm * perKmRate);
  const grossDistanceCharge = Math.max(rawDistanceCharge, rule.base_min_fare);

  const unusedKm = Math.max(0, Math.round(effectiveBillableKm - actualTripKm));
  const discountPct = settings.unused_km_discount_enabled
    ? Math.min(60, Math.max(0, Number(settings.unused_km_discount_percent ?? 50)))
    : 0;
  // Unused-KM discount (50% default) applies only to the unused balance km on multi-day round trips
  const rawUnusedDiscount =
    isRoundTrip && days > 1 && unusedKm > 0 && discountPct > 0
      ? Math.round(unusedKm * perKmRate * (discountPct / 100))
      : 0;
  const distanceCharge = Math.max(rule.base_min_fare, grossDistanceCharge - rawUnusedDiscount);
  const unusedKmDiscount = Math.max(0, grossDistanceCharge - distanceCharge);
  const avgKmPerDay = Math.round(actualTripKm / days);
  const lowThreshold = Math.max(
    50,
    Number(settings.low_utilization_threshold_km_per_day ?? 200)
  );
  const isLowUtilization = days > 1 && unusedKm > 0 && avgKmPerDay < lowThreshold;

  const estimatedOneWayDurationMins =
    typeof input.oneWayDurationMins === "number" && input.oneWayDurationMins > 0
      ? Math.round(input.oneWayDurationMins)
      : Math.max(30, Math.round((Math.max(1, input.oneWayDistanceKm) / 40) * 60));

  const driverBataTotal = Math.round(settings.driver_bata_per_day * days);
  // Outstation night allowance applies automatically only when the trip spans > 1 day
  // (round trip with a later return date, or one-way > 400 km/day).
  const overnightNights = Math.max(0, days - 1);
  const overnightNightCharge = Math.round(overnightNights * settings.night_charge);
  const { charge: pickupTimeCharge } = computeTimeWindowDriverCharge(
    input.pickupTime,
    settings.outstation_time_charges ?? DEFAULT_CAB_FARE_SETTINGS.outstation_time_charges,
    settings.night_charge
  );
  const nightCharge = overnightNightCharge + pickupTimeCharge;

  const extraHourRateMap: Record<OutstationCabCategory, number> = {
    Sedan: settings.local_rates?.Sedan?.extra_hr_rate ?? 150,
    MUV: settings.local_rates?.MUV?.extra_hr_rate ?? 200,
    SUV: settings.local_rates?.SUV?.extra_hr_rate ?? 250,
    "Tempo Traveller": 350,
    Urbania: 450,
  };
  const extraHourRate = Math.max(
    0,
    Number(rule.extra_hr_rate ?? extraHourRateMap[input.category] ?? 150)
  );
  // Standard 6 hours waiting included at destination for round trips (+24h per extra day)
  const STANDARD_INCLUDED_WAIT_HOURS = 6;
  const includedWaitHours = isRoundTrip
    ? STANDARD_INCLUDED_WAIT_HOURS + Math.max(0, days - 1) * 24
    : 0;
  const includedHours = isRoundTrip
    ? Math.round((estimatedOneWayDurationMins * 2) / 60) + includedWaitHours
    : Math.max(STANDARD_INCLUDED_WAIT_HOURS, Math.ceil(estimatedOneWayDurationMins / 60));

  let totalTripHours = Math.round((estimatedOneWayDurationMins / 60) * 10) / 10;
  let extraHours = 0;
  if (isRoundTrip && input.travelDate && input.returnDate && input.pickupTime && input.returnTime) {
    const startMs = new Date(`${input.travelDate}T${input.pickupTime}:00`).getTime();
    const returnDepartMs = new Date(`${input.returnDate}T${input.returnTime}:00`).getTime();
    if (Number.isFinite(startMs) && Number.isFinite(returnDepartMs)) {
      const arrivalAtDestMs = startMs + estimatedOneWayDurationMins * 60000;
      const waitMins = Math.max(0, Math.round((returnDepartMs - arrivalAtDestMs) / 60000));
      const totalMins = estimatedOneWayDurationMins * 2 + waitMins;
      totalTripHours = Math.round((totalMins / 60) * 10) / 10;
      const extraWaitMins = Math.max(0, waitMins - includedWaitHours * 60);
      extraHours = Math.ceil(extraWaitMins / 60);
    }
  } else if (isRoundTrip) {
    totalTripHours = Math.min(includedHours, Math.round(((estimatedOneWayDurationMins * 2) / 60) * 10) / 10);
  }

  const extraHourCharge = extraHours * extraHourRate;

  const totalFare = distanceCharge + driverBataTotal + nightCharge + extraHourCharge;
  const platformFee = calculateCabPlatformFee(totalFare, settings, "outstation");
  const oneWayAllowed = isVehicleOneWayAllowed(input.category, settings);

  const grandTotal = totalFare + platformFee;
  const stdRateRaw = isRoundTrip
    ? Number(rule.standard_round_trip_per_km ?? 0)
    : Number(rule.standard_one_way_per_km ?? 0);
  const standardPerKmRate = stdRateRaw > perKmRate ? stdRateRaw : perKmRate;
  const standardDistanceCharge =
    standardPerKmRate > perKmRate
      ? Math.max(rule.base_min_fare, Math.round(effectiveBillableKm * standardPerKmRate))
      : distanceCharge;
  const standardTotalFare =
    standardPerKmRate > perKmRate
      ? standardDistanceCharge + driverBataTotal + nightCharge + extraHourCharge
      : totalFare;
  const standardPlatformFee =
    standardPerKmRate > perKmRate
      ? calculateCabPlatformFee(standardTotalFare, settings, "outstation")
      : platformFee;
  const standardGrandTotal = standardTotalFare + standardPlatformFee;
  const rateDiscountSavings = Math.max(0, standardGrandTotal - grandTotal);

  return {
    category: input.category,
    oneWayAllowed,
    oneWayDistanceKm: Math.round(input.oneWayDistanceKm * 10) / 10,
    actualTripKm: Math.round(actualTripKm),
    effectiveBillableKm: Math.round(effectiveBillableKm),
    unusedKm,
    unusedKmDiscount,
    avgKmPerDay,
    isLowUtilization,
    days,
    perKmRate,
    standardPerKmRate,
    distanceCharge,
    driverBataTotal,
    nightCharge,
    estimatedOneWayDurationMins,
    totalTripHours,
    includedHours,
    extraHours,
    extraHourRate,
    extraHourCharge,
    totalFare,
    standardTotalFare,
    platformFee,
    grandTotal,
    standardGrandTotal,
    rateDiscountSavings,
    includedKmNote: isRoundTrip
      ? `${Math.round(effectiveBillableKm)} km · ${includedHours} hrs included (${days}d)`
      : `${Math.round(cleanDist)} km · ${includedHours} hrs one-way`,
  };
}

export type LocalPackageKey = "4h_40km" | "8h_80km" | "12h_120km" | "point_to_point";

export interface LocalFareBreakdown {
  category: LocalCabCategory;
  packageKey: LocalPackageKey;
  baseFare: number;
  extraDistanceKm: number;
  extraKmCharge: number;
  nightCharge: number;
  nightChargeLabel?: string;
  totalFare: number;
  platformFee: number;
  grandTotal: number;
  label: string;
}

function computeTimeWindowDriverCharge(
  pickupTime: string | undefined,
  charges: Partial<TimeWindowDriverCharges> | undefined,
  fallbackLateCharge: number
): { charge: number; label?: string } {
  const parsedHour = pickupTime ? Number(pickupTime.split(":")[0]) : Number.NaN;
  if (Number.isNaN(parsedHour)) return { charge: 0 };
  if (parsedHour >= 6 && parsedHour < 8) {
    return {
      charge: Math.max(0, Number(charges?.early_morning_charge ?? 0)),
      label: "Early morning charge (6 AM–8 AM)",
    };
  }
  if (parsedHour >= 18 && parsedHour < 21) {
    return {
      charge: Math.max(0, Number(charges?.evening_night_charge ?? 0)),
      label: "Evening charge (6 PM–9 PM)",
    };
  }
  if (parsedHour >= 21 || parsedHour < 6) {
    return {
      charge: Math.max(0, Number(charges?.late_night_charge ?? fallbackLateCharge)),
      label: "Night charge (9 PM–6 AM)",
    };
  }
  return { charge: 0 };
}

export function calculateLocalFare(input: {
  category: LocalCabCategory;
  packageKey: LocalPackageKey;
  distanceKm?: number;
  pickupTime?: string;
  settings?: CabFareSettings;
}): LocalFareBreakdown {
  const settings = input.settings ?? DEFAULT_CAB_FARE_SETTINGS;
  const rule =
    settings.local_rates[input.category] ??
    DEFAULT_CAB_FARE_SETTINGS.local_rates.Sedan;

  let baseFare = rule.pkg_8h_80km;
  let includedKm = 80;
  let extraKmRate = rule.extra_km_rate;
  let label = "8 Hrs / 80 KM";

  if (input.packageKey === "4h_40km") {
    baseFare = rule.pkg_4h_40km;
    includedKm = 40;
    label = "4 Hrs / 40 KM";
  } else if (input.packageKey === "12h_120km") {
    baseFare = rule.pkg_12h_120km;
    includedKm = 120;
    label = "12 Hrs / 120 KM";
  } else if (input.packageKey === "point_to_point") {
    baseFare = rule.p2p_base;
    includedKm = rule.p2p_included_km;
    extraKmRate = rule.p2p_per_km;
    label = `Point-to-Point (${includedKm} km base)`;
  }

  const distance = Math.max(0, input.distanceKm ?? 0);
  const extraDistanceKm =
    distance > includedKm ? Math.round((distance - includedKm) * 10) / 10 : 0;
  const extraKmCharge = Math.round(extraDistanceKm * extraKmRate);
  const { charge: nightCharge, label: nightChargeLabel } = computeTimeWindowDriverCharge(
    input.pickupTime,
    settings.local_time_charges ?? DEFAULT_CAB_FARE_SETTINGS.local_time_charges,
    settings.night_charge
  );

  const totalFare = baseFare + extraKmCharge + nightCharge;
  const platformFee = calculateCabPlatformFee(totalFare, settings, "local");

  return {
    category: input.category,
    packageKey: input.packageKey,
    baseFare,
    extraDistanceKm,
    extraKmCharge,
    nightCharge,
    nightChargeLabel,
    totalFare,
    platformFee,
    grandTotal: totalFare + platformFee,
    label,
  };
}

export interface AirportFareBreakdown {
  category: LocalCabCategory;
  tripSubType: "drop" | "pickup";
  baseFare: number;
  includedKm: number;
  actualDistanceKm: number;
  extraDistanceKm: number;
  extraKmCharge: number;
  parkingCharge: number;
  nightCharge: number;
  nightChargeLabel?: string;
  totalFare: number;
  platformFee: number;
  grandTotal: number;
}

export function calculateAirportFare(input: {
  category: LocalCabCategory;
  tripSubType: "drop" | "pickup";
  distanceKm?: number;
  pickupTime?: string;
  settings?: CabFareSettings;
}): AirportFareBreakdown {
  const settings = input.settings ?? DEFAULT_CAB_FARE_SETTINGS;
  const airportCfg = settings.airport_rates ?? DEFAULT_CAB_FARE_SETTINGS.airport_rates;
  const rateRule =
    airportCfg.rates[input.category] ??
    DEFAULT_CAB_FARE_SETTINGS.airport_rates.rates.Sedan;

  const baseFare = Math.max(0, Number(rateRule.base_fare || 0));
  const includedKm = Math.max(1, Number(airportCfg.included_distance_km || 35));
  const actualDistanceKm = Math.max(0, Number(input.distanceKm ?? 0));
  const extraDistanceKm =
    actualDistanceKm > includedKm
      ? Math.round((actualDistanceKm - includedKm) * 10) / 10
      : 0;
  const extraKmCharge = Math.round(extraDistanceKm * Number(rateRule.extra_km_rate || 0));
  const parkingCharge =
    input.tripSubType === "pickup"
      ? Math.max(0, Number(airportCfg.pickup_parking_charge || 0))
      : 0;
  const { charge: nightCharge, label: nightChargeLabel } = computeTimeWindowDriverCharge(
    input.pickupTime,
    airportCfg,
    settings.night_charge
  );

  const totalFare = baseFare + extraKmCharge + parkingCharge + nightCharge;
  const platformFee = calculateCabPlatformFee(totalFare, settings, "airport");

  return {
    category: input.category,
    tripSubType: input.tripSubType,
    baseFare,
    includedKm,
    actualDistanceKm: Math.round(actualDistanceKm * 10) / 10,
    extraDistanceKm,
    extraKmCharge,
    parkingCharge,
    nightCharge,
    nightChargeLabel,
    totalFare,
    platformFee,
    grandTotal: totalFare + platformFee,
  };
}
