import { apiGet, apiPost } from "@/services/apiClient";
import { isServiceCancelled, isServiceOngoing } from "@/orders/orderStatus";

export type ServiceProduct = { id:string; service:string; vendorId:string; vendorName:string; name:string; description:string; imageUrl:string|null; price:number; mrp:number|null; unit:string|null; category:string; prescriptionRequired:boolean; stock:number; rating:number; eta:string };
export type ServiceProductCategory = { key:string; label:string; imageUrl:string|null };
export type CatalogServiceShelf = { serviceType: string; label: string; imageUrl: string|null; sortOrder: number; enabled: boolean };
export type ServicePricing = { service:string; baseFare:number; perKm:number; platformFee:number; partnerPayoutPercent:number };
export type ServiceOrderPartner = { id:string; name:string|null; photoUrl?:string|null; vehicleType?:string|null; vehicleNumber?:string|null; partnerRating?:number|null; latitude?:number|null; longitude?:number|null; locationUpdatedAt?:string|null };
export type ServiceOrder = { id:string; reference:string; service:string; vendorName:string; status:string; total:number; details:Record<string,unknown>; partner:ServiceOrderPartner|null; createdAt:string; updatedAt:string };
export type FarePreview = { distanceKm:number; baseFare:number; perKm:number; platformFee:number; fare:number; total:number };
export const ADMIN_CATALOG_ORDERING_ENABLED = process.env.EXPO_PUBLIC_ADMIN_CATALOG_ORDERING === "true";

export const serviceOrderService = {
  async products(key:string, opts?: { category?: string }) {
    return (await apiGet<{products:ServiceProduct[]}>(`/api/v1/customer/services/${key}/products`, { category: opts?.category })).products;
  },
  async productCategories(key:string) {
    if (key.toUpperCase() === "FOOD" && !ADMIN_CATALOG_ORDERING_ENABLED) return [];
    return (await apiGet<{categories:ServiceProductCategory[]}>(`/api/v1/customer/services/${key}/categories`)).categories;
  },
  async catalogServiceShelves() {
    if (!ADMIN_CATALOG_ORDERING_ENABLED) return [];
    return (await apiGet<{categories:CatalogServiceShelf[]}>("/api/v1/customer/catalog-categories")).categories;
  },
  async configuration(){ return apiGet<{services:{key:string;name:string;enabled:boolean}[];pricing:ServicePricing[]}>("/api/v1/customer/services"); },
  // Distance and fare are calculated server-side (this previews exactly what
  // booking will charge). Pickup/drop coordinates come from the map picker,
  // so the server can skip re-geocoding the address text entirely.
  async farePreview(service:string,pickup:string,drop:string,pickupCoords?:{latitude:number;longitude:number},dropCoords?:{latitude:number;longitude:number}){
    return apiGet<FarePreview>("/api/v1/customer/services/fare-preview",{
      service,pickup,drop,
      pickupLat:pickupCoords?.latitude,pickupLng:pickupCoords?.longitude,
      dropLat:dropCoords?.latitude,dropLng:dropCoords?.longitude,
    });
  },
  async place(body:unknown){ return (await apiPost<{order:ServiceOrder}>("/api/v1/customer/service-orders",body)).order; },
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
