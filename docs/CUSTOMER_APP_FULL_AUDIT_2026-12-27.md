# GooCart Customer App — Full Audit

Audit date: 2026-12-27 09:43 IST  
Scope: Expo/React Native customer application in this repository.

## Executive result

The native codebase is type-safe and lint-clean, and the main location-scoped catalog, cart, Razorpay, Fresh365, and push-notification paths are present. It is not release-ready for a complete cross-platform claim yet.

The static web blocker has been resolved with a platform-specific AsyncStorage
adapter. The customer app now has a contract smoke-test script, but native
payment, GPS, notification permission/delivery, branch changes, and safe-area
behavior still require a physical-device pass.

The previously observed promotional-notification audience problem was a Backend bug. The customer app already contains token registration/retry/deep-link handling; the Backend audience-scope fix still has to be deployed before a new campaign can reach customers.

## Verification performed

| Check | Result | Notes |
|---|---|---|
| `npx tsc --noEmit -p tsconfig.json` | PASS | No TypeScript errors. |
| `npm run lint` | PASS | Expo ESLint completed without reported errors. |
| `npx expo config --type public` | PASS | Expo config resolves and the EAS project is linked. |
| `npx expo install --check` | PASS (offline map) | Expo's local bundled-module map reports dependencies up to date; the online versions endpoint was unavailable in this environment. |
| `npx expo export --platform web` | PASS | Web uses `SmartStorageService.web.ts`; 51 static routes exported. |
| `npm run test:contracts` | PASS | Eight repeatable customer wiring checks cover navigation, Fresh365 idempotency, web storage, error boundary, notifications, location scoping and secret hygiene. |
| Production API health | UNVERIFIED | DNS/network from this audit environment could not resolve `api.goocartindia.com`; no production writes were made. |
| Current native release artifact | STALE/UNVERIFIED | Existing APK/AAB files are present, but the working tree contains later changes; a fresh release build is required. |

## Flow audit

### Authentication and session

Implemented:

- MSG91 OTP login and registration.
- Session hydration before API requests.
- User-scoped cart, store cart, favorites, ratings, and address cleanup on logout.
- Token clearing and push-token unregister on logout.

Needs upgrade/testing:

- Test OTP expiry, resend throttling, app-killed OTP recovery, account switching, and backend 401 recovery on Android and iOS.
- Add a visible, user-facing session-expired recovery path instead of relying on individual API errors.
- Confirm the MSG91 widget token is intended for public client use and restricted by provider policy; `EXPO_PUBLIC_*` values are bundled into the app.

### Location, branch, and serviceability

Implemented:

- Saved map coordinates are normalized and included in catalog/service requests.
- Serviceability resolves a branch and attaches branch/serviceability headers.
- Location changes invalidate catalog and product caches.
- GPS permission, permanently denied, disabled services, timeout, and unavailable states have separate handling.
- Checkout and Fresh365 flows require coordinates and revalidate through the Backend.

Needs upgrade/testing:

- Physical-device test of high-accuracy GPS, reverse-geocoded street/house detail, map pin movement, permission denial, and moving from a covered to an uncovered branch.
- Confirm every service endpoint rejects stale branch context after a location change.
- Android location/internet permission entries are now deduplicated in `app.json`.
- Do not rely on the client-side 3 km service-area helper as authoritative; it should only be a presentation hint while Backend serviceability remains the source of truth.
- The `withGoogleMapsValidation` plugin currently computes the key but does not fail or report when a native Android key is missing; make that validation explicit or document Leaflet as the only supported native fallback.

### Home, catalog, images, banners, and search

Implemented:

- Home service rail, banners, products, restaurant feed, menu feed, offers, and category sections.
- Restaurant/product/banner image normalization and branded fallbacks.
- Location-scoped in-memory and persistent catalog caching.
- Pull-to-refresh bypasses short-lived catalog cache.

Needs upgrade/testing:

- Verify all service catalog responses against current production schemas, especially legacy image fields and stock/availability fields.
- Add an image telemetry/error counter so broken admin URLs can be diagnosed instead of silently becoming initials.
- Test empty branch, no-image, no-products, slow network, and stale-cache states on each service.
- Add pagination or incremental loading for large restaurant/menu/product lists; the current audit found no automated performance budget.

### Cart and checkout

Implemented:

- Separate food and store carts.
- Address selection with coordinates.
- Server-side revalidation of catalog/vendor/stock before store order creation.
- Razorpay order creation, native checkout, signature handoff, payment-status validation, and idempotent food/store checkout keys.
- COD path and prescription acknowledgement for medicine.

Needs upgrade/testing:

- Run real payment tests for UPI, card, net banking, wallet, cancellation, app background/return, provider failure, duplicate tap, and network loss after payment.
- Confirm the Backend webhook/reconciliation path handles a payment completed while the app is killed; the app alone cannot guarantee this.
- Make the service-cart revalidation fail closed when a catalog refresh fails; currently unavailable catalog calls can be skipped and the Backend must be the final guard.
- Add a dedicated payment-recovery screen showing pending verification rather than only a generic error.

### Fresh365

Implemented:

- Status-driven landing/dashboard routing.
- Backend eligibility, plan, quote, subscription, payment-order, confirmation, calendar, products, selections, skip, members, slots, tracking, OTP, ledger, and payment-history calls.
- Native Razorpay handoff without bundling the Razorpay secret.
- Active/paused dashboard and pending-payment recovery states.

Critical upgrade:

- Fresh365 enrollment now persists one idempotency key for the full enrollment attempt and clears it only after a terminal result.
- The landing screen routes `EXPIRED` and `CANCELLED` subscriptions into the same membership route instead of an explicit renewal/cancelled-state journey. Add status-specific renewal and closed-membership actions, and prevent a plan deep link from starting a second enrollment while a `PENDING_PAYMENT` subscription exists.

Needs upgrade/testing:

- Test every status: no subscription, pending payment, active, paused, expired, cancelled, and ineligible address.
- Test payment cancellation, app kill during Razorpay, resume payment, duplicate taps, changed address, changed branch, and expired quote.
- Verify server responses for family members, delivery slots, ledger, history, and tracking; the UI currently treats several endpoint failures as empty data to keep the screen usable, which can hide contract regressions.

### Orders, tracking, support, and notifications

Implemented:

- Food/store/ride/parcel activity lists, order detail, tracking routes, reorder, ratings, and notification deep-link routing.
- Expo token registration with permission request, Android channels, backend retry, foreground re-registration, and logout unregister.

Needs upgrade/testing:

- Admin currently reports active device tokens but old campaigns showed audience `0`; deploy the Backend audience-scope fix and send a new campaign. Existing `0`-audience campaigns will not retroactively deliver.
- An in-app notification inbox and notification preference screen are now linked from Profile.
- Verify Android 13+ notification permission, channel visibility, foreground banner, background tap, killed-app tap, and Expo ticket/error handling on a physical device.
- A global error boundary and privacy-safe opt-in client telemetry are now mounted. A production telemetry endpoint remains optional.

### Profile and account completeness

Profile no longer exposes fake “coming in a later build phase” rows. Offers,
Notifications and Help & Support link to real customer routes; Payments and
Wallet are not shown because no supported customer backend contract was
available for them.

### Smart Storage / offline behavior

Implemented:

- SQLite catalog cache with TTL, size budgets, LRU-style eviction, image-cache clearing, and user-facing storage controls.
- Checkout intentionally revalidates server data rather than trusting cached catalog state.

Needs upgrade/testing:

- Web now uses `SmartStorageService.web.ts`, backed by AsyncStorage, and the static web export passes.
- The `wifiOnly` preference is persisted and displayed but is not enforced by download/cache code.
- Add offline/online transition handling, explicit stale-data labeling, cache corruption recovery tests, and migration tests for schema changes.

## Release-readiness priorities

### P0 — must fix before release

- Deploy the Backend promotional-campaign audience fix and verify one new campaign with non-zero audience and Expo acceptance.
- Produce fresh APK/AAB artifacts from the current working tree and record hashes/version codes.

### P1 — required for a production-grade customer flow

- Expand the contract smoke tests into unit/integration tests and run the device matrix for auth, location, branch changes, catalog, checkout, Razorpay, Fresh365, push, and offline recovery.
- Add a production telemetry endpoint and network-state UI.
- Validate every remote media URL in a device build; client-side failure diagnostics are now present.

### P2 — quality and performance improvements

- Add catalog pagination/virtualization and performance measurements for large menus.
- Enforce the Smart Storage Wi-Fi preference.
- Enforce the Smart Storage Wi-Fi preference and keep the explicit map-key validation flag documented.
- Add accessibility/contrast/screen-reader checks across the five bottom tabs and checkout controls.

## Recommended end-to-end test matrix

1. Guest launch → choose map address → verify street text and coordinates.
2. Sign in with OTP → relaunch → verify session and user-scoped storage.
3. Switch Food/Grocery/Vegetables/Mart/Medicine/Meat → verify branch-scoped data and images.
4. Move address across branch boundary → verify service-unavailable state and cache invalidation.
5. Add food item → apply coupon → Razorpay success/cancel/retry → order confirmation.
6. Add store item/combo → stock/vendor revalidation → COD and Razorpay paths.
7. Fresh365 plan → household → address → quote → payment → active dashboard → selection/skip/slot.
8. Push permission → foreground/background/killed-app campaign tap → order-status deep link.
9. Offline launch → stale catalog view → reconnect and refresh → checkout blocked until live validation.
10. Android back, keyboard, safe area, cart strip, and accessibility checks on small and large screens.

