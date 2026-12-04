import { supabase } from "@/integrations/supabase/client";
import hyderabadImg from "@/assets/destinations/hyderabad.jpg";
import bangaloreImg from "@/assets/destinations/bangalore.jpg";

export const DEFAULT_CITY_IMAGES: Record<string, string> = {
  hyderabad: hyderabadImg,
  bangalore: bangaloreImg,
};

export function resolveCityImage(city: { slug: string; image_url?: string | null }): string {
  return city.image_url?.trim() || DEFAULT_CITY_IMAGES[city.slug] || hyderabadImg;
}

export type CityPickerStyle = "image_button" | "card" | "pill" | "minimal_list";
export type CityPickerSize = "compact" | "medium" | "large";
export type CityPickerOverlay = "light" | "medium" | "dark";
export type CityPickerTextSize = "sm" | "md" | "lg" | "xl";
export type CityPickerSubtitleSize = "xs" | "sm" | "md";

export interface CityPickerConfig {
  style: CityPickerStyle;
  size: CityPickerSize;
  columns: 1 | 2;
  title: string;
  subtitle: string;
  showSubtitle: boolean;
  subtitleSize: CityPickerSubtitleSize;
  subtitleColor: string;
  textSize: CityPickerTextSize;
  textColor: string;
  selectButtonText: string;
  selectedButtonText: string;
  showTagline: boolean;
  showImages: boolean;
  showCloseButton: boolean;
  overlayOpacity: CityPickerOverlay;
}

export const DEFAULT_CITY_PICKER_CONFIG: CityPickerConfig = {
  style: "image_button",
  size: "compact",
  columns: 2,
  title: "Select your city",
  subtitle: "Personalize cabs & stays",
  showSubtitle: true,
  subtitleSize: "sm",
  subtitleColor: "",
  textSize: "lg",
  textColor: "#FFFFFF",
  selectButtonText: "Select",
  selectedButtonText: "Selected",
  showTagline: false,
  showImages: true,
  showCloseButton: true,
  overlayOpacity: "medium",
};

export const CITY_PICKER_CONFIG_UPDATED_EVENT = "xplorwing:city-picker-config-updated";
export const SERVICE_CITIES_UPDATED_EVENT = "xplorwing:service-cities-updated";

const PLATFORM_SETTINGS_ID = "00000000-0000-0000-0000-000000000001";
const LOCAL_CACHE_KEY = "xplorwing_city_picker_config_v1";

const VALID_STYLES: CityPickerStyle[] = ["image_button", "card", "pill", "minimal_list"];
const VALID_SIZES: CityPickerSize[] = ["compact", "medium", "large"];
const VALID_OVERLAYS: CityPickerOverlay[] = ["light", "medium", "dark"];
const VALID_TEXT_SIZES: CityPickerTextSize[] = ["sm", "md", "lg", "xl"];
const VALID_SUBTITLE_SIZES: CityPickerSubtitleSize[] = ["xs", "sm", "md"];

export function normalizeCityPickerConfig(raw: unknown): CityPickerConfig {
  if (!raw || typeof raw !== "object") {
    return DEFAULT_CITY_PICKER_CONFIG;
  }

  const obj = raw as Record<string, unknown>;

  const style = VALID_STYLES.includes(obj.style as CityPickerStyle)
    ? (obj.style as CityPickerStyle)
    : DEFAULT_CITY_PICKER_CONFIG.style;

  const size = VALID_SIZES.includes(obj.size as CityPickerSize)
    ? (obj.size as CityPickerSize)
    : DEFAULT_CITY_PICKER_CONFIG.size;

  const overlayOpacity = VALID_OVERLAYS.includes(obj.overlayOpacity as CityPickerOverlay)
    ? (obj.overlayOpacity as CityPickerOverlay)
    : DEFAULT_CITY_PICKER_CONFIG.overlayOpacity;

  const textSize = VALID_TEXT_SIZES.includes(obj.textSize as CityPickerTextSize)
    ? (obj.textSize as CityPickerTextSize)
    : DEFAULT_CITY_PICKER_CONFIG.textSize;

  const textColor =
    typeof obj.textColor === "string" && /^#[0-9a-fA-F]{3,8}$/.test(obj.textColor.trim())
      ? obj.textColor.trim()
      : DEFAULT_CITY_PICKER_CONFIG.textColor;

  const selectButtonText =
    typeof obj.selectButtonText === "string" && obj.selectButtonText.trim()
      ? obj.selectButtonText.trim()
      : DEFAULT_CITY_PICKER_CONFIG.selectButtonText;

  const selectedButtonText =
    typeof obj.selectedButtonText === "string" && obj.selectedButtonText.trim()
      ? obj.selectedButtonText.trim()
      : DEFAULT_CITY_PICKER_CONFIG.selectedButtonText;

  const columns: 1 | 2 = obj.columns === 1 ? 1 : 2;

  const title =
    typeof obj.title === "string" && obj.title.trim()
      ? obj.title.trim()
      : DEFAULT_CITY_PICKER_CONFIG.title;

  const subtitle =
    typeof obj.subtitle === "string"
      ? obj.subtitle.trim()
      : DEFAULT_CITY_PICKER_CONFIG.subtitle;

  const showSubtitle =
    typeof obj.showSubtitle === "boolean"
      ? obj.showSubtitle
      : DEFAULT_CITY_PICKER_CONFIG.showSubtitle;

  const subtitleSize = VALID_SUBTITLE_SIZES.includes(obj.subtitleSize as CityPickerSubtitleSize)
    ? (obj.subtitleSize as CityPickerSubtitleSize)
    : DEFAULT_CITY_PICKER_CONFIG.subtitleSize;

  const subtitleColor =
    typeof obj.subtitleColor === "string" && /^#[0-9a-fA-F]{3,8}$/.test(obj.subtitleColor.trim())
      ? obj.subtitleColor.trim()
      : DEFAULT_CITY_PICKER_CONFIG.subtitleColor;

  return {
    style,
    size,
    columns,
    title,
    subtitle,
    showSubtitle,
    subtitleSize,
    subtitleColor,
    textSize,
    textColor,
    selectButtonText,
    selectedButtonText,
    showTagline:
      typeof obj.showTagline === "boolean"
        ? obj.showTagline
        : DEFAULT_CITY_PICKER_CONFIG.showTagline,
    showImages:
      typeof obj.showImages === "boolean"
        ? obj.showImages
        : DEFAULT_CITY_PICKER_CONFIG.showImages,
    showCloseButton:
      typeof obj.showCloseButton === "boolean"
        ? obj.showCloseButton
        : DEFAULT_CITY_PICKER_CONFIG.showCloseButton,
    overlayOpacity,
  };
}

function readLocalCache(): CityPickerConfig | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return null;
    return normalizeCityPickerConfig(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function getCachedCityPickerConfig(): CityPickerConfig {
  return readLocalCache() ?? DEFAULT_CITY_PICKER_CONFIG;
}

function writeLocalCache(config: CityPickerConfig): void {
  try {
    window.localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors
  }
}

function isColumnMissingError(error: { message?: string } | null): boolean {
  const msg = error?.message ?? "";
  return (
    msg.includes("city_picker_config") ||
    msg.includes("schema cache") ||
    msg.includes("does not exist")
  );
}

interface PlatformSettingsCityRow {
  city_picker_config?: unknown;
}

interface UntypedPlatformClient {
  from: (table: string) => {
    select: (cols: string) => {
      limit: (n: number) => {
        maybeSingle: () => Promise<{
          data: PlatformSettingsCityRow | null;
          error: { message?: string } | null;
        }>;
      };
    };
    upsert: (values: Record<string, unknown>) => Promise<{
      error: { message?: string } | null;
    }>;
  };
}

const platformClient = supabase as unknown as UntypedPlatformClient;

export async function fetchCityPickerConfig(): Promise<{
  config: CityPickerConfig;
  columnMissing: boolean;
}> {
  const cached = readLocalCache() ?? DEFAULT_CITY_PICKER_CONFIG;

  try {
    const { data, error } = await platformClient
      .from("platform_settings")
      .select("city_picker_config")
      .limit(1)
      .maybeSingle();

    if (error) {
      return {
        config: cached,
        columnMissing: isColumnMissingError(error),
      };
    }

    const raw = data?.city_picker_config;
    const hasSaved = Boolean(raw && typeof raw === "object" && Object.keys(raw).length > 0);
    const normalized = hasSaved ? normalizeCityPickerConfig(raw) : cached;

    if (hasSaved) {
      writeLocalCache(normalized);
    }

    return { config: normalized, columnMissing: false };
  } catch {
    return { config: cached, columnMissing: false };
  }
}

export async function saveCityPickerConfig(
  config: CityPickerConfig
): Promise<{ savedToDb: boolean; columnMissing: boolean }> {
  const normalized = normalizeCityPickerConfig(config);
  writeLocalCache(normalized);

  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await platformClient.from("platform_settings").upsert({
    id: PLATFORM_SETTINGS_ID,
    city_picker_config: normalized,
    updated_at: new Date().toISOString(),
    updated_by: user?.id ?? null,
  });

  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(CITY_PICKER_CONFIG_UPDATED_EVENT, { detail: normalized })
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
