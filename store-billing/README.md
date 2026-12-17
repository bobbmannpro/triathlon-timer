# store-billing (2026-12-16)

In-app subscriptions for **Swim Meet Studio** and **Timeathon**: $15 a month or $100 a year,
sold inside the phone apps through Google Play and the App Store. The website keeps selling
the same plans through Stripe (the billing functions on Bobby's PC, `Claude Apps/timeathon-billing`).
Either one switches hosting on for the same account.

Nothing here is live. It runs only after the steps below, each one Bobby's to do.

## Plans (same IDs in Play Console and App Store Connect)

| App | Monthly $15 | Yearly $100 |
|---|---|---|
| Swim Meet Studio (`studio.swimmeet.app`) | `swim.host.monthly` | `swim.host.yearly` |
| Timeathon (`com.bobbmann.timeathon`) | `tri.host.monthly` | `tri.host.yearly` |

Play: one subscription per ID, each with one auto-renewing base plan (monthly or yearly).
Apple: one subscription group per app ("Hosting"), the two IDs inside it.

## What the functions write

`hostAccess/{uid}.store.{app} = { until, platform, plan, productId, cancels }` next to the
Stripe record `hostAccess/{uid}.stripe.{app}`. The top-level `until` (which the database rules
check) is kept at the latest live subscription. `storeTokens/{key}` remembers which account owns
each purchase, so one purchase can't unlock two accounts.

## Bobby's steps (in this order, when you say go)

1. **Play Console**, each app: Monetize › Subscriptions › create the two IDs above, $15 monthly and $100 yearly, then Activate.
2. **Play Console** › Users and permissions › invite the functions' service account
   (`PROJECT_ID@appspot.gserviceaccount.com`, or the one `firebase functions:list` shows) with "View financial data" and "Manage orders and subscriptions".
3. **Google Cloud** › Pub/Sub › create topic `play-billing`; give `google-play-developer-notifications@system.gserviceaccount.com` the Publisher role on it.
   Then Play Console › Monetization setup › Real-time developer notifications › topic `projects/PROJECT_ID/topics/play-billing` (both apps).
4. **App Store Connect**, each app: Paid Apps agreement, banking and tax done; Subscriptions › group "Hosting" › the two IDs, $15.00 and $100.00 price points (or the closest Apple offers).
5. **App Store Connect** › App Information › App Store Server Notifications › Version 2, production and sandbox URL:
   `https://us-central1-PROJECT_ID.cloudfunctions.net/appleNotify`
6. Put each app's numeric Apple ID (App Store Connect › App Information) in `store-billing/.env`:
   ```
   APPLE_APP_ID_SWIM=
   APPLE_APP_ID_TRI=
   ```
   (Not secret. No keys or passwords are needed: Google uses the service account, Apple signs its own messages.)
7. From this folder on the PC: `npm install`, then `firebase deploy --only functions:store-billing`.
   That deploy also adds `adminUsers` (2026-12-17), which fills the Admin page's People tab with every account that has signed up. The admin page also needs the new database rules: from the triathlon-timer folder, `firebase deploy --only database`.
   This codebase is separate, so it never removes the Stripe functions.
8. Turn the buttons on: `STORE_LIVE = true` in each app's index.html (and `BILLING_LIVE = true` for the website), after a test purchase with a Play license tester and an Apple sandbox account.
