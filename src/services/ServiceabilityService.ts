import { ApiError, apiPost, apiGetWithHeaders, apiPostWithHeaders } from "@/services/apiClient";
import { API_CATALOG_TIMEOUT_MS } from "@/config/environment";
import { useLocationStore } from "@/store/useLocationStore";

export type ServiceabilityLocation = {
  latitude?: number | null;
  longitude?: number | null;
  pincode?: string | null;
};

export type ResolvedServiceBranch = {
  branchId: string;
  tenantId: string;
  branchName: string;
  city: string;
  distanceKm: number | null;
  /** Optional coverage metadata published by the branch configuration. */
  latitude?: number | null;
  longitude?: number | null;
  serviceRadiusKm?: number | null;
  deliveryRadiusKm?: number | null;
  radiusKm?: number | null;
  serviceRadius?: number | null;
  location?: { latitude?: number | null; longitude?: number | null } | null;
};

type ServiceabilityResponse = {
  available: boolean;
  service: string;
  branch: ResolvedServiceBranch | null;
  alternatives: ResolvedServiceBranch[];
  serviceabilityToken?: string;
};

const CACHE_MS = 30_000;
const cache = new Map<string, { expiresAt: number; result: ServiceabilityResponse }>();
const pending = new Map<string, Promise<ServiceabilityResponse>>();

function currentAddress(): ServiceabilityLocation | null {
  return useLocationStore.getState().selected;
}

function cacheKey(service: string, location: ServiceabilityLocation): string {
  const lat = Number.isFinite(location.latitude) ? Number(location.latitude).toFixed(5) : "";
  const lng = Number.isFinite(location.longitude) ? Number(location.longitude).toFixed(5) : "";
  return `${service.trim().toUpperCase()}|${lat}|${lng}|${location.pincode?.trim() ?? ""}`;
}

/** Resolve an address for a specific service; no default franchise or branch is assumed. */
export async function resolveServiceBranch(service: string, location = currentAddress()): Promise<ServiceabilityResponse> {
  if (!location) throw new ApiError("LOCATION_REQUIRED", "Choose a delivery location before browsing this service.");

  const latitude = location.latitude;
  const longitude = location.longitude;
  const hasCoordinates = typeof latitude === "number" && Number.isFinite(latitude)
    && typeof longitude === "number" && Number.isFinite(longitude);
  const pincode = String(location.pincode ?? "").trim();
  const validPincode = /^\d{6}$/.test(pincode);
  if (!hasCoordinates && !validPincode) {
    throw new ApiError("LOCATION_INCOMPLETE", "Add a map location or a valid six-digit pincode to check service coverage.");
  }

  const key = cacheKey(service, location);
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.result;
  const inFlight = pending.get(key);
  if (inFlight) return inFlight;

  const request = (async () => {
    const result = await apiPost<ServiceabilityResponse>("/api/v1/serviceability/resolve", {
      service: service.trim().toUpperCase().replace(/[\s-]+/g, "_"),
      ...(hasCoordinates ? { location: { latitude: Number(latitude), longitude: Number(longitude) } } : {}),
      ...(validPincode ? { pincode } : {}),
    });
    if (!result.available || !result.branch?.branchId) {
      throw new ApiError("SERVICE_NOT_AVAILABLE", `No active ${service} branch currently serves this location. Choose another address or try a different service.`);
    }
    cache.set(key, { expiresAt: Date.now() + CACHE_MS, result });
    return result;
  })();
  pending.set(key, request);
  try {
    return await request;
  } finally {
    if (pending.get(key) === request) pending.delete(key);
  }
}

function shouldRefreshContext(error: unknown): boolean {
  return error instanceof ApiError && [
    "SERVICEABILITY_PROOF_REQUIRED", "SERVICEABILITY_CONTEXT_INVALID", "BRANCH_CLOSED", "BRANCH_UNAVAILABLE",
  ].includes(error.code);
}

async function withBranchRetry<T>(service: string, location: ServiceabilityLocation | null, send: (headers: Record<string, string>) => Promise<T>): Promise<T> {
  const headers = await serviceBranchHeaders(service, location);
  try {
    return await send(headers);
  } catch (error) {
    if (!shouldRefreshContext(error)) throw error;
    if (!location) throw error;
    cache.delete(cacheKey(service, location));
    return send(await serviceBranchHeaders(service, location));
  }
}

export async function serviceBranchHeaders(service: string, location?: ServiceabilityLocation | null): Promise<Record<string, string>> {
  const result = await resolveServiceBranch(service, location ?? currentAddress());
  if (!result.branch) throw new ApiError("SERVICE_NOT_AVAILABLE", "No branch serves this location for the selected service.");
  return {
    "x-goocart-branch": result.branch.branchId,
    "x-goocart-service": result.service,
    ...(result.serviceabilityToken ? { "x-goocart-serviceability": result.serviceabilityToken } : {}),
  };
}

export async function apiGetForService<T>(service: string, path: string, params?: Record<string, string | number | boolean | undefined>, location?: ServiceabilityLocation | null): Promise<T> {
  const isFoodCatalogRead = service.trim().toUpperCase() === "FOOD" && path.startsWith("/api/v1/catalog/");
  const isProductCatalogRead = /^\/api\/v1\/customer\/services\/[^/]+\/(products|categories)$/.test(path);
  const isBannerCatalogRead = path === "/api/v1/catalog/banners" || path.startsWith("/api/v1/catalog/banners/");
  const isCatalogRead = isFoodCatalogRead || isProductCatalogRead || isBannerCatalogRead;
  const requestLocation = location ?? currentAddress();
  // Keep explicitly supplied coordinates, but never let an optional
  // `undefined` field from a caller erase the saved delivery address.
  const requestParams = { ...(params ?? {}) };
  if (requestParams.latitude === undefined) requestParams.latitude = requestLocation?.latitude ?? undefined;
  if (requestParams.longitude === undefined) requestParams.longitude = requestLocation?.longitude ?? undefined;
  if (requestParams.pincode === undefined) requestParams.pincode = requestLocation?.pincode ?? undefined;
  return withBranchRetry(service, requestLocation, (headers) => apiGetWithHeaders<T>(path, requestParams, headers, isCatalogRead ? API_CATALOG_TIMEOUT_MS : undefined));
}

export async function apiPostForService<T>(service: string, path: string, body: unknown, location?: ServiceabilityLocation | null): Promise<T> {
  return withBranchRetry(service, location ?? currentAddress(), (headers) => apiPostWithHeaders<T>(path, body, headers));
}

export function clearServiceabilityCache() {
  cache.clear();
}
