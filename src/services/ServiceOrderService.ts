import { apiGet, apiPost } from "@/services/apiClient";

export type ServiceProduct = { id:string; service:string; vendorId:string; vendorName:string; name:string; description:string; imageUrl:string|null; price:number; basePrice?:number; comboPrice?:number|null; mrp:number|null; unit:string|null; variants?: { key:string; name:string; unit?:string|null; price:number }[]; category:string; prescriptionRequired:boolean; stock:number; rating:number; eta:string };
export type ServiceProductCategory = { key:string; label:string; imageUrl:string|null };
export type ServicePricing = { service:string; baseFare:number; perKm:number; platformFee:number; partnerPayoutPercent:number };
export type ServiceOrderPartner = { id:string; name:string|null; photoUrl?:string|null; vehicleType?:string|null; vehicleNumber?:string|null; partnerRating?:number|null };
export type ServiceOrder = { id:string; reference:string; service:string; vendorName:string; status:string; total:number; details:Record<string,unknown>; partner:ServiceOrderPartner|null; createdAt:string; updatedAt:string };
export type FarePreview = {
  distanceKm:number;
  baseFare:number;
  perKm:number;
  platformFee:number;
  fare:number;
  regularTotal:number;
  total:number;
  couponCode?: string | null;
  coupon?: { applied:boolean; discount:number; label:string; type?:string } | null;
  firstRidePromo?:{eligible:boolean;applied:boolean;total:number|null;maxDistanceKm:number|null;discount:number;label:string|null};
};

export const serviceOrderService = {
  async products(key:string, opts?: { category?: string }) {
    return (await apiGet<{products:ServiceProduct[]}>(`/api/v1/customer/services/${key}/products`, { category: opts?.category })).products;
  },
  async configuration(){ return apiGet<{services:{key:string;name:string;enabled:boolean}[];pricing:ServicePricing[]}>("/api/v1/customer/services"); },
  // Distance and fare are calculated server-side (this previews exactly what
  // booking will charge). Pickup/drop coordinates come from the map picker,
  // so the server can skip re-geocoding the address text entirely.
  async farePreview(service:string,pickup:string,drop:string,pickupCoords?:{latitude:number;longitude:number},dropCoords?:{latitude:number;longitude:number},couponCode?:string){
    return apiGet<FarePreview>("/api/v1/customer/services/fare-preview",{
      service,pickup,drop,
      pickupLat:pickupCoords?.latitude,pickupLng:pickupCoords?.longitude,
      dropLat:dropCoords?.latitude,dropLng:dropCoords?.longitude,
      ...(couponCode ? { couponCode } : {}),
    });
  },
  async place(body:unknown){ return (await apiPost<{order:ServiceOrder}>("/api/v1/customer/service-orders",body)).order; },
  async activity(){ return (await apiGet<{orders:ServiceOrder[]}>("/api/v1/customer/service-orders")).orders; },
};
