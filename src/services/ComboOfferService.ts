import { apiGet } from "@/services/apiClient";

export type ComboOfferItem = {
  productId: string;
  price: number;
  quantity: number;
  unit?: string;
  variantKey?: string;
  name: string;
  description?: string;
  imageUrl?: string | null;
  stock: number;
  vendorId: string;
  vendorName: string;
  category?: string;
  mrp?: number | null;
  variants?: { key: string; name: string; unit?: string; price: number }[];
  prescriptionRequired?: boolean;
  rating?: number;
  eta?: string;
};

export type ComboOffer = {
  id: string;
  service: string;
  title: string;
  subtitle: string;
  imageUrl: string | null;
  comboPrice: number;
  maxItems: number;
  items: ComboOfferItem[];
  active: boolean;
  sortOrder: number;
  endsAt: string | null;
  offerOpen?: boolean;
};

export async function fetchComboOffers(service = "Vegetables"): Promise<ComboOffer[]> {
  const data = await apiGet<{ offers: ComboOffer[] }>(
    `/api/v1/customer/combo-offers?service=${encodeURIComponent(service)}`,
  );
  return data.offers ?? [];
}

export async function fetchComboOffer(id: string): Promise<ComboOffer> {
  const data = await apiGet<{ offer: ComboOffer }>(`/api/v1/customer/combo-offers/${encodeURIComponent(id)}`);
  return data.offer;
}
