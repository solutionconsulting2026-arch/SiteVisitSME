import type { GeoStamp } from '../types/sv';

export interface LatLng {
  lat: number;
  lng: number;
}

/**
 * Haversine distance in metres between two GPS coordinates.
 */
export function gpsDistance(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);

  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return Math.round(2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

export function isWithin(a: LatLng, b: LatLng, metres = 500): boolean {
  return gpsDistance(a, b) <= metres;
}

export async function captureCurrentGeo(): Promise<GeoStamp> {
  const at = new Date().toISOString();
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return { at, denied: true };
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          at,
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracyM: Math.round(pos.coords.accuracy),
          denied: false,
        });
      },
      () => {
        resolve({ at, denied: true });
      },
      { enableHighAccuracy: true, timeout: 4500, maximumAge: 30000 }
    );
  });
}
