# Fresh365 navigation upgrade report

## Completed

- Replaced the bottom navigation’s Offers tab with a centre Fresh365 button:
  `Home | Search | Fresh365 | Orders | Profile`.
- Added an elevated green circular Fresh365 control with white border, label,
  press animation, active state, accessibility label and safe-area-aware tab
  bar sizing.
- Kept the Offers route and all offer/coupon APIs available through deep links,
  home sections, banners, product/restaurant cards, cart and checkout.
- Added a tab entry that opens the existing status-aware Fresh365 landing and
  membership screens instead of creating a mock subscription route.
- Existing `PENDING_PAYMENT`, `ACTIVE` and `PAUSED` subscriptions open the
  backend-driven membership screen. `EXPIRED` and `CANCELLED` memberships stay
  visible in discovery with explicit renewal/review actions, so the customer is
  never sent into a payment flow without seeing the membership state first.
- Fixed location-scoped product caching. Grocery, vegetables, mart, medicine
  and meat products/categories are now reloaded when the selected latitude,
  longitude or pincode changes; stale results from a previous branch are not
  reused.
- Refined Fresh365 plan and checkout presentation with tier badges, allowance
  chips, secure-payment messaging and clearer unavailable-location actions.
- Added native-rendered payment marks for UPI, Google Pay, PhonePe, Paytm,
  cards, net banking, wallets and cash-on-delivery across checkout and
  Fresh365 payment review.
- Added content-led Fresh365 visuals using the existing produce and basket
  assets on discovery, plan enrollment and active-membership dashboard cards.
- Made pending Fresh365 payment resumable across screen remounts using a local
  pending-subscription reference. The app can reopen Razorpay for the same
  Backend-created order instead of creating a duplicate subscription.

## Modified files

- `app/(tabs)/_layout.tsx`
- `app/(tabs)/fresh365.tsx`
- `app/(tabs)/home.tsx`
- `app/(tabs)/account.tsx`
- `app/fresh365/index.tsx`
- `app/fresh365/subscribe.tsx`
- `app/fresh365/[id].tsx`
- `src/components/PaymentMethodIcon.tsx`
- `src/components/AppStickyCartBar.tsx`
- `src/store/useServiceHomeStore.ts`

## Backend integrations reused

- `GET /api/v1/fresh365/subscriptions/me`
- `POST /api/v1/fresh365/eligibility`
- `GET /api/v1/fresh365/plans`
- Existing quote, subscription creation, Razorpay verification, calendar,
  delivery slots, skip, members, ledger, payment history and tracking APIs in
  `src/services/Fresh365Service.ts`.
- Razorpay is intentionally Backend-authoritative: the app receives the public
  `keyId`, order ID and amount from `POST /api/v1/fresh365/subscriptions/:id/payment-order`;
  the Razorpay secret and webhook secret are never bundled into the customer
  app.
- Product/category requests continue through
  `apiGetForService(...)`, which sends the selected coordinates and branch
  serviceability headers.

## Validation

- TypeScript: passed (`npx tsc --noEmit`)
- ESLint: passed (`npm run lint`)
- Contract smoke tests: passed (`npm run test:contracts`)
- Web export: passed (`npx expo export --platform web`, 51 static routes)
- Production build checks: passed on EAS with version code 19. Fresh AAB build
  `f10f2867-b905-4990-9e5f-4e779c6fc827` and APK build
  `6b0ed4b6-50ac-4a83-ae11-bce03f50928d` both finished successfully with the
  production/preview MSG91 environments injected.

Artifacts:

- `artifacts/GooCart-Customer-v1.0.6-build19.apk`
- `artifacts/GooCart-Customer-v1.0.6-build19.aab`

## Remaining gaps

- A real device/manual pass is still required for the five tab states, Android
  and iOS safe-area rendering, floating cart overlap, keyboard presentation,
  branch changes and Razorpay verification.
- Fresh365 availability, plans, prices, benefits, limits and activation remain
  backend-authoritative. The app intentionally shows an unavailable state when
  the selected coordinates have no eligible branch.
