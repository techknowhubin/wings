import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

import mysoreImg from "@/assets/hero-mysore-palace.jpg";
import coorgImg from "@/assets/destinations/coorg.jpg";
import ootyImg from "@/assets/destinations/ooty.jpg";
import hampiImg from "@/assets/destinations/hampi.jpg";
import gokarnaImg from "@/assets/destinations/gokarna.jpg";
import munnarImg from "@/assets/destinations/munnar.jpg";
import wayanadImg from "@/assets/destinations/wayanad.jpg";
import alleppeyImg from "@/assets/destinations/alleppey.jpg";
import kochiImg from "@/assets/destinations/kochi.jpg";
import kodaikanalImg from "@/assets/destinations/kodaikanal.jpg";
import goaImg from "@/assets/destinations/goa.jpg";
import pondicherryImg from "@/assets/destinations/pondicherry.jpg";
import bangaloreImg from "@/assets/destinations/bangalore.jpg";
import hyderabadImg from "@/assets/destinations/hyderabad.jpg";
import tirupatiImg from "@/assets/destinations/tirupati.jpg";
import warangalImg from "@/assets/destinations/warangal.jpg";
import visakhapatnamImg from "@/assets/destinations/visakhapatnam.jpg";
import arakuImg from "@/assets/destinations/araku.jpg";
import nagarjunasagarImg from "@/assets/destinations/nagarjunasagar.jpg";
import lonavalaImg from "@/assets/destinations/lonavala.jpg";
import mahabaleshwarImg from "@/assets/destinations/mahabaleshwar.jpg";
import jaipurImg from "@/assets/destinations/jaipur.jpg";
import udaipurImg from "@/assets/destinations/udaipur.jpg";
import jodhpurImg from "@/assets/destinations/jodhpur.jpg";
import jaisalmerImg from "@/assets/destinations/jaisalmer.jpg";
import pushkarImg from "@/assets/destinations/pushkar.jpg";
import manaliImg from "@/assets/destinations/manali.jpg";
import shimlaImg from "@/assets/destinations/shimla.jpg";
import dharamshalaImg from "@/assets/destinations/dharamshala.jpg";
import kasolImg from "@/assets/destinations/kasol.jpg";
import spitiImg from "@/assets/destinations/spiti.jpg";
import rishikeshImg from "@/assets/destinations/rishikesh.jpg";
import mussoorieImg from "@/assets/destinations/mussoorie.jpg";
import nainitalImg from "@/assets/destinations/nainital.jpg";
import auliImg from "@/assets/destinations/auli.jpg";
import srinagarImg from "@/assets/destinations/srinagar.jpg";
import gulmargImg from "@/assets/destinations/gulmarg.jpg";
import pahalgamImg from "@/assets/destinations/pahalgam.jpg";
import shillongImg from "@/assets/destinations/shillong.jpg";
import cherrapunjiImg from "@/assets/destinations/cherrapunji.jpg";
import gangtokImg from "@/assets/destinations/gangtok.jpg";
import pellingImg from "@/assets/destinations/pelling.jpg";
import lehImg from "@/assets/destinations/leh.jpg";
import nubraImg from "@/assets/destinations/nubra.jpg";

export type DestinationImagesMap = Record<string, string>;

export const DESTINATION_IMAGES_UPDATED_EVENT = "wings:destination-images-updated";
const LOCAL_STORAGE_KEY = "wings_destination_images_v1";
const PLATFORM_SETTINGS_ID = "00000000-0000-0000-0000-000000000001";

export const normalizeDestinationKey = (value: string) =>
  value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "");

export const DEFAULT_DESTINATION_IMAGES: DestinationImagesMap = {
  mysore: mysoreImg,
  mysuru: mysoreImg,
  mys: mysoreImg,
  coorg: coorgImg,
  madikeri: coorgImg,
  kodagu: coorgImg,
  ooty: ootyImg,
  udhagamandalam: ootyImg,
  hampi: hampiImg,
  gokarna: gokarnaImg,
  munnar: munnarImg,
  wayanad: wayanadImg,
  wyd: wayanadImg,
  alleppey: alleppeyImg,
  alappuzha: alleppeyImg,
  kochi: kochiImg,
  cochin: kochiImg,
  kodaikanal: kodaikanalImg,
  goa: goaImg,
  northgoa: goaImg,
  southgoa: goaImg,
  pondicherry: pondicherryImg,
  puducherry: pondicherryImg,
  bangalore: bangaloreImg,
  bengaluru: bangaloreImg,
  blr: bangaloreImg,
  hyderabad: hyderabadImg,
  hyd: hyderabadImg,
  tirupati: tirupatiImg,
  tpt: tirupatiImg,
  warangal: warangalImg,
  wgl: warangalImg,
  visakhapatnam: visakhapatnamImg,
  vizag: visakhapatnamImg,
  vsk: visakhapatnamImg,
  araku: arakuImg,
  arakuvalley: arakuImg,
  nagarjunasagar: nagarjunasagarImg,
  lonavala: lonavalaImg,
  lnv: lonavalaImg,
  mahabaleshwar: mahabaleshwarImg,
  jaipur: jaipurImg,
  jai: jaipurImg,
  udaipur: udaipurImg,
  udp: udaipurImg,
  jodhpur: jodhpurImg,
  jaisalmer: jaisalmerImg,
  pushkar: pushkarImg,
  manali: manaliImg,
  mnl: manaliImg,
  shimla: shimlaImg,
  dharamshala: dharamshalaImg,
  kasol: kasolImg,
  spiti: spitiImg,
  spitivalley: spitiImg,
  rishikesh: rishikeshImg,
  rsh: rishikeshImg,
  mussoorie: mussoorieImg,
  nainital: nainitalImg,
  auli: auliImg,
  srinagar: srinagarImg,
  gulmarg: gulmargImg,
  pahalgam: pahalgamImg,
  shillong: shillongImg,
  cherrapunji: cherrapunjiImg,
  gangtok: gangtokImg,
  pelling: pellingImg,
  leh: lehImg,
  nubra: nubraImg,
  nubravalley: nubraImg,
};

/** Complete canonical list matching all Destinations page cities + Cab Fare routes */
export const KNOWN_DESTINATIONS: Array<{ key: string; label: string; state?: string }> = [
  // Goa
  { key: "northgoa", label: "North Goa", state: "Goa" },
  { key: "southgoa", label: "South Goa", state: "Goa" },
  { key: "goa", label: "Goa", state: "Goa" },
  // Karnataka
  { key: "bangalore", label: "Bangalore", state: "Karnataka" },
  { key: "mysore", label: "Mysore", state: "Karnataka" },
  { key: "coorg", label: "Coorg", state: "Karnataka" },
  { key: "chikmagalur", label: "Chikmagalur", state: "Karnataka" },
  { key: "hampi", label: "Hampi", state: "Karnataka" },
  { key: "gokarna", label: "Gokarna", state: "Karnataka" },
  // Tamil Nadu
  { key: "ooty", label: "Ooty", state: "Tamil Nadu" },
  { key: "kodaikanal", label: "Kodaikanal", state: "Tamil Nadu" },
  { key: "pondicherry", label: "Pondicherry", state: "Tamil Nadu" },
  // Kerala
  { key: "munnar", label: "Munnar", state: "Kerala" },
  { key: "alleppey", label: "Alleppey", state: "Kerala" },
  { key: "wayanad", label: "Wayanad", state: "Kerala" },
  { key: "kochi", label: "Kochi", state: "Kerala" },
  // Telangana & Andhra Pradesh
  { key: "hyderabad", label: "Hyderabad", state: "Telangana" },
  { key: "warangal", label: "Warangal", state: "Telangana" },
  { key: "visakhapatnam", label: "Visakhapatnam", state: "Andhra Pradesh" },
  { key: "tirupati", label: "Tirupati", state: "Andhra Pradesh" },
  { key: "arakuvalley", label: "Araku Valley", state: "Andhra Pradesh" },
  { key: "nagarjunasagar", label: "Nagarjuna Sagar", state: "Andhra Pradesh" },
  // Maharashtra
  { key: "lonavala", label: "Lonavala", state: "Maharashtra" },
  { key: "mahabaleshwar", label: "Mahabaleshwar", state: "Maharashtra" },
  // Rajasthan
  { key: "jaipur", label: "Jaipur", state: "Rajasthan" },
  { key: "udaipur", label: "Udaipur", state: "Rajasthan" },
  { key: "jodhpur", label: "Jodhpur", state: "Rajasthan" },
  { key: "jaisalmer", label: "Jaisalmer", state: "Rajasthan" },
  { key: "pushkar", label: "Pushkar", state: "Rajasthan" },
  // Himachal Pradesh
  { key: "manali", label: "Manali", state: "Himachal Pradesh" },
  { key: "shimla", label: "Shimla", state: "Himachal Pradesh" },
  { key: "dharamshala", label: "Dharamshala", state: "Himachal Pradesh" },
  { key: "kasol", label: "Kasol", state: "Himachal Pradesh" },
  { key: "spitivalley", label: "Spiti Valley", state: "Himachal Pradesh" },
  // Uttarakhand
  { key: "rishikesh", label: "Rishikesh", state: "Uttarakhand" },
  { key: "mussoorie", label: "Mussoorie", state: "Uttarakhand" },
  { key: "nainital", label: "Nainital", state: "Uttarakhand" },
  { key: "auli", label: "Auli", state: "Uttarakhand" },
  // Jammu & Kashmir
  { key: "srinagar", label: "Srinagar", state: "Jammu & Kashmir" },
  { key: "gulmarg", label: "Gulmarg", state: "Jammu & Kashmir" },
  { key: "pahalgam", label: "Pahalgam", state: "Jammu & Kashmir" },
  // Meghalaya, Sikkim & Ladakh
  { key: "shillong", label: "Shillong", state: "Meghalaya" },
  { key: "cherrapunji", label: "Cherrapunji", state: "Meghalaya" },
  { key: "gangtok", label: "Gangtok", state: "Sikkim" },
  { key: "pelling", label: "Pelling", state: "Sikkim" },
  { key: "leh", label: "Leh", state: "Ladakh" },
  { key: "nubravalley", label: "Nubra Valley", state: "Ladakh" },
];

export function readCachedDestinationImages(): DestinationImagesMap {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

let inFlightFetch: Promise<{ images: DestinationImagesMap; columnMissing: boolean }> | null = null;

export async function fetchDestinationImages(): Promise<{
  images: DestinationImagesMap;
  columnMissing: boolean;
}> {
  if (inFlightFetch) return inFlightFetch;
  inFlightFetch = (async () => {
    try {
      const { data, error } = await supabase
        .from("platform_settings" as any)
        .select("destination_images")
        .limit(1)
        .maybeSingle();

      if (error) {
        const msg = error.message?.toLowerCase() || "";
        const columnMissing = msg.includes("destination_images") || error.code === "42703";
        return { images: readCachedDestinationImages(), columnMissing };
      }

      const raw = (data as any)?.destination_images;
      if (raw && typeof raw === "object") {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(raw));
        return { images: raw as DestinationImagesMap, columnMissing: false };
      }
      return { images: readCachedDestinationImages(), columnMissing: false };
    } catch {
      return { images: readCachedDestinationImages(), columnMissing: false };
    } finally {
      inFlightFetch = null;
    }
  })();
  return inFlightFetch;
}

export async function saveDestinationImages(
  images: DestinationImagesMap
): Promise<{ savedToDb: boolean; columnMissing: boolean }> {
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(images));
  window.dispatchEvent(new CustomEvent(DESTINATION_IMAGES_UPDATED_EVENT, { detail: images }));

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
        { id: targetId, destination_images: images, updated_at: new Date().toISOString() },
        { onConflict: "id" }
      );

    if (error) {
      const msg = error.message?.toLowerCase() || "";
      const columnMissing = msg.includes("destination_images") || error.code === "42703";
      return { savedToDb: false, columnMissing };
    }

    return { savedToDb: true, columnMissing: false };
  } catch {
    return { savedToDb: false, columnMissing: false };
  }
}

export function resolveDestinationImage(
  toCity: string,
  toCode: string,
  sheetImageUrl?: string,
  adminOverrides?: DestinationImagesMap
): string | null {
  const cityKey = normalizeDestinationKey(toCity || "");
  const codeKey = normalizeDestinationKey(toCode || "");

  if (adminOverrides) {
    if (cityKey && adminOverrides[cityKey]) return adminOverrides[cityKey];
    if (codeKey && adminOverrides[codeKey]) return adminOverrides[codeKey];
  }

  if (cityKey && DEFAULT_DESTINATION_IMAGES[cityKey]) {
    return DEFAULT_DESTINATION_IMAGES[cityKey];
  }
  if (codeKey && DEFAULT_DESTINATION_IMAGES[codeKey]) {
    return DEFAULT_DESTINATION_IMAGES[codeKey];
  }

  if (sheetImageUrl && sheetImageUrl.trim()) {
    return sheetImageUrl.trim();
  }

  return null;
}

/** Shared hook for any component displaying destination images across the site */
export function useDestinationImages(): DestinationImagesMap {
  const [images, setImages] = useState<DestinationImagesMap>(() => readCachedDestinationImages());

  useEffect(() => {
    let active = true;
    fetchDestinationImages().then(({ images: loaded }) => {
      if (active) setImages(loaded);
    });
    const onUpdate = (e: Event) => {
      const detail = (e as CustomEvent<DestinationImagesMap>).detail;
      if (detail) setImages(detail);
    };
    window.addEventListener(DESTINATION_IMAGES_UPDATED_EVENT, onUpdate);
    return () => {
      active = false;
      window.removeEventListener(DESTINATION_IMAGES_UPDATED_EVENT, onUpdate);
    };
  }, []);

  return images;
}
