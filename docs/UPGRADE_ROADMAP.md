# Upgrade Roadmap

Audit date: 2026-12-19. Proposed sequence for review only; no implementation has started. Preserve the current Node.js/TypeScript/Express/Mongoose/MongoDB/Socket.IO, Next.js and Expo stack.

## Phase 0 — establish contracts and baseline

**Goal:** agree ownership and service policies before changing tenant behavior.

- Record deployed source/app revisions without exposing credentials.
- Define Platform → Franchise/Tenant → City → Branch → Vendor ownership.
- Decide whether customer accounts remain platform-wide and how a selected delivery branch scopes catalog, offers, checkout, support and tracking.
- Define branch discovery by GPS/address, overlapping service areas, no-coverage behavior, disabled services and outage fallback.
- Classify data as platform shared, tenant-owned, branch-owned or user-owned.
- Inventory routes, models, workers, sockets, exports and role/capability checks.

**Exit evidence:** approved domain and access rules, API contract draft, backward-compatible legacy behavior and test cases.

## Phase 1 — customer branch resolution and propagation

**Goal:** make delivery location select the same authorized branch for all app flows.

- Add a backend nearest eligible branch contract based on branch location/service area, status, tenant subscription and enabled service. Do not treat a client tenant ID as authority.
- Define deterministic tie-breaking for overlapping service areas and an explicit out-of-coverage response.
- Return stable branch identity and effective configuration.
- Persist branch selection with Customer location state or resolve it for each selected location.
- Propagate branch context to catalog, categories, banners, coupons, cart, pricing, checkout, orders, tracking and realtime subscriptions.
- Confirm Admin, Vendor and Partner account assignments use the same branch model.

**Dependencies:** GAP-01, GAP-05, GAP-20.  
**Exit evidence:** boundary/overlap tests and Customer REST/socket/order integration tests prove consistent scope.

## Phase 2 — data ownership, constraints and migration plan

**Goal:** preserve existing data while assigning franchise ownership safely.

- Produce authoritative mapping for existing vendors, partners, products, users and historical orders.
- Inventory global unique indexes and cross-tenant key collisions.
- Add required ownership fields/indexes additively while preserving legacy reads.
- Prepare backup/restore proof, dry-run counts, idempotent batch backfill, reconciliation and rollback.
- Attribute payment attempts, campaigns, notifications and financial records according to approved scope policy.

**Dependencies:** production-safe data access, ownership source and index review. Do not run migration as part of this audit.  
**Exit evidence:** ownership totals reconcile, restore/rollback rehearsed, collisions resolved and no in-scope records remain unclassified.

## Phase 3 — close isolation and authorization gaps

**Goal:** prove that each route and operational process enforces tenant and branch boundaries.

- Audit every route, direct database operation, aggregation, background job, scheduled task, socket room, admin action and export.
- Extend guard coverage or add explicit scoped access patterns for every tenant-bearing model.
- Establish a server-owned role/capability policy for platform, franchise, branch, vendor and partner operations.
- Test cross-tenant and cross-branch reads/writes, inherited shared catalog, config history and session access.
- Ensure background dispatch and socket events never fan out beyond the authorized branch/tenant.

**Dependencies:** ownership and branch contract.  
**Exit evidence:** automated positive/negative tenant isolation tests across HTTP, sockets and workers.

## Phase 4 — finish dynamic franchise administration

**Goal:** manage customer experience and operations without per-franchise code changes.

- Complete city/branch CRUD, service coverage/geofences/pincodes, vendor assignment and capacity controls.
- Add effective config preview and branch-level configuration history/rollback.
- Move hardcoded home/category/service rules to validated tenant/branch configuration with defaults, versioning and last-known-good behavior.
- Add tenant/branch campaign targeting, approval and history.
- Add franchise billing, renewal and reporting only after commercial policy is defined.

**Dependencies:** tenant scope and configuration contract.  
**Exit evidence:** role-based Admin tests and two-tenant client checks show distinct configuration and content.

## Phase 5 — strengthen commerce and finance operations

**Goal:** support accurate branch inventory, offers, payments and payouts.

- Add stock movement, stocktake, expiry/lot, low-stock and substitution workflows.
- Add atomic offer eligibility/redemption, limits, budgets, stacking and cancellation/refund allocation.
- Add Razorpay webhook verification, idempotent reconciliation, refund/chargeback states and payment recovery.
- Add immutable finance entries and clear franchise/platform/vendor/partner allocation; distinguish manual payout recording from transfer confirmation.
- Complete Bike Taxi/Parcel lifecycle and exception/proof flows.

**Dependencies:** branch ownership, provider sandbox and finance policy.  
**Exit evidence:** concurrent stock/offer tests, payment sandbox failure/retry/refund suite and reconciled ledgers.

## Phase 6 — align each client and release checks

**Goal:** ensure all roles see and act on the same scoped operating state.

- Customer: branch context, dynamic content, price/offer eligibility, checkout, order tracking and push tap routing.
- Admin: scoped operations, configuration tools, audit visibility and franchise reports.
- Vendor: branch inventory/menu/orders, staff permissions and settlement.
- Partner: branch/service eligibility, assignment, GPS, job lifecycle and payouts.
- Resolve mobile TypeScript diagnostics and validate clean dependency installs.
- Run real-device permission, background/resume, offline/retry, payment return and notification scenarios.

**Exit evidence:** app typechecks/builds, API contract checks, device matrix and end-to-end flows by role and branch.

## Phase 7 — controlled pilot and expansion

Start with one franchise and limited branches after approval. Monitor scope-denial and legacy fallback rates, branch resolution, payment state, stock drift, push tickets, socket delivery and latency. Define tenant/branch disable switches and configuration rollback. Reconcile pilot orders and payouts before expanding.

**Release gate:** do not claim multi-franchise production readiness until Phase 1-3 isolation and migration evidence passes. Provider-dependent payment/push and data migration require separate access and operational sign-off. Roadmap review does not authorize destructive changes or deployment.

## Roadmap status classification

All phases in this roadmap are **proposed / not started**. They describe work requiring later review and authorization; no application or database implementation was performed as part of the audit. The existing multi-tenant foundation is **partially implemented**, and the end-to-end multi-franchise rollout **requires upgrade** before it can be considered ready.
