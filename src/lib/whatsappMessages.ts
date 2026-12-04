import { supabase } from "@/integrations/supabase/client";

export interface WhatsAppRouteRule {
  id: string;
  label: string;
  /** Comma-separated route patterns supporting exact paths, :params, and * wildcards. */
  pattern: string;
  /** Message template supporting {{title}}, {{url}}, and {{path}}. */
  message: string;
  enabled: boolean;
}

export interface WhatsAppButtonConfig {
  defaultMessage: string;
  includePageUrl: boolean;
  rules: WhatsAppRouteRule[];
}

export const DEFAULT_WHATSAPP_PHONE = "919492986413";
export const WHATSAPP_CONFIG_UPDATED_EVENT = "xplorwing:whatsapp-config-updated";

const PLATFORM_SETTINGS_ID = "00000000-0000-0000-0000-000000000001";
const LOCAL_CACHE_KEY = "xplorwing_whatsapp_button_config_v1";

export const DEFAULT_WHATSAPP_BUTTON_CONFIG: WhatsAppButtonConfig = {
  defaultMessage: "Hi, I need help with my Xplorwing trip.",
  includePageUrl: true,
  rules: [
    {
      id: "home",
      label: "Home / Outstation Cabs",
      pattern: "/",
      message:
        "Hi Xplorwing! I'm on the home page and need help booking an outstation cab or planning my trip.",
      enabled: true,
    },
    {
      id: "experience-detail",
      label: "Experience Detail Pages",
      pattern: "/experiences/:id, /experiences/:id/book, /tour-packages/:id",
      message:
        'Hi Xplorwing! I\'m interested in the experience "{{title}}" and have a question.',
      enabled: true,
    },
    {
      id: "experiences-list",
      label: "Experiences & Packages",
      pattern: "/experiences, /packages",
      message:
        "Hi Xplorwing! I'm exploring Experiences & Packages and would like help choosing one.",
      enabled: true,
    },
    {
      id: "outstation-cabs",
      label: "Outstation Cabs Pages",
      pattern: "/outstation-cabs*, /cabs-booking",
      message:
        "Hi Xplorwing! I'm checking Outstation Cabs ({{title}}) and need help with fares or booking.",
      enabled: true,
    },
    {
      id: "airport-cabs",
      label: "Airport & Premium Cabs",
      pattern: "/premium-cabs, /airport-cabs*",
      message:
        "Hi Xplorwing! I need assistance booking an Airport or Premium Cab.",
      enabled: true,
    },
    {
      id: "stay-detail",
      label: "Stay / Hotel / Resort Detail Pages",
      pattern: "/stays/:id, /hotels/:id, /resorts/:id",
      message:
        'Hi Xplorwing! I\'m looking at "{{title}}" and would like to check availability or details.',
      enabled: true,
    },
    {
      id: "stays-list",
      label: "Stays, Hotels & Resorts",
      pattern: "/stays, /home-stays*, /hotels*, /resorts*",
      message:
        "Hi Xplorwing! I'm browsing Stays, Hotels & Resorts and need help finding the right place.",
      enabled: true,
    },
    {
      id: "vehicle-detail",
      label: "Bike & Car Rental Detail Pages",
      pattern: "/bikes/:id, /cars/:id",
      message:
        'Hi Xplorwing! I\'m interested in renting "{{title}}" and need availability details.',
      enabled: true,
    },
    {
      id: "vehicles-list",
      label: "Bike & Car Rentals",
      pattern: "/bikes, /bike-rentals, /cars, /car-rentals",
      message:
        "Hi Xplorwing! I'm exploring Bike & Car Rentals and need help with booking.",
      enabled: true,
    },
    {
      id: "destinations",
      label: "Destinations",
      pattern: "/destinations, /destinations/*",
      message:
        "Hi Xplorwing! I'm exploring {{title}} and would like help planning my trip.",
      enabled: true,
    },
    {
      id: "offers",
      label: "Offers & Coupons",
      pattern: "/offers",
      message:
        "Hi Xplorwing! I have a question about current offers and coupon codes.",
      enabled: true,
    },
  ],
};

function normalizePath(path: string): string {
  const trimmed = path.trim();
  if (!trimmed) return "/";
  const withSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return withSlash.length > 1 ? withSlash.replace(/\/+$/, "") : withSlash;
}

function matchSinglePattern(rawPattern: string, rawPathname: string): boolean {
  const trimmed = rawPattern.trim();
  if (!trimmed) return false;
  if (trimmed === "*") return true;

  const pathname = normalizePath(rawPathname);
  const pattern = normalizePath(trimmed);

  // Prefix wildcard such as "/outstation-cabs*" or "/destinations/*"
  if (pattern.endsWith("/*")) {
    const base = pattern.slice(0, -2);
    return pathname === base || pathname.startsWith(`${base}/`);
  }
  if (pattern.endsWith("*")) {
    const prefix = pattern.slice(0, -1).toLowerCase();
    return pathname.toLowerCase().startsWith(prefix);
  }

  const patternSegs = pattern === "/" ? [""] : pattern.split("/");
  const pathSegs = pathname === "/" ? [""] : pathname.split("/");

  if (patternSegs.length !== pathSegs.length) return false;

  return patternSegs.every((seg, i) => {
    if (seg.startsWith(":") && pathSegs[i].length > 0) return true;
    return seg.toLowerCase() === pathSegs[i].toLowerCase();
  });
}

/** Returns true if any comma-separated route pattern matches the given pathname. */
export function matchesRoutePatterns(patternList: string, pathname: string): boolean {
  return patternList
    .split(",")
    .some((single) => matchSinglePattern(single, pathname));
}

export function normalizeWhatsAppConfig(raw: unknown): WhatsAppButtonConfig {
  if (!raw || typeof raw !== "object") {
    return DEFAULT_WHATSAPP_BUTTON_CONFIG;
  }

  const obj = raw as Record<string, unknown>;
  const defaultMessage =
    typeof obj.defaultMessage === "string" && obj.defaultMessage.trim()
      ? obj.defaultMessage.trim()
      : DEFAULT_WHATSAPP_BUTTON_CONFIG.defaultMessage;

  const includePageUrl =
    typeof obj.includePageUrl === "boolean"
      ? obj.includePageUrl
      : DEFAULT_WHATSAPP_BUTTON_CONFIG.includePageUrl;

  const rules: WhatsAppRouteRule[] = Array.isArray(obj.rules)
    ? obj.rules
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === "object"))
        .map((r, idx) => ({
          id: typeof r.id === "string" && r.id.trim() ? r.id.trim() : `rule-${idx + 1}`,
          label: typeof r.label === "string" ? r.label.trim() : `Rule ${idx + 1}`,
          pattern: typeof r.pattern === "string" ? r.pattern.trim() : "",
          message: typeof r.message === "string" ? r.message.trim() : "",
          enabled: r.enabled !== false,
        }))
        .filter((r) => r.pattern.length > 0 && r.message.length > 0)
    : DEFAULT_WHATSAPP_BUTTON_CONFIG.rules;

  return {
    defaultMessage,
    includePageUrl,
    rules: rules.length > 0 ? rules : DEFAULT_WHATSAPP_BUTTON_CONFIG.rules,
  };
}

function readLocalCache(): WhatsAppButtonConfig | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return null;
    return normalizeWhatsAppConfig(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeLocalCache(config: WhatsAppButtonConfig): void {
  try {
    window.localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function sanitizeWhatsAppPhone(rawPhone?: string | null): string {
  const digits = (rawPhone ?? "").replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length >= 11) return digits;
  return DEFAULT_WHATSAPP_PHONE;
}

export function resolvePageTitle(fallbackLabel?: string): string {
  if (typeof document !== "undefined") {
    const heading =
      document.querySelector("main h1")?.textContent ??
      document.querySelector("h1")?.textContent;
    const cleanedHeading = heading?.replace(/\s+/g, " ").trim();
    if (cleanedHeading && cleanedHeading.length <= 120) {
      return cleanedHeading;
    }

    const docTitle = document.title
      .replace(/\s*[|\-–]\s*Xplorwing.*$/i, "")
      .trim();
    if (docTitle && !/^xplorwing$/i.test(docTitle)) {
      return docTitle;
    }
  }
  return fallbackLabel || "Xplorwing";
}

export function buildWhatsAppMessageForRoute(
  config: WhatsAppButtonConfig,
  pathname: string,
  pageUrl?: string
): string {
  const matchedRule = config.rules.find(
    (rule) => rule.enabled && matchesRoutePatterns(rule.pattern, pathname)
  );

  const template = matchedRule?.message || config.defaultMessage;
  const resolvedUrl =
    pageUrl ?? (typeof window !== "undefined" ? window.location.href : pathname);
  const resolvedTitle = resolvePageTitle(matchedRule?.label);

  const hasUrlPlaceholder = /\{\{\s*url\s*\}\}/i.test(template);

  let rendered = template
    .replace(/\{\{\s*title\s*\}\}/gi, resolvedTitle)
    .replace(/\{\{\s*url\s*\}\}/gi, resolvedUrl)
    .replace(/\{\{\s*path\s*\}\}/gi, pathname)
    .trim();

  if (config.includePageUrl && !hasUrlPlaceholder && resolvedUrl) {
    rendered = `${rendered}\n\nPage: ${resolvedUrl}`;
  }

  return rendered;
}

export function buildWhatsAppHref(
  config: WhatsAppButtonConfig,
  pathname: string,
  phone?: string | null,
  pageUrl?: string
): string {
  const digits = sanitizeWhatsAppPhone(phone);
  const text = buildWhatsAppMessageForRoute(config, pathname, pageUrl);
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

function isColumnMissingError(error: { message?: string } | null): boolean {
  const msg = error?.message ?? "";
  return (
    msg.includes("whatsapp_button_messages") ||
    msg.includes("schema cache") ||
    msg.includes("does not exist")
  );
}

interface PlatformSettingsWhatsAppRow {
  support_whatsapp?: string | null;
  whatsapp_button_messages?: unknown;
}

interface UntypedTableClient {
  from: (table: string) => {
    select: (cols: string) => {
      limit: (n: number) => {
        maybeSingle: () => Promise<{
          data: PlatformSettingsWhatsAppRow | null;
          error: { message?: string } | null;
        }>;
      };
    };
    upsert: (values: Record<string, unknown>) => Promise<{
      error: { message?: string } | null;
    }>;
  };
}

const platformSettingsClient = supabase as unknown as UntypedTableClient;

export async function fetchWhatsAppButtonSettings(): Promise<{
  config: WhatsAppButtonConfig;
  supportWhatsApp: string;
  columnMissing: boolean;
}> {
  const cached = readLocalCache() ?? DEFAULT_WHATSAPP_BUTTON_CONFIG;

  try {
    const { data, error } = await platformSettingsClient
      .from("platform_settings")
      .select("support_whatsapp, whatsapp_button_messages")
      .limit(1)
      .maybeSingle();

    if (error) {
      if (isColumnMissingError(error)) {
        // Fallback: try reading support_whatsapp alone
        const { data: fallbackData } = await platformSettingsClient
          .from("platform_settings")
          .select("support_whatsapp")
          .limit(1)
          .maybeSingle();
        return {
          config: cached,
          supportWhatsApp: fallbackData?.support_whatsapp ?? "",
          columnMissing: true,
        };
      }
      return { config: cached, supportWhatsApp: "", columnMissing: false };
    }

    const rawMsgConfig = data?.whatsapp_button_messages;
    const hasSavedConfig =
      rawMsgConfig &&
      typeof rawMsgConfig === "object" &&
      Object.keys(rawMsgConfig).length > 0;

    const normalized = hasSavedConfig
      ? normalizeWhatsAppConfig(rawMsgConfig)
      : DEFAULT_WHATSAPP_BUTTON_CONFIG;

    if (hasSavedConfig) {
      writeLocalCache(normalized);
    }

    return {
      config: normalized,
      supportWhatsApp: data?.support_whatsapp ?? "",
      columnMissing: false,
    };
  } catch {
    return { config: cached, supportWhatsApp: "", columnMissing: false };
  }
}

export async function saveWhatsAppButtonConfig(
  config: WhatsAppButtonConfig
): Promise<{ savedToDb: boolean; columnMissing: boolean }> {
  const normalized = normalizeWhatsAppConfig(config);
  writeLocalCache(normalized);

  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await platformSettingsClient.from("platform_settings").upsert({
    id: PLATFORM_SETTINGS_ID,
    whatsapp_button_messages: normalized,
    updated_at: new Date().toISOString(),
    updated_by: user?.id ?? null,
  });

  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(WHATSAPP_CONFIG_UPDATED_EVENT, { detail: normalized })
    );
  }

  if (error) {
    if (isColumnMissingError(error)) {
      return { savedToDb: false, columnMissing: true };
    }
    throw error;
  }

  return { savedToDb: true, columnMissing: false };
}
