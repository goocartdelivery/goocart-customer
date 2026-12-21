import { apiGetForService } from "@/services/ServiceabilityService";

export type VegetableComboItem = {
  productId: string;
  price: number;
  quantity: number;
  unit: string;
  variantKey: string;
  name: string;
  description: string;
  imageUrl: string | null;
  stock: number;
  vendorId: string;
  vendorName: string;
  category: string;
  mrp: number | null;
  variants: { key: string; name: string; unit?: string | null; price: number }[];
  prescriptionRequired: boolean;
  rating: number;
  eta: string;
};

export type VegetableComboOffer = {
  id: string;
  service: string;
  title: string;
  subtitle: string;
  imageUrl: string | null;
  comboPrice: number;
  maxItems: number;
  items: VegetableComboItem[];
  active: boolean;
  offerOpen: boolean;
  endsAt: string | null;
};

export async function fetchVegetableComboOffers(): Promise<VegetableComboOffer[]> {
  const data = await apiGetForService<{ offers: VegetableComboOffer[] }>("VEGETABLES", "/api/v1/customer/combo-offers", { service: "Vegetables" });
  return data.offers.filter((offer) => offer.offerOpen && offer.items.length >= offer.maxItems);
}

export async function fetchVegetableComboOffer(id: string): Promise<VegetableComboOffer> {
  const data = await apiGetForService<{ offer: VegetableComboOffer }>("VEGETABLES", `/api/v1/customer/combo-offers/${encodeURIComponent(id)}`);
  return data.offer;
}
