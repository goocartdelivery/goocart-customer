# Fresh365 Customer V04 Audit

## Scope

This audit covers the Customer application Fresh365 implementation and the
read-only Backend route inspection performed against `src/routes/fresh365.ts`.
No production data, credentials, payments, deployment, or Backend records were
changed.

## Implemented and verified in Customer source

| Area | Status | Customer source | Backend contract observed |
|---|---|---|---|
| Location eligibility and branch resolution | Implemented, verified by source | `src/services/Fresh365Service.ts` | `POST /api/v1/fresh365/eligibility` |
| Published plan loading | Implemented, verified by source | `app/fresh365/index.tsx` | `GET /api/v1/fresh365/plans` |
| Server quotation before purchase | Implemented, verified by source | `app/fresh365/subscribe.tsx` | `POST /subscriptions/quote` |
| Idempotent pending subscription creation | Implemented, verified by source | `src/services/Fresh365Service.ts` | `POST /subscriptions` |
| Razorpay order and server confirmation | Implemented, unverified on device | `src/services/Fresh365Service.ts` | `POST /payment-order`, `POST /payment-confirm` |
| Membership dashboard and calendar | Implemented, verified by source | `app/fresh365/[id].tsx` | `GET /subscriptions/:id/calendar` |
| Daily selection limits | Implemented, Backend-authoritative on save | `app/fresh365/[id].tsx` | `POST /subscriptions/:id/selections` |
| Pause, resume, cancel and renew | Implemented, unverified on device | `app/fresh365/[id].tsx` | Existing lifecycle POST routes |
| Skip delivery | Added in this V04 pass | `src/services/Fresh365Service.ts`, `app/fresh365/[id].tsx` | `POST /subscriptions/:id/skip` |
| Delivery OTP request | Added in this V04 pass | `src/services/Fresh365Service.ts`, `app/fresh365/[id].tsx` | `POST /deliveries/:id/otp` |

## Partial or blocked areas

| Requirement | Status | Reason |
|---|---|---|
| Delivery slot selection | Implemented, unverified on device | Customer now loads and reserves published slots using the live customer routes. |
| Household member management | Partial | Customer can list members and initial members are sent at creation. Backend currently exposes removal, but no customer add/update policy beyond `POST /members` was added to the UI. |
| Delivery partner details and live map | Partial | Live tracking contract is now available and typed, but a map screen and device verification still require QA. |
| Payment history and refund status | Implemented, unverified on device | Customer now loads payment history. Refund status is shown only through Backend payment status/refund fields; no client-side refund calculation is performed. |
| Benefit redemption history and authoritative usage | Implemented, unverified on device | Customer now loads the authenticated Fresh365 ledger. |
| Default-box and fulfillment detail | Partial | Fulfillment route is available and typed; a dedicated fulfillment detail UI remains to be added after device/API evidence. |
| Android/device payment verification | Unverified | Requires Razorpay sandbox credentials and an authorized Android device/emulator. |
| Backend/Admin synchronization | Unverified live | Customer requests are dynamic and tenant/branch scoped, but live Admin publication could not be verified without a running authenticated environment. |

## Source-level findings

1. Fresh365 is tenant-scoped by the authenticated Customer token; the app must
   use a Customer account belonging to the same tenant as the Admin-published
   plan.
2. Eligibility and purchase require valid coordinates. A pincode alone is not
   enough for the Fresh365 subscription branch resolver.
3. Daily product selection correctly sends integer gram quantities and the
   Backend revalidates allowance, increment, variety, date, cutoff, stock,
   branch and tenant.
4. Daily deliveries are represented as prepaid fulfillment records; the
   Customer app does not create an extra payment for a daily delivery.
5. No unsupported customer endpoint was added. Missing functionality is
   explicitly marked blocked instead of being simulated in the UI.

## Validation evidence

- `npx.cmd tsc --noEmit` — passed.
- `npm.cmd run lint` — passed.
- Device, Android APK, Razorpay sandbox and live Backend flows were not run in
  this pass.

## Remaining required Backend contracts

The previously missing customer contracts are now present in Backend commit
`13a3918`: member listing/removal, payment history, ledger, delivery slots,
tracking and fulfillment. Customer integrations were added in this pass. The
remaining work is device/API verification and a richer tracking/fulfillment UI,
not simulated data.
