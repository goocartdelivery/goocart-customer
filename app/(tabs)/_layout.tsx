import { Platform, StyleSheet, View } from "react-native";
import { Tabs, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "@/theme";
import { Icon, IconName } from "@/components/Icon";
import { useCartItemCount } from "@/store/useCartStore";
import { useStoreCartItemCount } from "@/store/useStoreCartStore";
import { ActiveOrderBar } from "@/orders/ActiveOrderBar";
import { STICKY_CART_STRIP_GAP, STICKY_CART_STRIP_HEIGHT, useStickyCartStripCount } from "@/components/AppStickyCartBar";

const TAB_BAR_CONTENT_HEIGHT = 64;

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
          tabBarItemStyle: { paddingVertical: 2 },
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
        {tab("offers", "Offers", "offer", "offer")}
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
