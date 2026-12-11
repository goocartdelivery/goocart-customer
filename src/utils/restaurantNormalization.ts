import type { Restaurant } from "@/types";

/** The customer API exposes vegOnly; derive the UI's dietary label from it. */
export function normalizeRestaurantData(list: Restaurant[]): Restaurant[] {
  return list.map((restaurant) => ({
    ...restaurant,
    foodType: restaurant.foodType ?? (restaurant.vegOnly ? "veg" : "non-veg"),
  }));
}
