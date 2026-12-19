import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("the iOS shell opens one https deployment and nothing else", () => {
  const config = JSON.parse(read("ios-app/capacitor.config.json"));
  const origin = new URL(config.server.url);
  assert.equal(origin.protocol, "https:", "the session cookie is Secure, so the app needs https");
  assert.equal(origin.pathname, "/");
  assert.deepEqual(config.server.allowNavigation, [origin.host], "other hosts open in Safari");
  assert.equal(config.server.cleartext, undefined, "no plain http traffic");
  assert.match(config.appName, /QA/, "the app keeps the test labelling");
  assert.equal(config.backgroundColor, undefined, "the web view follows light and dark appearance");
  assert.equal(config.ios.contentInset, "always", "clear of the notch in landscape too");
});

test("the iOS shell handles an unreachable deployment, new-tab documents and printing natively", () => {
  const config = JSON.parse(read("ios-app/capacitor.config.json"));
  assert.equal(
    config.server.errorPath,
    undefined,
    "a local error page loses the session cookie and also opens on cancelled loads",
  );
  const swift = read("ios-app/ios/App/App/CapacitorView.swift");
  assert.match(
    swift,
    /makeUIViewController[^}]*AppViewController\(\)/,
    "the app uses its own view controller",
  );
  assert.match(swift, /override func capacitorDidLoad\(\)/);
  assert.match(
    swift,
    /nsError\.domain == NSURLErrorDomain && nsError\.code != NSURLErrorCancelled/,
    "a replaced load is not an outage",
  );
  assert.match(
    swift,
    /webView\.load\(URLRequest\(url: url/,
    "trying again loads from the app itself, so the session cookie goes along",
  );
  assert.match(swift, /forwardingTarget\(for aSelector/, "Capacitor's handler keeps every other call");
  for (const forwarded of [
    "didFinish: navigation",
    "didFail: navigation",
    "didFailProvisionalNavigation: navigation",
  ])
    assert.match(swift, new RegExp(`capacitorNavigation\\?\\.webView\\?\\(webView, ${forwarded}`));
  assert.match(
    swift,
    /owner\.isAppHost\(url\)[\s\S]{0,80}openInSheet\(url\)/,
    "same-site new tabs stay in the app",
  );
  assert.match(
    swift,
    /capacitor\.webView\(webView, decidePolicyFor: navigationAction\) \{[^\n]*policy in\s+if policy == \.allow \{[^\n]*\}\s+decisionHandler\(policy\)/,
    "Capacitor still decides every navigation",
  );
  assert.match(
    swift,
    /\(lastRequest\?\.method \?\? "GET"\) == "GET", isAppHost\(failing\)/,
    "trying again never resends a form as a plain page load",
  );
  assert.match(
    swift,
    /showOffline\(in: webView, canReturn: provisional && pageIntact && open != nil\)/,
    "the way back only to a page still open",
  );
  assert.match(swift, /width > 760 \? \.light : \.unspecified/, "the app's appearance matches the page's");
  assert.match(swift, /private func loadFailed\(/, "the document sheet shows a failed load too");
  assert.match(swift, /window\.print = function/, "the page's print button reaches the app");
  assert.match(swift, /UIPrintInteractionController/);
  assert.match(swift, /accessibilityViewIsModal = true/, "VoiceOver stays on the offline screen");
});

test("the iOS project is ready for TestFlight without carrying any secret", () => {
  const plist = read("ios-app/ios/App/App/Info.plist");
  assert.match(plist, /<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/, "export compliance answered");
  const project = read("ios-app/ios/App/App.xcodeproj/project.pbxproj");
  assert.equal(project.match(/PRODUCT_BUNDLE_IDENTIFIER = org\.example\.anetari\.qa;/g)?.length, 2);
  assert.doesNotMatch(
    project,
    /DEVELOPMENT_TEAM = /,
    "the team comes from the build settings, not the repository",
  );
  assert.match(
    project,
    /\/\* PrivacyInfo\.xcprivacy in Resources \*\/,/,
    "the privacy manifest ships inside the app",
  );
  const privacy = read("ios-app/ios/App/App/PrivacyInfo.xcprivacy");
  assert.match(privacy, /<key>NSPrivacyTracking<\/key>\s*<false\/>/);
  assert.match(
    privacy,
    /NSPrivacyAccessedAPICategoryFileTimestamp<\/string>\s*<key>NSPrivacyAccessedAPITypeReasons<\/key>\s*<array>\s*<string>C617\.1/,
    "the file plugin reads file dates inside the app's own container",
  );
  for (const file of ["ios-app/capacitor.config.json", "ios-app/www/index.html"]) {
    assert.doesNotMatch(
      read(file),
      /LocalOnly-2026|admin@demo\.example\.com|password/i,
      `${file} holds no credentials`,
    );
  }
  // The native code compares URLs with url.password == nil, so it is checked for credential values instead.
  assert.doesNotMatch(
    read("ios-app/ios/App/App/CapacitorView.swift"),
    /LocalOnly-2026|@demo\.example\.com|password\s*[:=]\s*"|Bearer |BEGIN PRIVATE KEY/i,
    "the native code holds no credentials",
  );
});

test("the TestFlight build reads Apple keys from secrets and sets the bundle ID only on the app", () => {
  const workflow = read(".github/workflows/ios-testflight.yml");
  for (const secret of [
    "APP_STORE_CONNECT_KEY_ID",
    "APP_STORE_CONNECT_ISSUER_ID",
    "APP_STORE_CONNECT_KEY_P8",
  ])
    assert.match(workflow, new RegExp(`secrets\\.${secret}`));
  assert.doesNotMatch(
    workflow,
    /^\s*PRODUCT_BUNDLE_IDENTIFIER=/m,
    "a command-line bundle ID would also land on the Capacitor resource bundles",
  );
  assert.match(workflow, /sed -i '' "s\/PRODUCT_BUNDLE_IDENTIFIER = org\.example\.anetari\.qa;/);
  assert.match(
    workflow,
    /rm -rf "\$RUNNER_TEMP\/app-store-connect"/,
    "the key file is removed after the build",
  );
  assert.match(workflow, /runs-on: macos-26/, "App Store Connect accepts only Xcode 26 builds");

  const jobEnv = /\n {4}env:\n((?: {6}.*\n)+)/.exec(workflow)?.[1] ?? "";
  assert.match(jobEnv, /APPLE_TEAM_ID/);
  assert.doesNotMatch(jobEnv, /secrets\./, "the API key reaches only the steps that need it");
  assert.match(jobEnv, /BUILD_NUMBER: \$\{\{ github\.run_number \}\}\.\$\{\{ github\.run_attempt \}\}/);
  for (const action of workflow.matchAll(/uses: ([^\s@]+)@/g))
    assert.match(action[1], /^actions\//, `${action[1]} is a third-party action`);

  const archive = /xcodebuild archive([\s\S]*?)\n\n/.exec(workflow)?.[1] ?? "";
  assert.match(archive, /CODE_SIGNING_ALLOWED=NO/, "no development certificate on a fresh runner");
  assert.doesNotMatch(archive, /allowProvisioningUpdates|authenticationKey/);
  const upload = /xcodebuild -exportArchive([\s\S]*?)\n\s*echo/.exec(workflow)?.[1] ?? "";
  assert.match(upload, /-allowProvisioningUpdates/, "distribution signing happens at export");
  assert.match(upload, /-authenticationKeyPath "\$ASC_KEY_PATH"/);
});

test("downloads become the share sheet inside the iOS app", () => {
  const download = read("lib/download-text.ts");
  assert.match(
    download,
    /if \(!inNativeShell\(\)\) \{\s*browserDownload\(/,
    "browsers keep the plain download",
  );
  assert.match(download, /ShareCancelled\) return "cancelled"/, "closing the share sheet is not a failure");
  const shell = read("lib/native-shell.ts");
  assert.match(shell, /nativePromise\("Filesystem", "writeFile"/);
  assert.match(shell, /directory: "CACHE"/, "files stay in the app's cache");
  assert.match(shell, /nativePromise\("Share", "share"/);
  assert.match(shell, /AnetariNative\?: \{ print\?: unknown \}/, "the app says when it prints natively");
  const receipt = read("app/portal/receipt/ReceiptActions.tsx");
  assert.match(
    receipt,
    /useSyncExternalStore\(noSubscription, inNativeShell, \(\) => false\)/,
    "same first paint",
  );
  assert.match(receipt, /useSyncExternalStore\(noSubscription, canPrint, \(\) => true\)/);
  assert.match(receipt, /\{printable \? \(\s*<button[^>]*onClick=\{\(\) => window\.print\(\)\}/);
  const shellPackage = JSON.parse(read("ios-app/package.json"));
  for (const plugin of ["@capacitor/filesystem", "@capacitor/share"])
    assert.ok(shellPackage.dependencies[plugin], `${plugin} is part of the app`);
});
