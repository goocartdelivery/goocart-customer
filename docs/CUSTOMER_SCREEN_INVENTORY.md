# GooCart Customer screen inventory

Snapshot: 2026-12-20. Routes below were found under `app/`. Existence is verified by source inspection; visual behavior was not verified on a device.

| Route / screen | Main purpose | State |
|---|---|---|
| `app/index.tsx` | startup/auth routing | Existing; runtime unverified |
| `app/login.tsx`, `app/otp-verify.tsx`, `app/complete-profile.tsx` | sign in, OTP, profile | Existing; SMS/autofill device behavior unverified |
| `app/location.tsx`, `app/choose-location.tsx`, `app/location-picker.tsx`, `app/address-picker.tsx` | choose, map, GPS and saved location | Existing; location accuracy/device behavior unverified |
| `app/(tabs)/home.tsx` | service home and dynamic homepage | Updated to load branch/service-scoped published configuration with safe existing-feed fallback |
| `app/(tabs)/search.tsx` | search and discovery | Existing; unified search requirements only partially covered |
| `app/(tabs)/offers.tsx` | service-filtered offers | Added branch-scoped offer cards; Food/Store routes to cart, Ride/Parcel routes to quote with coupon code |
| `app/(tabs)/activity.tsx` | orders, rides and parcel history | Existing; all service histories not device tested |
| `app/(tabs)/account.tsx` | customer account | Existing; account checklist incomplete/unverified |
| `app/(tabs)/cart.tsx` | food cart, coupon, reward and bill | Existing; mobile actions unverified |
| `app/(tabs)/categories.tsx` | category browse | Existing; dynamic categories are not fully powered by homepage configuration |
| `app/food/index.tsx` | restaurant discovery | Existing |
| `app/food/restaurant/[id].tsx` | menu, dish and customization | Existing; end-to-end not tested |
| `app/vegetable-combos/index.tsx`, `[id].tsx` | Pick-N offers and detail | Existing and wired to server schedule/stock/price validation |
| `app/service/[type].tsx` | Grocery/Vegetables/Mart/Medicine/Meat catalog and Bike Taxi/Parcel quote/booking | Existing; Ride/Parcel offers now apply to quote and order payload |
| `app/checkout/index.tsx`, `address.tsx`, `store.tsx`, `payment.tsx` | checkout and payment | Existing; payment must use a native development build for provider verification |
| `app/orders/[id]/index.tsx`, `tracking.tsx`, `confirmation.tsx` | order detail, live tracking and confirmation | Existing; sockets/GPS not device tested |
| `app/service-orders/[id].tsx` | Ride/Parcel details and tracking | Existing; device unverified |
| `app/banner/[id].tsx` | banner deep link/offer details | Existing |
| `app/rating/[orderId].tsx` | order rating | Existing |
| `app/favorites.tsx` | saved items/vendors | Existing |
| `app/support/[orderId].tsx` | order support | Existing; attachments/ticket workflows not fully verified |

## Bottom navigation

`app/(tabs)/_layout.tsx` shows Home, Search, Offers, Orders and Profile. Cart remains reachable through cart strips and checkout links; `cart` and `categories` are intentionally hidden from the five-tab bar. Actual tap navigation on Android/iOS is not verified.

## Reusable UI sources

`src/components/home/PublishedHomepageSections.tsx`, `HomeBannerCarousel.tsx`, `ProductSection.tsx`, `src/components/offers/OfferCard.tsx`, `src/components/RestaurantCard.tsx`, `src/orders/ActiveOrderBar.tsx`, `src/components/EmptyState.tsx`, `src/components/SkeletonBlock.tsx`, and the shared theme in `src/theme/`.

## Third-pass update

No screen was newly redesigned or device-tested in this pass. The branch context change is in the shared service layer; the existing Home, Search, Offers, Orders, Profile, checkout and service screens retain their documented state.

## Fourth-pass update

No screen was device-tested or newly redesigned in this pass. Source-level serviceability recovery is shared by service-scoped requests. Existing routes remain in place.
