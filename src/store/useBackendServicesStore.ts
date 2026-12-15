import { create } from "zustand";
import { SERVICE_PRESENTATION, ServiceMeta } from "@/constants/services";
import { restaurantService } from "@/services/RestaurantService";
import { ADMIN_CATALOG_ORDERING_ENABLED, serviceOrderService } from "@/services/ServiceOrderService";
import { ServiceType } from "@/types";

type LoadState = "idle" | "loading" | "loaded" | "error";

type BackendServicesState = {
  services: ServiceMeta[];
  state: LoadState;
  loadServices: (force?: boolean) => Promise<void>;
};

function presentationFor(type: ServiceType) {
  return SERVICE_PRESENTATION[type];
}

export const useBackendServicesStore = create<BackendServicesState>((set, get) => ({
  services: [],
  state: "idle",
  loadServices: async (force = false) => {
    if (get().state === "loading" || (get().state === "loaded" && !force)) return;
    set({ state: "loading" });
    const [configResult, restaurantResult] = await Promise.allSettled([
      serviceOrderService.configuration(),
      restaurantService.listRestaurants(),
    ]);
    const supportsOrderedShelves = ADMIN_CATALOG_ORDERING_ENABLED && configResult.status === "fulfilled"
      && configResult.value.services.some((service) => service.key.toUpperCase() === "FOOD");
    const shelvesResult = supportsOrderedShelves
      ? await Promise.allSettled([serviceOrderService.catalogServiceShelves()]).then(([result]) => result)
      : { status: "rejected" as const, reason: new Error("The backend does not expose admin ordered catalog shelves yet.") };

    if (configResult.status === "rejected" && restaurantResult.status === "rejected" && shelvesResult.status === "rejected") {
      set({ services: [], state: "error" });
      return;
    }

    const configured = configResult.status === "fulfilled" ? configResult.value.services : [];
    const enabledByType = new Map<ServiceType, boolean>();
    const nameByType = new Map<ServiceType, string>();
    for (const service of configured) {
      const key = service.key.toUpperCase();
      if (!Object.prototype.hasOwnProperty.call(SERVICE_PRESENTATION, key)) continue;
      const type = key as ServiceType;
      enabledByType.set(type, service.enabled);
      nameByType.set(type, service.name);
    }

    const services: ServiceMeta[] = [];
    const added = new Set<ServiceType>();
    const shelves = shelvesResult.status === "fulfilled"
      ? [...shelvesResult.value].sort((a, b) => a.sortOrder - b.sortOrder)
      : [];

    for (const shelf of shelves) {
      const key = shelf.serviceType.toUpperCase();
      if (!Object.prototype.hasOwnProperty.call(SERVICE_PRESENTATION, key)) continue;
      const type = key as ServiceType;
      const presentation = presentationFor(type);
      const enabled = enabledByType.get(type) ?? shelf.enabled;
      if (!presentation || !enabled || !shelf.enabled) continue;
      services.push({ type, label: shelf.label || nameByType.get(type) || type, imageUrl: shelf.imageUrl, sortOrder: shelf.sortOrder, ...presentation });
      added.add(type);
    }

    // Legacy backends don't expose admin-ordered shelves yet. Keep their
    // configured services available while the backend update is rolling out.
    if (shelvesResult.status === "rejected" || shelves.length === 0) {
      for (const service of configured) {
        const key = service.key.toUpperCase();
        if (!service.enabled || !Object.prototype.hasOwnProperty.call(SERVICE_PRESENTATION, key)) continue;
        const type = key as ServiceType;
        const presentation = presentationFor(type);
        if (presentation && !added.has(type)) {
          services.push({ type, label: service.name, ...presentation });
          added.add(type);
        }
      }
    }

    // Ride and parcel services are configured by the backend but aren't
    // catalog shelves, so append them after the admin-ordered store shelves.
    for (const service of configured) {
      const key = service.key.toUpperCase();
      if (key !== "BIKE_TAXI" && key !== "PARCEL") continue;
      if (!service.enabled || !Object.prototype.hasOwnProperty.call(SERVICE_PRESENTATION, key)) continue;
      const type = key as ServiceType;
      const presentation = presentationFor(type);
      if (presentation && !added.has(type)) {
        services.push({ type, label: service.name, ...presentation });
        added.add(type);
      }
    }

    // Compatibility with older API deployments that do not list Food as a
    // configurable service yet: the live restaurant catalog proves it exists.
    if (!added.has("FOOD") && restaurantResult.status === "fulfilled" && restaurantResult.value.length > 0) {
      const presentation = presentationFor("FOOD");
      if (presentation) services.unshift({ type: "FOOD", label: "Food", ...presentation });
    }

    set({ services, state: "loaded" });
  },
}));
