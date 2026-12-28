# Fresh365 Customer API Matrix

Base path: `/api/v1/fresh365`.

| Customer action | Backend contract | Customer implementation |
|---|---|---|
| Plans | `GET /plans` | `getFresh365Plans` |
| Eligibility | `POST /eligibility` | `checkFresh365Eligibility` |
| Quote | `POST /subscriptions/quote` | `quoteFresh365` |
| Create pending subscription | `POST /subscriptions` | `createFresh365Subscription` |
| My subscriptions | `GET /subscriptions/me` | `listFresh365Subscriptions` |
| Calendar | `GET /subscriptions/:id/calendar` | `getFresh365Calendar` |
| Products | `GET /products` | `getFresh365Products` |
| Selection | `POST /subscriptions/:id/selections` | `saveFresh365Selection` |
| Skip | `POST /subscriptions/:id/skip` | `skipFresh365Delivery` |
| Members | `GET/POST/DELETE` member contracts | Add/list/remove wired |
| Delivery slots | `GET /subscriptions/:id/delivery-slots`, `POST .../delivery-slot` | Wired after membership exists |
| Payment | `POST .../payment-order`, `POST .../payment-confirm` | Razorpay flow wired |
| Tracking and OTP | `GET /deliveries/:id/tracking`, `POST /deliveries/:id/otp` | Wired |
| Ledger/history | Payment history and ledger routes | Wired where returned |

No customer endpoint was fabricated for unsupported pre-subscription slots, refund history, or a separate benefit-history screen.
