import { apiGetForService } from "@/services/ServiceabilityService";
import { ServiceType } from "@/types";
import Constants from "expo-constants";
import { getCatalogCache, setCatalogCache } from "@/services/SmartStorageService";
import { useLocationStore } from "@/store/useLocationStore";

export type HomepageComponentKind = "BANNERS" | "PRODUCTS" | "RESTAURANTS" | "INFO";

export type HomepageComponent = {
  kind: HomepageComponentKind | string;
  title?: string;
  body?: string;
  ids?: string[];
  service?: string;
  visible?: boolean;
  layout?: string;
  startsAt?: string | null;
  endsAt?: string | null;
};

export type PublishedHomepage = {
  schemaVersion: number;
  version: number | null;
  minBuild?: number;
  maxBuild?: number | null;
  components: HomepageComponent[];
};

function appBuildNumber(): number {
  const configuredBuild = Constants.expoConfig?.android?.versionCode ?? Constants.expoConfig?.ios?.buildNumber ?? 0;
  const versionCode = Number(configuredBuild);
  return Number.isSafeInteger(versionCode) && versionCode >= 0 ? versionCode : 0;
}

function matchesService(component: HomepageComponent, service: string): boolean {
  return !component.service || component.service.trim().toUpperCase().replace(/[\s-]+/g, "_") === service;
}

function isInWindow(component: HomepageComponent, now: number): boolean {
  const starts = component.startsAt ? Date.parse(component.startsAt) : Number.NEGATIVE_INFINITY;
  const ends = component.endsAt ? Date.parse(component.endsAt) : Number.POSITIVE_INFINITY;
  return Number.isFinite(starts) || starts === Number.NEGATIVE_INFINITY
    ? (Number.isFinite(ends) || ends === Number.POSITIVE_INFINITY) && starts <= now && now < ends
    : false;
}

export async function fetchPublishedHomepage(service: ServiceType): Promise<PublishedHomepage> {
  const key = service.toUpperCase();
  const location = useLocationStore.getState().selected;
  const scope = `${key}|${location?.latitude ?? ""}|${location?.longitude ?? ""}|${location?.pincode ?? ""}`;
  const cacheKey = `homepage:${key}`;
  const cached = await getCatalogCache<PublishedHomepage>(cacheKey, scope);
  let page: PublishedHomepage;
  try {
    page = await apiGetForService<PublishedHomepage>(key, "/api/v1/homepage", {
    build: appBuildNumber(),
    service: key,
    });
    void setCatalogCache(cacheKey, "homepage", scope, page);
  } catch (error) {
    if (cached) page = cached;
    else throw error;
  }
  if (!page || !Array.isArray(page.components) || ![1, 2].includes(Number(page.schemaVersion))) {
    throw new Error("The published homepage format is not supported.");
  }

  const build = appBuildNumber();
  if ((page.minBuild !== undefined && build < page.minBuild) || (page.maxBuild != null && build > page.maxBuild)) {
    return { ...page, components: [] };
  }

  const now = Date.now();
  return {
    ...page,
    components: page.components.filter((component) =>
      component.visible !== false && matchesService(component, key) && isInWindow(component, now),
    ),
  };
}
