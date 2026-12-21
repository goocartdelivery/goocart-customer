# Customer release readiness — fourth pass

**Not ready for release.** The current Android native build is blocked by a Firebase client package mismatch. No fresh APK was produced, and none of the 35 device scenarios or payment-provider flows ran on an Android device.

The Customer app now deduplicates concurrent serviceability resolution, avoids caching unavailable branches, and retries one time after an expired/invalid proof or a branch that has closed or become unavailable. Backend signed proof tests and food checkout tests pass. The Backend also rechecks branch operating hours for signed context. These checks do not establish full route-by-route ownership or every service workflow.

Before release: provide a Firebase JSON for `com.goocart.customers`, build the native app, test it on a connected Android device, complete the 35-case interaction matrix, verify Razorpay in authorized sandbox mode, verify push and GPS, complete the remaining C01–C25 feature gaps, and coordinate the Backend proof change with a new Customer build. Older Customer builds that send an unsigned branch ID will receive 403 from the updated Backend. No deployment was performed.

No screenshots or live transaction evidence exists in this pass.

## Coordinated rollout and rollback plan

1. Correct the Firebase Android client and complete native QA in a non-production environment. Release a new Customer build first: it accepts both the existing resolver response (without a proof) and the new response (with a proof).
2. Confirm customers have moved to the new build, or apply a supported minimum-app-version gate before deploying strict Backend proof enforcement. The updated Backend returns 403 for older builds that send only `x-goocart-branch`.
3. Deploy the Backend through its normal health-checked release path, monitor serviceability resolution failures, branch-context 403s and order conversion, then confirm all six services on the new app.
4. If branch-context errors rise, roll back the Backend to the previous version. The new Customer build remains compatible with the older resolver because the proof header is optional when the older response has no token. Investigate before redeploying.

No rollout or rollback action was executed in this pass.
