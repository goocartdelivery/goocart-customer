# Customer Android build report — fourth pass

## Application identity

`app.json` and `android/app/build.gradle` both specify `com.goocart.customers`; the user's existing Play Console upload also uses this package. Version is 1.0.6, versionCode 14. The package was not renamed.

## Tooling and checks

- Java 17, Android SDK, build tools, platform tools, ADB, Gradle wrapper and an API 37 AVD are installed. `ANDROID_HOME` is not set globally; native build commands supplied the SDK path for that process.
- Customer TypeScript and `npm run lint` pass. `npx expo install --check` reports compatible dependencies.
- `npx expo-doctor` passes 17/18 checks. Its config check flags the coexistence of `app.json` and `app.config.js`; the resolved Expo config still reports the correct name, package and version. The dynamic config remains unchanged.
- Backend build passes. Focused signed proof and food checkout tests pass 2/2. The previous full backend run passed 74/74 before the additional operating-hours check.

## Native build outcome

The third-pass offline Gradle build lacked cached Expo development dependencies. The online retry resolved them and reached `:app:processDebugGoogleServices`, then failed because the provided JSON registers `com.goocart.customer`, while the Android application ID is `com.goocart.customers`. No new APK was produced. The fourth pass did not repeat the same build with the same mismatched file.

The exact required action is to register `com.goocart.customers` in the intended Firebase project and download a matching `google-services.json`. Keep the published package ID. No Firebase identifiers or signing files were fabricated, removed, or packaged.

## Device execution

`adb devices -l` lists no physical device. The available API 37 AVD did not reach online ADB during the previous software-emulation attempt; the host reports no Android emulator hypervisor driver. Device scenarios passed: **0/35**. Screenshots captured: **0**.
