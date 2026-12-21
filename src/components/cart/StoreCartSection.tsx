import { Pressable, StyleSheet, Text, View } from "react-native";
import { StoreCartBill, StoreCartLineItem } from "@/types";
import { colors, radius, spacing, typography } from "@/theme";
import { QuantityStepper } from "@/components/QuantityStepper";
import { RemoteImage } from "@/components/RemoteImage";
import { Icon } from "@/components/Icon";

const SERVICE_LABEL: Record<StoreCartLineItem["service"], string> = {
  GROCERY: "Grocery",
  VEGETABLES: "Veg",
  MART: "Mart",
  MEDICINE: "Medicine",
  MEAT: "Meat",
};

const SERVICE_COLOR: Record<StoreCartLineItem["service"], string> = {
  GROCERY: "#B45309",
  VEGETABLES: colors.success,
  MART: "#0369A1",
  MEDICINE: "#0E9F6E",
  MEAT: "#B42318",
};

type Props = {
  items: StoreCartLineItem[];
  bill: StoreCartBill;
  onInc: (lineId: string) => void;
  onDec: (lineId: string) => void;
  onRemove: (lineId: string) => void;
  onRemoveCombo: () => void;
  onClear: () => void;
  onCheckout: () => void;
};

export function StoreCartSection({ items, bill, onInc, onDec, onRemove, onRemoveCombo, onClear, onCheckout }: Props) {
  const comboItems = items.filter((item) => Boolean(item.comboPackId));
  const regularItems = items.filter((item) => !item.comboPackId);
  const mixedStores = new Set(items.map((item) => item.vendorId).filter(Boolean)).size > 1;
  const storeName = mixedStores ? "MULTIPLE STORES" : items.find((item) => item.vendorName?.trim())?.vendorName?.trim().toUpperCase() || "GOOCART STORE";
  const renderItem = (item: StoreCartLineItem) => (
    <View key={item.lineId} style={styles.itemRow}>
      <RemoteImage uri={item.imageUrl} fallbackLabel={item.name} style={styles.photo} />
      <View style={styles.info}>
        <View style={styles.nameRow}>
          <Text style={[styles.serviceDot, { color: SERVICE_COLOR[item.service] }]}>●</Text>
          <Text style={styles.name} numberOfLines={2}>{item.name}</Text>
        </View>
        <Text style={styles.serviceTag}>{SERVICE_LABEL[item.service]}</Text>
        {item.vendorName ? <Text style={styles.serviceTag} numberOfLines={1}>{item.vendorName}</Text> : null}
        {item.prescriptionRequired ? (
          <View style={styles.rxBadge}><Text style={styles.rxText}>Rx · PRESCRIPTION REQUIRED</Text></View>
        ) : null}
        {item.comboPackId ? <Text style={styles.comboIncluded}>Included · {item.variantName || item.unit || ""} ₹{item.unitPrice}</Text> : <Text style={styles.unitPrice}>{item.variantName ? `${item.variantName} · ` : item.unit ? `${item.unit} · ` : ""}₹{item.unitPrice}</Text>}
      </View>
      <View style={styles.actions}>
        {item.comboPackId ? <Text style={styles.comboQuantity}>Qty 1</Text> : (
          <>
            <Pressable onPress={() => onRemove(item.lineId)} style={styles.removeBtn} hitSlop={8}>
              <Icon name="close" size={14} color={colors.muted} />
            </Pressable>
            <QuantityStepper small value={item.quantity} onIncrement={() => onInc(item.lineId)} onDecrement={() => onDec(item.lineId)} />
          </>
        )}
        {!item.comboPackId ? <Text style={styles.lineTotal}>₹{item.lineTotal}</Text> : null}
      </View>
    </View>
  );
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleWrap}>
          <Text style={styles.eyebrow} numberOfLines={1}>{storeName}</Text>
          <Text style={styles.title}>Store Cart</Text>
        </View>
        <Pressable onPress={onClear} style={styles.clearBtn} hitSlop={8}>
          <Icon name="close" size={16} color={colors.muted} />
        </Pressable>
      </View>

      <View style={styles.chips}>
        {(["GROCERY", "VEGETABLES", "MART", "MEDICINE", "MEAT"] as const).map((s) => {
          const count = items.filter((i) => i.service === s).reduce((sum, i) => sum + i.quantity, 0);
          if (count === 0) return null;
          return (
            <View key={s} style={[styles.chip, { backgroundColor: SERVICE_COLOR[s] }]}>
              <Text style={styles.chipText}>{SERVICE_LABEL[s]} · {count}</Text>
            </View>
          );
        })}
      </View>

      <View style={styles.items}>
        {regularItems.length > 0 ? (
          <View style={styles.cartGroup}>
            <Text style={styles.groupTitle}>Regular store items</Text>
            {regularItems.map(renderItem)}
          </View>
        ) : null}
        {comboItems.length > 0 ? (
          <View style={styles.cartGroup}>
            <View style={styles.comboHeading}>
              <Text style={[styles.groupTitle, styles.comboGroupTitle]}>Vegetable combo · {comboItems.length} included</Text>
              <Pressable accessibilityRole="button" onPress={onRemoveCombo} hitSlop={8}><Text style={styles.removeCombo}>Remove combo</Text></Pressable>
            </View>
            <Text style={styles.comboGroupHint}>Combo selections are separate from regular vegetables. Add extra quantities from regular items.</Text>
            {comboItems.map(renderItem)}
          </View>
        ) : null}
      </View>

      <View style={styles.divider} />

      <View style={styles.bill}>
        <Row label={bill.couponDiscount > 0 ? "Items before combo discount" : "Item Total"} value={bill.itemTotal} />
        {bill.couponDiscount > 0 ? <Row label="Vegetable combo discount" value={bill.couponDiscount} highlight /> : null}
        <Row label="Delivery Fee" value={bill.deliveryFee} />
        <Row label="Platform Fee" value={bill.platformFee} />
        <Row label="Taxes" value={bill.taxes} />
        {bill.tip > 0 ? <Row label="Tip" value={bill.tip} /> : null}
        <View style={styles.thinDivider} />
        <Row label="To Pay" value={bill.total} strong />
        {bill.couponDiscount > 0 ? <Text style={styles.saved}>Combo price applied · saved ₹{bill.couponDiscount}</Text> : null}
      </View>

      {mixedStores ? <Text accessibilityRole="alert" style={styles.storeWarning}>These items come from different stores. Remove items from one store before checkout.</Text> : null}
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: mixedStores }} onPress={onCheckout} disabled={mixedStores} style={({ pressed }) => [styles.checkoutBtn, pressed && styles.pressed, mixedStores && styles.checkoutDisabled]}>
        <Text style={styles.checkoutText}>{mixedStores ? "Choose items from one store" : `Proceed to Store Checkout · ₹${bill.total}`}</Text>
      </Pressable>
    </View>
  );
}

function Row({ label, value, strong, highlight }: { label: string; value: number; strong?: boolean; highlight?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={strong ? typography.bodyStrong : typography.body}>{label}</Text>
      <Text style={[strong ? typography.bodyStrong : typography.body, highlight && { color: colors.success }]}>₹{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  titleWrap: { flex: 1 },
  eyebrow: { ...typography.eyebrow, fontSize: 10, color: colors.success },
  title: { ...typography.h2, marginTop: 2 },
  clearBtn: {
    width: 30,
    height: 30,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: { borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 4 },
  chipText: { ...typography.captionStrong, color: colors.white, fontSize: 11 },
  items: { gap: 0 },
  cartGroup: { gap: 0 },
  groupTitle: { ...typography.bodyStrong, color: colors.text, paddingTop: spacing.sm, paddingBottom: spacing.xs },
  comboGroupTitle: { color: colors.success },
  comboHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  removeCombo: { ...typography.captionStrong, color: colors.error },
  storeWarning: { ...typography.caption, color: colors.error },
  checkoutDisabled: { opacity: 0.55 },
  comboGroupHint: { ...typography.caption, color: colors.muted, marginBottom: spacing.xs },
  itemRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  row: { flexDirection: "row", justifyContent: "space-between" },
  photo: { width: 56, height: 56, borderRadius: radius.md },
  info: { flex: 1, minWidth: 0, gap: 2 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  serviceDot: { fontSize: 8 },
  name: { ...typography.bodyStrong, flex: 1 },
  serviceTag: { ...typography.caption, fontSize: 10 },
  rxBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#D1FAE5",
    borderRadius: radius.pill,
    paddingHorizontal: 6,
    paddingVertical: 1,
    marginTop: 2,
  },
  rxText: { fontSize: 9, fontWeight: "800", color: "#0E9F6E", letterSpacing: 0.2 },
  unitPrice: { ...typography.caption, fontWeight: "700", marginTop: 2 },
  comboIncluded: { ...typography.caption, color: colors.success, fontWeight: "700", marginTop: 2 },
  comboQuantity: { ...typography.captionStrong, color: colors.primary, borderWidth: 1, borderColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  actions: { minWidth: 76, alignItems: "flex-end", gap: spacing.sm },
  removeBtn: {
    width: 24,
    height: 24,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  lineTotal: { ...typography.bodyStrong },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.xs },
  bill: { gap: spacing.sm },
  thinDivider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.xs },
  checkoutBtn: {
    backgroundColor: colors.success,
    borderRadius: radius.md,
    height: 50,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.xs,
  },
  pressed: { opacity: 0.9 },
  checkoutText: { ...typography.button, fontSize: 14 },
  saved: { ...typography.caption, color: colors.success, fontWeight: "600", textAlign: "right" },
});
