import RazorpayCheckout from "react-native-razorpay";
import type { PaymentMethod } from "@/types";

export type RazorpayPaymentStart = {
  intentId: string;
  keyId: string;
  orderId: string;
  amount: number;
  currency: "INR";
};

export type RazorpayPaymentProof = {
  paymentIntentId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
};

export type RazorpayCustomerPrefill = {
  name?: string | null;
  email?: string | null;
  contact?: string | null;
};

const confirmedPaymentProofs = new Map<string, RazorpayPaymentProof>();

export function getSavedRazorpayProof(key: string): RazorpayPaymentProof | undefined {
  return confirmedPaymentProofs.get(key);
}

export function saveRazorpayProof(key: string, proof: RazorpayPaymentProof): void {
  confirmedPaymentProofs.set(key, proof);
}

export function clearSavedRazorpayProof(key: string): void {
  confirmedPaymentProofs.delete(key);
}

/** Open Razorpay's native checkout using an order created by our backend. */
export async function openRazorpayCheckout(
  payment: RazorpayPaymentStart,
  method: PaymentMethod,
  description: string,
  customer?: RazorpayCustomerPrefill,
): Promise<RazorpayPaymentProof> {
  // The backend returns the public Key ID with each payment intent. Keep the
  // secret exclusively on the server and fail clearly if an intent is invalid.
  if (
    !payment?.intentId?.trim() ||
    !payment?.keyId?.trim() ||
    !payment?.orderId?.trim() ||
    !Number.isSafeInteger(payment?.amount) ||
    payment.amount <= 0 ||
    payment.currency !== "INR"
  ) {
    throw new Error("Secure payment could not start because the payment details are incomplete. Please try again.");
  }

  // Razorpay's Standard Checkout accepts one preselected method string here,
  // not a map of enabled methods. UPI app choices (GPay, PhonePe, Paytm) all
  // enter through the UPI method; Razorpay then offers the available apps.
  const preferredMethod = ["UPI", "GPAY", "PHONEPE", "PAYTM"].includes(method)
    ? "upi"
    : method === "CARD"
      ? "card"
      : method === "NETBANKING"
        ? "netbanking"
        : "wallet";
  const prefill = Object.fromEntries(
    Object.entries({ name: customer?.name, email: customer?.email, contact: customer?.contact })
      .filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].trim().length > 0)
      .map(([key, value]) => [key, value.trim()]),
  );

  try {
    const response = await RazorpayCheckout.open({
      key: payment.keyId,
      order_id: payment.orderId,
      amount: String(payment.amount),
      currency: payment.currency,
      name: "Goocart",
      description,
      ...(Object.keys(prefill).length ? { prefill } : {}),
      // Razorpay applies method preselection only when both contact and email
      // are provided; otherwise leave all enabled methods available.
      ...(prefill.contact && prefill.email ? { method: preferredMethod } : {}),
      theme: { color: "#FF6B35" },
    }) as { razorpay_payment_id?: string; razorpay_signature?: string };

    if (!response.razorpay_payment_id || !response.razorpay_signature) {
      throw new Error("Razorpay did not return a complete payment confirmation.");
    }

    return {
      paymentIntentId: payment.intentId,
      razorpayPaymentId: response.razorpay_payment_id,
      razorpaySignature: response.razorpay_signature,
    };
  } catch (error) {
    const details = error as { description?: string; message?: string };
    throw new Error(details.description || details.message || "Payment was cancelled or could not be completed.");
  }
}
