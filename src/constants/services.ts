import { IconName } from "@/components/Icon";
import { ServiceType } from "@/types";

// Visual treatment is local UI configuration. Service names and availability
// are loaded from the backend at runtime.
export type ServiceMeta = {
  type: ServiceType;
  label: string;
  icon: IconName;
  note?: string;
  color: string;
  tint: string;
  usesCart: boolean;
  imageUrl?: string | null;
  sortOrder?: number;
};

export type ServicePresentation = Pick<ServiceMeta, "icon" | "color" | "tint" | "usesCart">;

export const SERVICE_PRESENTATION: Partial<Record<ServiceType, ServicePresentation>> = {
  FOOD: { icon: "food", color: "#A7431E", tint: "#FFF0E8", usesCart: true },
  GROCERY: { icon: "grocery", color: "#28733F", tint: "#E8F7ED", usesCart: true },
  VEGETABLES: { icon: "vegetables", color: "#507329", tint: "#EEF8DF", usesCart: true },
  MART: { icon: "mart", color: "#986B21", tint: "#FFF4D8", usesCart: true },
  MEDICINE: { icon: "medical", color: "#0E9F6E", tint: "#E6F7F1", usesCart: true },
  MEAT: { icon: "food", color: "#B42318", tint: "#FEE4E2", usesCart: true },
  BIKE_TAXI: { icon: "bike", color: "#415B9C", tint: "#E9EFFF", usesCart: false },
  PARCEL: { icon: "parcel", color: "#74518F", tint: "#F4EAFF", usesCart: false },
};

const FALLBACK_LABELS: Record<ServiceType, string> = {
  FOOD: "Food",
  GROCERY: "Grocery",
  VEGETABLES: "Vegetables",
  MART: "Mart",
  MEDICINE: "Medicine",
  MEAT: "Meat",
  BIKE_TAXI: "Bike Taxi",
  PARCEL: "Parcel",
};

export function serviceMeta(type: ServiceType): ServiceMeta {
  const presentation = SERVICE_PRESENTATION[type];
  if (!presentation) throw new Error(`Unknown service type: ${type}`);
  return { type, label: FALLBACK_LABELS[type], ...presentation };
}
