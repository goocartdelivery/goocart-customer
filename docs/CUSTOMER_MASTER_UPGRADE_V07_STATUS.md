# GooCart Customer App — Master Upgrade V07 Status

Updated: 2026-12-27

This is the implementation status for the V07 checkpoint set. A checkpoint is
marked **complete** only when the customer code and a repeatable validation
check exist. Device-only behavior and production services are not claimed as
verified from a static workspace build.

## Completed in the customer repository

- Location-scoped catalog requests carry the selected latitude, longitude,
  pincode and branch/serviceability context; location changes invalidate stale
  catalog results.
- Home has the five-tab navigation with the elevated Fresh365 centre control;
  Offers remains available through its route, home content and campaign links.
- Fresh365 enrollment uses a persistent idempotency key, backend quotes and
  backend payment verification. Active, paused and pending memberships open to
  their existing membership route; expired/cancelled memberships now remain in
  discovery with an explicit renew/review action.
- Razorpay is invoked with the backend-created public key/order only. Secret
  keys are not present in customer source. Payment method marks are rendered by
  the app without pretending a payment succeeded.
- Smart Storage has a native SQLite implementation and a browser AsyncStorage
  implementation, so web export no longer requires the native SQLite WASM file.
- A global error boundary, privacy-safe opt-in client telemetry, remote-image
  failure diagnostics, notification inbox/preferences, support entry screen,
  and profile routes are present.
- Duplicate Android permission declarations were removed. Native Google Maps
  key validation can be made strict with
  `GOOCART_REQUIRE_GOOGLE_MAPS_API_KEY=true`; Leaflet remains the supported
  fallback when that flag is not set.

## Checks run

| Check | Result |
|---|---|
| `npm run test:contracts` | PASS — 8 customer wiring checks |
| `npx tsc --noEmit -p tsconfig.json` | PASS |
| `npm run lint` | PASS |
| `git diff --check` | PASS (only normal CRLF notices) |
| `npx expo export --platform web` | PASS — 51 static routes |
| Android release configuration verification | PASS (`com.goocart.customers`, production API URL) |
| `npx expo config --type public` | PASS |

## Not honestly verifiable from this workspace

- Real Android/iOS GPS accuracy, permission denial/recovery, safe-area and
  keyboard layout, push delivery in foreground/background/killed states, and
  Razorpay UPI/card cancellation or app-killed recovery require a physical
  device and real provider accounts.
- Production API reachability and campaign delivery require the deployed
  backend. The customer app already registers Expo tokens, but the backend
  campaign audience-scope fix must be deployed and a new campaign must be sent;
  old zero-audience campaigns cannot be retroactively delivered.
- A fresh signed APK/AAB cannot be claimed from local verification alone. The
  existing EAS artifacts in `artifacts/` were built before the latest V07
  changes; rebuild from the current commit before release and record hashes.

## Remaining production work

1. Run the physical-device matrix for auth, location/branch changes, all five
   services, checkout, Razorpay, Fresh365 status transitions, notifications and
   offline recovery.
2. Deploy and verify the backend notification audience fix with one new test
   campaign.
3. Run a current signed EAS APK/AAB build and attach the hashes to the release
   report.
4. Add a network-state indicator and enforce the Smart Storage Wi-Fi-only
   preference when a network-information dependency is approved for the app.

## Space cleanup

Use `powershell -ExecutionPolicy Bypass -File .\scripts\clean-generated-space.ps1`
to remove only the temporary build/export caches created by this project. It
does not remove source code, assets, reports, `node_modules`, Android outputs,
or customer data.

