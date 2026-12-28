import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, ScrollView, StyleSheet, Text, Pressable, View } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import { useActiveServiceStore } from "@/store/useActiveServiceStore";
import { useBackendServicesStore } from "@/store/useBackendServicesStore";
import { serviceConfig } from "@/constants/serviceHome";
import { mediaUrl } from "@/services/mediaUrl";
import { colors, spacing, typography } from "@/theme";

// Large category selector shown ABOVE the banner. Tapping a tab updates the
// single activeService store — the whole homepage reacts to it, no navigation,
// no page reload.  Placed outside WavyHero so it never overlaps the banner.
const SERVICE_EMOJIS: Record<string, string> = {
  FOOD: "🍔",
  GROCERY: "🛒",
  VEGETABLES: "🥬",
  MART: "🛍️",
  MEDICINE: "💊",
  MEAT: "🥩",
  BIKE_TAXI: "🛵",
  PARCEL: "📦",
};

export type ServiceTabsLayoutInfo = { type: string; x: number; width: number };

type Props = {
  onLayoutInfo?: (info: ServiceTabsLayoutInfo[]) => void;
  pillTranslateX?: Animated.Value;
  onScrollX?: Animated.Value;
  /** Home-only aggregate tab. It keeps the selected service intact while
   * letting the customer browse every catalogue on one screen. */
  allSelected?: boolean;
  onSelectAll?: () => void;
  onSelectService?: () => void;
};

// The colored "active" pill slides between tabs instead of teleporting. Tab
// x-positions are measured with onLayout (not hardcoded), so the pill tracks
// the right tab on every screen size — including when the row scrolls.
// If pillTranslateX is supplied from the parent (HomeScreen), we use that
// same Animated.Value so an external bridge/connection shape can track the
// exact same motion. Otherwise we fall back to a local value.
// onScrollX mirrors the row's horizontal scroll offset (content-space), so the
// parent can keep its header→tab connection glued to the pill when the row
// scrolls on narrow screens. We also auto-scroll the active tab fully into
// view so the connection never dangles off-screen.
export function ServiceTabs({ onLayoutInfo, pillTranslateX: externalX, onScrollX: externalScrollX, allSelected = false, onSelectAll, onSelectService }: Props = {}) {
  const active = useActiveServiceStore((s) => s.active);
  const setActive = useActiveServiceStore((s) => s.setActive);
  const theme = serviceConfig(active).theme;
  const services = useBackendServicesStore((s) => s.services);
  const servicesState = useBackendServicesStore((s) => s.state);
  const loadServices = useBackendServicesStore((s) => s.loadServices);

  const [tabX, setTabX] = useState<Record<string, number>>({});
  const [tabW, setTabW] = useState<number>(72);
  const [localX] = useState(() => new Animated.Value(0));
  const translateX = externalX ?? localX;
  const [localScrollX] = useState(() => new Animated.Value(0));
  const scrollX = externalScrollX ?? localScrollX;
  const initialized = useRef(false);
  const reportedRef = useRef<string>("");

  const [viewportW, setViewportW] = useState(0);
  const [contentW, setContentW] = useState(0);
  const currentScroll = useRef(0);
  const scrollRef = useRef<ScrollView>(null);
  const selectedTabKey = allSelected ? "__all__" : active;

  useEffect(() => { void loadServices(); }, [loadServices]);

  useEffect(() => {
    if (servicesState === "loaded" && services.length && !services.some((service) => service.type === active)) {
      setActive(services[0].type);
    }
  }, [active, services, servicesState, setActive]);

  const scrollEvent = useMemo(
    () =>
      // The listener below only runs when a native scroll event fires (never
      // during render), so tracking the offset in a ref here is intentionally
      // safe; the rule cannot tell render-time from event-time access.
      // JS driver (not native): this value feeds the header→tab connection
      // which also animates colors/opacity on the JS thread, and React Native
      // forbids mixing native + JS consumers of the same animated node.
      Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
        useNativeDriver: false,
        listener: (event: { nativeEvent: { contentOffset: { x: number } } }) => {
          currentScroll.current = event?.nativeEvent?.contentOffset?.x ?? 0;
        },
      }),
    // scrollX is a stable Animated.Value; the event is built once.
    [scrollX],
  );

  useEffect(() => {
    const x = tabX[selectedTabKey];
    if (x === undefined) return;
    if (!initialized.current) {
      initialized.current = true;
      translateX.setValue(x);
      return;
    }
    Animated.spring(translateX, {
      toValue: x,
      useNativeDriver: false,
      damping: 18,
      stiffness: 190,
      mass: 0.6,
    }).start();
  }, [selectedTabKey, tabX, translateX]);

  // Keep the active tab fully visible so the header connection stays on-screen:
  // scroll the row only when the tab is clipped (never on a simple tap that
  // leaves it visible, and never toward the past the row's boundaries).
  useEffect(() => {
    const plannedX = tabX[selectedTabKey];
    if (plannedX === undefined || viewportW <= 0) return;
    const maxScroll = Math.max(0, contentW - viewportW);
    const visiblePad = 24;
    const cur = currentScroll.current;
    const cutRight = plannedX + tabW > cur + viewportW - visiblePad;
    if (cutRight) {
      scrollRef.current?.scrollTo({ x: Math.min(plannedX + tabW + visiblePad - viewportW, maxScroll), animated: true });
    } else if (plannedX < cur + visiblePad) {
      scrollRef.current?.scrollTo({ x: Math.max(plannedX - visiblePad, 0), animated: true });
    }
  }, [selectedTabKey, tabX, tabW, viewportW, contentW]);

  const onLayoutTab = (type: string) => (e: { nativeEvent: { layout: { x: number; width: number } } }) => {
    const { x, width } = e.nativeEvent.layout;
    const tabChanged = width !== tabW;
    const prevX = tabX[type];
    if (tabChanged) setTabW(width);
    setTabX((prev) => (prev[type] === x ? prev : { ...prev, [type]: x }));
    if (onLayoutInfo) {
      const next: ServiceTabsLayoutInfo[] = Object.entries({ ...tabX, [type]: x }).map(([t, xx]) => {
        const w = t === type ? width : tabW;
        return { type: t, x: xx ?? 0, width: w };
      });
      const sig = next.map((n) => `${n.type}:${n.x.toFixed(0)}x${n.width.toFixed(0)}`).join("|");
      if (sig !== reportedRef.current) {
        reportedRef.current = sig;
        onLayoutInfo(next);
      }
    }
    // void usage to avoid unused lint when prevX used / not used
    void prevX;
  };

  return (
    <Animated.ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.wrap}
      style={styles.tabsScroll}
      onScroll={scrollEvent}
      scrollEventThrottle={16}
      onLayout={(e) => setViewportW(e.nativeEvent.layout.width)}
      onContentSizeChange={(w) => setContentW(w)}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.pill,
          { width: tabW, height: 80, backgroundColor: allSelected ? colors.primary : theme.primary, transform: [{ translateX }] },
        ]}
      />

      <Pressable
        key="__all__"
        onPress={() => onSelectAll?.()}
        onLayout={onLayoutTab("__all__")}
        accessibilityRole="button"
        accessibilityLabel="Browse all services"
        accessibilityState={{ selected: allSelected }}
        style={[styles.tab, allSelected ? styles.tabActive : styles.tabInactive]}
      >
        <View style={styles.iconCircle}>
          <Text style={styles.emoji}>✨</Text>
        </View>
        <Text style={[styles.label, { color: allSelected ? colors.white : colors.text }]} numberOfLines={1}>All</Text>
      </Pressable>

      {services.map((s) => {
        const isActive = !allSelected && s.type === active;
        return (
          <Pressable
            key={s.type}
            onPress={() => {
              onSelectService?.();
              setActive(s.type);
              if (s.type === "BIKE_TAXI" || s.type === "PARCEL") {
                router.push({ pathname: "/service/[type]", params: { type: s.type } });
              }
            }}
            onLayout={onLayoutTab(s.type)}
            accessibilityRole="button"
            accessibilityState={{ selected: isActive }}
            style={[
              styles.tab,
              isActive ? styles.tabActive : styles.tabInactive,
            ]}
          >
            <View style={styles.iconCircle}>
              {s.imageUrl ? (
                <Image source={{ uri: mediaUrl(s.imageUrl) }} style={styles.iconImage} contentFit="cover" />
              ) : s.type === "FOOD" ? (
                <Image source={require("../../../assets/images/beef.webp")} style={styles.iconImage} contentFit="cover" />
              ) : (
                <Text style={styles.emoji}>{SERVICE_EMOJIS[s.type] ?? "📦"}</Text>
              )}
            </View>
            <Text
              style={[styles.label, { color: isActive ? colors.white : colors.text }]}
              numberOfLines={1}
            >
              {s.label}
            </Text>
          </Pressable>
        );
      })}
    </Animated.ScrollView>
  );
}

const styles = StyleSheet.create({
  tabsScroll: {
    height: 92,
  },
  wrap: {
    gap: 10,
    paddingHorizontal: spacing.lg,
    paddingVertical: 6,
    alignItems: "center",
    position: "relative",
  },
  pill: {
    position: "absolute",
    left: 0,
    top: 6,
    width: 72,
    height: 80,
    borderRadius: 18,
    overflow: "hidden",
    zIndex: 0,
  },
  tab: {
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    width: 72,
    height: 80,
    borderRadius: 18,
    zIndex: 1,
  },
  tabActive: {
    backgroundColor: "transparent",
  },
  tabInactive: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: "#EDE8E4",
    shadowColor: "#1A120B",
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  emoji: { fontSize: 22 },
  iconImage: { width: 38, height: 38, borderRadius: 19 },
  label: { ...typography.captionStrong, fontSize: 11, textAlign: "center", fontWeight: "700" },
});
