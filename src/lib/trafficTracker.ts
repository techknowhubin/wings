import { supabase } from "@/integrations/supabase/client";

const SESSION_ID_KEY = "xplorwing_traffic_sid";
const ATTRIBUTION_KEY = "xplorwing_traffic_attr";

export interface TrafficAttribution {
  source_channel: string;
  source_platform: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  ad_set: string | null;
  ad_name: string | null;
  placement: string | null;
  referrer: string | null;
  click_id_type: string | null;
}

export interface TrackingConfig {
  ga_measurement_id: string;
  ga_enabled: boolean;
  track_logged_in_users: boolean;
  track_outbound_clicks: boolean;
  anonymize_ip: boolean;
  debug_mode: boolean;
}

let activeConfig: TrackingConfig = {
  ga_measurement_id: import.meta.env.VITE_GA_MEASUREMENT_ID || "",
  ga_enabled: true,
  track_logged_in_users: true,
  track_outbound_clicks: true,
  anonymize_ip: true,
  debug_mode: false,
};

let activeGaId: string | null = null;
const loadedScriptIds = new Set<string>();

function getOrCreateSessionId(): string {
  try {
    let sid = sessionStorage.getItem(SESSION_ID_KEY);
    if (!sid) {
      sid =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `sid_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(SESSION_ID_KEY, sid);
    }
    return sid;
  } catch {
    return `sid_${Date.now()}`;
  }
}

function getDeviceType(): "mobile" | "tablet" | "desktop" {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent.toLowerCase();
  if (/ipad|tablet|(android(?!.*mobile))/.test(ua)) return "tablet";
  if (/mobi|iphone|ipod|android/.test(ua)) return "mobile";
  return "desktop";
}

function getOsAndBrowser(): { os_name: string; browser_name: string } {
  if (typeof navigator === "undefined") {
    return { os_name: "Unknown", browser_name: "Unknown" };
  }
  const ua = navigator.userAgent;
  const uaLow = ua.toLowerCase();

  let os_name = "Other";
  if (/iphone|ipad|ipod/i.test(ua)) os_name = "iOS";
  else if (/android/i.test(ua)) os_name = "Android";
  else if (/windows/i.test(ua)) os_name = "Windows";
  else if (/mac os x|macintosh/i.test(ua)) os_name = "macOS";
  else if (/linux/i.test(ua)) os_name = "Linux";

  let browser_name = "Browser";
  if (uaLow.includes("instagram")) browser_name = "Instagram App";
  else if (uaLow.includes("fban") || uaLow.includes("fbav") || uaLow.includes("fb_iab")) browser_name = "Facebook App";
  else if (uaLow.includes("whatsapp")) browser_name = "WhatsApp";
  else if (uaLow.includes("edg/")) browser_name = "Edge";
  else if (uaLow.includes("opr/") || uaLow.includes("opera")) browser_name = "Opera";
  else if (uaLow.includes("chrome/") && !uaLow.includes("edg/")) browser_name = "Chrome";
  else if (uaLow.includes("safari/") && !uaLow.includes("chrome/")) browser_name = "Safari";
  else if (uaLow.includes("firefox/")) browser_name = "Firefox";

  return { os_name, browser_name };
}

function detectMetaPlatform(
  srcLower: string,
  placementLower: string,
  cleanRef: string | null,
  browserName: string
): string | null {
  if (srcLower === "ig" || srcLower === "instagram" || placementLower.includes("instagram") || cleanRef?.includes("instagram.") || browserName === "Instagram App") {
    return "Instagram";
  }
  if (srcLower === "msg" || srcLower === "messenger" || placementLower.includes("messenger")) {
    return "Messenger";
  }
  if (srcLower === "an" || srcLower === "audience_network" || placementLower.includes("audience")) {
    return "Audience Network";
  }
  if (srcLower === "fb" || srcLower === "facebook" || placementLower.includes("facebook") || cleanRef?.includes("facebook.") || cleanRef?.includes("fb.com") || browserName === "Facebook App") {
    return "Facebook";
  }
  return null;
}

export function classifyTrafficSource(search: string, referrer: string): TrafficAttribution {
  const params = new URLSearchParams(search);
  const utmSource = params.get("utm_source")?.trim() || null;
  const utmMedium = params.get("utm_medium")?.trim() || null;
  const utmCampaign = params.get("utm_campaign")?.trim() || null;
  const adSet = (params.get("utm_term") || params.get("adset") || params.get("adset_name"))?.trim() || null;
  const adName = (params.get("utm_content") || params.get("ad") || params.get("ad_name"))?.trim() || null;
  const placement = params.get("placement")?.trim() || null;
  const fbclid = params.get("fbclid");
  const gclid = params.get("gclid") || params.get("wbraid") || params.get("gbraid");

  const srcLower = (utmSource || "").toLowerCase();
  const medLower = (utmMedium || "").toLowerCase();
  const placementLower = (placement || "").toLowerCase();
  const { browser_name } = getOsAndBrowser();

  let cleanRef: string | null = null;
  if (referrer) {
    try {
      const refUrl = new URL(referrer);
      if (typeof window !== "undefined" && refUrl.hostname === window.location.hostname) {
        cleanRef = null;
      } else {
        cleanRef = refUrl.hostname;
      }
    } catch {
      cleanRef = referrer.slice(0, 120);
    }
  }

  const isPaidMedium = ["cpc", "ppc", "paid", "paid_social", "paidsocial", "ads", "ad", "cpm"].includes(medLower);
  const metaSub = detectMetaPlatform(srcLower, placementLower, cleanRef, browser_name);

  let sourceChannel = "Direct";
  let sourcePlatform: string | null = null;
  let clickIdType: string | null = null;

  if (fbclid) {
    sourceChannel = "Meta Ads";
    sourcePlatform = metaSub || "Meta";
    clickIdType = "fbclid";
  } else if (gclid) {
    sourceChannel = "Google Ads";
    sourcePlatform = "Google";
    clickIdType = "gclid";
  } else if (["fb", "facebook", "ig", "instagram", "meta", "msg", "messenger"].includes(srcLower)) {
    sourceChannel = isPaidMedium || medLower === "social_paid" ? "Meta Ads" : metaSub || "Facebook";
    sourcePlatform = metaSub || "Meta";
  } else if (srcLower === "google" && isPaidMedium) {
    sourceChannel = "Google Ads";
    sourcePlatform = "Google";
  } else if (srcLower === "google") {
    sourceChannel = "Google Search";
    sourcePlatform = "Google";
  } else if (srcLower === "whatsapp" || srcLower === "wa") {
    sourceChannel = "WhatsApp";
    sourcePlatform = "WhatsApp";
  } else if (cleanRef) {
    if (cleanRef.includes("google.")) {
      sourceChannel = "Google Search";
      sourcePlatform = "Google";
    } else if (cleanRef.includes("instagram.")) {
      sourceChannel = "Instagram";
      sourcePlatform = "Instagram";
    } else if (cleanRef.includes("facebook.") || cleanRef.includes("fb.com")) {
      sourceChannel = "Facebook";
      sourcePlatform = "Facebook";
    } else if (cleanRef.includes("whatsapp.") || cleanRef.includes("wa.me")) {
      sourceChannel = "WhatsApp";
      sourcePlatform = "WhatsApp";
    } else if (cleanRef.includes("bing.") || cleanRef.includes("yahoo.") || cleanRef.includes("duckduckgo.")) {
      sourceChannel = "Other Search";
      sourcePlatform = cleanRef;
    } else {
      sourceChannel = "Referral";
      sourcePlatform = cleanRef;
    }
  } else if (browser_name === "Instagram App") {
    sourceChannel = "Instagram";
    sourcePlatform = "Instagram";
  } else if (browser_name === "Facebook App") {
    sourceChannel = "Facebook";
    sourcePlatform = "Facebook";
  } else if (utmSource) {
    sourceChannel = utmSource;
    sourcePlatform = utmSource;
  }

  return {
    source_channel: sourceChannel,
    source_platform: sourcePlatform,
    utm_source: utmSource,
    utm_medium: utmMedium,
    utm_campaign: utmCampaign,
    ad_set: adSet,
    ad_name: adName,
    placement,
    referrer: cleanRef,
    click_id_type: clickIdType,
  };
}

function resolveSessionAttribution(search: string, referrer: string): TrafficAttribution {
  const current = classifyTrafficSource(search, referrer);
  const hasExplicitSignal =
    current.click_id_type !== null ||
    current.utm_source !== null ||
    current.referrer !== null ||
    current.source_platform !== null;

  try {
    const storedRaw = sessionStorage.getItem(ATTRIBUTION_KEY);
    if (hasExplicitSignal || !storedRaw) {
      sessionStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(current));
      return current;
    }
    return JSON.parse(storedRaw) as TrafficAttribution;
  } catch {
    return current;
  }
}

export function getActiveTrackingConfig(): TrackingConfig {
  return activeConfig;
}

export function reconfigureTracking(partial: Partial<TrackingConfig>) {
  if (typeof window === "undefined") return;
  const w = window as any;

  activeConfig = {
    ...activeConfig,
    ...partial,
    ga_measurement_id: (partial.ga_measurement_id ?? activeConfig.ga_measurement_id ?? "").trim(),
  };

  const nextId = activeConfig.ga_measurement_id;

  if (activeGaId && (activeGaId !== nextId || !activeConfig.ga_enabled)) {
    w[`ga-disable-${activeGaId}`] = true;
  }

  if (!activeConfig.ga_enabled || !nextId) {
    activeGaId = null;
    return;
  }

  w[`ga-disable-${nextId}`] = false;
  w.dataLayer = w.dataLayer || [];
  if (typeof w.gtag !== "function") {
    w.gtag = function gtag() {
      w.dataLayer.push(arguments);
    };
    w.gtag("js", new Date());
  }

  if (!loadedScriptIds.has(nextId)) {
    const existing = document.querySelector(`script[src*="gtag/js?id=${encodeURIComponent(nextId)}"]`);
    if (!existing) {
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(nextId)}`;
      document.head.appendChild(script);
    }
    loadedScriptIds.add(nextId);
  }

  w.gtag("config", nextId, {
    anonymize_ip: activeConfig.anonymize_ip,
    debug_mode: activeConfig.debug_mode,
    send_page_view: false,
  });

  activeGaId = nextId;
}

export function ensureGtagLoaded(measurementId?: string) {
  reconfigureTracking({
    ga_measurement_id: measurementId || activeConfig.ga_measurement_id || import.meta.env.VITE_GA_MEASUREMENT_ID || "",
  });
}

export function trackOutboundClick(url: string) {
  if (typeof window === "undefined" || !activeConfig.track_outbound_clicks || !activeConfig.ga_enabled || !activeGaId) {
    return;
  }
  const w = window as any;
  if (typeof w.gtag === "function") {
    try {
      w.gtag("event", "outbound_click", {
        link_url: url,
        send_to: activeGaId,
        debug_mode: activeConfig.debug_mode,
      });
    } catch {
      // Ignore gtag errors
    }
  }
}

export function sendTestGaEvent(): boolean {
  if (typeof window === "undefined" || !activeConfig.ga_enabled || !activeGaId) return false;
  const w = window as any;
  if (typeof w.gtag !== "function") return false;
  w.gtag("event", "admin_test_event", {
    event_category: "admin_verification",
    event_label: activeGaId,
    send_to: activeGaId,
    debug_mode: true,
  });
  return true;
}

export async function trackPageView(pathname: string, search: string = "", isLoggedIn: boolean = false) {
  if (typeof window === "undefined") return;
  if (pathname.startsWith("/admin") || pathname.startsWith("/hub")) return;
  if (!activeConfig.track_logged_in_users && isLoggedIn) return;

  const fullPath = `${pathname}${search}`;
  const w = window as any;
  if (activeConfig.ga_enabled && activeGaId && typeof w.gtag === "function") {
    try {
      w.gtag("event", "page_view", {
        page_path: fullPath,
        page_location: window.location.href,
        page_referrer: document.referrer || undefined,
        page_title: document.title,
        send_to: activeGaId,
        debug_mode: activeConfig.debug_mode,
      });
    } catch {
      // Ignore gtag errors
    }
  }

  const attribution = resolveSessionAttribution(search, document.referrer || "");
  const sessionId = getOrCreateSessionId();
  const { os_name, browser_name } = getOsAndBrowser();

  const basePayload = {
    session_id: sessionId,
    page_path: pathname,
    source_channel: attribution.source_channel,
    utm_source: attribution.utm_source,
    utm_medium: attribution.utm_medium,
    utm_campaign: attribution.utm_campaign,
    referrer: attribution.referrer,
    click_id_type: attribution.click_id_type,
    device_type: getDeviceType(),
    user_agent: navigator.userAgent.slice(0, 240),
  };

  try {
    const { error } = await supabase.from("site_traffic_events" as any).insert({
      ...basePayload,
      source_platform: attribution.source_platform,
      ad_set: attribution.ad_set,
      ad_name: attribution.ad_name,
      placement: attribution.placement,
      os_name,
      browser_name,
    });
    if (error) {
      // Fallback if detailed attribution columns haven't been migrated yet
      await supabase.from("site_traffic_events" as any).insert(basePayload);
    }
  } catch {
    // Fail silently so visitor browsing is never affected
  }
}
