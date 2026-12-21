# Goocart Customers Android build

- Display name: `Goocart`
- Android application ID: `com.goocart.customers`
- Production API: `https://api.goocartindia.com`
- App icon and adaptive icon assets: `assets/images/`
- Signing prefix: `GOOCART_`

From the repository root:

```powershell
.\scripts\build-android.ps1 -App customer -Artifact apk -Prebuild
.\scripts\build-android.ps1 -App customer -Artifact aab
```

For an internal test APK that must build before a matching Firebase Android
app is configured, use `-AllowDebugSigning -SkipFirebaseForTesting`. That
artifact skips Firebase's generated Android resources, so Firebase-backed push
notifications are unavailable in that test build. Use the normal build after
registering `com.goocart.customers` in Firebase.

The first command refreshes the ignored native project from `app.json`. Add a
permanent Customer upload keystore and all four `GOOCART_UPLOAD_*` values to
`android/gradle.properties` before a publishable build.

The tracking map needs restricted Google Maps keys supplied by environment
variables, not hardcoded into `app.json`. Copy `.env.example` to the ignored
`.env` file in this project root and set:

- `GOOCART_ANDROID_GOOGLE_MAPS_API_KEY`
- `GOOCART_IOS_GOOGLE_MAPS_API_KEY`

Before release, restrict the Android key in Google Cloud Console to package
`com.goocart.customers` plus the release signing certificate SHA-1, and restrict
the iOS key to bundle id `com.goocart.customer`. Enable only the Google Maps
APIs used by the app, such as Maps SDK for Android/iOS.

See `../ANDROID_RELEASES.md` for complete signing, all-app, EAS, and output
instructions.
