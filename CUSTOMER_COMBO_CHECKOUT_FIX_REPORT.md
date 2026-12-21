# Vegetable combo checkout fix

Date: 2026-12-20. Scope: Customer application and Backend source. No production data, deployment, or push.

## Root cause

The Customer cart allowed a Pick-N combo to contain Vegetables products with different `Product.vendorId` values. The Admin combo save path checked that every product was a vegetable, but did not require one vendor, franchise, and branch. At checkout, the Backend correctly enforces one vendor per `ServiceOrder` and rejected the selected lines with `MULTI_VENDOR_CART` / “Place separate orders for different stores.” The Customer cart had discarded product vendor IDs, so it could not identify the conflict early. `Product` has no independent `storeId`; its `vendorId`, with `tenantId` and `branchId`, is the authoritative ownership used by order creation and vendor visibility. No synthetic store ID was added.

## Changes

- Backend `src/lib/comboOffers.ts`: Admin save validation now requires every combo pool product to have the same real vendor, franchise, and branch. It accepts ObjectId, string, and populated `_id` references consistently.
- Backend `src/routes/admin.ts`: an active combo cannot be saved with an incompatible existing pool merely by editing other fields.
- Backend `src/routes/customer.ts`: existing mixed-store combos receive `COMBO_STORE_MISMATCH` with the incompatible product names before any inventory reservation or Razorpay payment intent; ordinary mixed store carts identify incompatible products. COD retries use a customer-scoped idempotency key and payload hash.
- Backend `src/models.ts`: a partial unique index on customer and client idempotency key prevents duplicate store orders for the same COD checkout attempt.
- Customer `src/store/useStoreCartStore.ts`, `src/types/index.ts`, `src/utils/confirm.ts`: preserve real vendor metadata in new cart lines; adding an incompatible regular item asks whether to keep the existing cart or replace it; removing a combo leaves regular items intact.
- Customer combo and banner screens: prevent mixed-vendor combo selection and ask before replacing a cart from another store.
- Customer cart and `app/checkout/store.tsx`: flag incompatible owners early, recheck product ownership/availability against the selected branch catalog before order creation, place store errors beside the items, show the real vendor name where available, and use compact supported payment rows. The bill shows the combo discount as a green negative amount plus savings text.

## Request and server ownership

Before and after, the Customer sends `service`, `items` (`productId`, `quantity`, optional `variantId`), `comboOfferId`, exact `comboProductIds`, `address`, `paymentMethod`, and `idempotencyKey`. It does **not** send a fabricated `storeId`, `vendorId`, `tenantId`, or `branchId`. The app now retains vendor metadata locally for early checks. The Backend loads authoritative product, combo, branch, and pricing records, verifies one vendor and the exact Pick-N selection, and calculates the total. For COD it stores the idempotency key and request hash with the order.

## Evidence

Focused isolated Backend tests: **9/9 passed**. They cover ownership ID normalization, activation windows, exact Pick-N/quantities, the ₹260−₹61+₹30+₹10 = **₹239** fixture, same-store COD checkout, a repeated checkout returning the same order with two stock deductions total (one per product), and a legacy mixed-store combo rejected before reservation. The final complete Backend regression suite passed **81/81**. Customer `npx tsc --noEmit --incremental false` and `npm run lint` passed.

## Limits

Existing production combo records were not edited. Any currently published combo that spans vendors still needs an Admin correction before it can be purchased; the new Customer screen explains that condition. The current data model and API still support one combo pack per cart. Multiple same-store combos in one order require a separate API and billing upgrade. Android device, Razorpay test mode, Admin/Vendor visibility on a device, and visual screenshot QA remain blocked by the missing Firebase Android client for `com.goocart.customers` and the lack of a connected test device.

## Requested scenario matrix

| # | Scenario | Evidence / status |
| ---: | --- | --- |
| 01 | Single vegetable combo checkout | Backend HTTP integration passed with two selected vegetables; Android not run. |
| 02 | Exact Pick-N selection | Backend unit test passed; Android not run. |
| 03 | Combo plus same-store vegetables | Server supports same-vendor lines; dedicated integration and Android scenario not run. |
| 04 | Multiple same-store combos | Not supported by the current one-combo-per-cart API; requires the separate upgrade above. |
| 05 | Mixed-store products | Backend integration rejected a legacy mixed combo before reservation; Customer static checks passed. |
| 06 | Missing store reference | Ownership unit test rejects a missing vendor ID. |
| 07 | Populated store reference | Ownership unit test accepts populated `_id` and ObjectId/string forms. |
| 08 | Expired combo | Backend offer-window unit test passed. |
| 09 | Out-of-stock product | Existing inventory reservation tests passed; combo-specific device scenario not run. |
| 10 | Branch change | Customer rechecks current branch catalog at checkout; device scenario not run. |
| 11 | Previously persisted cart | Checkout resolves vendor IDs from the current catalog; device scenario not run. |
| 12 | COD checkout | Backend HTTP integration passed. |
| 13 | Online test payment | Not run; no Razorpay sandbox/device transaction was performed. |
| 14 | Duplicate checkout submission | Sequential COD retry integration passed; concurrent device taps not run. |
| 15 | Order visible in Admin | Order stored in Backend; Admin UI not run. |
| 16 | Order visible to correct Vendor | Stored `vendorId` asserted; Vendor UI not run. |
| 17 | Inventory deducted exactly once | Backend integration asserted one consumed reservation per selected product after retry. |
| 18 | Correct delivery charges | ₹30 asserted in Backend fixture. |
| 19 | Final amount ₹239 | Backend fixture passed. |
| 20 | Successful order confirmation | Backend returned the order; Android confirmation screen not run. |
