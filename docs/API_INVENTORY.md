# API Inventory

Audit date: 2026-12-19. Inventory is derived from route declarations and mounts in the local Backend source, not from a generated OpenAPI file. Exact DTO and middleware rules remain defined in each route file.

## Mounts

| Mount | Source |
|---|---|
| GET /health | Backend src/index.ts:144-148 |
| GET /api/v1/commerce/assets/:filename | Backend src/index.ts:150-169 |
| /api/v1/auth and /api/auth | Backend src/index.ts:171-174 |
| /api/v1/catalog | Backend src/index.ts:175 |
| /api/v1/orders | Backend src/index.ts:176 |
| /api/v1/vendor | Backend src/index.ts:181 |
| /api/v1/admin | Backend src/index.ts:182 |
| /api/v1/partner | Backend src/index.ts:183 |
| /api/v1/customer | Backend src/index.ts:184-187; includes recommendations |
| /api/v1/notifications | Backend src/index.ts:188 |
| /api/v1/tenants | Backend src/index.ts:189 |
| /api/v1/configuration | Backend src/index.ts:190 |
| /api/goocart | Backend src/index.ts:192-194, legacy portal action endpoint |

Authentication uses session Bearer token or web cookie. Tenant scope is derived in Backend src/index.ts:77-139. Public/customer branch requests can supply x-goocart-branch or branchId query/body, which is resolved to an active branch. Customer src/services/apiClient.ts does not attach this header automatically.

## Auth — routes/auth.ts

Signup/login/OTP are public but rate-limited; password change and profile require authentication. SMS, email, Firebase and MSG91 delivery depend on external configuration.

- POST /signup
- POST /login
- POST /vendor/register
- POST /otp/request and POST /otp/verify
- POST /password/reset-request and POST /password/reset-confirm
- POST /password/change
- POST /firebase and POST /firebase/register
- POST /msg91/send, /msg91/retry, /msg91/verify, /msg91/register and compatibility POST /msg91
- POST /token
- GET /me
- POST /logout
- POST /refresh

## Catalog — routes/catalog.ts

- GET /restaurants and GET /restaurants/:id
- GET /search
- GET /dishes
- GET /coupons
- GET /banners and GET /banners/:id
- GET /pricing-settings

## Orders — routes/orders.ts

All routes require authentication; handler logic enforces customer ownership and vendor/partner/admin capabilities.

- POST /
- GET /
- GET /:id
- POST /:id/transition
- POST /:id/cancel
- POST /:id/release-partner

Online order creation may first return a payment intent; server-calculated totals and provider proof are checked before a paid order is created.

## Customer and services — routes/customer.ts

- GET/POST /addresses
- PATCH/DELETE /addresses/:id
- POST /ratings; GET /ratings
- POST /support-tickets
- GET /services
- GET /services/fare-preview
- GET /places/autocomplete; GET /places/details; GET /directions
- GET /services/:key/products; GET /services/:key/categories
- GET /combo-offers; GET /combo-offers/:id
- GET /service-orders
- GET /store-location
- POST /service-orders

Some routes require authentication; see middleware in customer.ts. Service order payment uses Razorpay intent and inventory reservation logic where applicable.

## Recommendations — routes/recommendations.ts

Mounted under /api/v1/customer:

- POST /behavior — authenticated customer activity
- GET /recommendations

## Notifications — routes/notifications.ts

- POST /register-device
- POST /unregister-device
- GET /
- POST /:id/read

Device registration supports customer/vendor/partner app types. OS permission, EAS configuration and Expo/provider delivery are external dependencies.

## Vendor — routes/vendor.ts

Router-wide vendor-role gate; action permissions apply to product/store/report capabilities.

- GET/PATCH /restaurant
- GET/POST /menu
- PATCH/DELETE /menu/:id
- GET /dashboard
- GET /settlements

Vendor order list and transitions use /api/v1/orders.

## Partner — routes/partner.ts

Router-wide delivery-partner role gate. Eligibility and claim/status rules are enforced in route logic.

- GET /status and GET /profile
- POST /online and POST /location
- POST /active-delivery/release
- GET /earnings
- GET /service-jobs
- POST /service-jobs/:id/claim
- POST /service-jobs/:id/status

## Admin — routes/admin.ts

Admin route authorization includes platform roles, restricted telecaller paths and tenant path/method allowlists. See admin.ts:36-80.

- Store: GET/PATCH /store-location.
- Customers: GET /customers, GET /customers/:id, PATCH /customers/:id/status.
- Restaurants/vendors: GET/POST /restaurants; PATCH/DELETE /restaurants/:id; PATCH /restaurants/:id/status, /manual-acceptance, /automation, /owner; GET/POST /restaurants/:id/users; PATCH/DELETE /restaurants/:id/users/:userId; POST /restaurants/:id/users/:userId/reset-access; GET /vendors.
- Partners: GET/POST /partners; PATCH /partners/:id, /approval, /status; DELETE /partners/:id; GET /vendor-permissions.
- Telecallers: GET/POST /telecallers; PATCH /telecallers/:id and /status; POST /telecallers/:id/reset-access; DELETE /telecallers/:id.
- Orders/dispatch: GET /orders/live; GET /orders/:id/detail; POST /orders/place; POST /orders/:id/assign-partner, /reassign-partner; POST /service-orders/:id/assign-partner, /reassign-partner.
- Audit/support: GET /audit-logs; GET /support-tickets; PATCH /support-tickets/:id/status.
- Finance: GET /finance; GET /finance/settlements/:vendorId; POST /finance/settlements; GET /finance/partner-settlements; GET /finance/partner-settlements/:partnerId; POST /finance/partner-settlements.
- Pricing/automation: GET/PATCH /pricing-settings, /recommendations-settings and /automation/settings; GET/PATCH /service-pricing/:service.
- Campaigns: GET /campaigns and /campaigns/audience-counts; POST /campaigns; PATCH /campaigns/:id; POST /campaigns/:id/send and /pause.
- Coupons/offers: GET/POST /coupons; PATCH/DELETE /coupons/:id; POST /restaurants/:id/offers; DELETE /restaurants/:id/offers/:offerId.
- Food/catalog: GET /food-catalog-items; GET/POST /restaurants/:id/menu; PATCH/DELETE /restaurants/:id/menu/:itemId; GET/POST/PATCH/DELETE /catalog-categories, /product-categories and /products; GET /food-items.
- Uploads/banners/combos: POST /uploads/catalog-image and /uploads/banner; GET/POST/PATCH/DELETE /banners and /combo-offers.

All of these are under /api/v1/admin.

## Franchise administration — routes/tenants.ts

Router-wide authenticated tenant-admin role gate.

- GET/POST /plans; PATCH /plans/:planId
- GET/PATCH /global-config
- GET /global-config/history; POST /global-config/rollback
- GET/POST /
- GET/PATCH /:tenantId
- GET/PATCH /:tenantId/config
- POST /:tenantId/branches; PATCH /:tenantId/branches/:branchId
- GET/POST /:tenantId/cities
- PATCH /:tenantId/cities/:cityId/config
- PATCH /:tenantId/vendors/:vendorId/config
- GET /:tenantId/config/history; POST /:tenantId/config/rollback
- GET/POST /:tenantId/admins; PATCH /:tenantId/admins/:userId/status

No public nearest-branch-from-coordinates endpoint was found.

## Configuration and legacy portal

- GET /api/v1/configuration — client-safe configuration response, routes/configuration.ts.
- GET/POST /api/goocart — legacy portal action envelope, routes/portal.ts. Actions include product create, stock adjust, order transition, service toggle, pricing update, partner/vendor toggle, offer create/toggle, user update, job create and order create (dispatch begins around portal.ts:356).

## Client integration

- Customer uses REST service modules and Socket.IO. It lacks automatic branch-header propagation.
- Admin calls same-origin Next proxy at app/api/[...path]/route.ts, which forwards auth/cookie/content headers and request body.
- Vendor integrates menu/dashboard/settlement APIs and common order routes.
- Partner integrates profile/status/location/job APIs and realtime events.
- The route inventory was not verified against a deployed service or live client requests.

## API inventory classifications

- **Implemented but unverified:** every route family listed above is present in source and mounted; this does not establish live deployment, authorization behavior or response compatibility.
- **Partially implemented:** route-level auth and tenant scope exist, but coverage across every route, worker, export and realtime channel is not proven. Customer checkout/payment routes rely on external gateway configuration.
- **Missing:** no public nearest-active-branch-by-coordinates endpoint and no generated/versioned OpenAPI contract were found.
- **Requires upgrade:** Customer must propagate resolved branch scope through REST and realtime flows for backend tenant selection to work consistently.
- **Broken:** no Backend TypeScript error was found in the current no-emit check; runtime API defects were not tested.
