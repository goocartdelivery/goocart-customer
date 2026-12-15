# Customer Feature Gap Analysis

| Requirement | Current status | Gap / next action |
| --- | --- | --- |
| Auth, profile, saved addresses | Implemented in app | Confirm backend/customer fields remain aligned after the recent backend changes. |
| Dynamic enabled services | Partially implemented | The customer services API is read, but the loaded result is cached for the session and is not branch-scoped by the app. |
| Admin-ordered homepage service shelves | Conditional | Uses catalog shelf endpoint only when `EXPO_PUBLIC_ADMIN_CATALOG_ORDERING=true`; otherwise falls back to service config order. |
| Homepage banners and coupons | Implemented | Data is backend-fed; refresh/invalidation is not a realtime configuration subscription. |
| Location-aware restaurant discovery | Partially implemented | Listing/search use coordinates, but menu detail and dish category lookups do not consistently carry location context. |
| Franchise and branch-scoped catalog | Blocked | Backend requires `x-goocart-branch`; the app has no location-to-branch resolver and does not send the header. |
| Service area validation | Partial | App performs local area checks for location UX; final delivery eligibility must be resolved from the selected backend branch at checkout. |
| Product catalog and inventory | Implemented | Catalog API supplies availability/stock; checkout must continue to revalidate stock and prices on the server. |
| Coupons and offers | Implemented with server authority | App provides local eligibility feedback, while order creation must remain authoritative. |
| Checkout pricing and payment | Implemented flow exists | Verify every payment method and final amount against the current backend order contract after backend changes. |
| Orders, cancellation, tracking, history | Implemented flow exists | Validate order types and status transitions against the latest backend API. |
| Wallet balance and wallet usage | Not verified in this audit | Confirm whether the backend exposes wallet APIs and whether customer checkout supports wallet tender. |
| Configuration synchronization | Partial | `/api/v1/configuration` exists in backend source but is not currently consumed by the app; no realtime config listener is wired in the customer app. |
| Support and notifications | Implemented integrations | Verify deep-link destinations and server event payloads against updated backend contracts. |

## Required dependency

The selected product direction is to resolve the nearest active branch from the selected delivery coordinates. The current backend source has branch coordinates and branch-scoped request middleware, but no public customer resolver endpoint. Implementing the app handoff requires the endpoint contract and serviceability rules first.
