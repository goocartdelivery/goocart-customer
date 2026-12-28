# Fresh365 Screen Flow

```text
Home
  -> Fresh365
    -> Published plan list
      -> /fresh365/plan/[planId]
        -> /fresh365/subscribe?planId=[planId]
          -> household -> address eligibility -> backend quote -> Razorpay
            -> verified payment -> /fresh365/[subscriptionId]
```

Back navigation retains the selected plan ID. A plan that is no longer published for the selected branch is rejected instead of being replaced with another plan.
