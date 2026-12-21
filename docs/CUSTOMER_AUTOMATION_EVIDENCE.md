# GooCart Customer second-pass automation evidence

Snapshot: 2026-12-20. This summary contains test names and outcomes only; it deliberately excludes raw logs, generated QA passwords/OTPs, environment values, payment information and production data.

## Customer project

- `npx tsc --noEmit --incremental false` — PASS after the final source change.
- `npx eslint . --format json` — PASS, 0 errors and 0 warnings after the final source change.
- `npx expo install --check` — PASS, Expo SDK dependencies up to date.
- `GET http://127.0.0.1:8081/` — HTTP 200, 50,146-byte web entry while Expo was pointed at the isolated QA API on loopback port 3101.

## Backend project

- `npm run build` — PASS.
- `npm test` — 73 tests, 73 passed, 0 failed.
- Added/updated regression coverage includes `test/homepage-config.test.mjs`, `test/combo-offers-window.test.mjs`, and schedule-bound coupon assertions in `test/admin-pricing-and-coupons.test.mjs`.
- Backend existing integration coverage also ran for tenant isolation, orders, coupons, inventory, service dispatch and payment webhook behavior.
- Disposable QA `GET /health/ready` — HTTP 200 using the repository's isolated in-memory Mongo replica-set script. No database file or test log is included in the archive.

## Not covered

No Android/iOS device test, actual app screenshot, SMS delivery/autofill, real push notification, live campaign, provider checkout, GPS permission flow, or store release build was performed. Backend tests are not mobile UI tests.

## Third-pass update

Automated Backend evidence: 74/74 full suite and 2/2 final focused proof/checkout tests. Customer TypeScript passed. Test/serviceability-proof.test.mjs uses two synthetic franchises and three branches; it checks valid resolution, missing proof, sibling/other-franchise substitution, wrong service and conflicting selectors. No provider or device test was run.

### Final Android build evidence

Native automation: Android debug build attempted twice. Offline run lacked cached Expo dependencies; online run resolved them and failed at Firebase client package validation. ADB remained offline for the software AVD. No native test or screenshot was produced.

### Final security regression

The signed-proof integration case was rerun after adding a tampered-token request; 1/1 passed. It rejects missing, altered, sibling-branch, other-franchise, wrong-service and conflicting branch context.

## Fourth-pass update

Fourth pass adds a backend integration assertion that a previously valid signed branch is rejected after its operating schedule closes, and after it becomes inactive. Focused proof and checkout tests passed 2/2. No native automation or screenshot was possible.
