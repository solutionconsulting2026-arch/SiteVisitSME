import imageCompression from 'browser-image-compression';
import exifr from 'exifr';
import type { GeoStamp } from '../types/sv';

export interface ProcessedPhotoResult {
  originalBlob: Blob;
  watermarkedBlob: Blob;
  takenAt: string;
  exifGeo?: GeoStamp;
  olderThan24h: boolean;
}

/**
 * Reads EXIF capture date and GPS coordinates before compressing the photo
 * (max 1600 px, JPEG quality 0.75, EXIF stripped in compressed output).
 */
export async function processCapturedPhoto(
  file: File,
  meta: {
    appRef: string;
    rmId: string;
    checkInAt?: string;
    fallbackGeo?: GeoStamp;
  }
): Promise<ProcessedPhotoResult> {
  let takenAt = new Date().toISOString();
  let exifGeo: GeoStamp | undefined = meta.fallbackGeo;

  try {
    const parsed = await exifr.parse(file, {
      pick: ['DateTimeOriginal', 'CreateDate', 'latitude', 'longitude'],
    });
    if (parsed?.DateTimeOriginal instanceof Date) {
      takenAt = parsed.DateTimeOriginal.toISOString();
    } else if (parsed?.CreateDate instanceof Date) {
      takenAt = parsed.CreateDate.toISOString();
    }
    if (typeof parsed?.latitude === 'number' && typeof parsed?.longitude === 'number') {
      exifGeo = {
        at: takenAt,
        lat: Number(parsed.latitude.toFixed(6)),
        lng: Number(parsed.longitude.toFixed(6)),
        denied: false,
      };
    }
  } catch {
    // Non-JPEG / SVG / stripped EXIF fallback uses current timestamp
  }

  const checkInMs = meta.checkInAt ? new Date(meta.checkInAt).getTime() : Date.now();
  const takenMs = new Date(takenAt).getTime();
  const olderThan24h = checkInMs - takenMs > 24 * 60 * 60 * 1000;

  let originalBlob: Blob = file;
  try {
    if (file.type !== 'image/svg+xml') {
      originalBlob = await imageCompression(file, {
        maxWidthOrHeight: 1600,
        initialQuality: 0.75,
        fileType: 'image/jpeg',
        useWebWorker: false,
      });
    }
  } catch {
    originalBlob = file;
  }

  const gpsText =
    exifGeo?.lat !== undefined && exifGeo?.lng !== undefined
      ? `${exifGeo.lat.toFixed(4)}, ${exifGeo.lng.toFixed(4)}`
      : 'GPS N/A';
  const stampText = `${meta.appRef} | ${new Date(takenAt).toLocaleString('en-GB')} | ${gpsText} | RM ${meta.rmId}`;

  const watermarkedBlob = await burnWatermark(originalBlob, stampText);

  return {
    originalBlob,
    watermarkedBlob,
    takenAt,
    exifGeo,
    olderThan24h,
  };
}

export async function burnWatermark(blob: Blob, watermarkText: string): Promise<Blob> {
  if (typeof document === 'undefined') return blob;
  try {
    const dataUrl = await blobToDataUrl(blob);
    const img = await loadImage(dataUrl);
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.width || 800, img.height || 600));
    const w = Math.max(320, Math.round((img.width || 800) * scale));
    const h = Math.max(240, Math.round((img.height || 600) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return blob;

    ctx.drawImage(img, 0, 0, w, h);

    const barH = Math.max(28, Math.round(h * 0.055));
    ctx.fillStyle = 'rgba(28, 29, 36, 0.78)';
    ctx.fillRect(0, h - barH, w, barH);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `600 ${Math.max(12, Math.round(barH * 0.48))}px Inter, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.fillText(watermarkText, 12, h - barH / 2, w - 24);

    return await new Promise<Blob>((resolve) => {
      canvas.toBlob((out) => resolve(out || blob), 'image/jpeg', 0.78);
    });
  } catch {
    return blob;
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

export async function downscaleForPdf(blob: Blob, maxWidth = 1000): Promise<string> {
  const dataUrl = await blobToDataUrl(blob);
  if (typeof document === 'undefined') return dataUrl;
  try {
    const img = await loadImage(dataUrl);
    const scale = Math.min(1, maxWidth / Math.max(img.width || maxWidth, img.height || maxWidth));
    const w = Math.max(200, Math.round((img.width || maxWidth) * scale));
    const h = Math.max(150, Math.round((img.height || 750) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.72);
  } catch {
    return dataUrl;
  }
}
