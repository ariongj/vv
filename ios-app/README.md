# Anëtari QA for iOS

A native iOS shell, built with Capacitor, that opens the fictional-data QA deployment of the platform so it can be tested on iPhone and iPad through TestFlight. It is the same concept as the web app: test data only, no real payments, no real personal data.

## What the app is

- It opens one deployment, by default the Node runtime at `https://mediumseagreen-ferret-808197.hostingersite.com`. That runtime signs people in with email and password, which works inside the app. The Sites runtime relies on ChatGPT identity headers and does not work here.
- Links to any other host open in Safari. Pages of the platform that the site opens in a new tab, such as the terms behind the consent boxes of the application form, open in a sheet inside the app instead, so the form behind them stays as it was.
- If the deployment cannot be reached, the app shows a native screen in Albanian with a button to try again. Trying again reopens the page that failed with the session intact; a form that could not be sent is not sent again, its page is shown instead. When the page before is still intact there is also a way back to it. The sheet for new-tab documents shows the same screen when it cannot load.
- Inside the app, every CSV export and the text copy of the contribution receipt open the iOS share sheet, which offers Save to Files, Mail and the other apps. A web view cannot download on its own. The receipt's Print button opens the iOS print dialog, which also saves a PDF. In a browser nothing changes.
- The app follows the phone's light or dark appearance where the site does, up to 760 points wide, and stays light when wider, as the site does on iPad. It keeps the page clear of the notch and the home indicator in both orientations.
- The app holds no credentials, keys or test accounts. People sign in with their QA accounts as they do on the web.

The name on the home screen is "Anëtari QA". The icon is the white V on the logo red, drawn by `scripts/make-assets.py` from `public/vv-logo.png`.

## What Apple needs once

- An Apple Developer Program membership, and its ten-character Team ID (Membership details in the developer account).
- A bundle ID registered under Certificates, Identifiers and Profiles, for example `org.yourdomain.anetari.qa`.
- An app record in App Store Connect (Apps, then the plus button, then New App) that uses that bundle ID. The upload is refused until it exists.
- An App Store Connect API key of the Team type with the Admin role (Users and Access, then Integrations, then App Store Connect API, then Team Keys). An individual key or a lower role cannot create the distribution certificate. The build uses the key to sign with a distribution certificate that Apple keeps in the cloud, to create the App Store profile, and to upload. No device has to be registered and no certificate has to be exported from a Mac. Keep the downloaded `.p8` file somewhere safe; Apple shows it only once.

## What GitHub needs once

Under the repository's Settings, then Secrets and variables, then Actions:

- Secret `APP_STORE_CONNECT_KEY_ID`: the key ID shown next to the API key.
- Secret `APP_STORE_CONNECT_ISSUER_ID`: the issuer ID shown above the list of keys.
- Secret `APP_STORE_CONNECT_KEY_P8`: the full text of the `.p8` file, including the BEGIN and END lines.
- Variable `APPLE_TEAM_ID`: the Team ID.
- Variable `IOS_BUNDLE_ID`: the bundle ID registered above.
- Variable `IOS_APP_URL`, optional: another https deployment for the app to open.

## Building for TestFlight

The workflow `.github/workflows/ios-testflight.yml` runs on a GitHub macOS runner with Xcode 26. App Store Connect has accepted only Xcode 26 builds since April 2026. It installs the shell, points it at the deployment, archives the app without signing, then signs it for distribution with the API key and uploads it. Start it in either of these ways:

- From the Actions tab, choose "iOS TestFlight" and Run workflow. GitHub offers this button only once the workflow is on the default branch.
- Push a tag whose name starts with `testflight-` on any commit that contains the workflow, for example `git tag testflight-2026-12-13 && git push origin testflight-2026-12-13`.

Each run uploads a new build, numbered with the run number and the attempt, such as `42.1`. A re-run of a failed run gets a higher number on its own. A build uploaded by hand from a Mac needs a build number above the last one from the workflow. App Store Connect needs a few minutes to process a build. After that:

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
- The offline screen: turn on airplane mode, open the app, then try again once the network is back. Do the same while signed in and moving between pages: trying again should keep you signed in, and the way back should return to the open page.
- A CSV export from the console and the text copy of the contribution receipt: both should open the share sheet. The receipt's Print button should open the print dialog.
- The terms, privacy notice and code of conduct links on the consent step of the application form open in a sheet, and closing it leaves the form as it was.
- Links to other sites open in Safari, not inside the app.
- Light and dark appearance.

## Changing the app

- Address: set `IOS_APP_URL` for the workflow, or run `IOS_APP_URL=https://… npm run sync` locally. Only an https origin without a path is accepted.
- Icon and launch image: replace `public/vv-logo.png` or edit `scripts/make-assets.py`, then run `python3 scripts/make-assets.py` with Pillow installed.
- Version: `MARKETING_VERSION` in the Xcode project. The build number comes from the workflow run.
- After upgrading Capacitor or adding a plugin, run `npm run sync` and commit the changes under `ios`.
