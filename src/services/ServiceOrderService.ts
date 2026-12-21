import { apiGet, apiGetWithHeaders, apiPostWithHeaders } from "@/services/apiClient";
import { apiGetForService, serviceBranchHeaders } from "@/services/ServiceabilityService";
import { isServiceCancelled, isServiceOngoing } from "@/orders/orderStatus";
import { clearSavedRazorpayProof, getSavedRazorpayProof, openRazorpayCheckout, saveRazorpayProof, type RazorpayCustomerPrefill, type RazorpayPaymentStart } from "@/services/RazorpayPaymentService";

export type ServiceProduct = { id:string; service:string; vendorId:string; vendorName:string; name:string; description:string; imageUrl:string|null; price:number; basePrice?:number; comboPrice?:number|null; mrp:number|null; unit:string|null; variants?: { key:string; name:string; unit?:string|null; price:number }[]; category:string; prescriptionRequired:boolean; stock:number; rating:number; eta:string };
export type ServiceProductCategory = { key:string; label:string; imageUrl:string|null };
export type CatalogServiceShelf = { serviceType: string; label: string; imageUrl: string|null; sortOrder: number; enabled: boolean };
export type ServicePricing = { service:string; baseFare:number; perKm:number; platformFee:number; partnerPayoutPercent:number };
export type ServiceOrderPartner = { id:string; name:string|null; photoUrl?:string|null; vehicleType?:string|null; vehicleNumber?:string|null; partnerRating?:number|null; latitude?:number|null; longitude?:number|null; locationUpdatedAt?:string|null };
export type ServiceOrder = { id:string; reference:string; service:string; vendorName:string; status:string; total:number; details:Record<string,unknown>; paymentMethod?:string; paymentStatus?:string; partner:ServiceOrderPartner|null; createdAt:string; updatedAt:string };
export type FarePreview = { distanceKm:number; baseFare:number; perKm:number; platformFee:number; fare:number; regularTotal?:number; total:number; couponCode?:string|null; coupon?:{applied:boolean;discount:number;label:string;type:string}|null; firstRidePromo?:{eligible:boolean;applied:boolean;total:number|null;maxDistanceKm:number|null;discount:number;label:string|null} };
export const ADMIN_CATALOG_ORDERING_ENABLED = process.env.EXPO_PUBLIC_ADMIN_CATALOG_ORDERING === "true";

export const serviceOrderService = {
  async products(key:string, opts?: { category?: string }) {
    return (await apiGetForService<{products:ServiceProduct[]}>(key, `/api/v1/customer/services/${key}/products`, { category: opts?.category })).products;
  },
  async productCategories(key:string) {
    return (await apiGetForService<{categories:ServiceProductCategory[]}>(key, `/api/v1/customer/services/${key}/categories`)).categories;
  },
  async catalogServiceShelves() {
    if (!ADMIN_CATALOG_ORDERING_ENABLED) return [];
    return (await apiGet<{categories:CatalogServiceShelf[]}>("/api/v1/customer/catalog-categories")).categories;
  },
  async configuration(){ return apiGet<{services:{key:string;name:string;enabled:boolean}[];pricing:ServicePricing[]}>("/api/v1/customer/services"); },
  // Distance and fare are calculated server-side (this previews exactly what
  // booking will charge). Pickup/drop coordinates come from the map picker,
  // so the server can skip re-geocoding the address text entirely.
  async farePreview(service:string,pickup:string,drop:string,pickupCoords?:{latitude:number;longitude:number},dropCoords?:{latitude:number;longitude:number},couponCode?:string){
    const headers = await serviceBranchHeaders(service, pickupCoords);
    return apiGetWithHeaders<FarePreview>("/api/v1/customer/services/fare-preview",{
      service,pickup,drop,
      pickupLat:pickupCoords?.latitude,pickupLng:pickupCoords?.longitude,
      dropLat:dropCoords?.latitude,dropLng:dropCoords?.longitude,
      couponCode:couponCode?.trim() || undefined,
    }, headers);
  },
    async place(body:unknown, paymentPrefill?:RazorpayCustomerPrefill){
    const requestBody = body as Record<string, unknown>;
    const proofKey = String(requestBody.idempotencyKey ?? JSON.stringify(requestBody));
    const savedProof = getSavedRazorpayProof(proofKey);
    const paymentMethod = String(requestBody.paymentMethod ?? "COD");
    const isOnlinePayment = paymentMethod !== "COD";
    const service = String(requestBody.service ?? "");
    const rawAddress = requestBody.address ?? requestBody.pickupLocation;
    const addressObject = rawAddress && typeof rawAddress === "object" ? rawAddress as Record<string, unknown> : undefined;
    const pickupLatitude = requestBody.pickupLatitude;
    const pickupLongitude = requestBody.pickupLongitude;
    const location = typeof pickupLatitude === "number" && typeof pickupLongitude === "number"
      ? { latitude: pickupLatitude, longitude: pickupLongitude }
      : addressObject
        ? {
          latitude: typeof addressObject.latitude === "number" ? addressObject.latitude : null,
          longitude: typeof addressObject.longitude === "number" ? addressObject.longitude : null,
          pincode: typeof addressObject.pincode === "string" ? addressObject.pincode : null,
        }
        : undefined;
    const headers = await serviceBranchHeaders(service, location);
    let response = await apiPostWithHeaders<{order?:ServiceOrder;paymentRequired?:boolean;payment?:RazorpayPaymentStart}>("/api/v1/customer/service-orders",savedProof ? {...requestBody,...savedProof} : requestBody, headers);
    // Online orders must receive a payment intent before the SDK can open.
    // Reject a bare order response so an old/misconfigured backend cannot
    // make the app display an unpaid checkout as a completed order.
    if(isOnlinePayment && !savedProof && !response.paymentRequired){
      throw new Error(response.order
        ? "The server returned an order without starting secure payment. No online order was confirmed. Please try again or contact support."
        : "The server didn't start a Razorpay payment session. Please try again or contact support.");
    }
    if(response.paymentRequired){
      if(!isOnlinePayment) throw new Error("The server requested online payment for a cash-on-delivery order. Please try again.");
      if(!response.payment) throw new Error("Secure payment could not start. Please try again or contact support.");
      const method = paymentMethod as import("@/types").PaymentMethod;
      const proof = await openRazorpayCheckout(response.payment,method,"Goocart order",paymentPrefill);
      saveRazorpayProof(proofKey,proof);
      response = await apiPostWithHeaders<{order?:ServiceOrder;paymentRequired?:boolean;payment?:RazorpayPaymentStart}>("/api/v1/customer/service-orders",{...requestBody,...proof}, headers);
      if(response.paymentRequired) throw new Error("Razorpay returned you to payment instead of confirming the order. Please retry payment from checkout.");
    }
    if(!response.order) throw new Error("The server did not confirm your order after payment.");
    if(isOnlinePayment && response.order.paymentStatus !== "PAID"){
      throw new Error("Your order wasn't marked paid by the server. Please contact support before paying again.");
    }
    if(response.order.paymentMethod && response.order.paymentMethod !== paymentMethod){
      throw new Error("The confirmed order's payment method doesn't match your selection. Please contact support.");
    }
    clearSavedRazorpayProof(proofKey);
    return response.order;
  },
  async activity(){ return (await apiGet<{orders:ServiceOrder[]}>("/api/v1/customer/service-orders")).orders; },
  async storeLocation(){ return (await apiGet<{location:{name:string;address:string;latitude:number;longitude:number}|null}>("/api/v1/customer/store-location")).location; },
};

/** Returns the customer's live ride or parcel, if one is already in progress. */
export async function getActiveJobOrder(): Promise<ServiceOrder | null> {
  const orders = await serviceOrderService.activity();
  return orders
    .filter((order) => {
      const service = order.service.trim().toLowerCase();
      const isRideOrParcel = service === "bike taxi" || service === "bike_taxi" || service === "parcel";
      return isRideOrParcel && isServiceOngoing(order.status) && !isServiceCancelled(order.status);
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
}
