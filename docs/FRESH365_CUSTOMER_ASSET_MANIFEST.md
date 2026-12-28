# Fresh365 Customer Asset Manifest

No new binary assets or credentials were added in V05. The UI uses the existing GooCart theme, typography and remote product images returned by the Backend. This keeps plan and product imagery editable from Admin and avoids shipping stale promotional artwork.

Existing implementation references:

- `src/components/RemoteImage.tsx` for safe remote image rendering.
- `src/theme/*` for the shared GooCart visual system.
- `app/fresh365/index.tsx` and `app/fresh365/[id].tsx` for Fresh365 presentation.
