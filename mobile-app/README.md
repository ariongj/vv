# Anëtari QA for iOS and Android

The member portal as a native app, built with React Native and Expo for iPhone and Android phones. It is the same fictional-data concept as the website: test data only, no real payments, no real personal data, and every screen keeps the QA labelling. The staff console is not in the app; staff accounts are refused at sign-in and use the console in the browser.

## What it does

- Signing in and creating a member account, with the server's own rules and sentences. The app session lasts thirty days and is kept in the phone's keychain or keystore. Signing out ends it on the server too.
- The summary: where the application stands, what waits for the member, the next meeting, and the ways on.
- Meetings: the coming meetings by day and a month calendar, registering, the waiting list, cancelling, and adding a meeting to the phone's calendar through the share sheet.
- Voting and consultations: the ballot, a confirmation before the vote is cast, the receipt with a copy button, and the results once they are published.
- The member's requests to the team and the team's messages, notices that open what they are about, ideas, volunteering, the simulated contributions, the profile with contact channels, and the member card.
- Applying for membership with the website's wizard rules, and answering the team when it asks for more.
- Light and dark appearance follow the phone.

## How it is built

- Expo SDK 58 with Expo Router; the screens are in `src/app`, the building blocks in `src/ui`, the server client and the session in `src/lib`.
- It shares the website's pure modules instead of copying them: status words, the calendar grid, the application wizard, account rules, dates and money. `metro.config.js` lists the shared files, and nothing else of the website can be imported. The icons are drawn from the website's icon set by `npm run icons`.
- It talks to the Node QA deployment, `https://portal.itdks.tech` by default. Every request names the app with the header `x-anetari-client: app` and carries the session as `Authorization: Bearer`. `SECURITY.md` describes the rules the server applies to it.

## Working on it

- Install Node 22 or later, then run `npm ci` in this folder.
- `npm start` opens the Expo developer tools. Scan the code with a phone that has a development build installed, or press `a` or `i` for an emulator or simulator.
- `EXPO_PUBLIC_API_URL=https://other.example npm start` points the app at another deployment. Only https is accepted, apart from `http://localhost` for a local preview.
- Checks: `npm run typecheck`, `npm run lint`, `npm test`, and `npm run export:check`, which bundles the app for iOS and Android.

## Building for testers

The workflow `.github/workflows/mobile-app.yml` checks and bundles the app on every push to main and every pull request that touches it. From the Actions tab, "Member app" and Run workflow also build it for testers:

- `android-apk` builds an APK and attaches it to the run. Download it from the run's page and open it on an Android phone; the phone asks once to allow installing apps from that source. Without a release key the APK is signed with the build's debug key, which is enough for testing but not for Google Play. With `release_apk` switched on, the same APK is also published as a pre-release on the repository's Releases page, so testers can open one link on the phone; on a public repository anyone can download it.
- `ios-testflight` builds the app with Xcode 27.3 and the iOS 27 SDK on a macOS runner, opens it on an iPhone simulator to see that the sign-in screen shows and the app stays open, and uploads it to App Store Connect, where it appears in TestFlight after Apple processes it. The app runs on iOS 16.4 and later. `XCODE_VERSION` in the workflow names the Xcode version. It uses the same Apple settings as the web shell in `ios-app`: the secrets `APP_STORE_CONNECT_KEY_ID`, `APP_STORE_CONNECT_ISSUER_ID` and `APP_STORE_CONNECT_KEY_P8`, and the variables `APPLE_TEAM_ID` and `IOS_BUNDLE_ID` (see `ios-app/README.md` for how to get them). The native app is version 1.1.0 of the same App Store Connect record, so testers get it as an update of the shell.
- `ios-check` does the same iPhone build and opens the app on the simulator, but needs no Apple settings and uploads nothing.
- `both` builds the APK and the TestFlight version. The optional variable `MOBILE_API_URL`, or the `api_url` field of the run, points the build at another deployment.
- `ANDROID_PACKAGE`, an optional variable, sets the Android package name; the default is `org.example.anetari.qa`.

For Google Play, create the app in the Play Console, make an upload key, and sign the release with it in place of the debug key; Play then asks for the app's privacy details and a review. External TestFlight testers and the App Store need Apple's review, and the app carries the name and logo of a real political movement, for which Apple asks for proof of the right to use them.

## What testers should check

- Signing in, closing the app and opening it again still signed in; signing out; a staff account is refused with a way to the console in the browser.
- Registering for a meeting, the waiting list on a full one, cancelling, and adding a meeting to the calendar.
- Voting once, the confirmation before it, the receipt and its copy button, and that the same ballot cannot be cast twice.
- A notice that names a meeting, a vote, an idea or a request opens it.
- Sending a request and an idea, and the team's answer appearing after a pull to refresh.
- The screens in light and dark appearance, with large text, and with the screen reader.
