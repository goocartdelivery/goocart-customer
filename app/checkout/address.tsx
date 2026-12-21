import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { ScreenHeader } from "@/components/ScreenHeader";
import { PrimaryButton } from "@/components/PrimaryButton";
import { AddressCard } from "@/components/AddressCard";
import { Icon } from "@/components/Icon";
import { colors, radius, spacing, typography } from "@/theme";
import { useAddressStore } from "@/store/useAddressStore";
import { useMapPickStore } from "@/store/useMapPickStore";
import { detectAndFillCurrentLocation, mergeDetectedFields } from "@/services/AddressDetection";
import { Address } from "@/types";

const EMPTY_FORM = {
  label: "Home" as Address["label"],
  house: "",
  building: "",
  street: "",
  landmark: "",
  city: "",
  state: "",
  pincode: "",
  contactName: "",
  contactPhone: "",
};

export default function AddressScreen() {
  const addresses = useAddressStore((s) => s.addresses);
  const selectedId = useAddressStore((s) => s.selectedId);
  const loading = useAddressStore((s) => s.loading);
  const select = useAddressStore((s) => s.select);
  const addAddress = useAddressStore((s) => s.addAddress);
  const removeAddress = useAddressStore((s) => s.removeAddress);
  const selectedAddress = addresses.find((a) => a.id === selectedId) ?? null;

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const scrollRef = useRef<ScrollView>(null);
  const formTopRef = useRef(0);
  const fieldYRef = useRef<Record<string, number>>({});
  const scrollToField = (key: string) => {
    const y = formTopRef.current + (fieldYRef.current[key] ?? 0);
    scrollRef.current?.scrollTo({ y: Math.max(0, y - 16), animated: true });
  };

  const choose = (id: string) => {
    select(id);
    router.back();
  };

  const openMapPicker = () => {
    const seed = coords ?? (selectedAddress ? { latitude: selectedAddress.latitude, longitude: selectedAddress.longitude } : null);
    if (seed) {
      router.push({ pathname: "/address-picker", params: { lat: String(seed.latitude), lng: String(seed.longitude) } });
    } else {
      router.push("/address-picker");
    }
  };

  // When the map picker route pops back, adopt the confirmed pin: exact
  // coordinates plus whatever address fields the geocoder could fill, without
  // clobbering anything the customer has already typed. Picking nothing
  // leaves the form untouched.
  useFocusEffect(
    useCallback(() => {
      const picked = useMapPickStore.getState().consume();
      if (!picked) {
        setError("");
        return;
      }
      setCoords({ latitude: picked.latitude, longitude: picked.longitude });
      setForm((f) => ({
        ...f,
        ...mergeDetectedFields({
            street: picked.street,
            city: picked.city || picked.town || picked.village || picked.suburb || "",
            state: picked.state,
            pincode: picked.pincode,
            landmark: [picked.village, picked.town, picked.suburb, picked.district, picked.county].filter(Boolean).join(", "),
          }),
      }));
    }, []),
  );

  const detectCurrentLocation = async () => {
    setLocating(true);
    setError("");
    try {
      const outcome = await detectAndFillCurrentLocation();
      if (!outcome.ok) {
        setError(outcome.message);
        return;
      }
      const { location } = outcome;
      setCoords({ latitude: location.latitude, longitude: location.longitude });
      // A changed pin refreshes all derived fields; unresolved details stay
      // blank for customer entry rather than inheriting the previous address.
      setForm((f) => ({
        ...f,
        ...mergeDetectedFields({
            street: location.street,
            city: location.city,
            state: location.state,
            pincode: location.pincode,
            landmark: [location.village, location.town, location.suburb, location.district, location.county].filter(Boolean).join(", "),
          }),
      }));
    } finally {
      setLocating(false);
    }
  };

  const save = async () => {
    if (!form.house.trim() || !form.city.trim() || !form.pincode.trim() || !form.contactName.trim() || !form.contactPhone.trim()) {
      setError("Fill in house/flat, city, pincode, contact name and phone.");
      return;
    }
    if (!/^\d{6}$/.test(form.pincode.trim())) {
      setError("Enter a valid 6-digit pincode.");
      return;
    }
    // Mandatory per spec: delivery assignment and live tracking both need a
    // real pin, not just a text address — "Use Current Location" above (or
    // search, once that's wired up) is how it gets set.
    if (!coords) {
      setError("Use current location so we can pin this address on the map.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      await addAddress({
        label: form.label,
        line1: form.house,
        building: form.building || undefined,
        street: form.street || undefined,
        landmark: form.landmark || undefined,
        city: form.city,
        state: form.state,
        pincode: form.pincode,
        contactName: form.contactName,
        contactPhone: form.contactPhone,
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save this address.");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (address: Address) => {
    Alert.alert("Remove address", `Delete "${address.label}"?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => void removeAddress(address.id) },
    ]);
  };

  const locationSummary = [form.street, form.city, form.pincode].filter(Boolean).join(", ");

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <ScreenHeader title="Delivery Address" />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}>
        {!showForm && (
          <>
            {loading && addresses.length === 0 ? <ActivityIndicator color={colors.primary} /> : null}
            <View style={{ gap: spacing.md }}>
              {addresses.map((a) => (
                <AddressCard key={a.id} address={a} selected={a.id === selectedId} onPress={() => choose(a.id)} onLongPress={() => confirmDelete(a)} />
              ))}
            </View>
            <PrimaryButton label="+ Add New Address" variant="outline" onPress={() => setShowForm(true)} />
          </>
        )}

        {showForm && (
          <View style={{ gap: spacing.md }} onLayout={(e) => { formTopRef.current = e.nativeEvent.layout.y; }}>
            <View style={styles.locationPanel}>
              <View style={styles.locationPanelHeading}>
                <View style={styles.locationPanelIcon}><Icon name="location" size={18} color={colors.primary} /></View>
                <View style={styles.locationPanelCopy}>
                  <Text style={styles.locationPanelTitle}>Pin your delivery location</Text>
                  <Text style={styles.locationPanelDescription}>
                    {coords ? locationSummary || "Your map pin is saved" : "Choose a spot so your delivery partner can find you."}
                  </Text>
                </View>
                {coords ? <Icon name="checkCircle" size={20} color={colors.success} /> : null}
              </View>
              <View style={styles.locationActions}>
                <Pressable
                  style={({ pressed }) => [styles.locationAction, styles.currentLocationAction, locating && styles.locationActionDisabled, pressed && !locating && styles.pressed]}
                  onPress={() => void detectCurrentLocation()}
                  disabled={locating}
                  accessibilityRole="button"
                  accessibilityLabel="Use current location"
                >
                  {locating ? <ActivityIndicator size="small" color={colors.white} /> : <Icon name="location" size={17} color={colors.white} />}
                  <Text style={styles.currentLocationText}>{locating ? "Locating…" : coords ? "Update pin" : "Use current location"}</Text>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [styles.locationAction, styles.mapLocationAction, pressed && styles.pressed]}
                  onPress={openMapPicker}
                  accessibilityRole="button"
                  accessibilityLabel="Choose location on map"
                >
                  <Icon name="map" size={17} color={colors.primary} />
                  <Text style={styles.mapLocationText}>Choose on map</Text>
                </Pressable>
              </View>
            </View>
            <LabelPicker value={form.label} onChange={(label) => setForm({ ...form, label })} />
            <Field label="House / Flat" placeholder="Flat, house number" value={form.house} onChangeText={(v) => setForm({ ...form, house: v })} onMeasured={(y) => { fieldYRef.current.house = y; }} onFocusRequest={() => scrollToField("house")} />
            <Field label="Building" placeholder="Apartment or building name" value={form.building} onChangeText={(v) => setForm({ ...form, building: v })} onMeasured={(y) => { fieldYRef.current.building = y; }} onFocusRequest={() => scrollToField("building")} />
            <Field label="Street" placeholder="Street or road" value={form.street} onChangeText={(v) => setForm({ ...form, street: v })} onMeasured={(y) => { fieldYRef.current.street = y; }} onFocusRequest={() => scrollToField("street")} />
            <Field label="Landmark" placeholder="Nearby landmark (optional)" value={form.landmark} onChangeText={(v) => setForm({ ...form, landmark: v })} onMeasured={(y) => { fieldYRef.current.landmark = y; }} onFocusRequest={() => scrollToField("landmark")} />
            <Field label="City" placeholder="Town or city" value={form.city} onChangeText={(v) => setForm({ ...form, city: v })} onMeasured={(y) => { fieldYRef.current.city = y; }} onFocusRequest={() => scrollToField("city")} />
            <Field label="Pincode" placeholder="6-digit postal code" value={form.pincode} onChangeText={(v) => setForm({ ...form, pincode: v.replace(/[^0-9]/g, "").slice(0, 6) })} keyboardType="number-pad" onMeasured={(y) => { fieldYRef.current.pincode = y; }} onFocusRequest={() => scrollToField("pincode")} />
            <View style={styles.contactHeading}>
              <Text style={styles.contactTitle}>Delivery contact</Text>
              <Text style={styles.contactHint}>Used if the partner needs help finding you.</Text>
            </View>
            <Field label="Contact Name" placeholder="Name to receive the order" value={form.contactName} onChangeText={(v) => setForm({ ...form, contactName: v })} onMeasured={(y) => { fieldYRef.current.contactName = y; }} onFocusRequest={() => scrollToField("contactName")} />
            <Field label="Contact Number" placeholder="10-digit mobile number" value={form.contactPhone} onChangeText={(v) => setForm({ ...form, contactPhone: v.replace(/[^0-9]/g, "").slice(0, 10) })} keyboardType="number-pad" onMeasured={(y) => { fieldYRef.current.contactPhone = y; }} onFocusRequest={() => scrollToField("contactPhone")} />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <PrimaryButton label={saving ? "Saving…" : "Save Address"} onPress={() => void save()} disabled={saving} loading={saving} />
          </View>
        )}
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function LabelPicker({ value, onChange }: { value: Address["label"]; onChange: (label: Address["label"]) => void }) {
  const options: Address["label"][] = ["Home", "Work", "Other"];
  return (
    <View style={styles.labelRow}>
      {options.map((opt) => {
        const selected = value === opt;
        return (
          <Pressable
            key={opt}
            onPress={() => onChange(opt)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={({ pressed }) => [styles.labelChip, selected && styles.labelChipActive, pressed && styles.pressed]}
          >
            <Text style={[styles.labelChipText, selected && styles.labelChipTextActive]}>{opt}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Field({
  label,
  value,
  placeholder,
  onChangeText,
  keyboardType,
  onMeasured,
  onFocusRequest,
}: {
  label: string;
  value: string;
  placeholder: string;
  onChangeText: (t: string) => void;
  keyboardType?: "default" | "number-pad";
  onMeasured: (y: number) => void;
  onFocusRequest: () => void;
}) {
  return (
    // Android's ScrollView doesn't auto-scroll a focused input above the
    // keyboard the way iOS does, so fields near the bottom of a long form
    // stay hidden behind the keyboard unless we scroll to them ourselves.
    // onLayout (not measureLayout/findNodeHandle) is used because this app
    // runs the New Architecture, where the legacy native-handle measurement
    // path is unreliable.
    <View style={{ gap: 6 }} onLayout={(e) => onMeasured(e.nativeEvent.layout.y)}>
      <Text style={typography.captionStrong}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        placeholder={placeholder}
        style={styles.input}
        placeholderTextColor={colors.muted}
        autoCapitalize={keyboardType === "number-pad" ? "none" : "words"}
        onFocus={onFocusRequest}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
  locationPanel: { padding: spacing.md, gap: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  locationPanelHeading: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  locationPanelIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primaryMuted, alignItems: "center", justifyContent: "center" },
  locationPanelCopy: { flex: 1, gap: 2 },
  locationPanelTitle: { ...typography.bodyStrong, fontSize: 14 },
  locationPanelDescription: { ...typography.caption, color: colors.muted },
  locationActions: { flexDirection: "row", gap: spacing.sm },
  locationAction: { flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: spacing.sm, borderRadius: radius.md },
  currentLocationAction: { backgroundColor: colors.primary },
  currentLocationText: { ...typography.captionStrong, color: colors.white, fontSize: 11, textAlign: "center" },
  mapLocationAction: { backgroundColor: colors.surface, borderWidth: 1.25, borderColor: colors.primary },
  mapLocationText: { ...typography.captionStrong, color: colors.primary, fontSize: 11, textAlign: "center" },
  locationActionDisabled: { opacity: 0.7 },
  pressed: { opacity: 0.82 },
  input: { minHeight: 52, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, backgroundColor: colors.surface, ...typography.body },
  error: { ...typography.caption, color: colors.error, paddingHorizontal: spacing.xs },
  labelRow: { flexDirection: "row", gap: spacing.sm, paddingVertical: spacing.xs },
  labelChip: { minWidth: 72, alignItems: "center", borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, backgroundColor: colors.surface },
  labelChipText: { ...typography.captionStrong, color: colors.muted },
  labelChipActive: { borderColor: colors.primary, backgroundColor: colors.primaryMuted },
  labelChipTextActive: { color: colors.primary },
  contactHeading: { gap: 3, paddingTop: spacing.sm, paddingBottom: 2, borderTopWidth: 1, borderTopColor: colors.border, marginTop: spacing.xs },
  contactTitle: { ...typography.bodyStrong, color: colors.text },
  contactHint: { ...typography.caption, color: colors.muted },
});
