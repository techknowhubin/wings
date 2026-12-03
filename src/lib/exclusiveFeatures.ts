import { supabase } from "@/integrations/supabase/client";
import { uploadImage } from "@/lib/r2-upload";

export type CarouselAspectRatio = "4:5" | "3:4" | "1:1";

export interface MobileCarouselSlide {
  id: string;
  imageUrl: string;
  caption?: string;
  linkUrl?: string;
  linkLabel?: string;
  buttonColor?: string;
}

export interface MobileCarouselConfig {
  enabled: boolean;
  title: string;
  aspectRatio: CarouselAspectRatio;
  autoPlay: boolean;
  autoPlaySeconds: number;
  slides: MobileCarouselSlide[];
}

export interface XplorwingFeedPost {
  id: string;
  title?: string;
  aspectRatio: CarouselAspectRatio;
  autoPlay?: boolean;
  autoPlaySeconds?: number;
  caption?: string;
  linkUrl?: string;
  linkLabel?: string;
  buttonColor?: string;
  slides: MobileCarouselSlide[];
  isFeaturedSync?: boolean;
}

export interface XplorwingFeedSocialLinks {
  instagram?: string;
  facebook?: string;
  linkedin?: string;
  whatsapp?: string;
}

export interface XplorwingFeedConfig {
  enabled: boolean;
  buttonLabel: string;
  avatarUrl?: string;
  feedHeading?: string;
  feedSubheading?: string;
  socialLinks?: XplorwingFeedSocialLinks;
  includeFeaturedCarousel: boolean;
  featuredCarouselPosition: "top" | "bottom";
  posts: XplorwingFeedPost[];
}

export interface ExclusiveFeaturesConfig {
  mobileCarousel: MobileCarouselConfig;
  xplorwingFeed: XplorwingFeedConfig;
}

export const CAROUSEL_RATIO_OPTIONS: {
  value: CarouselAspectRatio;
  label: string;
  dimensions: string;
  aspectClass: string;
}[] = [
  {
    value: "4:5",
    label: "Instagram Portrait (4:5)",
    dimensions: "1080 × 1350 px",
    aspectClass: "aspect-[4/5]",
  },
  {
    value: "3:4",
    label: "Tall Portrait (3:4)",
    dimensions: "1080 × 1440 px",
    aspectClass: "aspect-[3/4]",
  },
  {
    value: "1:1",
    label: "Square Post (1:1)",
    dimensions: "1080 × 1080 px",
    aspectClass: "aspect-square",
  },
];

export const DEFAULT_EXCLUSIVE_FEATURES: ExclusiveFeaturesConfig = {
  mobileCarousel: {
    enabled: false,
    title: "",
    aspectRatio: "4:5",
    autoPlay: false,
    autoPlaySeconds: 4.5,
    slides: [],
  },
  xplorwingFeed: {
    enabled: false,
    buttonLabel: "Explore Xplorwing Feed",
    avatarUrl: "",
    feedHeading: "Xplorwing Feed",
    feedSubheading: "Curated travel stories, hidden stays, and weekend escapes across India.",
    socialLinks: {
      instagram: "",
      facebook: "",
      linkedin: "",
      whatsapp: "https://wa.me/919492986413",
    },
    includeFeaturedCarousel: true,
    featuredCarouselPosition: "top",
    posts: [],
  },
};

const LOCAL_STORAGE_KEY = "wings_exclusive_features_v1";
const PLATFORM_SETTINGS_ID = "00000000-0000-0000-0000-000000000001";

export function getAspectClass(ratio: CarouselAspectRatio): string {
  return CAROUSEL_RATIO_OPTIONS.find((r) => r.value === ratio)?.aspectClass ?? "aspect-[4/5]";
}

/**
 * Split text into plain and **bold** segments for safe React rendering.
 */
export function parseFormattedText(text: string): { text: string; bold: boolean }[] {
  if (!text) return [];
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts
    .filter((p) => p.length > 0)
    .map((part) => {
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        return { text: part.slice(2, -2), bold: true };
      }
      return { text: part, bold: false };
    });
}

/**
 * Wrap the currently selected text in a textarea with **bold** markers.
 */
export function wrapSelectionBold(
  textarea: HTMLTextAreaElement | null,
  currentValue: string
): string {
  if (!textarea) return `${currentValue}${currentValue ? " " : ""}**bold text**`;
  const start = textarea.selectionStart ?? currentValue.length;
  const end = textarea.selectionEnd ?? currentValue.length;
  const selected = currentValue.slice(start, end);
  if (selected) {
    return `${currentValue.slice(0, start)}**${selected}**${currentValue.slice(end)}`;
  }
  return `${currentValue.slice(0, start)}**bold text**${currentValue.slice(end)}`;
}

export interface AdaptiveCtaColors {
  bgColor: string;
  textColor: string;
}

const DEFAULT_CTA_COLORS: AdaptiveCtaColors = {
  bgColor: "#065f46",
  textColor: "#ffffff",
};

const ctaColorCache = new Map<string, AdaptiveCtaColors>();

function pickContrastingTextColor(r: number, g: number, b: number): string {
  // Perceived luminance (YIQ) for crisp readability
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 150 ? "#0f172a" : "#ffffff";
}

export const XPLORWING_THEME_COLORS: { name: string; hex: string }[] = [
  { name: "Pine", hex: "#005445" },
  { name: "Deep Green", hex: "#045130" },
  { name: "Emerald", hex: "#065f46" },
  { name: "Forest", hex: "#115f10" },
  { name: "Electric Lime", hex: "#e9ff64" },
  { name: "Bright Lime", hex: "#daff72" },
  { name: "Neon Lime", hex: "#bdfc0e" },
  { name: "Soft Lime", hex: "#e5fe96" },
  { name: "Mint Lime", hex: "#c1ff72" },
  { name: "Lime", hex: "#c8e64c" },
  { name: "Cream", hex: "#fdfaec" },
  { name: "White", hex: "#ffffff" },
  { name: "Charcoal", hex: "#1e293b" },
];

export function getContrastTextColor(color: string): string {
  const c = color.trim();
  let r = 6;
  let g = 95;
  let b = 70;

  if (c.startsWith("#")) {
    let hex = c.slice(1);
    if (hex.length === 3) {
      hex = hex
        .split("")
        .map((ch) => ch + ch)
        .join("");
    }
    if (hex.length === 6) {
      r = parseInt(hex.slice(0, 2), 16) || 0;
      g = parseInt(hex.slice(2, 4), 16) || 0;
      b = parseInt(hex.slice(4, 6), 16) || 0;
    }
  } else {
    const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
    if (m) {
      r = Number(m[1]);
      g = Number(m[2]);
      b = Number(m[3]);
    }
  }

  return pickContrastingTextColor(r, g, b);
}

function sampleImageElement(img: HTMLImageElement): AdaptiveCtaColors | null {
  try {
    const size = 32;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);

    const collectBuckets = (skipNeutralExtremes: boolean) => {
      const buckets = new Map<string, { r: number; g: number; b: number; weight: number }>();
      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3];
        if (a < 128) continue;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        if (skipNeutralExtremes && (min > 235 || max < 22)) continue;

        const sat = max === 0 ? 0 : (max - min) / max;
        const pixelIdx = i / 4;
        const row = Math.floor(pixelIdx / size);
        const rowBoost = row >= size / 2 ? 1.3 : 1;
        const weight = (1 + sat * 3.0) * rowBoost;

        const qr = Math.round(r / 20) * 20;
        const qg = Math.round(g / 20) * 20;
        const qb = Math.round(b / 20) * 20;
        const key = `${qr},${qg},${qb}`;
        const prev = buckets.get(key);
        if (prev) {
          prev.r += r * weight;
          prev.g += g * weight;
          prev.b += b * weight;
          prev.weight += weight;
        } else {
          buckets.set(key, { r: r * weight, g: g * weight, b: b * weight, weight });
        }
      }
      let best: { r: number; g: number; b: number; weight: number } | null = null;
      for (const entry of buckets.values()) {
        if (!best || entry.weight > best.weight) best = entry;
      }
      return best;
    };

    const best = collectBuckets(true) || collectBuckets(false);
    if (!best || best.weight === 0) return null;

    const r = Math.min(255, Math.max(0, Math.round(best.r / best.weight)));
    const g = Math.min(255, Math.max(0, Math.round(best.g / best.weight)));
    const b = Math.min(255, Math.max(0, Math.round(best.b / best.weight)));
    return {
      bgColor: `rgb(${r}, ${g}, ${b})`,
      textColor: pickContrastingTextColor(r, g, b),
    };
  } catch {
    return null;
  }
}

function loadImageForCanvas(src: string, useCors: boolean): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new window.Image();
    if (useCors) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Extract a balanced prime color from an image URL and choose high-contrast text.
 * Fetches as a Blob first to bypass browser non-CORS <img> cache conflicts.
 */
export async function extractDominantColor(imageUrl: string): Promise<AdaptiveCtaColors> {
  if (!imageUrl || typeof window === "undefined") {
    return DEFAULT_CTA_COLORS;
  }
  const cached = ctaColorCache.get(imageUrl);
  if (cached) return cached;

  // 1. Same-origin / data URLs can be drawn directly
  if (imageUrl.startsWith("data:") || imageUrl.startsWith("blob:") || imageUrl.startsWith("/")) {
    const img = await loadImageForCanvas(imageUrl, false);
    const sampled = img ? sampleImageElement(img) : null;
    if (sampled) {
      ctaColorCache.set(imageUrl, sampled);
      return sampled;
    }
  }

  // 2. Fetch as CORS blob so browser's non-CORS <img> cache never taints the canvas
  try {
    const res = await fetch(imageUrl, { mode: "cors", credentials: "omit" });
    if (res.ok) {
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      try {
        const img = await loadImageForCanvas(objUrl, false);
        const sampled = img ? sampleImageElement(img) : null;
        if (sampled) {
          ctaColorCache.set(imageUrl, sampled);
          return sampled;
        }
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    }
  } catch {
    // Fall through to cache-busted CORS image attempt
  }

  // 3. Fallback: cache-busted crossOrigin="anonymous" image load
  const bustUrl = `${imageUrl}${imageUrl.includes("?") ? "&" : "?"}_cors=1`;
  const corsImg = await loadImageForCanvas(bustUrl, true);
  const sampled = corsImg ? sampleImageElement(corsImg) : null;
  if (sampled) {
    ctaColorCache.set(imageUrl, sampled);
    return sampled;
  }

  return DEFAULT_CTA_COLORS;
}

/**
 * Match natural image dimensions to the closest Instagram ratio (1:1, 4:5, or 3:4).
 */
export function detectClosestInstagramRatio(width: number, height: number): CarouselAspectRatio {
  if (!width || !height) return "4:5";
  const actual = width / height;
  const candidates: { ratio: CarouselAspectRatio; value: number }[] = [
    { ratio: "1:1", value: 1 },
    { ratio: "4:5", value: 4 / 5 },
    { ratio: "3:4", value: 3 / 4 },
  ];
  let best = candidates[0];
  let bestDiff = Math.abs(actual - best.value);
  for (const c of candidates.slice(1)) {
    const diff = Math.abs(actual - c.value);
    if (diff < bestDiff) {
      best = c;
      bestDiff = diff;
    }
  }
  return best.ratio;
}

export function normalizeExclusiveFeatures(raw: any): ExclusiveFeaturesConfig {
  const mc = raw?.mobileCarousel ?? {};
  const validRatio: CarouselAspectRatio =
    mc.aspectRatio === "1:1" || mc.aspectRatio === "3:4" || mc.aspectRatio === "4:5"
      ? mc.aspectRatio
      : "4:5";

  const normalizeSlides = (arr: any): MobileCarouselSlide[] =>
    Array.isArray(arr)
      ? arr
          .filter((s: any) => s && typeof s.imageUrl === "string" && s.imageUrl.trim().length > 0)
          .map((s: any, idx: number) => ({
            id: typeof s.id === "string" && s.id ? s.id : `slide-${idx}`,
            imageUrl: s.imageUrl.trim(),
            caption: typeof s.caption === "string" ? s.caption : "",
            linkUrl: typeof s.linkUrl === "string" ? s.linkUrl : "",
            linkLabel: typeof s.linkLabel === "string" ? s.linkLabel : "",
            buttonColor: typeof s.buttonColor === "string" ? s.buttonColor : "",
          }))
      : [];

  const slides = normalizeSlides(mc.slides);

  const xf = raw?.xplorwingFeed ?? {};
  const posts: XplorwingFeedPost[] = Array.isArray(xf.posts)
    ? xf.posts.map((p: any, idx: number) => ({
        id: typeof p?.id === "string" && p.id ? p.id : `post-${idx}`,
        title: typeof p?.title === "string" ? p.title : "",
        aspectRatio:
          p?.aspectRatio === "1:1" || p?.aspectRatio === "3:4" || p?.aspectRatio === "4:5"
            ? p.aspectRatio
            : "4:5",
        autoPlay: Boolean(p?.autoPlay),
        autoPlaySeconds: Number(p?.autoPlaySeconds) >= 1.5 ? Number(p.autoPlaySeconds) : 4.5,
        caption: typeof p?.caption === "string" ? p.caption : "",
        linkUrl: typeof p?.linkUrl === "string" ? p.linkUrl : "",
        linkLabel: typeof p?.linkLabel === "string" ? p.linkLabel : "",
        buttonColor: typeof p?.buttonColor === "string" ? p.buttonColor : "",
        slides: normalizeSlides(p?.slides),
      }))
    : [];

  return {
    mobileCarousel: {
      enabled: Boolean(mc.enabled),
      title: typeof mc.title === "string" ? mc.title : "",
      aspectRatio: validRatio,
      autoPlay: Boolean(mc.autoPlay),
      autoPlaySeconds: Number(mc.autoPlaySeconds) >= 1.5 ? Number(mc.autoPlaySeconds) : 4.5,
      slides,
    },
    xplorwingFeed: {
      enabled: Boolean(xf.enabled),
      buttonLabel:
        typeof xf.buttonLabel === "string" && xf.buttonLabel.trim()
          ? xf.buttonLabel.trim()
          : "Explore Xplorwing Feed",
      avatarUrl: typeof xf.avatarUrl === "string" ? xf.avatarUrl.trim() : "",
      feedHeading:
        typeof xf.feedHeading === "string" && xf.feedHeading.trim()
          ? xf.feedHeading.trim()
          : "Xplorwing Feed",
      feedSubheading:
        typeof xf.feedSubheading === "string" && xf.feedSubheading.trim()
          ? xf.feedSubheading.trim()
          : "Curated travel stories, hidden stays, and weekend escapes across India.",
      socialLinks: {
        instagram: typeof xf.socialLinks?.instagram === "string" ? xf.socialLinks.instagram.trim() : "",
        facebook: typeof xf.socialLinks?.facebook === "string" ? xf.socialLinks.facebook.trim() : "",
        linkedin: typeof xf.socialLinks?.linkedin === "string" ? xf.socialLinks.linkedin.trim() : "",
        whatsapp:
          typeof xf.socialLinks?.whatsapp === "string"
            ? xf.socialLinks.whatsapp.trim()
            : "https://wa.me/919492986413",
      },
      includeFeaturedCarousel:
        xf.includeFeaturedCarousel === undefined ? true : Boolean(xf.includeFeaturedCarousel),
      featuredCarouselPosition:
        xf.featuredCarouselPosition === "bottom" ? "bottom" : "top",
      posts,
    },
  };
}

/**
 * Build a live-synced Feed Post from the current Featured Carousel config.
 */
export function buildFeaturedCarouselFeedPost(mc: MobileCarouselConfig): XplorwingFeedPost | null {
  if (!mc.enabled || mc.slides.length === 0) return null;
  return {
    id: "featured-carousel-sync",
    title: mc.title?.trim() || "Featured Highlights",
    aspectRatio: mc.aspectRatio,
    autoPlay: mc.autoPlay,
    autoPlaySeconds: mc.autoPlaySeconds,
    slides: mc.slides,
    isFeaturedSync: true,
  };
}

/**
 * Resolve all Feed posts: Featured Carousel always appears first when enabled,
 * followed by custom posts created in Xplorwing Feed.
 */
export function getResolvedFeedPosts(config: ExclusiveFeaturesConfig): XplorwingFeedPost[] {
  const customPosts = config.xplorwingFeed.posts.filter((p) => p.slides.length > 0);
  if (!config.xplorwingFeed.includeFeaturedCarousel) {
    return customPosts;
  }
  const synced = buildFeaturedCarouselFeedPost(config.mobileCarousel);
  if (!synced) return customPosts;
  return [synced, ...customPosts];
}

export async function fetchExclusiveFeatures(): Promise<{
  config: ExclusiveFeaturesConfig;
  columnMissing: boolean;
}> {
  try {
    const { data, error } = await supabase
      .from("platform_settings" as any)
      .select("exclusive_features")
      .limit(1)
      .maybeSingle();

    if (error) {
      const msg = error.message ?? "";
      const columnMissing =
        msg.includes("exclusive_features") ||
        msg.includes("schema cache") ||
        msg.includes("does not exist");
      const cached = readLocalCache();
      return { config: cached, columnMissing };
    }

    if (data && (data as any).exclusive_features && Object.keys((data as any).exclusive_features).length > 0) {
      const normalized = normalizeExclusiveFeatures((data as any).exclusive_features);
      writeLocalCache(normalized);
      return { config: normalized, columnMissing: false };
    }

    return { config: readLocalCache(), columnMissing: false };
  } catch {
    return { config: readLocalCache(), columnMissing: false };
  }
}

export async function saveExclusiveFeatures(
  config: ExclusiveFeaturesConfig
): Promise<{ savedToDb: boolean; columnMissing: boolean }> {
  writeLocalCache(config);
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase.from("platform_settings" as any).upsert({
    id: PLATFORM_SETTINGS_ID,
    exclusive_features: config,
    updated_at: new Date().toISOString(),
    updated_by: user?.id ?? null,
  });

  if (error) {
    const msg = error.message ?? "";
    if (
      msg.includes("exclusive_features") ||
      msg.includes("schema cache") ||
      msg.includes("does not exist")
    ) {
      return { savedToDb: false, columnMissing: true };
    }
    throw error;
  }

  return { savedToDb: true, columnMissing: false };
}

export async function saveMobileCarousel(
  mobileCarousel: MobileCarouselConfig,
  feedButtonLabel?: string
): Promise<{ savedToDb: boolean; columnMissing: boolean }> {
  const { config: current } = await fetchExclusiveFeatures();
  return saveExclusiveFeatures({
    ...current,
    mobileCarousel,
    xplorwingFeed:
      feedButtonLabel !== undefined
        ? {
            ...current.xplorwingFeed,
            buttonLabel: feedButtonLabel.trim() || "Explore Xplorwing Feed",
          }
        : current.xplorwingFeed,
  });
}

export async function saveXplorwingFeed(
  xplorwingFeed: XplorwingFeedConfig
): Promise<{ savedToDb: boolean; columnMissing: boolean }> {
  const { config: current } = await fetchExclusiveFeatures();
  return saveExclusiveFeatures({
    ...current,
    xplorwingFeed,
  });
}

function readLocalCache(): ExclusiveFeaturesConfig {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return DEFAULT_EXCLUSIVE_FEATURES;
    return normalizeExclusiveFeatures(JSON.parse(raw));
  } catch {
    return DEFAULT_EXCLUSIVE_FEATURES;
  }
}

function writeLocalCache(config: ExclusiveFeaturesConfig) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Fetch an existing remote image URL, strongly compress it to mobile WebP via uploadImage,
 * and return the optimized URL (skips if already <= 120 KB WebP or if fetch fails).
 */
export async function optimizeExistingImageUrl(imageUrl: string): Promise<{
  url: string;
  optimized: boolean;
}> {
  if (!imageUrl || imageUrl.startsWith("data:")) {
    return { url: imageUrl, optimized: false };
  }
  try {
    const res = await fetch(imageUrl, { mode: "cors", credentials: "omit" });
    if (!res.ok) return { url: imageUrl, optimized: false };
    const blob = await res.blob();
    if (!blob.type.startsWith("image/")) return { url: imageUrl, optimized: false };
    // Already compact WebP
    if (blob.type === "image/webp" && blob.size <= 120 * 1024) {
      return { url: imageUrl, optimized: false };
    }
    const ext = blob.type.split("/")[1]?.split(";")[0] || "jpg";
    const file = new File([blob], `slide.${ext}`, { type: blob.type });
    const { publicUrl } = await uploadImage(file, "exclusive-features");
    return { url: publicUrl, optimized: true };
  } catch {
    return { url: imageUrl, optimized: false };
  }
}
