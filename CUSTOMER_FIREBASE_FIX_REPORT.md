# Customer Firebase configuration report

Date: 2026-12-20. Android application ID: `com.goocart.customers`.

The project `google-services.json` and `android/app/google-services.json` both contain an Android client for `com.goocart.customer`. The copy under Downloads and three older temporary project copies also contain only that singular package. No matching newly downloaded JSON was found in the searched project, Downloads, Desktop, Documents, or temporary project folders. The Firebase project values were not copied, edited, invented, or included in this report.

`app.json` and the native Android project retain `com.goocart.customers`. The iOS bundle identifier remains `com.goocart.customer`. Firebase and Google Services plugins remain enabled. The debug build fails at `:app:processDebugGoogleServices` with `No matching client found for package name 'com.goocart.customers'`.

To unblock: in the intended Firebase project, register an Android app with the exact package `com.goocart.customers`, download its `google-services.json`, then replace both project copies with that matching file. Verify its `client[].client_info.android_client_info.package_name` before rebuilding. Do not reuse the singular-package file or change the published app ID.

Source: `app.json`, `app.config.js`, `google-services.json`, `android/app/google-services.json`, `android/app/build.gradle`.
