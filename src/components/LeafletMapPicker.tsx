import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { PrimaryButton } from "@/components/PrimaryButton";
import { LeafletMapCanvas, type LeafletMapCanvasHandle } from "@/components/LeafletMapCanvas";
import { buildLeafletHtml } from "@/components/leafletMapHtml";
import { ensureForegroundPermission, locationService } from "@/services/LocationService";
import {
  PlaceSuggestion,
  resolvePlace,
  reverseGeocodeDetailedOsm,
  searchPlacesOsm,
} from "@/services/PlacesService";
import { colors, radius, spacing, typography } from "@/theme";

export type LeafletPickedLocation = {
  latitude: number;
  longitude: number;
  label: string;
  address: string;
  street: string;
  city: string;
  region: string;
  state: string;
  pincode: string;
  country: string;
  suburb: string;
};

type Props = {
  initialLocation?: { latitude: number; longitude: number } | null;
  confirmLabel?: string;
  onConfirm: (location: LeafletPickedLocation) => void;
};

type NamePreset = "Home" | "Work" | "Other";

const FALLBACK = { latitude: 17.4362, longitude: 81.2661 };
const SETTLE_MS = 700;
const SEARCH_DEBOUNCE_MS = 400;
/** ~11m — ignore tiny map jitter / GPS noise while travelling. */
const COORD_EPS = 0.0001;
const POPULAR_PLACES = ["Hyderabad", "Vijayawada", "Visakhapatnam", "Guntur", "Rajahmundry", "Kakinada"];
const NAME_PRESETS: NamePreset[] = ["Home", "Work", "Other"];

function sameCoords(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  return Math.abs(a.latitude - b.latitude) < COORD_EPS && Math.abs(a.longitude - b.longitude) < COORD_EPS;
}

export function LeafletMapPicker({ initialLocation, confirmLabel = "Save location", onConfirm }: Props) {
  const mapRef = useRef<LeafletMapCanvasHandle>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSeq = useRef(0);
  const mountedRef = useRef(true);
  const centerRef = useRef(initialLocation ?? FALLBACK);
  const lastGeocodedRef = useRef<{ latitude: number; longitude: number } | null>(null);

  const [html] = useState(() =>
    buildLeafletHtml(initialLocation?.latitude ?? FALLBACK.latitude, initialLocation?.longitude ?? FALLBACK.longitude),
  );
  const [picked, setPicked] = useState<LeafletPickedLocation | null>(null);
  const [resolving, setResolving] = useState(true);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [resolvingResult, setResolvingResult] = useState(false);
  // Default to Other — if the user never picks Home/Work or types a custom
  // name, the place is saved as "Other".
  const [namePreset, setNamePreset] = useState<NamePreset>("Other");
  const [customName, setCustomName] = useState("");

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (settleTimer.current) clearTimeout(settleTimer.current);
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, []);

  const sendSetView = useCallback((latitude: number, longitude: number, zoom = 16) => {
    centerRef.current = { latitude, longitude };
    mapRef.current?.setView(latitude, longitude, zoom);
  }, []);

  const resolveAt = useCallback(async (latitude: number, longitude: number, seq: number) => {
    if (!mountedRef.current || seq !== requestSeq.current) return;
    const next = { latitude, longitude };
    if (lastGeocodedRef.current && sameCoords(lastGeocodedRef.current, next)) {
      setResolving(false);
      return;
    }
    centerRef.current = next;
    setResolving(true);
    setError("");
    const geo = await reverseGeocodeDetailedOsm(latitude, longitude);
    if (!mountedRef.current || seq !== requestSeq.current) return;
    setResolving(false);
    lastGeocodedRef.current = next;

    if (geo) {
      setPicked({
        latitude,
        longitude,
        label: geo.label,
        address: geo.address,
        street: geo.street,
        city: geo.city,
        region: geo.state,
        state: geo.state,
        pincode: geo.pincode,
        country: geo.country,
        suburb: geo.suburb,
      });
      return;
    }

    const fallbackAddress = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
    setPicked({
      latitude,
      longitude,
      label: "Selected location",
      address: fallbackAddress,
      street: "",
      city: "",
      region: "",
      state: "",
      pincode: "",
      country: "",
      suburb: "",
    });
    setError("Couldn't resolve a street address. You can still save these coordinates.");
  }, []);

  const scheduleResolve = useCallback(
    (latitude: number, longitude: number) => {
      const next = { latitude, longitude };
      centerRef.current = next;
      if (lastGeocodedRef.current && sameCoords(lastGeocodedRef.current, next)) {
        setResolving(false);
        return;
      }
      const seq = ++requestSeq.current;
      if (settleTimer.current) clearTimeout(settleTimer.current);
      setResolving(true);
      settleTimer.current = setTimeout(() => {
        void resolveAt(latitude, longitude, seq);
      }, SETTLE_MS);
    },
    [resolveAt],
  );

  const onSearchChange = (text: string) => {
    setQuery(text);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (text.trim().length < 3) {
      setResults([]);
      setSearching(false);
      return;
    }
    searchTimer.current = setTimeout(() => {
      setSearching(true);
      // OSM Nominatim — every hit includes lat/lng so tapping can fly the map.
      void searchPlacesOsm(text, centerRef.current)
        .then((rows) => {
          if (mountedRef.current) setResults(rows);
        })
        .finally(() => {
          if (mountedRef.current) setSearching(false);
        });
    }, SEARCH_DEBOUNCE_MS);
  };

  const pickResult = async (result: PlaceSuggestion) => {
    Keyboard.dismiss();
    setResolvingResult(true);
    setError("");
    try {
      const resolved = await resolvePlace(result);
      if (!resolved || !mountedRef.current) {
        setError("Couldn't find that place on the map. Try another suggestion.");
        return;
      }
      setQuery(result.label);
      setResults([]);
      // Force geocode even if nearby — search is an intentional new pin.
      lastGeocodedRef.current = null;
      // Fly the Leaflet map to the searched place, then reverse-geocode the pin.
      sendSetView(resolved.latitude, resolved.longitude, 17);
      scheduleResolve(resolved.latitude, resolved.longitude);
    } catch {
      setError("Couldn't open that place. Try another search result.");
    } finally {
      if (mountedRef.current) setResolvingResult(false);
    }
  };

  // Mount: show last-known / fallback pin only — NEVER start GPS or watch
  // position. Travelling users must tap the live-location button explicitly.
  useEffect(() => {
    const start = initialLocation ?? FALLBACK;
    centerRef.current = start;
    scheduleResolve(start.latitude, start.longitude);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onMapMessage = useCallback(
    (raw: string) => {
      try {
        const msg = JSON.parse(raw) as { type: string; latitude?: number; longitude?: number };
        if (!Number.isFinite(msg.latitude) || !Number.isFinite(msg.longitude)) return;
        // `ready` is the initial map paint — we already geocoded from mount.
        if (msg.type === "ready") return;
        if (msg.type === "moveend") {
          scheduleResolve(msg.latitude!, msg.longitude!);
        }
      } catch {
        // Ignore malformed bridge messages.
      }
    },
    [scheduleResolve],
  );

  /** One-shot GPS fix — only when the user taps the live-location control. */
  const locateCurrent = async () => {
    setError("");
    setLocating(true);
    try {
      const permission = await ensureForegroundPermission();
      if (permission !== "granted") {
        setError(
          permission === "permanently-denied"
            ? "Location access is blocked. Enable it in Settings."
            : "Location permission is required to detect your position.",
        );
        return;
      }
      const fix = await locationService.getCoordinates();
      if (fix.state !== "success") {
        setError("Couldn't get a GPS fix. Check that location services are on.");
        return;
      }
      lastGeocodedRef.current = null;
      sendSetView(fix.latitude, fix.longitude);
      scheduleResolve(fix.latitude, fix.longitude);
    } finally {
      if (mountedRef.current) setLocating(false);
    }
  };

  const resolvedLabel = useMemo(() => {
    if (namePreset === "Home" || namePreset === "Work") return namePreset;
    // No custom text → save as "Other".
    return customName.trim() || "Other";
  }, [namePreset, customName]);

  const canConfirm = useMemo(() => {
    if (!picked || resolving || locating || resolvingResult) return false;
    return true;
  }, [picked, resolving, locating, resolvingResult]);

  return (
    <View style={styles.container}>
      <View style={styles.mapWrap}>
        <LeafletMapCanvas ref={mapRef} html={html} onMapMessage={onMapMessage} />

        <View style={styles.pinWrap} pointerEvents="none">
          <Icon name="location" size={36} color={colors.primary} />
        </View>

        <View style={styles.searchWrap}>
          <View style={styles.searchBar}>
            <Icon name="search" size={16} color={colors.muted} />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={onSearchChange}
              placeholder="Search area, landmark or address"
              placeholderTextColor={colors.muted}
              autoCorrect={false}
              returnKeyType="search"
            />
            {query.length > 0 ? (
              <Pressable
                onPress={() => {
                  setQuery("");
                  setResults([]);
                }}
                hitSlop={8}
                accessibilityLabel="Clear search"
              >
                <Text style={styles.clearSearch}>Clear</Text>
              </Pressable>
            ) : null}
            {searching || resolvingResult ? <ActivityIndicator size="small" color={colors.primary} /> : null}
          </View>

          {results.length > 0 ? (
            <View style={styles.resultsList}>
              {results.map((result, index) => (
                <Pressable
                  key={result.placeId ?? `${result.latitude}-${result.longitude}-${index}`}
                  style={styles.resultRow}
                  onPress={() => void pickResult(result)}
                  disabled={resolvingResult}
                >
                  <Icon name="location" size={15} color={colors.muted} />
                  <Text style={styles.resultText} numberOfLines={2}>
                    {result.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {query.trim().length === 0 && results.length === 0 ? (
            <View style={styles.popularSection}>
              <Text style={styles.popularTitle}>Popular nearby</Text>
              <View style={styles.popularRow}>
                {POPULAR_PLACES.map((city) => (
                  <Pressable key={city} style={styles.popularChip} onPress={() => onSearchChange(city)}>
                    <Icon name="location" size={12} color={colors.primary} />
                    <Text style={styles.popularChipText}>{city}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
        </View>

        {locating ? (
          <View style={styles.loadingOverlay} pointerEvents="none">
            <View style={styles.loadingCard}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.loadingText}>Getting live location…</Text>
            </View>
          </View>
        ) : null}

        <Pressable
          style={styles.currentLocationBtn}
          onPress={() => void locateCurrent()}
          disabled={locating}
          accessibilityLabel="Use live location"
        >
          {locating ? <ActivityIndicator size="small" color={colors.primary} /> : <Icon name="location" size={20} color={colors.primary} />}
        </Pressable>
      </View>

      <View style={styles.footer}>
        <View style={styles.addressRow}>
          <Icon name="location" size={16} color={colors.primary} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.addressText} numberOfLines={2}>
              {resolving ? "Detecting this location…" : picked?.address || "Pan the map, search, or tap live location"}
            </Text>
            {picked && !resolving ? (
              <Text style={styles.coordsText} numberOfLines={1}>
                {picked.latitude.toFixed(5)}, {picked.longitude.toFixed(5)}
                {picked.pincode ? ` · PIN ${picked.pincode}` : ""}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.nameBlock}>
          <Text style={styles.nameTitle}>Name this location</Text>
          <View style={styles.nameRow}>
            {NAME_PRESETS.map((preset) => {
              const active = namePreset === preset;
              return (
                <Pressable
                  key={preset}
                  style={[styles.nameChip, active && styles.nameChipActive]}
                  onPress={() => setNamePreset(preset)}
                >
                  <Text style={[styles.nameChipText, active && styles.nameChipTextActive]}>{preset}</Text>
                </Pressable>
              );
            })}
          </View>
          {namePreset === "Other" ? (
            <TextInput
              style={styles.nameInput}
              value={customName}
              onChangeText={setCustomName}
              placeholder="Optional — leave blank to save as Other"
              placeholderTextColor={colors.muted}
              autoCorrect={false}
              maxLength={40}
            />
          ) : null}
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <PrimaryButton
          label={confirmLabel}
          onPress={() => {
            if (!picked || !canConfirm) return;
            onConfirm({ ...picked, label: resolvedLabel });
          }}
          disabled={!canConfirm}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  mapWrap: { flex: 1 },
  pinWrap: { position: "absolute", top: "50%", left: "50%", marginLeft: -18, marginTop: -36 },
  searchWrap: {
    position: "absolute",
    top: spacing.md,
    left: spacing.lg,
    right: spacing.lg,
    zIndex: 10,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 46,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  searchInput: { flex: 1, ...typography.body, color: colors.text, height: "100%", paddingVertical: 0 },
  clearSearch: { ...typography.captionStrong, color: colors.primary },
  resultsList: {
    marginTop: spacing.xs,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    overflow: "hidden",
    maxHeight: 220,
  },
  resultRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  resultText: { ...typography.body, flex: 1 },
  popularSection: { marginTop: spacing.sm },
  popularTitle: { ...typography.captionStrong, marginBottom: spacing.sm, color: colors.muted },
  popularRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  popularChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  popularChipText: { ...typography.caption, fontSize: 11, color: colors.primary, fontWeight: "700" },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.45)",
  },
  loadingCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    elevation: 3,
  },
  loadingText: { ...typography.bodyStrong },
  currentLocationBtn: {
    position: "absolute",
    right: spacing.lg,
    bottom: spacing.lg,
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },
  footer: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  addressRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  addressText: { ...typography.bodyStrong, flex: 1 },
  coordsText: { ...typography.caption, color: colors.muted },
  nameBlock: { gap: spacing.sm },
  nameTitle: { ...typography.captionStrong, color: colors.muted },
  nameRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  nameChip: {
    paddingHorizontal: spacing.md,
    height: 34,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  nameChipActive: { borderColor: colors.primary, backgroundColor: colors.primaryMuted },
  nameChipText: { ...typography.captionStrong, color: colors.text },
  nameChipTextActive: { color: colors.primary },
  nameInput: {
    ...typography.body,
    height: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.background,
    color: colors.text,
  },
  error: { ...typography.caption, color: colors.error },
});
