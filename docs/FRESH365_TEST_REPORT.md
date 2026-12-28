# Fresh365 Test Report

## Automated checks

- TypeScript: passed with `tsc --noEmit`
- ESLint: passed for the modified Fresh365 screens
- Git diff whitespace check: passed

## Scenarios covered by implementation

- Exact plan ID is passed from Home to details and onboarding.
- Unknown/unpublished plan IDs do not fall back to another plan.
- Gold and Platinum tabs are separated.
- Packages are ordered Duo, Family, Plus and Grand.
- Optional published benefit groups render only when present.
- Sticky subscription action includes the server price.

Native device payment and live backend publication tests still require a connected device and authenticated environment.
