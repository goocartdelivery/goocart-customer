import { useCallback, useEffect, useRef, useState } from "react";
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useActiveServiceStore } from "@/store/useActiveServiceStore";
import { useCatalogStore } from "@/store/useCatalogStore";
import { Banner, ServiceType } from "@/types";
import { colors, radius, spacing, typography } from "@/theme";
import { mediaUrl } from "@/services/mediaUrl";
import { serviceConfig } from "@/constants/serviceHome";

const AUTO_MS = 4000;
const SIDE = spacing.lg;

/**
 * Admin-managed promo carousel — Blinkit/Swiggy-style inset rounded cards
 * with deal chips and page dots.
 */
export function HomeBannerCarousel({ bannerIds, allowFallback = true }: { bannerIds?: string[]; allowFallback?: boolean } = {}) {
  const { width: screenW } = useWindowDimensions();
  const cardW = screenW - SIDE * 2;
  const bannerHeight = Math.round(cardW * 0.48);
  const active = useActiveServiceStore((s) => s.active);
  const banners = useCatalogStore((s) => s.banners);
  const bannersService = useCatalogStore((s) => s.bannersService);
  const loadBanners = useCatalogStore((s) => s.loadBanners);

  const scrollRef = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setIndex(0);
    void loadBanners(active).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [active, loadBanners]);

  const loadedSlides = bannersService === active ? banners : [];
  const slides = bannerIds ? loadedSlides.filter((banner) => bannerIds.includes(banner.id)) : loadedSlides;

  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = setInterval(() => {
      setIndex((prev) => {
        const next = (prev + 1) % slides.length;
        scrollRef.current?.scrollTo({ x: next * screenW, animated: true });
        return next;
      });
    }, AUTO_MS);
    return () => clearInterval(timer);
  }, [slides.length, screenW]);

  const onScrollEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const x = e.nativeEvent.contentOffset.x;
      const next = Math.round(x / Math.max(screenW, 1));
      setIndex(Math.max(0, Math.min(next, slides.length - 1)));
    },
    [screenW, slides.length],
  );

  const onPress = (banner: Banner) => {
    if (banner.linkType === "PRODUCTS") {
      router.push({ pathname: "/banner/[id]", params: { id: banner.id } });
      return;
    }
    if (banner.linkType === "RESTAURANT" && banner.linkTargetId) {
      router.push({ pathname: "/food/restaurant/[id]", params: { id: banner.linkTargetId } });
      return;
    }
    if (banner.linkType === "SERVICE" && banner.linkTargetId) {
      const service = banner.linkTargetId as ServiceType;
      useActiveServiceStore.getState().setActive(service);
      if (service !== "FOOD" && service !== "GROCERY" && service !== "VEGETABLES" && service !== "MART" && service !== "MEDICINE" && service !== "MEAT") {
        router.push({ pathname: "/service/[type]", params: { type: service } });
      }
    }
  };

  if (loading && slides.length === 0) {
    return (
      <View style={styles.outer}>
        <View style={[styles.skeleton, { width: cardW, height: bannerHeight }]} />
      </View>
    );
  }

  // Keep Vegetables visibly merchandised even when Admin has not created a
  // service-specific banner yet. Admin-managed slides still take priority.
  if (allowFallback && slides.length === 0 && active === "VEGETABLES") {
    const hero = serviceConfig(active).hero;
    if (!hero.image) return null;
    return (
      <View style={styles.outer}>
        <Pressable
          style={[styles.card, styles.fallbackCard, { width: cardW, height: bannerHeight, marginHorizontal: SIDE }]}
          onPress={() => router.push("/categories")}
          accessibilityRole="button"
          accessibilityLabel={`${hero.title} ${hero.ctaLabel}`}
        >
          <Image source={hero.image} style={StyleSheet.absoluteFillObject} contentFit="cover" transition={200} />
          <View style={styles.scrim} pointerEvents="none" />
          <View style={styles.copy} pointerEvents="none">
            <Text style={styles.dealChipText}>{hero.kicker}</Text>
            <Text style={styles.title} numberOfLines={2}>{hero.title}</Text>
            <Text style={styles.subtitle} numberOfLines={2}>{hero.subtitle}</Text>
            <View style={styles.heroCta}>
              <Text style={styles.heroCtaText}>{hero.ctaLabel}  ›</Text>
            </View>
          </View>
        </Pressable>
      </View>
    );
  }

  if (slides.length === 0) return null;

  return (
    <View style={styles.outer}>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScrollEnd}
        decelerationRate="fast"
        style={{ height: bannerHeight }}
      >
        {slides.map((banner) => (
          <View key={banner.id} style={{ width: screenW, paddingHorizontal: SIDE }}>
            <Pressable
              style={[styles.card, { width: cardW, height: bannerHeight }]}
              onPress={() => onPress(banner)}
              accessibilityRole="button"
              accessibilityLabel={banner.title || "Promo banner"}
            >
              <Image source={{ uri: mediaUrl(banner.imageUrl) }} style={StyleSheet.absoluteFillObject} contentFit="cover" transition={200} />
              <View style={styles.scrim} pointerEvents="none" />
              {banner.dealLabel && banner.dealLabel !== "No extra discount" ? (
                <View style={styles.dealChip} pointerEvents="none">
                  <Text style={styles.dealChipText}>{banner.dealLabel}</Text>
                </View>
              ) : null}
              {(banner.title || banner.subtitle) ? (
                <View style={styles.copy} pointerEvents="none">
                  {banner.title ? (
                    <Text style={styles.title} numberOfLines={2}>
                      {banner.title}
                    </Text>
                  ) : null}
                  {banner.subtitle ? (
                    <Text style={styles.subtitle} numberOfLines={2}>
                      {banner.subtitle}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </Pressable>
          </View>
        ))}
      </ScrollView>
      {slides.length > 1 ? (
        <View style={styles.dots}>
          {slides.map((b, i) => (
            <View key={b.id} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    width: "100%",
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
  },
  card: {
    borderRadius: radius.xl,
    overflow: "hidden",
    backgroundColor: "#E8E4E0",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.12,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
      },
      android: { elevation: 4 },
      default: {},
    }),
  },
  fallbackCard: {
    justifyContent: "flex-end",
  },
  skeleton: {
    marginHorizontal: SIDE,
    borderRadius: radius.xl,
    backgroundColor: "#ECE8E4",
  },
  scrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.18)",
  },
  dealChip: {
    position: "absolute",
    top: spacing.md,
    left: spacing.md,
    backgroundColor: colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  dealChipText: { color: colors.white, fontSize: 11, fontWeight: "800" },
  copy: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    padding: spacing.lg,
  },
  title: { ...typography.h2, color: colors.white, marginBottom: 4, textShadowColor: "rgba(0,0,0,0.35)", textShadowRadius: 6 },
  subtitle: { ...typography.caption, color: "rgba(255,255,255,0.92)", fontWeight: "600" },
  heroCta: {
    alignSelf: "flex-start",
    marginTop: spacing.sm,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  heroCtaText: { color: "#166534", fontWeight: "800", fontSize: 12 },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
    marginTop: spacing.sm,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: "#D4CFCA",
  },
  dotActive: {
    backgroundColor: colors.primary,
    width: 18,
  },
});
