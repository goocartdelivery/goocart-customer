# Goocart Customer

Expo (React Native) app for Goocart shoppers — food, grocery, mart, medicine, bike taxi, and parcel.

## Prerequisites

- Node.js 22+ recommended
- Expo CLI / EAS for device builds
- Running Goocart API (`goocart-server`)

## Setup

```bash
npm ci
cp .env.example .env
# Set EXPO_PUBLIC_API_URL for release builds (HTTPS). Dev can infer LAN host from Metro.
npx expo start
```

## Configuration

| Variable | Purpose |
|----------|---------|
| `EXPO_PUBLIC_API_URL` | Backend origin (required for standalone APK/AAB) |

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
