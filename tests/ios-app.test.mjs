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
  assert.equal(config.server.errorPath, "offline.html");
  assert.match(config.appName, /QA/, "the app keeps the test labelling");
  assert.match(read("ios-app/www/offline.html"), /ANETARI_ORIGIN/, "retry goes back to the platform");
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
  for (const file of [
    "ios-app/capacitor.config.json",
    "ios-app/www/offline.html",
    "ios-app/www/index.html",
  ]) {
    assert.doesNotMatch(
      read(file),
      /LocalOnly-2026|admin@demo\.example\.com|password/i,
      `${file} holds no credentials`,
    );
  }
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
  const receipt = read("app/portal/receipt/ReceiptActions.tsx");
  assert.match(
    receipt,
    /useSyncExternalStore\(noSubscription, inNativeShell, \(\) => false\)/,
    "same first paint",
  );
  const shellPackage = JSON.parse(read("ios-app/package.json"));
  for (const plugin of ["@capacitor/filesystem", "@capacitor/share"])
    assert.ok(shellPackage.dependencies[plugin], `${plugin} is part of the app`);
});
