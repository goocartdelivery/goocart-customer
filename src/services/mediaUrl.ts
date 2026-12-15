import { API_URL } from "@/config/environment";

/** Resolve backend media paths against the configured API host. */
export function mediaUrl(uri: string | null | undefined): string | undefined {
  if (!uri) return undefined;
  const path = uri.replace(/^https?:\/\/[^/]+/i, "").replace(/^\/+/, "");
  // The production API currently returns legacy commerce asset paths that
  // are not served by this backend. Skip them and let the UI show its fallback.
  if (/^api\/v1\/commerce\/assets\//i.test(path)) return undefined;
  if (/^(https?:|data:|blob:)/i.test(uri)) return uri;
  return new URL(uri.replace(/^\/+/, ""), `${API_URL}/`).toString();
}
