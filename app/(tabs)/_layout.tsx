import { Animated, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Tabs, router, usePathname } from "expo-router";
import { useEffect, useRef } from "react";
import type { BottomTabBarButtonProps } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "@/theme";
import { Icon, IconName } from "@/components/Icon";
import { useCartItemCount } from "@/store/useCartStore";
import { useStoreCartItemCount } from "@/store/useStoreCartStore";
import { ActiveOrderBar } from "@/orders/ActiveOrderBar";
import { STICKY_CART_STRIP_GAP, STICKY_CART_STRIP_HEIGHT, useStickyCartStripCount } from "@/components/AppStickyCartBar";

const TAB_BAR_CONTENT_HEIGHT = 78;

function Fresh365TabButton({ accessibilityState, accessibilityLabel }: Pick<BottomTabBarButtonProps, "accessibilityState" | "accessibilityLabel">) {
  const scale = useRef(new Animated.Value(1)).current;
  const active = Boolean(accessibilityState?.selected);
  useEffect(() => {
    Animated.spring(scale, { toValue: active ? 1.04 : 1, useNativeDriver: true, friction: 7, tension: 90 }).start();
  }, [active, scale]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? "Fresh365"}
      accessibilityState={accessibilityState}
      onPress={() => router.push("/(tabs)/fresh365")}
      onPressIn={() => Animated.spring(scale, { toValue: 0.94, useNativeDriver: true, friction: 7, tension: 120 }).start()}
      onPressOut={() => Animated.spring(scale, { toValue: active ? 1.04 : 1, useNativeDriver: true, friction: 7, tension: 90 }).start()}
      style={styles.fresh365Button}
    >
      <Animated.View style={[styles.fresh365Circle, active && styles.fresh365CircleActive, { transform: [{ scale }] }]}>
        <Text style={styles.fresh365Mark}>365</Text>
        <Text style={styles.fresh365Leaf}>✦</Text>
      </Animated.View>
      <Text style={[styles.fresh365Label, active && styles.fresh365LabelActive]}>Fresh365</Text>
    </Pressable>
  );
}

export default function TabsLayout() {
  const cartCount = useCartItemCount();
  const storeCartCount = useStoreCartItemCount();
  const badgeCount = cartCount + storeCartCount;
  const stickyStrips = useStickyCartStripCount();
  // Android gesture navigation and iPhone home indicators both eat into the
  // bottom edge; without this the tab bar sits under the system bar.
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === "android" ? 8 : 0);
  const pathname = usePathname();
  const onAccount = pathname?.endsWith("/account") ?? false;
  const stickyStackHeight =
    stickyStrips > 0 ? stickyStrips * STICKY_CART_STRIP_HEIGHT + (stickyStrips - 1) * STICKY_CART_STRIP_GAP + STICKY_CART_STRIP_GAP : 0;

  const tab = (name: string, title: string, icon: IconName, activeIcon: IconName) => (
    <Tabs.Screen
      key={name}
      name={name}
      options={{
        title,
        tabBarLabel: title,
        tabBarIcon: ({ focused }) => <Icon name={focused ? activeIcon : icon} size={22} color={focused ? colors.primary : colors.muted} />,
        ...(name === "cart" ? { tabBarBadge: badgeCount > 0 ? badgeCount : undefined } : {}),
      }}
    />
  );

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.muted,
          tabBarShowLabel: true,
          tabBarLabelVisibilityMode: "labeled",
          tabBarLabelPosition: "below-icon",
          tabBarLabelStyle: { fontSize: 11, fontWeight: "600", marginTop: 2 },
          tabBarItemStyle: { paddingVertical: 2, overflow: "visible" },
          tabBarBadgeStyle: { backgroundColor: colors.primary, color: colors.white, fontSize: 10, fontWeight: "700", minWidth: 18, height: 18 },
          tabBarStyle: {
            backgroundColor: colors.white,
            borderTopColor: "#EDE8E4",
            borderTopWidth: StyleSheet.hairlineWidth,
            height: TAB_BAR_CONTENT_HEIGHT + bottomInset,
            paddingBottom: bottomInset,
            paddingTop: 6,
            elevation: 12,
            shadowColor: "#1A120B",
            shadowOpacity: 0.08,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: -4 },
          },
        }}
      >
        {tab("home", "Home", "home", "homeActive")}
        {tab("search", "Search", "search", "search")}
        <Tabs.Screen name="fresh365" options={{ title: "Fresh365", tabBarLabel: "Fresh365", tabBarButton: (props) => <Fresh365TabButton {...props} /> }} />
        <Tabs.Screen name="offers" options={{ href: null }} />
        {tab("activity", "Orders", "activity", "activityActive")}
        {tab("account", "Profile", "account", "accountActive")}
        {/* Cart remains reachable from the persistent cart strip and checkout links. */}
        <Tabs.Screen name="cart" options={{ href: null }} />
        <Tabs.Screen name="categories" options={{ href: null }} />
      </Tabs>
      {/* Live order bar stacks above the sticky cart strip(s) when both show. */}
      {!onAccount ? (
        <ActiveOrderBar bottomOffset={TAB_BAR_CONTENT_HEIGHT + bottomInset + 12 + stickyStackHeight} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fresh365Button: { flex: 1, alignItems: "center", justifyContent: "flex-start", overflow: "visible", minWidth: 72 },
  fresh365Circle: { width: 62, height: 62, borderRadius: 31, backgroundColor: "#167A45", borderWidth: 4, borderColor: colors.white, alignItems: "center", justifyContent: "center", marginTop: -23, shadowColor: "#0A3B22", shadowOpacity: 0.28, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 8 },
  fresh365CircleActive: { backgroundColor: "#0B5C32", borderColor: "#DDF7E6" },
  fresh365Mark: { color: colors.white, fontSize: 17, fontWeight: "900", letterSpacing: 0.5 },
  fresh365Leaf: { color: "#B8F0C7", fontSize: 10, marginTop: -1 },
  fresh365Label: { color: colors.muted, fontSize: 10, fontWeight: "700", marginTop: 3 },
  fresh365LabelActive: { color: "#12633A" },
});
