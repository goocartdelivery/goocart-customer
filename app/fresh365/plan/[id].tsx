import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import type { Href } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { ScreenHeader } from "@/components/ScreenHeader";
import { RemoteImage } from "@/components/RemoteImage";
import { colors, radius, spacing, typography } from "@/theme";
import { useAuthStore } from "@/store/useAuthStore";
import { useLocationStore } from "@/store/useLocationStore";
import { getFresh365Plans, checkFresh365Eligibility, type Fresh365Plan } from "@/services/Fresh365Service";
import { dailyVegetableGrams, dietaryLabel, fixedVegetableText, isNonVegetarianPlan, weeklyChickenText, weeklyEggText, weightText } from "@/utils/fresh365Benefits";

const money = (paise: number) => `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const label = (value: unknown) => String(value ?? "").replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
const validLocation = (location: ReturnType<typeof useLocationStore.getState>["selected"]) => Boolean(location && Number.isFinite(Number(location.latitude)) && Number.isFinite(Number(location.longitude)));
const asRecord = (value: unknown): Record<string, unknown> => value && typeof value === "object" ? value as Record<string, unknown> : {};
const asList = (value: unknown): Record<string, unknown>[] => Array.isArray(value) ? value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object") : [];

function withoutBasicWeeklyEssentials(items: Record<string, unknown>[]) {
  // Potatoes, garlic and ginger are regular grocery staples, not part of the
  // Fresh365 weekly box. Older plan snapshots may still contain them, so hide
  // those legacy rows while keeping every other backend-published benefit.
  return items.filter((item) => !/potato|garlic|ginger/i.test(String(item.name ?? item.productName ?? item.title ?? "")));
}

function displaySlots(value: unknown): string {
  if (Array.isArray(value)) {
    const labels = value.map((slot) => typeof slot === "string" ? slot : typeof slot === "object" && slot ? String((slot as Record<string, unknown>).label ?? (slot as Record<string, unknown>).name ?? "") : "").filter(Boolean);
    if (labels.length) return labels.join(" · ");
  }
  if (typeof value === "string" && value.trim()) return value;
  return "Available slots are verified for your address";
}

function quantityText(item: Record<string, unknown>) {
  const quantity = item.quantity ?? item.quantityGrams ?? item.grams ?? item.amount;
  if (quantity == null || quantity === "") return "";
  return `${String(quantity)}${item.unit ? ` ${String(item.unit)}` : item.quantityGrams != null || item.grams != null ? " g" : ""}`;
}

function BenefitRow({ item, free = false }: { item: Record<string, unknown>; free?: boolean }) {
  const image = item.imageUrl ?? item.image ?? item.productImageUrl;
  const name = String(item.name ?? item.productName ?? item.title ?? "Included product");
  const quantity = quantityText(item);
  const frequency = item.frequency ?? item.deliveryFrequency;
  return (
    <View style={styles.benefitRow}>
      {image ? <RemoteImage uri={image} fallbackLabel={name} style={styles.benefitImage} contentFit="cover" /> : <View style={styles.benefitIcon}><Ionicons name={free ? "gift-outline" : "leaf-outline"} size={18} color={free ? colors.primary : colors.success} /></View>}
      <View style={styles.benefitCopy}><Text style={styles.bodyStrong}>{name}</Text><Text style={styles.caption}>{[quantity, frequency ? label(frequency) : null, item.isFixed === true ? "Included" : null].filter(Boolean).join(" · ") || "As published for this plan"}</Text></View>
      {free ? <Text style={styles.freeLabel}>FREE</Text> : null}
    </View>
  );
}

function BenefitSection({ title, subtitle, items, free = false }: { title: string; subtitle?: string; items: Record<string, unknown>[]; free?: boolean }) {
  if (!items.length) return null;
  return <View style={styles.panel}><Text style={styles.sectionTitle}>{title}</Text>{subtitle ? <Text style={styles.body}>{subtitle}</Text> : null}{items.map((item, index) => <BenefitRow key={`${String(item._id ?? item.id ?? item.name ?? index)}`} item={item} free={free} />)}</View>;
}

export default function Fresh365PlanDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const user = useAuthStore((state) => state.user);
  const location = useLocationStore((state) => state.selected);
  const insets = useSafeAreaInsets();
  const [plan, setPlan] = useState<Fresh365Plan | null>(null);
  const [distanceKm, setDistanceKm] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const selectedLocation = location;
    if (!id || !selectedLocation || !validLocation(selectedLocation)) {
      setError(!validLocation(selectedLocation) ? "Choose a saved map address before viewing this plan." : "This Fresh365 plan link is incomplete.");
      setLoading(false);
      return;
    }
    setLoading(true); setError("");
    try {
      const address = { label: selectedLocation.label, address: selectedLocation.address, city: selectedLocation.city, state: selectedLocation.state ?? selectedLocation.region, pincode: selectedLocation.pincode ?? "", latitude: Number(selectedLocation.latitude), longitude: Number(selectedLocation.longitude) };
      const serviceLocation = selectedLocation as Parameters<typeof getFresh365Plans>[0];
      const [plans, eligibility] = await Promise.all([getFresh365Plans(serviceLocation), checkFresh365Eligibility(serviceLocation, address)]);
      const selected = plans.find((item) => item._id === id);
      if (!selected) throw new Error("This plan is no longer published for your selected branch. Choose another Fresh365 plan.");
      setPlan(selected); setDistanceKm(eligibility.distanceKm);
    } catch (e) { setError(e instanceof Error ? e.message : "This Fresh365 plan could not be loaded."); }
    finally { setLoading(false); }
  }, [id, location]);

  useEffect(() => { void load(); }, [load]);

  const details = useMemo(() => {
    const benefits = asRecord(plan?.benefits);
    const entitlements = asRecord(benefits.entitlements);
    const mainVegetable = asRecord(entitlements.mainVegetable);
    const dailyFixed = asList(entitlements.dailyFixed);
    const weeklyFixed = withoutBasicWeeklyEssentials(asList(entitlements.weeklyFixed));
    const complimentary = asList(entitlements.complimentary ?? entitlements.freeProducts);
    const dailySelectable = asList(entitlements.dailySelectable ?? entitlements.selectableDaily);
    const weeklySelectable = withoutBasicWeeklyEssentials(asList(entitlements.weeklySelectable ?? entitlements.selectableWeekly));
    const eggs = asList(entitlements.eggs ?? entitlements.eggBenefits ?? benefits.eggs ?? benefits.eggBenefits);
    const chicken = asList(entitlements.chicken ?? entitlements.chickenBenefits ?? benefits.chicken ?? benefits.chickenBenefits);
    return { benefits, entitlements, mainVegetable, dailyFixed, weeklyFixed, complimentary, dailySelectable, weeklySelectable, eggs, chicken };
  }, [plan]);
  const dailyGrams = dailyVegetableGrams(plan);
  const nonVeg = isNonVegetarianPlan(plan);

  const subscribe = () => {
    if (!plan) return;
    if (!user) {
      router.push({ pathname: "/login", params: { returnTo: `/fresh365/subscribe?planId=${encodeURIComponent(plan._id)}` } });
      return;
    }
    router.push({ pathname: "/fresh365/subscribe", params: { planId: plan._id } } as unknown as Href);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <ScreenHeader title={plan ? `${label(plan.tier)} · ${label(plan.package)}` : "Fresh365 plan"} subtitle="Published benefits and eligibility" />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 112 + insets.bottom }]}>
        {loading ? <View style={styles.loading}><ActivityIndicator color={colors.primary} /><Text style={styles.body}>Loading this published plan…</Text></View> : null}
        {!loading && error ? <View style={styles.error}><Ionicons name="alert-circle-outline" size={25} color={colors.error} /><Text style={styles.errorText}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void load()} style={styles.retry}><Text style={styles.retryText}>Try again</Text></Pressable></View> : null}
        {!loading && plan ? <>
          <View style={[styles.hero, nonVeg ? styles.heroNonVeg : styles.heroVeg]}>
            <View style={styles.heroTop}><View style={[styles.tierBadge, nonVeg && styles.tierBadgeNonVeg]}><Text style={styles.tierBadgeText}>{String(plan.tier).toUpperCase() === "PLATINUM" ? "P" : "G"}</Text></View><View style={{ flex: 1, gap: 3 }}><Text style={[styles.eyebrow, nonVeg && styles.nonVegText]}>{label(plan.tier)} membership</Text><Text style={styles.heroTitle}>{label(plan.package)}</Text></View><Text style={[styles.heroPrice, nonVeg && styles.nonVegText]}>{money(plan.pricePaise)}</Text></View>
            <Text style={styles.bodyStrong}>{plan.validityDays} day membership · one-time payment</Text>
            <View style={styles.factRow}><View style={styles.fact}><Ionicons name="people-outline" size={17} color={nonVeg ? "#C62828" : colors.success} /><Text style={styles.factText}>Up to {plan.memberLimit} members</Text></View><View style={[styles.fact, nonVeg ? styles.nonVegFact : styles.vegFact]}><Ionicons name="leaf-outline" size={17} color={nonVeg ? "#C62828" : colors.success} /><Text style={[styles.factText, nonVeg ? styles.nonVegText : styles.vegText]}>{weightText(dailyGrams)} daily</Text></View></View>
            <Text style={[styles.dietaryLabel, nonVeg ? styles.nonVegText : styles.vegText]}>{dietaryLabel(plan)}</Text>
            <View style={[styles.comboSummary, nonVeg ? styles.comboSummaryNonVeg : styles.comboSummaryVeg]}><Text style={[styles.comboLine, nonVeg && styles.comboLineNonVeg]}>🍅 {fixedVegetableText(plan)}</Text>{nonVeg ? <><Text style={styles.comboLine}>🥚 {weeklyEggText(plan.memberLimit)}</Text><Text style={styles.comboLine}>🍗 {weeklyChickenText(plan.memberLimit)}</Text></> : null}</View>
            {distanceKm != null ? <Text style={styles.eligible}><Ionicons name="location-outline" size={14} color={colors.success} /> Eligible branch · {distanceKm.toFixed(1)} km from your address</Text> : null}
          </View>

          <View style={styles.panel}><Text style={styles.sectionTitle}>What is included in your combo?</Text><Text style={styles.body}>Your household quantity is shown clearly below. Product names and availability are confirmed by your selected branch.</Text><View style={styles.allowanceCard}><Text style={[styles.allowanceValue, nonVeg ? styles.nonVegText : styles.vegText]}>{weightText(dailyGrams)}</Text><View style={{ flex: 1 }}><Text style={styles.bodyStrong}>Daily vegetable allowance</Text><Text style={styles.caption}>{details.mainVegetable.incrementGrams ? `Choose in ${String(details.mainVegetable.incrementGrams)} g steps` : "Selection rules are confirmed during onboarding"} · up to {Math.min(2, Math.max(1, Number(details.mainVegetable.maxVarieties ?? 2)))} varieties</Text></View></View></View>
          <BenefitSection title="Choose your daily vegetables" subtitle="Selectable products and quantities published for this plan." items={details.dailySelectable} />
          <BenefitSection title="Daily guaranteed products" items={details.dailyFixed} />
          <BenefitSection title="Weekly essentials" items={details.weeklySelectable.length ? details.weeklySelectable : details.weeklyFixed} />
          <BenefitSection title="Free weekly benefits" items={details.complimentary} free />
          <BenefitSection title="Egg benefits" items={details.eggs} free />
          <BenefitSection title="Chicken benefits" items={details.chicken} free />

          <View style={styles.panel}><Text style={styles.sectionTitle}>Delivery information</Text><Text style={styles.body}>Your delivery schedule is confirmed for this address before payment and shown again in your membership dashboard.</Text><InfoRow label="Delivery frequency" value={String(details.entitlements.deliveryFrequency ?? details.entitlements.frequency ?? "Daily doorstep delivery")} /><InfoRow label="Selection cutoff" value={String(details.mainVegetable.selectionCutoffTime ?? details.entitlements.selectionCutoffTime ?? "Confirmed after address selection")} /><InfoRow label="Delivery slots" value={displaySlots(details.entitlements.deliverySlots ?? details.entitlements.slots ?? details.entitlements.deliverySlot)} /><InfoRow label="Delivery eligibility" value={distanceKm != null ? `Eligible branch · ${distanceKm.toFixed(1)} km from your address` : "Address checked before checkout"} /></View>
          <Text style={styles.disclaimer}>Price, benefits, quantity rules, delivery eligibility and payment activation are confirmed securely by GooCart before you continue.</Text>
        </> : null}
      </ScrollView>
      {!loading && plan ? <View style={[styles.sticky, { paddingBottom: Math.max(spacing.lg, insets.bottom + spacing.sm) }]}><View style={{ flex: 1 }}><Text style={styles.stickyLabel}>Selected plan</Text><Text style={styles.stickyPrice}>{money(plan.pricePaise)}</Text></View><Pressable accessibilityRole="button" onPress={subscribe} style={styles.subscribe}><Text style={styles.subscribeText}>Subscribe now</Text><Ionicons name="arrow-forward" size={19} color={colors.surface} /></Pressable></View> : null}
    </SafeAreaView>
  );
}

function InfoRow({ label: title, value }: { label: string; value: string }) { return <View style={styles.infoRow}><Text style={styles.caption}>{title}</Text><Text style={styles.bodyStrong}>{value}</Text></View>; }

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background }, content: { padding: spacing.lg, gap: spacing.md }, loading: { minHeight: 240, justifyContent: "center", alignItems: "center", gap: spacing.md }, error: { padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.errorMuted, alignItems: "center", gap: spacing.sm }, errorText: { ...typography.body, color: colors.error, textAlign: "center" }, retry: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.pill, backgroundColor: colors.surface }, retryText: { ...typography.captionStrong, color: colors.primary }, hero: { padding: spacing.lg, borderRadius: radius.xl, borderWidth: 1, gap: spacing.md }, heroVeg: { backgroundColor: "#E5F5EB", borderColor: "#A8DAB8" }, heroNonVeg: { backgroundColor: "#FFF3F2", borderColor: "#F5A39D" }, heroTop: { flexDirection: "row", alignItems: "center", gap: spacing.sm }, tierBadge: { width: 48, height: 48, borderRadius: 24, backgroundColor: "#12633A", alignItems: "center", justifyContent: "center" }, tierBadgeNonVeg: { backgroundColor: "#C62828" }, tierBadgeText: { color: colors.surface, fontSize: 22, fontWeight: "800" }, eyebrow: { ...typography.eyebrow, color: colors.success }, heroTitle: { ...typography.h1, color: "#125B32" }, heroPrice: { ...typography.h1, color: colors.success }, body: { ...typography.body, color: colors.muted, lineHeight: 20 }, bodyStrong: { ...typography.bodyStrong, color: colors.text }, caption: { ...typography.caption, color: colors.muted, lineHeight: 18 }, factRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }, fact: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: spacing.sm, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.surface }, vegFact: { backgroundColor: "#EAF7EE" }, nonVegFact: { backgroundColor: "#FDECEA" }, factText: { ...typography.captionStrong, color: colors.text }, vegText: { color: "#128343" }, nonVegText: { color: "#C62828" }, dietaryLabel: { ...typography.captionStrong }, comboSummary: { gap: 3, padding: spacing.sm, borderRadius: radius.sm }, comboSummaryVeg: { backgroundColor: "#EAF7EE" }, comboSummaryNonVeg: { backgroundColor: "#FDECEA" }, comboLine: { ...typography.caption, color: "#12733D" }, comboLineNonVeg: { color: "#7F1D1D" }, eligible: { ...typography.captionStrong, color: colors.success }, panel: { padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, gap: spacing.md }, sectionTitle: { ...typography.h2, color: colors.text }, allowanceCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: "#F6FCF7" }, allowanceValue: { ...typography.h1, color: colors.success }, benefitRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border }, benefitImage: { width: 48, height: 48, borderRadius: radius.sm }, benefitIcon: { width: 48, height: 48, borderRadius: radius.sm, backgroundColor: colors.primaryMuted, alignItems: "center", justifyContent: "center" }, benefitCopy: { flex: 1, gap: 2 }, freeLabel: { ...typography.captionStrong, color: colors.success }, infoRow: { gap: 3, paddingVertical: spacing.xs, borderBottomWidth: 1, borderBottomColor: colors.border }, howRow: { flexDirection: "row", alignItems: "center", gap: spacing.md }, number: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primaryMuted, color: colors.primary, textAlign: "center", textAlignVertical: "center", fontWeight: "800" }, disclaimer: { ...typography.caption, color: colors.muted, lineHeight: 18, textAlign: "center", paddingHorizontal: spacing.md }, sticky: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border }, stickyLabel: { ...typography.caption, color: colors.muted }, stickyPrice: { ...typography.h2, color: colors.success }, subscribe: { minHeight: 50, borderRadius: radius.md, backgroundColor: colors.primary, paddingHorizontal: spacing.lg, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm }, subscribeText: { ...typography.button },
});
