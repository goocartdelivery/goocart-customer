import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, router } from "expo-router";
import { ScreenHeader } from "@/components/ScreenHeader";
import { PrimaryButton } from "@/components/PrimaryButton";
import { AddressCard } from "@/components/AddressCard";
import { Icon } from "@/components/Icon";
import { RemoteImage } from "@/components/RemoteImage";
import { colors, radius, spacing, typography } from "@/theme";
import { useCartBill, useCartItemCount, useCartStore } from "@/store/useCartStore";
import { useSelectedAddress } from "@/store/useAddressStore";
import { useAuthStore } from "@/store/useAuthStore";
import { PaymentMethod, Restaurant } from "@/types";
import { restaurantService } from "@/services/RestaurantService";
import { useFoodGiftReward } from "@/hooks/useFoodGiftReward";
import { productFallbackEmoji } from "@/utils/productVisuals";
import { PaymentMethodIcon } from "@/components/PaymentMethodIcon";

const PAYMENT_METHODS: { id: PaymentMethod; label: string }[] = [
  { id: "UPI", label: "UPI" },
  { id: "GPAY", label: "Google Pay" },
  { id: "PHONEPE", label: "PhonePe" },
  { id: "PAYTM", label: "Paytm" },
  { id: "CARD", label: "Cards" },
  { id: "NETBANKING", label: "Net Banking" },
  { id: "WALLET", label: "Wallet" },
  { id: "COD", label: "Cash on Delivery" },
];

export default function CheckoutScreen() {
  const user = useAuthStore((s) => s.user);
  const restaurantId = useCartStore((s) => s.restaurantId);
  const restaurantName = useCartStore((s) => s.restaurantName);
  const cartItems = useCartStore((s) => s.items);
  const totalItems = useCartItemCount();
  const couponCode = useCartStore((s) => s.couponCode);
  const instructions = useCartStore((s) => s.instructions);
  const bill = useCartBill();
  const foodGift = useFoodGiftReward(restaurantId, bill.itemTotal);

  const selectedAddress = useSelectedAddress();
  const [error, setError] = useState("");

  const [method, setMethod] = useState<PaymentMethod>("UPI");

  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);

  useEffect(() => {
    if (!restaurantId) return;
    let cancelled = false;
    restaurantService
      .getRestaurantWithMenu(restaurantId)
      .then((data) => {
        if (!cancelled) setRestaurant(data?.restaurant ?? null);
      })
      .catch(() => {
        if (!cancelled) setRestaurant(null);
      });
    return () => {
      cancelled = true;
    };
  }, [restaurantId]);

  const continueToPayment = () => {
    if (!selectedAddress) {
      setError("Add or select a delivery address before placing the order.");
      router.push("/checkout/address");
      return;
    }
    setError("");
    router.push({ pathname: "/checkout/payment", params: { method } });
  };

  // Defensive: cart.tsx already gates entry to this screen, but a guest
  // could still land here via a stale deep link or by signing out on the
  // payment screen in another tab. Placing an order always requires auth.
  if (!user) return <Redirect href={{ pathname: "/login", params: { returnTo: "/checkout" } }} />;

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <ScreenHeader title="Checkout" subtitle={restaurantName ?? undefined} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Section title="Delivery Address" action={{ label: "Change", onPress: () => router.push("/checkout/address") }}>
          {selectedAddress ? (
            <AddressCard address={selectedAddress} selected />
          ) : (
            <PrimaryButton label="+ Add Delivery Address" variant="outline" onPress={() => router.push("/checkout/address")} />
          )}
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </Section>

        {restaurant ? (
          <Section title="Delivery ETA">
            <View style={styles.etaRow}>
              <View style={styles.etaIcon}><Icon name="time" size={20} color={colors.primary} /></View>
              <View style={styles.etaCopy}>
                <Text style={styles.etaLabel}>Estimated delivery</Text>
                <Text style={styles.etaTime}>{restaurant.deliveryTimeMin}–{restaurant.deliveryTimeMax} minutes</Text>
              </View>
            </View>
          </Section>
        ) : null}

        <Section title="Order Summary" action={{ label: "Edit cart", onPress: () => router.push("/(tabs)/cart") }}>
          <View style={styles.summaryRow}>
            <View style={styles.summaryCopy}>
              <Text style={styles.summaryTitle}>{totalItems} item{totalItems === 1 ? "" : "s"} from {restaurantName}</Text>
              {couponCode ? <Text style={styles.summaryDetail}>Coupon applied · {couponCode}</Text> : null}
              {instructions.length > 0 ? <Text style={styles.summaryDetail} numberOfLines={2}>{instructions.join(" · ")}</Text> : null}
            </View>
            <Text style={styles.summaryPrice}>₹{bill.itemTotal}</Text>
          </View>
          <View style={styles.orderItems}>
            {cartItems.slice(0, 3).map((item) => (
              <View key={item.lineId} style={styles.orderItem}>
                <RemoteImage
                  uri={item.imageUrl}
                  fallbackLabel={item.name}
                  fallbackEmoji={productFallbackEmoji(item.name, "food")}
                  style={styles.orderItemImage}
                  contentFit="cover"
                />
                <View style={styles.orderItemCopy}>
                  <Text style={styles.orderItemName} numberOfLines={1}>{item.name}</Text>
                  <Text style={styles.orderItemQuantity}>Qty {item.quantity}</Text>
                </View>
                <Text style={styles.orderItemPrice}>₹{item.lineTotal}</Text>
              </View>
            ))}
            {cartItems.length > 3 ? <Text style={styles.moreItems}>+ {cartItems.length - 3} more items</Text> : null}
          </View>
        </Section>

        <Section title="Payment Method">
          <Text style={styles.paymentHint}>Choose how you’d like to pay.</Text>
          <View style={styles.methodGrid}>
            {PAYMENT_METHODS.map((m) => {
              const selected = method === m.id;
              return (
                <Pressable
                  key={m.id}
                  style={({ pressed }) => [styles.methodCard, selected && styles.methodCardSelected, pressed && styles.methodPressed]}
                  onPress={() => setMethod(m.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                >
                  <PaymentMethodIcon method={m.id} size={34} />
                  <View style={[styles.radio, selected && styles.radioActive]}>
                    {selected ? <View style={styles.radioDot} /> : null}
                  </View>
                  <Text style={[styles.methodLabel, selected && styles.methodLabelSelected]} numberOfLines={2}>{m.label}</Text>
                  {selected ? <Icon name="checkCircle" size={17} color={colors.primary} /> : null}
                </Pressable>
              );
            })}
          </View>
        </Section>

        <Section title="Bill Details">
          <BillRow label="Item Total" value={bill.itemTotal} />
          {foodGift?.rewardLabel ? <BillRow label={foodGift.rewardLabel} value={0} highlight /> : null}
          {!foodGift?.rewardLabel && foodGift?.nextRewardLabel ? (
            <Text style={styles.giftHint}>Spend ₹{foodGift.amountToNextReward} more for {foodGift.nextRewardLabel.toLowerCase()}</Text>
          ) : null}
          {bill.restaurantDiscount > 0 && <BillRow label="Restaurant Discount" value={-bill.restaurantDiscount} highlight />}
          {bill.couponDiscount > 0 && <BillRow label="Coupon Discount" value={-bill.couponDiscount} highlight />}
          <BillRow label="Delivery Fee" value={bill.deliveryFee} />
          <BillRow label="Platform Fee" value={bill.platformFee} />
          <BillRow label="Taxes" value={bill.taxes} />
          {bill.tip > 0 && <BillRow label="Tip" value={bill.tip} />}
          <View style={styles.divider} />
          <BillRow label="To Pay" value={bill.total} strong />
        </Section>
      </ScrollView>
      <View style={styles.footer}>
        <View style={styles.footerTotal}>
          <Text style={styles.footerLabel}>TO PAY</Text>
          <Text style={styles.footerAmount}>₹{bill.total}</Text>
        </View>
        <View style={styles.footerAction}>
          <PrimaryButton label={method === "COD" ? "Place Order" : "Continue to Payment"} onPress={continueToPayment} />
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
          <Pressable onPress={action.onPress}>
            <Text style={styles.action}>{action.label}</Text>
          </Pressable>
        ) : null}
      </View>
      <View style={{ gap: spacing.sm }}>{children}</View>
    </View>
  );
}

function BillRow({ label, value, strong, highlight }: { label: string; value: number; strong?: boolean; highlight?: boolean }) {
  return (
    <View style={styles.billRow}>
      <Text style={strong ? typography.bodyStrong : typography.body}>{label}</Text>
      <Text style={[strong ? typography.bodyStrong : typography.body, highlight && { color: colors.success }]}>
        {value < 0 ? "-" : ""}₹{Math.abs(value)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xl },
  section: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.sm },
  action: { ...typography.captionStrong, color: colors.primary },
  error: { ...typography.caption, color: colors.error },
  giftHint: { ...typography.caption, color: colors.success },
  etaRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.primaryMuted },
  etaIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  etaCopy: { flex: 1, gap: 2 },
  etaLabel: { ...typography.caption, color: colors.muted },
  etaTime: { ...typography.bodyStrong, color: colors.text },
  summaryRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: spacing.md },
  summaryCopy: { flex: 1, gap: 5 },
  summaryTitle: { ...typography.bodyStrong, color: colors.text },
  summaryDetail: { ...typography.caption, color: colors.muted },
  summaryPrice: { ...typography.bodyStrong, color: colors.text },
  orderItems: { gap: spacing.sm, paddingTop: spacing.xs, borderTopWidth: 1, borderTopColor: colors.border },
  orderItem: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  orderItemImage: { width: 44, height: 44, borderRadius: radius.sm },
  orderItemCopy: { flex: 1, gap: 2 },
  orderItemName: { ...typography.captionStrong, color: colors.text },
  orderItemQuantity: { ...typography.caption, color: colors.muted },
  orderItemPrice: { ...typography.captionStrong, color: colors.text },
  moreItems: { ...typography.captionStrong, color: colors.primary, paddingLeft: 52 },
  paymentHint: { ...typography.caption, color: colors.muted, marginTop: -spacing.xs },
  methodGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: spacing.sm },
  methodCard: { width: "48.5%", minHeight: 56, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  methodCardSelected: { borderColor: colors.primary, backgroundColor: colors.primaryMuted },
  methodPressed: { opacity: 0.82 },
  methodLabel: { ...typography.body, flex: 1, fontSize: 14, lineHeight: 18 },
  methodLabelSelected: { color: colors.text, fontWeight: "700" },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  radioActive: { borderColor: colors.primary },
  radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.primary },
  billRow: { flexDirection: "row", justifyContent: "space-between" },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.xs },
  footer: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  footerTotal: { minWidth: 72, gap: 2 },
  footerLabel: { ...typography.captionStrong, color: colors.muted, fontSize: 10, letterSpacing: 0.7 },
  footerAmount: { ...typography.h3, color: colors.text },
  footerAction: { flex: 1 },
});
