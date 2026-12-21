# Database Audit

Audit date: 2026-12-19. Schema/source review only. No MongoDB connection, data read/write, migration, seed, wipe or index build was performed.

## Storage model

MongoDB is accessed with Mongoose 8; schemas are centralized in Backend src/models.ts. Most domain schemas use timestamps and disable Mongoose's version key. Addresses and order line/status data are embedded; users, products and orders are top-level entities.

Tenant scope uses optional tenantId and branchId fields on selected existing schemas to preserve legacy compatibility. Legacy null ownership is not automatically equivalent to shared/global data. Request scope uses AsyncLocalStorage in Backend src/lib/tenantContext.ts; middleware derives authenticated scope and resolves a customer/public branch in src/index.ts:77-139. Mongoose query/write/aggregate guards apply to a selected list in src/models.ts:1880-1961.

## Models found

| Model | Purpose / key fields | Scope observation |
|---|---|---|
| User | Login identity, role, phoneScope, address book, vendor/partner profile, approval/status, location, tenant/branch/city, assigned branches | Tenant fields are present; user self/ownership exceptions exist in query guard. Customer-to-branch policy is incomplete. |
| Session | Hashed session token, owner, expiry/revocation | User bound, no tenantId; expiry TTL index. |
| Otp | Hashed code, identifier/purpose, attempt/consumption and expiry state | Identity-bound, no tenantId; expiry TTL index. |
| Role | Role/capability records | Platform-level; no tenant field found. |
| Restaurant | Food vendor, owner, address/location, status, hours, pricing/settlement settings | tenantId/branchId/cityId and guard; slug uniqueness currently global. |
| FoodItem | Restaurant menu, price/options/add-ons, category and availability | tenant/branch fields and guard; slug uniqueness currently global. |
| Coupon | Service/discount/target/validity/usage rules | tenant field and guard; code uniqueness currently global. |
| Order | Food order, item/bill snapshots, status/events, customer/vendor/partner, delivery offer, payment, branch/config | tenant/branch/city and guard; order number global unique; idempotency/payment ID partial unique indexes. |
| Setting | Legacy key/value platform settings | Singleton/global; no tenantId found. |
| PlatformConfiguration | Versioned global configuration | Platform scope. |
| ServiceConfig | Global enabled service switches | Singleton/global. |
| VendorSettlement | Vendor payout entries, frequency and allocations | tenant field and guard; recorded payout is not provider-confirmed transfer. |
| PartnerSettlement | Partner payout entries and allocations | tenant field and guard; complete partner settlement/incentive flows remain incomplete. |
| AuditLog | Actor/action/entity, before/after, changed fields/request ID | tenant field and guard; sensitive-field redaction/coverage need runtime review. |
| Counter | Atomic number sequences | Global singleton; numbering semantics across tenants need policy. |
| DeviceToken | User, push token, platform, app type, active status | User-linked, no tenant/branch; unique token. |
| Notification | User, title/body/data/channel/read state | User-linked, no tenant/branch. |
| PushCampaign | Campaign content, image, offer, deep link, audience, schedule/status, Expo results | No tenant/branch; audiences are platform-wide. |
| Product | Multi-service product, service/vendor, price/MRP/unit/variants/category/stock | tenant/branch fields and guard; stock is quantity plus reservation, not ledger. |
| CatalogCategory | Service subcategory label/image/sort | tenant field and guard; unique index excludes tenantId. |
| CatalogServiceCategory | Top-level service shelf label/image/sort | tenant field and guard; key unique globally. |
| Banner | Service banner/image/order and offer payload | tenant/branch fields and guard. |
| ComboOffer | Service combo configuration and product items | tenant/branch fields and guard. |
| ServiceOrder | Store, bike taxi, parcel and other service order, customer/vendor/partner, total/payment/details and snapshots | tenant/branch and guard; part of schema is Mixed details. |
| PaymentIntent | Customer/scope/idempotency, amount, provider IDs, reservations and resource status | No tenant/branch fields; customer link exists, but tenant financial attribution/reconciliation needs policy. |
| VendorOffer | Vendor-specific offer/code/discount | tenant field and guard; unique vendor/code. |
| PricingRule | Configurable price rule | tenant field and guard. |
| PricingSettings | Legacy platform pricing | No tenant field found; separate from inherited config. |
| Reservation | Inventory reservation status, expiry and references | tenant/branch and guard; operational sweep/concurrency behavior requires verification. |
| OrderRating | Order/customer rating | tenant/branch and guard; one per order/customer. |
| SupportTicket | Ticket, customer/order, reason/status/content | tenant/branch and guard; agent privacy access needs tests. |
| UserSearchHistory | Customer query history | User-linked, no tenant field found. |
| UserBehaviorEvent | Customer behavior events | User-linked, no tenant field found; audience use needs scope policy. |
| RecSettings | Recommendation settings | Appears platform/config scoped. |
| Tenant | Unique tenant ID, status, plan/subscription, enabled services, location/config/version | Platform control-plane record. |
| Branch | Tenant/city, status, address, location point, config | Tenant-owned; no polygon/pincode coverage field or geo index found. |
| City | Tenant-owned name/status/config | No boundary/geofence fields found. |
| TenantConfigHistory | Tenant/scope/version/config/actor/time | Tenant-keyed version history. |
| SubscriptionPlan | Code, status, services/features/limits and nominal price/billing interval | Plan metadata exists; billing collection is not implemented by this model. |

## Indexes and integrity observations

Source-defined examples:

- User uses sparse unique username, compound phoneScope+phone uniqueness, 2dsphere location and partner readiness/location indexes.
- Session and Otp use TTL indexes.
- Restaurant and FoodItem use text indexes and global unique slug.
- Coupon has global unique code and service/active lookup.
- Order has customer/date, restaurant/status/date, delivery-offer expiry, partial unique Razorpay payment ID and partial customer/idempotency key.
- Product uses service/category lookup.
- CatalogCategory unique index is service+key; CatalogServiceCategory key is globally unique. Neither compound includes tenantId.
- PaymentIntent has unique customer/scope/idempotency key and TTL cleanupAt.
- Reservation has status/expiry; OrderRating unique order/customer.
- TenantConfigHistory is unique tenant/version; City and Branch names are unique within tenant.

These are Mongoose declarations, not proof of production index state or successful index creation. Data collisions and rollout impact were not checked.

## Tenant guard limitations

Backend src/models.ts:1880-1961 guards User, Restaurant, FoodItem, Coupon, Order, Product, CatalogCategory, CatalogServiceCategory, Banner, ComboOffer, ServiceOrder, VendorOffer, PricingRule, Reservation, AuditLog, OrderRating, SupportTicket, VendorSettlement and PartnerSettlement schemas. The guard only injects scope when the schema defines tenantId.

- PaymentIntent, DeviceToken, Notification, PushCampaign, Counter, platform config and user behavior/history have no tenantId identified. User-bound access may be enough for some, but campaign targeting and financial attribution require explicit policy.
- Direct collection queries, workers, socket room membership, exports and raw aggregation operations may run outside request context.
- Shared catalog reads can inherit tenantId-null rows; intended shared content and write restrictions need tests.
- Branch predicates depend on model fields, role and assignments. Test every branch admin/vendor/partner/customer route.
- Mixed configuration/order details ease backward compatibility but weaken database-level shape validation.

## Migration review

Backend scripts include scripts/migrate-phone-scopes.mjs. It defaults to dry-run and requires an explicit apply flag to populate phoneScope and replace the global unique phone index. No tenant ownership backfill or general migration framework was found. Backend docs/DATABASE_SCHEMA.md warns that null tenantId is unmapped and ownership must come from an authoritative source.

Before franchise data is moved or traffic enabled, a separate approved plan should include backup/restore proof, ownership mapping, dry-run counts, uniqueness collision analysis, idempotent batches, reversible steps, reference/financial reconciliation and cross-tenant tests. This audit executed none of those operations.

## Database feature classifications

- **Implemented but unverified:** Mongoose schemas exist for User, Session, Otp, Role, Restaurant, FoodItem, Coupon, Order, Setting, PlatformConfiguration, ServiceConfig, VendorSettlement, PartnerSettlement, AuditLog, Counter, DeviceToken, Notification, PushCampaign, Product, CatalogCategory, CatalogServiceCategory, Banner, ComboOffer, ServiceOrder, PaymentIntent, VendorOffer, PricingRule, PricingSettings, Reservation, OrderRating, SupportTicket, UserSearchHistory, UserBehaviorEvent, RecSettings, Tenant, Branch, City, TenantConfigHistory and SubscriptionPlan. Their existence is verified from source; deployed collections and data are not.
- **Partially implemented:** tenant ownership and query protection exist only on selected models; optional/null ownership remains; settlement and payment data do not provide a complete franchise ledger.
- **Missing:** tenant ownership backfill/migration, full branch boundary geometry and a validated database-wide migration framework were not found.
- **Requires upgrade:** global unique indexes for common tenant-owned identifiers and unscoped campaign/payment attribution need policy and migration review.
- **Broken:** no source-level schema defect was established by this read-only review. Index state and runtime behavior remain unverified.
