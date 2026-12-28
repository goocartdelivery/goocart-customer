import { API_URL } from "@/config/environment";

const IMAGE_KEYS = [
  "url", "src", "secure_url", "secureUrl", "publicUrl", "imageUrl",
  "image_url", "image", "icon", "photo", "thumbnail", "path",
] as const;

/** Resolve any catalog media value against the configured API host. */
export function mediaUrl(value: unknown): string | undefined {
  const uri = readMediaString(value);
  if (!uri) return undefined;
  const trimmed = uri.trim();
  if (!trimmed) return undefined;
  if (/^(data:|blob:)/i.test(trimmed)) return trimmed;
  if (/^https?:/i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      // Admin/local development uploads sometimes persist a localhost URL.
      // A customer device cannot reach that host, so keep the path and use
      // the app's configured API origin instead.
      if (["localhost", "127.0.0.1", "0.0.0.0"].includes(parsed.hostname)) {
        return new URL(`${parsed.pathname}${parsed.search}`, `${API_URL}/`).toString();
      }
      // Avoid mixed-content blocking when an older record uses http on web.
      if (parsed.protocol === "http:" && API_URL.startsWith("https://") && parsed.hostname === new URL(API_URL).hostname) {
        parsed.protocol = "https:";
        return parsed.toString();
      }
      return trimmed;
    } catch {
      return undefined;
    }
  }
  // Legacy /api/v1/commerce/assets paths are served by the backend and must
  // not be discarded; they are still used by older catalog records.
  return new URL(trimmed.replace(/^\/+/, ""), `${API_URL}/`).toString();
}

function readMediaString(value: unknown, depth = 0): string | undefined {
  if (depth > 3 || value == null) return undefined;
  if (typeof value === "string") return value;
  if (typeof value !== "object" || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  for (const key of IMAGE_KEYS) {
    const found = readMediaString(record[key], depth + 1);
    if (found) return found;
  }
  return undefined;
}
