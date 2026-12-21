/** MSG91 native OTP Widget flow shared with the Vendor and Partner apps. */
import { Platform } from "react-native";

// The published widget entry point is TypeScript source (not declarations)
// and contains strict-mode errors in its own package. Keep the runtime SDK
// call behind a small, checked local interface so those upstream errors do
// not leak into the Customer app's typecheck.
type Msg91Widget = {
  initializeWidget(widgetId: string, tokenAuth: string): Promise<unknown>;
  sendOTP(input: { identifier: string }): Promise<unknown>;
  retryOTP(input: { reqId: string }): Promise<unknown>;
  verifyOTP(input: { reqId: string; otp: string }): Promise<unknown>;
};
// eslint-disable-next-line @typescript-eslint/no-require-imports -- keep the upstream TS source out of app typechecking.
const OTPWidget = (require("@msg91comm/sendotp-react-native") as { OTPWidget: Msg91Widget }).OTPWidget;

const WIDGET_ID = process.env.EXPO_PUBLIC_MSG91_WIDGET_ID?.trim() ?? "";
const TOKEN_AUTH = process.env.EXPO_PUBLIC_MSG91_TOKEN_AUTH?.trim() ?? "";

let initialized = false;
let pendingReqId: string | null = null;
let pendingPhone: string | null = null;
let pendingAccessToken: string | null = null;

type Msg91Response = {
  type?: string;
  message?: string;
  "access-token"?: string;
  invisibleVerified?: boolean;
  hasError?: boolean;
};

export function normalizeMsg91Phone(phoneNumber: string): string {
  let cleaned = phoneNumber.trim().replace(/[\s\-()]/g, "");
  if (/^0[6-9]\d{9}$/.test(cleaned)) cleaned = cleaned.slice(1);
  if (/^[6-9]\d{9}$/.test(cleaned)) return "+91" + cleaned;
  if (/^91[6-9]\d{9}$/.test(cleaned)) return "+" + cleaned;
  if (cleaned.startsWith("+")) return cleaned;
  return "+91" + cleaned;
}

export function toMsg91MobileIdentifier(phoneNumber: string): string {
  return normalizeMsg91Phone(phoneNumber).replace(/\D/g, "");
}

function ensureConfigured() {
  if (!WIDGET_ID || !TOKEN_AUTH) {
    throw new Error("MSG91 is not configured. Set EXPO_PUBLIC_MSG91_WIDGET_ID and EXPO_PUBLIC_MSG91_TOKEN_AUTH, then rebuild the app.");
  }
  if (Platform.OS === "web") {
    throw new Error("MSG91 OTP requires the iOS or Android app.");
  }
}

export async function initMsg91Widget(): Promise<void> {
  if (initialized || Platform.OS === "web" || !WIDGET_ID || !TOKEN_AUTH) return;
  await OTPWidget.initializeWidget(WIDGET_ID, TOKEN_AUTH);
  initialized = true;
}

function assertSuccess(response: Msg91Response | undefined, fallback: string) {
  if (!response || response.type === "error" || response.hasError) {
    const reason = typeof response?.message === "string" && response.message ? response.message : fallback;
    throw new Error(reason);
  }
}

export async function sendMsg91Otp(phoneNumber: string): Promise<{
  delivered: boolean;
  message: string;
  invisibleVerified?: boolean;
}> {
  ensureConfigured();
  await initMsg91Widget();

  const phone = normalizeMsg91Phone(phoneNumber);
  const response = (await OTPWidget.sendOTP({ identifier: toMsg91MobileIdentifier(phone) })) as Msg91Response;
  assertSuccess(response, "Could not send verification code");

  const accessToken = String(response["access-token"] ?? "").trim();
  if (response.invisibleVerified && accessToken) {
    pendingPhone = phone;
    pendingAccessToken = accessToken;
    pendingReqId = null;
    return { delivered: true, message: "Verified automatically", invisibleVerified: true };
  }

  const reqId = String(response.message ?? "").trim();
  if (!reqId) throw new Error("MSG91 did not return an OTP request id");
  pendingReqId = reqId;
  pendingPhone = phone;
  pendingAccessToken = null;
  return { delivered: true, message: "Verification code sent via SMS" };
}

export async function retryMsg91Otp(): Promise<void> {
  ensureConfigured();
  await initMsg91Widget();
  if (!pendingReqId) throw new Error("No pending OTP to resend. Request a new code.");
  const response = (await OTPWidget.retryOTP({ reqId: pendingReqId })) as Msg91Response;
  assertSuccess(response, "Could not resend verification code");
}

export async function confirmMsg91Otp(code: string): Promise<{ accessToken: string; phone: string }> {
  ensureConfigured();
  await initMsg91Widget();

  if (pendingAccessToken && pendingPhone) {
    return { accessToken: pendingAccessToken, phone: pendingPhone };
  }
  if (!pendingReqId || !pendingPhone) {
    throw new Error("No pending OTP verification found. Please request a new code.");
  }

  const trimmed = code.trim();
  if (!trimmed) throw new Error("Please enter the verification code.");

  const response = (await OTPWidget.verifyOTP({ reqId: pendingReqId, otp: trimmed })) as Msg91Response;
  assertSuccess(response, "That code is incorrect or has expired");

  const accessToken = String(response.message ?? response["access-token"] ?? "").trim();
  if (!accessToken) throw new Error("MSG91 did not return a verified access token");
  pendingAccessToken = accessToken;
  return { accessToken, phone: pendingPhone };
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
