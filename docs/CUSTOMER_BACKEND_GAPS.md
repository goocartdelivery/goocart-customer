# Customer-facing Backend gaps

Snapshot: 2026-12-20. Backend automated build and tests pass, but the attached P0 tenant/branch scope cannot be marked complete from this pass.

## P0: tenant and branch context

Backend middleware resolves the `x-goocart-branch` ID to an active Branch and derives tenant ID from that database record. Authenticated franchise/branch staff scope comes from the session. Model query guards add tenant/branch predicates to tenant-aware models. Customer mutation routes also recheck serviceability in key order flows.

Remaining: public/customer catalog branch selection is still based on a client-provided branch ID, then validated against an existing active branch. It is not bound to a signed/short-lived serviceability result for the customer’s coordinates or pincode. A customer can request another active branch’s public catalog if they know its ID. Before calling P0 complete, add a server-validated serviceability context/token or equivalent binding and enforce it consistently on restaurants, products, categories, combos, banners, coupons, cart/quotes, order/payment creation, tracking and customer mutations. Preserve `POST /api/v1/serviceability/resolve` and the existing header contract compatibly.

## Homepage

`src/routes/homepage.ts` currently publishes and serves BANNERS, PRODUCTS, RESTAURANTS and INFO sections, with branch version, service, visibility, schedule and app-build gates. The Customer now renders those four types in order. The Admin authoring repository is outside this workspace, so added component kinds such as category grids, vendors, free delivery stores, flash sales, recommendations and festival campaigns are not available for authoring or verified. Unsupported content should remain inert and be ignored by clients.

## Services and offers

Bike Taxi/Parcel quote APIs accept a coupon code and booking validates it server-side. Customer app now sends that code at both quote and booking. No Customer ride/parcel coupon end-to-end test exists. Grocery/Vegetable/Meat requirements for delivery slots, replacements, actual weight approval, preparation/cut choices, return/receiver verification and complete service-specific state machines need contract audit against the customer screens.

## Delivery, push and tracking

Backend tests cover order/service transitions, dispatch, payment webhook, offers and audience eligibility. They do not establish real Expo push delivery, socket reconnect behavior, mobile GPS permission, five-minute sharing/report links, or Customer UI state. No live campaign was sent. Customer report links need explicit access scope, expiry and privacy review before production use.

## Repository limits

Admin, Vendor and Partner apps were unavailable as writable repositories in this task. Do not change their assumed contracts without checking their current deployed versions. No deployment or production API/record operation was performed.

## Third-pass update

The unsigned branch-selector gap was narrowed: Backend now issues a signed, two-minute serviceability proof from resolve and requires it for client-selected public/customer branch context. Tests reject missing proof, sibling/other-franchise branch reuse, wrong service and conflicting branch IDs. A full route-by-route check, current branch schedule at every read, service-specific catalog enforcement and coordinated deployment with a new Customer build remain open. Older clients that send only x-goocart-branch will receive 403 from the updated Backend; do not deploy it alone.

## Fourth-pass update

Fourth pass: signed branch context now rechecks operating hours in middleware. Closed and inactive branch cases pass in the two-franchise integration fixture. Route-by-route resource ownership, full service-specific cart handling, and rollout with older unsigned Customer builds remain unresolved. No legacy unsigned bypass was added.

The safe release sequence is Customer build first, then strict Backend enforcement after the supported client version has been adopted or a minimum-version gate is in place. Rolling the Backend back restores the old resolver response, which the new Customer client still accepts. See `CUSTOMER_RELEASE_READINESS.md`.
