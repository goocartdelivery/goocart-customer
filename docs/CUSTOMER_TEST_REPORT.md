# Customer and backend test report

Status snapshot: 2026-12-20

## Automated results

| Check | Result | Details |
| --- | --- | --- |
| Customer TypeScript | Passed | `npx tsc --noEmit --incremental false` completed without errors. |
| Customer lint | Passed | `npx eslint .`: 0 errors and 0 warnings. |
| Backend build | Passed | `npm run build`. |
| Backend delivery race regression | Passed | `node --test test/delivery-race.test.mjs`: 1/1. |
| Backend full automated suite | Passed | `npm test`: 73 tests, 73 passed, 0 failed after the homepage default-layout regression was fixed. |
| Backend QA stack smoke | Passed | Isolated loopback QA stack `/health/ready` returned HTTP 200. Its synthetic in-memory test data was discarded when stopped. |
| Final Expo dev server reachability | Passed for web entry | Expo served `http://127.0.0.1:8081/` with HTTP 200 (50,146 bytes, approximately 6.7 seconds) while explicitly targeting the local QA API on port 3101. This is not a device/UI interaction test. |

## Test boundaries

- Backend automated tests used the isolated QA/test environment. No production database was read or modified.
- No real payment, SMS, push notification, or deployment was triggered.
- No physical Android/iOS device or Play Store build was used for this verification.
- `mcp__cua_repl` could not start because the host process runner returned `CreateProcessWithLogonW failed: 3`; no screenshot or UI interaction was captured.
- Removed the earlier cart/pricing/coupon/serviceability/location/auth import cycle. Expo web still reports that push-token listeners are unsupported on web; this is not device push verification.

## Manual verification still needed

1. Launch the app on Android and iOS and inspect all six service entries.
2. Change the saved delivery location and verify serviceability changes, branch header, and unavailable-location messaging.
3. Open the Vegetables combo entry, select exactly N available products, add the combo, and verify the checkout total matches the server response.
4. Verify banner navigation still works and banner-created packs retain their previous checkout path.
5. Exercise Food, Grocery, Vegetables, Meat, Bike Taxi, and Parcel order/quote flows against a non-production backend.
6. Run Razorpay test mode through success, cancel, failure, retry, duplicate submit, and server signature verification.
7. Test OTP delivery and autofill, push registration/logout, campaign delivery, and notification deep links on real devices.
8. Test offline/reconnect, app resume, duplicate taps, accessibility labels, small-screen layout, and loading/error/empty states.

## Third-pass update

Backend npm test passed 74/74 after the signed proof integration test was added. A final focused run of serviceability-proof and checkout-serviceability passed 2/2 after the selector mismatch guard. Backend build and Customer TypeScript passed. No mobile device scenario was run.

### Additional Customer change

After the catalog race fix, Customer TypeScript passed and ESLint passed for the changed ServiceabilityService and useCatalogStore files.

### Final Android build evidence

Native build evidence: online Gradle dependency resolution worked, but :app:processDebugGoogleServices failed on package mismatch (configured com.goocart.customer versus app com.goocart.customers). No APK was produced in this pass.

## Fourth-pass update

Fourth pass verification: Customer TypeScript PASS; npm run lint PASS; npx expo install --check PASS; Expo Doctor 17/18 with app.json/app.config.js coexistence warning; Backend build PASS; focused proof/food-checkout tests 2/2 PASS. No fourth-pass full backend rerun was needed after the focused operating-hours regression; previous full suite was 74/74. Native device tests 0/35.
