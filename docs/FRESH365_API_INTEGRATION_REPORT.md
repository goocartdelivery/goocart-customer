# Fresh365 API Integration Report

The customer flow uses the existing Fresh365 service methods:

- `GET /api/v1/fresh365/plans`
- `POST /api/v1/fresh365/eligibility`
- `POST /api/v1/fresh365/subscriptions/quote`
- `POST /api/v1/fresh365/subscriptions`
- Razorpay payment-order and payment-confirm endpoints

Plan details and eligibility are fetched again when the selected details screen opens. Subscription activation remains dependent on backend payment verification.
