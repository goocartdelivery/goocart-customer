import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import type { Href } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "@/components/ScreenHeader";
import { colors, radius, spacing, typography } from "@/theme";
import { useAuthStore } from "@/store/useAuthStore";
import { useLocationStore } from "@/store/useLocationStore";
import { checkFresh365Eligibility, getFresh365Plans, listFresh365Subscriptions, type Fresh365Plan, type Fresh365Subscription } from "@/services/Fresh365Service";
import { dailyVegetableGrams, dietaryLabel, fixedVegetableText, isNonVegetarianPlan, weeklyChickenText, weeklyEggText, weightText } from "@/utils/fresh365Benefits";

const money = (paise: number) => `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const validLocation = (location: ReturnType<typeof useLocationStore.getState>["selected"]) => Boolean(location && Number.isFinite(Number(location.latitude)) && Number.isFinite(Number(location.longitude)));
const text = (value: unknown) => String(value ?? "").replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
const PACKAGE_ORDER: Record<string, number> = { DUO: 1, FAMILY: 2, PLUS: 3, GRAND: 4 };
const membershipStatus = (value: unknown) => String(value ?? "").trim().toUpperCase();
const customerMessage = (error: unknown, fallback: string) => {
  const message = error instanceof Error ? error.message : "";
  if (/network|timeout|reach|fetch/i.test(message)) return "We couldn’t connect right now. Your membership is safe—check your connection and try again.";
  if (/unauthori|sign in|token/i.test(message)) return "Please sign in again to view your Fresh365 membership.";
  if (/location|branch|service|eligible/i.test(message)) return "Fresh365 is not available at this address yet. Choose another saved address to check again.";
  return fallback;
};

export default function Fresh365HomeScreen() {
  const user = useAuthStore((s) => s.user);
  const location = useLocationStore((s) => s.selected);
  const hasHydrated = useLocationStore((s) => s.hasHydrated);
  const [plans, setPlans] = useState<Fresh365Plan[]>([]);
  const [distanceKm, setDistanceKm] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [activeTier, setActiveTier] = useState<"GOLD" | "PLATINUM">("GOLD");
  const redirectedToMembership = useRef(false);

  const load = useCallback(async (refresh = false) => {
    if (!hasHydrated) return;
    if (refresh) setRefreshing(true); else setLoading(true);
    setError("");
    let existing: { subscriptions: Fresh365Subscription[] } = { subscriptions: [] };
    try {
      // Membership status is useful even when the customer is temporarily
      // outside the service area or the location picker is still hydrating.
      if (user) {
        try {
          existing = await listFresh365Subscriptions();
          const currentMembership = (existing.subscriptions ?? []).find((item) => ["PENDING_PAYMENT", "ACTIVE", "PAUSED"].includes(membershipStatus(item.status)));
          if (!refresh && currentMembership && !redirectedToMembership.current) {
            redirectedToMembership.current = true;
            router.replace({ pathname: "/fresh365/[id]", params: { id: currentMembership._id } } as unknown as Href);
            return;
          }
        } catch {
          // Continue to plans/location; a transient membership read should not
          // hide the rest of the Fresh365 discovery screen.
        }
      }
      if (!location || !validLocation(location)) {
        setError("Choose a saved map address to check Fresh365 availability.");
        setPlans([]);
        setLoading(false);
        return;
      }
      const selectedLocation = location;
      const address = { label: selectedLocation.label, address: selectedLocation.address, city: selectedLocation.city, state: selectedLocation.state ?? selectedLocation.region, pincode: selectedLocation.pincode ?? "", latitude: Number(selectedLocation.latitude), longitude: Number(selectedLocation.longitude) };
      const [eligibility, nextPlans] = await Promise.all([
        checkFresh365Eligibility(selectedLocation, address),
        getFresh365Plans(selectedLocation),
      ]);
      setDistanceKm(eligibility.distanceKm);
      const publishedPlans = nextPlans.filter((plan) => ["GOLD", "PLATINUM"].includes(String(plan.tier).toUpperCase()));
      setPlans(publishedPlans);
      if (!publishedPlans.some((plan) => String(plan.tier).toUpperCase() === "GOLD") && publishedPlans.some((plan) => String(plan.tier).toUpperCase() === "PLATINUM")) setActiveTier("PLATINUM");
    } catch (e) {
      setPlans([]);
      setError(customerMessage(e, "Fresh365 could not be loaded right now."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [hasHydrated, location, user]);

  useEffect(() => { void load(); }, [load]);
  const grouped = useMemo(() => {
    const sortPackages = (items: Fresh365Plan[]) => [...items].sort((a, b) => (PACKAGE_ORDER[String(a.package).toUpperCase()] ?? 99) - (PACKAGE_ORDER[String(b.package).toUpperCase()] ?? 99));
    return { GOLD: sortPackages(plans.filter((plan) => String(plan.tier).toUpperCase() === "GOLD")), PLATINUM: sortPackages(plans.filter((plan) => String(plan.tier).toUpperCase() === "PLATINUM")) };
  }, [plans]);
  const startPlan = (plan: Fresh365Plan) => {
    router.push({ pathname: "/fresh365/plan/[id]", params: { id: plan._id } } as unknown as Href);
  };
  const tierSection = (tier: "GOLD" | "PLATINUM") => {
    if (!grouped[tier].length) return null;
    return <View style={[styles.tierGroup, tier === "PLATINUM" && styles.platinumGroup]}><View style={styles.tierHeader}><View><View style={styles.tierTitleRow}><Text style={styles.tier}>{tier}</Text><View style={styles.livePill}><Ionicons name="checkmark-circle" size={13} color={colors.success} /><Text style={styles.livePillText}>Live plan</Text></View></View><Text style={styles.tierCopy}>{tier === "GOLD" ? "Vegetarian everyday essentials" : "Vegetarian or non-vegetarian benefits"}</Text></View><Text style={styles.tierMark}>{tier === "GOLD" ? "G" : "P"}</Text></View><View style={styles.planGrid}>{grouped[tier].map((plan) => { const grams = dailyVegetableGrams(plan); const nonVeg = isNonVegetarianPlan(plan); return <View key={plan._id} style={[styles.planCard, nonVeg ? styles.nonVegCard : styles.vegCard]}><View style={styles.planTop}><View><Text style={styles.package}>{text(plan.package)}</Text><Text style={styles.planMeta}>{plan.validityDays} day membership</Text></View><View style={styles.priceBlock}><Text style={[styles.price, nonVeg ? styles.nonVegText : styles.vegText]}>{money(plan.pricePaise)}</Text><Text style={styles.priceMeta}>one-time</Text></View></View><View style={styles.chipRow}><View style={[styles.infoChip, nonVeg ? styles.nonVegChip : styles.vegChip]}><Ionicons name="people-outline" size={15} color={nonVeg ? styles.nonVegText.color : styles.vegText.color} /><Text style={styles.infoChipText}>Up to {plan.memberLimit} members</Text></View>{grams ? <View style={styles.infoChip}><Ionicons name="leaf-outline" size={15} color={colors.success} /><Text style={styles.infoChipText}>{weightText(grams)} daily</Text></View> : null}</View><Text style={[styles.dietaryLabel, nonVeg ? styles.nonVegText : styles.vegText]}>{dietaryLabel(plan)}</Text><View style={[styles.benefitSummary]}><Text style={[styles.benefitLine]}>🍅 {fixedVegetableText(plan)}</Text>{nonVeg ? <><Text style={styles.benefitLine}>🥚 {weeklyEggText(plan.memberLimit)}</Text><Text style={styles.benefitLine}>🍗 {weeklyChickenText(plan.memberLimit)}</Text></> : null}</View><Pressable accessibilityRole="button" onPress={() => startPlan(plan)} style={[styles.primaryButton, nonVeg ? styles.nonVegButton : styles.vegButton]}><Text style={styles.primaryText}>View plan</Text><Ionicons name="arrow-forward" size={18} color={colors.surface} /></Pressable></View>; })}</View></View>;
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title="Fresh365" subtitle="A fresh box planned around your household" />
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={colors.primary} />}>
        <View style={styles.hero}>
          <Image source={require("../../assets/images/basket.webp")} style={styles.heroVisual} resizeMode="contain" accessibilityLabel="Fresh produce basket" />
          <View style={styles.heroBadge}><Text style={styles.heroBadgeText}>365</Text></View>
          <Text style={styles.eyebrow}>GooCart membership</Text>
          <Text style={styles.heroTitle}>Fresh choices, every day.</Text>
          <Text style={styles.heroCopy}>Choose a Gold or Platinum household plan. Your price, benefits and daily allowance are confirmed for your address before you pay.</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push("/location")} style={styles.location}>
            <View style={{ flex: 1 }}><Text style={styles.locationLabel}>Delivering to</Text><Text style={styles.locationText}>{validLocation(location) ? `${location?.label} · ${location?.city}` : "Choose a map location"}</Text></View>
            <Text style={styles.link}>Change</Text>
          </Pressable>
          {distanceKm !== null ? <Text style={styles.distance}>Eligible branch · {distanceKm.toFixed(1)} km away</Text> : null}
        </View>
        <View style={styles.promiseCard}><View style={styles.promiseCopy}><Text style={styles.promiseEyebrow}>FROM YOUR BRANCH TO YOUR DOOR</Text><Text style={styles.promiseTitle}>A better box, every morning.</Text><Text style={styles.promiseBody}>Choose what your household needs, then manage every delivery from one calm dashboard.</Text></View><Image source={require("../../assets/images/vegatables.webp")} style={styles.promiseImage} resizeMode="contain" accessibilityLabel="Fresh vegetables" /></View>
        <View style={styles.section}>
          <View><Text style={styles.sectionTitle}>Choose your membership</Text><Text style={styles.sectionCopy}>Packages and pricing are live from your eligible franchise.</Text></View>
          {loading ? <View style={styles.loading}><ActivityIndicator color={colors.primary} /><Text style={styles.cardCopy}>Checking service area and published plans…</Text></View> : null}
          {!loading && error ? <View style={styles.stateCard}><View style={styles.stateIcon}><Ionicons name="location-outline" size={22} color={colors.primary} /></View><Text style={styles.cardTitle}>Fresh365 is unavailable here</Text><Text style={styles.cardCopy}>{error}</Text><View style={styles.stateActions}><Pressable accessibilityRole="button" onPress={() => router.push("/location")} style={styles.secondaryAction}><Text style={styles.secondaryActionText}>Choose address</Text></Pressable><Pressable accessibilityRole="button" onPress={() => void load()} style={styles.retry}><Text style={styles.retryText}>Try again</Text></Pressable></View></View> : null}
          {!loading && !error && plans.length === 0 ? <View style={styles.stateCard}><Text style={styles.cardTitle}>No published memberships</Text><Text style={styles.cardCopy}>There are no Gold or Platinum plans available for this branch right now.</Text></View> : null}
          <View style={styles.tierTabs} accessibilityRole="tablist">
          {(["GOLD", "PLATINUM"] as const).map((tier) => <Pressable key={tier} accessibilityRole="tab" accessibilityState={{ selected: activeTier === tier }} onPress={() => setActiveTier(tier)} style={[styles.tierTab, activeTier === tier && styles.tierTabActive]}><Text style={[styles.tierTabText, activeTier === tier && styles.tierTabTextActive]}>{tier === "GOLD" ? "Gold · Vegetarian" : "Platinum · Veg / Non-veg"}</Text></Pressable>)}
          </View>
          {tierSection(activeTier)}
        </View>
        <Text style={styles.disclaimer}>Your membership, pricing and delivery benefits are confirmed securely before activation.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background }, content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl }, hero: { backgroundColor: "#E5F5EB", borderRadius: radius.xl, borderWidth: 1, borderColor: "#A8DAB8", padding: spacing.lg, paddingRight: 96, gap: spacing.sm, overflow: "hidden" }, heroVisual: { position: "absolute", right: 8, top: 8, width: 88, height: 88, opacity: 0.9 }, heroBadge: { width: 54, height: 54, borderRadius: 27, backgroundColor: "#12633A", justifyContent: "center", alignItems: "center" }, heroBadgeText: { color: "#D8F5DF", fontSize: 20, fontWeight: "800" }, eyebrow: { ...typography.eyebrow, color: colors.success }, heroTitle: { ...typography.h1, color: "#125B32" }, heroCopy: { ...typography.body, color: colors.text, lineHeight: 21 }, location: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.xs }, locationLabel: { ...typography.caption, color: colors.muted }, locationText: { ...typography.bodyStrong, flex: 1 }, link: { ...typography.captionStrong, color: colors.primary }, distance: { ...typography.caption, color: colors.success }, promiseCard: { minHeight: 150, borderRadius: radius.xl, backgroundColor: "#FFF4E8", borderWidth: 1, borderColor: "#FFD7AE", padding: spacing.lg, overflow: "hidden", justifyContent: "center" }, promiseCopy: { width: "58%", gap: spacing.xs }, promiseEyebrow: { ...typography.eyebrow, color: "#C85D1B" }, promiseTitle: { ...typography.h2, color: colors.text }, promiseBody: { ...typography.caption, color: colors.muted, lineHeight: 18 }, promiseImage: { position: "absolute", right: 0, bottom: 0, width: 136, height: 136, opacity: 0.94 }, section: { gap: spacing.md }, sectionTitle: { ...typography.h2, color: colors.text }, sectionCopy: { ...typography.caption, marginTop: 3 }, howItWorks: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, gap: spacing.md }, howRow: { flexDirection: "row", gap: spacing.sm }, howItem: { flex: 1, gap: 3 }, number: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primaryMuted, color: colors.primary, textAlign: "center", textAlignVertical: "center", fontWeight: "800" }, howTitle: { ...typography.captionStrong, color: colors.text }, planGrid: { gap: spacing.sm }, tierTabs: { flexDirection: "row", backgroundColor: colors.background, borderRadius: radius.pill, padding: 4, gap: 4 }, tierTab: { flex: 1, minHeight: 42, justifyContent: "center", alignItems: "center", borderRadius: radius.pill }, tierTabActive: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.primary }, tierTabText: { ...typography.captionStrong, color: colors.muted, textAlign: "center" }, tierTabTextActive: { color: colors.primary }, tierGroup: { backgroundColor: "#F6FCF7", borderRadius: radius.lg, borderWidth: 1, borderColor: "#C7E8CE", padding: spacing.md, gap: spacing.md }, platinumGroup: { backgroundColor: "#FFF9ED", borderColor: "#F1D899" }, tierHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, tierTitleRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm }, livePill: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: spacing.xs, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.surface }, livePillText: { ...typography.caption, color: colors.success, fontWeight: "700" }, tier: { ...typography.h2, color: "#12633A" }, tierCopy: { ...typography.caption, color: colors.muted }, tierMark: { width: 38, height: 38, borderRadius: 19, backgroundColor: "#12633A", color: colors.surface, textAlign: "center", textAlignVertical: "center", fontWeight: "800", fontSize: 18 }, planCard: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.sm, shadowColor: "#0B4E2E", shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 }, vegCard: { borderColor: "#B9DEC3" }, nonVegCard: { borderColor: "#F5A39D", backgroundColor: "#FFF8F7" }, planTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, priceBlock: { alignItems: "flex-end" }, price: { ...typography.h2, color: colors.text }, vegText: { color: "#128343" }, nonVegText: { color: "#C62828" }, priceMeta: { ...typography.caption, color: colors.muted }, planMeta: { ...typography.caption, color: colors.muted, marginTop: 2 }, package: { ...typography.bodyStrong, color: colors.text }, benefit: { ...typography.captionStrong, color: colors.success }, chipRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }, infoChip: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.background, borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 6 }, vegChip: { backgroundColor: "#EAF7EE" }, nonVegChip: { backgroundColor: "#FDECEA" }, infoChipText: { ...typography.caption, color: colors.text }, dietaryLabel: { ...typography.captionStrong }, benefitSummary: { gap: 3, padding: spacing.sm, borderRadius: radius.sm, backgroundColor: "#FFF0EE" }, benefitLine: { ...typography.caption, color: "#7F1D1D" }, cardCopy: { ...typography.caption, lineHeight: 18 }, vegButton: { backgroundColor: "#128343" }, nonVegButton: { backgroundColor: "#C62828" }, primaryButton: { backgroundColor: colors.primary, minHeight: 44, borderRadius: radius.md, justifyContent: "center", alignItems: "center", flexDirection: "row", gap: spacing.sm, marginTop: spacing.xs }, primaryText: { ...typography.button }, subscription: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }, cardTitle: { ...typography.bodyStrong, color: colors.text }, chevron: { color: colors.primary, fontSize: 28, paddingHorizontal: spacing.xs }, renewalCard: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: "#FFF4E8", borderWidth: 1, borderColor: "#FFD7AE" }, renewalIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }, renewalButton: { borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: colors.primaryMuted }, renewalButtonText: { ...typography.captionStrong, color: colors.primary }, loading: { minHeight: 100, justifyContent: "center", alignItems: "center", gap: spacing.sm }, stateCard: { alignItems: "center", gap: spacing.sm, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }, stateIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primaryMuted, justifyContent: "center", alignItems: "center" }, stateActions: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.xs }, secondaryAction: { borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.pill }, secondaryActionText: { ...typography.captionStrong, color: colors.text }, retry: { backgroundColor: colors.primaryMuted, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.pill }, retryText: { ...typography.captionStrong, color: colors.primary }, disclaimer: { ...typography.caption, lineHeight: 18, textAlign: "center", paddingHorizontal: spacing.md },
});
