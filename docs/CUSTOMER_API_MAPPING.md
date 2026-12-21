# GooCart Customer API mapping

Snapshot: 2026-12-20. Customer client sources are in `src/services/`, state in `src/store/`, and screens in `app/`. Backend source references are relative to `C:\Users\USER\goocart\goocart-backend\goocart-backend`.

## Auth and location

| Customer action | Client integration | Backend contract / status | Notes |
|---|---|---|---|
| Request and verify OTP | `src/services/AuthService.ts`, `app/login.tsx`, `app/otp-verify.tsx` | `/api/v1/auth/*`, backend auth routes | OTP autofill/provider delivery not tested on a physical device. |
| Resolve branch per service | `src/services/ServiceabilityService.ts` calls `POST /api/v1/serviceability/resolve` | Backend `src/routes/serviceability.ts`; response selects a server-known active branch and tenant | Client propagates `x-goocart-branch` after resolution. The server still independently validates the branch ID. |
| Saved/map/GPS address | `app/location.tsx`, `choose-location.tsx`, `location-picker.tsx`, `address-picker.tsx`, `checkout/address.tsx`; `PlacesService.ts` | Location, places/geocoding and serviceability routes | GPS accuracy, address component/pincode consistency and denied-permission recovery remain device QA. |

## Discovery and catalog

| Feature | Client request | Backend source | Scope / status |
|---|---|---|---|
| Dynamic homepage | `GET /api/v1/homepage?build=…&service=…` via `HomepageService.ts` | `src/routes/homepage.ts` | Branch selected through serviceability header; customer renders ordered BANNERS, PRODUCTS, RESTAURANTS and INFO. Unsupported kinds are ignored. |
| Banners | Banner service IDs used by `HomeBannerCarousel` | `src/routes/catalog.ts` banner list; `src/models.ts` Banner | Curated banner actions continue through existing route logic. |
| Restaurants/menu | `RestaurantService.ts`; restaurant detail screen | `src/routes/catalog.ts` restaurant and menu routes | Customer menu/add-on usability not device checked. |
| Store products/categories | `ServiceOrderService.ts`, `useServiceHomeStore.ts` | `src/routes/customer.ts` and `src/routes/catalog.ts` | Product lists, variants, stock and category APIs remain server-backed. |
| Search | `SearchService.ts`, `app/(tabs)/search.tsx` | `src/routes/catalog.ts` search/dishes plus customer product routes | Food and service search exist; unified filters/recent queries are not complete or verified. |
| Coupons | `CouponService.ts`, `useCatalogStore.ts`, Offers screen | `GET /api/v1/catalog/coupons`, `src/routes/catalog.ts`; eligibility at order/fare endpoints | Client fetch now resolves the selected service branch. Backend filters published time windows and remains authoritative. |
| Vegetable combos | `ComboOfferService.ts` | `GET /api/v1/customer/combo-offers?service=Vegetables`, `GET /api/v1/customer/combo-offers/:id`; `src/routes/customer.ts` | Pick-N offer schedule, stock and pricing are rechecked by Backend; automated tests pass. |

## Checkout, orders and services

| Feature | Client request | Backend source / status |
|---|---|---|
| Food order create/list/detail | `useOrderStore.ts`, checkout and order screens | `POST/GET /api/v1/orders`, `src/routes/orders.ts`; server reprices menu, validates coupon/reward and holds inventory. |
| Grocery/vegetable/mart checkout | store cart and `app/checkout/store.tsx` | `/api/v1/customer/service-orders`, `src/routes/customer.ts`; customer mobile flow not device tested. |
| Bike Taxi/Parcel live fare | `ServiceOrderService.farePreview()` | `GET /api/v1/customer/services/fare-preview`, `src/routes/customer.ts`; distance and fare calculated server-side. Coupon code now sent on preview. |
| Bike Taxi/Parcel create | `ServiceOrderService.place()` | `POST /api/v1/customer/service-orders`, `src/routes/customer.ts`; map coordinates, coupon and payment intent go to server. |
| Payment | `RazorpayPaymentService.ts`, `ServiceOrderService.ts`, `app/checkout/payment.tsx` | `/api/v1/payments/*`, service/order routes and webhook handler | App rejects unpaid order responses; no provider payment was run. |
| Tracking | `app/orders/[id]/tracking.tsx`, `app/service-orders/[id].tsx`, order Socket.IO services | `src/routes/orders.ts`, `src/routes/customer.ts` and socket event setup | UI runtime, reconnect and GPS updates need device/backend smoke tests. |
| Push registration and links | `PushService.ts` | `/api/v1/notifications/register-device`, `/unregister-device`; notification routes | Project ID is configured in app config. Device push receipt and cold-start routing are unverified. |
| Account/support | Account/activity/favorites/support screens and their `src/services/*` modules | Auth, customer, order, support and notification routes | Each account feature needs API-by-API and device validation. |

## Important tenant boundary

For authenticated tenant staff and partners, the Backend derives scope from the authenticated user. For public/customer catalog reads, the client-supplied branch header is a branch selector: middleware loads the branch and derives tenant scope from the database. This is safer than trusting a tenant ID from the app, but the public selector is not cryptographic proof that the customer’s exact coordinates were serviceable for that branch. A full serviceability-bound token or equivalent server-side context should be designed before claiming P0 tenant/branch completion. See `CUSTOMER_BACKEND_GAPS.md`.

## Not available from this workspace

Admin authoring UI, Vendor operations screens and Partner screens are external repositories and were not changed. Some requested catalog/homepage kinds and service workflows therefore cannot be verified end to end here.

## Third-pass update

POST /api/v1/serviceability/resolve now returns serviceabilityToken when a branch is available. Customer ServiceabilityService sends x-goocart-branch, x-goocart-service and x-goocart-serviceability for scoped requests. Backend src/index.ts verifies the signed proof before accepting a client-selected branch and rejects mismatched query/body branch IDs. This does not replace per-order address and inventory validation.

### Additional Customer change

Catalog cache update: src/store/useCatalogStore.ts clears banners on a new request and ignores outdated banner/coupon responses after the service or selected location changes.

## Fourth-pass update

Fourth pass: ServiceabilityService retains the existing POST resolve contract and signed headers. Its GET/POST service wrappers refresh context once after SERVICEABILITY_PROOF_REQUIRED, SERVICEABILITY_CONTEXT_INVALID, BRANCH_CLOSED, or BRANCH_UNAVAILABLE. Backend src/index.ts now rejects a signed branch after its service schedule closes. No new public endpoint was added.
