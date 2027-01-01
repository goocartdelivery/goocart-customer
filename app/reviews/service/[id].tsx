import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { ScreenHeader } from "@/components/ScreenHeader";
import { GooCartLoader } from "@/components/GooCartLoader";
import { PrimaryButton } from "@/components/PrimaryButton";
import { StarRating } from "@/components/StarRating";
import { colors, radius, spacing, typography } from "@/theme";
import { serviceOrderService, type ServiceOrder } from "@/services/ServiceOrderService";
import { createCustomerReview } from "@/services/ReviewService";

const TAGS = ["On time", "Friendly partner", "Smooth experience", "Well handled"];

export default function ServiceReviewScreen() {
  const { id, service } = useLocalSearchParams<{ id: string; service?: string }>();
  const [order, setOrder] = useState<ServiceOrder | null>(null);
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const load = useCallback(async () => {
    try { const rows = await serviceOrderService.activity(); setOrder(rows.find((row) => row.id === id) ?? null); }
    catch { setOrder(null); }
    finally { setLoading(false); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  const submit = async () => {
    if (rating < 1 || busy) return;
    setBusy(true);
    try { const serviceName = order?.service ?? String(service ?? "Fresh365"); await createCustomerReview({ orderId: order?.id, deliveryId: id, service: serviceName.toUpperCase().replaceAll(" ", "_"), rating, body: body.trim() || undefined, tags }); setDone(true); }
    catch (e) { Alert.alert("Couldn’t submit review", e instanceof Error ? e.message : "Please try again."); }
    finally { setBusy(false); }
  };
  if (loading) return <SafeAreaView style={styles.safe} edges={["top"]}><ScreenHeader title="Rate service" /><GooCartLoader label="Loading delivery…" /></SafeAreaView>;
  const serviceName = order?.service ?? String(service ?? "Fresh365");
  if (done) return <SafeAreaView style={styles.safe} edges={["top"]}><ScreenHeader title="Rate service" /><View style={styles.center}><Text style={styles.big}>★</Text><Text style={typography.h1}>Thanks for your feedback!</Text><Text style={styles.copy}>Your review is submitted for verification and will appear after moderation.</Text><PrimaryButton label="Back to order" onPress={() => router.back()} /></View></SafeAreaView>;
  return <SafeAreaView style={styles.safe} edges={["top"]}><ScreenHeader title="Rate service" subtitle={serviceName} /><ScrollView contentContainerStyle={styles.scroll}><View style={styles.card}><Text style={typography.h2}>How was your {serviceName.toLowerCase()}?</Text><Text style={styles.copy}>Your feedback helps us improve every delivery.</Text><StarRating value={rating} onChange={setRating} size={38} /><View style={styles.tags}>{TAGS.map((tag) => <Pressable key={tag} onPress={() => setTags((current) => current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag])} style={[styles.tag, tags.includes(tag) && styles.tagActive]}><Text style={[styles.tagText, tags.includes(tag) && styles.tagTextActive]}>{tag}</Text></Pressable>)}</View><TextInput value={body} onChangeText={setBody} placeholder="Tell us more (optional)" placeholderTextColor={colors.muted} style={styles.input} multiline /><PrimaryButton label={busy ? "Submitting…" : "Submit review"} disabled={rating < 1 || busy} loading={busy} onPress={() => void submit()} /></View></ScrollView></SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.background }, scroll: { padding: spacing.xl }, card: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, padding: spacing.xl, gap: spacing.md }, copy: { ...typography.body, color: colors.muted }, tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }, tag: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 7 }, tagActive: { borderColor: colors.primary, backgroundColor: colors.primaryMuted }, tagText: { ...typography.caption, color: colors.muted }, tagTextActive: { color: colors.primary, fontWeight: "700" }, input: { minHeight: 110, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, ...typography.body, textAlignVertical: "top" }, center: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md, padding: spacing.xl }, big: { fontSize: 56, color: colors.warning }, empty: { padding: spacing.xl, ...typography.body, color: colors.muted },
});
