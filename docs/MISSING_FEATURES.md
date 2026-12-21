# Missing Features and Defects

Audit date: 2026-12-19. Findings only; no implementation or database change was started.

Priority: **P0** blocks safe multi-franchise rollout; **P1** affects reliable operations or complete administration; **P2** improves governance, scale or reporting.

| ID | Priority | Status | Gap / impact | Evidence and dependency |
|---|---:|---|---|---|
| GAP-01 | P0 | Requires upgrade | Customer coordinates are not resolved into an active branch. Customer catalog requests can fall back to legacy scope. | Backend src/index.ts:111-139; Customer src/services/apiClient.ts:37-75 and src/store/useLocationStore.ts. Needs branch-resolution contract/API and customer propagation. |
| GAP-02 | P0 | Requires upgrade | Tenant isolation is not verified across all routes, raw DB calls, workers, sockets and exports. | Backend src/models.ts:1880-1961 guards a selected list; docs/MULTI_TENANT_ARCHITECTURE.md; test report says DB integration tests did not run. |
| GAP-03 | P0 | Missing | Existing vendors, partners, products, customers and historical orders lack a reviewed franchise/branch mapping and migration. | Tenant fields are optional; scripts/migrate-phone-scopes.mjs only migrates phoneScope. Requires authoritative data mapping, backup and reversible migration plan. |
| GAP-04 | P0 | Requires upgrade | Some unique indexes are platform-global, preventing common keys across tenants: coupon code, restaurant/food slugs, catalog category service+key and service-category key. | Backend src/models.ts:882-895, 993 onward, 1092-1125, 1464-1475. Requires collision analysis and tenant-aware index design. |
| GAP-05 | P0 | Missing | Branch context is not propagated by Customer app REST or realtime subscription flows. | Customer src/services/apiClient.ts and src/services/socket.ts; backend middleware supports branch selector. |
| GAP-06 | P1 | Partially implemented | Admin has tenant/branch flows but not complete city CRUD, branch geofence/pincode coverage, effective-config preview, vendor config and branch-level history UX. | Backend routes/tenants.ts:358-504; Admin docs/ADMIN_FEATURE_GAP_ANALYSIS.md and app/tenant-admin.tsx. |
| GAP-07 | P1 | Missing | Plan metadata is not a subscription billing system: invoices, collection, renewals, grace-period workflow and revenue sharing are absent. | Backend models.ts:1813-1864; Admin gap report. |
| GAP-08 | P1 | Requires upgrade | Campaigns/device tokens/notifications are not tenant/branch scoped; current audience segments are global. | Backend models.ts:1373-1415; routes/admin.ts:2453-2540; Customer PushService.ts. |
| GAP-09 | P1 | Partially implemented | Dynamic categories/home composition combine API data with static service definitions and a build flag. | Customer src/constants/serviceHome.ts:51 onward, app/(tabs)/categories.tsx, src/services/ServiceOrderService.ts:12-25. |
| GAP-10 | P1 | Partially implemented | Stock is quantity/reservation based, not complete multi-branch inventory accounting with movements, expiry, stocktake, alerts and substitutions. | Backend models.ts:1422-1453, 1685-1703; lib/inventory.ts; development progress doc. |
| GAP-11 | P1 | Partially implemented | Offers lack unified atomic eligibility/redemption for budgets, limits, stacking and cancel/refund allocation. | Backend lib/coupons.ts, bannerOffers.ts, comboOffers.ts; OFFER_ENGINE_DOCUMENTATION.md. |
| GAP-12 | P1 | Partially implemented | Payment recovery is incomplete: webhooks, reconciliation, chargebacks, complete refunds and immutable ledger are not established. | Backend lib/razorpay.ts; models.ts:1607-1626; RAZORPAY_SETUP.md and development progress. Needs provider sandbox configuration to verify. |
| GAP-13 | P1 | Partially implemented | Vendor payout recording is manual; partner/franchise allocation and provider-confirmed transfers are incomplete. | Backend routes/admin.ts:1849-2192; lib/vendorSettlement.ts; models.ts:1303-1353. |
| GAP-14 | P1 | Missing | No single exhaustive, editable server permission matrix and automated route/action coverage was found. | Backend lib/auth.ts and route-specific gates; Admin permission report. |
| GAP-15 | P1 | Broken | Customer TypeScript check fails at src/components/RecommendedSection.tsx:175 and within MSG91 dependency. Partner and Vendor checks fail within the same dependency. | No-emit checks run in this audit; no code changed. |
| GAP-16 | P1 | Broken | Existing Admin test report documents eight lint findings in app/page.tsx. | Admin docs/ADMIN_TEST_REPORT.md, dated 2026-12-13; not rerun during this audit. |
| GAP-17 | P2 | Missing | No generated, versioned OpenAPI/API contract was found. Client DTOs and routes can drift. | Backend docs/API_DOCUMENTATION.md and src/routes. |
| GAP-18 | P2 | Partially implemented | Realtime requires persistent Socket.IO hosting; a serverless REST deployment alone does not provide live events. | Backend src/index.ts:205-210. Actual production host not queried. |
| GAP-19 | P2 | Missing | Franchise analytics and fully scoped report/export workflows are incomplete. | Admin docs/ADMIN_FEATURE_GAP_ANALYSIS.md and current screens. |
| GAP-20 | P2 | Partially implemented | Branch records have a point, but full polygon/pincode service coverage and overlap rules were not found. | Backend models.ts:1831-1849 and routes/tenants.ts; GAP-01. |

## Unverifiable in this workspace audit

- Whether deployed backend and applications match the local source.
- Production MongoDB schema/index state, data counts, null-scope records or backups.
- AWS/Vercel runtime, persistent Socket.IO reachability and push delivery.
- Payment provider configuration, webhooks, refunds and settlement outcomes.
- SMS, Firebase, maps/geocoding, routing and S3 live account status.
- Device behavior, Play publication state and current signing-key ownership.

Keep current features and the existing technology stack. Any feature removal or destructive schema operation requires separate owner approval. See UPGRADE_ROADMAP.md; this file does not authorize implementation.
