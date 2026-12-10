import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "@/lib/maplibreWorker";
import { ArrowLeft, Check, Crosshair, Loader2, MapPin, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getOlaMapsRenderConfig,
  olaAutocomplete,
  olaPlaceDetails,
  olaReverseGeocode,
  type OlaPrediction,
} from "@/lib/olaMaps";
import type { LocationData } from "@/components/LocationAutocomplete";

interface InlineMapPickerPanelProps {
  title: string;
  initialCoords?: { lat: number; lng: number; address?: string } | null;
  onConfirm: (loc: LocationData) => void;
  onCancel: () => void;
}

function createPinEl(): HTMLDivElement {
  const el = document.createElement("div");
  el.style.width = "28px";
  el.style.height = "36px";
  el.style.cursor = "grab";
  el.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 36" width="28" height="36">
    <path d="M14 0C6.268 0 0 6.268 0 14c0 9.625 14 22 14 22s14-12.375 14-22C28 6.268 21.732 0 14 0z" fill="#005445" stroke="#ffffff" stroke-width="2"/>
    <circle cx="14" cy="14" r="5.5" fill="#E5F76D"/>
  </svg>`;
  return el;
}

export default function InlineMapPickerPanel({
  title,
  initialCoords,
  onConfirm,
  onCancel,
}: InlineMapPickerPanelProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);

  const startLat =
    initialCoords && Number.isFinite(initialCoords.lat) && initialCoords.lat !== 0
      ? initialCoords.lat
      : 12.9716;
  const startLng =
    initialCoords && Number.isFinite(initialCoords.lng) && initialCoords.lng !== 0
      ? initialCoords.lng
      : 77.5946;

  const [draftLoc, setDraftLoc] = useState<LocationData>({
    address: initialCoords?.address || `${startLat.toFixed(4)}, ${startLng.toFixed(4)}`,
    lat: startLat,
    lng: startLng,
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [predictions, setPredictions] = useState<OlaPrediction[]>([]);
  const [searching, setSearching] = useState(false);
  const [resolvingAddress, setResolvingAddress] = useState(false);

  const updatePoint = async (lat: number, lng: number, explicitAddress?: string) => {
    setDraftLoc({
      address: explicitAddress || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
      lat,
      lng,
    });
    mapRef.current?.flyTo({ center: [lng, lat], zoom: 15 });
    markerRef.current?.setLngLat([lng, lat]);

    if (!explicitAddress) {
      setResolvingAddress(true);
      try {
        const addr = await olaReverseGeocode(lat, lng);
        if (addr) {
          setDraftLoc({ address: addr, lat, lng });
        }
      } finally {
        setResolvingAddress(false);
      }
    }
  };

  useEffect(() => {
    let cancelled = false;
    let ro: ResizeObserver | null = null;
    if (!mapContainerRef.current) return;

    getOlaMapsRenderConfig().then(({ apiKey, bearerToken, styleUrl }) => {
      if (cancelled || !mapContainerRef.current || (!apiKey && !bearerToken) || !styleUrl) return;

      const map = new maplibregl.Map({
        container: mapContainerRef.current,
        style: styleUrl,
        center: [startLng, startLat],
        zoom: 14,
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
      });

      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

      const marker = new maplibregl.Marker({
        element: createPinEl(),
        draggable: true,
        anchor: "bottom",
      })
        .setLngLat([startLng, startLat])
        .addTo(map);

      map.on("click", (e) => {
        marker.setLngLat(e.lngLat);
        updatePoint(e.lngLat.lat, e.lngLat.lng);
      });

      marker.on("dragend", () => {
        const ll = marker.getLngLat();
        updatePoint(ll.lat, ll.lng);
      });

      map.on("load", () => {
        if (!cancelled) map.resize();
      });

      mapRef.current = map;
      markerRef.current = marker;

      ro = new ResizeObserver(() => {
        if (!cancelled && mapRef.current) mapRef.current.resize();
      });
      ro.observe(mapContainerRef.current);
    });

    return () => {
      cancelled = true;
      ro?.disconnect();
      markerRef.current?.remove();
      markerRef.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [startLat, startLng]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setPredictions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await olaAutocomplete(q, null);
        setPredictions(res.predictions || []);
      } finally {
        setSearching(false);
      }
    }, 280);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const handleSelectPrediction = async (p: OlaPrediction) => {
    setPredictions([]);
    setSearchQuery(p.description);
    if (Number.isFinite(p.lat) && Number.isFinite(p.lng)) {
      await updatePoint(p.lat as number, p.lng as number, p.description);
      return;
    }
    setResolvingAddress(true);
    try {
      const det = await olaPlaceDetails(p.placeId);
      if (det) {
        await updatePoint(det.lat, det.lng, det.address || p.description);
      }
    } finally {
      setResolvingAddress(false);
    }
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) return;
    setResolvingAddress(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        updatePoint(pos.coords.latitude, pos.coords.longitude);
      },
      () => setResolvingAddress(false),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div className="flex flex-col h-full min-h-[380px] sm:min-h-[430px] rounded-[15px] bg-card text-foreground overflow-hidden">
      {/* Top Bar */}
      <div className="px-3 py-2 border-b border-border flex items-center justify-between gap-2 bg-muted/30">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onCancel}
            className="h-7 px-2 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold inline-flex items-center gap-1 shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="lg:hidden">Back</span>
          </button>
          <p className="text-xs font-extrabold truncate">{title}</p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close map picker"
          className="hidden lg:inline-flex h-6 w-6 rounded-full hover:bg-muted items-center justify-center text-muted-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Search Bar */}
      <div className="p-2 border-b border-border relative bg-background">
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search landmark, area, or city..."
              className="h-8 pl-8 pr-7 text-xs rounded-lg"
            />
            {searching && (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#005445] absolute right-2 top-1/2 -translate-y-1/2" />
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={handleLocateMe}
            title="Use current location"
            className="h-8 w-8 shrink-0 rounded-lg"
          >
            <Crosshair className="h-3.5 w-3.5 text-[#005445]" />
          </Button>
        </div>

        {predictions.length > 0 && (
          <div className="absolute left-2 right-2 top-full mt-1 z-30 bg-popover border border-border rounded-xl shadow-lg max-h-44 overflow-y-auto divide-y">
            {predictions.map((p, idx) => (
              <button
                key={`${p.placeId}-${idx}`}
                type="button"
                onClick={() => handleSelectPrediction(p)}
                className="w-full text-left px-3 py-2 text-xs hover:bg-muted flex items-start gap-2"
              >
                <MapPin className="h-3.5 w-3.5 text-[#005445] shrink-0 mt-0.5" />
                <span className="line-clamp-2">{p.description}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Interactive Map */}
      <div className="relative flex-1 min-h-[240px] bg-muted/30">
        <div ref={mapContainerRef} className="w-full h-full min-h-[240px]" />
        <div className="absolute bottom-2 left-2 right-2 pointer-events-none flex justify-center">
          <span className="px-2.5 py-1 rounded-full bg-black/70 text-white text-[10px] font-medium backdrop-blur-xs">
            Tap map or drag pin to adjust location
          </span>
        </div>
      </div>

      {/* Bottom Confirm Bar */}
      <div className="p-2.5 border-t border-border bg-background flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
            Selected Pin {resolvingAddress ? "· Resolving..." : ""}
          </p>
          <p className="text-xs font-bold truncate">{draftLoc.address}</p>
        </div>
        <Button
          type="button"
          size="sm"
          onClick={() => onConfirm(draftLoc)}
          className="h-8 px-3 rounded-full bg-[#005445] hover:bg-[#004438] text-white text-xs font-bold shrink-0"
        >
          <Check className="h-3.5 w-3.5 mr-1" />
          Confirm
        </Button>
      </div>
    </div>
  );
}
