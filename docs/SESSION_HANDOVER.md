# GooCart Customer pass handover

Snapshot: 2026-12-20.

## Worktree changes

Customer app: dynamic homepage and Offers screen integration; service coupon propagation; associated types/components. Backend: homepage section/build/schedule gates and parser compatibility; combo offer activation windows and API schedule output; scheduled coupon filtering; regression tests.

## Checks

- Backend `npm run build` passed.
- Backend `npm test` passed 73/73 after fixing the homepage default-layout parser issue.
- Customer TypeScript, ESLint (0 errors/0 warnings) and Expo dependency compatibility passed after final restaurant layout adjustment.
- Expo web entry served HTTP 200 against the disposable loopback QA API. Local QA health returned HTTP 200.
- No device test, native app build, live payment, notification, production operation or deployment was performed.

## Next actions

1. Obtain Android SDK/ADB and a connected device/emulator; run the 35 scenarios in `CUSTOMER_BUTTON_TEST_MATRIX.md` and capture genuine app screenshots.
2. Design and test signed/server-bound serviceability context for public customer branch-scoped reads before marking tenant/branch P0 complete.
3. Validate every payment, notification, tracking and account route on controlled test services and compare the deployed Admin/Backend contracts.
4. Package only reviewed docs/evidence; omit all environment files, credentials, provider data, test logs, and production records.

No deployment or push was requested or performed.

## Third-pass update

Next work: run Android development build and 35 scenarios once SDK/ADB/device are available; audit each public/customer route for service and resource ownership; coordinate Backend proof enforcement with a fresh Customer build; complete remaining service, account, promotion and UI checkpoints. Backend full suite 74/74 and final focused proof/checkout 2/2 passed. No deployment or push occurred.

### Native environment correction

Android tools location: C:\Users\USER\AppData\Local\Android\Sdk. AVD: Medium_Phone_API_37.0. Normal emulator startup reports missing hypervisor driver; forced TCG software mode remained offline. Obtain working virtualization or a connected Android phone before running the 35 scenarios.

### Final Android build evidence

Next native step: register Android package com.goocart.customers in the intended Firebase project, download its google-services.json, and place the matching file in the Customer project root and android/app as required by the Expo/native configuration. Then rebuild debug. Use a connected Android phone or restore host virtualization; software AVD stayed offline.

## Fourth-pass update

Next: obtain google-services.json with Android client com.goocart.customers from the intended Firebase project, then rebuild using the existing native Android project. Use a connected Android device or restore supported host virtualization; run all 35 cases and capture sanitized screenshots. Backend signed proof changes require coordinated Customer rollout; older unsigned builds will receive 403. Continue remaining service/UI/financial workflow work without changing Vendor or Partner source.
