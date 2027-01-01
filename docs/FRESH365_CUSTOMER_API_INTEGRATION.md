# Fresh365 API integration

The customer client calls the existing Fresh365 service layer rather than embedding mock data. The service layer covers plan discovery, plan detail, subscription creation, coupon validation, subscription detail, household members, benefits, calendar, deliveries, delivery tracking, pause/resume, renew, cancel, payment history and ledger/history views.

The client treats server responses as authoritative for discount, payable amount, dates, entitlements and activation state. A zero payable amount is the only condition that bypasses Razorpay.

## Backend capabilities still needed for the full V05 brief

- weekly planner and auto-box preference endpoints;
- delivery-slot management if slots are to be customer-editable;
- freshness issue/photo ticket creation and status;
- invoice download/receipt URLs;
- vacation mode;
- configurable Fresh365 landing/banner sections;
- member preferences, exclusions and favourites;
- notification preference and in-app message contracts.
