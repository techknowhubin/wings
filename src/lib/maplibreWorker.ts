import * as maplibregl from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";

let configured = false;

/**
 * Points MapLibre GL JS to the Vite-bundled worker asset URL so production
 * builds (Nginx/Docker) never fail to resolve `./maplibre-gl-worker.mjs`.
 */
export function ensureMapLibreWorker(): void {
  if (configured) return;
  configured = true;
  try {
    if (typeof maplibregl.setWorkerUrl === "function" && maplibreWorkerUrl) {
      maplibregl.setWorkerUrl(maplibreWorkerUrl);
    }
  } catch {
    // ignore
  }
}

ensureMapLibreWorker();
