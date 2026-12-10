import { useState, useEffect, useRef } from "react";
import { MapPin, Loader2, Map as MapIcon, Crosshair, Check, X, Search, Maximize2, Minimize2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { BrandedModalShell } from "@/components/ui/BrandedModalShell";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "@/lib/maplibreWorker";
import { loadGoogleMaps, isWithinCityArea, HYDERABAD_BBOX, BANGALORE_BBOX } from "@/lib/googleMaps";
import { getOlaMapsRenderConfig, olaAutocomplete, olaPlaceDetails, olaReverseGeocode } from "@/lib/olaMaps";

function createOlaPinElement(): HTMLDivElement {
  const el = document.createElement("div");
  el.style.cssText =
    "width:30px;height:38px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 2px 4px rgba(0,0,0,0.35));cursor:grab;";
  el.innerHTML = `<svg width="28" height="36" viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M14 0C6.268 0 0 6.268 0 14C0 24.5 14 36 14 36C14 36 28 24.5 28 14C28 6.268 21.732 0 14 0Z" fill="#005445"/>
    <circle cx="14" cy="14" r="5.5" fill="white"/>
  </svg>`;
  return el;
}

export interface LocationData {
  address: string;
  lat: number;
  lng: number;
  placeId?: string;
}

interface LocationAutocompleteProps {
  label: string;
  value: string;
  onChange: (data: LocationData) => void;
  onQueryChange?: (text: string) => void;
  placeholder?: string;
  restrictToCity?: string | null;
  showMap?: boolean;
  allowMapModal?: boolean;
  compact?: boolean;
  selectedCoords?: { lat: number; lng: number; address?: string } | null;
  onRequestMapPicker?: () => void;
  onClear?: () => void;
  onError?: (error: string | null) => void;
}

interface PlacePrediction {
  description: string;
  placeId: string;
  // Pre-resolved coords (Nominatim / some Ola Maps results include these)
  lat?: number;
  lng?: number;
  source?: "ola" | "google" | "osm";
  mainText?: string;
  secondaryText?: string;
}

const getServiceAreaError = (city: string | null | undefined) =>
  `Service is available only within ${city === "bangalore" ? "Bangalore" : "Hyderabad"} city limits.`;
const GEO_UNAVAILABLE_ERROR =
  "Unable to detect your current location. Please search manually.";

async function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fetchWithTimeout(url: string, init?: RequestInit, ms = 4500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// Build a clean display label from Photon feature properties
function formatPhotonLabel(props: any): string {
  const parts: string[] = [];
  if (props.name) parts.push(props.name);
  if (props.street) {
    parts.push(props.housenumber ? `${props.housenumber} ${props.street}` : props.street);
  }
  const area = props.suburb || props.district || props.neighbourhood;
  if (area) parts.push(area);
  const city = props.city || props.town || props.village || props.municipality;
  if (city && city !== area) parts.push(city);
  if (props.state) parts.push(props.state);
  return parts.filter(Boolean).join(", ") || "Unknown location";
}

// Photon (Komoot) autocomplete — handles POIs, hospitals, landmarks, businesses
// Free, no API key, built on OpenStreetMap POI data
async function photonSearch(
  input: string,
  biasCity: string | null | undefined
): Promise<PlacePrediction[]> {
  const params = new URLSearchParams({ q: input, lang: "en", limit: "8" });
  if (biasCity === "bangalore") {
    params.set("lat", "12.9716");
    params.set("lon", "77.5946");
  } else if (biasCity === "hyderabad") {
    params.set("lat", "17.3850");
    params.set("lon", "78.4867");
  } else {
    // Default bias to Bangalore
    params.set("lat", "12.9716");
    params.set("lon", "77.5946");
  }
  const res = await fetchWithTimeout(`https://photon.komoot.io/api/?${params.toString()}`, undefined, 4500);
  if (!res.ok) throw new Error(`Photon ${res.status}`);
  const data = await res.json();
  if (!data?.features?.length) return [];

  return (data.features as any[])
    .filter((f) => f.properties?.countrycode === "IN")
    .map((f) => {
      const [lng, lat] = f.geometry.coordinates as [number, number];
      return {
        description: formatPhotonLabel(f.properties),
        placeId: `photon-${f.properties.osm_id}-${f.properties.osm_type ?? ""}`,
        lat,
        lng,
      };
    });
}

// Nominatim address search — fallback when Photon is unavailable
async function nominatimSearch(
  input: string,
  biasCity: string | null | undefined
): Promise<PlacePrediction[]> {
  const params = new URLSearchParams({
    format: "jsonv2",
    q: input,
    countrycodes: "in",
    limit: "6",
    addressdetails: "1",
  });
  if (biasCity === "bangalore") {
    params.set("viewbox", `${BANGALORE_BBOX.lngMin},${BANGALORE_BBOX.latMax},${BANGALORE_BBOX.lngMax},${BANGALORE_BBOX.latMin}`);
    params.set("bounded", "1");
  } else if (biasCity === "hyderabad") {
    params.set("viewbox", `${HYDERABAD_BBOX.lngMin},${HYDERABAD_BBOX.latMax},${HYDERABAD_BBOX.lngMax},${HYDERABAD_BBOX.latMin}`);
    params.set("bounded", "1");
  }
  const res = await fetchWithTimeout(
    `https://nominatim.openstreetmap.org/search?${params.toString()}`,
    { headers: { "Accept-Language": "en" } },
    4500
  );
  const data = await res.json();
  if (!Array.isArray(data) || !data.length) return [];
  return data.map((item: any) => ({
    description: item.display_name,
    placeId: `nominatim-${item.place_id}`,
    lat: parseFloat(item.lat),
    lng: parseFloat(item.lon),
  }));
}

// Primary search: Photon with Nominatim fallback
async function openStreetMapSearch(
  input: string,
  biasCity: string | null | undefined
): Promise<PlacePrediction[]> {
  try {
    const results = await photonSearch(input, biasCity);
    if (results.length > 0) return results;
    // Photon returned nothing — try Nominatim for pure address queries
    return nominatimSearch(input, biasCity);
  } catch {
    return nominatimSearch(input, biasCity);
  }
}

async function reverseGeocode(lat: number, lng: number): Promise<string> {
  const coordFallback = `Pinned location near ${lat.toFixed(4)}, ${lng.toFixed(4)}`;

  // Prefer configured maps reverse geocoding first, bounded by a strict timeout
  try {
    const olaAddress = await withTimeout(olaReverseGeocode(lat, lng), 3800, null);
    if (olaAddress) return olaAddress;
  } catch {
    // Fall through to Google / Nominatim
  }

  const googleLoaded = typeof window !== "undefined" && (window as any).google?.maps?.Geocoder;
  if (googleLoaded) {
    const gAddr = await withTimeout<string | null>(
      new Promise((resolve) => {
        try {
          const geocoder = new (window as any).google.maps.Geocoder();
          geocoder.geocode({ location: { lat, lng } }, (results: any, status: any) => {
            if (status === "OK" && results?.[0]) {
              resolve(results[0].formatted_address);
            } else {
              resolve(null);
            }
          });
        } catch {
          resolve(null);
        }
      }),
      3500,
      null
    );
    if (gAddr) return gAddr;
  }
  try {
    const res = await fetchWithTimeout(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
      { headers: { "Accept-Language": "en" } },
      4500
    );
    if (!res.ok) return coordFallback;
    const data = await res.json();
    return data.display_name || coordFallback;
  } catch {
    return coordFallback;
  }
}

export default function LocationAutocomplete({
  label,
  value,
  onChange,
  onQueryChange,
  placeholder = "Search location...",
  restrictToCity = null,
  showMap = true,
  allowMapModal = false,
  compact = false,
  selectedCoords = null,
  onRequestMapPicker,
  onClear,
  onError,
}: LocationAutocompleteProps) {
  const [query, setQuery] = useState(value);
  const [predictions, setPredictions] = useState<PlacePrediction[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState<LocationData | null>(null);
  // Service area error: blocks booking, red styling
  const [serviceAreaError, setServiceAreaError] = useState<string | null>(null);
  // GPS error: informational only, clears on next successful action
  const [geoError, setGeoError] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markerRef = useRef<any>(null);

  // Interactive Map Picker Modal State (when allowMapModal is enabled)
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const [mapModalFullscreen, setMapModalFullscreen] = useState(false);
  const [modalDraftLoc, setModalDraftLoc] = useState<LocationData | null>(null);
  const [modalResolving, setModalResolving] = useState(false);
  const [modalSearchText, setModalSearchText] = useState("");
  const [modalSearchResults, setModalSearchResults] = useState<PlacePrediction[]>([]);
  const [modalSearching, setModalSearching] = useState(false);
  const modalMapContainerRef = useRef<HTMLDivElement>(null);
  const modalMapInstanceRef = useRef<maplibregl.Map | null>(null);
  const modalMarkerRef = useRef<maplibregl.Marker | null>(null);
  const modalPickSeqRef = useRef(0);
  const modalSearchSeqRef = useRef(0);

  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchSeqRef = useRef(0);
  const cacheRef = useRef<Record<string, PlacePrediction[]>>({});
  const googleServiceRef = useRef<{ autocomplete: any; places: any } | null>(null);

  // Stable refs for props accessed inside map closures
  const onChangeRef = useRef(onChange);
  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);

  const restrictToCityRef = useRef(restrictToCity);
  useEffect(() => { restrictToCityRef.current = restrictToCity; }, [restrictToCity]);

  const onErrorRef = useRef(onError);
  useEffect(() => { onErrorRef.current = onError; }, [onError]);

  const selectedLocationRef = useRef<LocationData | null>(null);

  useEffect(() => {
    if (
      selectedCoords &&
      Number.isFinite(selectedCoords.lat) &&
      Number.isFinite(selectedCoords.lng) &&
      (selectedCoords.lat !== 0 || selectedCoords.lng !== 0)
    ) {
      const synced: LocationData = {
        address: selectedCoords.address || value || "",
        lat: selectedCoords.lat,
        lng: selectedCoords.lng,
      };
      setSelectedLocation(synced);
      selectedLocationRef.current = synced;
    }
  }, [selectedCoords?.lat, selectedCoords?.lng, selectedCoords?.address]);

  // Imperatively pan/zoom the map (Ola Maps MapLibre or Google)
  const panMapTo = (lat: number, lng: number, zoom = 16) => {
    const map = mapInstanceRef.current;
    const marker = markerRef.current;
    if (!map) return;
    if (typeof map.flyTo === "function") {
      map.flyTo({ center: [lng, lat], zoom });
      marker?.setLngLat?.([lng, lat]);
    } else if (typeof map.panTo === "function") {
      map.panTo({ lat, lng });
      map.setZoom?.(zoom);
      marker?.setPosition?.({ lat, lng });
    }
  };

  // Validate location against Hyderabad boundary, commit to parent if valid
  const commitLocation = async (locData: LocationData): Promise<boolean> => {
    setGeoError(null); // clear any prior GPS error on new selection
    if (restrictToCityRef.current) {
      const valid = await isWithinCityArea(locData.lat, locData.lng, restrictToCityRef.current || "");
      if (!valid) {
        const err = getServiceAreaError(restrictToCityRef.current); setServiceAreaError(err);
        onErrorRef.current?.(err);
        return false;
      }
    }
    setSelectedLocation(locData);
    selectedLocationRef.current = locData;
    setServiceAreaError(null);
    onErrorRef.current?.(null);
    onChangeRef.current(locData);
    return true;
  };

  const handleLocateUser = () => {
    if (typeof window === "undefined" || !navigator.geolocation) {
      setGeoError(GEO_UNAVAILABLE_ERROR);
      return; // GPS unavailable is NOT a service area error — don't call onError
    }
    setIsSearching(true);
    setGeoError(null);
    let settled = false;
    const failsafe = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        setIsSearching(false);
        setGeoError(GEO_UNAVAILABLE_ERROR);
      }
    }, 10500);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(failsafe);
        const { latitude, longitude } = position.coords;
        try {
          const address = await reverseGeocode(latitude, longitude);
          setQuery(address);
          const locData: LocationData = { address, lat: latitude, lng: longitude };
          const valid = await commitLocation(locData);
          panMapTo(latitude, longitude, 16);
          if (!valid) {
            markerRef.current?.setPosition?.({ lat: latitude, lng: longitude });
            markerRef.current?.setLngLat?.([longitude, latitude]);
          }
        } finally {
          setIsSearching(false);
        }
      },
      (error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(failsafe);
        setIsSearching(false);
        console.warn("Geolocation error:", error);
        setGeoError(GEO_UNAVAILABLE_ERROR);
        // GPS failure is NOT a service area violation — don't call onError
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Sync if external value resets (e.g. trip type toggle clears locations)
  useEffect(() => {
    if (!value) {
      setQuery("");
      setSelectedLocation(null);
      selectedLocationRef.current = null;
      setServiceAreaError(null);
      setGeoError(null);
      onErrorRef.current?.(null);
    } else {
      setQuery(value);
    }
  }, [value]);

  // Load Google Maps & Places services
  useEffect(() => {
    loadGoogleMaps().then(() => {
      const isLoaded = typeof window !== "undefined" && (window as any).google?.maps?.places;
      if (isLoaded) {
        const autocomplete = new (window as any).google.maps.places.AutocompleteService();
        const dummy = document.createElement("div");
        const places = new (window as any).google.maps.places.PlacesService(dummy);
        googleServiceRef.current = { autocomplete, places };
      }
    });
  }, []);

  const fetchPredictionsFast = async (
    trimmed: string,
    cityFilter: string | null | undefined
  ): Promise<PlacePrediction[]> => {
    const olaRes = await withTimeout(olaAutocomplete(trimmed, cityFilter), 3800, {
      predictions: [],
      unconfigured: true,
    });
    if (!olaRes.unconfigured && olaRes.predictions.length > 0) {
      return olaRes.predictions.map((p) => ({
        description: p.description,
        placeId: p.placeId,
        lat: p.lat,
        lng: p.lng,
        mainText: p.mainText,
        secondaryText: p.secondaryText,
        source: "ola" as const,
      }));
    }

    if (googleServiceRef.current?.autocomplete) {
      const googleResults = await withTimeout<PlacePrediction[]>(
        new Promise((resolve) => {
          try {
            googleServiceRef.current?.autocomplete.getPlacePredictions(
              { input: trimmed, componentRestrictions: { country: "in" } },
              (results: any[], status: any) => {
                if (status === "OK" && Array.isArray(results) && results.length > 0) {
                  resolve(
                    results.map((r) => ({
                      description: r.description,
                      placeId: r.place_id,
                      source: "google" as const,
                    }))
                  );
                } else {
                  resolve([]);
                }
              }
            );
          } catch {
            resolve([]);
          }
        }),
        3200,
        []
      );
      if (googleResults.length > 0) return googleResults;
    }

    const osmResults = await withTimeout(openStreetMapSearch(trimmed, cityFilter), 5000, []);
    return osmResults.map((r) => ({ ...r, source: "osm" as const }));
  };

  const getPredictions = async (input: string) => {
    const trimmed = input.trim();
    const seq = ++searchSeqRef.current;

    if (!trimmed || trimmed.length < 2) {
      setIsSearching(false);
      setPredictions([]);
      setShowDropdown(false);
      return;
    }
    const cacheKey = `${restrictToCityRef.current || "default"}::${trimmed.toLowerCase()}`;
    if (cacheRef.current[cacheKey]) {
      setIsSearching(false);
      setPredictions(cacheRef.current[cacheKey]);
      setShowDropdown(cacheRef.current[cacheKey].length > 0);
      return;
    }

    setIsSearching(true);
    try {
      const results = await fetchPredictionsFast(trimmed, restrictToCityRef.current);
      if (searchSeqRef.current !== seq) return;
      cacheRef.current[cacheKey] = results;
      setPredictions(results);
      setShowDropdown(results.length > 0);
    } catch {
      if (searchSeqRef.current !== seq) return;
      setPredictions([]);
      setShowDropdown(false);
    } finally {
      if (searchSeqRef.current === seq) {
        setIsSearching(false);
      }
    }
  };

  // Enter key / "Show on Map": commit first available prediction or run bounded lookup
  const handleSearchSubmit = async () => {
    const q = query.trim();
    if (!q) return;
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    const seq = ++searchSeqRef.current;
    setShowDropdown(false);

    if (predictions.length > 0) {
      await handleSelectPrediction(predictions[0]);
      return;
    }
    setIsSearching(true);
    try {
      const results = await fetchPredictionsFast(q, restrictToCityRef.current);
      if (searchSeqRef.current !== seq) return;
      setIsSearching(false);
      if (results.length > 0) {
        await handleSelectPrediction(results[0]);
      }
    } catch {
      if (searchSeqRef.current === seq) setIsSearching(false);
    } finally {
      if (searchSeqRef.current === seq) setIsSearching(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setQuery(val);
    onQueryChange?.(val);
    setGeoError(null); // typing a new address clears stale GPS error
    if (!val) {
      searchSeqRef.current++;
      setIsSearching(false);
      setPredictions([]);
      setShowDropdown(false);
      setServiceAreaError(null);
      setSelectedLocation(null);
      selectedLocationRef.current = null;
      onErrorRef.current?.(null);
      onClear?.();
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
      return;
    }
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      void getPredictions(val);
    }, 220);
  };

  const handleClearInput = () => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    searchSeqRef.current++;
    setIsSearching(false);
    setQuery("");
    onQueryChange?.("");
    setPredictions([]);
    setShowDropdown(false);
    setGeoError(null);
    setServiceAreaError(null);
    setSelectedLocation(null);
    selectedLocationRef.current = null;
    onErrorRef.current?.(null);
    onClear?.();
  };

  const handleSelectPrediction = async (prediction: PlacePrediction) => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    searchSeqRef.current++;
    setQuery(prediction.description);
    setShowDropdown(false);

    // Pre-resolved coordinates (Nominatim / Photon / Ola Maps autocomplete payloads with lat/lng)
    if (prediction.lat !== undefined && prediction.lng !== undefined) {
      setIsSearching(false);
      const locData: LocationData = {
        address: prediction.description,
        lat: prediction.lat,
        lng: prediction.lng,
        placeId: prediction.placeId,
      };
      const valid = await commitLocation(locData);
      panMapTo(prediction.lat, prediction.lng, 16);
      if (!valid) {
        markerRef.current?.setPosition?.({ lat: prediction.lat, lng: prediction.lng });
        markerRef.current?.setLngLat?.([prediction.lng, prediction.lat]);
      }
      return;
    }

    // Place Details when lat/lng wasn't included in autocomplete payload
    setIsSearching(true);
    try {
      if (prediction.source === "ola") {
        const details = await withTimeout(olaPlaceDetails(prediction.placeId), 4000, null);
        if (details) {
          const address = details.address || prediction.description;
          setQuery(address);
          const locData: LocationData = {
            address,
            lat: details.lat,
            lng: details.lng,
            placeId: details.placeId,
          };
          const valid = await commitLocation(locData);
          panMapTo(details.lat, details.lng, 16);
          if (!valid) {
            markerRef.current?.setPosition?.({ lat: details.lat, lng: details.lng });
            markerRef.current?.setLngLat?.([details.lng, details.lat]);
          }
          return;
        }
      }

      if (googleServiceRef.current?.places) {
        const gDetails = await withTimeout<LocationData | null>(
          new Promise((resolve) => {
            try {
              googleServiceRef.current?.places.getDetails(
                { placeId: prediction.placeId, fields: ["geometry", "formatted_address", "name"] },
                (place: any, status: any) => {
                  if (status === "OK" && place?.geometry?.location) {
                    const lat = place.geometry.location.lat();
                    const lng = place.geometry.location.lng();
                    const address = place.formatted_address || place.name || prediction.description;
                    resolve({ address, lat, lng, placeId: prediction.placeId });
                  } else {
                    resolve(null);
                  }
                }
              );
            } catch {
              resolve(null);
            }
          }),
          4000,
          null
        );
        if (gDetails) {
          setQuery(gDetails.address);
          const valid = await commitLocation(gDetails);
          panMapTo(gDetails.lat, gDetails.lng, 16);
          if (!valid) {
            markerRef.current?.setPosition?.({ lat: gDetails.lat, lng: gDetails.lng });
            markerRef.current?.setLngLat?.([gDetails.lng, gDetails.lat]);
          }
          return;
        }
      }

      // Final fallback via OSM search by description
      const fallback = await withTimeout(
        openStreetMapSearch(prediction.description, restrictToCityRef.current),
        4000,
        []
      );
      if (fallback.length > 0 && fallback[0].lat !== undefined && fallback[0].lng !== undefined) {
        const locData: LocationData = {
          address: prediction.description || fallback[0].description,
          lat: fallback[0].lat,
          lng: fallback[0].lng,
          placeId: prediction.placeId,
        };
        setQuery(locData.address);
        await commitLocation(locData);
        panMapTo(locData.lat, locData.lng, 16);
      }
    } finally {
      setIsSearching(false);
    }
  };

  // Map initialisation / update (depends on selectedLocation for re-centering after valid selections)
  useEffect(() => {
    if (!showMap || !mapContainerRef.current) return;

    const defaultLat = restrictToCity === 'hyderabad' ? 17.3850 : 12.9716;
    const defaultLng = restrictToCity === 'hyderabad' ? 78.4867 : 77.5946;
    const activeCoords =
      selectedLocation ??
      (selectedCoords &&
      Number.isFinite(selectedCoords.lat) &&
      Number.isFinite(selectedCoords.lng) &&
      (selectedCoords.lat !== 0 || selectedCoords.lng !== 0)
        ? selectedCoords
        : null);
    const lat = activeCoords?.lat ?? defaultLat;
    const lng = activeCoords?.lng ?? defaultLng;
    const googleLoaded = typeof window !== "undefined" && (window as any).google?.maps?.Map;

    if (googleLoaded) {
      const mapCenter = { lat, lng };

      if (!mapInstanceRef.current || typeof mapInstanceRef.current.flyTo === "function") {
        // First init or switching from Leaflet → Google
        if (mapInstanceRef.current && typeof mapInstanceRef.current.remove === "function") {
          try { mapInstanceRef.current.remove(); } catch (_) {}
        }
        mapContainerRef.current.innerHTML = "";

        const map = new (window as any).google.maps.Map(mapContainerRef.current, {
          center: mapCenter,
          zoom: 12,
          zoomControl: true,
          streetViewControl: false,
          mapTypeControl: false,
          fullscreenControl: false,
          restriction: restrictToCityRef.current ? { latLngBounds: restrictToCityRef.current === "bangalore" ? { north: BANGALORE_BBOX.latMax, south: BANGALORE_BBOX.latMin, east: BANGALORE_BBOX.lngMax, west: BANGALORE_BBOX.lngMin } : { north: HYDERABAD_BBOX.latMax, south: HYDERABAD_BBOX.latMin, east: HYDERABAD_BBOX.lngMax, west: HYDERABAD_BBOX.lngMin } } : undefined,
        });

        const marker = new (window as any).google.maps.Marker({
          position: mapCenter,
          map,
          draggable: true,
        });

        // Defined inside useEffect so it captures stable refs, not stale closures
        const handleMapUpdate = async (newLat: number, newLng: number) => {
          setIsSearching(true);
          const address = await reverseGeocode(newLat, newLng);
          setIsSearching(false);
          setQuery(address);

          const locData: LocationData = { address, lat: newLat, lng: newLng };

          if (restrictToCityRef.current) {
            const valid = await isWithinCityArea(newLat, newLng, restrictToCityRef.current || "");
            if (!valid) {
              const err = getServiceAreaError(restrictToCityRef.current); setServiceAreaError(err);
              onErrorRef.current?.(err);
              return;
            }
          }

          setSelectedLocation(locData);
          setServiceAreaError(null);
          onErrorRef.current?.(null);
          onChangeRef.current(locData);
        };

        map.addListener("click", (e: any) => {
          const cLat = e.latLng.lat();
          const cLng = e.latLng.lng();
          marker.setPosition(e.latLng);
          handleMapUpdate(cLat, cLng);
        });

        marker.addListener("dragend", (e: any) => {
          const dLat = e.latLng.lat();
          const dLng = e.latLng.lng();
          handleMapUpdate(dLat, dLng);
        });

        mapInstanceRef.current = map;
        markerRef.current = marker;
      } else {
        // Map already initialised — keep city restriction & center in sync
        mapInstanceRef.current.setOptions({
          restriction: restrictToCityRef.current
            ? {
                latLngBounds:
                  restrictToCityRef.current === "bangalore"
                    ? { north: BANGALORE_BBOX.latMax, south: BANGALORE_BBOX.latMin, east: BANGALORE_BBOX.lngMax, west: BANGALORE_BBOX.lngMin }
                    : { north: HYDERABAD_BBOX.latMax, south: HYDERABAD_BBOX.latMin, east: HYDERABAD_BBOX.lngMax, west: HYDERABAD_BBOX.lngMin },
              }
            : undefined,
        });
        const currentCenter = mapInstanceRef.current.getCenter();
        if (
          Math.abs(currentCenter.lat() - lat) > 0.0001 ||
          Math.abs(currentCenter.lng() - lng) > 0.0001
        ) {
          mapInstanceRef.current.panTo(mapCenter);
          mapInstanceRef.current.setZoom(selectedLocation ? 16 : 12);
          markerRef.current.setPosition(mapCenter);
        }
      }
    } else {
      // Ola Maps (MapLibre GL)
      if (!mapInstanceRef.current || typeof mapInstanceRef.current.setCenter === "function") {
        mapContainerRef.current.innerHTML = "";

        const handleMapUpdate = async (newLat: number, newLng: number) => {
          setIsSearching(true);
          const address = await reverseGeocode(newLat, newLng);
          setIsSearching(false);
          setQuery(address);

          const locData: LocationData = { address, lat: newLat, lng: newLng };

          if (restrictToCityRef.current) {
            const valid = await isWithinCityArea(newLat, newLng, restrictToCityRef.current || "");
            if (!valid) {
              const err = getServiceAreaError(restrictToCityRef.current); setServiceAreaError(err);
              onErrorRef.current?.(err);
              return;
            }
          }

          setSelectedLocation(locData);
          setServiceAreaError(null);
          onErrorRef.current?.(null);
          onChangeRef.current(locData);
        };

        getOlaMapsRenderConfig().then(({ apiKey, bearerToken, styleUrl }) => {
          if (!mapContainerRef.current || (!apiKey && !bearerToken) || !styleUrl) return;
          const mapOptions: maplibregl.MapOptions = {
            container: mapContainerRef.current,
            style: styleUrl,
            center: [lng, lat],
            zoom: activeCoords ? 15 : 12,
            transformRequest: (url) => {
              if (url.includes("api.olamaps.io")) {
                if (apiKey && !url.includes("api_key=")) {
                  const sep = url.includes("?") ? "&" : "?";
                  return { url: `${url}${sep}api_key=${encodeURIComponent(apiKey)}` };
                }
                if (bearerToken) {
                  return { url, headers: { Authorization: `Bearer ${bearerToken}` } };
                }
              }
              return { url };
            },
          };
          if (restrictToCityRef.current) {
            const bbox = restrictToCityRef.current === "bangalore" ? BANGALORE_BBOX : HYDERABAD_BBOX;
            mapOptions.maxBounds = [
              [bbox.lngMin, bbox.latMin],
              [bbox.lngMax, bbox.latMax],
            ];
          }
          const map = new maplibregl.Map(mapOptions);
          map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

          const marker = new maplibregl.Marker({ element: createOlaPinElement(), draggable: true, anchor: "bottom" })
            .setLngLat([lng, lat])
            .addTo(map);

          map.on("click", (e) => {
            marker.setLngLat(e.lngLat);
            handleMapUpdate(e.lngLat.lat, e.lngLat.lng);
          });

          marker.on("dragend", () => {
            const ll = marker.getLngLat();
            handleMapUpdate(ll.lat, ll.lng);
          });

          mapInstanceRef.current = map;
          markerRef.current = marker;
        });
      } else {
        if (restrictToCityRef.current) {
          const bbox = restrictToCityRef.current === "bangalore" ? BANGALORE_BBOX : HYDERABAD_BBOX;
          mapInstanceRef.current.setMaxBounds?.([
            [bbox.lngMin, bbox.latMin],
            [bbox.lngMax, bbox.latMax],
          ]);
        } else {
          mapInstanceRef.current.setMaxBounds?.(null);
        }
        const currentCenter = mapInstanceRef.current.getCenter?.();
        if (
          currentCenter &&
          (Math.abs(currentCenter.lat - lat) > 0.0001 ||
            Math.abs(currentCenter.lng - lng) > 0.0001)
        ) {
          mapInstanceRef.current.flyTo?.({ center: [lng, lat], zoom: activeCoords ? 15 : 12 });
          markerRef.current?.setLngLat?.([lng, lat]);
        }
      }
    }
  }, [selectedLocation, selectedCoords?.lat, selectedCoords?.lng, restrictToCity, showMap]);

  // Keep Ola Map sized properly inside animated dialogs / when dropdown toggles
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (typeof mapInstanceRef.current?.resize === "function") {
        mapInstanceRef.current.resize();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!showDropdown && typeof mapInstanceRef.current?.resize === "function") {
      setTimeout(() => mapInstanceRef.current?.resize?.(), 50);
    }
  }, [showDropdown]);

  // Clean up Leaflet instance on unmount
  useEffect(() => {
    return () => {
      if (mapInstanceRef.current && typeof mapInstanceRef.current.remove === "function") {
        try { mapInstanceRef.current.remove(); } catch {}
      }
      mapInstanceRef.current = null;
      markerRef.current = null;
    };
  }, []);

  // Interactive Map Modal lifecycle (when allowMapModal = true & user opens Map Picker)
  useEffect(() => {
    if (!allowMapModal || !mapModalOpen) {
      setModalResolving(false);
      setModalSearchResults([]);
      if (modalMapInstanceRef.current && typeof modalMapInstanceRef.current.remove === "function") {
        try {
          modalMapInstanceRef.current.remove();
        } catch {
          // Ignore map cleanup error
        }
      }
      modalMapInstanceRef.current = null;
      modalMarkerRef.current = null;
      return;
    }

    const propSel: LocationData | null =
      selectedCoords &&
      Number.isFinite(selectedCoords.lat) &&
      Number.isFinite(selectedCoords.lng)
        ? {
            address: selectedCoords.address || value || "",
            lat: selectedCoords.lat,
            lng: selectedCoords.lng,
          }
        : null;
    const currentSel = propSel ?? selectedLocationRef.current;
    const startLat =
      currentSel?.lat ??
      (restrictToCity === "bangalore" ? 12.9716 : restrictToCity === "hyderabad" ? 17.385 : 12.9716);
    const startLng =
      currentSel?.lng ??
      (restrictToCity === "bangalore" ? 77.5946 : restrictToCity === "hyderabad" ? 78.4867 : 77.5946);

    if (currentSel) {
      setModalDraftLoc(currentSel);
    } else {
      setModalDraftLoc(null);
    }

    let cancelled = false;
    let invTimer1: number | undefined;
    let invTimer2: number | undefined;

    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      const container = modalMapContainerRef.current;
      if (!container) return;

      if (modalMapInstanceRef.current && typeof modalMapInstanceRef.current.remove === "function") {
        try {
          modalMapInstanceRef.current.remove();
        } catch {
          // Ignore map cleanup error
        }
      }

      const { apiKey, styleUrl } = await getOlaMapsRenderConfig();
      if (cancelled || !modalMapContainerRef.current || !apiKey || !styleUrl) return;

      const mapOptions: maplibregl.MapOptions = {
        container: modalMapContainerRef.current,
        style: styleUrl,
        center: [startLng, startLat],
        zoom: currentSel ? 15 : 12,
        attributionControl: false,
        transformRequest: (url) => {
          if (url.includes("api.olamaps.io") && !url.includes("api_key=")) {
            const sep = url.includes("?") ? "&" : "?";
            return { url: `${url}${sep}api_key=${encodeURIComponent(apiKey)}` };
          }
          return { url };
        },
      };

      if (restrictToCityRef.current) {
        const bbox =
          restrictToCityRef.current === "bangalore" ? BANGALORE_BBOX : HYDERABAD_BBOX;
        mapOptions.maxBounds = [
          [bbox.lngMin, bbox.latMin],
          [bbox.lngMax, bbox.latMax],
        ];
      }

      const map = new maplibregl.Map(mapOptions);
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

      const marker = new maplibregl.Marker({
        element: createOlaPinElement(),
        draggable: true,
        anchor: "bottom",
      })
        .setLngLat([startLng, startLat])
        .addTo(map);

      const pickCoords = async (lat: number, lng: number) => {
        const pickSeq = ++modalPickSeqRef.current;
        setModalResolving(true);
        try {
          const addr = await reverseGeocode(lat, lng);
          if (cancelled || modalPickSeqRef.current !== pickSeq) return;
          setModalDraftLoc({ address: addr, lat, lng });
        } finally {
          if (!cancelled && modalPickSeqRef.current === pickSeq) {
            setModalResolving(false);
          }
        }
      };

      map.on("click", (e) => {
        marker.setLngLat(e.lngLat);
        void pickCoords(e.lngLat.lat, e.lngLat.lng);
      });

      marker.on("dragend", () => {
        const ll = marker.getLngLat();
        void pickCoords(ll.lat, ll.lng);
      });

      modalMapInstanceRef.current = map;
      modalMarkerRef.current = marker;

      invTimer1 = window.setTimeout(() => map.resize?.(), 120);
      invTimer2 = window.setTimeout(() => map.resize?.(), 320);

      if (!currentSel) {
        void pickCoords(startLat, startLng);
      }
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (invTimer1) window.clearTimeout(invTimer1);
      if (invTimer2) window.clearTimeout(invTimer2);
    };
  }, [allowMapModal, mapModalOpen, restrictToCity]);

  const handleModalLocate = () => {
    if (typeof window === "undefined" || !navigator.geolocation) {
      setGeoError(GEO_UNAVAILABLE_ERROR);
      return;
    }
    const pickSeq = ++modalPickSeqRef.current;
    setModalResolving(true);
    let settled = false;
    const failsafe = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        if (modalPickSeqRef.current === pickSeq) setModalResolving(false);
        setGeoError(GEO_UNAVAILABLE_ERROR);
      }
    }, 10500);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(failsafe);
        const { latitude, longitude } = pos.coords;
        modalMapInstanceRef.current?.flyTo?.({ center: [longitude, latitude], zoom: 16 });
        modalMarkerRef.current?.setLngLat?.([longitude, latitude]);
        try {
          const addr = await reverseGeocode(latitude, longitude);
          if (modalPickSeqRef.current === pickSeq) {
            setModalDraftLoc({ address: addr, lat: latitude, lng: longitude });
          }
        } finally {
          if (modalPickSeqRef.current === pickSeq) {
            setModalResolving(false);
          }
        }
      },
      () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(failsafe);
        if (modalPickSeqRef.current === pickSeq) {
          setModalResolving(false);
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleModalSearch = async (text: string) => {
    const q = text.trim();
    if (q.length < 2) {
      setModalSearchResults([]);
      setModalSearching(false);
      return;
    }
    const seq = ++modalSearchSeqRef.current;
    setModalSearching(true);
    try {
      const results = await fetchPredictionsFast(q, restrictToCityRef.current);
      if (modalSearchSeqRef.current === seq) {
        setModalSearchResults(results);
      }
    } finally {
      if (modalSearchSeqRef.current === seq) {
        setModalSearching(false);
      }
    }
  };

  const handleSelectModalSearchResult = async (p: PlacePrediction) => {
    setModalSearchResults([]);
    setModalSearchText(p.description);
    if (p.lat !== undefined && p.lng !== undefined) {
      modalMapInstanceRef.current?.flyTo?.({ center: [p.lng, p.lat], zoom: 16 });
      modalMarkerRef.current?.setLngLat?.([p.lng, p.lat]);
      setModalDraftLoc({ address: p.description, lat: p.lat, lng: p.lng, placeId: p.placeId });
      return;
    }
    const pickSeq = ++modalPickSeqRef.current;
    setModalResolving(true);
    try {
      const fallback = await withTimeout(
        openStreetMapSearch(p.description, restrictToCityRef.current),
        4000,
        []
      );
      if (modalPickSeqRef.current !== pickSeq) return;
      if (fallback.length > 0 && fallback[0].lat !== undefined && fallback[0].lng !== undefined) {
        const { lat, lng } = fallback[0];
        modalMapInstanceRef.current?.flyTo?.({ center: [lng, lat], zoom: 16 });
        modalMarkerRef.current?.setLngLat?.([lng, lat]);
        setModalDraftLoc({ address: p.description, lat, lng, placeId: p.placeId });
      }
    } finally {
      if (modalPickSeqRef.current === pickSeq) setModalResolving(false);
    }
  };

  const handleConfirmModalLocation = async () => {
    if (!modalDraftLoc) return;
    setQuery(modalDraftLoc.address);
    onQueryChange?.(modalDraftLoc.address);
    const valid = await commitLocation(modalDraftLoc);
    if (valid) {
      setMapModalOpen(false);
    }
  };

  // Only service area failures drive red styling + block booking
  const hasServiceError = !!serviceAreaError;

  return (
    <div className={compact ? "relative space-y-0.5" : "relative space-y-2"}>
      {(Boolean(label) || Boolean(restrictToCity)) && (
        <div className="flex justify-between items-center gap-1.5 min-w-0">
          {label ? (
            <Label
              className={
                compact
                  ? "text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground leading-none truncate min-w-0"
                  : "text-sm font-semibold text-[#005445] dark:text-[#E5F76D] truncate min-w-0"
              }
            >
              {label}
            </Label>
          ) : (
            <span />
          )}
          {restrictToCity && (
            <span
              className={`font-bold text-white bg-[#005445] rounded-md shrink-0 ${
                compact ? "text-[9px] px-1.5 py-0.5" : "text-[10px] px-2 py-0.5"
              }`}
            >
              {restrictToCity === "bangalore" ? "Bangalore" : "Hyderabad"}
            </span>
          )}
        </div>
      )}

      <div className="relative flex items-center">
        <MapPin
          className={`absolute top-1/2 -translate-y-1/2 pointer-events-none ${
            compact ? "left-0.5 h-3.5 w-3.5" : "left-3 h-4 w-4"
          } ${hasServiceError ? "text-red-400" : "text-muted-foreground"}`}
        />
        <Input
          value={query}
          onChange={handleInputChange}
          onFocus={() => {
            if (predictions.length > 0) {
              setShowDropdown(true);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); void handleSearchSubmit(); }
            if (e.key === "Escape") { setShowDropdown(false); }
          }}
          placeholder={placeholder}
          className={
            compact
              ? `pl-5 ${allowMapModal ? "pr-[72px]" : "pr-12"} h-6 text-[11px] border-0 bg-transparent shadow-none focus-visible:ring-0 ${
                  hasServiceError ? "text-red-500" : ""
                }`
              : `pl-9 ${allowMapModal ? "pr-32" : "pr-24"} h-10 text-sm rounded-xl transition-colors ${
                  hasServiceError ? "border-red-400 focus-visible:ring-red-400" : "border-[#e2e8f0]"
                }`
          }
        />
        {isSearching ? (
          <Loader2
            className={`absolute top-1/2 -translate-y-1/2 h-3.5 w-3.5 animate-spin text-muted-foreground pointer-events-none ${
              compact ? (allowMapModal ? "right-[52px]" : "right-7") : allowMapModal ? "right-[110px]" : "right-[78px]"
            }`}
          />
        ) : query.trim().length > 0 ? (
          <button
            type="button"
            onClick={handleClearInput}
            aria-label="Clear location"
            className={`absolute top-1/2 -translate-y-1/2 p-1 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors ${
              compact ? (allowMapModal ? "right-[50px]" : "right-7") : allowMapModal ? "right-[106px]" : "right-[74px]"
            }`}
          >
            <X className="h-3 w-3" />
          </button>
        ) : null}
        <div
          className={`absolute top-1/2 -translate-y-1/2 flex items-center gap-1 ${
            compact ? "right-0.5" : "right-2"
          }`}
        >
          <button
            type="button"
            onClick={handleLocateUser}
            title="Use current location"
            aria-label="Use current location"
            className={
              compact
                ? "h-6 w-6 text-[#005445] dark:text-[#E5F76D] bg-transparent border-0 rounded-md flex items-center justify-center hover:opacity-75 transition-opacity"
                : "p-1 text-[#005445] dark:text-[#E5F76D] bg-transparent border-0 rounded-lg flex items-center justify-center hover:opacity-75 transition-opacity"
            }
          >
            <Crosshair className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
          </button>
          {allowMapModal && (
            <button
              type="button"
              onClick={() => {
                if (onRequestMapPicker) {
                  onRequestMapPicker();
                } else {
                  setMapModalOpen(true);
                }
              }}
              title="Pick on Map"
              aria-label="Pick on Map"
              className={
                compact
                  ? "h-6 w-6 text-[#005445] dark:text-[#E5F76D] bg-transparent border-0 rounded-md flex items-center justify-center hover:opacity-75 transition-opacity"
                  : "p-1 text-[#005445] dark:text-[#E5F76D] bg-transparent border-0 rounded-lg flex items-center justify-center hover:opacity-75 transition-opacity"
              }
            >
              <MapIcon className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
            </button>
          )}
        </div>

        {showDropdown && predictions.length > 0 && (
          <div className="absolute top-full z-[2000] w-full mt-1 bg-white dark:bg-popover border border-[#e2e8f0] dark:border-border rounded-xl shadow-xl max-h-64 overflow-y-auto">
            {predictions.map((p, idx) => (
              <div
                key={`${p.placeId}-${idx}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  void handleSelectPrediction(p);
                }}
                className="px-3 py-2.5 text-sm hover:bg-muted cursor-pointer border-b last:border-0 border-[#e2e8f0] dark:border-border flex items-start gap-2 active:bg-muted"
              >
                <MapPin className="h-4 w-4 mt-0.5 shrink-0 text-[#005445]" />
                <div className="min-w-0">
                  <p className="leading-snug font-medium text-foreground truncate">
                    {p.mainText || p.description}
                  </p>
                  {p.secondaryText && (
                    <p className="text-[11px] text-muted-foreground truncate">
                      {p.secondaryText}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* GPS / locate error — informational only, does not block booking */}
      {geoError && !hasServiceError && !showDropdown && (
        <p className="text-[11px] text-amber-600 flex items-start gap-1 px-1 leading-snug">
          <span className="shrink-0 mt-0.5">📍</span>
          <span>{geoError} You can still search an address above.</span>
        </p>
      )}

      {/* Service area error — blocks booking */}
      {hasServiceError && !showDropdown && (
        <p className="text-[11px] text-red-500 flex items-start gap-1 px-1 leading-snug">
          <span className="shrink-0 mt-0.5">⚠️</span>
          <span>{serviceAreaError}</span>
        </p>
      )}

      {/* Map panel — shown only when required (e.g. Airport & Local cabs) and hidden while dropdown is open */}
      {showMap && (
        <div className={`rounded-xl border p-1.5 md:p-2.5 space-y-1 md:space-y-2 mt-1 transition-colors ${showDropdown ? "hidden" : ""} ${hasServiceError ? "border-red-300 bg-red-50/30" : "border-border bg-muted/20"}`}>
          <p className={`text-xs flex gap-1.5 items-start leading-snug ${hasServiceError ? "text-red-500" : "text-muted-foreground"}`}>
            <span className="text-sm shrink-0 leading-none">📍</span>
            <span>{query || "Search or drag the pin to set your exact location"}</span>
          </p>

          <div className="relative isolate z-0 h-[180px] md:h-48 w-full rounded-lg overflow-hidden border border-border">
            <div
              ref={mapContainerRef}
              className="w-full h-full"
            />

            <button
              type="button"
              onClick={() => {
                setMapModalFullscreen(true);
                setMapModalOpen(true);
              }}
              title="Full-screen map view"
              aria-label="Full-screen map view"
              className="absolute top-2.5 left-2.5 z-[1000] h-8 w-8 rounded-lg bg-white/95 shadow-md border border-[#e2e8f0] hover:bg-muted text-[#005445] flex items-center justify-center transition-all"
            >
              <Maximize2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleLocateUser}
              title="Use my current location"
              className="absolute bottom-2.5 right-2.5 z-[1000] p-2 rounded-full bg-white shadow-md border border-[#e2e8f0] hover:bg-muted text-[#005445] hover:scale-105 active:scale-95 transition-all"
            >
              <span className="text-base leading-none block">🎯</span>
            </button>

            {!selectedLocation && !isSearching && (
              <div className="absolute inset-x-0 bottom-0 pointer-events-none">
                <div className="mx-auto mb-2 w-fit bg-black/60 text-white text-[10px] font-medium px-2.5 py-1 rounded-full">
                  Drag pin · Tap map · Or search above
                </div>
              </div>
            )}
          </div>

          {/* "Service not available" footer — only for actual out-of-Telangana locations */}
          {hasServiceError && (
            <p className="text-[11px] text-red-500 font-semibold text-center">
              Service not available in this location
            </p>
          )}
        </div>
      )}

      {showDropdown && (
        <div className="fixed inset-0 z-40" onClick={() => setShowDropdown(false)} />
      )}

      {/* Interactive Map Location Picker Dialog */}
      {allowMapModal && (
        <Dialog open={mapModalOpen} onOpenChange={setMapModalOpen}>
          <BrandedModalShell
            title={`Select ${label.replace(/\s*\*$/, "")} on Map`}
            icon={<MapIcon className="h-4 w-4 text-[#E5F76D] shrink-0" />}
            badge="Map Pin"
            maxWidthClass={mapModalFullscreen ? "w-[90vw] max-w-[90vw]" : "sm:max-w-lg"}
            onClose={() => setMapModalOpen(false)}
          >
            <div className="space-y-2.5">
              <p className="text-[11px] text-muted-foreground">
                Search an area, tap anywhere on the map, or drag the green pin to select an exact location.
              </p>

            {/* Quick Area Search inside Map Picker */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
              <Input
                value={modalSearchText}
                onChange={(e) => {
                  const val = e.target.value;
                  setModalSearchText(val);
                  void handleModalSearch(val);
                }}
                placeholder={
                  restrictToCity === "bangalore"
                    ? "Search area in Bangalore (e.g. Indiranagar, Hebbal)..."
                    : "Search city, landmark, or area..."
                }
                className="pl-8 pr-8 h-9 text-xs rounded-xl"
              />
              {modalSearching && (
                <Loader2 className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 animate-spin text-muted-foreground" />
              )}
              {modalSearchResults.length > 0 && (
                <div className="absolute top-full left-0 right-0 z-[2100] mt-1 bg-white dark:bg-popover border border-border rounded-xl shadow-xl max-h-44 overflow-y-auto">
                  {modalSearchResults.map((item, idx) => (
                    <button
                      key={`${item.placeId}-${idx}`}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        void handleSelectModalSearchResult(item);
                      }}
                      className="w-full text-left px-3 py-2 text-xs hover:bg-muted border-b last:border-0 border-border flex items-start gap-2"
                    >
                      <MapPin className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[#005445]" />
                      <span className="truncate">{item.description}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className={`relative w-full rounded-xl overflow-hidden border border-border transition-all ${mapModalFullscreen ? "h-[65vh]" : "h-[280px] sm:h-[320px]"}`}>
              <div ref={modalMapContainerRef} className="w-full h-full" />
              <button
                type="button"
                onClick={() => {
                  setMapModalFullscreen((v) => !v);
                  window.setTimeout(() => modalMapInstanceRef.current?.resize?.(), 150);
                }}
                title={mapModalFullscreen ? "Exit full-screen" : "Full-screen map view"}
                aria-label={mapModalFullscreen ? "Exit full-screen" : "Full-screen map view"}
                className="absolute top-2.5 left-2.5 z-[10] h-8 w-8 rounded-lg bg-white/95 shadow-md border border-[#e2e8f0] hover:bg-muted text-[#005445] flex items-center justify-center transition-all"
              >
                {mapModalFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={handleModalLocate}
                className="absolute bottom-3 right-3 z-[1000] px-3 py-1.5 rounded-full bg-white shadow-md border border-border text-xs font-semibold text-[#005445] flex items-center gap-1.5 hover:bg-muted"
              >
                <Crosshair className="h-3.5 w-3.5" />
                Current GPS
              </button>
            </div>

            <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Selected Location Name
              </p>
              {modalResolving ? (
                <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#005445]" />
                  Resolving location address...
                </p>
              ) : (
                <p className="text-xs sm:text-sm font-semibold text-foreground leading-snug">
                  {modalDraftLoc?.address || "Tap map or drag pin to choose exact spot"}
                </p>
              )}
              {serviceAreaError && (
                <p className="text-[11px] text-red-500 font-medium pt-0.5">
                  {serviceAreaError}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setMapModalOpen(false)}
                className="rounded-xl"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={!modalDraftLoc || modalResolving}
                onClick={() => void handleConfirmModalLocation()}
                className="rounded-xl bg-[#005445] hover:bg-[#004438] text-white font-bold"
              >
                <Check className="h-4 w-4 mr-1.5 text-[#E5F76D]" />
                Confirm Location
              </Button>
            </div>
            </div>
          </BrandedModalShell>
        </Dialog>
      )}
    </div>
  );
}
