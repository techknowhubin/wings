import { supabase } from "@/integrations/supabase/client";
import type { OutstationCabCategory } from "@/lib/olaMaps";
import sedanImg from "@/assets/sedan.png";
import muvImg from "@/assets/muv.png";
import suvImg from "@/assets/suv.png";
import dzireImg from "@/assets/sedan-dzire.jpeg";
import ertigaImg from "@/assets/MUV-Ertiga.jpeg";
import innovaImg from "@/assets/SUV-Innova.jpeg";

export interface CabModelItem {
  id: string;
  category: OutstationCabCategory;
  name: string;
  tagline: string;
  seats: number;
  luggage: number;
  ac: boolean;
  imageUrl: string;
  colorVariants?: string[];
  active: boolean;
  showInShowcase: boolean;
  showInCalculator: boolean;
}

export interface CabBookingCardSettings {
  enableP2P: boolean;
  enableAirportTransfer: boolean;
  enableLocal4h: boolean;
  enableLocal8h: boolean;
  enableLocal12h: boolean;
  cardTitle: string;
  cardSubtitle: string;
}

export interface OutstationBufferPackage {
  id: string;
  km: number;
  price: number;
  prices?: Record<OutstationCabCategory, number>;
  label?: string;
  active: boolean;
}

export const DEFAULT_OUTSTATION_BUFFER_PACKAGES: OutstationBufferPackage[] = [
  {
    id: "buf-25",
    km: 25,
    price: 250,
    prices: { Sedan: 250, MUV: 325, SUV: 400, "Tempo Traveller": 550, Urbania: 700 },
    label: "+25 km",
    active: true,
  },
  {
    id: "buf-50",
    km: 50,
    price: 450,
    prices: { Sedan: 450, MUV: 600, SUV: 750, "Tempo Traveller": 1000, Urbania: 1300 },
    label: "+50 km",
    active: true,
  },
  {
    id: "buf-75",
    km: 75,
    price: 600,
    prices: { Sedan: 600, MUV: 800, SUV: 1000, "Tempo Traveller": 1400, Urbania: 1800 },
    label: "+75 km",
    active: true,
  },
];

export function getBufferPackagePriceForCategory(
  pkg: OutstationBufferPackage,
  category: OutstationCabCategory
): number {
  const byCat = pkg.prices?.[category];
  if (typeof byCat === "number" && Number.isFinite(byCat)) return Math.max(0, byCat);
  return Math.max(0, Number(pkg.price) || 0);
}

export interface CabFleetConfig {
  models: CabModelItem[];
  bookingCard: CabBookingCardSettings;
  outstationBufferPackages?: OutstationBufferPackage[];
}

export const CAB_FLEET_UPDATED_EVENT = "wings:cab-fleet-updated";
const LOCAL_STORAGE_KEY = "wings_cab_fleet_config_v2";
const PLATFORM_SETTINGS_ID = "00000000-0000-0000-0000-000000000001";

export const DEFAULT_CAB_MODELS: CabModelItem[] = [
  {
    id: "sedan-dzire",
    category: "Sedan",
    name: "Swift Dzire",
    tagline: "Dzire / Etios / Amaze",
    seats: 4,
    luggage: 2,
    ac: true,
    imageUrl: sedanImg,
    colorVariants: ["#f8fafc", "#94a3b8", "#1e3a8a", "#18181b"],
    active: true,
    showInShowcase: false,
    showInCalculator: true,
  },
  {
    id: "muv-ertiga",
    category: "MUV",
    name: "Maruti Ertiga",
    tagline: "Ertiga / Carens",
    seats: 6,
    luggage: 3,
    ac: true,
    imageUrl: muvImg,
    colorVariants: ["#f8fafc", "#7f1d1d", "#475569", "#18181b"],
    active: true,
    showInShowcase: false,
    showInCalculator: true,
  },
  {
    id: "suv-innova",
    category: "SUV",
    name: "Toyota Innova Hycross",
    tagline: "Innova Crysta / Hycross",
    seats: 7,
    luggage: 4,
    ac: true,
    imageUrl: suvImg,
    colorVariants: ["#ffffff", "#111827", "#9ca3af", "#78350f"],
    active: true,
    showInShowcase: false,
    showInCalculator: true,
  },
  {
    id: "sedan-dzire-showcase",
    category: "Sedan",
    name: "Swift Dzire",
    tagline: "Dzire / Etios / Amaze",
    seats: 4,
    luggage: 2,
    ac: true,
    imageUrl: dzireImg,
    colorVariants: ["#f8fafc", "#94a3b8", "#1e3a8a", "#18181b"],
    active: true,
    showInShowcase: true,
    showInCalculator: false,
  },
  {
    id: "muv-ertiga-showcase",
    category: "MUV",
    name: "Maruti Ertiga",
    tagline: "Ertiga / Carens",
    seats: 6,
    luggage: 3,
    ac: true,
    imageUrl: ertigaImg,
    colorVariants: ["#f8fafc", "#7f1d1d", "#475569", "#18181b"],
    active: true,
    showInShowcase: true,
    showInCalculator: false,
  },
  {
    id: "suv-innova-showcase",
    category: "SUV",
    name: "Toyota Innova Hycross",
    tagline: "Innova Crysta / Hycross",
    seats: 7,
    luggage: 4,
    ac: true,
    imageUrl: innovaImg,
    colorVariants: ["#ffffff", "#111827", "#9ca3af", "#78350f"],
    active: true,
    showInShowcase: true,
    showInCalculator: false,
  },
  {
    id: "sedan-premium",
    category: "Sedan",
    name: "Premium Sedan",
    tagline: "City / Ciaz / Verna",
    seats: 4,
    luggage: 2,
    ac: true,
    imageUrl: sedanImg,
    active: true,
    showInShowcase: true,
    showInCalculator: false,
  },
  {
    id: "muv-burgundy",
    category: "MUV",
    name: "Maruti Ertiga (Burgundy)",
    tagline: "Chauffeur driven",
    seats: 6,
    luggage: 3,
    ac: true,
    imageUrl: muvImg,
    active: true,
    showInShowcase: true,
    showInCalculator: false,
  },
  {
    id: "suv-black",
    category: "SUV",
    name: "Toyota Innova Hycross (Black)",
    tagline: "Chauffeur driven",
    seats: 7,
    luggage: 4,
    ac: true,
    imageUrl: suvImg,
    active: true,
    showInShowcase: true,
    showInCalculator: false,
  },
  {
    id: "tempo-traveller",
    category: "Tempo Traveller",
    name: "Tempo Traveller",
    tagline: "AC Pushback Group Van",
    seats: 12,
    luggage: 10,
    ac: true,
    imageUrl: suvImg,
    active: true,
    showInShowcase: false,
    showInCalculator: true,
  },
  {
    id: "force-urbania",
    category: "Urbania",
    name: "Force Urbania",
    tagline: "Luxury Group Van",
    seats: 14,
    luggage: 12,
    ac: true,
    imageUrl: suvImg,
    active: true,
    showInShowcase: false,
    showInCalculator: true,
  },
];

export const DEFAULT_CAB_FLEET_CONFIG: CabFleetConfig = {
  models: DEFAULT_CAB_MODELS,
  bookingCard: {
    enableP2P: false,
    enableAirportTransfer: true,
    enableLocal4h: true,
    enableLocal8h: true,
    enableLocal12h: false,
    cardTitle: "Book Your Premium Cab",
    cardSubtitle: "Choose airport transfer or local hourly rental with instant transparent fares.",
  },
  outstationBufferPackages: DEFAULT_OUTSTATION_BUFFER_PACKAGES,
};

export function getOutstationBufferPackages(config?: CabFleetConfig | null): OutstationBufferPackage[] {
  const pkgs = config?.outstationBufferPackages;
  if (Array.isArray(pkgs) && pkgs.length > 0) return pkgs;
  return DEFAULT_OUTSTATION_BUFFER_PACKAGES;
}

export function normalizeCabFleetConfig(raw: unknown): CabFleetConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_CAB_FLEET_CONFIG;
  const obj = raw as Partial<CabFleetConfig>;
  const models = Array.isArray(obj.models) && obj.models.length > 0
    ? obj.models.map((m, i) => ({
        id: typeof m?.id === "string" && m.id ? m.id : `cab-${i}`,
        category: (m?.category || "Sedan") as OutstationCabCategory,
        name: typeof m?.name === "string" && m.name ? m.name : "Cab Model",
        tagline: typeof m?.tagline === "string" ? m.tagline : "",
        seats: Number(m?.seats) || 4,
        luggage: Number(m?.luggage) || 2,
        ac: m?.ac !== false,
        imageUrl: typeof m?.imageUrl === "string" && m.imageUrl ? m.imageUrl : sedanImg,
        colorVariants: Array.isArray(m?.colorVariants)
          ? m.colorVariants.filter((c): c is string => typeof c === "string" && c.trim().length > 0)
          : DEFAULT_CAB_MODELS.find((d) => d.category === m?.category)?.colorVariants || ["#f8fafc", "#18181b"],
        active: m?.active !== false,
        showInShowcase: m?.showInShowcase !== false,
        showInCalculator: m?.showInCalculator !== false,
      }))
    : DEFAULT_CAB_MODELS;

  const bc = obj.bookingCard || ({} as Partial<CabBookingCardSettings>);
  const outstationBufferPackages =
    Array.isArray(obj.outstationBufferPackages) && obj.outstationBufferPackages.length > 0
      ? obj.outstationBufferPackages.map((p, idx) => {
          const basePrice = Math.max(0, Number(p?.price) || 0);
          const rawPrices = (p?.prices ?? {}) as Partial<Record<OutstationCabCategory, number>>;
          const prices: Record<OutstationCabCategory, number> = {
            Sedan: Number.isFinite(Number(rawPrices.Sedan)) ? Math.max(0, Number(rawPrices.Sedan)) : basePrice,
            MUV: Number.isFinite(Number(rawPrices.MUV)) ? Math.max(0, Number(rawPrices.MUV)) : Math.round(basePrice * 1.3),
            SUV: Number.isFinite(Number(rawPrices.SUV)) ? Math.max(0, Number(rawPrices.SUV)) : Math.round(basePrice * 1.6),
            "Tempo Traveller": Number.isFinite(Number(rawPrices["Tempo Traveller"]))
              ? Math.max(0, Number(rawPrices["Tempo Traveller"]))
              : Math.round(basePrice * 2.2),
            Urbania: Number.isFinite(Number(rawPrices.Urbania))
              ? Math.max(0, Number(rawPrices.Urbania))
              : Math.round(basePrice * 2.8),
          };
          return {
            id: typeof p?.id === "string" && p.id ? p.id : `buf-${idx}-${Date.now()}`,
            km: Math.max(1, Number(p?.km) || 25),
            price: prices.Sedan,
            prices,
            label: typeof p?.label === "string" ? p.label : `+${Math.max(1, Number(p?.km) || 25)} km`,
            active: p?.active !== false,
          };
        })
      : DEFAULT_OUTSTATION_BUFFER_PACKAGES;

  return {
    models,
    bookingCard: {
      enableP2P: bc.enableP2P === true,
      enableAirportTransfer: bc.enableAirportTransfer !== false,
      enableLocal4h: bc.enableLocal4h !== false,
      enableLocal8h: bc.enableLocal8h !== false,
      enableLocal12h: bc.enableLocal12h === true,
      cardTitle: typeof bc.cardTitle === "string" && bc.cardTitle.trim() ? bc.cardTitle : DEFAULT_CAB_FLEET_CONFIG.bookingCard.cardTitle,
      cardSubtitle: typeof bc.cardSubtitle === "string" && bc.cardSubtitle.trim() ? bc.cardSubtitle : DEFAULT_CAB_FLEET_CONFIG.bookingCard.cardSubtitle,
    },
    outstationBufferPackages,
  };
}

export function readCachedCabFleetConfig(): CabFleetConfig {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return DEFAULT_CAB_FLEET_CONFIG;
    return normalizeCabFleetConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_CAB_FLEET_CONFIG;
  }
}

export async function fetchCabFleetConfig(): Promise<{ config: CabFleetConfig; columnMissing: boolean }> {
  try {
    const { data, error } = await supabase
      .from("platform_settings" as any)
      .select("cab_fleet_settings")
      .limit(1)
      .maybeSingle();

    if (error) {
      const msg = error.message?.toLowerCase() || "";
      const columnMissing = msg.includes("cab_fleet_settings") || error.code === "42703";
      return { config: readCachedCabFleetConfig(), columnMissing };
    }

    const raw = (data as any)?.cab_fleet_settings;
    if (raw && typeof raw === "object" && Object.keys(raw).length > 0) {
      const normalized = normalizeCabFleetConfig(raw);
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(normalized));
      return { config: normalized, columnMissing: false };
    }

    return { config: readCachedCabFleetConfig(), columnMissing: false };
  } catch {
    return { config: readCachedCabFleetConfig(), columnMissing: false };
  }
}

export async function saveCabFleetConfig(config: CabFleetConfig): Promise<{ savedToDb: boolean; columnMissing: boolean }> {
  const normalized = normalizeCabFleetConfig(config);
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(normalized));
  window.dispatchEvent(new CustomEvent(CAB_FLEET_UPDATED_EVENT, { detail: normalized }));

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
        { id: targetId, cab_fleet_settings: normalized, updated_at: new Date().toISOString() },
        { onConflict: "id" }
      );

    if (error) {
      const msg = error.message?.toLowerCase() || "";
      const columnMissing = msg.includes("cab_fleet_settings") || error.code === "42703";
      return { savedToDb: false, columnMissing };
    }

    return { savedToDb: true, columnMissing: false };
  } catch {
    return { savedToDb: false, columnMissing: false };
  }
}

export function getCategoryModelMeta(
  config: CabFleetConfig | null | undefined,
  category: OutstationCabCategory
): { img: string; seats: string; desc: string; name: string; colorVariants: string[] } {
  const models = Array.isArray(config?.models) ? config!.models : [];
  const match =
    models.find((m) => m.active && m.showInCalculator && m.category === category) ||
    models.find((m) => m.active && m.category === category) ||
    DEFAULT_CAB_MODELS.find((m) => m.category === category);

  return {
    img: match?.imageUrl || sedanImg,
    seats: `${match?.seats || 4} Seats`,
    desc: match?.tagline || match?.name || category,
    name: match?.name || category,
    colorVariants:
      match?.colorVariants && match.colorVariants.length > 0
        ? match.colorVariants
        : DEFAULT_CAB_MODELS.find((d) => d.category === category)?.colorVariants || ["#f8fafc", "#18181b"],
  };
}
