# Fresh365 Customer Screen Inventory

| Screen | Route | Status | Evidence |
|---|---|---|---|
| Discovery and eligibility | `/fresh365` | Implemented and verified by source | `app/fresh365/index.tsx` |
| Plan selection | `/fresh365/subscribe?planId=...` | Implemented and verified by source | `app/fresh365/subscribe.tsx` |
| Household setup | `/fresh365/subscribe` step 2 | Implemented and verified by source | Real quote and member payload |
| Address verification | `/fresh365/subscribe` step 3 | Implemented and verified by source | Exact saved latitude/longitude required |
| Razorpay review | `/fresh365/subscribe` step 4 | Implemented, payment device verification pending | `Fresh365Service.completeFresh365Payment` |
| Membership dashboard | `/fresh365/[id]` | Implemented and verified by source | Calendar, selections and entitlements |
| Daily selection | Dashboard section | Implemented and verified by source | Exact allowance and variety rules |
| Delivery tracking | Dashboard section | Implemented, live backend data required | `/deliveries/:id/tracking` |
| Notifications/deep links | Existing app notification layer | Requires V05 integration test | No Fresh365-specific deep-link contract was invented |
