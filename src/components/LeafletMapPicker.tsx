import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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
import {
  GOOCART_MAIN_STORE_LOCATION,
  SERVICE_AREA_RADIUS_KM,
  SERVICE_AREA_CENTER,
  distanceKm,
} from "@/constants/serviceArea";
import { resolveServiceBranch } from "@/services/ServiceabilityService";
import { useLocationStore } from "@/store/useLocationStore";
import { colors, radius, spacing, typography } from "@/theme";
import { formatReadableAddress } from "@/utils/locationAddress";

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
  village: string;
  town: string;
  district: string;
  county: string;
};

type Props = {
  initialLocation?: { latitude: number; longitude: number } | null;
  confirmLabel?: string;
  /** When true, focus the search field on mount (e.g. from "Search location"). */
  autoFocusSearch?: boolean;
  /** Hide Home/Work/Other naming — parcel pickup/drop only needs coordinates + address. */
  showNamePresets?: boolean;
  /** Optional service key used to draw the branch's published radius. */
  service?: string;
  onConfirm: (location: LeafletPickedLocation) => void;
};

type NamePreset = "Home" | "Work" | "Other";

const FALLBACK = GOOCART_MAIN_STORE_LOCATION;
const SETTLE_MS = 700;
const SEARCH_DEBOUNCE_MS = 500;
/** ~5m — only ignore tiny map jitter; closer pin changes still need a fresh address lookup. */
const COORD_EPS = 0.00005;
/** Keep the previous address visible while coords stay within ~20m during lookup. */
const KEEP_ADDRESS_EPS = 0.0002;
const NAME_PRESETS: NamePreset[] = ["Home", "Work", "Other"];
function sameCoords(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
  eps = COORD_EPS,
) {
  return Math.abs(a.latitude - b.latitude) < eps && Math.abs(a.longitude - b.longitude) < eps;
}

export function LeafletMapPicker({
  initialLocation,
  confirmLabel = "Save location",
  autoFocusSearch = false,
  showNamePresets = true,
  service,
  onConfirm,
}: Props) {
  const insets = useSafeAreaInsets();
  const mapRef = useRef<LeafletMapCanvasHandle>(null);
  const searchInputRef = useRef<TextInput>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchSequence = useRef(0);
  const searchAbort = useRef<AbortController | null>(null);
  const requestSeq = useRef(0);
  const mountedRef = useRef(true);
  const centerRef = useRef(initialLocation ?? FALLBACK);
  const lastGeocodedRef = useRef<{ latitude: number; longitude: number } | null>(null);
  const pickedRef = useRef<LeafletPickedLocation | null>(null);
  /** Ignore bridge moveend until this time — covers programmatic setView. */
  const ignoreMoveEndUntilRef = useRef(0);

  const storeLocation = GOOCART_MAIN_STORE_LOCATION;
  const mapStart = initialLocation ?? storeLocation;
  const initialLatitude = initialLocation?.latitude;
  const initialLongitude = initialLocation?.longitude;
  const [coverage, setCoverage] = useState<{
    latitude: number;
    longitude: number;
    radiusKm: number;
    label: string;
  }>({
    latitude: SERVICE_AREA_CENTER.latitude,
    longitude: SERVICE_AREA_CENTER.longitude,
    radiusKm: SERVICE_AREA_RADIUS_KM,
    label: "Service area",
  });
  const html = useMemo(
    () => buildLeafletHtml(mapStart.latitude, mapStart.longitude, storeLocation, coverage),
    [mapStart.latitude, mapStart.longitude, storeLocation, coverage],
  );
  const isInsideCoverage = useCallback(
    (point: { latitude: number; longitude: number }) =>
      distanceKm({ latitude: coverage.latitude, longitude: coverage.longitude }, point) <= coverage.radiusKm,
    [coverage],
  );
  const outsideCoverageMessage = `This pin is outside ${coverage.label || "the Goocart delivery area"} (${coverage.radiusKm.toFixed(1)} km). Move the pin inside the highlighted circle to continue.`;
  const [picked, setPicked] = useState<LeafletPickedLocation | null>(null);
  const [resolving, setResolving] = useState(true);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [resolvingResult, setResolvingResult] = useState(false);
  // Default to Other — if the user never picks Home/Work, the reverse-geocoded
  // place name is used; a typed name can override it.
  const [namePreset, setNamePreset] = useState<NamePreset>("Other");
  const [customName, setCustomName] = useState("");

  // Branches may publish different delivery radii per service. Resolve that
  // metadata once for the map so the red coverage circle mirrors the backend
  // instead of always showing the generic Jangareddygudem fallback.
  useEffect(() => {
    if (!service) return;
    let cancelled = false;
    const saved = useLocationStore.getState().selected;
    const point = initialLatitude != null && initialLongitude != null
      ? { latitude: initialLatitude, longitude: initialLongitude }
      : (saved?.latitude != null && saved?.longitude != null
      ? { latitude: saved.latitude, longitude: saved.longitude }
      : mapStart);
    if (!point) return;
    void resolveServiceBranch(service, point)
      .then((result) => {
        if (cancelled || !result.branch) return;
        const branch = result.branch;
        const radiusRaw = branch.serviceRadiusKm ?? branch.deliveryRadiusKm ?? branch.radiusKm
          ?? (branch.serviceRadius != null ? Number(branch.serviceRadius) / 1000 : null);
        const radiusKm = Number(radiusRaw);
        const branchLat = Number(branch.latitude ?? branch.location?.latitude);
        const branchLng = Number(branch.longitude ?? branch.location?.longitude);
        setCoverage((current) => ({
          latitude: Number.isFinite(branchLat) ? branchLat : current.latitude,
          longitude: Number.isFinite(branchLng) ? branchLng : current.longitude,
          radiusKm: Number.isFinite(radiusKm) && radiusKm > 0 ? radiusKm : current.radiusKm,
          label: branch.branchName ? `${branch.branchName} service area` : current.label,
        }));
      })
      .catch(() => {
        // The fallback circle remains useful while the user is choosing a pin;
        // the final catalog/checkout request still uses server serviceability.
      });
    return () => { cancelled = true; };
  }, [service, initialLatitude, initialLongitude, mapStart, mapStart.latitude, mapStart.longitude]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      searchSequence.current += 1;
      searchAbort.current?.abort();
      if (settleTimer.current) clearTimeout(settleTimer.current);
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!autoFocusSearch) return;
    const t = setTimeout(() => searchInputRef.current?.focus(), 350);
    return () => clearTimeout(t);
  }, [autoFocusSearch]);

  const sendSetView = useCallback((latitude: number, longitude: number, zoom = 16) => {
    centerRef.current = { latitude, longitude };
    // Cover setView + any residual WebView layout moveend.
    ignoreMoveEndUntilRef.current = Date.now() + 1100;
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
    const insideServiceArea = isInsideCoverage(next);
    const isMainStorePin = sameCoords(next, GOOCART_MAIN_STORE_LOCATION);
    setError(insideServiceArea ? "" : outsideCoverageMessage);
    const geo = await reverseGeocodeDetailedOsm(latitude, longitude);
    if (!mountedRef.current || seq !== requestSeq.current) return;
    setResolving(false);
    lastGeocodedRef.current = next;

    const nextPicked: LeafletPickedLocation = geo
      ? {
          latitude,
          longitude,
          label: isMainStorePin ? GOOCART_MAIN_STORE_LOCATION.name : geo.label,
          address: isMainStorePin ? `${GOOCART_MAIN_STORE_LOCATION.name}, ${geo.address}` : geo.address,
          street: geo.street,
          city: geo.city || geo.town || geo.village || geo.suburb || geo.district || geo.county || "",
          region: geo.state,
          state: geo.state,
          pincode: geo.pincode,
          country: geo.country,
          suburb: geo.suburb || geo.village || geo.town || geo.district || geo.county || "",
          village: geo.village,
          town: geo.town,
          district: geo.district,
          county: geo.county,
        }
      : {
          latitude,
          longitude,
          // Keep exact coordinates in the secondary detail line below. They
          // are useful for dispatch, but should not masquerade as a place name.
          // Never persist a service-area status message as an address. The
          // coordinates remain authoritative for delivery. At the configured
          // store pin, use the store name even if reverse geocoding is down.
          label: isMainStorePin ? GOOCART_MAIN_STORE_LOCATION.name : "Pinned location",
          address: isMainStorePin
            ? `${GOOCART_MAIN_STORE_LOCATION.name}, Jangareddygudem, Andhra Pradesh, India`
            : "Pinned location near Jangareddygudem",
          street: "",
          city: "Jangareddygudem",
          region: "Andhra Pradesh",
          state: "Andhra Pradesh",
          pincode: "",
          country: "India",
          suburb: "",
          village: "",
          town: "",
          district: "",
          county: "",
        };

    if (!geo && insideServiceArea) {
      setError("Couldn't resolve a street address. Search for a nearby landmark or try moving the pin, then save the location.");
    }
    pickedRef.current = nextPicked;
    setPicked(nextPicked);
  }, [isInsideCoverage, outsideCoverageMessage]);

  const scheduleResolve = useCallback(
    (latitude: number, longitude: number, opts?: { forceSpinner?: boolean }) => {
      const next = { latitude, longitude };
      centerRef.current = next;
      if (lastGeocodedRef.current && sameCoords(lastGeocodedRef.current, next)) {
        setResolving(false);
        return;
      }
      const seq = ++requestSeq.current;
      if (settleTimer.current) clearTimeout(settleTimer.current);

      // Only flash "Detecting…" when we have nothing useful, or the pin
      // moved far enough that the old address would be misleading.
      const nearby = pickedRef.current && sameCoords(pickedRef.current, next, KEEP_ADDRESS_EPS);
      if (opts?.forceSpinner || !nearby) {
        setResolving(true);
      }

      settleTimer.current = setTimeout(() => {
        void resolveAt(latitude, longitude, seq);
      }, SETTLE_MS);
    },
    [resolveAt],
  );

  const onSearchChange = (text: string) => {
    setQuery(text);
    setError("");
    setResults([]);
    setSearching(false);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchSequence.current += 1;
    const sequence = searchSequence.current;
    searchAbort.current?.abort();
    searchAbort.current = null;
    if (text.trim().length < 3) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    searchTimer.current = setTimeout(() => {
      const controller = new AbortController();
      searchAbort.current = controller;
      setSearching(true);
      // Photon/OSM returns coordinates and biases results around the map pin.
      void searchPlacesOsm(text, centerRef.current, controller.signal)
        .then((rows) => {
          if (mountedRef.current && sequence === searchSequence.current) setResults(rows);
        })
        .catch(() => {
          if (mountedRef.current && sequence === searchSequence.current && !controller.signal.aborted) {
            setResults([]);
            setError("Place search is unavailable right now. Please try again shortly.");
          }
        })
        .finally(() => {
          if (mountedRef.current && sequence === searchSequence.current) setSearching(false);
        });
    }, SEARCH_DEBOUNCE_MS);
  };

  const pickResult = async (result: PlaceSuggestion) => {
    Keyboard.dismiss();
    searchSequence.current += 1;
    searchAbort.current?.abort();
    searchAbort.current = null;
    if (searchTimer.current) clearTimeout(searchTimer.current);
    setSearching(false);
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
      if (!isInsideCoverage(resolved)) setError(outsideCoverageMessage);
      // Force geocode even if nearby — search is an intentional new pin.
      lastGeocodedRef.current = null;
      sendSetView(resolved.latitude, resolved.longitude, 17);
      scheduleResolve(resolved.latitude, resolved.longitude, { forceSpinner: true });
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
    // Ignore the map's own initial moveend — mount already schedules resolve.
    ignoreMoveEndUntilRef.current = Date.now() + 1200;
    scheduleResolve(start.latitude, start.longitude, { forceSpinner: true });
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
          if (Date.now() < ignoreMoveEndUntilRef.current) return;
          const raw = { latitude: msg.latitude!, longitude: msg.longitude! };
          if (!isInsideCoverage(raw)) {
            setError(outsideCoverageMessage);
            scheduleResolve(raw.latitude, raw.longitude);
            return;
          }
          setError("");
          scheduleResolve(raw.latitude, raw.longitude);
        }
      } catch {
        // Ignore malformed bridge messages.
      }
    },
    [isInsideCoverage, outsideCoverageMessage, scheduleResolve],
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
      const raw = { latitude: fix.latitude, longitude: fix.longitude };
      if (!isInsideCoverage(raw)) setError(outsideCoverageMessage);
      lastGeocodedRef.current = null;
      sendSetView(raw.latitude, raw.longitude);
      scheduleResolve(raw.latitude, raw.longitude, { forceSpinner: true });
    } finally {
      if (mountedRef.current) setLocating(false);
    }
  };

  const resolvedLabel = useMemo(() => {
    if (!showNamePresets) return picked?.address || "Selected location";
    if (namePreset === "Home" || namePreset === "Work") return namePreset;
    // Preserve the actual reverse-geocoded place name for the default Other
    // label. A custom name still takes precedence when the user enters one.
    const placeName = picked?.label?.trim();
    return customName.trim() || (placeName && placeName !== "Selected location" ? placeName : "Other");
  }, [showNamePresets, picked?.address, picked?.label, namePreset, customName]);

  const canConfirm = useMemo(() => {
    if (!picked || resolving || locating || resolvingResult) return false;
    // Keep the saved location and every order flow consistent with the
    // branch's published radius. The backend remains authoritative at
    // checkout, but the picker should not invite an impossible pin.
    return isInsideCoverage(picked);
  }, [picked, resolving, locating, resolvingResult, isInsideCoverage]);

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
              ref={searchInputRef}
              style={styles.searchInput}
              value={query}
              onChangeText={onSearchChange}
              onSubmitEditing={() => {
                const searchTerm = query.trim();
                if (searchTerm.length < 3) return;
                if (searchTimer.current) clearTimeout(searchTimer.current);
                searchAbort.current?.abort();
                const sequence = ++searchSequence.current;
                const controller = new AbortController();
                searchAbort.current = controller;
                setError("");
                setResults([]);
                setSearching(true);
                void searchPlacesOsm(searchTerm, centerRef.current, controller.signal)
                  .then((rows) => {
                    if (mountedRef.current && sequence === searchSequence.current) setResults(rows);
                  })
                  .catch(() => {
                    if (mountedRef.current && sequence === searchSequence.current && !controller.signal.aborted) {
                      setError("Place search is unavailable right now. Please try again shortly.");
                    }
                  })
                  .finally(() => {
                    if (mountedRef.current && sequence === searchSequence.current) setSearching(false);
                  });
              }}
              placeholder="Search area, landmark or address"
              placeholderTextColor={colors.muted}
              autoCorrect={false}
              returnKeyType="search"
              autoFocus={autoFocusSearch}
            />
            {query.length > 0 ? (
              <Pressable
                onPress={() => {
                  setQuery("");
                  setResults([]);
                  setSearching(false);
                  searchSequence.current += 1;
                  searchAbort.current?.abort();
                  searchAbort.current = null;
                  if (searchTimer.current) clearTimeout(searchTimer.current);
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
            <View style={styles.resultsWrap}>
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
              <Text style={styles.attribution}>Place search: OpenStreetMap data via Photon</Text>
            </View>
          ) : null}
          {query.trim().length >= 3 && !searching && !resolvingResult && !error && results.length === 0 ? (
            <View style={styles.noResults}>
              <Text style={styles.noResultsText}>No places found nearby. Try a landmark or a different spelling.</Text>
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

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        <View style={styles.addressRow}>
          <Icon name="location" size={16} color={colors.primary} />
          <View style={{ flex: 1, gap: 2, minHeight: 40 }}>
            <Text style={styles.addressText} numberOfLines={3}>
              {picked?.address || (resolving ? "Detecting this location…" : "Pan the map, search, or tap live location")}
            </Text>
            <Text style={[styles.coordsText, !picked && !resolving && styles.coordsHidden]} numberOfLines={1}>
              {resolving && !picked
                ? " "
                : resolving
                  ? "Updating address…"
                  : picked
                    ? formatReadableAddress(
                        [picked.city, picked.state, picked.pincode ? `PIN ${picked.pincode}` : ""],
                        "Location pin set",
                      )
                    : " "}
            </Text>
          </View>
        </View>

        {showNamePresets ? (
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
                placeholder="Optional custom name — defaults to the place name"
                placeholderTextColor={colors.muted}
                autoCorrect={false}
                maxLength={40}
              />
            ) : null}
          </View>
        ) : null}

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
    elevation: 20,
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
    elevation: 8,
  },
  resultsWrap: { gap: 4 },
  noResults: { marginTop: spacing.xs, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, elevation: 2 },
  noResultsText: { ...typography.caption, color: colors.muted },
  attribution: { ...typography.caption, fontSize: 9, color: colors.muted, textAlign: "right", paddingHorizontal: spacing.xs },
  resultRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  resultText: { ...typography.body, flex: 1 },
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
  coordsHidden: { opacity: 0 },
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
