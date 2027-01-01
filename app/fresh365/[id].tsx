import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "@/components/ScreenHeader";
import { RemoteImage } from "@/components/RemoteImage";
import { colors, radius, spacing, typography } from "@/theme";
import { useAuthStore } from "@/store/useAuthStore";
import { fresh365Action, completeFresh365Payment, getFresh365Calendar, getFresh365Products, saveFresh365Selection, skipFresh365Delivery, requestFresh365DeliveryOtp, addFresh365Member, getFresh365Members, removeFresh365Member, getFresh365PaymentHistory, getFresh365Ledger, getFresh365DeliverySlots, reserveFresh365DeliverySlot, getFresh365DeliveryTracking, listFresh365Subscriptions, type Fresh365Calendar, type Fresh365Product, type Fresh365Member, type Fresh365Payment, type Fresh365DeliverySlot } from "@/services/Fresh365Service";
import { dailyVegetableGrams, fixedVegetableText, isNonVegetarianPlan, weeklyChickenText, weeklyEggText, weightText } from "@/utils/fresh365Benefits";

const localDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const money = (paise: number) => `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const normalizedStatus = (value: unknown) => String(value ?? "").trim().toUpperCase();
const customerError = (error: unknown, fallback: string) => {
  const message = error instanceof Error ? error.message : "";
  if (/network|timeout|reach|fetch/i.test(message)) return "We couldn’t connect right now. Your membership is safe—check your connection and try again.";
  if (/payment|razorpay/i.test(message)) return "Payment could not be completed. No membership was activated. Please try again.";
  return fallback;
};

export default function Fresh365SubscriptionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);
  const [calendar, setCalendar] = useState<Fresh365Calendar | null>(null);
  const [products, setProducts] = useState<Fresh365Product[]>([]);
  const [members, setMembers] = useState<Fresh365Member[]>([]);
  const [payments, setPayments] = useState<Fresh365Payment[]>([]);
  const [ledger, setLedger] = useState<Record<string, unknown>[]>([]);
  const [slots, setSlots] = useState<Fresh365DeliverySlot[]>([]);
  const [selectedSlotKey, setSelectedSlotKey] = useState("");
  const [tracking, setTracking] = useState<Record<string, { status: string; partner: Record<string, unknown> }>>({});
  const [selectedDate, setSelectedDate] = useState(() => localDateKey(new Date(Date.now() + 86_400_000)));
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [newMemberName, setNewMemberName] = useState("");
  const subscription = calendar?.subscription;
  const status = normalizedStatus(subscription?.status);
  const rule = subscription?.planSnapshot?.benefits?.entitlements?.mainVegetable;
  const allowance = dailyVegetableGrams(subscription?.planSnapshot);
  const increment = Math.max(1, Number(rule?.incrementGrams ?? 50));
  // The customer offer supports a maximum of two vegetables per box. Keep a
  // lower server-published limit, but never expose the old three-variety UI.
  const maxVarieties = Math.min(2, Math.max(1, Number(rule?.maxVarieties ?? 2)));
  const selectedTotal = Object.values(quantities).reduce((sum, amount) => sum + amount, 0);
  const selectedVarieties = Object.values(quantities).filter((amount) => amount > 0).length;

  const load = useCallback(async () => {
    if (!id) { setError("Subscription link is incomplete."); setLoading(false); return; }
    setLoading(true);
    setError("");
    try {
      const result = await getFresh365Calendar(id);
      setCalendar(result);
      const [memberResult, paymentResult, ledgerResult] = await Promise.all([
        getFresh365Members(id).catch(() => ({ members: [] as Fresh365Member[] })),
        getFresh365PaymentHistory(id).catch(() => ({ payments: [] as Fresh365Payment[] })),
        getFresh365Ledger(id).catch(() => ({ ledger: [] as Record<string, unknown>[] })),
      ]);
      setMembers(memberResult.members);
      setPayments(paymentResult.payments);
      setLedger(ledgerResult.ledger);
      if (["ACTIVE", "PAUSED"].includes(normalizedStatus(result.subscription.status))) {
        try { setProducts(await getFresh365Products(result.subscription)); }
        catch { setProducts([]); }
      } else setProducts([]);
      const existing = result.selections.find((selection) => selection.deliveryDate?.slice(0, 10) === selectedDate && !selection.isDefault);
      if (existing) {
        const next: Record<string, number> = {};
        for (const item of existing.items ?? []) if (item.productId) next[String(item.productId)] = Number(item.quantityGrams) || 0;
        setQuantities(next);
      } else setQuantities({});
      if (["ACTIVE", "PAUSED"].includes(normalizedStatus(result.subscription.status))) {
        const slotResult = await getFresh365DeliverySlots(id, selectedDate).catch(() => ({ slots: [] as Fresh365DeliverySlot[] }));
        setSlots(slotResult.slots);
        setSelectedSlotKey(result.deliveries.find((delivery) => delivery.deliveryDate?.slice(0, 10) === selectedDate)?.slotKey ?? "");
      } else setSlots([]);
    } catch (e) {
      setError(customerError(e, "Could not load your Fresh365 membership."));
    } finally { setLoading(false); }
  }, [id, selectedDate]);

  useEffect(() => { void load(); }, [load]);

  // Razorpay verification and webhook processing can finish just after the
  // checkout sheet closes. Poll only while this membership is pending so a
  // paid customer lands on the active dashboard without a second order.
  useEffect(() => {
    if (!id || status !== "PENDING_PAYMENT") return;
    const timer = setInterval(() => {
      void listFresh365Subscriptions().then(({ subscriptions }) => {
        const current = subscriptions.find((item) => item._id === id);
        if (current && normalizedStatus(current.status) !== "PENDING_PAYMENT") void load();
      }).catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [id, status, load]);

  const dates = useMemo(() => Array.from({ length: 10 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() + index + 1);
    return { key: localDateKey(date), label: date.toLocaleDateString("en-IN", { weekday: "short" }), day: date.toLocaleDateString("en-IN", { day: "numeric", month: "short" }) };
  }), []);

  const changeQuantity = (productId: string, delta: number) => {
    setQuantities((current) => {
      const product = products.find((item) => item._id === productId);
      const before = current[productId] ?? 0;
      const productMaximum = product?.entitlementGrams ? Math.min(400, Number(product.entitlementGrams)) : 400;
      const after = Math.min(productMaximum, Math.max(0, before + delta));
      const otherTotal = Object.entries(current).reduce((sum, [key, amount]) => key === productId ? sum : sum + amount, 0);
      if (after > before && otherTotal + after > allowance) return current;
      const varietiesWithout = Object.values(current).filter((amount) => amount > 0).length - (before > 0 ? 1 : 0);
      if (after > 0 && before === 0 && varietiesWithout >= maxVarieties) return current;
      return { ...current, [productId]: after };
    });
  };

  const saveSelection = async () => {
    if (!subscription || selectedTotal !== allowance || busy) return;
    setBusy(true); setError("");
    try {
      await saveFresh365Selection(subscription._id, selectedDate, Object.entries(quantities).filter(([, grams]) => grams > 0).map(([productId, quantityGrams]) => ({ productId, quantityGrams, isFixed: false, isComplimentary: false })));
      Alert.alert("Selection saved", "GooCart confirmed your selection for this delivery date.");
      await load();
    } catch (e) { setError(customerError(e, "Your selection could not be saved. Please try again.")); }
    finally { setBusy(false); }
  };

  const skipSelectedDelivery = () => {
    if (!subscription || busy || !["ACTIVE", "PAUSED"].includes(status)) return;
    Alert.alert(
      "Skip this delivery?",
      `Your ${selectedDate} delivery will be skipped according to your membership policy.`,
      [
        { text: "Keep delivery", style: "cancel" },
        { text: "Skip delivery", style: "destructive", onPress: () => {
          void (async () => {
            setBusy(true); setError("");
            try { await skipFresh365Delivery(subscription._id, selectedDate); await load(); }
            catch (e) { setError(customerError(e, "This delivery could not be skipped. Please try again.")); }
            finally { setBusy(false); }
          })();
        } },
      ],
    );
  };

  const requestDeliveryOtp = async (deliveryId: string) => {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const result = await requestFresh365DeliveryOtp(deliveryId);
      Alert.alert("Delivery OTP requested", `The verification code was sent to your registered notification channel. It expires at ${new Date(result.expiresAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}.`);
    } catch (e) { setError(customerError(e, "The delivery code could not be requested.")); }
    finally { setBusy(false); }
  };

  const removeMember = (member: Fresh365Member) => {
    if (!subscription || busy) return;
    Alert.alert("Remove household member?", `${member.name} will be removed from this membership.`, [
      { text: "Keep member", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => {
        void (async () => {
          setBusy(true); setError("");
          try { await removeFresh365Member(subscription._id, member._id); await load(); }
          catch (e) { setError(e instanceof Error ? e.message : "The household member could not be removed."); }
          finally { setBusy(false); }
        })();
      } },
    ]);
  };

  const addMember = async () => {
    if (!subscription || !newMemberName.trim() || busy || status !== "ACTIVE") return;
    setBusy(true); setError("");
    try { await addFresh365Member(subscription._id, { name: newMemberName.trim() }); setNewMemberName(""); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "The household member could not be added."); }
    finally { setBusy(false); }
  };

  const loadTracking = async (deliveryId: string) => {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const result = await getFresh365DeliveryTracking(deliveryId);
      setTracking((current) => ({ ...current, [deliveryId]: { status: String(result.delivery.status ?? "UNKNOWN"), partner: result.partner ?? {} } }));
    } catch (e) { setError(e instanceof Error ? e.message : "Live delivery tracking is unavailable."); }
    finally { setBusy(false); }
  };

  const reserveSlot = async () => {
    if (!subscription || !selectedSlotKey || busy) return;
    setBusy(true); setError("");
    try { await reserveFresh365DeliverySlot(subscription._id, selectedDate, selectedSlotKey); Alert.alert("Delivery slot saved", "GooCart reserved the selected slot for this delivery date."); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "The delivery slot could not be reserved."); }
    finally { setBusy(false); }
  };

  const runAction = (action: "pause" | "resume" | "cancel" | "renew") => {
    if (!subscription || busy) return;
    const title = action === "pause" ? "Pause Fresh365?" : action === "cancel" ? "Cancel Fresh365?" : action === "resume" ? "Resume Fresh365?" : "Renew Fresh365?";
    const message = action === "cancel" ? "Cancellation follows your membership policy. Contact support if you need help before continuing." : `Your membership will be ${action}d if it is eligible.`;
    Alert.alert(title, message, [
      { text: "Keep subscription", style: "cancel" },
      { text: action === "cancel" ? "Cancel plan" : action.charAt(0).toUpperCase() + action.slice(1), style: action === "cancel" ? "destructive" : "default", onPress: () => { void (async () => {
        setBusy(true); setError("");
        try {
          const result = await fresh365Action(subscription._id, action);
          if (action === "renew" && result.subscription && result.paymentRequired) {
            await completeFresh365Payment(result.subscription._id, { name: user?.name, contact: user?.phone, email: user?.email });
          }
          await load();
        } catch (e) { setError(customerError(e, `Could not ${action} this membership.`)); }
        finally { setBusy(false); }
      })(); } },
    ]);
  };

  const deliveries = calendar?.deliveries ?? [];
  const selections = calendar?.selections ?? [];
  const weekly = (subscription?.planSnapshot?.benefits?.entitlements?.weeklyFixed ?? []).filter((item) => !/potato|garlic|ginger/i.test(String(item.name ?? "")));
  const complimentary = subscription?.planSnapshot?.benefits?.entitlements?.complimentary ?? [];
  const nonVegPlan = isNonVegetarianPlan(subscription?.planSnapshot);
  const daysRemaining = subscription?.endsAt ? Math.max(0, Math.ceil((new Date(subscription.endsAt).getTime() - Date.now()) / 86_400_000)) : null;
  const nextDelivery = deliveries.find((delivery) => !["DELIVERED", "CANCELLED"].includes(String(delivery.status).toUpperCase()));
  const nextDeliveryLabel = nextDelivery ? new Date(nextDelivery.deliveryDate).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }) : "Not scheduled";

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title="Fresh365 membership" subtitle={subscription ? `${subscription.planSnapshot?.tier} · ${subscription.planSnapshot?.package}` : "Subscription details"} />
      <ScrollView contentContainerStyle={styles.content}>
        {loading ? <View style={styles.loading}><ActivityIndicator color={colors.primary} /><Text style={styles.copy}>Loading your subscription…</Text></View> : null}
        {error ? <View style={styles.error}><Text style={styles.errorText}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void load()}><Text style={styles.link}>Try again</Text></Pressable></View> : null}
        {!loading && subscription ? <>
          <View style={styles.hero}>
            <Image source={require("../../assets/images/basket.webp")} style={styles.heroVisual} resizeMode="contain" accessibilityLabel="Fresh365 produce box" />
            <View style={styles.heroTop}><Text style={styles.heroTitle}>{subscription.planSnapshot?.tier} · {subscription.planSnapshot?.package}</Text><Text style={styles.status}>{status.replaceAll("_", " ")}</Text></View>
            <Text style={styles.copy}>{subscription.planSnapshot?.validityDays} days · up to {subscription.planSnapshot?.memberLimit} members</Text>
            <Text style={styles.copy}>Paid plan value: {money(Number(subscription.quoteSnapshot?.amountPaise ?? subscription.planSnapshot?.pricePaise ?? 0))}</Text>
            {subscription.startsAt ? <Text style={styles.copy}>Started {new Date(subscription.startsAt).toLocaleDateString("en-IN")}{subscription.endsAt ? ` · Ends ${new Date(subscription.endsAt).toLocaleDateString("en-IN")}` : ""}</Text> : null}
            {subscription.startsAt && subscription.endsAt ? <View style={styles.membershipProgress}><View style={[styles.membershipProgressFill, { width: `${Math.min(100, Math.max(0, ((Date.now() - new Date(subscription.startsAt).getTime()) / Math.max(1, new Date(subscription.endsAt).getTime() - new Date(subscription.startsAt).getTime())) * 100))}%` }]} /></View> : null}
          </View>

          {status === "ACTIVE" ? <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <View style={{ flex: 1, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.sm, gap: 2 }}><Text style={styles.caption}>Days remaining</Text><Text style={styles.bodyStrong}>{daysRemaining ?? "—"}</Text><Text style={styles.caption}>Membership</Text></View>
            <View style={{ flex: 1, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.sm, gap: 2 }}><Text style={styles.caption}>Daily allowance</Text><Text style={styles.bodyStrong}>{allowance ? weightText(allowance) : "—"}</Text><Text style={styles.caption}>Plan limit</Text></View>
            <View style={{ flex: 1, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.sm, gap: 2 }}><Text style={styles.caption}>Next delivery</Text><Text style={styles.bodyStrong}>{nextDelivery ? new Date(nextDelivery.deliveryDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "—"}</Text><Text style={styles.caption}>{nextDelivery?.status ? String(nextDelivery.status).replaceAll("_", " ") : "Not scheduled"}</Text></View>
          </View> : null}

          {status === "ACTIVE" ? <>
            <View style={styles.nextDeliveryCard}>
              <View style={styles.nextDeliveryIcon}><Ionicons name="cube-outline" size={24} color={colors.primary} /></View>
              <View style={{ flex: 1, gap: 3 }}><Text style={styles.nextDeliveryTitle}>Next delivery</Text><Text style={styles.bodyStrong}>{nextDeliveryLabel}</Text><Text style={styles.caption}>{nextDelivery?.status ? String(nextDelivery.status).replaceAll("_", " ") : "Selection opens when a delivery is published"}</Text></View>
              <View style={styles.openPill}><Ionicons name="checkmark-circle" size={14} color={colors.success} /><Text style={styles.openPillText}>{nextDelivery ? "Scheduled" : "Ready"}</Text></View>
            </View>
            <View style={styles.quickGrid}>
              <Pressable accessibilityRole="button" onPress={() => setSelectedDate(nextDelivery?.deliveryDate?.slice(0, 10) ?? dates[0]?.key)} style={styles.quickTile}><View style={styles.quickIcon}><Ionicons name="calendar-outline" size={22} color={colors.success} /></View><Text style={styles.quickTitle}>My calendar</Text><Text style={styles.quickCopy}>View deliveries</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={() => setSelectedDate(nextDelivery?.deliveryDate?.slice(0, 10) ?? dates[0]?.key)} style={styles.quickTile}><View style={styles.quickIcon}><Ionicons name="leaf-outline" size={22} color={colors.success} /></View><Text style={styles.quickTitle}>Customize box</Text><Text style={styles.quickCopy}>Choose fresh items</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={() => nextDelivery ? void loadTracking(nextDelivery._id) : Alert.alert("No delivery yet", "Your next delivery will appear here once GooCart schedules it.")} style={styles.quickTile}><View style={styles.quickIcon}><Ionicons name="bicycle-outline" size={22} color={colors.primary} /></View><Text style={styles.quickTitle}>Track delivery</Text><Text style={styles.quickCopy}>Packing to doorstep</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={() => Alert.alert("Fresh365 benefits", `${fixedVegetableText(subscription?.planSnapshot)}${nonVegPlan ? `\\n${weeklyEggText(Number(subscription?.planSnapshot?.memberLimit ?? 0))}\\n${weeklyChickenText(Number(subscription?.planSnapshot?.memberLimit ?? 0))}` : ""}`)} style={styles.quickTile}><View style={styles.quickIcon}><Ionicons name="gift-outline" size={22} color={colors.success} /></View><Text style={styles.quickTitle}>My benefits</Text><Text style={styles.quickCopy}>Free weekly items</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={() => Alert.alert("Household", `${members.length || 1} registered member${(members.length || 1) === 1 ? "" : "s"}. Add or remove names below.`)} style={styles.quickTile}><View style={styles.quickIcon}><Ionicons name="people-outline" size={22} color={colors.success} /></View><Text style={styles.quickTitle}>My family</Text><Text style={styles.quickCopy}>Manage members</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={() => runAction("pause")} style={styles.quickTile}><View style={styles.quickIcon}><Ionicons name="settings-outline" size={22} color={colors.primary} /></View><Text style={styles.quickTitle}>Manage plan</Text><Text style={styles.quickCopy}>Pause or renew</Text></Pressable>
            </View>
          </> : null}

          {status === "PENDING_PAYMENT" ? <View style={styles.panel}><Text style={styles.title}>Finish your secure payment</Text><Text style={styles.copy}>Your membership is reserved. Complete Razorpay once; GooCart will verify it and activate the plan.</Text><View style={styles.processingNotice}><Ionicons name="time-outline" size={20} color={colors.warning} /><View style={{ flex: 1 }}><Text style={styles.bodyStrong}>Payment status: awaiting confirmation</Text><Text style={styles.caption}>If you already paid, tap refresh instead of paying again.</Text></View></View><View style={styles.actionRow}><Pressable accessibilityRole="button" disabled={busy} onPress={() => { void (async () => { setBusy(true); setError(""); try { await completeFresh365Payment(subscription._id, { name: user?.name, contact: user?.phone, email: user?.email }); await load(); } catch (e) { setError(customerError(e, "Payment is still pending. Please try again.")); } finally { setBusy(false); } })(); }} style={[styles.primary, busy && styles.disabled]}><Text style={styles.primaryText}>{busy ? "Opening secure payment…" : "Resume secure payment"}</Text></Pressable><Pressable accessibilityRole="button" disabled={busy} onPress={() => void load()} style={[styles.secondary, busy && styles.disabled]}><Text style={styles.secondaryText}>Refresh status</Text></Pressable></View></View> : null}

          {status === "ACTIVE" ? <>
            <View style={styles.boxPreview}><View style={styles.boxPreviewCopy}><Text style={styles.boxEyebrow}>YOUR FRESH BOX</Text><Text style={styles.boxTitle}>Fresh choices, ready for tomorrow.</Text><Text style={styles.copy}>Select your vegetables before the branch cutoff and we’ll prepare your delivery.</Text></View><Image source={require("../../assets/images/vegatables.webp")} style={styles.boxPreviewImage} resizeMode="contain" accessibilityLabel="Fresh vegetables for tomorrow's box" /></View>
            <View style={styles.panel}>
              <Text style={styles.title}>Daily selection</Text>
              {allowance > 0 ? <Text style={styles.copy}>Choose exactly {weightText(allowance)} in steps of {increment} g · maximum {maxVarieties} varieties. Availability and cut-off times are checked when you save.</Text> : <Text style={styles.copy}>Your plan does not publish a customer-selectable daily vegetable allowance.</Text>}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dateRow}>
                {dates.map((date) => <Pressable accessibilityRole="button" key={date.key} onPress={() => setSelectedDate(date.key)} style={[styles.date, selectedDate === date.key && styles.dateSelected]}><Text style={[styles.dateWeek, selectedDate === date.key && styles.dateTextSelected]}>{date.label}</Text><Text style={[styles.dateDay, selectedDate === date.key && styles.dateTextSelected]}>{date.day}</Text></Pressable>)}
              </ScrollView>
              {allowance > 0 ? <>
                <View style={styles.progressRow}><Text style={styles.bodyStrong}>Selected {weightText(selectedTotal)} of {weightText(allowance)}</Text><Text style={selectedTotal === allowance ? styles.good : styles.warning}>{selectedTotal === allowance ? "Complete" : `${weightText(allowance - selectedTotal)} left`}</Text></View>
                {products.length === 0 ? <Text style={styles.copy}>No eligible in-stock vegetables are available for this published plan and branch.</Text> : products.map((product) => {
                  const grams = quantities[product._id] ?? 0;
                  return <View key={product._id} style={styles.product}>
                    <RemoteImage uri={product.imageUrl} fallbackLabel={product.name} style={styles.productImage} contentFit="cover" />
                    <View style={styles.productCopy}><Text style={styles.bodyStrong}>{product.name}</Text><Text style={styles.copy}>{product.unit || "Fresh vegetable"} · ₹{product.price}/{product.unit || "unit"}</Text><Text style={styles.caption}>{product.stock} available · up to {product.entitlementGrams ?? 400}g in this plan</Text></View>
                    <View style={styles.stepper}><Pressable accessibilityRole="button" accessibilityLabel={`Remove ${increment} grams ${product.name}`} onPress={() => changeQuantity(product._id, -increment)} style={styles.step}><Text style={styles.stepText}>−</Text></Pressable><Text style={styles.grams}>{grams}g</Text><Pressable accessibilityRole="button" accessibilityLabel={`Add ${increment} grams ${product.name}`} disabled={selectedTotal + increment > allowance || grams + increment > Math.min(400, Number(product.entitlementGrams ?? 400)) || (grams === 0 && selectedVarieties >= maxVarieties)} onPress={() => changeQuantity(product._id, increment)} style={[styles.step, (selectedTotal + increment > allowance || grams + increment > Math.min(400, Number(product.entitlementGrams ?? 400)) || (grams === 0 && selectedVarieties >= maxVarieties)) && styles.disabled]}><Text style={styles.stepText}>+</Text></Pressable></View>
                  </View>;
                })}
                <Pressable accessibilityRole="button" disabled={busy || selectedTotal !== allowance} onPress={() => void saveSelection()} style={[styles.primary, (busy || selectedTotal !== allowance) && styles.disabled]}><Text style={styles.primaryText}>{busy ? "Saving…" : `Save selection for ${selectedDate}`}</Text></Pressable>
                <Pressable accessibilityRole="button" disabled={busy} onPress={skipSelectedDelivery} style={[styles.secondary, busy && styles.disabled]}><Text style={styles.secondaryText}>Skip {selectedDate}</Text></Pressable>
                {selectedTotal !== allowance ? <Text style={styles.caption}>Your selection must match the exact published allowance before saving.</Text> : null}
              </> : null}
            </View>
          </> : null}

          <View style={styles.panel}><Text style={styles.title}>Household members</Text><Text style={styles.copy}>Members share this plan’s published benefits.</Text>{members.length === 0 ? <Text style={styles.caption}>No additional members have been added.</Text> : null}{members.map((member) => <View key={member._id} style={styles.listRow}><View style={{ flex: 1 }}><Text style={styles.bodyStrong}>{member.name}</Text><Text style={styles.caption}>{member.phone || member.email || "Member"}</Text></View><Pressable accessibilityRole="button" disabled={busy} onPress={() => removeMember(member)}><Text style={styles.link}>Remove</Text></Pressable></View>)}{status === "ACTIVE" ? <View style={styles.addMemberRow}><TextInput accessibilityLabel="New household member name" value={newMemberName} onChangeText={setNewMemberName} placeholder="Add a household member" placeholderTextColor={colors.muted} style={styles.memberInput} /><Pressable accessibilityRole="button" disabled={busy || !newMemberName.trim()} onPress={() => void addMember()} style={[styles.addButton, (busy || !newMemberName.trim()) && styles.disabled]}><Text style={styles.addButtonText}>Add</Text></Pressable></View> : null}</View>

          {status === "ACTIVE" || status === "PAUSED" ? <View style={styles.panel}><Text style={styles.title}>Delivery slot</Text><Text style={styles.copy}>Available slots for {selectedDate}. Selection must be saved before a slot can be reserved.</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dateRow}>{slots.map((slot) => <Pressable accessibilityRole="button" key={slot.key} disabled={!slot.remaining || busy} onPress={() => setSelectedSlotKey(slot.key)} style={[styles.date, selectedSlotKey === slot.key && styles.dateSelected, (!slot.remaining || busy) && styles.disabled]}><Text style={styles.dateWeek}>{slot.name || slot.key}</Text><Text style={styles.caption}>{slot.startTime || ""}{slot.endTime ? `-${slot.endTime}` : ""}</Text><Text style={styles.caption}>{slot.remaining ?? 0} left</Text></Pressable>)}</ScrollView>{slots.length === 0 ? <Text style={styles.copy}>No delivery slots are currently published for this branch.</Text> : null}<Pressable accessibilityRole="button" disabled={!selectedSlotKey || busy} onPress={() => void reserveSlot()} style={[styles.primary, (!selectedSlotKey || busy) && styles.disabled]}><Text style={styles.primaryText}>{busy ? "Saving…" : "Reserve selected slot"}</Text></Pressable></View> : null}

          {(weekly.length > 0 || complimentary.length > 0 || nonVegPlan) ? <View style={styles.panel}><Text style={styles.title}>Weekly and complimentary benefits</Text><View style={styles.comboSummary}><Text style={styles.comboLine}>🍅 {fixedVegetableText(subscription?.planSnapshot)}</Text>{nonVegPlan ? <><Text style={styles.comboLine}>🥚 {weeklyEggText(Number(subscription?.planSnapshot?.memberLimit ?? 0))}</Text><Text style={styles.comboLine}>🍗 {weeklyChickenText(Number(subscription?.planSnapshot?.memberLimit ?? 0))}</Text></> : null}</View>{weekly.map((item, index) => <Text key={`w-${index}`} style={styles.bullet}>• {item.name}{item.quantitiesGrams ? ` · ${item.quantitiesGrams} g` : ""}</Text>)}{complimentary.map((item, index) => <Text key={`c-${index}`} style={styles.bullet}>• {item.name}{item.quantity ? ` · ${item.quantity} ${item.unit ?? ""}` : ""}</Text>)}</View> : null}

          <View style={styles.panel}><Text style={styles.title}>Delivery calendar</Text>{deliveries.length === 0 && selections.length === 0 ? <Text style={styles.copy}>No delivery records are available yet.</Text> : null}{deliveries.map((delivery) => <View key={delivery._id} style={styles.listRow}><View style={{ flex: 1 }}><Text style={styles.bodyStrong}>{new Date(delivery.deliveryDate).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}</Text><Text style={styles.caption}>{delivery.items?.map((item) => `${item.name ?? "Product"}${item.quantityGrams ? ` ${item.quantityGrams}g` : ""}`).join(" · ") || "Fresh365 delivery"}</Text><View style={styles.inlineActions}><Pressable accessibilityRole="button" disabled={busy || ["DELIVERED", "CANCELLED"].includes(delivery.status)} onPress={() => void requestDeliveryOtp(delivery._id)}><Text style={styles.link}>{["DELIVERED", "CANCELLED"].includes(delivery.status) ? "Delivery closed" : "Request OTP"}</Text></Pressable><Pressable accessibilityRole="button" disabled={busy} onPress={() => void loadTracking(delivery._id)}><Text style={styles.link}>Live tracking</Text></Pressable></View>{tracking[delivery._id] ? <View style={styles.trackingBox}><Text style={styles.caption}>Live status: {tracking[delivery._id].status.replaceAll("_", " ")}</Text>{tracking[delivery._id].partner ? <Text style={styles.caption}>Partner: {String(tracking[delivery._id].partner?.name ?? "Assigned partner")}{tracking[delivery._id].partner?.latitude != null && tracking[delivery._id].partner?.longitude != null ? ` · ${String(tracking[delivery._id].partner.latitude)}, ${String(tracking[delivery._id].partner.longitude)}` : ""}</Text> : <Text style={styles.caption}>No partner location is currently available.</Text>}</View> : null}</View><Text style={styles.status}>{delivery.status.replaceAll("_", " ")}</Text></View>)}{selections.map((selection) => <View key={selection._id} style={styles.listRow}><View style={{ flex: 1 }}><Text style={styles.bodyStrong}>{new Date(selection.deliveryDate).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}</Text><Text style={styles.caption}>{selection.isDefault ? "Default box" : `${selection.items?.length ?? 0} selected products`}</Text></View><Text style={styles.status}>{selection.status.replaceAll("_", " ")}</Text></View>)}</View>

          {deliveries.some((delivery) => delivery.status === "DELIVERED") ? <View style={styles.panel}><Text style={styles.title}>How was your Fresh365 delivery?</Text><Text style={styles.copy}>Rate a completed delivery and share feedback with the branch team.</Text>{deliveries.filter((delivery) => delivery.status === "DELIVERED").slice(0, 3).map((delivery) => <Pressable accessibilityRole="button" key={`review-${delivery._id}`} onPress={() => router.push({ pathname: "/reviews/service/[id]", params: { id: delivery._id, service: "Fresh365" } })} style={styles.secondary}><Text style={styles.secondaryText}>Rate delivery · {new Date(delivery.deliveryDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</Text></Pressable>)}</View> : null}
          {payments.length > 0 ? <View style={styles.panel}><Text style={styles.title}>Payment history</Text>{payments.map((payment) => <View key={payment._id} style={styles.listRow}><View style={{ flex: 1 }}><Text style={styles.bodyStrong}>{payment.amountPaise ? money(payment.amountPaise) : "Payment"}</Text><Text style={styles.caption}>{payment.createdAt ? new Date(payment.createdAt).toLocaleDateString("en-IN") : ""}</Text></View><Text style={styles.status}>{String(payment.status ?? "UNKNOWN").replaceAll("_", " ")}</Text></View>)}</View> : null}
          {ledger.length > 0 ? <View style={styles.panel}><Text style={styles.title}>Benefit activity</Text>{ledger.slice(0, 12).map((entry, index) => <View key={`${String(entry._id ?? index)}`} style={styles.listRow}><Text style={styles.bodyStrong}>{String(entry.type ?? "Entitlement update").replaceAll("_", " ")}</Text><Text style={styles.caption}>{entry.quantityGrams ? `${String(entry.quantityGrams)} g` : ""}</Text></View>)}</View> : null}

          <View style={styles.panel}><Text style={styles.title}>Manage membership</Text><View style={styles.actionRow}>{status === "ACTIVE" ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => runAction("pause")} style={styles.secondary}><Text style={styles.secondaryText}>Pause</Text></Pressable> : null}{status === "PAUSED" ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => runAction("resume")} style={styles.secondary}><Text style={styles.secondaryText}>Resume</Text></Pressable> : null}{["ACTIVE", "EXPIRED", "CANCELLED"].includes(status) ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => runAction("renew")} style={styles.secondary}><Text style={styles.secondaryText}>Renew</Text></Pressable> : null}{["ACTIVE", "PAUSED", "PENDING_PAYMENT"].includes(status) ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => runAction("cancel")} style={styles.danger}><Text style={styles.dangerText}>Cancel</Text></Pressable> : null}</View><Text style={styles.caption}>Cancellation follows your membership policy. Contact support if you need help.</Text></View>
        </> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background }, content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
  hero: { backgroundColor: "#E5F5EB", borderRadius: radius.xl, padding: spacing.lg, paddingRight: 96, gap: spacing.sm, borderWidth: 1, borderColor: "#A8DAB8", overflow: "hidden", minHeight: 168 }, heroVisual: { position: "absolute", right: 8, top: 8, width: 88, height: 88, opacity: 0.9 }, heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.sm }, heroTitle: { ...typography.h2, color: "#12633A", flex: 1 }, status: { ...typography.captionStrong, color: colors.success, textTransform: "capitalize" }, membershipProgress: { height: 8, borderRadius: 4, backgroundColor: "#C7E8CE", overflow: "hidden", marginTop: spacing.xs }, membershipProgressFill: { height: 8, backgroundColor: colors.success }, boxPreview: { minHeight: 142, borderRadius: radius.xl, backgroundColor: "#FFF4E8", borderWidth: 1, borderColor: "#FFD7AE", padding: spacing.lg, paddingRight: 112, overflow: "hidden", justifyContent: "center" }, boxPreviewCopy: { gap: spacing.xs, width: "62%" }, boxEyebrow: { ...typography.eyebrow, color: "#C85D1B" }, boxTitle: { ...typography.h2, color: colors.text }, boxPreviewImage: { position: "absolute", right: 0, bottom: 0, width: 136, height: 136, opacity: 0.92 },
  panel: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, gap: spacing.md }, nextDeliveryCard: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: "#C7E8CE", padding: spacing.md, shadowColor: "#075D39", shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 }, nextDeliveryIcon: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.primaryMuted, alignItems: "center", justifyContent: "center" }, nextDeliveryTitle: { ...typography.bodyStrong, color: colors.text }, openPill: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: spacing.sm, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: colors.successMuted }, openPillText: { ...typography.captionStrong, color: colors.success }, quickGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }, quickTile: { width: "31.5%", minHeight: 108, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.sm, alignItems: "center", justifyContent: "center", gap: 3 }, quickIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.successMuted, alignItems: "center", justifyContent: "center", marginBottom: 2 }, quickTitle: { ...typography.captionStrong, color: colors.text, textAlign: "center" }, quickCopy: { ...typography.caption, color: colors.muted, textAlign: "center", fontSize: 11 }, title: { ...typography.h2, color: colors.text }, copy: { ...typography.caption, lineHeight: 19 }, caption: { ...typography.caption, lineHeight: 17 }, bodyStrong: { ...typography.bodyStrong, color: colors.text }, processingNotice: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.warningMuted }, dateRow: { gap: spacing.sm, paddingVertical: spacing.xs }, date: { width: 68, alignItems: "center", borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, paddingVertical: spacing.sm, gap: 4 }, dateSelected: { borderColor: colors.success, backgroundColor: "#E5F5EB" }, dateWeek: { ...typography.captionStrong, color: colors.muted }, dateDay: { ...typography.bodyStrong, color: colors.text }, dateTextSelected: { color: "#12633A" }, progressRow: { flexDirection: "row", justifyContent: "space-between", gap: spacing.sm }, good: { ...typography.captionStrong, color: colors.success }, warning: { ...typography.captionStrong, color: colors.warning },
  product: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border }, productImage: { width: 50, height: 50, borderRadius: radius.sm, backgroundColor: colors.background }, productCopy: { flex: 1, gap: 2 }, stepper: { alignItems: "center", gap: 4 }, step: { width: 32, height: 30, alignItems: "center", justifyContent: "center", borderRadius: radius.sm, backgroundColor: colors.primaryMuted }, stepText: { color: colors.primary, fontSize: 18, fontWeight: "700" }, grams: { ...typography.captionStrong, minWidth: 35, textAlign: "center", color: colors.text }, disabled: { opacity: 0.45 }, inlineActions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md, marginTop: spacing.xs }, trackingBox: { marginTop: spacing.xs, padding: spacing.sm, borderRadius: radius.sm, backgroundColor: "#E5F5EB", gap: 2 },
  bullet: { ...typography.body, color: colors.text, lineHeight: 21 }, comboSummary: { gap: 3, padding: spacing.sm, borderRadius: radius.sm, backgroundColor: "#FDECEA" }, comboLine: { ...typography.caption, color: "#7F1D1D" }, listRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: spacing.sm }, addMemberRow: { flexDirection: "row", gap: spacing.sm, alignItems: "center" }, memberInput: { flex: 1, minHeight: 44, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, color: colors.text }, addButton: { minHeight: 44, borderRadius: radius.md, backgroundColor: colors.primary, justifyContent: "center", paddingHorizontal: spacing.lg }, addButtonText: { ...typography.button }, actionRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }, secondary: { minHeight: 42, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, justifyContent: "center", paddingHorizontal: spacing.lg }, secondaryText: { ...typography.bodyStrong, color: colors.text }, danger: { minHeight: 42, borderRadius: radius.md, borderWidth: 1, borderColor: colors.error, justifyContent: "center", paddingHorizontal: spacing.lg }, dangerText: { ...typography.bodyStrong, color: colors.error }, primary: { minHeight: 48, borderRadius: radius.md, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.md }, primaryText: { ...typography.button }, error: { padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.errorMuted, gap: spacing.xs }, errorText: { ...typography.body, color: colors.error }, link: { ...typography.captionStrong, color: colors.primary }, loading: { minHeight: 180, justifyContent: "center", alignItems: "center", gap: spacing.md },
});
