import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import type { Href } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { ScreenHeader } from "@/components/ScreenHeader";
import { colors, radius, spacing, typography } from "@/theme";
import { useAuthStore } from "@/store/useAuthStore";
import { useLocationStore } from "@/store/useLocationStore";
import { asFresh365Address, checkFresh365Eligibility, clearFresh365EnrollmentKey, clearPendingFresh365Subscription, completeFresh365Payment, createFresh365Subscription, getFresh365EnrollmentKey, getFresh365Plans, listFresh365Subscriptions, quoteFresh365, savePendingFresh365Subscription, waitForFresh365Subscription, type Fresh365Plan, type Fresh365LocationAddress, type Fresh365Quote } from "@/services/Fresh365Service";
import { PaymentMethodIcon } from "@/components/PaymentMethodIcon";
import type { PaymentMethod } from "@/types";
import { dailyVegetableGrams, dietaryLabel, fixedVegetableText, isNonVegetarianPlan, weeklyChickenText, weeklyEggText, weightText } from "@/utils/fresh365Benefits";

const money = (paise: number) => `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const label = (value: unknown) => String(value ?? "").replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
const validLocation = (location: ReturnType<typeof useLocationStore.getState>["selected"]) => Boolean(location && Number.isFinite(Number(location.latitude)) && Number.isFinite(Number(location.longitude)));
const customerMessage = (error: unknown, fallback: string) => {
  const message = error instanceof Error ? error.message : "";
  if (/network|timeout|reach|fetch/i.test(message)) return "We couldn’t connect right now. Check your connection and try again.";
  if (/cancel|dismiss|closed/i.test(message)) return "Payment was cancelled. Your membership is reserved; resume secure payment when you’re ready.";
  if (/location|branch|service|eligible/i.test(message)) return "Fresh365 is not available at this address. Choose another saved address to continue.";
  return fallback;
};

export default function Fresh365SubscribeScreen() {
  const { planId } = useLocalSearchParams<{ planId: string }>();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const location = useLocationStore((s) => s.selected);
  const [plans, setPlans] = useState<Fresh365Plan[]>([]);
  const [plan, setPlan] = useState<Fresh365Plan | null>(null);
  const [names, setNames] = useState(user?.name ?? "");
  const [quote, setQuote] = useState<Fresh365Quote | null>(null);
  const [couponCode, setCouponCode] = useState("");
  const [couponMessage, setCouponMessage] = useState("");
  const [couponBusy, setCouponBusy] = useState(false);
  const [branchId, setBranchId] = useState("");
  const [eligibilityReady, setEligibilityReady] = useState(false);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const redirectedActive = useRef(false);
  const memberNames = useMemo(() => names.split(/[\n,]+/).map((name) => name.trim()).filter(Boolean), [names]);

  // Payment recovery is handled by the membership dashboard after a real
  // checkout begins. Do not show an old local payment session while a customer
  // is starting a fresh plan.
  useEffect(() => {
    void clearPendingFresh365Subscription();
  }, []);

  // A stale deep link or old navigation state must never make an already
  // active customer start a second membership. The signed-in account is the
  // source of truth; route directly to its existing dashboard.
  useEffect(() => {
    if (!user || !planId || redirectedActive.current) return;
    void listFresh365Subscriptions().then(({ subscriptions }) => {
      const active = subscriptions.find((item) =>
        ["ACTIVE", "PAUSED"].includes(String(item.status).toUpperCase()),
      );
      if (active && !redirectedActive.current) {
        redirectedActive.current = true;
        router.replace({ pathname: "/fresh365/[id]", params: { id: active._id } } as unknown as Href);
      }
    }).catch(() => {});
  }, [user, planId]);

  const load = useCallback(async () => {
    if (!location || !validLocation(location) || !planId) {
      setError(!location || !validLocation(location) ? "Choose a delivery address from the map before subscribing." : "This plan link is incomplete. Return to Fresh365 and choose a published plan.");
      setLoading(false);
      return;
    }
    setLoading(true); setError("");
    setEligibilityReady(false);
    try {
      const address = asFresh365Address(location as Fresh365LocationAddress);
      const available = await getFresh365Plans(location);
      const published = available.filter((item) => ["GOLD", "PLATINUM"].includes(String(item.tier).toUpperCase()));
      const selected = published.find((item) => item._id === planId);
      if (!selected) throw new Error("This Fresh365 plan is no longer published for your selected branch. Return to Fresh365 and choose an available plan.");
      setPlans(published); setPlan(selected);
      // Let the plan screen become interactive immediately; branch proof is
      // fetched only after the customer proceeds to address/review.
      setLoading(false);
      const eligibility = await checkFresh365Eligibility(location, address);
      setBranchId(eligibility.branchId);
      setEligibilityReady(true);
    } catch (e) { setError(customerMessage(e, "Could not load this Fresh365 plan right now.")); }
    finally { setLoading(false); }
  }, [location, planId]);

  useEffect(() => { void load(); }, [load]);

  const refreshQuote = async (code = couponCode) => {
    if (!plan || !location || !branchId) return false;
    const address = asFresh365Address(location as Fresh365LocationAddress);
    const verified = await quoteFresh365(plan._id, branchId, address, memberNames.map((name) => ({ name })), location, code);
    setQuote(verified.quote);
    if (code.trim()) {
      setCouponMessage(verified.quote.discountPaise
        ? `${verified.quote.couponCode ?? code.trim().toUpperCase()} applied · ${money(verified.quote.discountPaise)} saved`
        : "Coupon is valid, but it does not reduce this plan.");
    }
    return true;
  };

  const applyCoupon = async () => {
    if (!couponCode.trim() || couponBusy) return;
    setCouponBusy(true); setError(""); setCouponMessage("");
    try { await refreshQuote(couponCode); }
    catch (e) { setCouponMessage(""); setError(customerMessage(e, "This coupon is not valid for this Fresh365 plan.")); }
    finally { setCouponBusy(false); }
  };

  const continueStep = async () => {
    if (!plan || busy) return;
    if (step === 1) { setStep(2); return; }
    if (step === 2) {
      if (memberNames.length === 0) { setError("Add at least your name so GooCart can create the household membership."); return; }
      if (memberNames.length > plan.memberLimit) { setError(`This package allows up to ${plan.memberLimit} household members.`); return; }
      setError(""); setStep(3); return;
    }
    if (step === 3) {
      if (!eligibilityReady || !branchId) { setError("We’re still checking your delivery address. Please try again in a moment."); return; }
      setBusy(true); setError("");
      try { await refreshQuote(); setStep(4); } catch (e) { setError(customerMessage(e, "This address is no longer eligible for Fresh365.")); }
      finally { setBusy(false); }
      return;
    }
    await subscribe();
  };

  const subscribe = async () => {
    if (!user || !location || !plan || !quote || !branchId || busy) return;
    setBusy(true); setError("");
    try {
      const address = asFresh365Address(location as Fresh365LocationAddress);
      const verified = await quoteFresh365(plan._id, branchId, address, memberNames.map((name) => ({ name })), location, couponCode);
      setQuote(verified.quote);
      const idempotencyKey = await getFresh365EnrollmentKey(user.id, plan._id);
      const result = await createFresh365Subscription({ planVersionId: plan._id, branchId, address, members: memberNames.map((name) => ({ name })), idempotencyKey, ...(couponCode.trim() ? { couponCode: couponCode.trim().toUpperCase() } : {}) }, location);
      if (!result.paymentRequired) {
        await clearFresh365EnrollmentKey(user.id, plan._id);
        await clearPendingFresh365Subscription();
        router.replace({ pathname: "/fresh365/[id]", params: { id: result.subscription._id } } as unknown as Href);
        return;
      }
      let active;
      try {
        active = await completeFresh365Payment(result.subscription._id, { name: user.name, contact: user.phone, email: user.email });
      } catch (paymentError) {
        if (/cancel|dismiss|closed/i.test(paymentError instanceof Error ? paymentError.message : "")) throw paymentError;
        const settled = await waitForFresh365Subscription(result.subscription._id);
        if (settled && String(settled.status).toUpperCase() === "ACTIVE") active = settled;
        else {
          await savePendingFresh365Subscription(result.subscription._id);
          router.replace({ pathname: "/fresh365/[id]", params: { id: result.subscription._id } } as unknown as Href);
          return;
        }
      }
      if (String(active.status).toUpperCase() !== "ACTIVE") throw new Error("Payment is being confirmed. Please check your membership again in a moment.");
      await clearFresh365EnrollmentKey(user.id, plan._id);
      await clearPendingFresh365Subscription();
      Alert.alert("Fresh365 is active", "Payment was confirmed by GooCart and your plan is now active.");
      router.replace({ pathname: "/fresh365/[id]", params: { id: active._id } } as unknown as Href);
    } catch (e) { setError(customerMessage(e, "Your membership could not be started. Please try again.")); }
    finally { setBusy(false); }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <ScreenHeader title="Join Fresh365" subtitle="Your price and eligibility are confirmed by GooCart" />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: spacing.xxl + insets.bottom }]} keyboardShouldPersistTaps="handled">
        <View style={styles.introCard}><View style={styles.introCopy}><Text style={styles.introEyebrow}>FRESH365 MEMBERSHIP</Text><Text style={styles.introTitle}>Your fresh box, your way.</Text><Text style={styles.introBody}>A simple plan for everyday vegetables, household benefits and reliable doorstep delivery.</Text></View><Image source={require("../../assets/images/fruits.webp")} style={styles.introImage} resizeMode="contain" accessibilityLabel="Fresh fruits for membership" /></View>
        <View style={styles.progress}><View style={styles.progressLabels}>{["Plan", "Household", "Address", "Review"].map((item, index) => <Text key={item} style={[styles.progressLabel, step >= index + 1 && styles.progressActive]}>{index + 1} {item}</Text>)}</View><View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${(step / 4) * 100}%` }]} /></View></View>
        {loading ? <View style={styles.loading}><ActivityIndicator color={colors.primary} /><Text style={styles.body}>Checking branch eligibility and current plans…</Text></View> : null}
        {!loading && plan ? <>
          {step === 1 ? <View style={styles.panel}><View style={styles.stepHeading}><View style={styles.stepIcon}><Ionicons name="sparkles" size={18} color={colors.primary} /></View><View style={{ flex: 1 }}><Text style={styles.eyebrow}>STEP 1 · PLAN</Text><Text style={styles.title}>Choose your plan</Text></View></View><Text style={styles.body}>Every option below is a published plan from your selected GooCart branch.</Text>{plans.map((item) => { const nonVeg = isNonVegetarianPlan(item); const grams = dailyVegetableGrams(item); return <Pressable accessibilityRole="button" key={item._id} onPress={() => { setPlan(item); setQuote(null); }} style={[styles.planChoice, nonVeg ? styles.planChoiceNonVeg : styles.planChoiceVeg, item._id === plan._id && styles.planChoiceSelected]}><View style={{ flex: 1, gap: 4 }}><View style={styles.planTitleRow}><Text style={[styles.planTier, nonVeg ? styles.planTierNonVeg : styles.planTierVeg]}>{label(item.tier)} · {label(item.package)}</Text>{item._id === plan._id ? <Ionicons name="checkmark-circle" size={21} color={nonVeg ? "#C62828" : colors.success} /> : null}</View><Text style={styles.caption}>{item.validityDays} days · up to {item.memberLimit} members</Text><Text style={[styles.allowance, nonVeg ? styles.allowanceNonVeg : styles.allowanceVeg]}>{weightText(grams)} daily allowance · {dietaryLabel(item)}</Text><Text style={styles.comboHint}>🍅 {fixedVegetableText(item)}</Text>{nonVeg ? <Text style={styles.comboHint}>🥚 {weeklyEggText(item.memberLimit)} · 🍗 {weeklyChickenText(item.memberLimit)}</Text> : null}</View><View style={styles.planPriceBlock}><Text style={[styles.planPrice, nonVeg ? styles.planPriceNonVeg : styles.planPriceVeg]}>{money(item.pricePaise)}</Text><Text style={styles.caption}>one-time</Text></View></Pressable>; })}</View> : null}
          {step === 2 ? <View style={styles.panel}><Text style={styles.eyebrow}>STEP 2</Text><Text style={styles.title}>Build your household</Text><Text style={styles.body}>Add one name per line. The {label(plan.package)} package allows up to {plan.memberLimit} members.</Text><TextInput accessibilityLabel="Household member names" value={names} onChangeText={setNames} multiline placeholder="Your name and household members" placeholderTextColor={colors.muted} style={styles.input} /><Text style={styles.caption}>{memberNames.length} of {plan.memberLimit} names entered</Text></View> : null}
          {step === 3 ? <View style={styles.panel}><Text style={styles.eyebrow}>STEP 3</Text><Text style={styles.title}>Confirm delivery address</Text><Text style={styles.body}>Fresh365 uses your exact saved map coordinates to resolve the nearest active branch.</Text><View style={styles.address}><Text style={styles.bodyStrong}>{location?.label}</Text><Text style={styles.body}>{location?.address}</Text><Text style={styles.caption}>{location?.city}{location?.pincode ? ` · ${location.pincode}` : ""}</Text><Text style={styles.caption}>Coordinates verified for checkout</Text></View><Pressable accessibilityRole="button" onPress={() => router.push("/location")}><Text style={styles.change}>Change address</Text></Pressable></View> : null}
          {step === 4 ? <View style={styles.panel}><View style={styles.stepHeading}><View style={styles.stepIcon}><Ionicons name="lock-closed" size={17} color={colors.primary} /></View><View style={{ flex: 1 }}><Text style={styles.eyebrow}>STEP 4 · PAYMENT</Text><Text style={styles.title}>Review and pay securely</Text></View></View><View style={styles.summary}><View style={styles.summaryTop}><View><Text style={styles.planTier}>{label(plan.tier)} · {label(plan.package)}</Text><Text style={styles.caption}>{plan.validityDays} days · {memberNames.length} household {memberNames.length === 1 ? "member" : "members"}</Text></View><View style={styles.priceColumn}>{quote?.discountPaise ? <Text style={styles.oldTotal}>{money(quote.originalAmountPaise ?? 0)}</Text> : null}<Text style={styles.total}>{quote ? money(quote.amountPaise) : "—"}</Text></View></View><Text style={styles.caption}>{location?.city} · {location?.label}</Text>{quote?.discountPaise ? <Text style={styles.discountText}>You save {money(quote.discountPaise)} with {quote.couponCode ?? "this coupon"}</Text> : null}<View style={styles.divider} /><View style={styles.couponRow}><TextInput accessibilityLabel="Fresh365 coupon code" value={couponCode} onChangeText={(value) => { setCouponCode(value.toUpperCase()); setCouponMessage(""); }} placeholder="Enter coupon code" placeholderTextColor={colors.muted} autoCapitalize="characters" style={styles.couponInput} /><Pressable accessibilityRole="button" disabled={couponBusy || !couponCode.trim()} onPress={() => void applyCoupon()} style={[styles.couponButton, (couponBusy || !couponCode.trim()) && styles.disabled]}><Text style={styles.couponButtonText}>{couponBusy ? "Checking…" : "Apply"}</Text></Pressable></View>{couponMessage ? <Text style={styles.couponMessage}>{couponMessage}</Text> : null}{quote?.amountPaise === 0 ? <View style={styles.freeBox}><Ionicons name="checkmark-circle" size={20} color={colors.success} /><View style={{ flex: 1 }}><Text style={styles.secureTitle}>No payment required</Text><Text style={styles.caption}>Your coupon covers the full membership price. Tap Activate membership to place the subscription without opening Razorpay.</Text></View></View> : <View style={styles.secureRow}><Ionicons name="shield-checkmark" size={19} color={colors.success} /><View style={{ flex: 1, gap: spacing.sm }}><Text style={styles.secureTitle}>Secure Razorpay checkout</Text><Text style={styles.caption}>Your card, UPI or net-banking details are handled by Razorpay. GooCart only receives a verified payment result.</Text><View style={styles.paymentLogos}>{(["UPI", "GPAY", "PHONEPE", "PAYTM", "CARD"] as PaymentMethod[]).map((method) => <PaymentMethodIcon key={method} method={method} size={30} />)}</View></View></View>}</View></View> : null}
        </> : null}
        {error ? <View style={styles.error}><Text style={styles.errorText}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void load()}><Text style={styles.change}>Refresh</Text></Pressable></View> : null}
        <View style={styles.bottom}><Pressable accessibilityRole="button" disabled={loading || busy || !plan} onPress={() => { if (step > 1) setStep((value) => value - 1); else void continueStep(); }} style={[styles.secondary, (loading || busy || !plan) && styles.disabled]}><Text style={styles.secondaryText}>{step > 1 ? "Back" : "Cancel"}</Text></Pressable><Pressable accessibilityRole="button" disabled={loading || busy || !plan} onPress={() => void continueStep()} style={[styles.primary, (loading || busy || !plan) && styles.disabled]}><Text style={styles.primaryText}>{busy ? "Verifying…" : step === 4 ? (quote?.amountPaise === 0 ? "Activate membership" : `Pay ${quote ? money(quote.amountPaise) : ""}`) : "Continue"}</Text></Pressable></View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.background }, content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl }, introCard: { minHeight: 142, borderRadius: radius.xl, backgroundColor: "#E5F5EB", borderWidth: 1, borderColor: "#A8DAB8", padding: spacing.lg, paddingRight: 128, overflow: "hidden", justifyContent: "center" }, introCopy: { gap: spacing.xs }, introEyebrow: { ...typography.eyebrow, color: colors.success }, introTitle: { ...typography.h2, color: "#12633A" }, introBody: { ...typography.caption, color: colors.text, lineHeight: 18 }, introImage: { position: "absolute", right: 0, bottom: 0, width: 136, height: 136, opacity: 0.9 }, progress: { gap: spacing.sm }, progressLabels: { flexDirection: "row", justifyContent: "space-between" }, progressLabel: { ...typography.caption, color: colors.muted }, progressActive: { color: colors.primary, fontWeight: "700" }, progressTrack: { height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: "hidden" }, progressFill: { height: 6, backgroundColor: colors.primary }, panel: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, gap: spacing.md }, stepHeading: { flexDirection: "row", alignItems: "center", gap: spacing.sm }, stepIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.primaryMuted, justifyContent: "center", alignItems: "center" }, eyebrow: { ...typography.eyebrow, color: colors.primary }, title: { ...typography.h2, color: colors.text }, body: { ...typography.body, color: colors.muted, lineHeight: 20 }, bodyStrong: { ...typography.bodyStrong, color: colors.text }, caption: { ...typography.caption, color: colors.muted, lineHeight: 18 }, planChoice: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }, planChoiceVeg: { borderColor: "#B9DEC3" }, planChoiceNonVeg: { borderColor: "#F5A39D", backgroundColor: "#FFF8F7" }, planChoiceSelected: { borderColor: colors.primary, backgroundColor: colors.primaryMuted }, planTitleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.xs }, planTier: { ...typography.bodyStrong, color: colors.text }, planTierVeg: { color: "#128343" }, planTierNonVeg: { color: "#C62828" }, allowance: { ...typography.captionStrong, color: colors.success }, allowanceVeg: { color: "#128343" }, allowanceNonVeg: { color: "#C62828" }, comboHint: { ...typography.caption, color: "#7F1D1D", lineHeight: 16 }, planPriceBlock: { alignItems: "flex-end" }, planPrice: { ...typography.h2, color: colors.success }, planPriceVeg: { color: "#128343" }, planPriceNonVeg: { color: "#C62828" }, input: { minHeight: 100, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, textAlignVertical: "top", color: colors.text }, address: { backgroundColor: colors.background, borderRadius: radius.md, padding: spacing.md, gap: 4 }, change: { ...typography.captionStrong, color: colors.primary }, summary: { backgroundColor: "#E5F5EB", borderRadius: radius.md, padding: spacing.md, gap: spacing.sm }, summaryTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: spacing.md }, divider: { height: 1, backgroundColor: "#B9DCC5" }, row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, priceColumn: { alignItems: "flex-end" }, oldTotal: { ...typography.caption, color: colors.muted, textDecorationLine: "line-through" }, discountText: { ...typography.captionStrong, color: colors.success }, total: { ...typography.h2, color: colors.success }, couponRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm }, couponInput: { flex: 1, minHeight: 46, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, color: colors.text, backgroundColor: colors.surface }, couponButton: { minHeight: 46, borderRadius: radius.md, backgroundColor: colors.primaryMuted, justifyContent: "center", alignItems: "center", paddingHorizontal: spacing.md }, couponButtonText: { ...typography.bodyStrong, color: colors.primary }, couponMessage: { ...typography.captionStrong, color: colors.success }, freeBox: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start", padding: spacing.md, borderRadius: radius.md, backgroundColor: "#E5F5EB" }, secureRow: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" }, secureTitle: { ...typography.bodyStrong, color: colors.success }, paymentLogos: { flexDirection: "row", gap: spacing.xs, alignItems: "center" }, error: { padding: spacing.md, backgroundColor: colors.errorMuted, borderRadius: radius.md, gap: spacing.xs }, errorText: { ...typography.body, color: colors.error }, notice: { padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.warningMuted, gap: spacing.sm }, noticeTitle: { ...typography.bodyStrong, color: colors.text }, bottom: { flexDirection: "row", gap: spacing.sm, paddingTop: spacing.sm }, primary: { flex: 1, minHeight: 50, borderRadius: radius.md, backgroundColor: colors.primary, justifyContent: "center", alignItems: "center", paddingHorizontal: spacing.lg }, primaryText: { ...typography.button }, secondary: { minHeight: 50, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, justifyContent: "center", alignItems: "center", paddingHorizontal: spacing.lg }, secondaryText: { ...typography.bodyStrong, color: colors.text }, disabled: { opacity: 0.55 }, loading: { minHeight: 180, gap: spacing.md, justifyContent: "center", alignItems: "center" },
});
