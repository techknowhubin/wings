import { useEffect, useRef, useState } from "react";
import { Maximize2 } from "lucide-react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { ensureMapLibreWorker } from "@/lib/maplibreWorker";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { getOlaMapsRenderConfig } from "@/lib/olaMaps";

export interface CircuitMapPoint {
  label: string;
  sublabel?: string;
  lat: number;
  lng: number;
  kind: "pickup" | "stop" | "drop";
  sequence?: number;
}

interface CabCircuitMapProps {
  points: CircuitMapPoint[];
  routeCoordinates?: [number, number][];
  heightClass?: string;
  isFullscreenView?: boolean;
}

export default function CabCircuitMap({
  points,
  routeCoordinates,
  heightClass = "h-[280px] sm:h-[320px]",
  isFullscreenView = false,
}: CabCircuitMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let ro: ResizeObserver | null = null;
    if (!containerRef.current || mapRef.current) return;

    getOlaMapsRenderConfig().then(({ apiKey, bearerToken, styleUrl }) => {
      if (cancelled || !containerRef.current) return;
      ensureMapLibreWorker();
      if ((!apiKey && !bearerToken) || !styleUrl) {
        setMapError("Ola Maps API key not configured. Configure it in Admin → Cab Studio (and redeploy ola-maps function if using OAuth).");
        return;
      }

      const map = new maplibregl.Map({
        container: containerRef.current,
        style: styleUrl,
        center: [77.5946, 12.9716],
        zoom: 8,
        scrollZoom: false,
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

      map.on("error", (e) => {
        console.warn("[CabCircuitMap] MapLibre error:", e?.error || e);
      });

      map.on("load", () => {
        if (cancelled) return;
        if (!map.getSource("circuit-route")) {
          map.addSource("circuit-route", {
            type: "geojson",
            data: {
              type: "Feature",
              properties: {},
              geometry: { type: "LineString", coordinates: [] },
            },
          });
          map.addLayer({
            id: "circuit-route-line",
            type: "line",
            source: "circuit-route",
            layout: { "line-join": "round", "line-cap": "round" },
            paint: {
              "line-color": "#005445",
              "line-width": 3.5,
              "line-dasharray": [2, 2],
              "line-opacity": 0.9,
            },
          });
        }
        map.resize();
        setMapReady(true);
      });

      mapRef.current = map;

      ro = new ResizeObserver(() => {
        if (!cancelled && mapRef.current) {
          mapRef.current.resize();
        }
      });
      ro.observe(containerRef.current);
    });

    return () => {
      cancelled = true;
      ro?.disconnect();
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      setMapReady(false);
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    const validPoints = points.filter(
      (p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && (p.lat !== 0 || p.lng !== 0)
    );
    if (validPoints.length === 0) return;

    const pointCoords: [number, number][] = validPoints.map((p) => [p.lng, p.lat]);
    const routeCoords: [number, number][] =
      routeCoordinates && routeCoordinates.length > 1 ? routeCoordinates : pointCoords;

    const src = map.getSource("circuit-route") as maplibregl.GeoJSONSource | undefined;
    if (src) {
      src.setData({
        type: "Feature",
        properties: {},
        geometry: { type: "LineString", coordinates: routeCoords },
      });
    }

    validPoints.forEach((p, idx) => {
      const badgeText =
        p.kind === "pickup"
          ? "S"
          : p.kind === "drop"
          ? "E"
          : String(p.sequence ?? idx);

      const bg = p.kind === "drop" ? "#1f2937" : "#005445";
      const border = p.kind === "stop" ? "#ffffff" : "#E5F76D";

      const el = document.createElement("div");
      el.style.cssText = `width:26px;height:26px;border-radius:9999px;background:${bg};color:#E5F76D;border:2px solid ${border};font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.35);cursor:pointer;`;
      el.textContent = badgeText;

      const popupHtml = `<div style="font-family:sans-serif;font-size:12px;line-height:1.4;color:#111;">
        <strong>${badgeText}. ${p.label}</strong>
        ${p.sublabel ? `<div style="color:#555;font-size:11px;">${p.sublabel}</div>` : ""}
        <div style="color:#777;font-size:10px;font-family:monospace;margin-top:2px;">${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}</div>
      </div>`;

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([p.lng, p.lat])
        .setPopup(new maplibregl.Popup({ offset: 14 }).setHTML(popupHtml))
        .addTo(map);
      markersRef.current.push(marker);
    });

    if (pointCoords.length === 1) {
      map.flyTo({ center: pointCoords[0], zoom: 11 });
    } else {
      const bounds = new maplibregl.LngLatBounds(pointCoords[0], pointCoords[0]);
      routeCoords.forEach((c) => bounds.extend(c));
      map.fitBounds(bounds, { padding: 40, maxZoom: 12 });
    }
  }, [points, routeCoordinates, mapReady]);

  return (
    <>
      <div className="relative rounded-2xl overflow-hidden border border-border bg-muted/30">
        {mapError ? (
          <div className={`w-full ${heightClass} flex items-center justify-center p-4 text-center text-xs text-muted-foreground`}>
            {mapError}
          </div>
        ) : (
          <div className="relative">
            <div ref={containerRef} className={`w-full ${heightClass}`} />
            {!isFullscreenView && (
              <button
                type="button"
                onClick={() => setFullscreenOpen(true)}
                title="Full-screen map view"
                aria-label="Full-screen map view"
                className="absolute top-2.5 left-2.5 z-10 h-8 w-8 rounded-lg bg-background/90 backdrop-blur-xs border border-border shadow-md flex items-center justify-center text-foreground hover:bg-background transition-colors"
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-background/95 border-t border-border text-[10.5px] text-muted-foreground">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="inline-flex items-center gap-1 font-semibold text-foreground">
              <span className="h-4 w-4 rounded-full bg-[#005445] text-[#E5F76D] text-[9px] font-extrabold inline-flex items-center justify-center">
                S
              </span>
              Start (Pickup)
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-foreground">
              <span className="h-4 w-4 rounded-full bg-[#005445] text-[#E5F76D] border border-white text-[9px] font-extrabold inline-flex items-center justify-center">
                1..N
              </span>
              Circuit Stops
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-foreground">
              <span className="h-4 w-4 rounded-full bg-gray-800 text-[#E5F76D] text-[9px] font-extrabold inline-flex items-center justify-center">
                E
              </span>
              End (Return)
            </span>
          </div>
          <span>Click any numbered circle for coordinates</span>
        </div>
      </div>

      {!isFullscreenView && (
        <Dialog open={fullscreenOpen} onOpenChange={setFullscreenOpen}>
          <DialogContent className="w-[90vw] max-w-[90vw] h-[85vh] p-3 flex flex-col">
            <div className="flex-1 min-h-0">
              <CabCircuitMap
                points={points}
                routeCoordinates={routeCoordinates}
                heightClass="h-[calc(85vh-68px)]"
                isFullscreenView
              />
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
