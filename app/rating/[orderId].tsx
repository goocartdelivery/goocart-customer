import { useMemo, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { ScreenHeader } from "@/components/ScreenHeader";
import { PrimaryButton } from "@/components/PrimaryButton";
import { StarRating } from "@/components/StarRating";
import { EmptyState } from "@/components/EmptyState";
import { RemoteImage } from "@/components/RemoteImage";
import { colors, radius, spacing, typography } from "@/theme";
import { Icon } from "@/components/Icon";
import { useOrderStore } from "@/store/useOrderStore";
import { useRatingStore } from "@/store/useRatingStore";
import { ratingService } from "@/services/RatingService";
import { createCustomerReview } from "@/services/ReviewService";

const TAGS = ["Tasty", "Fresh", "Good portion", "Fast delivery", "Well packed"];

export default function RatingScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const order = useOrderStore((s) => (orderId ? s.getOrder(orderId) : undefined));
  const submitRating = useRatingStore((s) => s.submitRating);
  const [foodStars, setFoodStars] = useState(0);
  const [restaurantStars, setRestaurantStars] = useState(0);
  const [partnerStars, setPartnerStars] = useState(0);
  const [comment, setComment] = useState("");
  const [productStars, setProductStars] = useState<Record<string, number>>({});
  const [productBodies, setProductBodies] = useState<Record<string, string>>({});
  const [productTags, setProductTags] = useState<Record<string, string[]>>({});
  const [submittedItems, setSubmittedItems] = useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const reviewableItems = useMemo(() => order?.items.filter((item) => item.foodItemId && !item.isFreeGift) ?? [], [order?.items]);

  if (!order) return <SafeAreaView style={styles.safe} edges={["top"]}><ScreenHeader title="Rate order" /><EmptyState icon="alert" title="Order not found" copy="This order could not be found." /></SafeAreaView>;

  const chooseTag = (id: string, tag: string) => setProductTags((current) => { const values = current[id] ?? []; return { ...current, [id]: values.includes(tag) ? values.filter((value) => value !== tag) : [...values, tag] }; });

  const submit = async () => {
    if (submitting) return;
    const selectedProducts = reviewableItems.filter((item) => item.foodItemId && productStars[item.foodItemId] && !submittedItems.has(item.foodItemId));
    if (!foodStars && !restaurantStars && !partnerStars && selectedProducts.length === 0) return;
    setSubmitting(true);
    try {
      if (foodStars || restaurantStars || partnerStars) await submitRating(ratingService.buildRating({ orderId: order.id, foodStars, restaurantStars, deliveryPartnerStars: partnerStars, comment: comment.trim() || undefined }));
      const created = await Promise.all(selectedProducts.map(async (item) => { const id = item.foodItemId as string; await createCustomerReview({ orderId: order.id, productId: id, vendorId: order.restaurantId, service: "FOOD", rating: productStars[id], body: productBodies[id]?.trim() || undefined, tags: productTags[id] }); return id; }));
      setSubmittedItems((current) => new Set([...current, ...created]));
      setSubmitted(true);
    } catch (e) { Alert.alert("Couldn’t submit rating", e instanceof Error ? e.message : "Please try again."); }
    finally { setSubmitting(false); }
  };

  if (submitted) return <SafeAreaView style={styles.safe} edges={["top"]}><ScreenHeader title="Rate order" /><View style={styles.center}><Icon name="star" size={46} color={colors.warning} /><Text style={typography.h1}>Thanks for your feedback!</Text><Text style={styles.copy}>Your review was submitted and may briefly show as pending while GooCart verifies it.</Text></View><View style={styles.footer}><PrimaryButton label="Back to Home" onPress={() => router.replace("/(tabs)/home")} /></View></SafeAreaView>;

  const canSubmit = Boolean(foodStars || restaurantStars || partnerStars || Object.keys(productStars).some((id) => productStars[id] > 0 && !submittedItems.has(id)));
  return <SafeAreaView style={styles.safe} edges={["top"]}>
    <ScreenHeader title="Rate order" subtitle={order.restaurantName} />
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={typography.h2}>How was your order?</Text>
        {reviewableItems.length ? <View style={styles.section}><Text style={typography.bodyStrong}>Rate each item</Text>{reviewableItems.map((item) => { const id = item.foodItemId as string; const done = submittedItems.has(id); return <View key={id} style={styles.itemCard}><View style={styles.itemHeader}><RemoteImage uri={item.imageUrl} fallbackLabel={item.name} style={styles.itemImage} /><View style={{ flex: 1 }}><Text style={typography.bodyStrong}>{item.name}</Text><Text style={styles.muted}>Qty {item.quantity}</Text></View>{done ? <Text style={styles.done}>Submitted</Text> : null}</View>{!done ? <><StarRating value={productStars[id] ?? 0} onChange={(value) => { setProductStars((current) => ({ ...current, [id]: value })); setFoodStars((current) => Math.max(current, value)); }} size={28} /><View style={styles.tags}>{TAGS.map((tag) => <Pressable key={tag} onPress={() => chooseTag(id, tag)} style={[styles.tag, productTags[id]?.includes(tag) && styles.tagActive]}><Text style={[styles.tagText, productTags[id]?.includes(tag) && styles.tagTextActive]}>{tag}</Text></Pressable>)}</View><TextInput value={productBodies[id] ?? ""} onChangeText={(value) => setProductBodies((current) => ({ ...current, [id]: value }))} placeholder="What did you think? (optional)" placeholderTextColor={colors.muted} style={styles.input} multiline /></> : null}</View>; })}</View> : null}
        <View style={styles.section}><Text style={typography.bodyStrong}>Restaurant</Text><StarRating value={restaurantStars} onChange={setRestaurantStars} size={25} /></View>
        <View style={styles.section}><Text style={typography.bodyStrong}>Delivery partner</Text><StarRating value={partnerStars} onChange={setPartnerStars} size={25} /></View>
        <Text style={[typography.captionStrong, { marginTop: spacing.md }]}>Additional feedback (optional)</Text><TextInput value={comment} onChangeText={setComment} placeholder="Share your overall experience…" placeholderTextColor={colors.muted} multiline style={styles.textarea} />
      </ScrollView>
      <View style={styles.footer}><PrimaryButton label={submitting ? "Submitting…" : "Submit feedback"} onPress={() => void submit()} disabled={!canSubmit || submitting} loading={submitting} /></View>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.background }, scroll: { padding: spacing.xl, gap: spacing.md, paddingBottom: spacing.xl }, section: { gap: spacing.sm, marginTop: spacing.md }, itemCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm }, itemHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm }, itemImage: { width: 50, height: 50, borderRadius: radius.sm }, muted: { ...typography.caption, color: colors.muted }, done: { ...typography.captionStrong, color: colors.success }, tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }, tag: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 6 }, tagActive: { borderColor: colors.primary, backgroundColor: colors.primaryMuted }, tagText: { ...typography.caption, color: colors.muted }, tagTextActive: { color: colors.primary, fontWeight: "700" }, input: { minHeight: 62, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.sm, ...typography.body, textAlignVertical: "top" }, textarea: { minHeight: 90, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, backgroundColor: colors.surface, ...typography.body, textAlignVertical: "top" }, footer: { padding: spacing.xl, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface }, center: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.sm, paddingHorizontal: spacing.xl }, copy: { ...typography.body, color: colors.muted, textAlign: "center" },
});
