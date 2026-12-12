# Anëtari QA for iOS

A native iOS shell, built with Capacitor, that opens the fictional-data QA deployment of the platform so it can be tested on iPhone and iPad through TestFlight. It is the same concept as the web app: test data only, no real payments, no real personal data.

## What the app is

- It opens one deployment, by default the Node runtime at `https://mediumseagreen-ferret-808197.hostingersite.com`. That runtime signs people in with email and password, which works inside the app. The Sites runtime relies on ChatGPT identity headers and does not work here.
- Links to any other host open in Safari.
- If the deployment cannot be reached, the app shows a local page in Albanian with a button to try again.
- Inside the app, every CSV export and the contribution receipt open the iOS share sheet, which offers Save to Files and Print. A web view cannot download or print on its own. In a browser nothing changes.
- The app holds no credentials, keys or test accounts. People sign in with their QA accounts as they do on the web.

The name on the home screen is "Anëtari QA". The icon is the white V on the logo red, drawn by `scripts/make-assets.py` from `public/vv-logo.png`.

## What Apple needs once

- An Apple Developer Program membership, and its ten-character Team ID (Membership details in the developer account).
- A bundle ID registered under Certificates, Identifiers and Profiles, for example `org.yourdomain.anetari.qa`.
- An app record in App Store Connect (Apps, then the plus button, then New App) that uses that bundle ID. The upload is refused until it exists.
- An App Store Connect API key with the Admin role (Users and Access, then Integrations, then App Store Connect API). The build uses it to create the signing certificate and profile, and to upload. Keep the downloaded `.p8` file somewhere safe; Apple shows it only once.

## What GitHub needs once

Under the repository's Settings, then Secrets and variables, then Actions:

- Secret `APP_STORE_CONNECT_KEY_ID`: the key ID shown next to the API key.
- Secret `APP_STORE_CONNECT_ISSUER_ID`: the issuer ID shown above the list of keys.
- Secret `APP_STORE_CONNECT_KEY_P8`: the full text of the `.p8` file, including the BEGIN and END lines.
- Variable `APPLE_TEAM_ID`: the Team ID.
- Variable `IOS_BUNDLE_ID`: the bundle ID registered above.
- Variable `IOS_APP_URL`, optional: another https deployment for the app to open.

## Building for TestFlight

The workflow `.github/workflows/ios-testflight.yml` runs on a GitHub macOS runner with Xcode 26. App Store Connect has accepted only Xcode 26 builds since April 2026. It installs the shell, points it at the deployment, signs with the API key and uploads. Start it in either of these ways:

- From the Actions tab, choose "iOS TestFlight" and Run workflow. GitHub offers this button only once the workflow is on the default branch.
- Push a tag whose name starts with `testflight-` on any commit that contains the workflow, for example `git tag testflight-2026-12-13 && git push origin testflight-2026-12-13`.

Each run uploads a new build, numbered with the run number. App Store Connect needs a few minutes to process it. After that:

- Internal testers (people on the App Store Connect team) can install it from the TestFlight app straight away.
- External testers need Apple's Beta App Review first. The app carries the name and logo of a real political movement, and Apple asks for proof of the right to use them. Reviewers can also turn down an app that only shows a website. Internal testing has no review.

## Building on a Mac instead

- Install Node 24 and Xcode 26.
- In `ios-app`, run `npm ci`, then `npm run sync`, then `npm run open`.
- In Xcode, select the App target. Under Signing and Capabilities, choose your team and change the bundle ID.
- Choose Product, then Archive, then Distribute App, then TestFlight and App Store.

## What testers should check

- Signing in and out as a member and as an administrator, and staying signed in after closing the app.
- The top and bottom of each screen on phones with a notch and a home indicator, in portrait and landscape.
- The offline page: turn on airplane mode, open the app, then try again once the network is back.
- A CSV export from the console and the contribution receipt: both should open the share sheet, and Print should work from there.
- Links to other sites open in Safari, not inside the app.

## Changing the app

- Address: set `IOS_APP_URL` for the workflow, or run `IOS_APP_URL=https://… npm run sync` locally. Only an https origin without a path is accepted.
- Icon and launch image: replace `public/vv-logo.png` or edit `scripts/make-assets.py`, then run `python3 scripts/make-assets.py` with Pillow installed.
- Version: `MARKETING_VERSION` in the Xcode project. The build number comes from the workflow run.
- After upgrading Capacitor or adding a plugin, run `npm run sync` and commit the changes under `ios`.
