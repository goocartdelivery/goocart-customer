# Fresh365 Customer Backend Gaps

These are contract limitations observed in `goocart-backend/src/routes/fresh365.ts`:

1. Delivery slots are available only after a subscription exists; the purchase wizard therefore reserves a slot from the membership dashboard.
2. There is no customer-facing refund-history endpoint. Cancellation only returns policy/action flags.
3. There is no dedicated benefit-history pagination endpoint; the ledger route is used where available.
4. Tracking and delivery history are delivery-scoped; a customer-friendly consolidated history endpoint is absent.
5. Notification deep-link payloads for Fresh365 are not specified by the backend route contract.

The customer app surfaces these limits instead of inventing responses.
