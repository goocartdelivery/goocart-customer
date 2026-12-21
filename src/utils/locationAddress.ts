const COORDINATE_PAIR = /^\s*(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})\s*$/;

export function isCoordinatePair(value: string | null | undefined): boolean {
  if (!value) return false;
  const match = COORDINATE_PAIR.exec(value);
  if (!match) return false;
  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
}

export function formatReadableAddress(
  parts: (string | null | undefined)[],
  fallback = "",
): string {
  const seen = new Set<string>();
  const formatted = parts
    // Saved server addresses sometimes arrive as one comma-joined line with
    // the same locality repeated several times. Flatten first so duplicates
    // are removed just like separately supplied address fields.
    .flatMap((part) => (part?.split(",") ?? []).map((piece) => piece.trim()))
    .filter((part) => {
      const key = part
        .normalize("NFKC")
        .toLocaleLowerCase()
        .replace(/[.,;:]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (!key || isCoordinatePair(part)) return false;

      // Treat a locality and the same name followed by its administrative
      // suffix (for example, "Jangareddygudem" / "Jangareddygudem Mandal")
      // as one address component.
      const localityKey = key.replace(/\s+(mandal|district|county|municipality)$/i, "");
      if (seen.has(key) || seen.has(localityKey)) return false;
      seen.add(key);
      seen.add(localityKey);
      return true;
    })
    .join(", ");

  return formatted || (isCoordinatePair(fallback) ? "" : fallback.trim());
}

const GENERIC_LOCATION_LABELS = new Set([
  "",
  "other",
  "current location",
  "selected location",
  "selected place",
  "selected place in jangareddygudem service area",
]);

/** Prefer a place/address name when a saved label is only a generic preset. */
export function getReadableLocationName(
  label: string | null | undefined,
  address: string | null | undefined,
  city?: string | null,
): string {
  const cleanLabel = label?.trim() ?? "";
  if (cleanLabel && !GENERIC_LOCATION_LABELS.has(cleanLabel.toLocaleLowerCase()) && !isCoordinatePair(cleanLabel)) {
    return cleanLabel;
  }

  const addressName = formatReadableAddress([address]).split(",")[0]?.trim();
  if (addressName) return addressName;
  if (city?.trim() && !GENERIC_LOCATION_LABELS.has(city.trim().toLocaleLowerCase())) return city.trim();
  return "Selected location";
}
