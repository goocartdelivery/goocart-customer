# Fresh365 customer verification

## Automated checks

`npm run test:contracts` passed all 8 checks:

- Fresh365 centre tab is present;
- Offers remains a deep-link route;
- Fresh365 enrollment is idempotent;
- web storage avoids native SQLite;
- global error boundary is mounted;
- notification inbox is routed;
- location-scoped catalog requests exist;
- payment provider secrets are not bundled.

## Manual verification still required

- authenticated Android/iOS checkout with a paid subscription;
- authenticated Android/iOS checkout with a targeted free-subscription coupon;
- failed payment and retry;
- subscription activation and delivery updates from the live backend;
- pause/resume/renew/cancel permissions;
- offline and slow-network states;
- accessibility pass on the four checkout steps.

The repository's lint/typecheck commands were started locally but did not complete within the available run window, so they are not reported as passing.
