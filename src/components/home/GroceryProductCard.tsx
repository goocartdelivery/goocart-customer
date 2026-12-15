import { Pressable, StyleSheet, Text, View } from "react-native";
import { RemoteImage } from "@/components/RemoteImage";
import { Icon } from "@/components/Icon";
import { ServiceProduct } from "@/services/ServiceOrderService";
import { colors, radius, spacing, typography } from "@/theme";

type Props = {
  product: ServiceProduct;
  cardWidth: number;
  qty: number;
  onInc: () => void;
  onDec: () => void;
  onOpen?: () => void;
  accent?: string;
};

const DEFAULT_ACCENT = "#16A34A";

export function GroceryProductCard({ product, cardWidth, qty, onInc, onDec, onOpen, accent = DEFAULT_ACCENT }: Props) {
  const inStock = product.stock > 0;
  const atLimit = qty >= product.stock;
  const desc = product.description || product.eta || "";
  const open = onOpen ?? (() => undefined);
  return (
    <View style={[styles.card, { width: cardWidth }, !inStock && styles.unavailable]}>
      <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`View ${product.name}`} style={styles.imageWrap}>
        <RemoteImage uri={product.imageUrl} fallbackLabel={product.name} style={styles.image} contentFit="cover" />
        {product.prescriptionRequired ? (
          <View style={styles.rxBadge}>
            <Text style={styles.rxText}>Rx</Text>
          </View>
        ) : null}
      </Pressable>
      <View style={styles.body}>
        <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`View details for ${product.name}`}>
          <Text style={styles.name} numberOfLines={2}>
            {product.name}
          </Text>
          {desc ? (
            <Text style={styles.desc} numberOfLines={1}>
              {desc}
            </Text>
          ) : null}
        </Pressable>
        <Text style={[styles.stock, !inStock && styles.soldOut]}>{!inStock ? "Out of stock" : product.stock <= 5 ? `Only ${product.stock} left` : "In stock"}</Text>
        <View style={styles.bottomRow}>
          <Text style={[styles.price, { color: accent }]}>₹{product.variants?.[0]?.price ?? product.price}{product.variants?.[0] ? ` / ${product.variants[0].unit || product.variants[0].name}` : product.unit ? ` / ${product.unit}` : ""}</Text>
          <View style={styles.actionSlot}>
            {qty === 0 ? (
              <Pressable
                onPress={onInc}
                disabled={!inStock}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`Add ${product.name} to cart`}
                style={[styles.addBtn, { borderColor: accent }]}
              >
                <Text style={[styles.addText, { color: inStock ? accent : colors.muted }]}>{inStock ? "ADD" : "SOLD OUT"}</Text>
              </Pressable>
            ) : (
              <View style={[styles.stepper, { borderColor: accent }]}>
                <Pressable onPress={onDec} hitSlop={8} accessibilityRole="button" style={styles.stepBtn} accessibilityLabel={`Decrease ${product.name}`}>
                  <Icon name="minus" size={14} color={accent} />
                </Pressable>
                <Text style={styles.qty}>{qty}</Text>
                <Pressable onPress={onInc} disabled={atLimit} hitSlop={8} accessibilityRole="button" style={styles.stepBtn} accessibilityLabel={`Increase ${product.name}`}>
                  <Icon name="plus" size={14} color={atLimit ? colors.muted : accent} />
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: 14,
    overflow: "hidden",
    flexShrink: 0,
    shadowColor: "#1A120B",
    shadowOpacity: 0.07,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  imageWrap: { width: "100%", aspectRatio: 1.15, backgroundColor: "#F0EBE6" },
  image: { width: "100%", height: "100%" },
  rxBadge: {
    position: "absolute",
    left: 6,
    top: 6,
    backgroundColor: "#0E9F6E",
    borderRadius: radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  rxText: { color: colors.white, fontSize: 10, fontWeight: "900", letterSpacing: 0.5 },
  unavailable: { opacity: 0.78 },
  body: { padding: 10, gap: 2 },
  name: { ...typography.bodyStrong, fontSize: 12.5, lineHeight: 16, fontWeight: "700" },
  desc: { ...typography.caption, fontSize: 10.5, color: colors.muted },
  stock: { ...typography.caption, color: colors.success, fontSize: 10, marginTop: 2 },
  soldOut: { color: colors.error },
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: spacing.sm,
  },
  price: { fontSize: 15, fontWeight: "800" },
  actionSlot: { height: 28, alignItems: "center", justifyContent: "center" },
  addBtn: {
    borderWidth: 1.5,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 8,
    minWidth: 52,
    alignItems: "center",
    justifyContent: "center",
    height: 28,
    backgroundColor: colors.white,
  },
  addText: { fontSize: 11, fontWeight: "800", letterSpacing: 0.2 },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    borderWidth: 1.25,
    borderRadius: radius.sm,
    paddingHorizontal: 2,
    height: 26,
  },
  stepBtn: { width: 22, height: 22, alignItems: "center", justifyContent: "center" },
  qty: { minWidth: 14, textAlign: "center", fontSize: 12, fontWeight: "800", color: colors.dark },
});
