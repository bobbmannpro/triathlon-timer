# Timeathon Android app (Google Play)

Added 2026-12-16. Published by Bobby in his Play Console (Bobbmann Productions). Nobody else publishes it.

- A Trusted Web Activity: timeathon.com runs full screen in Chrome's engine, so Google sign-in, GPS, keep-screen-on,
  vibration and share work exactly as on the website. Website updates show up without a new app build.
- App id `com.bobbmann.timeathon`. Opens `https://timeathon.com/?app=android`, which hides the install bar,
  Subscribe, prices, promo codes and Manage subscription (Play payment rules).
- Built by GitHub Actions: "Android app (Play Store build)" on every push that touches `android/`. Without the key
  secrets it only checks the project compiles. Results also land on the commit as the check "timeathon-android: build".
- For every Android change, raise `versionCode` in `app/build.gradle` (Play refuses a repeat).

## Bobby's steps (in order)

1. **Upload key password.** Make a password of 20+ characters and keep it in your password manager. GitHub: this
   repo > Settings > Secrets and variables > Actions > New repository secret: `ANDROID_KEYSTORE_PASSWORD`.
2. **Make the upload key (once).** Actions > "Android upload key (run once)" > Run workflow. Download
   `timeathon-upload-key`, keep `timeathon-upload.jks` somewhere safe, paste the text inside
   `ANDROID_KEYSTORE_BASE64.txt` into a new secret `ANDROID_KEYSTORE_BASE64`, then delete the download from the run
   (this repo is public; the key file is locked by your password either way).
3. **Build the signed app.** Actions > "Android app (Play Store build)" > Run workflow. Download `timeathon-android`:
   the `.aab` goes to Play, the `.apk` installs straight on your phone.
4. **Play Console.** Create app: Timeathon, App, Free. Fill the store listing and App content forms from
   `store/LISTING.md`, with `store/app-icon-512.png` and `store/feature-graphic-1024x500.png`.
5. **First upload.** Testing > Internal testing > Create release > upload the `.aab`.
6. **Link the app to timeathon.com.** Play Console > Setup > App signing: copy the "App signing key certificate"
   SHA-256. Send it to Claude, who adds `.well-known/assetlinks.json` (with it and the upload key's SHA-256 from the
   build summary). Then deploy the website and check https://timeathon.com/.well-known/assetlinks.json opens.
   Until then the app shows a small address bar at the top.
7. **Production.** Google asked for 72 hours after the switch to an organization account (Dec 16), so the earliest
   send for review is Friday evening, December 18. Organization accounts don't need the 12-tester closed test.
