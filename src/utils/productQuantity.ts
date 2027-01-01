/** Whether a catalog item needs the quantity/variant picker before adding. */
export function hasCustomerQuantityChoices(product: { service?: string | null; unit?: string | null; variants?: unknown[] | null }): boolean {
  const service = String(product.service ?? "").trim().toUpperCase();
  if (service === "VEGETABLES") return true;
  if (Array.isArray(product.variants) && product.variants.length > 0) return true;
  return /kg\b|kilogram|liter|litre|\bl\b/i.test(String(product.unit ?? ""));
}
