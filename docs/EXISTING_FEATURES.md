# Existing Features

Audit date: 2026-12-19. Status describes local source evidence, not production certification. Verification evidence is called out explicitly.

## Platform and multi-tenant foundation

| Feature | Status | Evidence and dependencies |
|---|---|---|
| TypeScript/Express API, MongoDB/Mongoose and Socket.IO | Implemented and verified | Backend src/index.ts:1-25, 171-210. No-emit typecheck passed in this audit; no runtime check. Socket.IO needs persistent Node hosting. |
| Food, grocery, vegetable, meat, mart, bike taxi and parcel data/order foundations | Implemented but unverified | Backend src/models.ts:1422-1605; routes/customer.ts and routes/orders.ts; Customer app/service/[type].tsx. Runtime not exercised. |
| Tenant, city, branch, subscription plan and config history models/APIs | Implemented but unverified | Backend src/models.ts:1813-1864; routes/tenants.ts. No production data inspected. |
| Tenant context and selected-model guards | Partially implemented | Backend src/index.ts:77-139 and src/models.ts:1880-1961. Only listed schemas with tenantId are covered; workers/raw operations and legacy records remain review gaps. |
| Inherited configuration and history/rollback | Partially implemented | Backend routes/tenants.ts:130-190, 286-504; Admin app/tenant-admin.tsx. Effective configuration delivery across every app is not verified. |
| Customer GPS to nearest authorized branch | Requires upgrade | Backend accepts branch selector but no nearest-branch endpoint was found; Customer API does not send x-goocart-branch by default. Backend src/index.ts:111-139; Customer src/services/apiClient.ts:37-75. |
| Automatic tenant ownership migration | Missing | Only phone-scope migration exists in Backend scripts/migrate-phone-scopes.mjs. Null tenant records remain unmapped. |

## Authentication and permissions

| Feature | Status | Evidence and dependencies |
|---|---|---|
| Password/OTP login, sessions, refresh and revocation | Implemented but unverified | Backend src/lib/auth.ts:9-13, 111-171, 174-250; routes/auth.ts:183-854. Live SMS/email/provider delivery not checked. |
| OTP hashing, expiry, throttling and attempt limits | Implemented but unverified | Backend src/lib/auth.ts and models.ts:952-977. Source reviewed; no delivery test. |
| Customer/vendor/partner/admin and tenant-admin roles | Partially implemented | Backend src/lib/auth.ts:16-71; routes/admin.ts, vendor.ts, partner.ts, tenants.ts. Legacy and tenant-specific policy paths coexist. |
| Vendor owner/manager/staff permission enforcement | Partially implemented | Backend src/lib/auth.ts:54-61; routes/vendor.ts. Full route-by-route action matrix not verified. |
| Super Admin, Franchise Admin and Branch Admin screens and APIs | Implemented but unverified | Backend routes/tenants.ts and Admin app/tenant-admin.tsx. No authenticated browser/API workflow test run here. |
| Complete editable permission matrix for all routes, jobs and apps | Missing | No single complete policy registry/editor or exhaustive authorization test matrix found. |
| Firebase/MSG91 integrations | Implemented but unverified | Backend routes/auth.ts; Customer src/services/firebaseAuth.ts and msg91Auth.ts; Vendor/Partner MSG91 modules. Provider account and live delivery not queried. |

## Admin app

| Feature | Status | Evidence and dependencies |
|---|---|---|
| Operations screens: dashboard, orders, vendors, partners, customers, catalog, banners, discounts/pricing, finance, support and reports | Implemented but unverified | Admin docs/ADMIN_SCREEN_AUDIT.md and app/page.tsx; backend API proxy and routes. No live admin session used. |
| Franchise creation, status, plans, branches, tenant admins and config history | Implemented but unverified | Admin app/tenant-admin.tsx; Backend routes/tenants.ts. |
| City/zone/pincode management, billing, agreements/KYC, franchise revenue share | Missing | Admin docs/ADMIN_FEATURE_GAP_ANALYSIS.md and current screen review. |
| Admin typecheck | Implemented and verified | No-emit typecheck passed in this audit. Existing report also records build/test pass but was not rerun. |
| Full-repo lint | Broken | Admin docs/ADMIN_TEST_REPORT.md reports eight existing findings in app/page.tsx; current lint not rerun. |

## Customer app

| Feature | Status | Evidence and dependencies |
|---|---|---|
| Auth, saved addresses, browse/search, favorites, food menus, carts, checkout, orders/tracking, ratings and support screens | Implemented but unverified | Customer app routes; src/store and src/services; backend APIs. |
| Multi-service browse and order surfaces | Partially implemented | Customer app/service/[type].tsx; Backend routes/customer.ts. Some categories/config remain hardcoded or feature-flagged. |
| Dynamic product/food categories | Partially implemented | Customer app/(tabs)/categories.tsx, src/store/useServiceHomeStore.ts and ServiceOrderService.ts. Static data remains in src/constants/serviceHome.ts; ordering integration has an environment flag. |
| Branch-aware catalog/cart/order calls | Missing | Customer src/services/apiClient.ts lacks automatic branch header; saved-location shape has no branchId. |
| Razorpay native checkout with backend intent/proof | Implemented but unverified | Customer src/services/RazorpayPaymentService.ts and ServiceOrderService.ts; Backend src/lib/razorpay.ts and order routes. No provider transaction tested. |
| Push registration and campaign/order notification tap routing | Partially implemented | Customer src/services/PushService.ts. Requires device permission, EAS and backend push setup; delivery unverified. |
| Realtime order and partner location display | Implemented but unverified | Customer src/orders/useLiveOrder.ts and src/services/socket.ts. Requires persistent Socket.IO service and device/network. |
| Customer typecheck | Broken | Audit check failed at src/components/RecommendedSection.tsx:175 and in installed MSG91 dependency. |

## Vendor app

| Feature | Status | Evidence and dependencies |
|---|---|---|
| Menu/store, orders/status, dashboard/analytics, profile and settlements | Implemented but unverified | Vendor app/(tabs), app/menu, src/store/useVendorStore.ts, src/store/useOrdersStore.ts; Backend routes/vendor.ts and orders.ts. |
| Realtime order:new and order:update | Implemented but unverified | Vendor src/hooks/useVendorRealtime.ts. Requires persistent Socket.IO service. |
| Manager/staff permissions | Partially implemented | Backend permission functions and app role handling exist; no role-by-role route security test run. |
| Stock movement ledger, expiry, barcode/SKU and low stock | Missing | Product stock quantity and checkout reservations exist, but full inventory operations do not. |
| Vendor typecheck | Broken | Audit check failed in installed MSG91 dependency; no app-source diagnostic was reported by that run. |

## Delivery Partner app

| Feature | Status | Evidence and dependencies |
|---|---|---|
| Online status, profile, GPS, earnings, offers, service jobs and transitions | Implemented but unverified | Partner app/(tabs)/home.tsx; src/services/LocationTracker.ts, ServiceJobService.ts; Backend routes/partner.ts. |
| Realtime offer/job alerts | Implemented but unverified | Partner app/(tabs)/home.tsx:85-126 listens for delivery:offer, delivery:upcoming and service:job_available; src/services/PushService.ts. |
| Background GPS | Implemented but unverified | Partner src/services/LocationTracker.ts; real-device permission/background behavior not checked. |
| Approved/online/free eligibility | Implemented but unverified | Backend src/lib/auth.ts:64-71 and routes/partner.ts. |
| Full partner payout, incentive and penalty ledger | Partially implemented | Earnings and settlement data exist; Backend docs/BACKEND_DEVELOPMENT_PROGRESS.md lists full workflows incomplete. |
| Partner typecheck | Broken | Audit check failed in installed MSG91 dependency; no Partner app-source diagnostic was reported by that run. |

## Offers, payment and promotion

| Feature | Status | Evidence and dependencies |
|---|---|---|
| Server-calculated food/store totals and order price snapshots | Implemented but unverified | Backend src/lib/pricing.ts, routes/orders.ts:163-448 and routes/customer.ts. |
| Razorpay intent, signature/order validation, capture and inventory-conflict refund initiation | Partially implemented | Backend src/lib/razorpay.ts:75-225 and order/service-order handlers. Webhooks/reconciliation/full refund lifecycle remain incomplete. |
| Coupon, banner/free-item and combo surfaces | Partially implemented | Backend lib/coupons.ts, lib/bannerOffers.ts, lib/comboOffers.ts; Admin management; Customer display. Atomic redemption/budget/stacking rules incomplete. |
| Campaign authoring, audiences, schedule/send/pause/history | Partially implemented | Backend routes/admin.ts:2453-2540 and lib/pushCampaigns.ts; Admin app/page.tsx; Customer PushService.ts. Campaign model lacks tenant/branch targeting. |
| Unified tenant-aware promotion/redemption engine | Missing | No single engine for scope, eligibility, atomic redemption, budget and refund allocation was found. |

For current verification commands and limitations, see PROJECT_AUDIT.md.
