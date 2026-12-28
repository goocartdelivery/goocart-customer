# Fresh365 Customer E2E Test Report

## Automated checks

- TypeScript: passed with `npx tsc --noEmit`.
- ESLint: passed with `npm run lint`.

## Source-level flow coverage

- location coordinates are required before eligibility, plan loading and quote calls;
- plan selection uses live published plans;
- household names are sent to quote and subscription creation;
- subscription creation is idempotent per generated request key;
- Razorpay uses the existing payment-order and payment-confirm endpoints;
- active membership loads calendar, products, members, slots, payments, ledger and tracking;
- daily selection and skip actions call the Backend.

## Device verification still required

An authenticated Android device with a serviceable address is required to verify OTP, Razorpay UI, push notifications and live tracking. No synthetic success was counted as device verification.
