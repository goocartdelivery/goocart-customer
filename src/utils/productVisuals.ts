const PRODUCT_EMOJI_RULES: [RegExp, string][] = [
  [/tomato/, "🍅"],
  [/onion/, "🧅"],
  [/spinach|palak|lettuce|leafy|coriander|methi/, "🥬"],
  [/potato/, "🥔"],
  [/carrot/, "🥕"],
  [/mango/, "🥭"],
  [/milk|curd|paneer|cheese|dairy/, "🥛"],
  [/atta|flour|wheat|maida/, "🌾"],
  [/salt|spice|masala|turmeric/, "🧂"],
  [/apple|orange|banana|grape|fruit|papaya/, "🍎"],
  [/water|juice|drink|cola|beverage/, "🥤"],
  [/ice cream|kulfi|frozen dessert/, "🍨"],
  [/chocolate|cocoa/, "🍫"],
  [/bread|bun|bakery|rusk/, "🍞"],
  [/biryani|rice|pulao/, "🍛"],
  [/chicken|meat|mutton|fish/, "🍗"],
  [/soap|detergent|clean|dishwash/, "🧼"],
  [/shampoo|lotion|cream|personal care/, "🧴"],
  [/stationery|pen|pencil|notebook/, "✏️"],
  [/medicine|tablet|capsule|pharmacy/, "💊"],
  [/bandage|first aid|antiseptic/, "🩹"],
];

/** A friendly image placeholder for catalog items that do not have a photo. */
export function productFallbackEmoji(label: string, category?: string | null): string {
  const normalized = label.toLowerCase();
  const match = PRODUCT_EMOJI_RULES.find(([pattern]) => pattern.test(normalized));
  if (match) return match[1];

  switch ((category ?? "").toLowerCase()) {
    case "food": return "🍽️";
    case "vegetables": return "🥕";
    case "grocery": return "🛒";
    case "mart": return "🛍️";
    case "medicine": return "💊";
    default: return "📦";
  }
}
