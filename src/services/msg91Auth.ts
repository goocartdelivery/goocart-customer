/**
 * Server-proxied MSG91 OTP flow. MSG91 credentials and provider IP checks stay
 * on the backend; the mobile client only tracks the request id and phone.
 */
import { apiPost } from "@/services/apiClient";

let pendingReqId: string | null = null;
let pendingPhone: string | null = null;
let pendingAccessToken: string | null = null;

type SendResponse = { reqId: string; phone: string };

export function normalizeMsg91Phone(phoneNumber: string): string {
  let cleaned = phoneNumber.trim().replace(/[\s\-()]/g, "");
  if (/^0[6-9]\d{9}$/.test(cleaned)) cleaned = cleaned.slice(1);
  if (/^[6-9]\d{9}$/.test(cleaned)) return "+91" + cleaned;
  if (/^91[6-9]\d{9}$/.test(cleaned)) return "+" + cleaned;
  if (cleaned.startsWith("+")) return cleaned;
  return "+91" + cleaned;
}

export async function sendMsg91Otp(phoneNumber: string): Promise<{ delivered: boolean; message: string }> {
  const phone = normalizeMsg91Phone(phoneNumber);
  if (pendingReqId && pendingPhone === phone) {
    try {
      await retryMsg91Otp();
      return { delivered: true, message: "Verification code resent via SMS" };
    } catch {
      // A stale provider request id can no longer be retried; request a new OTP.
    }
  }
  const result = await apiPost<SendResponse>("/api/v1/auth/msg91/send", { phone });
  pendingReqId = result.reqId;
  pendingPhone = result.phone || phone;
  pendingAccessToken = null;
  return { delivered: true, message: "Verification code sent via SMS" };
}

export async function retryMsg91Otp(): Promise<void> {
  if (!pendingReqId) throw new Error("No pending OTP to resend. Request a new code.");
  await apiPost("/api/v1/auth/msg91/retry", { reqId: pendingReqId });
}

export function getPendingMsg91ReqId(): string | null { return pendingReqId; }
export function getPendingMsg91Phone(): string | null { return pendingPhone; }
export function setPendingMsg91AccessToken(token: string | null) { pendingAccessToken = token; }
export function getPendingMsg91AccessToken(): string | null { return pendingAccessToken; }
export function clearPendingMsg91Otp() {
  pendingReqId = null;
  pendingPhone = null;
  pendingAccessToken = null;
}
/** @deprecated kept for older store call sites during migration */
export function setPendingMsg91Otp(reqId: string, phone: string) {
  pendingReqId = reqId;
  pendingPhone = phone;
}