import { Banner } from "@/types";

export type FoodGiftStatus = {
  rewardLabel: string | null;
  nextRewardLabel: string | null;
  amountToNextReward: number;
};

function parseTiers(label: string | undefined): { minimumOrder: number; bottleSizeMl: number }[] {
  if (!label) return [];
  const tiers: { minimumOrder: number; bottleSizeMl: number }[] = [];
  const pattern = /(\d+(?:\.\d+)?)\s*\+\s*:\s*(\d+(?:\.\d+)?)\s*(ml|l)\s+free/gi;
  for (const match of label.matchAll(pattern)) {
    const minimumOrder = Number(match[1]);
    const amount = Number(match[2]);
    const bottleSizeMl = match[3].toLowerCase() === "l" ? amount * 1000 : amount;
    if (minimumOrder > 0 && bottleSizeMl > 0) tiers.push({ minimumOrder, bottleSizeMl });
  }
  return tiers.sort((a, b) => a.minimumOrder - b.minimumOrder);
}

function giftLabel(tier: { bottleSizeMl: number }): string {
  const size = tier.bottleSizeMl >= 1000 ? `${tier.bottleSizeMl / 1000} L` : `${tier.bottleSizeMl} ml`;
  return `Free ${size} drink`;
}

/** Mirrors the active FOOD_GIFT_TIERS eligibility used by the order API. */
export function resolveFoodGift(banners: Banner[], restaurantId: string | null, itemTotal: number): FoodGiftStatus | null {
  if (!restaurantId) return null;
  const banner = banners.find((item) => item.dealType === "FOOD_GIFT_TIERS");
  if (!banner || !banner.giftRestaurantIds?.includes(restaurantId)) return null;

  const tiers = parseTiers(banner.dealLabel);
  if (!tiers.length) return null;

  const eligible = tiers.filter((tier) => itemTotal >= tier.minimumOrder);
  const reward = eligible[eligible.length - 1] ?? null;
  const next = tiers.find((tier) => itemTotal < tier.minimumOrder) ?? null;
  return {
    rewardLabel: reward ? giftLabel(reward) : null,
    nextRewardLabel: next ? giftLabel(next) : null,
    amountToNextReward: next ? Math.max(0, Math.ceil(next.minimumOrder - itemTotal)) : 0,
  };
}
