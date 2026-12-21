import { useEffect, useMemo } from "react";
import { resolveFoodGift } from "@/services/FoodGiftService";
import { useCatalogStore } from "@/store/useCatalogStore";

/** Loads the server-managed FOOD banners and previews a qualifying drink gift. */
export function useFoodGiftReward(restaurantId: string | null, itemTotal: number) {
  const banners = useCatalogStore((state) => state.banners);
  const bannersService = useCatalogStore((state) => state.bannersService);
  const loadBanners = useCatalogStore((state) => state.loadBanners);

  useEffect(() => {
    if (bannersService !== "FOOD") void loadBanners("FOOD");
  }, [bannersService, loadBanners]);

  return useMemo(
    () => bannersService === "FOOD" ? resolveFoodGift(banners, restaurantId, itemTotal) : null,
    [banners, bannersService, itemTotal, restaurantId],
  );
}
