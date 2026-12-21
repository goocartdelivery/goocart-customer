import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { Icon } from "@/components/Icon";
import { PrimaryButton } from "@/components/PrimaryButton";
import { BookingSuccessModal } from "@/components/BookingSuccessModal";
import { FareOverlay } from "@/components/FareOverlay";
import { RideMapPreview } from "@/components/RideMapPreview";
import { ServiceConfig } from "@/constants/serviceHome";
import { serviceOrderService, FarePreview, ServicePricing, getActiveJobOrder, ServiceOrder } from "@/services/ServiceOrderService";
import { useAuthStore } from "@/store/useAuthStore";
import { useRideBookingStore, RideLocation } from "@/store/useRideBookingStore";
import { useAddressStore } from "@/store/useAddressStore";
import { useLocationStore } from "@/store/useLocationStore";
import { colors, radius, spacing, typography } from "@/theme";
import { formatReadableAddress } from "@/utils/locationAddress";

let pricingCache: ServicePricing | null = null;
let pricingPromise: Promise<ServicePricing | null> | null = null;

async function servicePricing(label: string): Promise<ServicePricing | null> {
  if (pricingCache) return pricingCache;
  if (!pricingPromise) {
    pricingPromise = serviceOrderService
      .configuration()
      .then((config) => {
        pricingCache = config.pricing.find((row) => row.service === label) ?? null;
        return pricingCache;
      })
      .catch(() => null);
  }
  return pricingPromise;
}

function tripKeyFor(pickup: RideLocation | null, drop: RideLocation | null): string {
  return `${pickup?.latitude},${pickup?.longitude}|${drop?.latitude},${drop?.longitude}`;
}

export function JobBookingCard({ config }: { config: ServiceConfig }) {
  const isParcel = config.type === "PARCEL";
  const pickup = useRideBookingStore((s) => s.pickup);
  const drop = useRideBookingStore((s) => s.drop);
  const setPickup = useRideBookingStore((s) => s.setPickup);
  const setDrop = useRideBookingStore((s) => s.setDrop);
  const addresses = useAddressStore((s) => s.addresses);
  const selectedLocation = useLocationStore((s) => s.selected);
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);

  const [pricing, setPricing] = useState<ServicePricing | null>(null);
  const [packageType, setPackageType] = useState("Small package");
  const [preview, setPreview] = useState<FarePreview | null>(null);
  const [previewFor, setPreviewFor] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState("");
  const [activeJob, setActiveJob] = useState<ServiceOrder | null>(null);
  const [bookingConfirmation, setBookingConfirmation] = useState<{ reference: string; total: number } | null>(null);
  const [checkingActiveJob, setCheckingActiveJob] = useState(true);
  const fareRequestSeq = useRef(0);
  const selectedLatitude = selectedLocation?.latitude;
  const selectedLongitude = selectedLocation?.longitude;
  const selectedAddress = selectedLocation?.address;
  const selectedLabel = selectedLocation?.label;
  const selectedCity = selectedLocation?.city;

  const tripKey = tripKeyFor(pickup, drop);
  const previewIsCurrent = preview !== null && previewFor === tripKey && Boolean(preview.distanceKm);

  useEffect(() => {
    if (pickup || selectedLatitude == null || selectedLongitude == null) return;
    setPickup({
      latitude: selectedLatitude,
      longitude: selectedLongitude,
      address: selectedAddress || `${selectedLabel}, ${selectedCity}`,
    });
  }, [pickup, selectedLatitude, selectedLongitude, selectedAddress, selectedLabel, selectedCity, setPickup]);

  useEffect(() => {
    void servicePricing(config.tabLabel).then(setPricing);
  }, [config.tabLabel]);

  useEffect(() => {
    if (!user || !token) {
      setActiveJob(null);
      setCheckingActiveJob(false);
      setError("");
      return;
    }
    let cancelled = false;
    setCheckingActiveJob(true);
    getActiveJobOrder()
      .then((order) => { if (!cancelled) setActiveJob(order); })
      .catch(() => { if (!cancelled) setError("Could not verify your active ride or parcel. Try again before booking."); })
      .finally(() => { if (!cancelled) setCheckingActiveJob(false); });
    return () => { cancelled = true; };
  }, [user, token]);

  // When pickup/drop change, drop any quote that belonged to the previous trip
  // and re-fetch so the fare always matches the pins on the map.
  useEffect(() => {
    if (!pickup || !drop) {
      setPreview(null);
      setPreviewFor(null);
      return;
    }
    if (previewFor === tripKey) return;

    setPreview(null);
    setError("");
    const seq = ++fareRequestSeq.current;
    setChecking(true);
    void (async () => {
      try {
        const result = await serviceOrderService.farePreview(
          config.type,
          pickup.address,
          drop.address,
          pickup,
          drop,
        );
        if (fareRequestSeq.current !== seq) return;
        setPreview(result);
        setPreviewFor(tripKey);
      } catch (e) {
        if (fareRequestSeq.current !== seq) return;
        setPreview(null);
        setPreviewFor(null);
        setError(e instanceof Error ? e.message : "Could not calculate a fare.");
      } finally {
        if (fareRequestSeq.current === seq) setChecking(false);
      }
    })();
  }, [pickup, drop, tripKey, previewFor, config.type]);

  const checkFare = async () => {
    if (!pickup || !drop) {
      setError("Set both a pickup and drop location.");
      return;
    }
    const seq = ++fareRequestSeq.current;
    setChecking(true);
    setError("");
    try {
      // Fare comes from the server only — distance is never guessed on-device.
      const result = await serviceOrderService.farePreview(config.type, pickup.address, drop.address, pickup, drop);
      if (fareRequestSeq.current !== seq) return;
      setPreview(result);
      setPreviewFor(tripKeyFor(pickup, drop));
    } catch (e) {
      if (fareRequestSeq.current !== seq) return;
      setPreview(null);
      setPreviewFor(null);
      setError(e instanceof Error ? e.message : "Could not calculate a fare.");
    } finally {
      if (fareRequestSeq.current === seq) setChecking(false);
    }
  };

  const book = async () => {
    if (!user) {
      router.push({ pathname: "/login", params: { returnTo: "/(tabs)/home" } });
      return;
    }
    if (!pickup || !drop) {
      setError("Set both a pickup and drop location.");
      return;
    }
    if (!previewIsCurrent) {
      setError("Check the fare for these locations before booking.");
      return;
    }
    setBooking(true);
    setError("");
    try {
      const existingJob = await getActiveJobOrder();
      if (existingJob) {
        setActiveJob(existingJob);
        setError(`You already have an active ${existingJob.service.toLowerCase()}. Complete or cancel it before booking another ride or parcel.`);
        return;
      }
      const order = await serviceOrderService.place({
        service: config.type,
        pickup: pickup.address,
        drop: drop.address,
        packageType,
        pickupLatitude: pickup.latitude,
        pickupLongitude: pickup.longitude,
        dropLatitude: drop.latitude,
        dropLongitude: drop.longitude,
      });
      setPreview(null);
      setPreviewFor(null);
      setBookingConfirmation({ reference: order.reference, total: order.total });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not book this request.");
    } finally {
      setBooking(false);
    }
  };

  const openPicker = (field: "pickup" | "drop") => {
    // Clear immediately so a stale fare never sits under new addresses.
    setPreview(null);
    setPreviewFor(null);
    setError("");
    router.push({ pathname: "/location-picker", params: { field } });
  };

  const savedPlaces = addresses.filter((a) => a.latitude != null);
  const applySaved = (field: "pickup" | "drop", a: (typeof addresses)[number]) => {
    const loc: RideLocation = {
      latitude: a.latitude,
      longitude: a.longitude,
      address: formatReadableAddress([a.line1, a.street, a.landmark, a.city, a.state, a.pincode], "Address details unavailable"),
    };
    setPreview(null);
    setPreviewFor(null);
    setError("");
    if (field === "pickup") setPickup(loc);
    else setDrop(loc);
  };

  return (
    <>
    <View style={[styles.card, { borderTopColor: config.theme.primary }]}>
      <View style={styles.introRow}>
        <View style={[styles.serviceIcon, { backgroundColor: config.theme.primaryMuted }]}>
          <Icon name={isParcel ? "parcel" : "bike"} size={22} color={config.theme.gradientDeep} />
        </View>
        <View style={styles.introCopy}>
          <Text style={styles.introTitle}>{isParcel ? "Door-to-door parcel" : "Your next ride"}</Text>
          <Text style={styles.introSubtitle}>{isParcel ? "Choose a package and two points" : "Set your route to see the fare"}</Text>
        </View>
        <View style={[styles.livePill, { backgroundColor: config.theme.primaryMuted }]}>
          <View style={[styles.liveDot, { backgroundColor: config.theme.gradientDeep }]} />
          <Text style={[styles.liveText, { color: config.theme.gradientDeep }]}>LIVE FARE</Text>
        </View>
      </View>
      <View style={styles.routeHeading}>
        <Text style={styles.routeLabel}>YOUR ROUTE</Text>
        <Text style={styles.routeHint}>Tap to edit</Text>
      </View>
      <LocationRow label="Pickup" value={pickup} onPress={() => openPicker("pickup")} />
      <LocationRow label="Drop" value={drop} onPress={() => openPicker("drop")} />
      {isParcel ? (
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>PACKAGE TYPE</Text>
          <TextInput
            value={packageType}
            onChangeText={setPackageType}
            placeholder="e.g. Small package, Documents"
            placeholderTextColor={colors.muted}
            style={styles.input}
            accessibilityLabel="Package type"
          />
        </View>
      ) : null}

      {savedPlaces.length > 0 ? (
        <View style={styles.savedRow}>
          {savedPlaces.slice(0, 4).map((a) => (
            <Pressable
              key={a.id}
              style={styles.savedChip}
              onPress={() => applySaved(pickup ? "drop" : "pickup", a)}
              accessibilityRole="button"
            >
              <Icon name="location" size={12} color={colors.primary} />
              <Text style={styles.savedText} numberOfLines={1}>
                {a.label}: {formatReadableAddress([a.line1, a.street, a.landmark, a.city, a.state, a.pincode], "Address details unavailable")}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {pickup && drop ? (
        <RideMapPreview pickup={pickup} drop={drop} height={180} />
      ) : null}

      {activeJob ? (
        <View style={styles.activeJobNotice}>
          <Icon name="time" size={18} color={colors.warning} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={styles.noticeTitle}>You have an active {activeJob.service.toLowerCase()}</Text>
            <Text style={styles.noticeCopy}>Finish or cancel it before booking another ride or parcel.</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: "/(tabs)/activity", params: { tab: activeJob.service.toLowerCase().includes("parcel") ? "PARCELS" : "RIDES" } })}
            hitSlop={8}
          >
            <Text style={styles.noticeAction}>VIEW</Text>
          </Pressable>
        </View>
      ) : null}
      {error ? <View style={styles.errorBox}><Icon name="alert" size={16} color={colors.error} /><Text style={styles.error}>{error}</Text></View> : null}

      {previewIsCurrent && !activeJob ? (
        <FareOverlay
          pickupName={pickup?.address ?? ""}
          dropName={drop?.address ?? ""}
          distanceKm={preview!.distanceKm}
          baseFare={preview!.baseFare}
          perKm={preview!.perKm}
          platformFee={preview!.platformFee}
          total={preview!.total}
          serviceLabel={config.tabLabel}
          onBook={() => void book()}
          booking={booking}
        />
      ) : (
        <>
          <Text style={typography.caption}>
            {checking
              ? "Updating fare for these locations…"
              : pricing
                ? `From ₹${pricing.baseFare} • ₹${pricing.perKm}/km • Fare updates when you change pickup or drop.`
                : "Loading live pricing…"}
          </Text>
          <PrimaryButton
            label={checking ? "Checking…" : "Check fare"}
            variant="outline"
            onPress={() => void checkFare()}
            disabled={checking || !pricing || !pickup || !drop}
          />
          <PrimaryButton
            label={booking ? "Booking…" : user ? `Book ${config.tabLabel}` : "Sign in to book"}
            onPress={() => void book()}
            disabled={booking || !previewIsCurrent || checkingActiveJob || !!activeJob}
          />
        </>
      )}
    </View>
    <BookingSuccessModal
      visible={bookingConfirmation !== null}
      title={isParcel ? "Parcel booked" : "Ride booked"}
      reference={bookingConfirmation?.reference ?? ""}
      amount={bookingConfirmation?.total ?? 0}
      onClose={() => setBookingConfirmation(null)}
      onViewActivity={() => router.replace("/(tabs)/activity")}
    />
    </>
  );
}

function LocationRow({ label, value, onPress }: { label: string; value: RideLocation | null; onPress: () => void }) {
  return (
    <Pressable style={styles.locationRow} onPress={onPress} accessibilityRole="button">
      <View style={[styles.dot, label === "Drop" && styles.dotDrop]} />
      <View style={{ flex: 1 }}>
        <Text style={typography.captionStrong}>{label}</Text>
        <Text style={value ? styles.locationValue : styles.locationPlaceholder} numberOfLines={1}>
          {value ? value.address : `Tap to set ${label.toLowerCase()} location`}
        </Text>
      </View>
      <Icon name="forward" size={18} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderTopWidth: 3,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
    marginHorizontal: spacing.lg,
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md + 2,
    minHeight: 64,
    backgroundColor: colors.surface,
  },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  dotDrop: { backgroundColor: colors.dark, borderRadius: 2 },
  locationValue: { ...typography.body, color: colors.text, marginTop: 2 },
  locationPlaceholder: { ...typography.body, color: colors.muted, marginTop: 2 },
  field: { gap: spacing.sm, paddingTop: spacing.xs },
  fieldLabel: { ...typography.captionStrong, fontSize: 10, letterSpacing: 1, color: colors.muted },
  input: {
    height: 50,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  introRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginBottom: spacing.xs },
  serviceIcon: { width: 46, height: 46, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  introCopy: { flex: 1, gap: 2 },
  introTitle: { ...typography.bodyStrong, fontSize: 16 },
  introSubtitle: { ...typography.caption, color: colors.muted },
  livePill: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 6 },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  liveText: { fontSize: 9, fontWeight: "900", letterSpacing: 0.6 },
  routeHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: spacing.xs },
  routeLabel: { ...typography.captionStrong, fontSize: 10, letterSpacing: 1, color: colors.muted },
  routeHint: { ...typography.caption, fontSize: 11, color: colors.muted },
  savedRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  savedChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.primaryMuted,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    maxWidth: 180,
  },
  savedText: { ...typography.caption, fontSize: 10.5, color: colors.primary, fontWeight: "700" },
  activeJobNotice: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.warningMuted, backgroundColor: "#FFFBEB" },
  noticeTitle: { ...typography.captionStrong, color: colors.text },
  noticeCopy: { ...typography.caption, color: colors.muted, fontSize: 11 },
  noticeAction: { ...typography.captionStrong, fontSize: 10, color: colors.primary },
  errorBox: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start", padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.errorMuted },
  error: { ...typography.caption, flex: 1, color: colors.error, fontWeight: "700" },
});
