# Customer Android debug build report

Date: 2026-12-20. Build target: installable debug APK for `com.goocart.customers`.

| Check | Result |
| --- | --- |
| Java and Gradle | Available; Gradle 8.14.3 ran native tasks. |
| Android SDK | Installed at `C:\Users\USER\AppData\Local\Android\Sdk`; set `ANDROID_HOME` and `ANDROID_SDK_ROOT` for the build process because neither was set in the default shell. |
| Effective Expo config | Name `Goocart`, Android `com.goocart.customers`, iOS `com.goocart.customer`, version 1.0.6, Android version code 14, 11 plugins including Maps validation. |
| `npx expo-doctor` | PASS, 18/18 checks. |
| `npx expo install --check` | PASS, dependencies up to date. |
| `npx tsc --noEmit --incremental false` | PASS. |
| `npm run lint` | PASS. |
| `android/gradlew.bat assembleDebug` | FAILED at `:app:processDebugGoogleServices`: no client for `com.goocart.customers` in `android/app/google-services.json`. |
| New debug APK | **None.** `android/app/build/outputs/apk/debug` contains no APK. Location and file size cannot be reported. |

The `app.json` coexistence warning was resolved by keeping the Maps validation plugin in the static plugin list and returning the static config object from `app.config.js` after optional Maps key injection. No identifier, permission, icon, splash, signing, or build setting was intentionally changed. No release APK was overwritten.

The build was run twice: the initial attempt established the missing SDK environment variable; the second ran with the installed SDK path and reached Google Services processing. A matching Firebase Android client is the remaining build blocker. Source: `app.json`, `app.config.js`, `android/app/build.gradle`, `android/app/google-services.json`.
