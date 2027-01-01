import { apiDelete, apiGet, apiGetWithHeaders, apiPost, apiPostWithHeaders } from "@/services/apiClient";
import { resolveServiceBranch, serviceBranchHeaders, type ServiceabilityLocation } from "@/services/ServiceabilityService";
import { openRazorpayCheckout } from "@/services/RazorpayPaymentService";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getCatalogCache, setCatalogCache } from "@/services/SmartStorageService";

const ROOT = "/api/v1/fresh365";
const PENDING_SUBSCRIPTION_KEY = "goocart.fresh365.pendingSubscriptionId";
const ENROLLMENT_KEY_PREFIX = "goocart.fresh365.enrollment.v1:";

/** Keep a pending checkout resumable when the payment sheet or screen remounts. */
export async function savePendingFresh365Subscription(id: string) {
  if (id.trim()) await AsyncStorage.setItem(PENDING_SUBSCRIPTION_KEY, id);
}

export async function getPendingFresh365Subscription() {
  return AsyncStorage.getItem(PENDING_SUBSCRIPTION_KEY);
}

export async function clearPendingFresh365Subscription() {
  await AsyncStorage.removeItem(PENDING_SUBSCRIPTION_KEY);
}

/** Reuse one Backend idempotency key for an enrollment attempt across
 * retries, screen remounts and process restarts. It is scoped by account and
 * plan so changing plans starts a deliberate new attempt. */
export async function getFresh365EnrollmentKey(userId: string, planVersionId: string) {
  const storageKey = `${ENROLLMENT_KEY_PREFIX}${userId}:${planVersionId}`;
  const existing = await AsyncStorage.getItem(storageKey);
  if (existing?.trim()) return existing;
  const key = `fresh365:${userId}:${planVersionId}:${Date.now()}:${Math.random().toString(36).slice(2)}`;
  await AsyncStorage.setItem(storageKey, key);
  return key;
}

export async function clearFresh365EnrollmentKey(userId: string, planVersionId: string) {
  await AsyncStorage.removeItem(`${ENROLLMENT_KEY_PREFIX}${userId}:${planVersionId}`);
}

export type Fresh365Plan = {
  _id: string;
  code: string;
  package: string;
  tier: string;
  memberLimit: number;
  pricePaise: number;
  validityDays: number;
  version: number;
  benefits?: {
    dietary?: string;
    entitlements?: {
      mainVegetable?: { grams?: number; incrementGrams?: number; maxVarieties?: number };
      dailyFixed?: { name: string; quantitiesGrams?: number }[];
      weeklyFixed?: { name: string; quantitiesGrams?: number }[];
      complimentary?: { name: string; quantity?: number; unit?: string }[];
      selectionCutoffTime?: string;
      [key: string]: unknown;
    };
  };
};

export type Fresh365Subscription = {
  _id: string;
  tenantId: string;
  branchId: string;
  planVersionId: string;
  planSnapshot: Fresh365Plan;
  status: "PENDING_PAYMENT" | "ACTIVE" | "PAUSED" | "EXPIRED" | "CANCELLED" | "REFUNDED" | string;
  startsAt?: string | null;
  endsAt?: string | null;
  deliveryAddress?: Record<string, unknown>;
  quoteSnapshot?: { amountPaise?: number; originalAmountPaise?: number; discountPaise?: number; couponCode?: string | null; currency?: string };
};

export type Fresh365Product = {
  _id: string;
  name: string;
  description?: string;
  imageUrl?: string | null;
  price: number;
  unit?: string;
  stock: number;
  entitlementGrams?: number | null;
};

export type Fresh365Calendar = {
  subscription: Fresh365Subscription;
  selections: { _id: string; deliveryDate: string; items: { productId: string; quantityGrams: number }[]; status: string; isDefault?: boolean }[];
  deliveries: {
    _id: string;
    deliveryDate: string;
    status: string;
    slotKey?: string | null;
    items?: { name?: string; quantityGrams?: number }[];
    packedItems?: { name?: string; quantityGrams?: number }[];
    partnerId?: string | null;
    estimatedArrivalAt?: string | null;
    customerOtpExpiresAt?: string | null;
  }[];
};

export type Fresh365Member = {
  _id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  status?: string;
};

export type Fresh365Payment = {
  _id: string;
  amountPaise?: number;
  currency?: string;
  status?: string;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  refundId?: string | null;
  capturedAt?: string | null;
  verifiedAt?: string | null;
  createdAt?: string;
  expiresAt?: string | null;
};

export type Fresh365DeliverySlot = {
  key: string;
  name?: string;
  startTime?: string;
  endTime?: string;
  capacity: number;
  booked?: number;
  remaining?: number;
  active?: boolean;
};

export type Fresh365LocationAddress = ServiceabilityLocation & { label: string; address: string; city: string; region: string; state?: string };

export function asFresh365Address(location: Fresh365LocationAddress): Record<string, unknown> {
  return {
    label: location.label,
    address: location.address,
    city: location.city,
    state: location.state ?? location.region,
    pincode: location.pincode ?? "",
    latitude: location.latitude,
    longitude: location.longitude,
  };
}

export async function fresh365Context(location: ServiceabilityLocation) {
  const resolved = await resolveServiceBranch("FRESH365", location);
  const headers = await serviceBranchHeaders("FRESH365", location);
  return { resolved, headers };
}

export async function getFresh365Plans(location: ServiceabilityLocation): Promise<Fresh365Plan[]> {
  const scope = `${location.latitude}|${location.longitude}|${location.pincode ?? ""}`;
  const cached = await getCatalogCache<Fresh365Plan[]>("fresh365:plans", scope);
  try {
    const { headers } = await fresh365Context(location);
    const data = await apiGetWithHeaders<{ plans: Fresh365Plan[] }>(`${ROOT}/plans`, undefined, headers);
    const plans = data.plans ?? [];
    void setCatalogCache("fresh365:plans", "fresh365", scope, plans);
    return plans;
  } catch (error) {
    if (cached) return cached;
    throw error;
  }
}

export async function checkFresh365Eligibility(location: ServiceabilityLocation, address: Record<string, unknown>) {
  const { resolved, headers } = await fresh365Context(location);
  const data = await apiPostWithHeaders<{ eligible: boolean; tenantId: string; branchId: string; distanceKm: number | null }>(`${ROOT}/eligibility`, {
    address,
    branchId: resolved.branch?.branchId,
  }, headers);
  return data;
}

export type Fresh365Quote = {
  tenantId: string;
  branchId: string;
  planVersionId: string;
  amountPaise: number;
  originalAmountPaise?: number;
  discountPaise?: number;
  couponCode?: string | null;
  currency: string;
  validityDays: number;
  memberLimit: number;
  expiresAt: string;
};

export async function quoteFresh365(planVersionId: string, branchId: string, address: Record<string, unknown>, members: { name: string }[], location: ServiceabilityLocation, couponCode?: string) {
  const { headers } = await fresh365Context(location);
  const result = await apiPostWithHeaders<{ quote: Fresh365Quote; coupon: { code: string; type: string; discountPaise?: number } | null; plan: Fresh365Plan }>(`${ROOT}/subscriptions/quote`, { planVersionId, branchId, address, members, ...(couponCode?.trim() ? { couponCode: couponCode.trim().toUpperCase() } : {}) }, headers);

  // Keep the UI and the payment request on one server-authoritative amount.
  // Older deployments returned the coupon discount in `coupon` but omitted
  // one or more of the newer quote breakdown fields.  Normalising here keeps
  // those responses safe without inventing a discount on the device: the only
  // discount we use is the one returned by GooCart.
  const raw = result.quote ?? ({} as Fresh365Quote);
  const couponDiscount = Math.max(0, Number(result.coupon?.discountPaise ?? raw.discountPaise ?? 0));
  const rawAmount = Number(raw.amountPaise);
  const rawOriginal = Number(raw.originalAmountPaise);
  const hasServerDiscount = raw.discountPaise !== undefined && raw.discountPaise !== null;
  const originalAmountPaise = Number.isFinite(rawOriginal) && rawOriginal > 0
    ? rawOriginal
    : (Number.isFinite(rawAmount) ? rawAmount + (hasServerDiscount ? 0 : couponDiscount) : 0);
  const amountPaise = Math.max(0, Number.isFinite(rawAmount)
    ? (hasServerDiscount ? rawAmount : rawAmount - couponDiscount)
    : originalAmountPaise - couponDiscount);
  const quote: Fresh365Quote = {
    ...raw,
    amountPaise,
    originalAmountPaise,
    discountPaise: couponDiscount,
    couponCode: result.coupon?.code ?? raw.couponCode ?? null,
  };
  return { ...result, quote };
}

export async function createFresh365Subscription(input: { planVersionId: string; branchId: string; address: Record<string, unknown>; members: { name: string }[]; idempotencyKey: string; couponCode?: string }, location: ServiceabilityLocation) {
  const { headers } = await fresh365Context(location);
  return apiPostWithHeaders<{ subscription: Fresh365Subscription; paymentRequired: boolean; coupon?: { code: string; type: string; discountPaise: number } | null }>(`${ROOT}/subscriptions`, input, headers);
}

export async function listFresh365Subscriptions() {
  return apiGet<{ subscriptions: Fresh365Subscription[] }>(`${ROOT}/subscriptions/me`);
}

/** Poll the customer-owned subscription record after Razorpay returns. The
 * webhook/verification worker can finish a few seconds after the checkout
 * sheet closes, so the UI must not create another subscription or order. */
export async function waitForFresh365Subscription(id: string, timeoutMs = 30_000, intervalMs = 2_500) {
  const started = Date.now();
  let latest: Fresh365Subscription | undefined;
  while (Date.now() - started <= timeoutMs) {
    const { subscriptions } = await listFresh365Subscriptions();
    latest = subscriptions.find((item) => item._id === id) ?? latest;
    if (latest && ["ACTIVE", "PAUSED", "CANCELLED", "EXPIRED", "REFUNDED"].includes(String(latest.status).toUpperCase())) return latest;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  return latest;
}

export async function getFresh365Calendar(id: string) {
  return apiGet<Fresh365Calendar>(`${ROOT}/subscriptions/${encodeURIComponent(id)}/calendar`);
}

export async function getFresh365Products(subscription: Fresh365Subscription): Promise<Fresh365Product[]> {
  const latitude = Number(subscription.deliveryAddress?.latitude);
  const longitude = Number(subscription.deliveryAddress?.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) throw new Error("Fresh365 delivery coordinates are missing. Choose the saved map address again.");
  const location = { latitude, longitude };
  const { headers } = await fresh365Context(location);
  const data = await apiGetWithHeaders<{ products: Fresh365Product[] }>(`${ROOT}/products`, { branchId: subscription.branchId, planVersionId: subscription.planVersionId }, headers);
  return data.products;
}

export async function getFresh365Entitlements() {
  return apiGet<{ subscription: Fresh365Subscription | null; periods: { period: string; periodKey: string; allowances?: Record<string, unknown>; consumed?: Record<string, unknown>; reserved?: Record<string, unknown> }[] }>(`${ROOT}/entitlements/me`);
}

export async function saveFresh365Selection(id: string, deliveryDate: string, items: { productId: string; quantityGrams: number; isFixed: false; isComplimentary: false }[]) {
  return apiPost<{ selection: Fresh365Calendar["selections"][number] }>(`${ROOT}/subscriptions/${encodeURIComponent(id)}/selections`, { deliveryDate, items });
}

/** Customer-facing lifecycle endpoints supported by the Fresh365 Backend. */
export async function skipFresh365Delivery(id: string, deliveryDate: string) {
  return apiPost<{ selection: Fresh365Calendar["selections"][number] }>(`${ROOT}/subscriptions/${encodeURIComponent(id)}/skip`, { deliveryDate });
}

export async function addFresh365Member(subscriptionId: string, member: { name: string; phone?: string; email?: string }) {
  return apiPost<{ member: Fresh365Member }>(`${ROOT}/members`, { subscriptionId, ...member });
}

export async function getFresh365Members(subscriptionId: string) {
  return apiGet<{ members: Fresh365Member[] }>(`${ROOT}/subscriptions/${encodeURIComponent(subscriptionId)}/members`);
}

export async function removeFresh365Member(subscriptionId: string, memberId: string) {
  return apiDelete<{ member: Fresh365Member }>(`${ROOT}/subscriptions/${encodeURIComponent(subscriptionId)}/members/${encodeURIComponent(memberId)}`);
}

export async function getFresh365PaymentHistory(subscriptionId: string) {
  return apiGet<{ payments: Fresh365Payment[] }>(`${ROOT}/subscriptions/${encodeURIComponent(subscriptionId)}/payment-history`);
}

export async function getFresh365Ledger(subscriptionId: string) {
  return apiGet<{ ledger: Record<string, unknown>[] }>(`${ROOT}/subscriptions/${encodeURIComponent(subscriptionId)}/ledger`);
}

export async function getFresh365DeliverySlots(subscriptionId: string, deliveryDate?: string) {
  return apiGet<{ deliveryDate: string | null; slots: Fresh365DeliverySlot[] }>(`${ROOT}/subscriptions/${encodeURIComponent(subscriptionId)}/delivery-slots`, { deliveryDate });
}

export async function reserveFresh365DeliverySlot(subscriptionId: string, deliveryDate: string, slotKey: string) {
  return apiPost<{ slot: Fresh365DeliverySlot; selection: Record<string, unknown>; delivery: Record<string, unknown> }>(`${ROOT}/subscriptions/${encodeURIComponent(subscriptionId)}/delivery-slot`, { deliveryDate, slotKey });
}

export async function getFresh365DeliveryTracking(deliveryId: string) {
  return apiGet<{ delivery: Record<string, unknown>; partner: Record<string, unknown> | null }>(`${ROOT}/deliveries/${encodeURIComponent(deliveryId)}/tracking`);
}

export async function getFresh365Fulfillment(deliveryId: string) {
  return apiGet<{ fulfillment: Record<string, unknown> | null; delivery: Record<string, unknown> }>(`${ROOT}/deliveries/${encodeURIComponent(deliveryId)}/fulfillment`);
}

export async function requestFresh365DeliveryOtp(deliveryId: string) {
  return apiPost<{ expiresAt: string }>(`${ROOT}/deliveries/${encodeURIComponent(deliveryId)}/otp`, {});
}

export async function fresh365Action(id: string, action: "pause" | "resume" | "cancel" | "renew", body?: Record<string, unknown>) {
  return apiPost<{ subscription?: Fresh365Subscription; paymentRequired?: boolean; refundRequired?: boolean }>(`${ROOT}/subscriptions/${encodeURIComponent(id)}/${action}`, body ?? {});
}

export async function startFresh365Payment(id: string) {
  return apiPost<{ payment: { intentId: string; keyId: string; orderId: string; amount: number; currency: "INR" } | null; completed: boolean }>(`${ROOT}/subscriptions/${encodeURIComponent(id)}/payment-order`, {});
}

export async function confirmFresh365Payment(id: string, paymentId: string, signature: string) {
  return apiPost<{ subscription: Fresh365Subscription }>(`${ROOT}/subscriptions/${encodeURIComponent(id)}/payment-confirm`, { paymentId, signature });
}

export async function completeFresh365Payment(id: string, customer?: { name?: string | null; email?: string | null; contact?: string | null }) {
  const prepared = await startFresh365Payment(id);
  if (prepared.completed) {
    const { subscriptions } = await listFresh365Subscriptions();
    const current = subscriptions.find((item) => item._id === id);
    if (current && String(current.status).toUpperCase() === "ACTIVE") return current;
  }
  if (!prepared.payment) throw new Error("Secure payment is not available for this subscription right now.");
  const proof = await openRazorpayCheckout(prepared.payment, "UPI", "Fresh365 subscription", customer);
  const { subscription } = await confirmFresh365Payment(id, proof.razorpayPaymentId, proof.razorpaySignature);
  if (String(subscription.status).toUpperCase() !== "ACTIVE") throw new Error("Payment is being confirmed. Please check your membership again in a moment.");
  return subscription;
}

export async function fresh365ProductsForLocation(location: ServiceabilityLocation, branchId: string, planVersionId: string) {
  const { headers } = await fresh365Context(location);
  return (await apiGetWithHeaders<{ products: Fresh365Product[] }>(`${ROOT}/products`, { branchId, planVersionId }, headers)).products;
}
