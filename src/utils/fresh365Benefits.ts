/** Presentation helpers for the published Fresh365 benefit rules. */
export function isNonVegetarianPlan(plan: { benefits?: { dietary?: unknown } } | null | undefined): boolean {
  const dietary = String(plan?.benefits?.dietary ?? "").toLowerCase();
  return /non.?veg|chicken|egg|meat/.test(dietary);
}

export function dietaryLabel(plan: { benefits?: { dietary?: unknown } } | null | undefined): string {
  return isNonVegetarianPlan(plan) ? "Non-vegetarian combo" : "Vegetarian plan";
}

/**
 * Customer-facing daily vegetable quantities for the currently published
 * household packages. The backend remains authoritative when it publishes a
 * value for other package types; the four published packages use the
 * quantities agreed for the Fresh365 offer.
 */
export function dailyVegetableGrams(plan: { package?: unknown; benefits?: { entitlements?: { mainVegetable?: { grams?: unknown } } } } | null | undefined): number {
  const packageName = String(plan?.package ?? "").trim().toUpperCase();
  if (packageName === "DUO") return 400;
  if (packageName === "FAMILY") return 600;
  if (packageName === "PLUS") return 800;
  if (packageName === "GRAND") return 1000;
  const published = Number(plan?.benefits?.entitlements?.mainVegetable?.grams);
  return Number.isFinite(published) && published > 0 ? published : 0;
}

export function weightText(grams: number): string {
  const value = Number(grams);
  if (!Number.isFinite(value) || value <= 0) return "—";
  return value >= 1000 && value % 1000 === 0 ? `${value / 1000} kg` : `${value} g`;
}

type PackagePlan = { package?: unknown } | null | undefined;

const fixedVegetableQuantities: Record<string, { tomatoGrams: number; mirchiGrams: number }> = {
  DUO: { tomatoGrams: 150, mirchiGrams: 50 },
  FAMILY: { tomatoGrams: 250, mirchiGrams: 100 },
  PLUS: { tomatoGrams: 350, mirchiGrams: 150 },
  GRAND: { tomatoGrams: 450, mirchiGrams: 200 },
};

export function fixedVegetableQuantitiesFor(plan: PackagePlan) {
  const packageName = String(plan?.package ?? "").trim().toUpperCase();
  return fixedVegetableQuantities[packageName] ?? { tomatoGrams: 0, mirchiGrams: 0 };
}

export function fixedVegetableText(plan: PackagePlan): string {
  const { tomatoGrams, mirchiGrams } = fixedVegetableQuantitiesFor(plan);
  if (!tomatoGrams && !mirchiGrams) return "Fixed vegetables are confirmed by your branch";
  return `Tomato ${tomatoGrams} g · Mirchi ${mirchiGrams} g fixed`;
}

export function weeklyEggText(memberLimit: number): string {
  const count = Math.max(0, Math.round(Number(memberLimit) || 0));
  return `${count} free egg${count === 1 ? "" : "s"} weekly · 1 per person`;
}

export function weeklyChickenText(memberLimit: number): string {
  const kilograms = Math.max(0, (Number(memberLimit) || 0) / 4);
  const quantity = kilograms === 0.5 ? "½" : kilograms === 1.5 ? "1½" : Number.isInteger(kilograms) ? `${kilograms}` : `${kilograms}`;
  return `${quantity} kg chicken every Sunday`;
}
