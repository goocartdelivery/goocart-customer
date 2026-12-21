# Customer Firebase configuration report

The authoritative Android package is `com.goocart.customers` in both `app.json` and `android/app/build.gradle`. This matches the package named by the user for the existing Play Console listing.

Both `google-services.json` files currently available to the Customer project register only `com.goocart.customer`. No newly supplied matching Customer Firebase JSON was found in the available GooCart workspace. The Android Google Services Gradle task therefore rejects the build. The iOS bundle identifier is separate and was not changed.

To recover the Android build, add the published package `com.goocart.customers` as an Android app in the intended Firebase project, download its current JSON, and update the Customer project copy used by Expo plus `android/app/google-services.json` used by the checked-in native project. Confirm the package field before building. Keep the JSON out of the report archive.

No Firebase configuration file, credential, key, or production value is included in this report.
