import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius, spacing, typography } from "@/theme";
import { RemoteImage } from "@/components/RemoteImage";
import { getProductReviews, reportCustomerReview, voteReviewHelpful, type CustomerReview, type ReviewPage } from "@/services/ReviewService";

type Props = { productId: string; vendorId?: string; compact?: boolean };
type SortKey = "newest" | "highest" | "photos";

export function ProductReviewsSection({ productId, compact = false }: Props) {
  const [sort, setSort] = useState<SortKey>("newest");
  const [page, setPage] = useState<ReviewPage>({ reviews: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async (nextSort = sort) => {
    setLoading(true);
    setError("");
    try { setPage(await getProductReviews(productId, { sort: nextSort, limit: compact ? 3 : 10 })); }
    catch (e) { setError(e instanceof Error ? e.message : "Reviews could not be loaded."); }
    finally { setLoading(false); }
  }, [compact, productId, sort]);

  useEffect(() => { void load(); }, [load]);
  const summary = page.summary;
  const reviews = useMemo(() => page.reviews, [page.reviews]);

  const helpful = async (review: CustomerReview) => {
    if (busyId) return;
    setBusyId(review.id);
    try { await voteReviewHelpful(review.id); await load(); }
    catch (e) { Alert.alert("Couldn’t vote", e instanceof Error ? e.message : "Please try again."); }
    finally { setBusyId(""); }
  };

  const report = (review: CustomerReview) => Alert.alert("Report review?", "Tell GooCart if this review is inappropriate or misleading.", [
    { text: "Cancel", style: "cancel" },
    { text: "Report", style: "destructive", onPress: () => { void reportCustomerReview(review.id).then(() => Alert.alert("Report sent", "Thanks. Our team will review this report.")); } },
  ]);

  return <View style={[styles.wrap, compact && styles.compactWrap]}>
    <View style={styles.header}><View><Text style={styles.title}>Ratings & reviews</Text><Text style={styles.subtitle}>{summary?.approvedReviewCount ? `${summary.approvedReviewCount} verified reviews` : "Real customer feedback"}</Text></View>{summary && summary.approvedReviewCount > 0 ? <View style={styles.average}><Text style={styles.averageNumber}>{summary.averageRating.toFixed(1)}</Text><Text style={styles.stars}>★★★★★</Text></View> : null}</View>
    {!compact ? <View style={styles.filters}>{(["newest", "highest", "photos"] as SortKey[]).map((key) => <Pressable key={key} accessibilityRole="button" onPress={() => { setSort(key); void load(key); }} style={[styles.filter, sort === key && styles.filterActive]}><Text style={[styles.filterText, sort === key && styles.filterTextActive]}>{key === "newest" ? "Newest" : key === "highest" ? "Highest rated" : "With photos"}</Text></Pressable>)}</View> : null}
    {summary?.distribution ? <View style={styles.distribution}>{[5, 4, 3, 2, 1].map((star) => { const count = Number(summary.distribution?.[String(star)] ?? 0); const total = Math.max(1, summary.approvedReviewCount); return <View key={star} style={styles.distributionRow}><Text style={styles.caption}>{star} ★</Text><View style={styles.bar}><View style={[styles.barFill, { width: `${Math.min(100, count / total * 100)}%` }]} /></View><Text style={styles.caption}>{count}</Text></View>; })}</View> : null}
    {loading ? <Text style={styles.caption}>Loading reviews…</Text> : null}
    {!loading && error ? <Pressable accessibilityRole="button" onPress={() => void load()}><Text style={styles.error}>{error} · Tap to retry</Text></Pressable> : null}
    {!loading && !error && reviews.length === 0 ? <View style={styles.empty}><Ionicons name="chatbubble-ellipses-outline" size={20} color={colors.muted} /><Text style={styles.caption}>No ratings yet</Text></View> : null}
    {reviews.map((review) => <View key={review.id} style={styles.review}><View style={styles.reviewTop}><View style={styles.avatar}><Text style={styles.avatarText}>G</Text></View><View style={styles.reviewIdentity}><Text style={styles.bodyStrong}>{review.verifiedPurchase ? "Verified customer" : "Customer"}</Text><Text style={styles.caption}>{review.createdAt ? new Date(review.createdAt).toLocaleDateString("en-IN") : ""}</Text></View><Text style={styles.reviewRating}>★ {review.rating.toFixed(1)}</Text></View>{review.title ? <Text style={styles.reviewTitle}>{review.title}</Text> : null}<Text style={styles.body}>{review.body || review.comment || ""}</Text>{review.tags?.length ? <Text style={styles.caption}>{review.tags.join(" · ")}</Text> : null}{review.photos?.length ? <View style={styles.photos}>{review.photos.slice(0, 3).map((photo, index) => <RemoteImage key={`${photo.url}-${index}`} uri={photo.thumbnailUrl || photo.url} fallbackLabel="Review photo" style={styles.photo} contentFit="cover" />)}</View> : null}{review.vendorResponse ? <View style={styles.response}><Text style={styles.responseTitle}>Vendor response</Text><Text style={styles.caption}>{review.vendorResponse.message || review.vendorResponse.text}</Text></View> : null}<View style={styles.reviewActions}><Pressable accessibilityRole="button" disabled={busyId === review.id} onPress={() => void helpful(review)}><Text style={styles.action}>Helpful {review.helpfulCount ? `(${review.helpfulCount})` : ""}</Text></Pressable><Pressable accessibilityRole="button" onPress={() => report(review)}><Text style={styles.action}>Report</Text></Pressable></View></View>)}
  </View>;
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, gap: spacing.md }, compactWrap: { marginTop: spacing.sm }, header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.sm }, title: { ...typography.h2, color: colors.text }, subtitle: { ...typography.caption, color: colors.muted, marginTop: 2 }, average: { alignItems: "flex-end" }, averageNumber: { ...typography.h2, color: colors.success }, stars: { color: colors.warning, letterSpacing: 1, fontSize: 11 }, filters: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }, filter: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 7 }, filterActive: { borderColor: colors.primary, backgroundColor: colors.primaryMuted }, filterText: { ...typography.captionStrong, color: colors.muted }, filterTextActive: { color: colors.primary }, distribution: { gap: 4 }, distributionRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs }, bar: { flex: 1, height: 7, backgroundColor: colors.background, borderRadius: 4, overflow: "hidden" }, barFill: { height: "100%", backgroundColor: colors.warning }, review: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md, gap: spacing.xs }, reviewTop: { flexDirection: "row", alignItems: "center", gap: spacing.sm }, avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primaryMuted, alignItems: "center", justifyContent: "center" }, avatarText: { color: colors.primary, fontWeight: "800" }, reviewIdentity: { flex: 1 }, reviewRating: { ...typography.captionStrong, color: colors.success }, reviewTitle: { ...typography.bodyStrong, color: colors.text }, body: { ...typography.body, color: colors.text, lineHeight: 19 }, bodyStrong: { ...typography.bodyStrong, color: colors.text }, caption: { ...typography.caption, color: colors.muted, lineHeight: 17 }, photos: { flexDirection: "row", gap: spacing.xs }, photo: { width: 62, height: 62, borderRadius: radius.sm, backgroundColor: colors.background }, response: { backgroundColor: colors.background, borderRadius: radius.sm, padding: spacing.sm, gap: 2 }, responseTitle: { ...typography.captionStrong, color: colors.text }, reviewActions: { flexDirection: "row", gap: spacing.lg }, action: { ...typography.captionStrong, color: colors.primary }, empty: { alignItems: "center", gap: spacing.xs, paddingVertical: spacing.md }, error: { ...typography.caption, color: colors.error },
});
