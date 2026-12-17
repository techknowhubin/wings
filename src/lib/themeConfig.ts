import { supabase } from "@/integrations/supabase/client";

export interface ThemePaletteColors {
  background: string;
  foreground: string;
  card: string;
  cardForeground: string;
  primary: string;
  primaryForeground: string;
  secondary: string;
  muted: string;
  accent: string;
  border: string;
  primaryText: string;
}

export type MarqueeMode = "custom_text" | "coupons";
export type MarqueeCouponSource = "all" | "experiences" | "other";
export type MarqueeFontWeight = "normal" | "semibold" | "bold";

export interface MarqueeConfig {
  mode: MarqueeMode;
  customText: string;
  couponSource: MarqueeCouponSource;
  selectedCouponCodes: string[];
  excludedCouponCodes: string[];
  speedSeconds: number;
  backgroundColor: string;
  textColor: string;
  fontWeight: MarqueeFontWeight;
  italic: boolean;
  uppercase: boolean;
  underline: boolean;
}

export interface ThemeConfig {
  defaultMode: "light" | "dark";
  allowUserToggle: boolean;
  fontFamily: string;
  headingFontFamily: string;
  borderRadiusRem: number;
  light: ThemePaletteColors;
  dark: ThemePaletteColors;
  marquee?: MarqueeConfig;
}

export const DEFAULT_MARQUEE_CONFIG: MarqueeConfig = {
  mode: "custom_text",
  customText: "STAY. EXPLORE. DISCOVER. EXPERIENCE.",
  couponSource: "all",
  selectedCouponCodes: [],
  excludedCouponCodes: [],
  speedSeconds: 60,
  backgroundColor: "",
  textColor: "",
  fontWeight: "semibold",
  italic: false,
  uppercase: false,
  underline: false,
};

export const THEME_FONT_OPTIONS: { label: string; value: string }[] = [
  { label: "Plus Jakarta Sans (Default)", value: "Plus Jakarta Sans" },
  { label: "Inter", value: "Inter" },
  { label: "Poppins", value: "Poppins" },
  { label: "DM Sans", value: "DM Sans" },
  { label: "Manrope", value: "Manrope" },
  { label: "Outfit", value: "Outfit" },
];

export const DEFAULT_THEME_CONFIG: ThemeConfig = {
  defaultMode: "light",
  allowUserToggle: true,
  fontFamily: "Plus Jakarta Sans",
  headingFontFamily: "Plus Jakarta Sans",
  borderRadiusRem: 0.75,
  light: {
    background: "#ffffff",
    foreground: "#003320",
    card: "#ffffff",
    cardForeground: "#003320",
    primary: "#d8f46c",
    primaryForeground: "#003320",
    secondary: "#e1ebe6",
    muted: "#dce5e0",
    accent: "#005445",
    border: "#d0dedb",
    primaryText: "#005445",
  },
  dark: {
    background: "#041b17",
    foreground: "#fafafa",
    card: "#092a24",
    cardForeground: "#fafafa",
    primary: "#d0f056",
    primaryForeground: "#002921",
    secondary: "#103730",
    muted: "#0f2e28",
    accent: "#005445",
    border: "#164139",
    primaryText: "#d0f056",
  },
  marquee: DEFAULT_MARQUEE_CONFIG,
};

export interface ThemePreset {
  name: string;
  description: string;
  light: ThemePaletteColors;
  dark: ThemePaletteColors;
}

export interface ModeThemeTemplate {
  name: string;
  description: string;
  colors: ThemePaletteColors;
}

export const LIGHT_THEME_TEMPLATES: ModeThemeTemplate[] = [
  {
    name: "Pure White & Emerald",
    description: "Crisp white canvas with Xplorwing lime & deep pine",
    colors: DEFAULT_THEME_CONFIG.light,
  },
  {
    name: "Pure White & Monochrome",
    description: "Clean #FFFFFF background with sharp black & slate",
    colors: {
      background: "#ffffff",
      foreground: "#09090b",
      card: "#ffffff",
      cardForeground: "#09090b",
      primary: "#18181b",
      primaryForeground: "#ffffff",
      secondary: "#f4f4f5",
      muted: "#f4f4f5",
      accent: "#e4e4e7",
      border: "#e4e4e7",
      primaryText: "#18181b",
    },
  },
  {
    name: "Pure White & Royal Indigo",
    description: "Bright white surface with vibrant indigo accents",
    colors: {
      background: "#ffffff",
      foreground: "#0f172a",
      card: "#ffffff",
      cardForeground: "#0f172a",
      primary: "#4f46e5",
      primaryForeground: "#ffffff",
      secondary: "#eef2ff",
      muted: "#f1f5f9",
      accent: "#e0e7ff",
      border: "#e2e8f0",
      primaryText: "#4338ca",
    },
  },
  {
    name: "Snow Slate & Ocean",
    description: "Cool alabaster white with ocean sky blue",
    colors: {
      background: "#f8fafc",
      foreground: "#0f172a",
      card: "#ffffff",
      cardForeground: "#0f172a",
      primary: "#0284c7",
      primaryForeground: "#ffffff",
      secondary: "#e0f2fe",
      muted: "#f1f5f9",
      accent: "#bae6fd",
      border: "#cbd5e1",
      primaryText: "#0369a1",
    },
  },
  {
    name: "Warm Ivory & Amber",
    description: "Soft warm white with rich amber gold",
    colors: {
      background: "#fffdf7",
      foreground: "#1c1917",
      card: "#ffffff",
      cardForeground: "#1c1917",
      primary: "#d97706",
      primaryForeground: "#ffffff",
      secondary: "#fef3c7",
      muted: "#f5f5f4",
      accent: "#fde68a",
      border: "#e7e5e4",
      primaryText: "#b45309",
    },
  },
  {
    name: "Pure White & Rose",
    description: "Minimal white layout with bold rose crimson",
    colors: {
      background: "#ffffff",
      foreground: "#18181b",
      card: "#ffffff",
      cardForeground: "#18181b",
      primary: "#e11d48",
      primaryForeground: "#ffffff",
      secondary: "#ffe4e6",
      muted: "#f4f4f5",
      accent: "#fecdd3",
      border: "#e4e4e7",
      primaryText: "#be123c",
    },
  },
];

export const DARK_THEME_TEMPLATES: ModeThemeTemplate[] = [
  {
    name: "Deep Pine Classic",
    description: "Signature dark emerald with high-contrast lime",
    colors: DEFAULT_THEME_CONFIG.dark,
  },
  {
    name: "Pitch Black & Monochrome",
    description: "True OLED #000000 black with crisp white accents",
    colors: {
      background: "#000000",
      foreground: "#fafafa",
      card: "#0a0a0a",
      cardForeground: "#fafafa",
      primary: "#ffffff",
      primaryForeground: "#000000",
      secondary: "#18181b",
      muted: "#18181b",
      accent: "#27272a",
      border: "#27272a",
      primaryText: "#ffffff",
    },
  },
  {
    name: "Pitch Black & Lime",
    description: "True #000000 black canvas with Xplorwing lime & emerald",
    colors: {
      background: "#000000",
      foreground: "#fafafa",
      card: "#090d0c",
      cardForeground: "#fafafa",
      primary: "#d0f056",
      primaryForeground: "#002921",
      secondary: "#11241f",
      muted: "#141414",
      accent: "#005445",
      border: "#1f2e2a",
      primaryText: "#d0f056",
    },
  },
  {
    name: "Midnight Navy & Sky",
    description: "Deep slate navy with electric sky blue",
    colors: {
      background: "#090f1c",
      foreground: "#f8fafc",
      card: "#0f172a",
      cardForeground: "#f8fafc",
      primary: "#38bdf8",
      primaryForeground: "#082f49",
      secondary: "#1e293b",
      muted: "#1e293b",
      accent: "#0284c7",
      border: "#1e293b",
      primaryText: "#38bdf8",
    },
  },
  {
    name: "Carbon Black & Amber",
    description: "Deep carbon black with warm golden amber",
    colors: {
      background: "#0a0a0a",
      foreground: "#fafaf9",
      card: "#141312",
      cardForeground: "#fafaf9",
      primary: "#fbbf24",
      primaryForeground: "#1c1917",
      secondary: "#292524",
      muted: "#1c1917",
      accent: "#b45309",
      border: "#292524",
      primaryText: "#fbbf24",
    },
  },
  {
    name: "Obsidian & Indigo",
    description: "Near-black obsidian with luminous indigo",
    colors: {
      background: "#09090f",
      foreground: "#f8fafc",
      card: "#11111b",
      cardForeground: "#f8fafc",
      primary: "#818cf8",
      primaryForeground: "#0f172a",
      secondary: "#1e1e2e",
      muted: "#181825",
      accent: "#4f46e5",
      border: "#27273a",
      primaryText: "#a5b4fc",
    },
  },
];

export const THEME_PRESETS: ThemePreset[] = [
  {
    name: "Xplorwing Classic",
    description: "Pure white light & deep pine dark",
    light: LIGHT_THEME_TEMPLATES[0].colors,
    dark: DARK_THEME_TEMPLATES[0].colors,
  },
  {
    name: "Pure Monochrome",
    description: "Crisp #FFFFFF white & #000000 pitch black",
    light: LIGHT_THEME_TEMPLATES[1].colors,
    dark: DARK_THEME_TEMPLATES[1].colors,
  },
  {
    name: "Obsidian Emerald",
    description: "Pure white light & pitch black OLED dark",
    light: LIGHT_THEME_TEMPLATES[0].colors,
    dark: DARK_THEME_TEMPLATES[2].colors,
  },
  {
    name: "Ocean Slate",
    description: "Cool alabaster light & midnight navy dark",
    light: LIGHT_THEME_TEMPLATES[3].colors,
    dark: DARK_THEME_TEMPLATES[3].colors,
  },
  {
    name: "Royal Indigo",
    description: "Pure white light & obsidian indigo dark",
    light: LIGHT_THEME_TEMPLATES[2].colors,
    dark: DARK_THEME_TEMPLATES[5].colors,
  },
  {
    name: "Warm Amber & Carbon",
    description: "Warm ivory light & carbon black dark",
    light: LIGHT_THEME_TEMPLATES[4].colors,
    dark: DARK_THEME_TEMPLATES[4].colors,
  },
  {
    name: "Rose & Obsidian",
    description: "Pure white light & sleek dark rose",
    light: LIGHT_THEME_TEMPLATES[5].colors,
    dark: {
      background: "#09090b",
      foreground: "#fafafa",
      card: "#121216",
      cardForeground: "#fafafa",
      primary: "#fb7185",
      primaryForeground: "#1f0810",
      secondary: "#27171d",
      muted: "#18181b",
      accent: "#be123c",
      border: "#27272a",
      primaryText: "#fb7185",
    },
  },
];

const LOCAL_STORAGE_KEY = "wings_theme_config_v1";
const PLATFORM_SETTINGS_ID = "00000000-0000-0000-0000-000000000001";

/** Convert #RRGGBB hex to Tailwind HSL triplet "H S% L%" */
export function hexToHslTriplet(hex: string): string | null {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

function loadGoogleFontIfNeeded(fontName: string) {
  if (typeof document === "undefined" || !fontName || fontName === "Plus Jakarta Sans") return;
  const id = `wings-gfont-${fontName.toLowerCase().replace(/\s+/g, "-")}`;
  if (document.getElementById(id)) return;
  const link = document.createElement("link");
  link.id = id;
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(fontName)}:wght@400;500;600;700;800&display=swap`;
  document.head.appendChild(link);
}

export function applyThemeConfigToDocument(config: ThemeConfig, activeMode: "light" | "dark") {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const palette = activeMode === "dark" ? config.dark : config.light;

  const varMap: [string, string][] = [
    ["--background", palette.background],
    ["--foreground", palette.foreground],
    ["--card", palette.card],
    ["--card-foreground", palette.cardForeground],
    ["--popover", palette.card],
    ["--popover-foreground", palette.cardForeground],
    ["--primary", palette.primary],
    ["--primary-foreground", palette.primaryForeground],
    ["--secondary", palette.secondary],
    ["--secondary-foreground", palette.foreground],
    ["--muted", palette.muted],
    ["--accent", palette.accent],
    ["--border", palette.border],
    ["--input", palette.border],
    ["--ring", palette.primary],
    ["--primary-text", palette.primaryText],
  ];

  for (const [cssVar, hex] of varMap) {
    const triplet = hexToHslTriplet(hex);
    if (triplet) root.style.setProperty(cssVar, triplet);
  }

  root.style.setProperty("--radius", `${config.borderRadiusRem ?? 0.75}rem`);

  loadGoogleFontIfNeeded(config.fontFamily);
  loadGoogleFontIfNeeded(config.headingFontFamily);

  const bodyStack = `'${config.fontFamily || "Plus Jakarta Sans"}', system-ui, sans-serif`;
  document.body.style.fontFamily = bodyStack;

  const headingStack = `'${config.headingFontFamily || config.fontFamily || "Plus Jakarta Sans"}', system-ui, sans-serif`;
  let styleTag = document.getElementById("wings-dynamic-heading-font") as HTMLStyleElement | null;
  if (!styleTag) {
    styleTag = document.createElement("style");
    styleTag.id = "wings-dynamic-heading-font";
    document.head.appendChild(styleTag);
  }
  styleTag.textContent = `h1, h2, h3, h4, h5, h6 { font-family: ${headingStack}; }`;
}

export function normalizeThemeConfig(raw: any): ThemeConfig {
  const mergePalette = (src: any, fallback: ThemePaletteColors): ThemePaletteColors => ({
    background: typeof src?.background === "string" ? src.background : fallback.background,
    foreground: typeof src?.foreground === "string" ? src.foreground : fallback.foreground,
    card: typeof src?.card === "string" ? src.card : fallback.card,
    cardForeground: typeof src?.cardForeground === "string" ? src.cardForeground : fallback.cardForeground,
    primary: typeof src?.primary === "string" ? src.primary : fallback.primary,
    primaryForeground: typeof src?.primaryForeground === "string" ? src.primaryForeground : fallback.primaryForeground,
    secondary: typeof src?.secondary === "string" ? src.secondary : fallback.secondary,
    muted: typeof src?.muted === "string" ? src.muted : fallback.muted,
    accent: typeof src?.accent === "string" ? src.accent : fallback.accent,
    border: typeof src?.border === "string" ? src.border : fallback.border,
    primaryText: typeof src?.primaryText === "string" ? src.primaryText : fallback.primaryText,
  });

  return {
    defaultMode: raw?.defaultMode === "dark" ? "dark" : "light",
    allowUserToggle: raw?.allowUserToggle === undefined ? true : Boolean(raw.allowUserToggle),
    fontFamily: typeof raw?.fontFamily === "string" && raw.fontFamily ? raw.fontFamily : DEFAULT_THEME_CONFIG.fontFamily,
    headingFontFamily:
      typeof raw?.headingFontFamily === "string" && raw.headingFontFamily
        ? raw.headingFontFamily
        : DEFAULT_THEME_CONFIG.headingFontFamily,
    borderRadiusRem:
      typeof raw?.borderRadiusRem === "number" && raw.borderRadiusRem >= 0
        ? raw.borderRadiusRem
        : DEFAULT_THEME_CONFIG.borderRadiusRem,
    light: mergePalette(raw?.light, DEFAULT_THEME_CONFIG.light),
    dark: mergePalette(raw?.dark, DEFAULT_THEME_CONFIG.dark),
    marquee: {
      mode: raw?.marquee?.mode === "coupons" ? "coupons" : "custom_text",
      customText:
        typeof raw?.marquee?.customText === "string" && raw.marquee.customText.trim()
          ? raw.marquee.customText
          : DEFAULT_MARQUEE_CONFIG.customText,
      couponSource:
        raw?.marquee?.couponSource === "experiences" || raw?.marquee?.couponSource === "other"
          ? raw.marquee.couponSource
          : "all",
      selectedCouponCodes: Array.isArray(raw?.marquee?.selectedCouponCodes)
        ? raw.marquee.selectedCouponCodes.filter((c: unknown): c is string => typeof c === "string")
        : [],
      excludedCouponCodes: Array.isArray(raw?.marquee?.excludedCouponCodes)
        ? raw.marquee.excludedCouponCodes.filter((c: unknown): c is string => typeof c === "string")
        : [],
      speedSeconds:
        typeof raw?.marquee?.speedSeconds === "number" &&
        raw.marquee.speedSeconds >= 10 &&
        raw.marquee.speedSeconds <= 180
          ? raw.marquee.speedSeconds
          : DEFAULT_MARQUEE_CONFIG.speedSeconds,
      backgroundColor:
        typeof raw?.marquee?.backgroundColor === "string" ? raw.marquee.backgroundColor : "",
      textColor: typeof raw?.marquee?.textColor === "string" ? raw.marquee.textColor : "",
      fontWeight:
        raw?.marquee?.fontWeight === "normal" ||
        raw?.marquee?.fontWeight === "bold" ||
        raw?.marquee?.fontWeight === "semibold"
          ? raw.marquee.fontWeight
          : "semibold",
      italic: Boolean(raw?.marquee?.italic),
      uppercase: Boolean(raw?.marquee?.uppercase),
      underline: Boolean(raw?.marquee?.underline),
    },
  };
}

export function readCachedThemeConfig(): ThemeConfig {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return DEFAULT_THEME_CONFIG;
    return normalizeThemeConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_THEME_CONFIG;
  }
}

export async function fetchThemeConfig(): Promise<{
  config: ThemeConfig;
  columnMissing: boolean;
}> {
  try {
    const { data, error } = await supabase
      .from("platform_settings" as any)
      .select("theme_settings")
      .limit(1)
      .maybeSingle();

    if (error) {
      const msg = error.message ?? "";
      const columnMissing =
        msg.includes("theme_settings") || msg.includes("schema cache") || msg.includes("does not exist");
      return { config: readCachedThemeConfig(), columnMissing };
    }

    if (data && (data as any).theme_settings && Object.keys((data as any).theme_settings).length > 0) {
      const normalized = normalizeThemeConfig((data as any).theme_settings);
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(normalized));
      return { config: normalized, columnMissing: false };
    }

    return { config: readCachedThemeConfig(), columnMissing: false };
  } catch {
    return { config: readCachedThemeConfig(), columnMissing: false };
  }
}

export async function saveThemeConfig(config: ThemeConfig): Promise<{
  savedToDb: boolean;
  columnMissing: boolean;
}> {
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(config));
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase.from("platform_settings" as any).upsert({
    id: PLATFORM_SETTINGS_ID,
    theme_settings: config,
    updated_at: new Date().toISOString(),
    updated_by: user?.id ?? null,
  });

  if (error) {
    const msg = error.message ?? "";
    if (msg.includes("theme_settings") || msg.includes("schema cache") || msg.includes("does not exist")) {
      return { savedToDb: false, columnMissing: true };
    }
    throw error;
  }

  return { savedToDb: true, columnMissing: false };
}
