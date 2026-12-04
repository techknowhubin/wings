/**
 * Lightweight client-side Canvas image compressor.
 * Resizes oversized images to the target max dimensions and encodes as WebP
 * (or JPEG fallback) so card thumbnails and gallery images load fast.
 */

export interface CompressOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  /** Optional target byte ceiling; iteratively lowers quality if exceeded. */
  maxBytes?: number;
}

const FOLDER_PRESETS: Array<{ match: RegExp; opts: CompressOptions }> = [
  { match: /^profiles/i, opts: { maxWidth: 480, maxHeight: 480, quality: 0.82 } },
  { match: /cities|city/i, opts: { maxWidth: 480, maxHeight: 480, quality: 0.72, maxBytes: 60 * 1024 } },
  { match: /exclusive-features|feed|carousel/i, opts: { maxWidth: 960, maxHeight: 1280, quality: 0.72 } },
  { match: /card|thumb/i, opts: { maxWidth: 900, maxHeight: 900, quality: 0.8 } },
  { match: /listing|gallery|blog/i, opts: { maxWidth: 1600, maxHeight: 1600, quality: 0.82 } },
];

export function getPresetForFolder(folder: string): CompressOptions {
  const found = FOLDER_PRESETS.find((p) => p.match.test(folder));
  return found ? found.opts : { maxWidth: 1600, maxHeight: 1600, quality: 0.82 };
}

export async function compressImageFile(
  file: File,
  options: CompressOptions = {}
): Promise<File> {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  // Never alter animated GIFs or vector SVGs
  if (ext === "gif" || ext === "svg" || file.type === "image/gif" || file.type === "image/svg+xml") {
    return file;
  }

  const maxWidth = options.maxWidth ?? 1600;
  const maxHeight = options.maxHeight ?? 1600;
  const quality = options.quality ?? 0.82;

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        URL.revokeObjectURL(url);
        resolve(image);
      };
      image.onerror = (err) => {
        URL.revokeObjectURL(url);
        reject(err);
      };
      image.src = url;
    });

    let { width, height } = img;
    if (width <= 0 || height <= 0) return file;

    const ratio = Math.min(1, maxWidth / width, maxHeight / height);
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    ctx.drawImage(img, 0, 0, width, height);

    const targetMime = "image/webp";
    const maxBytes = options.maxBytes;
    const encodeAt = (q: number) =>
      new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), targetMime, q)
      );

    let blob = await encodeAt(quality);
    if (blob && maxBytes && blob.size > maxBytes) {
      for (const fallbackQ of [0.58, 0.45, 0.35]) {
        const nextBlob = await encodeAt(Math.min(quality, fallbackQ));
        if (nextBlob) {
          blob = nextBlob;
          if (blob.size <= maxBytes) break;
        }
      }
    }

    if (!blob || blob.size >= file.size) {
      return file;
    }

    const baseName = file.name.replace(/\.[^.]+$/, "");
    return new File([blob], `${baseName}.webp`, {
      type: targetMime,
      lastModified: Date.now(),
    });
  } catch {
    return file;
  }
}
