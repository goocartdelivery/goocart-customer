/**
 * Goocart service footprint for Jangareddygudem.
 * Center = APSRTC Bus Stand (478W+Q6J), West Godavari, Andhra Pradesh.
 * Services (food, grocery, rides, parcels, etc.) are only available inside
 * this circle — home UI and map pickers enforce it client-side.
 */
export const SERVICE_AREA_CENTER = {
  latitude: 17.117022,
  longitude: 81.295422,
} as const;

/** GooCart main store pin used as the default map center for new picks. */
export const GOOCART_MAIN_STORE_LOCATION = {
  latitude: 17.121336,
  longitude: 81.288294,
  name: "Goocart Main Store",
} as const;

/** Max radius from the bus stand where Goocart operates. */
export const SERVICE_AREA_RADIUS_KM = 20;
export const SERVICE_AREA_RADIUS_M = SERVICE_AREA_RADIUS_KM * 1000;

/** Map viewport that roughly frames the 20 km circle with a little padding. */
export const SERVICE_AREA_DELTA = {
  // ~20 km ≈ 0.18° lat; pad so the full circle fits on screen.
  latitudeDelta: 0.45,
  longitudeDelta: 0.45,
} as const;

/** Quick-search chips near Jangareddygudem (not pan-India metros). */
export const SERVICE_AREA_POPULAR_PLACES = [
  "Jangareddygudem Bus Stand",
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

  // Latitude/longitude interpolation is not a geodesic, so projecting to
  // exactly the nominal radius can still leave the point a few millimeters
  // outside when checked with the haversine distance above. Keep a small
  // inward margin and binary-search the interpolation to guarantee the
  // result passes isInsideServiceArea().
  const targetDistanceKm = Math.max(0, SERVICE_AREA_RADIUS_KM - 0.05);
  let low = 0;
  let high = 1;
  for (let i = 0; i < 32; i += 1) {
    const ratio = (low + high) / 2;
    const candidate = {
      latitude: SERVICE_AREA_CENTER.latitude + (point.latitude - SERVICE_AREA_CENTER.latitude) * ratio,
      longitude: SERVICE_AREA_CENTER.longitude + (point.longitude - SERVICE_AREA_CENTER.longitude) * ratio,
    };
    if (distanceKm(SERVICE_AREA_CENTER, candidate) <= targetDistanceKm) low = ratio;
    else high = ratio;
  }

  return {
    latitude: SERVICE_AREA_CENTER.latitude + (point.latitude - SERVICE_AREA_CENTER.latitude) * low,
    longitude: SERVICE_AREA_CENTER.longitude + (point.longitude - SERVICE_AREA_CENTER.longitude) * low,
  };
}
