import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { compact } from "./support/source.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const run = (source) => {
  const compiled = { exports: {} };
  new Function(
    "exports",
    "require",
    ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
  )(compiled.exports, requireLocal);
  return compiled.exports;
};
/** The modules of this application a compiled file imports through "@/", compiled the same way. */
const requireLocal = (specifier) => {
  assert.ok(specifier.startsWith("@/"), `${specifier} is not a module of this application`);
  return run(read(`${specifier.slice(2)}.ts`));
};
/** One top-level function of a file, compiled on its own so it can be called. */
const pick = (path, name) => {
  const source = read(path).match(new RegExp(`\\nfunction ${name}\\([\\s\\S]*?\\n}\\n`))?.[0];
  assert.ok(source, `${name} not found in ${path}`);
  return run(`export ${source.trim()}`)[name];
};

/** The pages of the public site: the home page and one page for each entry of the navigation. */
const PUBLIC_PAGES = [
  "app/page.tsx",
  "app/levizja/page.tsx",
  "app/qendrat/page.tsx",
  "app/ngjarjet/page.tsx",
  "app/njoftime/page.tsx",
  "app/njoftime/[id]/page.tsx",
  "app/njoftime/[id]/not-found.tsx",
  "app/perfshihu/page.tsx",
  "app/not-found.tsx",
];
/** The building blocks those pages share. */
const SITE_BLOCKS = [
  "app/components/SiteChrome.tsx",
  "app/components/PublicMobileNavigation.tsx",
  "app/components/site/PageHero.tsx",
  "app/components/site/SectionHead.tsx",
  "app/components/site/MovementStory.tsx",
  "app/components/site/OfficialLink.tsx",
  "app/components/site/JoinBand.tsx",
  "app/components/site/CountryMap.tsx",
  "app/components/site/HomeHeroMap.tsx",
  "app/components/site/CentreMap.tsx",
  "app/components/site/PortalScreen.tsx",
  "app/levizja/LevelLight.tsx",
  "app/components/site/metadata.ts",
];
/** What single pages keep beside them: list rows, event addresses, the calendar file and the reader's access. */
const PAGE_HELPERS = [
  "app/njoftime/NoticeList.tsx",
  "lib/event-address.ts",
  "lib/event-calendar.ts",
  "app/ngjarjet/kalendari.ics/route.ts",
  "app/perfshihu/access.ts",
  "app/perfshihu/JumpLinks.tsx",
];
const SITE_STYLES = [
  "app/site.css",
  "app/site-map.css",
  "app/site-home.css",
  "app/site-levizja.css",
  "app/site-qendrat.css",
  "app/site-ngjarjet.css",
  "app/site-njoftime.css",
  "app/site-perfshihu.css",
];

test("public pages share one frame with a skip link and landmarks beside the main content", () => {
  const chrome = compact(read("app/components/SiteChrome.tsx"));
  // Skip link, ribbon, header, main and footer are siblings, in that order.
  assert.match(
    chrome,
    /<aclassName="skip-to-content"href="#main-content">Kalotepërmbajtja<\/a><ConceptBar\/><PublicHeadersession=\{session\}current=\{current\}\/><mainid="main-content"tabIndex=\{-1\}className=\{mainClassName\}><SignedOutNoticeclassName="signed-out-region"\/>\{children\}<\/main><PublicFootersession=\{session\}\/>/,
  );
  for (const page of [...PUBLIC_PAGES, "app/legal/page.tsx", "app/donacione/page.tsx", "app/dil/page.tsx"]) {
    const source = read(page);
    assert.match(source, /<PublicFrame\b/, page);
    assert.match(source, /getPublicSession\(/, page);
    assert.doesNotMatch(source, /<main\b/, page);
  }
  const login = compact(read("app/login/page.tsx"));
  assert.match(login, /<aclassName="skip-to-content"href="#main-content">/);
  assert.match(login, /<\/header><mainid="main-content"tabIndex=\{-1\}>/);
});

test("the header and the phone menu show who is signed in and where their account leads", () => {
  const chrome = read("app/components/SiteChrome.tsx");
  const mobile = read("app/components/PublicMobileNavigation.tsx");
  assert.match(chrome, /Je kyçur si/);
  assert.match(chrome, /\{ href: "\/admin", label: "Administrata" \}/);
  assert.match(chrome, /\{ href: "\/portal", label: "Portali im" \}/);
  assert.match(chrome, /<LogoutControl className="header-login" href=\{session\.signOutHref\}>/);
  // The link of the page being read says so, in the header and in the phone menu.
  for (const source of [chrome, mobile])
    assert.match(source, /aria-current=\{item\.href === current \? "page" : undefined\}/);
  assert.match(mobile, /session/);
  assert.match(mobile, /LogoutControl/);
  // The menu closes on Escape and on a press outside it, and gives the page its scroll back.
  assert.match(mobile, /event\.key === "Escape"/);
  assert.match(mobile, /pointerdown/);
  assert.match(mobile, /root\.style\.overflow = "hidden"/);
  assert.match(mobile, /root\.style\.overflow = previousOverflow/);
});

test("the public pages show no counting labels and the landing page tells the structure once", () => {
  const sources = [
    ...PUBLIC_PAGES,
    ...SITE_BLOCKS,
    ...PAGE_HELPERS,
    "app/components/HeroEnrollmentForm.tsx",
    "app/components/PublicInteractiveSections.tsx",
    "app/donacione/page.tsx",
    "app/donacione/GuestDonationPreview.tsx",
    "app/hostinger-login/HostingerLoginForm.tsx",
    "lib/content.ts",
    "lib/public-site.ts",
    "lib/official-links.ts",
    ...SITE_STYLES,
  ].map((path) => [path, read(path)]);
  for (const [path, source] of sources) {
    assert.doesNotMatch(source, /padStart|index \+ 1|counter-increment/, path);
    assert.doesNotMatch(source, /Hapi\s+\d|HAPI I (PARË|DYTË|TRETË)|\d+\s*\/\s*\d+\s*</, path);
    assert.doesNotMatch(source, />\s*0\d\s*</, path);
  }
  const home = read("app/page.tsx");
  assert.equal(home.match(/id="qendrat"/g)?.length, 1);
  assert.doesNotMatch(home, /organization-story|platform-spine|movement-context/);
  // What the site is and that its data is fictional is said in the first screen.
  assert.match(home, /KONCEPT DEMONSTRUES · TË DHËNA FIKTIVE/);
  assert.match(home, /nuk të bën anëtar/);
});

test("every picture is served at both widths, and the documentary photograph never stands without its credit", () => {
  const art = read("app/components/Art.tsx");
  const names = [...art.match(/ART_NAMES = \[([\s\S]*?)\] as const/)[1].matchAll(/"([a-z]+)"/g)].map(
    (name) => name[1],
  );
  assert.ok(names.length > 0);
  // The website shows the photographs; the drawings stay under the same names, so either set can be shown.
  assert.match(art, /`\/photos\/\$\{name\}-768\.webp` : `\/photos\/\$\{name\}\.webp`/);
  for (const folder of ["photos", "illustrations"])
    for (const name of names)
      for (const file of [`${name}.webp`, `${name}-768.webp`])
        assert.ok(existsSync(new URL(`../public/${folder}/${file}`, import.meta.url)), `${folder}/${file}`);
  // Every photograph has its source on record, and the member app carries the same set.
  const sources = read("docs/PHOTOS.md");
  const app = read("mobile-app/src/ui/Art.tsx");
  for (const name of names) {
    assert.match(sources, new RegExp(`^- \\[${name}\\]\\(https://unsplash\\.com/photos/`, "m"), name);
    assert.ok(app.includes(`${name}: require("../../assets/photos/${name}.webp")`), name);
    assert.ok(existsSync(new URL(`../mobile-app/assets/photos/${name}.webp`, import.meta.url)), name);
  }
  // The last-resort error page names its picture by hand, so the file has to be there.
  const lastResort = read("app/global-error.tsx").match(/src="(\/photos\/[^"]+)"/);
  assert.ok(lastResort && existsSync(new URL(`../public${lastResort[1]}`, import.meta.url)));
  // Author, source and licence of the photograph, in the same figure, and what the other pictures are.
  const story = read("app/components/site/MovementStory.tsx");
  assert.ok(existsSync(new URL("../public/photos/albin-kurti-2024.jpg", import.meta.url)));
  const figure = story.match(/<figure className="vs-story-photo">[\s\S]*?<\/figure>/)[0];
  assert.match(figure, /albin-kurti-2024\.jpg/);
  assert.match(figure, /alt="Albin Kurti gjatë një takimi/);
  assert.match(figure, /© European Union, 2024 \/ EC, Photo: Xavier Lejeune/);
  assert.match(figure, /href=\{PHOTO_SOURCE\}/);
  assert.match(figure, /href=\{PHOTO_LICENCE\}/);
  assert.match(story, /PHOTO_LICENCE = "https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/"/);
  const chrome = read("app/components/SiteChrome.tsx").replace(/\s+/g, " ");
  assert.match(chrome, /Fotografia e Albin Kurtit është dokumentare\. Fotografitë e tjera janë ilustruese\./);
  assert.match(chrome, /Ky koncept nuk është faqe zyrtare e Lëvizjes\./);
});

test("every page of the public site is in the sitemap, and robots keeps none of them out", () => {
  /** A route file of app/ compiled on its own, with the module it imports beside it. */
  const route = (path) => {
    const compiled = { exports: {} };
    new Function(
      "exports",
      "require",
      ts.transpileModule(read(path), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      }).outputText,
    )(compiled.exports, (specifier) => {
      assert.equal(specifier, "./site-url", `${path} imports only the site address`);
      return run(read("app/site-url.ts"));
    });
    return compiled.exports.default();
  };
  const { publicContent } = run(read("lib/content.ts"));
  const { siteOrigin } = run(read("app/site-url.ts"));
  const pages = publicContent.sq.nav.map((item) => item.href);
  assert.deepEqual(pages, ["/levizja", "/qendrat", "/ngjarjet", "/njoftime", "/perfshihu"]);
  const listed = route("app/sitemap.ts").map((entry) => entry.url);
  for (const page of ["/", ...pages, "/legal"]) assert.ok(listed.includes(`${siteOrigin()}${page}`), page);
  const { disallow } = route("app/robots.ts").rules;
  for (const page of pages)
    for (const rule of disallow) assert.ok(!page.startsWith(rule), `${rule} keeps ${page} out`);
  // Every page of the navigation exists, and a notice has a page of its own.
  for (const page of [...pages, "/njoftime/[id]"])
    assert.ok(existsSync(new URL(`../app${page}/page.tsx`, import.meta.url)), page);
});

test("links to the movement's own site come from one module and say that they leave", () => {
  const links = read("lib/official-links.ts");
  const addresses = links.match(/https?:\/\/[^"'`\s]+/g) ?? [];
  assert.ok(addresses.length > 0);
  const statute = "https://kqz-ks.org/wp-content/uploads/2023/10/32.-Levizja-VETEEENDOSJE_Statuti.pdf";
  for (const address of addresses)
    assert.ok(address.startsWith("https://vetevendosje.org/") || address === statute, address);
  // The module holds the statute filed with the KQZ that the home page cites, by its address or from here.
  assert.ok(links.includes(`"${statute}"`));
  const home = read("app/page.tsx");
  assert.ok(home.includes(statute) || /\bPUBLISHED_STATUTE_PDF\b/.test(home));
  // The shared chrome and blocks, the pages and what they keep beside them take their addresses from that module.
  for (const path of [...SITE_BLOCKS, ...PUBLIC_PAGES, ...PAGE_HELPERS])
    assert.doesNotMatch(read(path), /vetevendosje\.org|kqz-ks\.org/, path);
  assert.match(read("app/components/SiteChrome.tsx"), /from "@\/lib\/official-links"/);
  // The link opens a new tab, shows the arrow and says both to a screen reader.
  const official = compact(read("app/components/site/OfficialLink.tsx"));
  assert.match(official, /<aclassName=\{className\}href=\{href\}target="_blank"rel="noreferrer">/);
  assert.match(official, /<spanclassName="vs-ext"aria-hidden="true">↗<\/span>/);
  assert.match(official, /<spanclassName="sr-only">\(\{note\}\)<\/span>/);
});

test("the root has no loading page, so the landing page arrives complete", () => {
  // A root loading page wraps every page in a boundary; the landing page was then
  // served as the fallback and needed script to reveal its content.
  assert.equal(existsSync(new URL("../app/loading.tsx", import.meta.url)), false);
});

test("failed pages speak Albanian and never print the technical error", () => {
  for (const path of ["app/error.tsx", "app/global-error.tsx"]) {
    const source = read(path);
    assert.match(source, /^"use client";/, path);
    assert.match(source, /Provo përsëri/, path);
    assert.match(source, /onClick=\{\(\) => reset\(\)\}/, path);
    assert.doesNotMatch(source, /error\.(message|digest|stack|name)|\{error\}|String\(error\)/, path);
  }
  const missing = read("app/not-found.tsx");
  assert.match(missing, /Kjo adresë nuk të çon askund\./);
  assert.match(missing, /index: false/);
});

test("sign-in tabs are real tabs with keyboard support and a tab in the address", () => {
  const form = read("app/hostinger-login/HostingerLoginForm.tsx");
  assert.match(form, /role="tablist"/);
  assert.match(form, /role="tab"/);
  assert.match(form, /aria-controls="access-panel"/);
  assert.match(form, /tabIndex=\{mode === tab\.id \? 0 : -1\}/);
  assert.match(form, /<div id="access-panel" role="tabpanel" aria-labelledby=\{`access-tab-\$\{mode\}`\}>/);
  for (const key of ["ArrowRight", "ArrowLeft", "Home", "End"]) assert.match(form, new RegExp(`"${key}"`));
  assert.match(form, /url\.searchParams\.set\("mode", nextMode\)/);
  // The browser's own English validation bubbles are off; the form speaks for itself.
  assert.match(form, /noValidate/);
  assert.match(form, /<FormErrorSummary/);
  // The show and hide button is not part of the password's label.
  assert.doesNotMatch(compact(form), /<label[^>]*>[^<]*<input[^>]*type=\{showPassword/);
  // A member is never sent to the administration, whatever link brought them to sign-in.
  assert.match(
    form,
    /mode !== "admin" && \/\^\\\/admin\(\?:\[\/\?#\]\|\$\)\/u\.test\(returnTo\) \? "\/login" : returnTo/,
  );
  // No password recovery exists in the QA phase, and the form says so instead of hiding it.
  assert.match(form, /Ke harruar fjalëkalimin\?/);
  assert.match(form, /platforma nuk dërgon email/);
});

test("the sign-in page only follows return paths inside this site", () => {
  const safeReturnTo = pick("app/login/page.tsx", "safeReturnTo");
  for (const [input, expected] of [
    [undefined, "/login"],
    ["/portal", "/portal"],
    ["/portal#events", "/portal#events"],
    ["/apliko?step=review", "/apliko?step=review"],
    ["https://example.org/portal", "/login"],
    ["//example.org", "/login"],
    ["/\\example.org", "/login"],
    // Dot segments collapse into a leading "//", which a browser reads as another host.
    ["/a/..//example.org", "/login"],
    ["/login?return_to=/portal", "/login"],
    ["/api/hostinger-auth", "/login"],
  ])
    assert.equal(safeReturnTo(input), expected, String(input));
  const page = read("app/login/page.tsx");
  // A signed-in person goes straight on, unless the page asked for belongs to the other kind of account.
  assert.match(page, /if \(user && returnTo !== "\/login" && !mismatch\) redirect\(returnTo\);/);
});

test("the account forms apply the server's rules and never show engine text", async () => {
  const access = run(read("app/components/accountAccess.ts"));
  const strongPassword = pick("app/api/hostinger-auth/route.ts", "strongPassword");
  for (const password of [
    "",
    "short1!A",
    "alllowercase-123",
    "ALLUPPERCASE-123",
    "NoDigitsHere-!!",
    "NoSymbol12345Ab",
    "Seed-Password-2026!x",
    "Çelës i gjatë 2026 A",
  ])
    assert.equal(access.newPasswordError(password) === null, strongPassword(password), password);
  assert.equal(access.emailError("  Emri@Example.com "), null);
  assert.equal(access.emailError("emri@demo.example.com"), null);
  assert.match(access.emailError("emri@gmail.com"), /@example\.com/);
  assert.equal(access.emailError("admin@gmail.com", false), null);
  assert.match(access.emailError("pa-adrese"), /nuk duket si adresë/);
  assert.equal(access.displayNameError("Arta Testuesja"), null);
  assert.equal(
    access.displayNameError("  Arta   Testuesja "),
    null,
    "spaces are folded as the server stores them",
  );
  assert.equal(access.accountDisplayName("  Arta \t Testuesja "), "Arta Testuesja");
  assert.match(access.displayNameError(""), /Shkruaj emrin/);
  assert.match(access.displayNameError("A"), /së paku dy shkronja/);
  // The account name follows the rule of every person's name: the sentence the application wizard shows.
  const rules = run(read("app/api/demo/rules.ts"));
  for (const name of ["Arta 2", "Tester-3F9A2C", "<b>Ana</b>"]) {
    assert.equal(access.displayNameError(name), rules.personNameError(name, "Emri"), name);
    assert.doesNotMatch(access.displayNameError(name), /shifr/, name);
  }
  assert.equal(access.namePartError("Berisha2", "Mbiemri"), rules.personNameError("Berisha2", "Mbiemri"));
  assert.match(access.namePartError(" ", "Mbiemri"), /Shkruaj mbiemrin/);

  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => {
      throw new TypeError("Failed to fetch");
    };
    const offline = await access.requestAccount({});
    assert.equal(offline.ok, false);
    assert.equal(offline.kind, "network");
    assert.doesNotMatch(offline.message, /fetch|TypeError/i);

    globalThis.fetch = async () =>
      new Response("<html><body>Bad gateway</body></html>", {
        status: 502,
        headers: { "content-type": "text/html" },
      });
    const proxy = await access.requestAccount({});
    assert.equal(proxy.kind, "unavailable");
    assert.doesNotMatch(proxy.message, /gateway|JSON|Unexpected/i);

    globalThis.fetch = async () =>
      Response.json({ error: "Emaili ose fjalëkalimi nuk është i saktë." }, { status: 401 });
    const refused = await access.requestAccount({});
    assert.equal(refused.kind, "rejected");
    assert.equal(refused.message, "Emaili ose fjalëkalimi nuk është i saktë.");

    globalThis.fetch = async () => Response.json({ redirectTo: "https://example.org/" });
    assert.equal((await access.requestAccount({})).ok, false);
    globalThis.fetch = async () => Response.json({ redirectTo: "/apliko", userId: "user-1" });
    assert.deepEqual(await access.requestAccount({}), { ok: true, redirectTo: "/apliko", userId: "user-1" });
  } finally {
    globalThis.fetch = original;
  }
});

test("sign-in refusals keep one wording whether or not the account exists", () => {
  const route = read("app/api/hostinger-auth/route.ts");
  // Member sign-in: the same sentence for a wrong password and for an unknown address.
  assert.equal(route.match(/"Emaili ose fjalëkalimi nuk është i saktë\."/g)?.length >= 1, true);
  // Administration tab: one sentence for every refusal.
  assert.equal(route.match(/nuk është i saktë për administratën/g)?.length, 1);
  assert.match(route, /Provo përsëri \$\{waitPhrase\(rate\.retryAfterSeconds\)\}/);
  assert.match(route, /import \{ waitPhrase \} from "@\/lib\/wait-phrase"/);
  // An answer that is filled in but too long is told its limit, with the field it belongs to, and
  // is not counted as left empty.
  assert.match(
    route,
    /fieldRefusal\(`Emaili mund të ketë më së shumti \$\{EMAIL_MAX_LENGTH\} shenja\.`, "email", false\)/,
  );
  assert.match(
    route,
    /fieldRefusal\(\s*`Fjalëkalimi mund të ketë më së shumti \$\{PASSWORD_MAX_LENGTH\} shenja\.`,\s*"password",\s*false,?\s*\)/,
  );
  assert.match(
    route,
    /import \{[^}]*\bEMAIL_MAX_LENGTH\b[^}]*\bPASSWORD_MAX_LENGTH\b[^}]*\} from "@\/app\/components\/accountAccess"/,
  );
  const { waitPhrase } = run(read("lib/wait-phrase.ts"));
  assert.equal(waitPhrase(1), "pas rreth një minute");
  assert.equal(waitPhrase(60), "pas rreth një minute");
  assert.equal(waitPhrase(61), "pas rreth 2 minutash");
  assert.equal(waitPhrase(900), "pas rreth 15 minutash");
  // Daily budgets name hours, never "1440 minutash".
  assert.equal(waitPhrase(5400), "pas rreth 90 minutash");
  assert.equal(waitPhrase(5460), "pas rreth 2 orësh");
  assert.equal(waitPhrase(86_400), "pas rreth 24 orësh");
});

test("every budget refusal says the real wait, in its words and in Retry-After", () => {
  const route = read("app/api/demo/route.ts");
  const auth = read("lib/account-auth.ts");
  // The member budgets compute the wait from the stored window, not from its full length.
  assert.match(route, /window_started_at \?\? now\) \+ windowMs - Date\.now\(\)/);
  assert.doesNotMatch(route, /"Retry-After": String\(Math\.ceil\(windowMs/i);
  assert.match(route, /"Retry-After": String\(retryAfterSeconds\)/);
  const budgets = route.match(/await reserveAttempt\(/g)?.length ?? 0;
  const refusals = route.match(/return overBudget\(\s*\(wait\) =>/g)?.length ?? 0;
  assert.ok(budgets >= 6, "member budgets are reserved through one helper");
  assert.equal(refusals, budgets, "every budget refusal names the remaining wait");
  assert.doesNotMatch(route, /Provo përsëri më vonë/);
  // Registration: the wait comes from the window, and the header from the same number.
  assert.match(
    auth,
    /registration_rate_limited",\s*`[^`]*Provo përsëri \$\{waitPhrase\(retryAfterSeconds\)\}/,
  );
  assert.match(read("app/api/hostinger-auth/route.ts"), /String\(error\.retryAfterSeconds/);
});

test("the landing account card reads its fields when it is sent", () => {
  const card = read("app/components/HeroEnrollmentForm.tsx");
  // What the browser restores after "back" is what is on screen, so that is what is read and saved.
  assert.match(card, /new FormData\(event\.currentTarget\)/);
  assert.doesNotMatch(card, /value=\{values?\./);
  // It starts empty, or with the municipality of the Centre whose "Apliko" on /qendrat led here.
  assert.match(
    card,
    /defaultValue=\{\s*municipalities\.includes\(initialMunicipality\) \? initialMunicipality : emptyValues\.municipality\s*\}/,
  );
  assert.match(card, /DEMO_CENTERS\.map\(\(center\) => center\.municipality\)/);
  // Where the app keeps password accounts the card creates the account; elsewhere it hands over to sign-in.
  assert.match(card, /requestAccount\(\{\s*action: "register",\s*mode: "member"/);
  assert.match(card, /if \(!passwordAccounts\) \{/);
  const home = read("app/page.tsx");
  assert.match(home, /const passwordAccounts = isHostingerRuntime\(\);/);
  assert.match(home, /passwordAccounts=\{passwordAccounts\}/);
  // Sent without script, the card says it is the card, so a refusal comes back to it with its message.
  assert.match(card, /<input type="hidden" name="origin" value="card" \/>/);
  assert.match(home, /initialProblem=\{cardProblem\}/);
  assert.match(home, /addressedProblem\(\s*addressValue\(params\.problem\),[\s\S]*?CARD_FIELDS,\s*\)/);
});

test("a form refused without script names the field, never what was typed", () => {
  const { addressedProblem, CARD_FIELDS } = run(read("app/login/addressed-problem.ts"));
  const rules = run(read("app/api/demo/rules.ts"));
  const name = addressedProblem("invalid", undefined, "register", "displayName");
  assert.equal(name.field, "displayName");
  assert.equal(name.fieldMessage, name.message);
  assert.ok(name.message.includes(rules.PERSON_NAME_ALLOWED), "the words of the name rule");
  assert.doesNotMatch(name.message, /shifr/);
  // Sign-in refuses a filled-in password only for its length, never with the rules of a new one.
  const signInPassword = addressedProblem("invalid", undefined, "login", "password").fieldMessage;
  assert.match(signInPassword, /^Fjalëkalimi mund të ketë më së shumti \d+ shenja\.$/);
  assert.doesNotMatch(signInPassword, /shkronjë të madhe/);
  // The sign-in tab has no name field, and a made-up field marks nothing.
  for (const [mode, field] of [
    ["login", "displayName"],
    ["register", "firstName"],
    ["register", "<b>x</b>"],
  ]) {
    const problem = addressedProblem("invalid", undefined, mode, field);
    assert.equal(problem.field, undefined, `${mode} ${field}`);
    assert.equal(problem.fieldMessage, undefined, `${mode} ${field}`);
  }
  // The landing card asks for the name in two parts.
  assert.equal(addressedProblem("invalid", undefined, "register", "lastName", CARD_FIELDS).field, "lastName");
  assert.equal(
    addressedProblem("invalid", undefined, "register", "displayName", CARD_FIELDS).field,
    undefined,
  );
  const exists = addressedProblem("exists", undefined, "register", "email", CARD_FIELDS);
  assert.equal(exists.field, "email");
  assert.equal(exists.offerSignIn, true);
  assert.equal(addressedProblem("credentials", undefined, "login", "email").field, undefined);
  assert.equal(addressedProblem("nope", undefined, "login", "email"), null);
  // The server puts only a field's name in the address, and the card's registration returns to the card.
  const route = read("app/api/hostinger-auth/route.ts");
  assert.match(
    route,
    /const ADDRESSED_FIELDS = new Set\(\["displayName", "firstName", "lastName", "email", "password"\]\);/,
  );
  assert.match(
    route,
    /if \(typeof payload\?\.field === "string" && ADDRESSED_FIELDS\.has\(payload\.field\)\)/,
  );
  assert.match(route, /location = card \? `\/\?\$\{query\}#fillo` : `\/login\?\$\{query\}`;/);
  for (const form of ["app/hostinger-login/HostingerLoginForm.tsx", "app/components/HeroEnrollmentForm.tsx"])
    assert.match(read(form), /initialProblem\?\.fieldMessage/, `${form} marks the field it is told`);
  // The sign-in offered for an existing account is a link, so it works without script, and a tab
  // switched with script leaves the refusal of the tab it left out of the address.
  const loginForm = read("app/hostinger-login/HostingerLoginForm.tsx");
  assert.match(
    loginForm,
    /href=\{tabHref\("login", returnPath, hasReturnTo\)\}\s*onClick=\{\(event\) => followTab\(event, "login", FIELD_IDS\.password\)\}/,
  );
  assert.match(
    loginForm,
    /for \(const name of \["problem", "field", "wait"\]\) url\.searchParams\.delete\(name\);/,
  );
  assert.match(read("app/components/HeroEnrollmentForm.tsx"), /signInLabel: "Hyr në llogari"/);
});

test("an answer left empty without script is asked for, not told the rule of its field", () => {
  const { addressedProblem, CARD_FIELDS } = run(read("app/login/addressed-problem.ts"));
  const access = run(read("app/components/accountAccess.ts"));
  // The landing card says what its own checks say about an empty answer.
  for (const [field, sentence] of [
    ["firstName", "Shkruaj emrin."],
    ["lastName", "Shkruaj mbiemrin."],
    ["email", access.emailError("")],
    ["password", access.newPasswordError("")],
  ]) {
    const problem = addressedProblem("empty", undefined, "register", field, CARD_FIELDS);
    assert.equal(problem.field, field);
    assert.equal(problem.fieldMessage, sentence, field);
    assert.equal(problem.message, sentence, field);
    // One filled in against the rule is still told the rule.
    assert.notEqual(addressedProblem("invalid", undefined, "register", field, CARD_FIELDS).message, sentence);
  }
  // So does the registration and the sign-in on /login.
  assert.equal(
    addressedProblem("empty", undefined, "register", "displayName").fieldMessage,
    "Shkruaj emrin.",
  );
  assert.equal(
    addressedProblem("empty", undefined, "login", "password").fieldMessage,
    "Shkruaj fjalëkalimin.",
  );
  assert.equal(addressedProblem("empty", undefined, "admin", "email").fieldMessage, access.emailError(""));
  // A made-up code or field, a field the form lacks, or "empty" without a field shows nothing.
  for (const [problem, mode, field, fields] of [
    ["empty", "register", undefined, CARD_FIELDS],
    ["empty", "register", "<b>x</b>", CARD_FIELDS],
    ["empty", "register", "displayName", CARD_FIELDS],
    ["empty", "login", "displayName", undefined],
    ["Empty", "register", "firstName", CARD_FIELDS],
    ["blank", "register", "firstName", CARD_FIELDS],
  ])
    assert.equal(addressedProblem(problem, undefined, mode, field, fields), null, `${problem} ${field}`);
  // The server tells the two apart by a fixed word, from a fixed code of its own answer.
  const route = read("app/api/hostinger-auth/route.ts");
  assert.match(route, /const EMPTY_FIELD = "field_empty";/);
  assert.match(route, /const empty = response\.status === 422 && payload\?\.code === EMPTY_FIELD;/);
  assert.match(
    route,
    /query\.set\("problem", empty \? "empty" : \(PROBLEM_BY_STATUS\[response\.status\] \?\? "failed"\)\);/,
  );
  for (const [field, part] of [
    ["firstName", "firstName"],
    ["lastName", "lastName"],
  ])
    assert.match(
      route,
      new RegExp(`fieldRefusal\\(\\w+Problem, "${field}", !accountDisplayName\\(${part}\\)\\)`),
    );
  assert.match(route, /fieldRefusal\(error, "displayName", !accountDisplayName\(displayName\)\)/);
});

test("the landing card never puts the typed email in an address", () => {
  const card = read("app/components/HeroEnrollmentForm.tsx");
  // The sign-in offered for an existing account is one fixed address, without the email.
  assert.match(card, /const SIGN_IN_FOR_APPLICATION = "\/login\?mode=login&return_to=%2Fapliko";/);
  assert.doesNotMatch(card, /encodeURIComponent\(values\.email\)|[?&]email=/);
  for (const href of card.match(/signInHref: [^,\n]+/g) ?? [])
    assert.match(href, /SIGN_IN_FOR_APPLICATION/, href);
  // The email waits in this tab's storage, and the link promises it only when it was stored.
  const exists = card.match(/if \(result\.status === 409\) \{[\s\S]*?\n {4}\}/)?.[0] ?? "";
  assert.match(
    exists,
    /window\.sessionStorage\.setItem\(PREFILL_KEY, JSON\.stringify\(prefill\)\);\s*handedOver = true;/,
  );
  assert.match(exists, /signInLabel: handedOver \? "Hyr me këtë email" : "Hyr në llogari"/);
  assert.match(
    card,
    /const prefill = \{\s*firstName: values\.firstName,\s*lastName: values\.lastName,\s*email: values\.email,/,
  );
  // The sign-in page reads it from there when its address names no email.
  const loginForm = read("app/hostinger-login/HostingerLoginForm.tsx");
  assert.match(
    loginForm,
    /const saved = window\.sessionStorage\.getItem\(PREFILL_KEY\);[\s\S]*?if \(typeof parsed\.email === "string"\) setEmail\(/,
  );
});

test("the centre search ignores diacritics and stray spaces and covers every test centre", () => {
  const finder = read("app/components/PublicInteractiveSections.tsx");
  assert.match(finder, /\.normalize\("NFD"\)/);
  assert.match(finder, /\.replace\(\/\\p\{M\}\/gu, ""\)/);
  assert.match(finder, /\.trim\(\)/);
  assert.match(finder, /DEMO_CENTERS\.map\(/);
  assert.match(finder, /role="search"/);
  assert.match(finder, /role="status"/);
  // A failed load is one sentence and a retry; the reason stays out of the page.
  assert.doesNotMatch(finder, /error\.message|String\(error\)|setError\(/);
  assert.match(finder, /Provo përsëri/);
  // Dates carry the weekday and the year.
  assert.match(finder, /formatDateTime\(event\.event_date, "weekday"\)/);
  assert.match(finder, /parts\.year/);
});

test("the landing card, footer and titles hold up: long names, legal links, one heading per idea", () => {
  const styles = read("app/landing-unique.css");
  const chrome = read("app/components/SiteChrome.tsx");
  // A long unbroken name wraps inside the card, and the card's footer link is a full tap target.
  assert.match(styles, /\.account-card \{[^}]*grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(styles, /\.account-card h2 \{[^}]*overflow-wrap: anywhere/);
  assert.match(styles, /\.account-card-foot a \{[^}]*min-height: 44px/);
  // The registration form refers to the terms and the code of conduct; the footer links to both.
  assert.match(chrome, /<Link href="\/legal#terms">/);
  assert.match(chrome, /<Link href="\/legal#conduct">/);
  // The step list does not repeat the card's heading word for word.
  const content = read("lib/content.ts");
  assert.doesNotMatch(content, /steps: \[\s*\[\s*"Krijo llogarinë"/);
  assert.match(read("app/donacione/page.tsx"), /title: "Donacione — Platforma e Anëtarësimit"/);
});

test("the landing page works before its script runs and without it", () => {
  const finder = read("app/components/PublicInteractiveSections.tsx");
  const mobile = read("app/components/PublicMobileNavigation.tsx");
  const chrome = read("app/components/SiteChrome.tsx");
  // Until the menu can open, its spot is a link to the footer navigation.
  assert.match(mobile, /useSyncExternalStore\(\s*noSubscription,\s*\(\) => true,\s*\(\) => false,?\s*\)/);
  assert.match(
    mobile,
    /if \(!interactive\) \{[\s\S]*?<a className="public-menu-toggle" href="#footer-navigation"/,
  );
  assert.match(chrome, /<div className="footer-top" id="footer-navigation"/);
  // Centre cards are native disclosures, and a search sent without script is filtered on the server.
  assert.match(finder, /<details[\s\S]*?onToggle=/);
  assert.match(finder, /<summary>/);
  // Each centre keeps a heading, inside its summary, so heading navigation lists the centres.
  assert.match(finder, /<summary>\s*<h3>\{center\.name\}<\/h3>/);
  const styles = compact(read("app/landing-unique.css"));
  assert.match(styles, /\.lp-center-listsummaryh3\{[^}]*margin:0;[^}]*color:inherit;[^}]*font:inherit;/);
  assert.doesNotMatch(finder, /aria-expanded=\{open\}\s*aria-controls=\{`\$\{center\.id\}/);
  assert.match(finder, /action="\/#kerko-qendren"/);
  assert.match(finder, /useState\(initialQuery\)/);
  assert.match(read("app/page.tsx"), /initialQuery=\{centerQuery\}/);
  // The server reads the meetings and notices with the page, so they show without script and nothing below
  // them moves once a link such as /#fillo has scrolled there. A failed read leaves the page standing.
  assert.match(
    read("app/page.tsx"),
    /async function readPublished\(\)[^{]*\{\s*try \{[\s\S]*?publicEvents\(\), publicNotices\(\)[\s\S]*?\} catch \{\s*return null;/,
  );
  assert.match(finder, /published \? "ready" : "loading"/);
  assert.match(finder, /if \(readWithPage\) return;/);
  // When that read failed, the events list says what to do without script instead of loading forever.
  assert.match(finder, /className="needs-script">Duke ngarkuar takimet/);
  assert.match(finder, /<noscript>[\s\S]*?Lista e takimeve ka nevojë për JavaScript\./);
});

test("the donation preview keeps its review step in the browser history", () => {
  const preview = read("app/donacione/GuestDonationPreview.tsx");
  assert.match(
    preview,
    /window\.history\.pushState\(\{ donationReview: cents, donationAmount: amount \}, ""\)/,
  );
  assert.match(preview, /addEventListener\("popstate", onHistory\)/);
  assert.match(preview, /<FormField\s+id="guest-amount"/);
  // The contribution button of the landing page opens the donation page, not the sign-in wall.
  assert.match(read("app/page.tsx"), /<Link href="\/donacione" className="button button-white">/);
});

test("an administrative account is led to the console, never into the member portal", () => {
  const portal = compact(read("app/portal/page.tsx"));
  // The portal page refuses a staff account with 403 before any portal renders, and the page it gets, like the
  // console's denied page, tells it where its work is.
  assert.match(portal, /if\(isAdminUser\(user\)\)forbidden\(\);return\(<MemberPortal/);
  const denied = compact(read("app/portal/forbidden.tsx"));
  assert.match(
    denied,
    /return\(<divclassName="admin-denied-page"><ConceptBar\/><mainclassName="access-denied">/,
  );
  assert.match(denied, /<aclassName="button"href="\/admin">Hapadministratën<\/a>/);
  assert.match(
    denied,
    /href=\{chatGPTSignOutPath\("\/login\?mode=login&return_to=%2Fportal"\)\}>Dildhehyrsianëtar<\/LogoutControl>/,
  );
  assert.match(denied, /<aclassName="text-link"href="\/">Kthehunëfaqenkryesore<\/a>/);
  assert.match(portal, /<MemberPortal/, "members keep their portal");
  // The landing page's meetings lead a staff account to the console's module for them when one of
  // its roles opens it, and to the console's front page when none does.
  const sections = read("app/components/PublicInteractiveSections.tsx");
  assert.match(sections, /const eventsHref = staff\s*\? staffEvents\s*\? "\/admin#events"\s*: "\/admin"/);
  assert.match(sections, /staffEvents\s*\? "Hap ngjarjet në administratë"\s*: "Hap administratën"/);
  assert.match(
    compact(read("app/page.tsx")),
    /<PublicInteractiveSectionspublished=\{published\}signedIn=\{signedIn\}staff=\{Boolean\(session\?\.admin\)\}staffEvents=\{Boolean\(session\?\.adminModules\.includes\("events"\)\)\}\/>/,
  );
  // The donation page's way "with an account" leads a staff account to Finance when its roles open it,
  // otherwise to the console's front page, and the guest preview offers no switch.
  const donations = read("app/donacione/page.tsx");
  assert.match(donations, /const staff = Boolean\(user\?\.admin\);/);
  assert.match(donations, /const financeInConsole = Boolean\(user\?\.adminModules\.includes\("finance"\)\);/);
  assert.match(
    donations,
    /\{staff \? \(\s*<a className="donation-choice" href=\{financeInConsole \? "\/admin#finance" : "\/admin"\}>/,
  );
  assert.match(donations, /financeInConsole \? "Hap Financat në administratë" : "Hap administratën"/);
  assert.match(donations, /<GuestDonationPreview accountHref=\{staff \? null : accountHref\} \/>/);
  // The public session carries the modules from the roles the account holds, never from the browser.
  const publicSession = read("app/components/publicSession.ts");
  assert.match(publicSession, /const \{ roles \} = getAdminAccess\(user\);/);
  assert.match(publicSession, /admin: roles\.length > 0,\s*adminModules: staffModules\(roles\),/);
  assert.match(read("app/donacione/GuestDonationPreview.tsx"), /\{accountHref && \(/);
});

test("a public page links a staff account only to a console module one of its roles opens", () => {
  const { staffModules } = run(read("app/components/staffModules.ts"));
  // The roles and their modules as the console defines them.
  const console = read("app/admin/AdminClient.tsx");
  const roles = console.match(/export const roles: Record<AdminRole,[\s\S]*?\n};\n/)?.[0] ?? "";
  const consoleModules = Object.fromEntries(
    [...roles.matchAll(/\n {2}(\w+): \{[\s\S]*?modules: \[([^\]]*)\]/g)].map(([, role, list]) => [
      role,
      [...list.matchAll(/"(\w+)"/g)].map(([, name]) => name),
    ]),
  );
  assert.deepEqual(Object.keys(consoleModules).sort(), ["auditor", "coordinator", "finance", "privacy"]);
  for (const role of Object.keys(consoleModules)) {
    const linked = staffModules([role]);
    for (const name of ["events", "finance", "cms"])
      assert.equal(linked.includes(name), consoleModules[role].includes(name), `${role} ${name}`);
  }
  // Several roles open what any of them opens; no role opens nothing linked.
  assert.deepEqual(staffModules(["privacy", "finance"]), ["finance"]);
  assert.deepEqual(staffModules(["coordinator", "finance"]), ["events", "finance", "cms"]);
  assert.deepEqual(staffModules([]), []);
});
