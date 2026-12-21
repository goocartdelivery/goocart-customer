# Customer button and scenario test matrix

This matrix separates app actions from Backend automated coverage. Every case is **NOT RUN on a mobile device** because this workspace has no Android SDK/ADB, and the browser automation surface failed to start. Backend `npm test` passed 73/73 but does not constitute Customer UI testing.

| # | Scenario/action | Customer screen/API | Customer device result | Related Backend evidence |
|---:|---|---|---|---|
| 01 | Login and OTP | `login.tsx`, `otp-verify.tsx` | Not run | Auth tests in suite; no provider SMS test |
| 02 | Address selection | location screens | Not run | Serviceability tests |
| 03 | Franchise resolution | service selection | Not run | Tenant/serviceability tests |
| 04 | Change branch | location header/service fetch | Not run | Tenant isolation tests |
| 05 | Unserviceable location | serviceability response/empty state | Not run | Serviceability tests |
| 06 | Dynamic homepage ordering | home | Not run | Homepage publish/restore tests; root web HTTP 200 |
| 07 | Banner tap destination | home/banner | Not run | No Customer tap test |
| 08 | Restaurant discovery | home/food | Not run | Catalog tests |
| 09 | Product customization | restaurant menu | Not run | Menu tests |
| 10 | Grocery variants | service catalog/detail | Not run | Product/order tests |
| 11 | Vegetable Pick-N combo | combo screens | Not run | Combo selection/window tests |
| 12 | Invalid Pick-N count | combo checkout | Not run | Exact distinct count rule covered in Backend unit test |
| 13 | Combo stock unavailable | combo checkout | Not run | Server stock tests in suite; UI not tested |
| 14 | Meat configuration | service catalog | Not run | No complete service-specific device test |
| 15 | Add to cart | food/store cart | Not run | Checkout suite |
| 16 | Cart quantity update | cart | Not run | Checkout suite |
| 17 | Apply coupon | offer/cart/ride quote | Not run | Coupon validation suite; no Customer UI assertion |
| 18 | Unlock free drink | food cart | Not run | Reward pool tests |
| 19 | Remove reward after cart change | food cart | Not run | Backend redemption/refund tests; UI not tested |
| 20 | Checkout bill recalculation | checkout | Not run | Backend authoritative pricing tests |
| 21 | COD checkout | payment/order | Not run | Customer order/finance tests |
| 22 | Controlled online payment | Razorpay | Not run | Signature/webhook tests only; no provider checkout |
| 23 | Interrupt/retry payment | checkout/payment | Not run | Pending/duplicate payment tests; UI not tested |
| 24 | Order tracking | order tracking | Not run | Dispatch/state tests |
| 25 | Cancel order | order detail | Not run | Cancellation tests |
| 26 | Refund history | activity/account | Not run | Refund ledger tests |
| 27 | Bike Taxi booking | service screen | Not run | Service-order suite; no UI test |
| 28 | Parcel booking | service screen | Not run | Service-order suite; no UI test |
| 29 | Wallet transactions | account/wallet | Not run | Ledger tests where covered |
| 30 | Referral rewards | account/referral | Not run | Not confirmed by app UI test |
| 31 | Push notification routing | `PushService.ts` | Not run | No physical device push sent |
| 32 | Offline recovery | API error/retry | Not run | No app network interruption test |
| 33 | Logout and push unregister | account/auth | Not run | Auth API tests; no device token test |
| 34 | Tenant/branch context changes | location/catalog | Not run | Backend tenant isolation tests |
| 35 | Restart and recovery | app bootstrap | Not run | Expo web root served; no mobile restart test |

## Executed checks

- Customer: TypeScript compile, ESLint (0 errors/0 warnings) and Expo SDK dependency compatibility check passed after the final homepage layout adjustment.
- Backend: TypeScript build and automated integration/unit suite, 73/73 passing after the homepage parser fix.
- Local: isolated QA readiness returned HTTP 200; Expo web root returned HTTP 200.

## Required follow-up

Run these scenarios on an Android development build and an iOS build where available. Capture screenshots only from real app screens, and attach sanitized provider/backend test evidence separately. Do not promote a Backend test to a Customer UI pass.

## Third-pass update

All 35 mobile interaction scenarios remain NOT RUN. The signed branch context has backend integration coverage, which must not be counted as a tap or device pass. No screenshot was captured.

### Final Android build evidence

Final device test count remains 0/35 because no installable fresh APK was produced and no Android device reached online ADB state.

## Fourth-pass update

All 35 native scenarios remain NOT RUN. The Customer APK could not be rebuilt with the available Firebase JSON, and ADB has no online test device. Backend route tests are reported separately.
