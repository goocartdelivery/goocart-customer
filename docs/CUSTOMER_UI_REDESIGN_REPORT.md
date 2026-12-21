# Customer UI/UX redesign report

## Changes in this pass

- Added a dedicated **Offers** bottom tab while preserving the requested Home, Search, Offers, Orders and Profile order. Cart and Categories remain reachable through existing links/strips but are hidden from the five-tab bar.
- Added a reusable promotional offer card with image/fallback, value, code, minimum order, eligible target names, expiry, first-order label, minimum-spend hint and action.
- Added a branch/service-aware homepage section renderer that renders published BANNERS, PRODUCTS, RESTAURANTS and INFO in configured order. Section visibility, service, time window, IDs and product/restaurant layout are honored where supported.
- Ride/Parcel offers now show the selected code on the quote screen and use the server’s calculated discount/fare.
- Kept existing shared theme, safe-area layout, loading/empty states, product cards, banners, cart strips, order progress and legacy banner combo behavior.

## Source references

`app/(tabs)/_layout.tsx`, `app/(tabs)/offers.tsx`, `src/components/offers/OfferCard.tsx`, `src/components/home/PublishedHomepageSections.tsx`, `src/services/HomepageService.ts`, `app/(tabs)/home.tsx`, `app/service/[type].tsx`, `src/services/ServiceOrderService.ts`.

## Status

The redesign is partial. The Admin’s current homepage API publishes four section kinds. Full dynamic category grids, featured vendors, additional offers/feed types, all-screen redesign and every visual spacing/overlap check remain outstanding. Expo web served HTTP 200, but a visual inspection and screenshot were unavailable; Android SDK/ADB and the browser automation session could not start. Do not treat this as a release UI sign-off.

## Third-pass update

No additional visual redesign was verified in this pass. Existing UI checkpoints remain partial. Native screen captures, small-screen layout checks, keyboard/safe-area behavior and accessibility review still require a runnable device.

## Fourth-pass update

Fourth pass made no visual redesign claim. The Firebase build blocker and unavailable device prevent genuine screen captures, size checks, tap checks and accessibility review. Existing premium UI gaps remain open.
