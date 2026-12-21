# Customer release readiness

Date: 2026-12-20. **Not ready for release or device sign-off.**

The app identity is `com.goocart.customers`. Static Expo/TypeScript/lint checks pass, and the isolated QA Backend is healthy. Android `assembleDebug` fails because the available Firebase Android client is registered for `com.goocart.customer`. No new APK or genuine screenshot exists; ADB lists no connected device; the 35 mobile scenarios, real OTP, payment, GPS and push flows remain unverified.

Required sequence: obtain a matching Firebase Android client without changing the app ID; copy it to the two project locations; rebuild; install on an authorized phone or working emulator; point that build to isolated QA; execute and document all 35 cases; resolve confirmed defects; rerun static/native checks. Strict signed branch context on the Backend requires a coordinated mobile rollout because older builds that send only a branch ID can receive 403. No release, push, or deployment occurred.

See `CUSTOMER_FIREBASE_FIX_REPORT.md`, `CUSTOMER_APK_BUILD_REPORT.md`, `CUSTOMER_DEVICE_QA_REPORT.md`, `CUSTOMER_SCREENSHOT_REPORT.md`, and `CUSTOMER_REMAINING_GAPS.md` for evidence and limits.
