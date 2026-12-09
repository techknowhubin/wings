import { useEffect, useState } from "react";

const processedCache = new Map<string, string>();

/**
 * Flood-fills near-white background pixels connected to the image edges
 * on an offscreen canvas and returns a transparent PNG data URL.
 */
function stripWhiteBackgroundOnCanvas(img: HTMLImageElement, maxWidth = 560): string | null {
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  if (!naturalW || !naturalH) return null;

  const scale = naturalW > maxWidth ? maxWidth / naturalW : 1;
  const w = Math.max(1, Math.round(naturalW * scale));
  const h = Math.max(1, Math.round(naturalH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(img, 0, 0, w, h);

  let imageData: ImageData;
  try {
    imageData = ctx.getImageData(0, 0, w, h);
  } catch {
    // Tainted canvas (external URL without CORS)
    return null;
  }

  const data = imageData.data;

  // Quick check: if top-left corner is already transparent, no conversion needed
  if (data[3] < 20) {
    return null;
  }

  // Check if corners are light/white-ish; if not, keep image as-is
  const isNearWhite = (idx: number) => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const a = data[idx + 3];
    if (a < 20) return true;
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    return minC >= 226 && maxC - minC <= 24;
  };

  if (
    !isNearWhite(0) &&
    !isNearWhite((w - 1) * 4) &&
    !isNearWhite((h - 1) * w * 4) &&
    !isNearWhite((h * w - 1) * 4)
  ) {
    return null;
  }

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const enqueue = (x: number, y: number) => {
    const p = y * w + x;
    if (!visited[p]) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    enqueue(0, y);
    enqueue(w - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const idx = p * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);

    if (minC >= 226 && maxC - minC <= 24) {
      if (minC >= 245) {
        data[idx + 3] = 0;
      } else {
        const alpha = Math.max(0, Math.min(255, Math.round((245 - minC) * (255 / 19))));
        data[idx + 3] = Math.min(data[idx + 3], alpha);
      }

      const cx = p % w;
      const cy = (p - cx) / w;
      if (cx + 1 < w) enqueue(cx + 1, cy);
      if (cx - 1 >= 0) enqueue(cx - 1, cy);
      if (cy + 1 < h) enqueue(cx, cy + 1);
      if (cy - 1 >= 0) enqueue(cx, cy - 1);
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL("image/png");
}

/**
 * Converts an uploaded JPG/PNG car image File into a transparent PNG File
 * before uploading to storage.
 */
export async function convertCarFileToTransparentPng(file: File): Promise<File> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const dataUrl = stripWhiteBackgroundOnCanvas(img, 720);
        URL.revokeObjectURL(objectUrl);
        if (!dataUrl) {
          resolve(file);
          return;
        }
        fetch(dataUrl)
          .then((r) => r.blob())
          .then((blob) => {
            const baseName = file.name.replace(/\.[^.]+$/, "");
            resolve(new File([blob], `${baseName}.png`, { type: "image/png" }));
          })
          .catch(() => resolve(file));
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

/**
 * React hook that ensures any car image URL (including .jpg uploads from Admin)
 * is converted client-side into a transparent PNG data URL for clean display.
 */
export function useTransparentCarSrc(src: string): { resolvedSrc: string; hadCorsFallback: boolean } {
  const [resolvedSrc, setResolvedSrc] = useState<string>(() => processedCache.get(src) || src);
  const [hadCorsFallback, setHadCorsFallback] = useState(false);

  useEffect(() => {
    if (!src) return;
    const cached = processedCache.get(src);
    if (cached) {
      setResolvedSrc(cached);
      setHadCorsFallback(false);
      return;
    }

    setResolvedSrc(src);
    setHadCorsFallback(false);

    // Already a PNG (data URL or .png asset) — no JPG-to-PNG conversion needed
    if (src.startsWith("data:image/png") || /\.png(\?|#|$)/i.test(src)) {
      return;
    }

    let active = true;
    const img = new Image();
    if (/^https?:\/\//i.test(src) && !src.startsWith(window.location.origin)) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => {
      if (!active) return;
      const converted = stripWhiteBackgroundOnCanvas(img, 560);
      if (converted && converted.length > 100) {
        processedCache.set(src, converted);
        setResolvedSrc(converted);
        setHadCorsFallback(false);
      } else {
        setResolvedSrc(src);
      }
    };
    img.onerror = () => {
      if (!active) return;
      setResolvedSrc(src);
      setHadCorsFallback(true);
    };
    img.src = src;

    return () => {
      active = false;
    };
  }, [src]);

  return { resolvedSrc, hadCorsFallback };
}
