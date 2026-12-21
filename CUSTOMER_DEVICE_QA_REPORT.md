# Customer Android device QA report

Date: 2026-12-20. Matrix: `docs/CUSTOMER_BUTTON_TEST_MATRIX.md`.

The installed SDK's `adb devices -l` returned an empty device list. The prior API 37 emulator could not reach an online state because hardware acceleration was unavailable. The Firebase package mismatch stopped the new debug APK build. No APK was installed or launched; no Android logcat or native runtime error was collected.

**Device result: 0/35 executed, 0/35 passed.** Cases 01–35 remain **NOT RUN**. This includes login and OTP; location and branch selection; homepage; Food, Grocery, Vegetables, combos and Meat; bike taxi and parcel; search, coupons and free drinks; cart and checkout; controlled payment; order tracking, refund and wallet; support and notifications; offline recovery; logout and restart. The matrix provides the individual case names and screen/API references. No Backend result is counted as a device pass.

The isolated Backend was started with `npm run qa:stack` from the Backend repository. Its `/health` and `/health/ready` endpoints returned HTTP 200 on loopback port 3001. The script uses an in-memory QA database and blanks outbound provider credentials; no synthetic transaction was sent to production. A mobile emulator would use `http://10.0.2.2:3001`; a physical phone would need the development computer's LAN address and a reachable QA server. The app's existing `.env` production API setting was left unchanged because no test device is connected. No real OTP, payment, order, or push was attempted.

Next device pass needs the matching Firebase file, a new APK, an authorized phone or working emulator, a QA-reachable API URL, and non-production provider fixtures. Record per-case screenshots and sanitized runtime errors then.
