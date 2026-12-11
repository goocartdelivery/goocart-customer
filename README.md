# Goocart Customer

Expo (React Native) app for Goocart shoppers — food, grocery, mart, medicine, bike taxi, and parcel.

## Prerequisites

- Node.js 22+ recommended
- Expo CLI / EAS for device builds
- Network access to the Goocart production API (or a local API override)

## Setup

```bash
npm ci
cp .env.example .env
# EXPO_PUBLIC_API_URL defaults to the production API; change it for local/staging work.
npx expo start
```

## Configuration

| Variable | Purpose |
|----------|---------|
| `EXPO_PUBLIC_API_URL` | Backend origin; defaults to `https://api.goocartindia.com` |
| `EXPO_PUBLIC_ADMIN_CATALOG_ORDERING` | Set to `true` only after the backend catalog ordering routes are deployed; otherwise Food cuisines continue to come from live restaurant records without calling unsupported routes. |

See `src/config/environment.ts` for resolution order.

## Android releases

- Docs: `ANDROID_BUILD.md`, `ANDROID_RELEASES.md`
- Script: `scripts/build-android.ps1` (customer app at repo root)

```powershell
.\scripts\build-android.ps1 -Artifact apk -ApiUrl https://api.your-domain.com
```

## Related repos

- `goocart-server` — Express + MongoDB API
- `goocart-admin` — Next.js operations console
- `goocart-vendor` — Vendor Expo app
- `goocart-partner` — Delivery partner Expo app
