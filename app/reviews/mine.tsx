import { useCallback, useEffect, useState } from "react";
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { ScreenHeader } from "@/components/ScreenHeader";
import { EmptyState } from "@/components/EmptyState";
import { RemoteImage } from "@/components/RemoteImage";
import { GooCartLoader } from "@/components/GooCartLoader";
import { colors, radius, spacing, typography } from "@/theme";
import { deleteCustomerReview, getMyReviews, updateCustomerReview, type CustomerReview } from "@/services/ReviewService";

const prettyStatus = (status?: string | null) => String(status ?? "PENDING").replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

export default function MyReviewsScreen() {
  const [reviews, setReviews] = useState<CustomerReview[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<CustomerReview | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (next?: string | null) => {
    if (next) setLoadingMore(true); else setLoading(true);
    setError("");
    try {
      const page = await getMyReviews({ cursor: next ?? undefined, limit: 20, sort: "newest" });
      setReviews((current) => next ? [...current, ...page.reviews] : page.reviews);
      setCursor(page.nextCursor ?? null);
    } catch (e) { setError(e instanceof Error ? e.message : "Reviews could not be loaded."); }
    finally { setLoading(false); setLoadingMore(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const remove = (review: CustomerReview) => Alert.alert("Delete review?", "This cannot be undone.", [
    { text: "Cancel", style: "cancel" },
    { text: "Delete", style: "destructive", onPress: () => { void deleteCustomerReview(review.id).then(() => setReviews((rows) => rows.filter((row) => row.id !== review.id))).catch((e) => Alert.alert("Couldn’t delete", e instanceof Error ? e.message : "Please try again.")); } },
  ]);

  const save = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      const updated = await updateCustomerReview(editing.id, { body: draft.trim(), productId: editing.productId ?? undefined, vendorId: editing.vendorId ?? undefined });
      setReviews((rows) => rows.map((row) => row.id === updated.id ? { ...row, ...updated } : row));
      setEditing(null);
    } catch (e) { Alert.alert("Couldn’t update", e instanceof Error ? e.message : "Please try again."); }
    finally { setSaving(false); }
  };

  return <SafeAreaView style={styles.safe} edges={["top"]}>
    <ScreenHeader title="My reviews" onBack={() => router.back()} />
    {loading ? <GooCartLoader label="Loading your reviews…" /> : error ? <Pressable style={styles.retry} onPress={() => void load()}><Text style={styles.error}>{error}</Text><Text style={styles.retryText}>Tap to retry</Text></Pressable> : reviews.length === 0 ? <EmptyState icon="star" title="No reviews yet" copy="After a delivery, your ratings and reviews will appear here." /> : <ScrollView contentContainerStyle={styles.scroll}>
      {reviews.map((review) => <View key={review.id} style={styles.card}>
        <View style={styles.top}>{review.productImageUrl ? <RemoteImage uri={review.productImageUrl} fallbackLabel="P" style={styles.image} /> : null}<View style={{ flex: 1 }}><Text style={styles.name}>{review.productName ?? review.vendorName ?? review.service ?? "Goocart order"}</Text><Text style={styles.meta}>{review.createdAt ? new Date(review.createdAt).toLocaleDateString("en-IN") : ""} · {review.verifiedPurchase ? "Verified purchase" : "Customer review"}</Text></View><Text style={styles.rating}>★ {review.rating.toFixed(1)}</Text></View>
        <View style={styles.status}><Text style={styles.statusText}>{prettyStatus(review.status)} moderation</Text></View>
        {review.body || review.comment ? <Text style={styles.body}>{review.body || review.comment}</Text> : null}
        <View style={styles.actions}><Pressable onPress={() => { setEditing(review); setDraft(review.body || review.comment || ""); }}><Text style={styles.action}>Edit</Text></Pressable><Pressable onPress={() => remove(review)}><Text style={[styles.action, { color: colors.error }]}>Delete</Text></Pressable></View>
      </View>)}
      {cursor ? <Pressable style={styles.loadMore} disabled={loadingMore} onPress={() => void load(cursor)}><Text style={styles.action}>{loadingMore ? "Loading…" : "Load more"}</Text></Pressable> : null}
    </ScrollView>}
    <Modal visible={Boolean(editing)} transparent animationType="slide" onRequestClose={() => setEditing(null)}><View style={styles.modalBackdrop}><View style={styles.modal}><Text style={typography.h2}>Edit review</Text><TextInput value={draft} onChangeText={setDraft} multiline placeholder="Share your experience" placeholderTextColor={colors.muted} style={styles.editor} /><View style={styles.modalActions}><Pressable onPress={() => setEditing(null)} style={styles.cancel}><Text style={styles.action}>Cancel</Text></Pressable><Pressable onPress={() => void save()} disabled={saving || !draft.trim()} style={styles.save}><Text style={styles.saveText}>{saving ? "Saving…" : "Save review"}</Text></Pressable></View></View></View></Modal>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background }, scroll: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl }, card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm }, top: { flexDirection: "row", alignItems: "center", gap: spacing.sm }, image: { width: 48, height: 48, borderRadius: radius.sm }, name: { ...typography.bodyStrong }, meta: { ...typography.caption, color: colors.muted }, rating: { ...typography.bodyStrong, color: colors.success }, status: { alignSelf: "flex-start", borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 5, backgroundColor: colors.primaryMuted }, statusText: { ...typography.captionStrong, color: colors.primary }, body: { ...typography.body }, actions: { flexDirection: "row", gap: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm }, action: { ...typography.captionStrong, color: colors.primary }, retry: { margin: spacing.xl, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface, alignItems: "center", gap: spacing.xs }, error: { ...typography.body, color: colors.error, textAlign: "center" }, retryText: { ...typography.captionStrong, color: colors.primary }, loadMore: { alignItems: "center", padding: spacing.md }, modalBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,.35)" }, modal: { backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.xl, gap: spacing.md }, editor: { minHeight: 120, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, ...typography.body, textAlignVertical: "top" }, modalActions: { flexDirection: "row", gap: spacing.sm, alignItems: "center" }, cancel: { flex: 1, alignItems: "center", padding: spacing.md }, save: { flex: 2, alignItems: "center", padding: spacing.md, backgroundColor: colors.primary, borderRadius: radius.md }, saveText: { ...typography.bodyStrong, color: colors.white },
});
