# Timeathon iPhone app

Added 2026-12-16. Published by Bobby under his own Apple Developer account. Nobody else publishes it.

- This folder holds only the settings. The Xcode project is made fresh on every build by GitHub Actions
  ("iPhone app (TestFlight build)", `.github/workflows/ios-build.yml`) on a Mac runner, so no Mac is needed.
- The app is a native shell (Capacitor 7) that opens https://timeathon.com/?app=ios, so website updates show up
  without a new app build. A new build is only needed when this folder changes.
- App id: `com.bobbmann.timeathon` (same as Android). Icon: `AppIcon-1024.png`, the lap-ring logo from
  `timeathon-brand/assets/app-icon-1024.png`.
- Phone features the page can use (`native/TMViewController.swift`), only from timeathon.com:
  - keep the screen on while a race clock, splits or a GPS ride/run is running
  - haptic taps on split taps and finishes (also `Capacitor.Plugins.Haptics`)
  - the iPhone share sheet for results and certificate links
  - GPS (ride/run now and the route map), camera and photo picks, with the permission wording in the workflow
- Every push that touches `ios/` runs a compile check with no signing and takes screenshots on a virtual iPhone.
  Uploading to TestFlight is a manual run with "Upload to TestFlight" ticked, and needs four repo secrets that
  Bobby enters: `APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8`.

Known limits:
- "Sign in with Google" can't work inside an iPhone app's web view (Google blocks it). Email and password,
  and Sign in with Apple, work. The page hides the Google button when it sees `app=ios`.
- Apple's rules mean the app can't send people to Stripe to pay for hosting. The page hides Subscribe, prices
  and promo-code entry when it sees `app=ios` or `app=android`; hosts who already pay or have a code still host.

## Bobby's steps (in order)

1. **Apple API key.** App Store Connect > Users and Access > Integrations > App Store Connect API > Team Keys >
   generate a key with the Admin role (the Zoned In key works too, if you still have its .p8 file).
2. **GitHub secrets** (this repo > Settings > Secrets and variables > Actions): `APPLE_TEAM_ID`, `ASC_KEY_ID`,
   `ASC_ISSUER_ID`, `ASC_KEY_P8` (the whole .p8 file). Secrets are per repo, so Zoned In's don't carry over.
3. **App record.** App Store Connect > Apps > + New App: iOS, name Timeathon, bundle ID `com.bobbmann.timeathon`
   (register it first under Certificates, Identifiers & Profiles > Identifiers if it isn't in the list), SKU `timeathon`.
   If you already made a Timeathon bundle ID on Dec 8, tell Claude its exact name and the app switches to it.
4. **Upload.** Actions > "iPhone app (TestFlight build)" > Run workflow with "Upload to TestFlight" ticked.
5. **Store page.** Fill it from `store/LISTING.md`, add screenshots, add the reviewer sign-in, then send for review
   once you're happy with TestFlight.
