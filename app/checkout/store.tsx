import { useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Redirect, router } from "expo-router";
import { ScreenHeader } from "@/components/ScreenHeader";
import { PrimaryButton } from "@/components/PrimaryButton";
import { AddressCard } from "@/components/AddressCard";
import { RemoteImage } from "@/components/RemoteImage";
import { Icon, IconName } from "@/components/Icon";
import { colors, radius, spacing, typography } from "@/theme";
import { useStoreCartBill, useStoreCartStore } from "@/store/useStoreCartStore";
import { useSelectedAddress } from "@/store/useAddressStore";
import { useAuthStore } from "@/store/useAuthStore";
import { useLocationStore } from "@/store/useLocationStore";
import { serviceOrderService } from "@/services/ServiceOrderService";
import { PaymentMethod } from "@/types";

const PAYMENT_METHODS: { id: PaymentMethod; label: string }[] = [
  { id: "UPI", label: "UPI" },
  { id: "CARD", label: "Credit or debit card" },
  { id: "NETBANKING", label: "Net Banking" },
  { id: "WALLET", label: "Wallet" },
  { id: "COD", label: "Cash on Delivery" },
];
const PAYMENT_META: Partial<Record<PaymentMethod, { icon: IconName; helper: string }>> = {
  UPI: { icon: "upi", helper: "Choose an available UPI app in Razorpay" },
  CARD: { icon: "card", helper: "Credit or debit card" },
  NETBANKING: { icon: "bank", helper: "Pay from your bank" },
  WALLET: { icon: "wallet", helper: "Supported wallets in Razorpay" },
  COD: { icon: "cash", helper: "Pay at the door" },
};

export default function StoreCheckoutScreen() {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const items = useStoreCartStore((s) => s.items);
  const tip = useStoreCartStore((s) => s.tip);
  const comboPack = useStoreCartStore((s) => s.comboPack);
  const bannerId = useStoreCartStore((s) => s.bannerId);
  const clear = useStoreCartStore((s) => s.clear);
  const bill = useStoreCartBill();
  const selectedAddress = useSelectedAddress();
  const location = useLocationStore((s) => s.selected);
  const storeName = new Set(items.map((item) => item.vendorId).filter(Boolean)).size <= 1
    ? items.find((item) => item.vendorName?.trim())?.vendorName?.trim() || "GooCart Store"
    : "Multiple stores";

  const [method, setMethod] = useState<PaymentMethod>("UPI");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [prescriptionProvided, setPrescriptionProvided] = useState(false);
  const idempotencyKey = useMemo(() => `${Date.now()}-${Math.random().toString(36).slice(2)}`, []);

  if (!user) return <Redirect href={{ pathname: "/login", params: { returnTo: "/checkout/store" } }} />;
  if (items.length === 0) return <Redirect href="/(tabs)/cart" />;

  const address = selectedAddress ?? location;
  const storeError = /different stores|another store|selected location/i.test(error);

  // Rx medicines (service "Medicine" with prescriptionRequired) are delivered
  // only against a valid prescription. The user must attest they hold one —
  // the server re-checks it and rejects the whole order with
  // PRESCRIPTION_REQUIRED otherwise, so this flag is never trusted alone.
  const hasRxItems = items.some((i) => i.prescriptionRequired);

  const placeOrder = async () => {
    if (!address) {
      setError("Add or select a delivery address before placing the order.");
      router.push("/checkout/address");
      return;
    }
    if (hasRxItems && !prescriptionProvided) {
      setError("Prescription medicines in your cart require a valid prescription. Confirm you have one to continue.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      // Revalidate persisted lines against the catalog for the selected
      // location/branch before starting a payment or placing a COD order.
      const services = [...new Set(items.map((item) => item.service))];
      const catalogs = await Promise.allSettled(services.map((service) => serviceOrderService.products(service)));
      const currentVendorByProduct = new Map<string, string>();
      const checkedServices = new Set<string>();
      catalogs.forEach((catalog, index) => {
        if (catalog.status !== "fulfilled") return;
        checkedServices.add(services[index]);
        for (const product of catalog.value) currentVendorByProduct.set(product.id, product.vendorId);
      });
      const unavailable = items.find((item) => checkedServices.has(item.service) && !currentVendorByProduct.has(item.productId));
      if (unavailable) throw new Error(`${unavailable.name} is no longer available at your selected location. Edit your store cart before checkout.`);
      const resolvedVendors = new Set(items.map((item) => currentVendorByProduct.get(item.productId) || item.vendorId).filter(Boolean));
      if (resolvedVendors.size > 1) {
        const primaryVendor = [...resolvedVendors][0];
        const ownerOf = (item: typeof items[number]) => currentVendorByProduct.get(item.productId) || item.vendorId;
        const names = items.filter((item) => ownerOf(item) && ownerOf(item) !== primaryVendor).slice(0, 3).map((item) => item.name).join(", ");
        const comboVendors = new Set(items.filter((item) => item.comboPackId).map(ownerOf).filter(Boolean));
        throw new Error(comboVendors.size > 1
          ? `This vegetable combo contains products from different stores, including ${names}. Remove it and select vegetables from one store.`
          : `These products are from another store: ${names}. Remove them from this cart or place a separate order.`);
      }
      const order = await serviceOrderService.place({
        service: items[0].service,
        items: items.map((i) => ({ productId: i.productId, quantity: i.quantity, ...(i.variantId ? { variantId: i.variantId } : {}) })),
        tip,
        address,
        paymentMethod: method,
        idempotencyKey,
        prescriptionProvided,
        ...(comboPack?.comboOfferId
          ? { comboOfferId: comboPack.comboOfferId, comboProductIds: comboPack.productIds }
          : comboPack?.bannerId || bannerId
            ? { bannerId: comboPack?.bannerId ?? bannerId }
            : {}),
      }, {
        name: user.name,
        email: user.email,
        contact: user.phone || ("contactPhone" in address ? address.contactPhone : undefined),
      });
      clear();
      Alert.alert("Order Confirmed", `${order.reference} has been placed for ₹${order.total}.`, [
        { text: "View orders", onPress: () => router.replace("/(tabs)/activity") },
      ]);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Could not place this order.";
      setError(message === "Place separate orders for different stores."
        ? "This cart contains products from different stores. Edit the cart so one store fulfills the order; if the combo itself mixes stores, remove it and choose vegetables from one store."
        : message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title="Store Checkout" subtitle={storeName} />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.deliveryCard}>
          <View style={styles.deliveryIcon}><Icon name="time" size={22} color="#0F8A3C" /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.deliveryTitle}>Delivery updates</Text>
            <Text style={styles.deliveryCopy}>Track your order after it is confirmed</Text>
          </View>
          <View style={styles.deliveryBike}><Icon name="bike" size={23} color={colors.primary} /></View>
        </View>
        <Section title="Delivery Address" action={{ label: "Change", onPress: () => router.push("/checkout/address") }}>
          {selectedAddress ? <AddressCard address={selectedAddress} selected onPress={() => router.push("/checkout/address")} /> : <PrimaryButton label="+ Add Delivery Address" variant="outline" onPress={() => router.push("/checkout/address")} />}
        </Section>

        <Section title="Order Summary" action={{ label: "Edit cart", onPress: () => router.push("/(tabs)/cart") }}>
          {items.map((i) => (
            <View key={i.lineId} style={styles.summaryRow}>
              <RemoteImage uri={i.imageUrl} fallbackLabel={i.name} style={styles.productPhoto} />
              <View style={styles.summaryInfo}>
                <Text style={styles.summaryName} numberOfLines={2}>{i.name}</Text>
                <Text style={styles.summaryMeta} numberOfLines={1}>{i.variantName || i.unit || "Store item"} · Qty {i.quantity}</Text>
                {i.comboPackId ? <Text style={styles.comboMeta}>Included in combo</Text> : null}
              </View>
              <Text style={[styles.summaryPrice, i.comboPackId ? { color: colors.success } : null]}>
                {i.comboPackId ? "Included" : `₹${i.lineTotal}`}
              </Text>
            </View>
          ))}
          {storeError ? <View accessibilityRole="alert" style={styles.paymentError}>
            <Icon name="alert" size={18} color={colors.error} />
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Text style={styles.error}>{error}</Text>
              <Pressable accessibilityRole="button" onPress={() => router.push("/(tabs)/cart")}><Text style={styles.action}>Edit store cart</Text></Pressable>
            </View>
          </View> : null}
        </Section>

        <Section title="Payment Method">
          <View style={styles.methodGrid}>
          {PAYMENT_METHODS.map((m) => (
            <Pressable key={m.id} accessibilityRole="radio" accessibilityState={{ selected: method === m.id }} style={[styles.methodCard, method === m.id && styles.methodCardActive]} onPress={() => setMethod(m.id)}>
              <View style={[styles.methodIcon, method === m.id && styles.methodIconActive]}><Icon name={(PAYMENT_META[m.id] ?? PAYMENT_META.UPI)!.icon} size={19} color={method === m.id ? colors.primary : colors.muted} /></View>
              <View style={styles.methodCopy}>
                <Text style={styles.methodTitle} numberOfLines={1}>{m.label}</Text>
                <Text style={styles.methodHelper} numberOfLines={1}>{(PAYMENT_META[m.id] ?? PAYMENT_META.UPI)!.helper}</Text>
              </View>
              <View style={[styles.methodRadio, method === m.id && styles.methodRadioActive]}>{method === m.id ? <View style={styles.methodRadioDot} /> : null}</View>
            </Pressable>
          ))}
          </View>
        </Section>
        {error && !storeError ? (
          <View accessibilityRole="alert" style={styles.paymentError}>
            <Icon name="alert" size={18} color={colors.error} />
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Text style={styles.error}>{error}</Text>
            </View>
          </View>
        ) : null}

        {hasRxItems ? (
          <View style={styles.section}>
            <View style={styles.rxHeader}>
              <Text style={styles.rxTitle}>Rx · Prescription medicines</Text>
              <Text style={styles.rxCopy}>
                Your cart contains prescription-only medicines. These are delivered only against a valid prescription.
              </Text>
            </View>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: prescriptionProvided }} onPress={() => setPrescriptionProvided((v) => !v)} style={styles.rxRow}>
              <View style={[styles.rxCheck, prescriptionProvided && styles.rxCheckActive]}>
                {prescriptionProvided ? <Text style={styles.rxCheckTick}>✓</Text> : null}
              </View>
              <Text style={styles.rxRowText}>I have a valid prescription for these medicines.</Text>
            </Pressable>
          </View>
        ) : null}

        <Section title="Bill Details">
          <BillRow label={bill.couponDiscount > 0 ? "Items total" : "Item Total"} value={bill.itemTotal} />
          {bill.couponDiscount > 0 ? <BillRow label="Vegetable combo discount" value={bill.couponDiscount} discount /> : null}
          <BillRow label="Delivery Fee" value={bill.deliveryFee} />
          <BillRow label="Platform Fee" value={bill.platformFee} />
          <BillRow label="Taxes" value={bill.taxes} />
          {bill.tip > 0 ? <BillRow label="Tip" value={bill.tip} /> : null}
          <View style={styles.divider} />
          <BillRow label="To Pay" value={bill.total} strong />
          {bill.couponDiscount > 0 ? <Text style={styles.savings}>You saved ₹{bill.couponDiscount} on this order!</Text> : null}
        </Section>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom + spacing.sm, spacing.lg) }]}>
        <View style={styles.footerAmount}><Text style={styles.footerLabel}>TOTAL AMOUNT</Text><Text style={styles.footerTotal}>₹{bill.total}</Text></View>
        <View style={styles.footerAction}>
          <PrimaryButton
            label={busy ? (method === "COD" ? "Placing order…" : "Opening Razorpay…") : method === "COD" ? "Place Order  →" : `Pay ₹${bill.total} securely  →`}
            onPress={() => void placeOrder()}
            disabled={busy}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

function Section({ title, action, children }: { title: string; action?: { label: string; onPress: () => void }; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={typography.h3}>{title}</Text>
        {action ? (
          <Text onPress={action.onPress} style={styles.action}>
            {action.label}
          </Text>
        ) : null}
      </View>
      <View style={{ gap: spacing.sm }}>{children}</View>
    </View>
  );
}

function BillRow({ label, value, strong, discount }: { label: string; value: number; strong?: boolean; discount?: boolean }) {
  return (
    <View style={styles.billRow}>
      <Text style={strong ? typography.bodyStrong : typography.body}>{label}</Text>
      <Text style={[strong ? typography.bodyStrong : typography.body, discount && styles.discountValue]}>{discount ? "−" : ""}₹{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.md, paddingBottom: 120 },
  section: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  action: { ...typography.captionStrong, color: colors.primary },
  error: { ...typography.caption, color: colors.error },
  paymentError: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, borderWidth: 1, borderColor: "#F3C7C4", borderRadius: radius.md, backgroundColor: "#FFF2F1", padding: spacing.md },
  deliveryCard: { minHeight: 82, flexDirection: "row", alignItems: "center", gap: spacing.md, borderRadius: radius.xl, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, backgroundColor: "#E8F8EF", borderWidth: 1, borderColor: "#C9EFD7" },
  deliveryIcon: { width: 42, height: 42, borderRadius: 15, backgroundColor: "#D5F3E1", alignItems: "center", justifyContent: "center" },
  deliveryTitle: { ...typography.bodyStrong, color: "#08733A" },
  deliveryCopy: { ...typography.caption, color: colors.muted, marginTop: 2 },
  deliveryBike: { width: 42, height: 42, borderRadius: 21, backgroundColor: "#D5F3E1", alignItems: "center", justifyContent: "center" },
  summaryRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.xs },
  productPhoto: { width: 58, height: 58, borderRadius: radius.md },
  summaryInfo: { flex: 1, gap: 3 },
  summaryName: { ...typography.bodyStrong, flex: 1 },
  summaryMeta: { ...typography.caption, color: colors.muted },
  comboMeta: { ...typography.captionStrong, color: colors.success, fontSize: 10 },
  summaryPrice: { ...typography.bodyStrong },
  methodGrid: { gap: spacing.sm },
  methodCard: { minHeight: 64, flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.md, backgroundColor: colors.surface },
  methodCardActive: { borderColor: colors.primary, borderWidth: 1.5, backgroundColor: "#FFF8F4" },
  methodIcon: { width: 30, height: 30, borderRadius: 9, backgroundColor: "#F3F5F7", alignItems: "center", justifyContent: "center" },
  methodIconActive: { backgroundColor: colors.primaryMuted },
  methodCopy: { flex: 1, gap: 2 },
  methodRadio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  methodRadioActive: { borderColor: colors.primary },
  methodRadioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  methodTitle: { ...typography.bodyStrong, fontSize: 13 },
  methodHelper: { ...typography.caption, color: colors.muted, fontSize: 10 },
  billRow: { flexDirection: "row", justifyContent: "space-between" },
  discountValue: { color: colors.success },
  savings: { ...typography.captionStrong, color: colors.success },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.xs },
  rxHeader: { gap: 2 },
  rxTitle: { fontSize: 12, fontWeight: "800", color: "#0E9F6E", letterSpacing: 0.2 },
  rxCopy: { ...typography.caption, fontSize: 11, color: "#396053", lineHeight: 15 },
  rxRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, marginTop: spacing.xs },
  rxCheck: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: "#0E9F6E",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  rxCheckActive: { backgroundColor: "#0E9F6E" },
  rxCheckTick: { color: colors.white, fontSize: 14, fontWeight: "900" },
  rxRowText: { ...typography.body, fontSize: 13, flex: 1 },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xl, flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  footerAmount: { minWidth: 95, gap: 2 },
  footerLabel: { ...typography.captionStrong, color: colors.muted, fontSize: 9, letterSpacing: 0.8 },
  footerTotal: { ...typography.h2, fontSize: 21 },
  footerAction: { flex: 1 },
});
