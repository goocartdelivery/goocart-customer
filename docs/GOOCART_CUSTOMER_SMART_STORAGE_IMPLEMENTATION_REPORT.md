# GooCart Customer Smart Storage Implementation

## Implemented in this build

- Added an application-private Expo SQLite database (`goocart-smart-storage.db`).
- Added cache records for restaurants, restaurant menus, store products, store categories, banners, published homepage configuration and Fresh365 plans.
- Cache keys include latitude, longitude, pincode and service, so changing locations cannot reuse another branch's catalog.
- Live API data remains authoritative. A successful response replaces the cached record; a network failure falls back only to a matching cached scope.
- Added seven-day cache expiry and least-recently-used eviction against Lite (50 MB), Standard (100 MB) and Enhanced (250 MB) budgets.
- Added Profile → Smart Storage settings with enable/disable, cache mode, Wi-Fi preference, usage display, sync and clear controls.
- Image memory/disk cache can be cleared separately through the settings screen.
- Authentication remains in SecureStore; carts, favorites, ratings and recent searches remain user-scoped local data.
- Checkout, payment, stock, price and serviceability validation remain server-authoritative.

## Validation

- TypeScript: passed.
- ESLint for changed storage/catalog/settings files: passed.
- Android APK: built successfully with EAS build `2d6836ea-9ef7-42b3-921b-433adbe9f505`.

## Not claimed as complete

The Backend does not currently expose a synchronization manifest/delta contract in this Customer repository, so cursor-based delta sync, server-side deletion tombstones, OS background sync and automated offline device scenarios remain pending. The app safely uses cache-first reads and live refresh without inventing those APIs.
