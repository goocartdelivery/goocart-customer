# Fresh365 customer upgrade tracker

## Implemented in the current workspace

- Fresh365 is a first-class tab destination; Offers remains available as a deep link.
- The Fresh365 landing, plan details, checkout and membership screens use live Fresh365 service data.
- Guided subscription checkout validates plan, household, address and coupon before payment.
- Zero-total coupon subscriptions skip Razorpay and activate through the backend response.
- The membership dashboard now surfaces the active plan, days remaining, daily allowance and next delivery.
- Delivery history, calendar, entitlement/benefit data, pause/resume, renew and cancel actions are wired through `Fresh365Service`.
- Product and restaurant rating/review surfaces use backend data and preserve loading, empty and error states.
- Location-scoped requests, push-token registration and global error handling are retained.

## Deliberately not faked

Planner/auto-box scheduling, photo-based freshness tickets, invoices, vacation mode, configurable landing banners and member preference/exclusion APIs require backend contracts that are not present in this workspace. The UI should remain unavailable or clearly labelled until those contracts are supplied.

## Release state

This is a local implementation only. It has not been committed, pushed or deployed.
