# Fresh365 Customer V05 Handover

## Changed

- `app/fresh365/index.tsx`: dynamic eligibility-aware discovery and Gold/Platinum comparison.
- `app/fresh365/subscribe.tsx`: four-step, backend-quoted purchase wizard with real Razorpay handoff.
- `app/fresh365/[id].tsx`: real household-member add flow and membership progress indicator.
- `src/services/Fresh365Service.ts`: explicit coordinate validation for Fresh365 product loading.

## Verification

TypeScript and lint passed. The app uses the deployed Fresh365 contracts and does not add fake endpoints or simulated payment/activation states.

## Next release checks

Run the Android build, sign in on a device, select a saved map address inside the active branch radius, test one Gold/Platinum quote, complete a controlled Razorpay payment, then verify the membership dashboard and delivery actions.
