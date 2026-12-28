# Fresh365 Combo Details Implementation

Implemented `app/fresh365/plan/[id].tsx` as the reusable details screen for every published plan.

The screen renders only fields returned by the Fresh365 plan payload, including tier, package, price, validity, member limit, dietary classification, daily allowance, selectable products, fixed products, weekly products, complimentary products, egg/chicken benefits when published, cutoff, delivery frequency and branch distance.

The sticky Subscribe now action preserves the exact `plan._id` and sends it to onboarding. No prices, quantities or product benefits are hardcoded.
