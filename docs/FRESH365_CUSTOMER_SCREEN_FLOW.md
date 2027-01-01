# Fresh365 customer screen flow

1. **Fresh365 tab**: open the Fresh365 landing page from the tab bar.
2. **Plan selection**: load published plans, inspect benefits and choose a plan.
3. **Household**: add or edit household members and continue only with valid data.
4. **Address**: select a saved address or choose a location, then verify serviceability.
5. **Review and payment**: apply a coupon, show the server-calculated total, and either activate a zero-total subscription or open the Razorpay checkout for the remaining amount.
6. **Membership dashboard**: view the active subscription, remaining days, allowance, next delivery, calendar, deliveries, benefits and management actions.

Every step has loading, empty/error handling and uses the selected location/franchise scope. No payment amount is trusted from the client.
