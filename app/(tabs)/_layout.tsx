import { Platform, View } from "react-native";
import { Tabs, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, spacing } from "@/theme";
import { Icon, IconName } from "@/components/Icon";
import { useCartItemCount } from "@/store/useCartStore";
import { useStoreCartItemCount } from "@/store/useStoreCartStore";
import { ActiveOrderBar } from "@/orders/ActiveOrderBar";
import { GroceryStickyCartBar } from "@/components/home/GroceryStickyCartBar";

const TAB_BAR_CONTENT_HEIGHT = 64;

export default function TabsLayout() {
  const cartCount = useCartItemCount();
  const storeCartCount = useStoreCartItemCount();
  const badgeCount = cartCount + storeCartCount;
  // Android gesture navigation and iPhone home indicators both eat into the
  // bottom edge; without this the tab bar sits under the system bar.
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === "android" ? 8 : 0);
  const pathname = usePathname();
  const onAccount = pathname?.endsWith("/account") ?? false;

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
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            borderTopWidth: 1,
            height: TAB_BAR_CONTENT_HEIGHT + bottomInset,
            paddingBottom: bottomInset,
            paddingTop: 6,
            elevation: 8,
          },
        }}
      >
        {tab("home", "Home", "home", "homeActive")}
        {tab("categories", "Categories", "grid", "gridActive")}
        {tab("activity", "Orders", "activity", "activityActive")}
        {tab("cart", "Cart", "cart", "cartActive")}
        {tab("account", "Account", "account", "accountActive")}
        {/* Search stays routable from the home search bar, but is not a tab. */}
        <Tabs.Screen name="search" options={{ href: null }} />
      </Tabs>
      {/* Floating active-order bar — sits above the bottom nav, across all tabs
          (hierarchy: content → bar → tab bar → safe area). Only appears while
          an order is live; delivered/cancelled orders hide it. Never shown on
          the Account tab, which intentionally stays free of ongoing orders. */}
      {!onAccount ? <ActiveOrderBar bottomOffset={TAB_BAR_CONTENT_HEIGHT + bottomInset + 12} /> : null}
      {/* Sticky grocery/store cart bar. Sits directly above the bottom nav with
          only a small gap — never floating mid-screen. Hidden on the Cart tab
          and whenever the store cart is empty (see GroceryStickyCartBar). */}
      <GroceryStickyCartBar bottomOffset={TAB_BAR_CONTENT_HEIGHT + bottomInset + spacing.sm} />
    </View>
  );
}
