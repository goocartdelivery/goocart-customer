# Customer remaining gaps

Date: 2026-12-20. Detailed feature states and source references are in `docs/CUSTOMER_IMPLEMENTATION_TRACKER.md` and `docs/CUSTOMER_BUTTON_TEST_MATRIX.md`.

| Area | Current state | Dependency / next evidence |
| --- | --- | --- |
| C01 quality/config | Static checks verified; Expo Doctor 18/18. | Repeat after the matching Firebase file is installed. |
| C02–C03 tenant and branch serviceability | Signed context, client retry, schedule checks and stale response guards exist; native behavior unverified. | Connected device and six-service QA; coordinated Backend rollout. |
| C04–C20 service workflows | Implementation varies by feature; no complete six-service native pass. | Run all related matrix cases, including controlled payments and refunds, with isolated QA data. |
| C21 notifications | Code exists; physical push and routing unverified. | Device token, provider configuration, and genuine device test. |
| C22 local Android execution | SDK/Gradle present; native build is broken by Firebase package mismatch. | Matching `google-services.json` for `com.goocart.customers`. |
| C23 device QA | 0/35 cases executed. | Authorized connected Android device or functioning emulator; screenshots and sanitized logs. |
| C24 visual redesign | Source changes exist, but full-screen visual verification is incomplete. | Device screenshots across supported screen sizes. |
| C25 release | Not ready. | Resolve above, complete payment/OTP/push checks, coordinate strict branch-proof rollout. |

No application workflow was removed. No Backend source changed in this pass, so the Backend regression suite was not rerun. No code was pushed or deployed.
