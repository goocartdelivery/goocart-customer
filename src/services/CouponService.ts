import { apiGet } from "@/services/apiClient";
import { CartLineItem, Coupon } from "@/types";

export type CouponValidationResult =
  | { ok: true; coupon: Coupon }
  | { ok: false; reason: "NOT_FOUND" | "MIN_NOT_REACHED" | "ALREADY_APPLIED" | "NOT_APPLICABLE"; message: string };

// Coupons are defined in the database and fetched at runtime. Validation still
// runs client-side for instant feedback, but the authoritative check belongs on
// the server once order creation moves to the backend.
export async function fetchCoupons(): Promise<Coupon[]> {
  const data = await apiGet<{ coupons: Coupon[] }>("/api/v1/catalog/coupons");
  return data.coupons;
}

export function eligibleCouponSubtotal(coupon: Coupon, restaurantId: string | null, items: CartLineItem[]): number {
  if (coupon.service && coupon.service !== "Food") return 0;
  const restaurantTargets = coupon.targetRestaurantIds ?? [];
  if (restaurantTargets.length && (!restaurantId || !restaurantTargets.includes(restaurantId))) return 0;
  const foodTargets = new Set(coupon.targetFoodItemIds ?? []);
  const categoryKeys = new Set(coupon.triggerCategoryKeys ?? []);
  const eligibleItems = items.filter((item) => {
    if (foodTargets.size && foodTargets.has(item.foodItemId)) return true;
    if (categoryKeys.size && item.categoryKey && categoryKeys.has(item.categoryKey)) return true;
    if (!foodTargets.size && !categoryKeys.size) return true;
    return false;
  });
  return eligibleItems.reduce((sum, item) => sum + item.lineTotal, 0);
}

export function validateCoupon(coupons: Coupon[], code: string, restaurantId: string | null, items: CartLineItem[], currentlyApplied?: string): CouponValidationResult {
  const coupon = coupons.find((c) => c.code.toLowerCase() === code.trim().toLowerCase());
  if (!coupon) return { ok: false, reason: "NOT_FOUND", message: "This coupon code doesn't exist." };
  if (coupon.service && coupon.service !== "Food") {
    return { ok: false, reason: "NOT_APPLICABLE", message: `This offer is for ${coupon.service}, not food orders.` };
  }
  if (coupon.type === "FIXED_FARE") {
    return { ok: false, reason: "NOT_APPLICABLE", message: "This offer is for rides, not food orders." };
  }
  if (currentlyApplied && currentlyApplied.toLowerCase() === coupon.code.toLowerCase()) {
    return { ok: false, reason: "ALREADY_APPLIED", message: "This coupon is already applied." };
  }
  const eligibleSubtotal = eligibleCouponSubtotal(coupon, restaurantId, items);
  if (eligibleSubtotal <= 0) {
    const scope = (coupon.targetFoodItemNames ?? []).length ? coupon.targetFoodItemNames.join(", ") : (coupon.targetRestaurantNames ?? []).join(", ");
    return { ok: false, reason: "NOT_APPLICABLE", message: scope ? `This offer is only for ${scope}.` : "This offer does not apply to this cart." };
  }
  if (eligibleSubtotal < coupon.minOrder) {
    return { ok: false, reason: "MIN_NOT_REACHED", message: `Add eligible items worth ₹${Math.ceil(coupon.minOrder - eligibleSubtotal)} more to use this coupon.` };
  }
  return { ok: true, coupon };
}

const STORE_SERVICES = new Set(["Grocery", "Vegetables", "Mart", "Medicine", "Meat"]);

export function validateStoreCoupon(
  coupons: Coupon[],
  code: string,
  items: { productId: string; category?: string | null; lineTotal: number; service?: string }[],
  currentlyApplied?: string | null,
): CouponValidationResult {
  const coupon = coupons.find((c) => c.code.toLowerCase() === code.trim().toLowerCase());
  if (!coupon) return { ok: false, reason: "NOT_FOUND", message: "This coupon code doesn't exist." };
  if (currentlyApplied && currentlyApplied.toLowerCase() === coupon.code.toLowerCase()) {
    return { ok: false, reason: "ALREADY_APPLIED", message: "This coupon is already applied." };
  }
  const service = coupon.service || "Food";
  if (!STORE_SERVICES.has(service)) {
    return { ok: false, reason: "NOT_APPLICABLE", message: "This offer is not for store orders." };
  }
  const productTargets = new Set(coupon.targetProductIds ?? []);
  const categoryKeys = new Set(coupon.triggerCategoryKeys ?? []);
  const eligible = items.filter((item) => {
    if (productTargets.size && productTargets.has(item.productId)) return true;
    if (categoryKeys.size && item.category && categoryKeys.has(item.category)) return true;
    if (!productTargets.size && !categoryKeys.size) return true;
    return false;
  });
  const eligibleSubtotal = eligible.reduce((sum, item) => sum + item.lineTotal, 0);
  if (!eligible.length || eligibleSubtotal <= 0) {
    return { ok: false, reason: "NOT_APPLICABLE", message: "Add an eligible store item to use this offer." };
  }
  if (eligibleSubtotal < coupon.minOrder) {
    return { ok: false, reason: "MIN_NOT_REACHED", message: `Add eligible items worth ₹${Math.ceil(coupon.minOrder - eligibleSubtotal)} more to use this coupon.` };
  }
  return { ok: true, coupon };
}
