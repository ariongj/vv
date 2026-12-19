import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// The destination module is plain TypeScript, shared by the sign-in page and the sign-in card.
function load(path) {
  const code = ts.transpileModule(read(path), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const compiled = { exports: {} };
  new Function("module", "exports", "require", code)(compiled, compiled.exports, () => ({}));
  return compiled.exports;
}

const destination = load("app/login/destination.ts");

test("the sign-in card names the page it continues to, with the portal section", () => {
  assert.equal(destination.destinationName("/portal"), "Portali i anëtarit");
  assert.equal(destination.destinationName("/portal#privacy"), "Portali i anëtarit · Profili dhe privatësia");
  assert.equal(destination.destinationName("/portal#requests"), "Portali i anëtarit · Kërkesat e mia");
  assert.equal(destination.destinationName("/admin#audit"), "Administrata");
  assert.equal(destination.destinationName("/aktivizo"), "Aktivizimi i llogarisë");
  assert.equal(destination.destinationName("/legal"), null);
  assert.equal(destination.isAdministrationPath("/admin#audit"), true);
  assert.equal(destination.isAdministrationPath("/administrata-e-rreme"), false);
  // Each tab has its own title.
  assert.equal(new Set(Object.values(destination.LOGIN_TITLES)).size, 3);
});

test("an address of one poll or one event names the portal section that shows it", () => {
  assert.equal(destination.destinationName("/portal#votimi-poll-1"), "Portali i anëtarit · Votimet");
  assert.equal(destination.destinationName("/portal#ngjarja-event-1"), "Portali i anëtarit · Ngjarjet");
  assert.equal(destination.destinationName("/portal#votimi-"), "Portali i anëtarit");
  // The address of the events' month view names it too.
  assert.equal(
    destination.destinationName("/portal#kalendari"),
    "Portali i anëtarit · Kalendari i ngjarjeve",
  );
  // The item address travels through sign-in like any section.
  assert.equal(destination.sectionHash("#ngjarja-event-0f3c"), "#ngjarja-event-0f3c");
  assert.equal(destination.withSection("/portal", "#votimi-poll-1"), "/portal#votimi-poll-1");
});

test("sign-in keeps the #section of the page that asked for it and names the place per tab", () => {
  const form = read("app/hostinger-login/HostingerLoginForm.tsx");
  // The fragment survives the server redirect only in the browser, so the card reads it there.
  assert.match(form, /window\.location\.hash/);
  // It is folded into return_to once, and the page then lands where the server answers, section included.
  assert.match(form, /withSection\(returnTo, hash\)/);
  assert.match(form, /url\.searchParams\.set\("return_to", folded\)/);
  assert.match(form, /window\.location\.assign\(result\.redirectTo\)/);
  assert.doesNotMatch(form, /carriedHash/);
  assert.match(form, /returnTo: sentReturnTo\(mode, returnPath\)/);
  assert.match(form, /name="returnTo" value=\{sentReturnTo\(mode, returnPath\)\}/);
  // The note follows the tab: a member is never told they continue to the administration,
  // and the administration tab never promises a member page.
  assert.match(form, /if \(mode === "admin"\) return administration \? "Administrata" : null;/);
  assert.match(form, /return administration \? null : destinationName\(returnTo\);/);
  // Without script the tabs are links to the tab's own address, and the recovery note opens natively.
  assert.match(form, /href=\{tabHref\(tab\.id, returnPath, hasReturnTo\)\}/);
  assert.match(form, /<details[\s\S]*className="access-recovery"/);
});

test("every sign-in link carries the #section inside return_to, one way for the portal and the public pages", () => {
  assert.equal(destination.sectionHash("#privacy"), "#privacy");
  assert.equal(destination.sectionHash("#"), "");
  assert.equal(destination.sectionHash("#a b"), "");
  assert.equal(destination.withSection("/portal", "#privacy"), "/portal#privacy");
  assert.equal(destination.withSection("/portal#ideas", "#privacy"), "/portal#ideas");
  assert.equal(destination.withSection("/portal", "#bad hash"), "/portal");
  assert.equal(destination.signInPath("/portal#ideas"), "/login?mode=login&return_to=%2Fportal%23ideas");
  assert.equal(destination.signInPath("/admin#events"), "/login?mode=admin&return_to=%2Fadmin%23events");
  // Anything but a local path comes back to the start.
  assert.equal(destination.signInPath("//attacker.example"), "/login?mode=login&return_to=%2F");
  assert.equal(destination.signInPath("https://attacker.example/"), "/login?mode=login&return_to=%2F");
  assert.equal(destination.signInPath("/\\attacker.example"), "/login?mode=login&return_to=%2F");

  // The portal's "Kyçu përsëri" builds its address with the same helper.
  const expired = read("app/components/SessionExpired.tsx");
  assert.match(expired, /import \{ signInPath \} from "\.\.\/login\/destination"/);
  assert.match(expired, /return signInPath\(returnTo\);/);
  // The administration opens at its own address with the section asked for.
  const route = read("app/api/hostinger-auth/route.ts");
  assert.match(route, /isAdministrationPath\(returnTo\) \? returnTo : "\/admin"/);
});
