# Customer device and runtime test report

Date: 2026-12-20.

## What ran

- Expo web development server was started on port 8081 with `EXPO_PUBLIC_API_URL` pointed to local QA at `http://127.0.0.1:3101`.
- `GET http://127.0.0.1:8081/` returned HTTP 200 with 50,146 bytes in approximately 6.7 seconds.
- Disposable Backend QA stack `/health/ready` returned HTTP 200. Its script uses a one-run in-memory Mongo replica set, test-only provider integrations disabled, and synthetic franchise/branch data.
- Customer TypeScript compile passed before the last restaurant layout change. ESLint at that same point reported 0 errors and 0 warnings.
- Backend build and suite passed 73/73 tests after a parser correction.

## What could not run

- No Android SDK path or `adb` executable was configured; there is no connected emulator/device to install or interact with.
- `mcp__cua_repl` failed at startup (`CreateProcessWithLogonW failed: 3`), so no browser screenshot or interactive UI inspection could be captured.
- No iOS simulator was available.
- A native Customer app install, GPS permission flow, push delivery, OTP autofill, Razorpay checkout, live GPS tracking, and system restart were not verified.

## Limits

HTTP 200 verifies that Expo served the web entry route; it does not prove every screen rendered without a client-side error or that native modules work. The earlier cart/pricing/coupon/location/auth import cycle was removed by replacing the location store's static auth-store import with API-token and persisted-profile access. Expo still logs its notification-library warning that push-token listeners are not supported on web; native push behavior remains unverified.

No screenshots are included because no actual app screen was captured in this session. User-provided screenshots were not repackaged as test evidence.

## Third-pass update

Android native execution remains blocked: Java is present, but Android SDK, ADB, emulator, Android Studio and a connected device were not found. iOS simulator is unavailable on this Windows host. Expo web and Backend QA readiness do not verify native Razorpay, GPS, maps, OTP autofill or push. No actual app screenshots were captured.

### Native environment correction

Correction to earlier SDK inventory: the SDK, ADB, Android Studio and Medium_Phone_API_37.0 AVD are installed. ADB reports no connected physical device. The AVD requires hardware acceleration; a forced software run stayed offline and was stopped. Therefore no Customer screen or button was tested on Android and no screenshot was captured.

### Final Android build evidence

Build attempt: assembleDebug with offline Gradle failed on uncached Expo development dependencies. Online assembleDebug reached Firebase processing and failed: no matching client for com.goocart.customers. Both root and android/app google-services.json declare com.goocart.customer. A new Firebase Android client for com.goocart.customers and its matching JSON are required. ADB had no connected physical device; forced software AVD remained offline. Device scenarios passed: 0/35. Screenshots: none.

## Fourth-pass update

Fourth pass: SDK, Java, ADB and the API 37 AVD are installed. ADB lists no physical device; the AVD has no working hypervisor driver and the prior forced software attempt remained offline. No APK was produced because both available Firebase JSON files register com.goocart.customer, while the Android app ID is com.goocart.customers. Mobile passes: 0/35; screenshots: 0.
