# GooCart Customer — Verified Product Ratings & Reviews V02

## Implemented

- Added a typed review client for product, vendor, customer-history, create, photo, edit, delete, helpful-vote and report endpoints.
- Added short-lived product/vendor review caching, request de-duplication and cache invalidation after mutations.
- Added rating average, approved count, distribution, verified-purchase labels, review photos, vendor responses, sorting and helpful/report actions to product detail surfaces.
- Added ratings and “No ratings yet” states to food, grocery, vegetable, mart, medicine and other store product cards.
- Added `/reviews/product/[id]` for the complete review view.
- Added `/reviews/mine` with moderation status, product/service information, edit, delete, cursor pagination and retry handling; linked it from Profile.
- Extended the delivered food-order rating flow with per-product 1–5 star reviews, optional text and feedback tags while preserving restaurant and delivery-partner ratings.
- Added a delivered service review flow for Bike Taxi, Parcel and other service orders at `/reviews/service/[id]`.
- Added Fresh365 delivery review submission support through the same review API contract.
- Added pending-moderation confirmation and duplicate-safe UI state after successful submission.

## API contracts used

`GET /api/v1/customer/reviews/product/:id`, `GET /api/v1/customer/reviews/vendor/:id`, `GET /api/v1/customer/reviews/mine`, `POST /api/v1/customer/reviews`, `POST /api/v1/customer/reviews/photo`, `PATCH /api/v1/customer/reviews/:id`, `DELETE /api/v1/customer/reviews/:id`, `POST /api/v1/customer/reviews/:id/helpful`, and `POST /api/v1/customer/reviews/:id/report`.

## Validation

- TypeScript: passed (`npx tsc --noEmit`).
- Contract checks: passed (`npm run test:contracts`).
- ESLint: passed with the existing `LeafletMapPicker` hook-dependency warning removed from the review changes; no review-related lint errors remain.

## Remaining integration note

The review upload service is wired to the authorized S3 upload endpoint. The current dependency set does not include an image-library picker, so the UI does not request gallery permissions yet. Add the Expo-compatible image-picker package in the build environment before exposing a native “Add photo” button; review submission and all non-photo review functionality do not depend on it.

No backend data, ratings, counts or reviews are hardcoded, and no deployment or git push was performed.
