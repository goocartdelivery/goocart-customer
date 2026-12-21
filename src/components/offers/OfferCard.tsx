import { Pressable, StyleSheet, Text, View } from "react-native";
import { Coupon } from "@/types";
import { RemoteImage } from "@/components/RemoteImage";
import { Icon } from "@/components/Icon";
import { colors, radius, spacing, typography } from "@/theme";

function valueLabel(coupon: Coupon) {
  if (coupon.type === "PERCENT") return `${coupon.value}% OFF`;
  if (coupon.type === "FLAT") return `₹${coupon.value} OFF`;
  if (coupon.type === "FREE_DELIVERY") return "FREE DELIVERY";
  if (coupon.type === "FREE_ITEM") return "FREE ITEM";
  if (coupon.type === "FIXED_FARE") return `₹${coupon.value} FARE`;
  return "SPECIAL OFFER";
}

function ruleLabel(coupon: Coupon) {
  const minimum = coupon.minOrder > 0 ? `Min. order ₹${coupon.minOrder}` : "No minimum order";
  if (coupon.type === "PERCENT" && coupon.maxDiscount) return `${minimum} · up to ₹${coupon.maxDiscount} off`;
  return minimum;
}

function expiryLabel(endsAt?: string | null) {
  if (!endsAt) return "Limited time offer";
  const date = new Date(endsAt);
  if (!Number.isFinite(date.getTime())) return "Limited time offer";
  return `Valid until ${date.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;
}

export function OfferCard({ coupon, canApplyToCart, shortfall, onUse }: {
  coupon: Coupon;
  canApplyToCart: boolean;
  shortfall: number | null;
  onUse: () => void;
}) {
  const targets = coupon.targetRestaurantNames?.length
    ? coupon.targetRestaurantNames.join(", ")
    : coupon.targetProductNames?.length
      ? coupon.targetProductNames.join(", ")
      : "Eligible orders";

  return (
    <View style={styles.card}>
      <View style={styles.art}>
        {coupon.imageUrl ? <RemoteImage uri={coupon.imageUrl} fallbackLabel={coupon.code} style={StyleSheet.absoluteFillObject} /> : (
          <View style={styles.artFallback}>
            <Icon name="offer" size={28} color={colors.primary} />
          </View>
        )}
        <View style={styles.artScrim} />
        <View style={styles.valuePill}><Text style={styles.valueText}>{valueLabel(coupon)}</Text></View>
        <Text style={styles.codeOverlay}>{coupon.code}</Text>
      </View>
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <View style={styles.titleColumn}>
            <Text style={styles.title} numberOfLines={2}>{coupon.title || "A GooCart offer for you"}</Text>
            <Text style={styles.rule}>{ruleLabel(coupon)}</Text>
          </View>
          <Icon name="offer" size={20} color={colors.primary} />
        </View>
        {coupon.description?.trim() ? <Text style={styles.description}>{coupon.description}</Text> : null}
        <View style={styles.terms}>
          <View style={styles.termRow}><Icon name="storefront" size={15} color={colors.muted} /><Text style={styles.termText} numberOfLines={2}>{targets}</Text></View>
          <View style={styles.termRow}><Icon name="time" size={15} color={colors.muted} /><Text style={styles.termText}>{expiryLabel(coupon.endsAt)}</Text></View>
          {coupon.firstOrderOnly ? <View style={styles.termRow}><Icon name="crown" size={15} color={colors.muted} /><Text style={styles.termText}>For your first order</Text></View> : null}
        </View>
        {shortfall !== null && shortfall > 0 ? <Text style={styles.shortfall}>Add ₹{Math.ceil(shortfall)} more in eligible items to use this offer.</Text> : null}
        <Pressable onPress={onUse} style={({ pressed }) => [styles.button, pressed && styles.pressed]} accessibilityRole="button">
          <Text style={styles.buttonText}>{canApplyToCart ? "Apply to cart" : "Shop with this offer"}</Text>
          <Icon name="forward" size={18} color={colors.white} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: spacing.lg, marginBottom: spacing.md, overflow: "hidden", borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  art: { height: 138, overflow: "hidden", backgroundColor: colors.primaryMuted, justifyContent: "space-between", padding: spacing.md },
  artFallback: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryMuted },
  artScrim: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(26,18,11,0.12)" },
  valuePill: { alignSelf: "flex-start", zIndex: 1, paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: colors.primary },
  valueText: { color: colors.white, fontSize: 12, fontWeight: "800", letterSpacing: 0.5 },
  codeOverlay: { zIndex: 1, alignSelf: "flex-start", color: colors.white, backgroundColor: "rgba(26,18,11,0.72)", paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.sm, fontSize: 12, fontWeight: "800", letterSpacing: 1.2 },
  body: { gap: spacing.sm, padding: spacing.md },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  titleColumn: { flex: 1, gap: 4 },
  title: { ...typography.h3, color: colors.text },
  rule: { ...typography.captionStrong, color: colors.primary },
  description: { ...typography.body, color: colors.muted, lineHeight: 20 },
  terms: { gap: 7, paddingTop: 2 },
  termRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  termText: { ...typography.caption, flex: 1, color: colors.muted },
  shortfall: { ...typography.captionStrong, color: colors.warning },
  button: { minHeight: 46, paddingHorizontal: spacing.md, borderRadius: radius.md, backgroundColor: colors.primary, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  buttonText: { ...typography.bodyStrong, color: colors.white },
  pressed: { opacity: 0.85 },
});
