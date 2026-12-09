import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Navigation, Maximize2 } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { getOlaMapsRenderConfig } from "@/lib/olaMaps";

const DUMMY_DRIVERS = [
  { id: 1, name: "Raju Driver", type: "Sedan", status: "Online", lat: 17.385, lng: 78.4867 },
  { id: 2, name: "Venkat Sai", type: "SUV", status: "On Trip", lat: 17.412, lng: 78.441 },
  { id: 3, name: "Arif Khan", type: "Hatchback", status: "Offline", lat: 17.44, lng: 78.3489 },
];

export default function HubMap() {
  const { profile } = useAuth();
  const mapRef = useRef<HTMLDivElement>(null);
  const olaMapRef = useRef<maplibregl.Map | null>(null);
  const markers = useRef<maplibregl.Marker[]>([]);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!mapRef.current || olaMapRef.current) return;

    getOlaMapsRenderConfig().then(({ apiKey, styleUrl }) => {
      if (cancelled || !mapRef.current || !apiKey || !styleUrl) return;
      const map = new maplibregl.Map({
        container: mapRef.current,
        style: styleUrl,
        center: [78.4867, 17.385],
        zoom: 11,
        transformRequest: (url) => {
          if (url.includes("api.olamaps.io") && !url.includes("api_key=")) {
            const sep = url.includes("?") ? "&" : "?";
            return { url: `${url}${sep}api_key=${encodeURIComponent(apiKey)}` };
          }
          return { url };
        },
      });
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

      map.on("load", () => {
        if (cancelled) return;
        DUMMY_DRIVERS.forEach((driver) => {
          const popup = new maplibregl.Popup({ offset: 16 }).setHTML(`
            <div style="font-family: inherit; min-width: 150px; color: #111;">
              <h3 style="font-weight: 600; margin: 0 0 5px 0;">${driver.name}</h3>
              <p style="margin: 0; color: #666; font-size: 13px;">${driver.type}</p>
              <div style="margin-top: 5px; font-weight: bold; color: ${
                driver.status === "Online"
                  ? "#10b981"
                  : driver.status === "On Trip"
                  ? "#f59e0b"
                  : "#6b7280"
              }">
                ● ${driver.status}
              </div>
            </div>
          `);
          const marker = new maplibregl.Marker({ color: "#005445" })
            .setLngLat([driver.lng, driver.lat])
            .setPopup(popup)
            .addTo(map);
          markers.current.push(marker);
        });
      });

      olaMapRef.current = map;
    });

    return () => {
      cancelled = true;
      markers.current.forEach((m) => m.remove());
      markers.current = [];
      olaMapRef.current?.remove();
      olaMapRef.current = null;
    };
  }, []);

  return (
    <div className="space-y-6 flex flex-col h-[calc(100vh-6rem)]">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Live Driver Tracking</h2>
        <p className="text-muted-foreground">Real-time driver locations in {profile?.assigned_state}.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 flex-1 min-h-0">
        <Card className="md:col-span-1 flex flex-col overflow-hidden">
          <CardHeader className="bg-gray-50 dark:bg-gray-900/50 border-b">
            <CardTitle className="text-sm font-semibold flex items-center">
              <Navigation className="w-4 h-4 mr-2" /> Active Drivers
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 overflow-y-auto p-0">
            <div className="divide-y">
              {DUMMY_DRIVERS.map((driver) => (
                <div
                  key={driver.id}
                  className="p-4 hover:bg-gray-50 dark:hover:bg-gray-900/50 cursor-pointer transition-colors"
                  onClick={() => olaMapRef.current?.flyTo({ center: [driver.lng, driver.lat], zoom: 14 })}
                >
                  <div className="flex justify-between items-start mb-1">
                    <span className="font-medium text-sm">{driver.name}</span>
                    <Badge
                      variant={
                        driver.status === "Online"
                          ? "default"
                          : driver.status === "On Trip"
                          ? "outline"
                          : "secondary"
                      }
                      className={driver.status === "On Trip" ? "border-amber-500 text-amber-600" : ""}
                    >
                      {driver.status}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground">{driver.type}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <div className="md:col-span-3 rounded-xl overflow-hidden border shadow-sm relative h-[400px] md:h-full">
          <div ref={mapRef} className="absolute inset-0" />
          <button
            type="button"
            onClick={() => setFullscreenOpen(true)}
            title="Full-screen map view"
            aria-label="Full-screen map view"
            className="absolute top-2.5 left-2.5 z-10 h-8 w-8 rounded-lg bg-background/90 backdrop-blur-xs border border-border shadow-md flex items-center justify-center text-foreground hover:bg-background transition-colors"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <Dialog open={fullscreenOpen} onOpenChange={setFullscreenOpen}>
        <DialogContent className="w-[90vw] max-w-[90vw] h-[85vh] p-4 flex flex-col">
          <h3 className="text-sm font-bold mb-2">Live Driver Tracking — Full View</h3>
          <div className="flex-1 rounded-xl border bg-muted/20 p-3 grid grid-cols-1 sm:grid-cols-3 gap-2 content-start">
            {DUMMY_DRIVERS.map((d) => (
              <div key={d.id} className="rounded-lg border bg-card p-3 text-xs">
                <p className="font-bold">{d.name}</p>
                <p className="text-muted-foreground">{d.type} · {d.status}</p>
                <p className="font-mono text-[10px] mt-1">{d.lat}, {d.lng}</p>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
