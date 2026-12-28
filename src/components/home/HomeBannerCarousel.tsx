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
import { router } from "expo-router";
import { useActiveServiceStore } from "@/store/useActiveServiceStore";
import { useCatalogStore } from "@/store/useCatalogStore";
import { Banner, ServiceType } from "@/types";
import { colors, radius, spacing, typography } from "@/theme";
import { RemoteImage } from "@/components/RemoteImage";
import { fetchBanners } from "@/services/BannerService";

const AUTO_MS = 4000;
const SIDE = spacing.lg;

/**
 * Admin-managed promo carousel — Blinkit/Swiggy-style inset rounded cards
 * with deal chips and page dots.
 */
export function HomeBannerCarousel({ bannerIds, allServices = false }: { bannerIds?: string[]; allServices?: boolean } = {}) {
  const { width: screenW } = useWindowDimensions();
  const cardW = screenW - SIDE * 2;
  const cardGap = spacing.sm;
  const bannerHeight = Math.round(cardW * 0.48);
  const active = useActiveServiceStore((s) => s.active);
  const banners = useCatalogStore((s) => s.banners);
  const bannersService = useCatalogStore((s) => s.bannersService);
  const loadBanners = useCatalogStore((s) => s.loadBanners);

  const scrollRef = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [allBanners, setAllBanners] = useState<Banner[]>([]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setIndex(0);
    if (allServices) {
      const services: ServiceType[] = ["FOOD", "GROCERY", "VEGETABLES", "MART", "MEDICINE", "MEAT"];
      void Promise.allSettled(services.map((service) => fetchBanners(service))).then((results) => {
        if (cancelled) return;
        const seen = new Set<string>();
        const merged: Banner[] = [];
        for (const result of results) {
          if (result.status !== "fulfilled") continue;
          for (const banner of result.value) {
            if (seen.has(banner.id)) continue;
            seen.add(banner.id);
            merged.push(banner);
          }
        }
        setAllBanners(merged);
        setLoading(false);
      });
    } else {
      void loadBanners(active).finally(() => {
        if (!cancelled) setLoading(false);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [active, allServices, loadBanners]);

  const loadedSlides = allServices ? allBanners : bannersService === active ? banners : [];
  // An empty admin ID list means “show the active banners for this service.”
  // Treating [] as a filter previously hid every combo banner from a
  // dynamically configured homepage section.
  const configuredSlides = bannerIds && bannerIds.length > 0
    ? loadedSlides.filter((banner) => bannerIds.includes(banner.id))
    : loadedSlides;
  // Homepage configurations can outlive a banner edit. If all configured IDs
  // are stale, keep showing the active service banners instead of hiding the
  // carousel completely.
  const slides = configuredSlides.length > 0 || loadedSlides.length === 0 ? configuredSlides : loadedSlides;
  const captionHeight = slides.some((banner) => banner.title || banner.subtitle || banner.dealLabel) ? 54 : 0;

  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = setInterval(() => {
      setIndex((prev) => {
        const next = (prev + 1) % slides.length;
        scrollRef.current?.scrollTo({ x: next * (cardW + cardGap), animated: true });
        return next;
      });
    }, AUTO_MS);
    return () => clearInterval(timer);
  }, [slides.length, cardW, cardGap]);

  const onScrollEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const x = e.nativeEvent.contentOffset.x;
      const next = Math.round(x / Math.max(cardW + cardGap, 1));
      setIndex(Math.max(0, Math.min(next, slides.length - 1)));
    },
    [cardW, cardGap, slides.length],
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

  if (slides.length === 0) return null;

  return (
    <View style={styles.outer}>
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: cardGap, paddingHorizontal: SIDE }}
        onMomentumScrollEnd={onScrollEnd}
        snapToInterval={cardW + cardGap}
        snapToAlignment="start"
        decelerationRate="fast"
        style={{ height: bannerHeight + captionHeight }}
      >
        {slides.map((banner) => (
          <View key={banner.id} style={{ width: cardW }}>
            <Pressable
              style={[styles.card, { width: cardW, height: bannerHeight + captionHeight }]}
              onPress={() => onPress(banner)}
              accessibilityRole="button"
              accessibilityLabel={banner.title || "Promo banner"}
            >
              <View style={{ height: bannerHeight }}>
                <RemoteImage uri={banner.imageUrl} fallbackLabel={banner.title || "Offer"} style={StyleSheet.absoluteFillObject} contentFit="cover" />
              </View>
              {captionHeight ? (
                <View style={styles.bannerCaption} pointerEvents="none">
                  <View style={styles.bannerCaptionCopy}>
                    <Text style={styles.bannerCaptionTitle} numberOfLines={1}>
                      {banner.title || banner.dealLabel || "Discover this offer"}
                    </Text>
                    {banner.subtitle || (banner.dealLabel && banner.dealLabel !== banner.title && banner.dealLabel !== "No extra discount") ? (
                      <Text style={styles.bannerCaptionDetail} numberOfLines={1}>
                        {banner.subtitle || banner.dealLabel}
                      </Text>
                    ) : null}
                  </View>
                  {banner.linkType !== "NONE" ? <Text style={styles.bannerCaptionArrow}>›</Text> : null}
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
  bannerCaption: {
    height: 54,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.md,
    backgroundColor: colors.white,
    gap: spacing.sm,
  },
  bannerCaptionCopy: { flex: 1, minWidth: 0 },
  bannerCaptionTitle: { ...typography.bodyStrong, color: colors.text, fontSize: 13 },
  bannerCaptionDetail: { ...typography.caption, color: colors.muted, fontSize: 11, marginTop: 2 },
  bannerCaptionArrow: { color: colors.primary, fontSize: 25, lineHeight: 28, fontWeight: "700" },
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
