# Customer Development Progress

## Current pass

- Audited the customer app against the supplied customer-app requirements.
- Mapped existing customer API integrations and confirmed that dynamic service availability, catalog, banners, coupons, orders, addresses, support, ratings and push registration already have app flows.
- Confirmed that app requests currently do not attach `x-goocart-branch`.
- Confirmed that the backend source accepts a branch header for tenant scoping but exposes no customer endpoint to resolve a branch from selected coordinates.
- Recorded the chosen resolution behavior: nearest active branch from selected coordinates.

## Blocked next implementation step

The customer flow cannot select or attach a branch until the backend provides the nearest-branch resolver contract and serviceability rules. Once that endpoint is available, wire location selection to resolution, persist the resolved branch ID for the active location, attach `x-goocart-branch` to scoped requests, refresh location-dependent catalog/configuration data, and revalidate availability at checkout.
