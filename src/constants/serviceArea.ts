/** Local ops footprint for Bike Taxi / Parcel pickup & drop maps. */
export const SERVICE_AREA_CENTER = {
  latitude: 17.4362,
  longitude: 81.2661,
} as const;

/** Max road-radius from Jangareddygudem (West Godavari, AP). */
export const SERVICE_AREA_RADIUS_KM = 40;
export const SERVICE_AREA_RADIUS_M = SERVICE_AREA_RADIUS_KM * 1000;

/** Map viewport that roughly frames the 40 km circle with a little padding. */
export const SERVICE_AREA_DELTA = {
  // ~40 km radius ≈ 0.36° lat; pad so the full circle fits on screen.
  latitudeDelta: 0.85,
  longitudeDelta: 0.85,
} as const;

/** Quick-search chips near Jangareddygudem (not pan-India metros). */
export const SERVICE_AREA_POPULAR_PLACES = [
  "Jangareddygudem",
  "Tadepalligudem",
  "Kovvur",
  "Nidadavole",
  "Gopalapuram",
  "Chintalapudi",
  "Buttayagudem",
  "Koyyalagudem",
] as const;

const EARTH_RADIUS_KM = 6371;

export function distanceKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function isInsideServiceArea(point: { latitude: number; longitude: number }): boolean {
  return distanceKm(SERVICE_AREA_CENTER, point) <= SERVICE_AREA_RADIUS_KM;
}

/** True when coords are known and outside the service circle. Unknown coords → false. */
export function isOutsideServiceArea(point: {
  latitude: number | null | undefined;
  longitude: number | null | undefined;
}): boolean {
  const { latitude, longitude } = point;
  if (latitude == null || longitude == null) return false;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false;
  return !isInsideServiceArea({ latitude, longitude });
}

/** Project a point onto the service-area circle if it lies outside. */
export function clampToServiceArea(point: {
  latitude: number;
  longitude: number;
}): { latitude: number; longitude: number } {
  const d = distanceKm(SERVICE_AREA_CENTER, point);
  if (d <= SERVICE_AREA_RADIUS_KM || d === 0) return point;
  const ratio = SERVICE_AREA_RADIUS_KM / d;
  return {
    latitude:
      SERVICE_AREA_CENTER.latitude + (point.latitude - SERVICE_AREA_CENTER.latitude) * ratio,
    longitude:
      SERVICE_AREA_CENTER.longitude + (point.longitude - SERVICE_AREA_CENTER.longitude) * ratio,
  };
}
