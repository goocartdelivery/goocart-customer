# Customer App Audit

## Scope

This audit compares the Expo customer app and the current centralized backend interfaces with the customer-app requirements in the supplied Goocart prompt. It is a source review, not a production security or runtime audit.

## Current app

- Expo SDK 54, React Native 0.81, Expo Router 6, TypeScript.
- One customer app with home, category/search, food, store services, cart/checkout, activity, order tracking, account, saved locations, rides and parcel flows.
- API calls use a shared envelope-aware client with bearer-token support and request timeouts.
- Order prices are re-derived by backend order endpoints; the app submits product identifiers and quantities for food orders.
- Products, restaurant catalogs, banners, coupons, pricing, addresses, service orders, support tickets, ratings and push device registrations have API integrations.

## Requirement coverage found

- Authentication, profile, saved addresses, catalog browsing, restaurant discovery, cart, checkout, coupons, service orders, order history/tracking, support tickets, ratings and push registration are present in the codebase.
- Service availability is read from the customer services API and disabled services are omitted from the service tabs.
- Homepage banners and coupons are loaded from backend catalog endpoints.
- Restaurant discovery sends the selected coordinates to the restaurant listing and search APIs.
- Server-side order creation remains authoritative for totals and offer validation.

## Blocking integration gap

The current backend scopes public catalog requests to a branch only when `x-goocart-branch` (or a `branchId` query/body field) is supplied. The customer app does not send this header, and the backend source currently exposes no customer endpoint that resolves a selected latitude/longitude to an active branch. Without that mapping, the app cannot reliably load the selected franchise's branch-scoped catalog/configuration or validate availability for a location.

The requested flow is nearest active branch resolution from the customer's selected coordinates. The backend needs to expose that resolution contract, including how it determines serviceability, before the app can wire it safely.
