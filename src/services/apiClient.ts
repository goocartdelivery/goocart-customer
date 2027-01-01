import { API_TIMEOUT_MS, API_URL, apiConfigError } from "@/config/environment";

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 0) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

type ApiEnvelope<T> = { success: true; data: T; message: string | null } | { success: false; error: { code: string; message: string } };

// The bearer token is held in memory and mirrored into device storage by the
// auth store; keeping a module-level copy avoids a circular import between the
// store and this client.
let authToken: string | null = null;

// Auth hydrates from storage asynchronously at app start. Without this gate a
// screen mounting first would fire its request before the token is restored
// and get a spurious 401.
let resolveAuthReady: () => void;
const authReady = new Promise<void>((resolve) => {
  resolveAuthReady = resolve;
});

export function setAuthToken(token: string | null) {
  authToken = token;
}

/** Internal snapshot for data stores that need auth state without importing the auth store. */
export function getAuthToken(): string | null {
  return authToken;
}

/** Called once by the auth store when hydration finishes, token or not. */
export function markAuthReady() {
  resolveAuthReady();
}

async function request<T>(path: string, init: RequestInit & {
  params?: Record<string, string | number | boolean | undefined>;
  timeoutMs?: number;
} = {}): Promise<T> {
  // A build with no backend URL fails here with an explanation rather than
  // producing a confusing network error on every screen.
  if (apiConfigError) throw new ApiError("API_NOT_CONFIGURED", "GooCart is not configured for this build. Please install the latest app version.");

  const url = new URL(`${API_URL}${path}`);
  if (init.params) {
    for (const [key, value] of Object.entries(init.params)) {
      if (value !== undefined && value !== "") url.searchParams.set(key, String(value));
    }
  }

  await authReady;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), init.timeoutMs ?? API_TIMEOUT_MS);
  try {
    const isMultipart = typeof FormData !== "undefined" && init.body instanceof FormData;
    const response = await fetch(url.toString(), {
      ...init,
      signal: controller.signal,
      headers: {
        accept: "application/json",
        ...(init.body && !isMultipart ? { "content-type": "application/json" } : {}),
        ...(authToken ? { authorization: `Bearer ${authToken}` } : {}),
        ...init.headers,
      },
    });
    const contentType = response.headers.get("content-type") ?? "";
    if (response.status === 204) return undefined as T;
    if (!contentType.toLowerCase().includes("application/json")) {
      throw new ApiError("BAD_RESPONSE", response.ok ? "The server returned an unexpected response." : `The server returned an error (${response.status}).`, response.status);
    }
    const json = (await response.json()) as ApiEnvelope<T>;
    if (!response.ok || !json.success) {
      const failure = json as { success: false; error?: { code?: string; message?: string } };
      throw new ApiError(failure.error?.code ?? `HTTP_${response.status}`, failure.error?.message ?? "The request could not be completed.", response.status);
    }
    return json.data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new ApiError("TIMEOUT", "The server took too long to respond. Check your connection and try again.");
    }
    throw new ApiError("NETWORK_ERROR", "Couldn’t reach GooCart right now. Check your connection and try again.");
  } finally {
    clearTimeout(timeout);
  }
}

export function apiGet<T>(path: string, params?: Record<string, string | number | boolean | undefined>, timeoutMs?: number): Promise<T> {
  return request<T>(path, { method: "GET", params, timeoutMs });
}

export function apiGetWithHeaders<T>(path: string, params: Record<string, string | number | boolean | undefined> | undefined, headers: Record<string, string>, timeoutMs?: number): Promise<T> {
  return request<T>(path, { method: "GET", params, headers, timeoutMs });
}

export function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });
}

export function apiPostWithHeaders<T>(path: string, body: unknown, headers: Record<string, string>): Promise<T> {
  return request<T>(path, { method: "POST", body: JSON.stringify(body), headers });
}

export function apiPatch<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, { method: "PATCH", body: body === undefined ? undefined : JSON.stringify(body) });
}

export function apiDelete<T>(path: string): Promise<T> {
  return request<T>(path, { method: "DELETE" });
}

/** Upload multipart form data while preserving the authenticated session. */
export function apiUpload<T>(path: string, body: FormData): Promise<T> {
  return request<T>(path, { method: "POST", body });
}

/**
 * POST with an explicit Authorization header, bypassing the module-level
 * auth token.  Used for Firebase ID token exchange where the bearer token
 * is the Firebase token, not the Goocart session token.
 */
export function apiPostWithToken<T>(path: string, bearerToken: string, body?: unknown): Promise<T> {
  return request<T>(path, {
    method: "POST",
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { authorization: `Bearer ${bearerToken}` },
  });
}
