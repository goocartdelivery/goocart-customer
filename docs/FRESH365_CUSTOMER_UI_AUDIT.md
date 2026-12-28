# Fresh365 Customer UI Audit

## Scope

This audit covers the Fresh365 customer plan discovery, combo details and subscription onboarding flow.

## Findings and fixes

| Area | Before | Current behavior |
|---|---|---|
| Home View plan | Opened onboarding immediately | Opens the exact published plan details route |
| Selected plan | Onboarding could fall back to the first plan | Missing or unpublished IDs now show an explicit error |
| Package order | Depended on API order | Duo, Family, Plus and Grand are ordered consistently |
| Benefits | Only a short allowance summary was visible | Dedicated details sections render published entitlements and quantities |
| Branch eligibility | Checked during Home/onboarding | Rechecked when the detail screen loads |
| Payment | Backend quotation and verified Razorpay flow | Existing server-authoritative flow is preserved |
