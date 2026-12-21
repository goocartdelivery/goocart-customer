# Implementation Tracker

Audit date: 2026-12-19. Planning tracker only. No implementation, source change, migration, database update or deployment was started.

## Status meanings

- **Needs design** — business/product rule is not settled.
- **Audit finding** — source gap confirmed; work unstarted.
- **Verification pending** — implementation exists but required tests/runtime proof are absent.
- **Blocked on environment** — production data/provider/infra access is needed.
- **Not started** — capability was not found.

## Work items

| ID | Priority | Work item | Current status | Dependencies | Acceptance evidence |
|---|---:|---|---|---|---|
| TRACK-01 | P0 | Define branch resolution, overlap/no-coverage behavior, services and customer-account scope | Needs design | Operations/product decision; branch service areas | Approved rules and test examples for active, inactive, overlap and no-match cases |
| TRACK-02 | P0 | Add branch resolution API and Customer context propagation to REST, checkout, order, sockets and notifications | Audit finding | TRACK-01; Backend and Customer | Same selected location yields same tenant/branch for catalog, order and tracking; invalid selector rejected |
| TRACK-03 | P0 | Inventory all tenant-owned/shared/user-owned records and every route/worker/socket/export | Audit finding | Backend source review | Signed model-to-path matrix with no unclassified path |
| TRACK-04 | P0 | Prepare historical tenant ownership migration and rollback | Blocked on environment | Production-safe mapping, backup and index collision analysis | Dry-run counts reconcile; restore rehearsed; no pilot record unassigned |
| TRACK-05 | P0 | Complete tenant/branch isolation test coverage | Verification pending | TRACK-03/04; Mongo integration environment | Positive and negative tests pass for HTTP, aggregate, writes, socket and worker paths |
| TRACK-06 | P0 | Review global unique indexes and introduce tenant-aware constraints where required | Needs design | TRACK-04 collision report | Identical business keys work in separate tenants; index build and legacy compatibility verified |
| TRACK-07 | P1 | Complete Admin city/branch coverage, vendor assignment and effective config preview | Audit finding | TRACK-01; tenant configuration contract | Role-specific Admin workflows and branch coverage checks pass |
| TRACK-08 | P1 | Add tenant/branch-scoped campaigns, device audience policy and offer visibility | Audit finding | TRACK-02; campaign policy | Cross-tenant negative tests; provider accepted vs device delivery clearly separated |
| TRACK-09 | P1 | Consolidate dynamic home/category/service configuration across Customer screens | Requires upgrade | TRACK-02; configuration API | Tenant-specific content works without reliance on static-only category definitions |
| TRACK-10 | P1 | Complete branch-level stock movement, stocktake, expiry and low-stock operations | Not started / partial | Branch stock ownership and concurrency policy | Inventory ledger reconciles reservations and concurrent checkout |
| TRACK-11 | P1 | Complete atomic coupon/banner/combo eligibility and redemption | Not started / partial | Promotion policy and tenant scope | Limit, budget, stacking, retry, cancellation and refund allocation tests pass |
| TRACK-12 | P1 | Complete Razorpay webhook/reconciliation/refund/chargeback and accounting flow | Blocked on provider setup / partial | Sandbox, finance policy | Provider sandbox matrix and idempotent ledger reconciliation pass |
| TRACK-13 | P1 | Complete partner/franchise payout and transfer verification | Not started / partial | TRACK-12; payout policy | Allocations reconcile; manual record distinguished from confirmed transfer |
| TRACK-14 | P1 | Define central server permission matrix and automated route checks | Requires upgrade | Role/capability policy | Every route/action mapped; unauthorized access denied in tests |
| TRACK-15 | P1 | Fix Customer/Partner/Vendor typecheck failures and pin compatible MSG91 types | Broken | App/dependency owners | Clean-install no-emit checks pass for all three mobile apps |
| TRACK-16 | P1 | Resolve Admin lint findings and add browser tests for franchise workflows | Broken / verification pending | Authenticated fixtures | Lint scope clean; onboarding and role/branch access browser tests pass |
| TRACK-17 | P2 | Add versioned OpenAPI contract and validate/generated client DTOs | Not started | Stable API contract | CI detects route/client contract drift |
| TRACK-18 | P2 | Add franchise analytics and scoped report/export workflows | Not started / partial | Scope closure and metric definitions | Multi-tenant report/export tests reconcile with source records |
| TRACK-19 | P2 | Verify persistent Socket.IO deployment, reconnect behavior and event scope | Verification pending | Host/network access | Real-device reconnect and cross-branch event isolation pass |
| TRACK-20 | P2 | Define pilot rollout, monitoring thresholds, disable switches and rollback | Not started | TRACK-01 through TRACK-19 | Pilot checklist, support path, reconciliation and owner sign-off approved |

## Checks performed in this audit

| Check | Result |
|---|---|
| Backend no-emit TypeScript check | Passed |
| Admin no-emit TypeScript check | Passed |
| Customer no-emit TypeScript check | Failed at RecommendedSection.tsx:175 and inside installed MSG91 dependency |
| Partner no-emit TypeScript check | Failed in installed MSG91 dependency |
| Vendor no-emit TypeScript check | Failed in installed MSG91 dependency |
| Automated tests | Not run; no database connection made |
| Production DB/provider/deployment check | Not performed |

## Change-control note

This tracker does not authorize feature removal, stack changes, destructive migrations, database edits, credential rotation or deployment. Preserve existing flows. Review the roadmap and acceptance evidence before authorizing implementation.
