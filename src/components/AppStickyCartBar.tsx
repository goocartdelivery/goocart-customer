import { useEffect, useMemo, useState } from "react";
import { Animated, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { router, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { useCartBill, useCartItemCount, useCartStore } from "@/store/useCartStore";
import { useStoreCartBill, useStoreCartItemCount, useStoreCartStore } from "@/store/useStoreCartStore";
import { confirmAction } from "@/utils/confirm";
import { colors, radius, spacing, typography } from "@/theme";
import { Icon } from "@/components/Icon";
import { mediaUrl } from "@/services/mediaUrl";

const TAB_BAR_CONTENT_HEIGHT = 64;
/** Approximate height of one cart strip — used by ActiveOrderBar stacking. */
export const STICKY_CART_STRIP_HEIGHT = 58;
export const STICKY_CART_STRIP_GAP = 8;

const HIDE_SUFFIXES = [
  "/cart",
  "/checkout",
  "/checkout/address",
  "/checkout/payment",
  "/checkout/store",
  "/login",
  "/otp-verify",
  "/complete-profile",
  "/location",
  "/choose-location",
  "/location-picker",
  "/address-picker",
];

const TAB_SUFFIXES = ["/home", "/categories", "/activity", "/account", "/search", "/offers", "/fresh365"];

function pathEndsWith(pathname: string | null | undefined, suffix: string) {
  if (!pathname) return false;
  return pathname === suffix || pathname.endsWith(suffix);
}

function shouldHide(pathname: string | null | undefined) {
  return HIDE_SUFFIXES.some((s) => pathEndsWith(pathname, s));
}

function isTabRoute(pathname: string | null | undefined) {
  if (!pathname) return true;
  if (pathEndsWith(pathname, "/cart")) return true;
  return TAB_SUFFIXES.some((s) => pathEndsWith(pathname, s));
}

/** How many sticky strips are currently shown (0–2). Used to stack ActiveOrderBar. */
export function useStickyCartStripCount(): number {
  const food = useCartItemCount();
  const store = useStoreCartItemCount();
  const pathname = usePathname();
  if (shouldHide(pathname)) return 0;
  return (food > 0 ? 1 : 0) + (store > 0 ? 1 : 0);
}

/**
 * Zomato-style floating cart bar — sits above the bottom tab bar on every
 * screen while the food and/or store cart has items. Tapping opens Cart.
 * Title is always the restaurant / store name (never a dish name).
 */
export function AppStickyCartBar() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();

  const foodCount = useCartItemCount();
  const foodBill = useCartBill();
  const restaurantName = useCartStore((s) => s.restaurantName);
  const foodItems = useCartStore((s) => s.items);
  const clearFood = useCartStore((s) => s.clear);

  const storeCount = useStoreCartItemCount();
  const storeBill = useStoreCartBill();
  const clearStore = useStoreCartStore((s) => s.clear);

  const hide = shouldHide(pathname);
  const foodVisible = !hide && foodCount > 0;
  const storeVisible = !hide && storeCount > 0;
  const visible = foodVisible || storeVisible;

  const bottomInset = Math.max(insets.bottom, Platform.OS === "android" ? 8 : 0);
  const onTabs = isTabRoute(pathname);
  const bottomOffset = (onTabs ? TAB_BAR_CONTENT_HEIGHT + bottomInset : bottomInset) + STICKY_CART_STRIP_GAP;

  const [prevVisible, setPrevVisible] = useState(visible);
  const [anim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(anim, { toValue: visible ? 1 : 0, duration: 200, useNativeDriver: true }).start();
    if (visible) setPrevVisible(true);
    else {
      const t = setTimeout(() => setPrevVisible(false), 220);
      return () => clearTimeout(t);
    }
  }, [visible, anim]);

  const animStyle = useMemo(
    () => ({
      opacity: anim,
      transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
      pointerEvents: visible ? ("auto" as const) : ("none" as const),
    }),
    [anim, visible],
  );

  if (!visible && !prevVisible) return null;

  // Always label with the hotel/restaurant — never the first dish name.
  const hotelName = (restaurantName || "").trim() || "Restaurant";
  // One dish: show that dish thumb. Multiple dishes: no dish thumb (avoids looking like one item).
  const foodThumb = foodCount === 1 ? foodItems[0]?.imageUrl ?? null : null;

  const clearFoodCart = () => {
    confirmAction("Clear cart?", `Remove all items from ${hotelName}?`, () => clearFood(), "Clear");
  };
  const clearStoreCart = () => {
    confirmAction("Clear store cart?", "Remove all Grocery, Vegetables, Mart, Medicine and Meat items?", () => clearStore(), "Clear");
  };

  return (
    <Animated.View style={[styles.wrap, animStyle, { bottom: bottomOffset }]} pointerEvents="box-none">
      {foodVisible ? (
        <CartStrip
          accent={colors.primary}
          title={hotelName}
          subtitle={`${foodCount} item${foodCount === 1 ? "" : "s"} · ₹${foodBill.total}`}
          thumbUrl={foodThumb}
          fallbackLetter={hotelName[0]?.toUpperCase() || "R"}
          onPress={() => router.push("/(tabs)/cart")}
          onClear={clearFoodCart}
        />
      ) : null}
      {storeVisible ? (
        <CartStrip
          accent="#0F8A3C"
          title="Store cart"
          subtitle={`${storeCount} item${storeCount === 1 ? "" : "s"} · ₹${storeBill.total}`}
          thumbUrl={null}
          fallbackLetter="S"
          onPress={() => router.push({ pathname: "/(tabs)/cart" })}
          onClear={clearStoreCart}
          style={foodVisible ? { marginTop: STICKY_CART_STRIP_GAP } : undefined}
        />
      ) : null}
    </Animated.View>
  );
}

function CartStrip({
  accent,
  title,
  subtitle,
  thumbUrl,
  fallbackLetter,
  onPress,
  onClear,
  style,
}: {
  accent: string;
  title: string;
  subtitle: string;
  thumbUrl: string | null;
  fallbackLetter: string;
  onPress: () => void;
  onClear: () => void;
  style?: object;
}) {
  return (
    <View style={[styles.strip, style]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${subtitle}. View cart`}
        style={({ pressed }) => [styles.stripMain, pressed && styles.pressed]}
      >
        {thumbUrl ? (
          <Image source={{ uri: mediaUrl(thumbUrl) }} style={styles.thumb} contentFit="cover" />
        ) : (
          <View style={[styles.thumb, styles.thumbFallback, { backgroundColor: accent }]}>
            <Text style={styles.thumbLetter}>{fallbackLetter}</Text>
          </View>
        )}
        <View style={styles.copy}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
        <View style={[styles.cta, { backgroundColor: accent }]}>
          <Text style={styles.ctaText}>View cart</Text>
          <Text style={styles.ctaArrow}>→</Text>
        </View>
      </Pressable>
      <Pressable
        onPress={onClear}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={`Clear ${title} cart`}
        style={({ pressed }) => [styles.clearBtn, pressed && styles.pressed]}
      >
        <Icon name="close" size={16} color="rgba(255,255,255,0.85)" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 60,
    paddingHorizontal: spacing.lg,
  },
  strip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: STICKY_CART_STRIP_HEIGHT,
    backgroundColor: colors.dark,
    borderRadius: 14,
    paddingLeft: 10,
    paddingRight: 6,
    paddingVertical: 8,
    shadowColor: "#000",
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 12,
  },
  stripMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  pressed: { opacity: 0.88 },
  thumb: { width: 40, height: 40, borderRadius: 10, backgroundColor: "#2A2A2A" },
  thumbFallback: { alignItems: "center", justifyContent: "center" },
  thumbLetter: { color: colors.white, fontSize: 16, fontWeight: "800" },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  title: { color: colors.white, fontSize: 14, fontWeight: "800" },
  subtitle: { ...typography.caption, color: "rgba(255,255,255,0.72)", fontSize: 12, fontWeight: "600" },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.md,
  },
  ctaText: { color: colors.white, fontSize: 12.5, fontWeight: "800", letterSpacing: 0.2 },
  ctaArrow: { color: colors.white, fontSize: 13, fontWeight: "800" },
  clearBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
});
