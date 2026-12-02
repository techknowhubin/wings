import { supabase } from "@/integrations/supabase/client";

export type CarouselAspectRatio = "4:5" | "3:4" | "1:1";

export interface MobileCarouselSlide {
  id: string;
  imageUrl: string;
  caption?: string;
  linkUrl?: string;
}

export interface MobileCarouselConfig {
  enabled: boolean;
  title: string;
  aspectRatio: CarouselAspectRatio;
  autoPlay: boolean;
  slides: MobileCarouselSlide[];
}

export interface ExclusiveFeaturesConfig {
  mobileCarousel: MobileCarouselConfig;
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
    slides: [],
  },
};

const LOCAL_STORAGE_KEY = "wings_exclusive_features_v1";
const PLATFORM_SETTINGS_ID = "00000000-0000-0000-0000-000000000001";

export function getAspectClass(ratio: CarouselAspectRatio): string {
  return CAROUSEL_RATIO_OPTIONS.find((r) => r.value === ratio)?.aspectClass ?? "aspect-[4/5]";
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

  const slides: MobileCarouselSlide[] = Array.isArray(mc.slides)
    ? mc.slides
        .filter((s: any) => s && typeof s.imageUrl === "string" && s.imageUrl.trim().length > 0)
        .map((s: any, idx: number) => ({
          id: typeof s.id === "string" && s.id ? s.id : `slide-${idx}`,
          imageUrl: s.imageUrl.trim(),
          caption: typeof s.caption === "string" ? s.caption : "",
          linkUrl: typeof s.linkUrl === "string" ? s.linkUrl : "",
        }))
    : [];

  return {
    mobileCarousel: {
      enabled: Boolean(mc.enabled),
      title: typeof mc.title === "string" ? mc.title : "",
      aspectRatio: validRatio,
      autoPlay: Boolean(mc.autoPlay),
      slides,
    },
  };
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
