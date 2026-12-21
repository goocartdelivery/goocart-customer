import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { ScreenHeader } from "@/components/ScreenHeader";
import { EmptyState } from "@/components/EmptyState";
import { PrimaryButton } from "@/components/PrimaryButton";
import { Icon } from "@/components/Icon";
import { RideMapPreview } from "@/components/RideMapPreview";
import { RemoteImage } from "@/components/RemoteImage";
import { SkeletonBlock } from "@/components/SkeletonBlock";
import { StatusStepper } from "@/orders/StatusStepper";
import { OrdersSectionTitle, Hairline, MoneyRow, MonogramTile } from "@/orders/OrderFragments";
import { isServiceCancelled, isServiceOngoing, serviceBucket } from "@/orders/orderStatus";
import { serviceStatusBadge } from "@/orders/StatusBadge";
import { serviceOrderService, ServiceOrder } from "@/services/ServiceOrderService";
import { useReorder } from "@/hooks/useReorder";
import { colors, radius, spacing, typography } from "@/theme";

const POLL_INTERVAL_MS = 5000;

const STEP_LABEL: Record<string, string> = {
  PARTNER_ASSIGNED: "Partner assigned",
  ARRIVING: "Partner arriving",
  IN_PROGRESS: "Ride in progress",
  COMPLETED: "Completed",
  PICKED_UP: "Picked up",
  IN_TRANSIT: "On the way",
  DELIVERED: "Delivered",
};

// One tracking/detail screen for every ServiceOrder (rides, parcels, and
// grocery/mart/vegetables deliveries). Store-first hierarchy for grocery/mart;
// ride/parcel show the fare and route. Rendered with the shared editorial,
// divider-based language used across the whole Order section.
export default function ServiceOrderTrackingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [order, setOrder] = useState<ServiceOrder | null>(null);
  const [notFound, setNotFound] = useState(false);
  const { reorderService, busy: reorderBusy } = useReorder();

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const rows = await serviceOrderService.activity();
      const found = rows.find((row) => row.id === id);
      if (found) {
        setOrder(found);
        setNotFound(false);
      } else {
        setNotFound(true);
      }
    } catch {
      // Transient network error — keep the last known state.
    }
  }, [id]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  // Keep an active ride/order current, but stop polling once it has completed
  // or been cancelled. The tracking page itself does not reload.
  const shouldPoll = Boolean(order && isServiceOngoing(order.status));
  useEffect(() => {
    if (!shouldPoll) return;
    const interval = setInterval(() => void load(), POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [load, shouldPoll]);

  if (notFound && !order) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <ScreenHeader title="Track order" onBack={() => router.back()} />
        <EmptyState icon="alert" title="Order not found" copy="This order could not be found." />
      </SafeAreaView>
    );
  }

  if (!order) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <ScreenHeader title="Track order" onBack={() => router.back()} />
        <View style={styles.loadingWrap}>
          <SkeletonBlock width="60%" height={26} style={{ borderRadius: 8 }} />
          <SkeletonBlock width="40%" height={14} style={{ marginTop: 8, borderRadius: 8 }} />
          <SkeletonBlock width="100%" height={120} style={{ marginTop: 24, borderRadius: 12 }} />
        </View>
      </SafeAreaView>
    );
  }

  const isRide = order.service === "Bike Taxi";
  const isParcel = order.service === "Parcel";
  const isStore = !isRide && !isParcel;
  const finalStatus = isRide ? "COMPLETED" : "DELIVERED";
  const cancelled = isServiceCancelled(order.status);
  const finished = order.status === finalStatus;
  const pending = order.status === "READY_FOR_PICKUP";
  const deliveryCode = String(order.details.verificationCode ?? "");
  const pickupCode = String(order.details.pickupVerificationCode ?? deliveryCode);
  const pickupCodeNeeded = (isRide || isParcel) && (isRide
    ? !["IN_PROGRESS", "COMPLETED"].includes(order.status)
    : !["PICKED_UP", "IN_TRANSIT", "DELIVERED"].includes(order.status));
  const pickup = String(order.details.pickup ?? "");
  const drop = String(order.details.drop ?? "");
  const distanceKm = order.details.distanceKm;
  const items: { name?: string; quantity?: number; price?: number; imageUrl?: string | null }[] = Array.isArray(order.details.items)
    ? (order.details.items as { name?: string; quantity?: number; price?: number; imageUrl?: string | null }[])
    : [];
  const brand = order.vendorName || order.service;
  const meta = isRide || isParcel ? (isRide ? "Bike Taxi" : "Parcel") : "GoCart Store";
  const statusLabel = pending ? "Matching you with a nearby partner…" : STEP_LABEL[order.status] ?? order.status.replaceAll("_", " ");
  const accent = isRide ? "#A16207" : isParcel ? "#1E64A8" : colors.success;
  const accentSoft = isRide ? "#FEF9C3" : isParcel ? "#E4F1FB" : colors.successMuted;
  const coordinate = (value: unknown) => value == null || (typeof value === "string" && !value.trim()) ? Number.NaN : Number(value);
  const pickupLatitude = coordinate(order.details.pickupLatitude);
  const pickupLongitude = coordinate(order.details.pickupLongitude);
  const dropLatitude = coordinate(order.details.dropLatitude);
  const dropLongitude = coordinate(order.details.dropLongitude);
  const hasRouteCoordinates = [pickupLatitude, pickupLongitude, dropLatitude, dropLongitude].every(Number.isFinite);
  const hasPartnerFix = Number.isFinite(order.partner?.latitude) && Number.isFinite(order.partner?.longitude);
  const jobRoutePanel = (isRide || isParcel || isStore) && (pickup || drop) ? (
    <Section>
      <SectionTitle>{isRide ? "YOUR TRIP" : "PARCEL ROUTE"}</SectionTitle>
      {hasRouteCoordinates ? (
        <RideMapPreview
          pickup={{ latitude: pickupLatitude, longitude: pickupLongitude, address: pickup }}
          drop={{ latitude: dropLatitude, longitude: dropLongitude, address: drop }}
          partner={hasPartnerFix ? { latitude: order.partner!.latitude!, longitude: order.partner!.longitude!, name: order.partner?.name ?? "Delivery partner" } : null}
          pickupLabel={isRide || isParcel ? "Pickup" : "Goocart office / store"}
          dropLabel={isRide || isParcel ? "Drop-off" : "Customer"}
          height={170}
          interactive
          followPartner
        />
      ) : null}
      <View style={[styles.routeCard, { borderColor: `${accent}40` }]}>
        {pickup ? <View style={styles.locRow}><View style={[styles.locDot, { backgroundColor: accent }]} /><View style={{ flex: 1, gap: 2 }}><Text style={styles.routeStopLabel}>PICKUP</Text><Text style={styles.locText}>{pickup}</Text></View></View> : null}
        {pickup && drop ? <View style={styles.routeConnector} /> : null}
        {drop ? <View style={styles.locRow}><View style={[styles.locDot, styles.locDotEnd]} /><View style={{ flex: 1, gap: 2 }}><Text style={styles.routeStopLabel}>DROP-OFF</Text><Text style={styles.locText}>{drop}</Text></View></View> : null}
        {typeof distanceKm === "number" ? <Text style={[styles.routeDistance, { color: accent }]}>{distanceKm} km route</Text> : null}
      </View>
    </Section>
  ) : null;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title={order.reference} onBack={() => router.back()} />

      <ScrollView contentContainerStyle={[styles.scroll, isStore && !finished && !cancelled && styles.scrollWithFooter]} showsVerticalScrollIndicator={false}>
        {!finished && !cancelled && isStore ? jobRoutePanel : null}
        {/* Status hero */}
        {isRide || isParcel ? (
          <View style={[styles.jobStatusHero, { backgroundColor: isRide ? "#24211C" : "#123A63" }]}>
            <View style={[styles.jobHeroIcon, { backgroundColor: accentSoft }]}>
              <Icon name={isRide ? "bike" : "parcel"} size={24} color={accent} />
            </View>
            <View style={styles.jobHeroCopy}>
              <Text style={styles.jobHeroEyebrow}>{cancelled ? "BOOKING UPDATE" : finished ? "TRIP COMPLETE" : isRide ? "RIDE STATUS" : "PARCEL STATUS"}</Text>
              <Text style={styles.jobHeroTitle}>{finished ? (isRide ? "Ride completed" : "Parcel delivered") : cancelled ? "Booking cancelled" : statusLabel}</Text>
              <Text style={styles.jobHeroRef}>{order.reference}</Text>
            </View>
            <View style={styles.jobHeroBadge}>{serviceStatusBadge(order.status)}</View>
          </View>
        ) : isStore ? (
          <View style={styles.storeStatusCard}>
            <View style={styles.storeStatusTop}>
              <View style={styles.liveBadge}><View style={styles.liveDot} /><Text style={styles.liveText}>{finished ? "COMPLETE" : cancelled ? "CANCELLED" : "LIVE"}</Text></View>
              <Icon name="bike" size={21} color={colors.primary} />
            </View>
            <Text style={styles.storeStatusTitle}>
              {finished ? "Order delivered" : cancelled ? "Order cancelled" : pending && !order.partner ? "Matching you with a nearby partner…" : statusLabel}
            </Text>
            <Text style={styles.storeStatusCopy}>
              {finished ? "Your order has been delivered." : cancelled ? "This order is no longer active." : pending && !order.partner ? "We’re finding the best delivery partner near you." : `${brand} · ${order.service}`}
            </Text>
          </View>
        ) : (
          <View style={{ gap: 6 }}>
            <Text style={styles.eyebrow}>{finished ? "COMPLETED" : cancelled ? "CANCELLED" : "LIVE"}</Text>
            <Text style={styles.title}>{finished ? "Delivered" : cancelled ? "Cancelled" : statusLabel}</Text>
            <Text style={styles.muted}>{meta} · {order.service}</Text>
          </View>
        )}

        {!finished && !cancelled && (
          <>
            {/* Merchant / product anchor (store-first for groceries/mart) */}
            {!isRide && !isParcel ? (
              <Section>
                <SectionTitle>STORE</SectionTitle>
                <View style={styles.brandRow}>
                  <MonogramTile label={brand} size={52} color={colors.success} radiusValue={10} />
                  <View style={{ flex: 1, gap: 1 }}>
                    <Text style={typography.bodyStrong}>{brand}</Text>
                    <Text style={styles.muted}>GoCart Store</Text>
                  </View>
                </View>
              </Section>
            ) : null}

            {/* Route / fare */}
            {/* Products */}
            {items.length ? (
              <Section>
                <SectionTitle>PRODUCTS</SectionTitle>
                <View style={{ gap: spacing.md }}>
                  {items.map((item, index) => (
                    <View key={`${item.name ?? "item"}-${index}`} style={styles.itemRow}>
                      <RemoteImage uri={item.imageUrl} fallbackLabel={item.name ?? "I"} style={styles.productPhoto} />
                      <View style={{ flex: 1 }}>
                        <Text style={typography.bodyStrong} numberOfLines={1}>{item.name ?? "Item"}</Text>
                        <Text style={styles.muted}>Qty {item.quantity ?? 1}</Text>
                      </View>
                      {typeof item.price === "number" ? <Text style={typography.bodyStrong}>₹{item.price}</Text> : null}
                    </View>
                  ))}
                </View>
              </Section>
            ) : null}

            {/* Delivery partner */}
            {order.partner ? (
              <Section>
                <SectionTitle>{isRide ? "YOUR DRIVER" : "DELIVERY PARTNER"}</SectionTitle>
                <View style={[styles.partnerRow, styles.partnerCard]}>
                  <RemoteImage uri={order.partner.photoUrl} fallbackLabel={order.partner.name ?? "P"} style={styles.partnerAvatar} />
                  <View style={{ flex: 1, gap: 1 }}>
                    <Text style={typography.bodyStrong}>{order.partner.name}</Text>
                    <Text style={styles.muted} numberOfLines={1}>
                      {[order.partner.vehicleType, order.partner.vehicleNumber].filter(Boolean).join(" • ") || `Your ${isRide ? "driver" : "delivery partner"}`}
                    </Text>
                  </View>
                  {order.partner.partnerRating ? (
                    <View style={styles.rating}>
                      <Icon name="star" size={13} color={colors.warning} />
                      <Text style={styles.ratingText}>{order.partner.partnerRating.toFixed(1)}</Text>
                    </View>
                  ) : null}
                </View>
              </Section>
            ) : null}

            {/* Verification code */}
            {!pending && pickupCodeNeeded && pickupCode ? (
              <Section>
                <SectionTitle>{isRide ? "RIDE START CODE" : "PICKUP CODE"}</SectionTitle>
                <View style={styles.codeCard}>
                  <Text style={styles.otp}>{pickupCode}</Text>
                  <Text style={styles.muted}>{isRide ? "Share this code with your partner before the ride starts." : "Share this code with your partner when they collect the parcel."}</Text>
                </View>
              </Section>
            ) : null}
            {!pending && deliveryCode && !finished && !cancelled ? (
              <Section>
                <SectionTitle>{isRide ? "RIDE END CODE" : "DELIVERY CODE"}</SectionTitle>
                <View style={styles.codeCard}>
                  <Text style={styles.otp}>{deliveryCode}</Text>
                  <Text style={styles.muted}>{isRide ? "Share this code with your partner at your destination." : "Share this code with your partner when the parcel reaches its recipient."}</Text>
                </View>
              </Section>
            ) : null}

            {/* Progress */}
            <Section>
              <SectionTitle>ORDER PROGRESS</SectionTitle>
              <StatusStepper kind={isRide ? "ride" : "store"} status={order.status} orientation={isStore ? "horizontal" : "vertical"} />
            </Section>
          </>
        )}

        {(isRide || isParcel) ? jobRoutePanel : null}

        {finished || cancelled ? (
          <View style={styles.actions}>
            <PrimaryButton label="Back to activity" onPress={() => router.replace("/(tabs)/activity")} />
            <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/support/[orderId]", params: { orderId: order.id } })} style={styles.linkRow}>
              <Text style={styles.linkText}>Get help with this order</Text>
              <Icon name="forward" size={15} color={colors.primary} />
            </Pressable>
          </View>
        ) : null}

        {/* Fare + reorder */}
        <Section>
          {!finished && !cancelled ? <SectionTitle>PAYMENT</SectionTitle> : null}
          <View style={[styles.paymentCard, (isRide || isParcel) && { borderColor: `${accent}40` }]}>
            <MoneyRow label={isRide ? "Ride fare" : isParcel ? "Delivery fee" : "Order total"} value={`₹${order.total}`} strong />
            <Text style={styles.orderInfoText}>{order.reference} · {new Date(order.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</Text>
          </View>
        </Section>

        {!isRide && !isParcel && serviceBucket(order.status) === "completed" && finished ? (
          <PrimaryButton label="Reorder" variant="secondary" loading={reorderBusy} onPress={() => order && void reorderService(order)} />
        ) : null}
      </ScrollView>
      {!finished && !cancelled && isStore ? (
        <View style={[styles.stickyHelp, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/support/[orderId]", params: { orderId: order.id } })} style={styles.helpButton}>
            <Icon name="help" size={18} color={colors.text} />
            <Text style={styles.helpText}>Need Help?</Text>
          </Pressable>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function Section({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Hairline style={{ marginBottom: spacing.md }} />
      {children}
    </View>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ marginBottom: spacing.md }}>
      <OrdersSectionTitle>{children}</OrdersSectionTitle>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  loadingWrap: { padding: spacing.xl },
  scroll: { padding: spacing.xl, paddingBottom: 48, gap: spacing.sm, width: "100%", maxWidth: 820, alignSelf: "center" },
  scrollWithFooter: { paddingBottom: 112 },
  eyebrow: { ...typography.captionStrong, fontSize: 10, letterSpacing: 1.2, color: colors.primary, textTransform: "uppercase" },
  title: { ...typography.h1, fontSize: 26 },
  muted: { ...typography.caption, color: colors.muted },
  section: { marginTop: spacing.lg, gap: spacing.xs },
  brandRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.xs },
  locRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md },
  locDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary, marginTop: 3 },
  locDotEnd: { backgroundColor: colors.success },
  locText: { ...typography.body, flex: 1 },
  itemRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  partnerRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.xs },
  partnerAvatar: { width: 46, height: 46, borderRadius: 12 },
  rating: { flexDirection: "row", alignItems: "center", gap: 3 },
  ratingText: { ...typography.captionStrong },
  otp: { fontSize: 32, fontWeight: "800", letterSpacing: 8, color: colors.text },
  actions: { gap: spacing.sm, marginTop: spacing.lg },
  linkRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, paddingVertical: spacing.sm },
  linkText: { ...typography.captionStrong, color: colors.primary },
  orderInfoText: { ...typography.caption, color: colors.muted, textAlign: "center", marginTop: spacing.sm },
  jobStatusHero: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg, borderRadius: radius.xl, minHeight: 116 },
  jobHeroIcon: { width: 50, height: 50, borderRadius: radius.lg, alignItems: "center", justifyContent: "center" },
  jobHeroCopy: { flex: 1, gap: 4, minWidth: 0 },
  jobHeroEyebrow: { fontSize: 9, fontWeight: "900", color: "#D6D3D1", letterSpacing: 1.2 },
  jobHeroTitle: { ...typography.h2, color: colors.white, fontSize: 18 },
  jobHeroRef: { ...typography.caption, color: "#C8C5C0", fontSize: 11 },
  jobHeroBadge: { alignSelf: "flex-start" },
  storeStatusCard: { backgroundColor: "#FFF8F4", borderWidth: 1, borderColor: "#FFE0D2", borderRadius: radius.xl, padding: spacing.lg, gap: spacing.xs },
  storeStatusTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  liveBadge: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.primaryMuted, borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 4 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary },
  liveText: { fontSize: 9, color: colors.primary, fontWeight: "900", letterSpacing: 0.8 },
  storeStatusTitle: { ...typography.h2, fontSize: 19 },
  storeStatusCopy: { ...typography.body, color: colors.muted },
  productPhoto: { width: 48, height: 48, borderRadius: 12 },
  stickyHelp: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  helpButton: { minHeight: 50, borderRadius: radius.pill, backgroundColor: "#F3F5F7", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm },
  helpText: { ...typography.bodyStrong },
  routeCard: { gap: spacing.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md },
  routeStopLabel: { fontSize: 9, fontWeight: "900", letterSpacing: 1, color: colors.muted },
  routeConnector: { width: 1, height: 16, backgroundColor: colors.border, marginLeft: 4 },
  routeDistance: { ...typography.captionStrong, fontSize: 11, marginTop: spacing.xs, marginLeft: spacing.xs },
  partnerCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md },
  codeCard: { alignItems: "center", gap: spacing.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderStyle: "dashed", borderRadius: radius.lg, padding: spacing.lg },
  paymentCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg },
});
