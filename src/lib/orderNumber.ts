import { supabase } from "@/integrations/supabase/client";

export type BookingChannel = "marketplace" | "link_in_bio" | "hub" | string;
export type NumberDateFormat = "none" | "YY" | "YYYY" | "YYMM" | "YYYYMM";

export interface OrderNumberConfig {
  prefix: string;
  separator: string;
  dateFormat: NumberDateFormat;
  seriesStart: number;
  seriesDigits: number;
  channels: {
    marketplace: string;
    link_in_bio: string;
    hub: string;
  };
  services: {
    stay: string;
    hotel: string;
    resort: string;
    car: string;
    bike: string;
    cab: string;
    outstation: string;
    cab_package: string;
    package: string;
    experience: string;
    flock: string;
  };
}

export interface InvoiceNumberConfig {
  prefix: string;
  separator: string;
  dateFormat: NumberDateFormat;
  seriesStart: number;
  seriesDigits: number;
}

export const DEFAULT_ORDER_NUMBER_CONFIG: OrderNumberConfig = {
  prefix: "XW",
  separator: "-",
  dateFormat: "YYYYMM",
  seriesStart: 1001,
  seriesDigits: 4,
  channels: {
    marketplace: "MKT",
    link_in_bio: "BIO",
    hub: "HUB",
  },
  services: {
    stay: "STY",
    hotel: "HTL",
    resort: "RST",
    car: "CAR",
    bike: "BIK",
    cab: "CAB",
    outstation: "OUT",
    cab_package: "CBP",
    package: "EXP",
    experience: "EXP",
    flock: "FLK",
  },
};

export const DEFAULT_INVOICE_NUMBER_CONFIG: InvoiceNumberConfig = {
  prefix: "XW-INV",
  separator: "-",
  dateFormat: "YYYYMM",
  seriesStart: 1001,
  seriesDigits: 4,
};

export function mergeOrderNumberConfig(raw?: Partial<OrderNumberConfig> | null): OrderNumberConfig {
  return {
    prefix: (raw?.prefix || DEFAULT_ORDER_NUMBER_CONFIG.prefix).trim().toUpperCase() || "XW",
    separator: raw?.separator || DEFAULT_ORDER_NUMBER_CONFIG.separator,
    dateFormat: raw?.dateFormat || DEFAULT_ORDER_NUMBER_CONFIG.dateFormat,
    seriesStart: Math.max(1, Number(raw?.seriesStart ?? DEFAULT_ORDER_NUMBER_CONFIG.seriesStart)),
    seriesDigits: Math.min(8, Math.max(3, Number(raw?.seriesDigits ?? DEFAULT_ORDER_NUMBER_CONFIG.seriesDigits))),
    channels: {
      ...DEFAULT_ORDER_NUMBER_CONFIG.channels,
      ...(raw?.channels || {}),
    },
    services: {
      ...DEFAULT_ORDER_NUMBER_CONFIG.services,
      ...(raw?.services || {}),
    },
  };
}

export function mergeInvoiceNumberConfig(raw?: Partial<InvoiceNumberConfig> | null): InvoiceNumberConfig {
  return {
    prefix: (raw?.prefix || DEFAULT_INVOICE_NUMBER_CONFIG.prefix).trim().toUpperCase() || "XW-INV",
    separator: raw?.separator || DEFAULT_INVOICE_NUMBER_CONFIG.separator,
    dateFormat: raw?.dateFormat || DEFAULT_INVOICE_NUMBER_CONFIG.dateFormat,
    seriesStart: Math.max(1, Number(raw?.seriesStart ?? DEFAULT_INVOICE_NUMBER_CONFIG.seriesStart)),
    seriesDigits: Math.min(8, Math.max(3, Number(raw?.seriesDigits ?? DEFAULT_INVOICE_NUMBER_CONFIG.seriesDigits))),
  };
}

export function formatDateToken(dateInput?: string | Date | null, fmt: NumberDateFormat = "YYYYMM"): string {
  if (!fmt || fmt === "none") return "";
  const d = dateInput ? new Date(dateInput) : new Date();
  const valid = Number.isNaN(d.getTime()) ? new Date() : d;
  const yyyy = String(valid.getFullYear());
  const yy = yyyy.slice(-2);
  const mm = String(valid.getMonth() + 1).padStart(2, "0");
  switch (fmt) {
    case "YY":
      return yy;
    case "YYYY":
      return yyyy;
    case "YYMM":
      return `${yy}${mm}`;
    case "YYYYMM":
      return `${yyyy}${mm}`;
    default:
      return "";
  }
}

function computeSeriesToken(
  source: string,
  seriesStart: number,
  seriesDigits: number,
  explicitSequence?: number | null
): string {
  if (explicitSequence !== undefined && explicitSequence !== null && explicitSequence > 0) {
    const val = seriesStart + explicitSequence - 1;
    return String(val).padStart(seriesDigits, "0");
  }
  const clean = source.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) % 100000;
  }
  const span = Math.pow(10, seriesDigits) - seriesStart;
  const offset = span > 1 ? hash % span : hash % 1000;
  return String(seriesStart + offset).padStart(seriesDigits, "0");
}

export interface OrderNumberInput {
  id?: string | null;
  booking_ref?: string | null;
  listing_type?: string | null;
  booking_channel?: string | null;
  booking_source?: string | null;
  is_package_booking?: boolean;
  is_cab_package?: boolean;
  is_flock_booking?: boolean;
  notes?: string | Record<string, unknown> | null;
  created_at?: string | Date | null;
  sequence_number?: number | null;
}

function resolveServiceTypeKey(input: OrderNumberInput): string {
  if (input.is_flock_booking) return "flock";
  if (input.is_cab_package) return "cab_package";

  let parsedNotes: Record<string, any> | null = null;
  if (typeof input.notes === "string" && input.notes.trim().startsWith("{")) {
    try {
      parsedNotes = JSON.parse(input.notes);
    } catch {
      parsedNotes = null;
    }
  } else if (input.notes && typeof input.notes === "object") {
    parsedNotes = input.notes as Record<string, any>;
  }

  const cabDetails = parsedNotes?.cabDetails as Record<string, any> | undefined;
  const orderServiceType = String(parsedNotes?.orderServiceType || "").toLowerCase().trim();
  if (orderServiceType) return orderServiceType;

  if (cabDetails?.package_id || cabDetails?.package_slug) {
    return "cab_package";
  }

  const sourceHint = String(
    input.booking_source || cabDetails?.booking_source || ""
  )
    .toLowerCase()
    .trim();
  if (sourceHint === "cab_package") return "cab_package";
  if (sourceHint === "outstation_cab" || sourceHint === "outstation") return "outstation";
  if (sourceHint.startsWith("airport") || sourceHint.startsWith("local")) return "cab";

  if (input.is_package_booking) return "package";
  return String(input.listing_type || "stay").toLowerCase().trim();
}

/**
 * Generates a deterministic, human-readable Order Number:
 * <PREFIX>-<CHANNEL>-<SERVICE>-[YYYYMM]-<SERIES>
 * Example: XW-MKT-EXP-202611-1042 or XW-MKT-CBP-202612-1001
 */
export function formatOrderNumber(
  input: OrderNumberInput,
  customConfig?: Partial<OrderNumberConfig> | null
): string {
  const cfg = mergeOrderNumberConfig(customConfig);
  const sep = cfg.separator || "-";

  const rawChannel = String(input.booking_channel || "marketplace").toLowerCase().trim();
  const channelCode =
    rawChannel === "link_in_bio"
      ? cfg.channels.link_in_bio
      : rawChannel === "hub"
        ? cfg.channels.hub
        : cfg.channels.marketplace;

  const rawType = resolveServiceTypeKey(input);

  const serviceLookup: Record<string, string> = {
    stay: cfg.services.stay,
    stays: cfg.services.stay,
    hotel: cfg.services.hotel,
    hotels: cfg.services.hotel,
    resort: cfg.services.resort,
    resorts: cfg.services.resort,
    car: cfg.services.car,
    cars: cfg.services.car,
    bike: cfg.services.bike,
    bikes: cfg.services.bike,
    cab: cfg.services.cab,
    airport_cab: cfg.services.cab,
    airport_cabs: cfg.services.cab,
    airport_transfer: cfg.services.cab,
    outstation: cfg.services.outstation,
    outstation_cab: cfg.services.outstation,
    outstation_cabs: cfg.services.outstation,
    cab_package: cfg.services.cab_package,
    cab_packages: cfg.services.cab_package,
    package: cfg.services.package,
    tour_package: cfg.services.package,
    experience: cfg.services.experience,
    experiences: cfg.services.experience,
    flock: cfg.services.flock,
    flocks: cfg.services.flock,
    flock_trip: cfg.services.flock,
    flock_trips: cfg.services.flock,
  };
  const serviceCode = (serviceLookup[rawType] || "GEN").toUpperCase();
  const dateToken = formatDateToken(input.created_at, cfg.dateFormat);
  const seriesToken = computeSeriesToken(
    String(input.booking_ref || input.id || "1"),
    cfg.seriesStart,
    cfg.seriesDigits,
    input.sequence_number
  );

  return [cfg.prefix, channelCode.toUpperCase(), serviceCode, ...(dateToken ? [dateToken] : []), seriesToken].join(sep);
}

/**
 * Generates an Invoice Number with optional Year/Month & predefined number series:
 * <PREFIX>-[YYYYMM]-<SERIES>
 * Example: XW-INV-202611-1001
 */
export function formatInvoiceNumber(
  input: { id?: string | null; booking_ref?: string | null; booking_id?: string | null; created_at?: string | Date | null; sequence_number?: number | null },
  customConfig?: Partial<InvoiceNumberConfig> | null
): string {
  const cfg = mergeInvoiceNumberConfig(customConfig);
  const sep = cfg.separator || "-";
  const dateToken = formatDateToken(input.created_at, cfg.dateFormat);
  const seriesToken = computeSeriesToken(
    String(input.booking_ref || input.id || input.booking_id || "1"),
    cfg.seriesStart,
    cfg.seriesDigits,
    input.sequence_number
  );
  return [cfg.prefix, ...(dateToken ? [dateToken] : []), seriesToken].join(sep);
}

export function getChannelBadgeLabel(channel?: string | null): string {
  const c = String(channel || "marketplace").toLowerCase().trim();
  if (c === "link_in_bio") return "Link-in-Bio";
  if (c === "hub") return "Hub Partner";
  return "Marketplace";
}

let cachedOrderNumberConfig: OrderNumberConfig | null = null;

export async function fetchOrderNumberConfig(forceRefresh = false): Promise<OrderNumberConfig> {
  if (cachedOrderNumberConfig && !forceRefresh) return cachedOrderNumberConfig;
  try {
    const { data } = await supabase
      .from("gst_settings" as any)
      .select("order_number_config")
      .eq("listing_type", "GLOBAL")
      .maybeSingle();
    const raw = (data as { order_number_config?: Partial<OrderNumberConfig> } | null)?.order_number_config;
    cachedOrderNumberConfig = mergeOrderNumberConfig(raw);
    return cachedOrderNumberConfig;
  } catch {
    return DEFAULT_ORDER_NUMBER_CONFIG;
  }
}
