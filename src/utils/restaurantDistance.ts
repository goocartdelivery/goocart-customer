import { distanceKm as haversineDistanceKm } from "@/constants/serviceArea";
import type { Restaurant } from "@/types";

type CustomerLocation = { latitude?: number | null; longitude?: number | null } | null | undefined;

function coordinate(value: unknown, min: number, max: number): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : null;
}

/**
 * Calculate the distance from the customer's selected pin to the restaurant.
 * The API's distance is only used when one of the two coordinate pairs is
 * unavailable; this prevents a branch/tenant distance from being shown as the
 * restaurant distance in the customer UI.
 */
export function restaurantDistanceKm(restaurant: Restaurant, customer: CustomerLocation): number | null {
  const customerLatitude = coordinate(customer?.latitude, -90, 90);
  const customerLongitude = coordinate(customer?.longitude, -180, 180);
  const restaurantLatitude = coordinate(restaurant.latitude, -90, 90);
  const restaurantLongitude = coordinate(restaurant.longitude, -180, 180);

  if (customerLatitude != null && customerLongitude != null && restaurantLatitude != null && restaurantLongitude != null) {
    return haversineDistanceKm(
      { latitude: customerLatitude, longitude: customerLongitude },
      { latitude: restaurantLatitude, longitude: restaurantLongitude },
    );
  }

  const serverDistance = Number(restaurant.distanceKm);
  return Number.isFinite(serverDistance) && serverDistance >= 0 ? serverDistance : null;
}
