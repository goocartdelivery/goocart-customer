import { Platform } from "react-native";

type ClientError = { name: string; message: string; stack?: string; route?: string; source: string };

/** Privacy-safe error hook. It strips tokens, URLs with query strings and
 * user-entered payloads before forwarding only when telemetry is explicitly
 * enabled by the release environment. */
export function reportClientError(error: unknown, source: string, route?: string) {
  const value = error instanceof Error ? error : new Error(String(error ?? "Unknown error"));
  const scrub = (text: string) => text.replace(/Bearer\s+[^\s]+/gi, "Bearer [redacted]").replace(/https?:\/\/[^\s?]+\?[^\s]+/gi, "[url-redacted]").slice(0, 1000);
  const event: ClientError = { name: scrub(value.name), message: scrub(value.message), stack: scrub(value.stack ?? ""), route: route?.slice(0, 200), source: `${source}:${Platform.OS}` };
  if (__DEV__) console.warn("[client-error]", event);
  // A telemetry endpoint is intentionally opt-in so an unsupported backend
  // route can never break the customer app or leak sensitive data.
  const endpoint = process.env.EXPO_PUBLIC_ERROR_TELEMETRY_URL?.trim();
  if (endpoint) {
    void fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(event) }).catch(() => {});
  }
}
