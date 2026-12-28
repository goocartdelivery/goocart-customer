import { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { FoodItem, Restaurant, CartLineItem } from "@/types";
import { restaurantService } from "@/services/RestaurantService";
import { GooCartLoader } from "@/components/GooCartLoader";
import { SectionHeader } from "@/components/SectionHeader";
import { RemoteImage } from "@/components/RemoteImage";
import { VegBadge } from "@/components/VegBadge";
import { Icon } from "@/components/Icon";
import { colors, radius, spacing, typography } from "@/theme";
import { cartLineId, useCartStore } from "@/store/useCartStore";

type MenuRow = { restaurant: Restaurant; item: FoodItem };

/** Loads the eligible restaurants' menus once and presents a Swiggy-style
 * feed below the restaurant shelves on the Food home page. */
export function FoodMenuFeed({ restaurants }: { restaurants: Restaurant[] }) {
  const [rows, setRows] = useState<MenuRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rotation, setRotation] = useState(0);
  const cartItems = useCartStore((s) => s.items);
  const cartRestaurantId = useCartStore((s) => s.restaurantId);
  const cartRestaurantName = useCartStore((s) => s.restaurantName);
  const addItem = useCartStore((s) => s.addItem);
  const replaceCartWithItem = useCartStore((s) => s.replaceCartWithItem);
  const updateQty = useCartStore((s) => s.updateQty);

  useEffect(() => {
    let cancelled = false;
    if (!restaurants.length) {
      setRows([]);
      setLoading(false);
      return () => { cancelled = true; };
    }
    setLoading(true);
    setError(null);
    Promise.allSettled(restaurants.map(async (restaurant) => {
      const data = await restaurantService.getRestaurantWithMenu(restaurant.id);
      return (data?.items ?? [])
        .filter((item) => item.available)
        .map((item) => ({ restaurant, item }));
    }))
      .then((results) => {
        if (cancelled) return;
        const next: MenuRow[] = [];
        let failures = 0;
        for (const result of results) {
          if (result.status === "fulfilled") next.push(...result.value);
          else failures += 1;
        }
        setRows(next);
        if (failures === results.length && !next.length) setError("Menus are taking longer than usual.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [restaurants]);

  // Rotate the discovery shelf occasionally. The selection is derived from a
  // stable seed, so it never reshuffles while the customer is trying to tap a
  // card, but a long-lived home screen still gets fresh dishes.
  useEffect(() => {
    if (rows.length < 2) return;
    const timer = setInterval(() => setRotation((value) => value + 1), 6500);
    return () => clearInterval(timer);
  }, [rows.length]);

  const grouped = useMemo(() => {
    const groups = new Map<string, { restaurant: Restaurant; items: FoodItem[] }>();
    for (const row of rows) {
      const group = groups.get(row.restaurant.id) ?? { restaurant: row.restaurant, items: [] };
      group.items.push(row.item);
      groups.set(row.restaurant.id, group);
    }
    return [...groups.values()];
  }, [rows]);

  const discoveryRows = useMemo(() => {
    const hash = (value: string) => {
      let result = 0;
      for (let index = 0; index < value.length; index += 1) result = (result * 31 + value.charCodeAt(index)) | 0;
      return Math.abs(result);
    };
    return grouped
      .map((group) => {
        const choices = [...group.items].sort((a, b) => hash(`${a.id}:${rotation}`) - hash(`${b.id}:${rotation}`));
        return choices[0] ? { restaurant: group.restaurant, item: choices[0] } : null;
      })
      .filter((row): row is MenuRow => Boolean(row))
      .sort((a, b) => hash(`${a.restaurant.id}:${rotation}`) - hash(`${b.restaurant.id}:${rotation}`))
      .slice(0, 12);
  }, [grouped, rotation]);

  const quantityFor = (id: string) => cartItems.filter((line) => line.foodItemId === id).reduce((sum, line) => sum + line.quantity, 0);

  const commit = (restaurant: Restaurant, item: FoodItem) => {
    const line: CartLineItem = {
      lineId: cartLineId(item.id),
      foodItemId: item.id,
      name: item.name,
      imageUrl: item.imageUrl,
      veg: item.veg,
      quantity: 1,
      unitPrice: item.price,
      lineTotal: item.price,
      selectedAddons: [],
    };
    const result = addItem(restaurant.id, restaurant.name, line);
    if (result.conflict && cartRestaurantId && cartRestaurantName) {
      Alert.alert(
        "Start a new cart?",
        `Your cart contains items from ${cartRestaurantName}. Adding this dish will clear that cart.`,
        [
          { text: "Cancel", style: "cancel" },
          { text: "Start New Cart", style: "destructive", onPress: () => replaceCartWithItem(restaurant.id, restaurant.name, line) },
        ],
      );
    }
  };

  if (loading && !rows.length) {
    return <View style={styles.loading}><GooCartLoader compact label="Loading nearby menus…" /></View>;
  }
  if (!loading && !rows.length) {
    return error ? <View style={styles.error}><Text style={styles.errorText}>{error}</Text></View> : null;
  }

  return (
    <View style={styles.section}>
      <SectionHeader title="Dishes from nearby restaurants" subtitle="Fresh picks, mixed across your nearby kitchens" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.discoveryRow}>
        {discoveryRows.map(({ restaurant, item }) => {
          const quantity = quantityFor(item.id);
          const line = cartItems.find((entry) => entry.foodItemId === item.id);
          const openRestaurant = () => router.push({ pathname: "/food/restaurant/[id]", params: { id: restaurant.id } });
          const add = () => item.variants?.length || item.addonGroups?.length ? openRestaurant() : commit(restaurant, item);
          return (
            <View key={`${restaurant.id}:${item.id}`} style={styles.discoveryCard}>
              <Pressable onPress={openRestaurant} accessibilityRole="button" accessibilityLabel={`${item.name} from ${restaurant.name}`}>
                <RemoteImage uri={item.imageUrl} fallbackLabel={item.name} style={styles.discoveryImage} contentFit="cover" />
                <View style={styles.discoveryBody}>
                  <Text style={styles.discoveryRestaurant} numberOfLines={1}>{restaurant.name}</Text>
                  <View style={styles.discoveryBadge}><VegBadge veg={item.veg} /></View>
                  <Text style={styles.discoveryName} numberOfLines={2}>{item.name}</Text>
                  <Text style={styles.discoveryPrice}>₹{item.price}</Text>
                </View>
              </Pressable>
              {quantity > 0 && line ? (
                <View style={styles.discoveryStepper}>
                  <Pressable onPress={() => updateQty(line.lineId, -1)} hitSlop={8}><Icon name="minus" size={14} color={colors.primary} /></Pressable>
                  <Text style={styles.discoveryQty}>{quantity}</Text>
                  <Pressable onPress={() => commit(restaurant, item)} hitSlop={8}><Icon name="plus" size={14} color={colors.primary} /></Pressable>
                </View>
              ) : (
                <Pressable onPress={add} style={({ pressed }) => [styles.discoveryAdd, pressed && styles.pressed]} accessibilityRole="button">
                  <Text style={styles.discoveryAddText}>ADD</Text>
                </Pressable>
              )}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md, paddingHorizontal: spacing.lg, marginTop: spacing.sm },
  discoveryRow: { gap: spacing.md, paddingRight: spacing.lg },
  discoveryCard: { width: 190, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, overflow: "hidden", paddingBottom: spacing.sm },
  discoveryImage: { width: "100%", height: 126, backgroundColor: colors.background },
  discoveryBody: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, gap: 4 },
  discoveryRestaurant: { color: colors.primary, fontSize: 11, fontWeight: "800" },
  discoveryBadge: { position: "absolute", top: 8, right: spacing.md },
  discoveryName: { ...typography.bodyStrong, fontSize: 14, lineHeight: 18 },
  discoveryPrice: { ...typography.bodyStrong, fontSize: 14 },
  discoveryAdd: { alignSelf: "flex-end", marginTop: spacing.sm, marginRight: spacing.md, minWidth: 58, paddingVertical: 7, paddingHorizontal: spacing.md, alignItems: "center", borderRadius: radius.sm, borderWidth: 1.5, borderColor: colors.primary, backgroundColor: colors.white },
  discoveryAddText: { color: colors.primary, fontSize: 11, fontWeight: "900" },
  discoveryStepper: { alignSelf: "flex-end", marginTop: spacing.sm, marginRight: spacing.md, width: 78, height: 30, paddingHorizontal: spacing.xs, borderRadius: radius.sm, backgroundColor: colors.primaryMuted, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  discoveryQty: { color: colors.primary, fontWeight: "900", fontSize: 13 },
  pressed: { opacity: 0.72 },
  loading: { alignItems: "center", paddingVertical: spacing.xl },
  error: { marginHorizontal: spacing.lg, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  errorText: { ...typography.caption, color: colors.muted },
});
