import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { ScreenHeader } from "@/components/ScreenHeader";
import { PrimaryButton } from "@/components/PrimaryButton";
import { EmptyState } from "@/components/EmptyState";
import { colors, radius, spacing, typography } from "@/theme";
import { useCartBill, useCartStore } from "@/store/useCartStore";
import { useSelectedAddress } from "@/store/useAddressStore";
import { useOrderStore } from "@/store/useOrderStore";
import { useAuthStore } from "@/store/useAuthStore";
import { PaymentMethod, Restaurant } from "@/types";
import { restaurantService } from "@/services/RestaurantService";
import { ApiError } from "@/services/apiClient";
import { GooCartLoader } from "@/components/GooCartLoader";
import { PaymentMethodIcon } from "@/components/PaymentMethodIcon";

const METHOD_LABEL: Record<PaymentMethod, string> = {
  UPI: "UPI",
  GPAY: "Google Pay",
  PHONEPE: "PhonePe",
  PAYTM: "Paytm",
  CARD: "Cards",
  NETBANKING: "Net Banking",
  WALLET: "Wallet",
  COD: "Cash on Delivery",
};
const PAYMENT_METHOD_IDS = Object.keys(METHOD_LABEL) as PaymentMethod[];

type Stage = "idle" | "creating" | "create_failed";

function friendlyPaymentError(error: unknown) {
  const raw = error instanceof Error ? error.message : String(error ?? "");
  const fallback = "We couldn't complete secure payment. No order was placed. Please try again.";

  // The API/Razorpay adapter can return a JSON envelope. Never show that
  // implementation detail to a customer (it may contain provider metadata or
  // the literal string \"undefined\").
  try {
    type ProviderError = { code?: string; reason?: string; description?: string };
    const parsed = JSON.parse(raw) as { error?: ProviderError } & ProviderError;
    const providerError = (parsed?.error ?? parsed) as ProviderError;
    const reason = String(providerError?.reason ?? "").toLowerCase();
    const code = String(providerError?.code ?? "").toLowerCase();
    if (reason.includes("cancel") || code.includes("cancel")) {
      return "Payment was cancelled. No order was placed.";
    }
    if (reason.includes("payment") || code.includes("payment") || code === "bad_request_error") {
      return "Razorpay could not authenticate this payment. No order was placed. Try another payment method or try again.";
    }
    return fallback;
  } catch {
    if (/cancel/i.test(raw)) return "Payment was cancelled. No order was placed.";
    if (/razorpay|payment|checkout/i.test(raw)) return fallback;
    return raw.trim() || fallback;
  }
}

export default function PaymentScreen() {
  const insets = useSafeAreaInsets();
  const { method } = useLocalSearchParams<{ method: PaymentMethod }>();
  const selectedMethod: PaymentMethod = PAYMENT_METHOD_IDS.includes(method as PaymentMethod) ? (method as PaymentMethod) : "UPI";
  const [stage, setStage] = useState<Stage>("idle");
  const [error, setError] = useState("");
  // Generated once per visit to this screen and reused across every retry
  // for this same checkout attempt — a double-tap or a retry after a
  // dropped response resolves to the one order the backend already created
  // (spec section 48), rather than creating a duplicate.
  const idempotencyKey = useMemo(() => `${Date.now()}-${Math.random().toString(36).slice(2)}`, []);

  const restaurantId = useCartStore((s) => s.restaurantId);
  const items = useCartStore((s) => s.items);
  const couponCode = useCartStore((s) => s.couponCode);
  const instructions = useCartStore((s) => s.instructions);
  const bill = useCartBill();
  const clearCart = useCartStore((s) => s.clear);

  const address = useSelectedAddress();
  const createOrder = useOrderStore((s) => s.createOrder);
  const user = useAuthStore((s) => s.user);
  const hasHydrated = useAuthStore((s) => s.hasHydrated);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [restaurantLoading, setRestaurantLoading] = useState(Boolean(restaurantId));
  const autoLaunchAttempted = useRef(false);

  useEffect(() => {
    if (!restaurantId) {
      setRestaurantLoading(false);
      return;
    }
    let cancelled = false;
    setRestaurantLoading(true);
    restaurantService
      .getRestaurantWithMenu(restaurantId)
      .then((data) => {
        if (!cancelled) setRestaurant(data?.restaurant ?? null);
      })
      .catch(() => {
        if (!cancelled) setRestaurant(null);
      })
      .finally(() => {
        if (!cancelled) setRestaurantLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [restaurantId]);

  const placeOrder = useCallback(async () => {
    if (!restaurantId || !restaurant || !address || items.length === 0) {
      setError(!address ? "Add or select a delivery address before placing the order." : "Your cart or restaurant details are no longer available. Please refresh and try again.");
      setStage("create_failed");
      return;
    }
    setStage("creating");
    setError("");
    try {
      const bannerId = useCartStore.getState().bannerId;
      const order = await createOrder({
        restaurantId: restaurant.id,
        items,
        deliveryAddress: address as unknown as Record<string, unknown>,
        instructions,
        couponCode: couponCode ?? undefined,
        tip: bill.tip,
        paymentMethod: selectedMethod,
        idempotencyKey,
        bannerId,
        paymentPrefill: {
          name: user?.name || address.contactName,
          email: user?.email,
          contact: user?.phone || address.contactPhone,
        },
      });
      clearCart();
      router.replace({ pathname: "/orders/[id]/confirmation", params: { id: order.id } });
    } catch (e) {
      setError(friendlyPaymentError(e instanceof ApiError || e instanceof Error ? e : undefined));
      setStage("create_failed");
    }
  }, [restaurantId, restaurant, address, items, setError, setStage, createOrder, instructions, couponCode, bill.tip, selectedMethod, idempotencyKey, user, clearCart]);

  const continueCheckout = () => void placeOrder();

  // The checkout screen already collected the customer's payment choice.
  // Launch the native Razorpay sheet as soon as the payment handoff screen is
  // ready, instead of requiring a second tap that can look like a dead end.
  useEffect(() => {
    if (
      selectedMethod === "COD" ||
      !hasHydrated ||
      !user ||
      !restaurantId ||
      restaurantLoading ||
      autoLaunchAttempted.current
    ) return;
    autoLaunchAttempted.current = true;
    void placeOrder();
  }, [selectedMethod, hasHydrated, user, restaurantId, restaurantLoading, placeOrder]);

  if (stage === "creating") {
    return (
      <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
        <ScreenHeader title="Payment" />
        <View style={styles.center}>
          <GooCartLoader compact label={selectedMethod === "COD" ? "Placing your order…" : "Opening secure payment…"} />
        </View>
      </SafeAreaView>
    );
  }

  if (stage === "create_failed") {
    return (
      <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
        <ScreenHeader title="Payment" />
        <EmptyState icon="alert" title="Checkout couldn't be completed" copy={error || "We couldn't complete this order. If you completed a payment, retry once to confirm the order."} />
        <View style={[styles.footer, { paddingBottom: Math.max(spacing.xl, insets.bottom + spacing.sm) }]}>
          <PrimaryButton label="Try Again" onPress={() => { autoLaunchAttempted.current = false; void placeOrder(); }} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
        <ScreenHeader title="Payment" subtitle={`Preferred: ${METHOD_LABEL[selectedMethod]}`} />
      <View style={styles.content}>
        <View style={styles.card}>
          <View style={styles.paymentTitleRow}><PaymentMethodIcon method={selectedMethod} size={42} /><View style={{ flex: 1, gap: 3 }}><Text style={typography.h3}>Paying via {METHOD_LABEL[selectedMethod]}</Text><Text style={styles.copy}>Selected method opens inside Razorpay</Text></View></View>
          <Text style={styles.copy}>Amount to pay: ₹{bill.total}</Text>
        </View>

        {selectedMethod === "COD" ? (
          <Text style={styles.copy}>Pay in cash when your order is delivered. No online payment is required.</Text>
        ) : (
          <View style={styles.demoBox}>
            <Text style={styles.demoLabel}>SECURE RAZORPAY CHECKOUT</Text>
            <Text style={styles.copy}>Your final payable amount is confirmed by Goocart before the payment window opens. Your order is placed only after Razorpay confirms the payment.</Text>
            <View style={styles.acceptedRow}><Text style={styles.acceptedLabel}>Available in Razorpay</Text><View style={styles.acceptedIcons}>{(["UPI", "GPAY", "PHONEPE", "PAYTM", "CARD"] as PaymentMethod[]).map((item) => <PaymentMethodIcon key={item} method={item} size={30} />)}</View></View>
          </View>
        )}
      </View>

      <View style={[styles.footer, { gap: spacing.sm, paddingBottom: Math.max(spacing.xl, insets.bottom + spacing.sm) }]}>
        {selectedMethod === "COD" ? (
          <PrimaryButton label={`Place Order • ₹${bill.total}`} onPress={continueCheckout} />
        ) : (
          <PrimaryButton label={`Pay ₹${bill.total} with Razorpay`} onPress={continueCheckout} />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.xl, gap: spacing.lg },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.lg, gap: 4 },
  paymentTitleRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  copy: { ...typography.body, color: colors.muted },
  demoBox: { backgroundColor: colors.warningMuted, borderRadius: radius.md, padding: spacing.lg, gap: spacing.xs },
  demoLabel: { ...typography.captionStrong, color: colors.warning, letterSpacing: 1 },
  acceptedRow: { marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: "rgba(0,0,0,0.08)", gap: spacing.sm },
  acceptedLabel: { ...typography.captionStrong, color: colors.text },
  acceptedIcons: { flexDirection: "row", gap: spacing.xs, alignItems: "center" },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, padding: spacing.xl, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.sm, paddingHorizontal: spacing.xl },
  processingText: { ...typography.body, color: colors.muted },
  failIcon: { fontSize: 48, color: colors.error, fontWeight: "800" },
});
