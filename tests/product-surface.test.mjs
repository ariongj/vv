import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import { compact, wizardSource } from "./support/source.mjs";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
// The member portal keeps one file per module next to PortalClient.tsx, so
// assertions about what the portal does read those files together.
const readPortal = async () => {
  const folder = new URL("../app/portal/", import.meta.url);
  const names = (await readdir(folder)).filter((name) => /\.tsx?$/.test(name)).sort();
  const sources = await Promise.all(names.map((name) => readFile(new URL(name, folder), "utf8")));
  return sources.join("\n");
};

test("member, admin CRM, CMS, and legal routes exist", async () => {
  const [portal, admin, content, legal, favicon] = await Promise.all([
    read("app/portal/page.tsx"),
    read("app/admin/AdminClient.tsx"),
    read("lib/content.ts"),
    read("app/legal/page.tsx"),
    read("app/favicon.ico/route.ts"),
  ]);
  assert.match(portal, /PortalClient/);
  assert.match(admin, /members|anëtar/i);
  assert.match(admin, /cms/i);
  assert.match(content, /applications|aplik/i);
  assert.match(legal, /Privat|privacy/i);
  // The favicon is the small mark the header shows, not the full-size original.
  const target = favicon.match(/location:\s*"(\/[^"]+)"/)?.[1];
  assert.equal(target, "/vv-logo-mark.png");
  assert.doesNotMatch(favicon, /request\.url/);
  const mark = await readFile(new URL(`../public${target}`, import.meta.url));
  // A PNG whose IHDR names a small square: large enough for a sharp tab icon, small enough to load at once.
  assert.equal(mark.subarray(1, 4).toString("latin1"), "PNG");
  const [width, height] = [mark.readUInt32BE(16), mark.readUInt32BE(20)];
  assert.equal(width, height, "the favicon is square");
  assert.ok(width >= 32 && width <= 256, `the favicon is ${width}px wide`);
  assert.ok(mark.length < 8 * 1024, `the favicon is ${mark.length} bytes`);
});

test("mobile navigation, reduced motion, and visible focus states are defined", async () => {
  const css = await read("app/app-ui.css");
  const globals = await read("app/globals.css");
  const mobile = await read("app/mobile.css");
  const combined = `${css}\n${globals}\n${mobile}`;
  assert.match(combined, /mobile-product-nav/);
  assert.match(combined, /@media\s*\(max-width:/);
  assert.match(combined, /prefers-reduced-motion/);
  assert.match(combined, /focus-visible/);
  assert.match(mobile, /min-height:\s*48px/);
  assert.match(mobile, /font-size:\s*16px/);
  // The sign-in rules live with the other public pages; a password field and the form can shrink on a narrow phone.
  const publicPages = compact(await read("app/landing-unique.css"));
  assert.match(publicPages, /\.password-field\{display:grid;grid-template-columns:minmax\(0,1fr\)auto;/);
  assert.match(publicPages, /\.password-fieldinput\{width:100%;min-width:0;/);
  assert.match(publicPages, /\.hostinger-auth-form\{display:grid;grid-template-columns:minmax\(0,1fr\);/);
});

test("landing enrollment starts empty and carries only QA prefill into account creation", async () => {
  const [home, heroForm, wizard, accountAccess] = await Promise.all([
    read("app/page.tsx"),
    read("app/components/HeroEnrollmentForm.tsx"),
    read("app/apliko/ApplicationWizard.tsx"),
    read("app/components/accountAccess.ts"),
  ]);
  assert.match(home, /<HeroEnrollmentForm\b[^>]*\/>/);
  // The key is shared with the sign-in form, so both hand the same prefill to the wizard.
  assert.match(accountAccess, /PREFILL_KEY = "vv-enrollment-prefill-v2"/);
  assert.match(heroForm, /sessionStorage\.setItem\(PREFILL_KEY/);
  assert.match(heroForm, /firstName: ""/);
  assert.match(heroForm, /lastName: ""/);
  assert.match(heroForm, /email: ""/);
  assert.match(heroForm, /mode=register&return_to=%2Fapliko/);
  assert.match(wizard, /vv-enrollment-prefill-v2/);
  for (const field of ["firstName", "lastName", "municipality", "phone"]) {
    assert.match(heroForm, new RegExp(field));
    assert.match(wizard, new RegExp(`prefill\\.${field}`));
  }
  assert.match(heroForm, /email/);
  // The account's email always comes from the session, never from the prefill.
  assert.match(wizard, /applicationPayload\(form, session\.email\)/);
  assert.doesNotMatch(wizard, /prefill\.email/);
});

test("every visible demo action is backed by the application API", async () => {
  const api = await read("app/api/demo/route.ts");
  for (const action of [
    "submit_application",
    "activate_membership",
    "review_application",
    "submit_suggestion",
    "rsvp",
    "volunteer_interest",
    "simulate_contribution",
    "update_preferences",
    "enable_mfa",
    "mark_notifications_read",
    "create_privacy_request",
    "create_poll",
    "vote",
    "create_content_draft",
    "create_content_version",
    "publish_content",
    "create_event",
    "test_campaign",
    "assign_suggestion",
    "create_population_plan",
    "update_privacy_request",
    "generate_export",
  ]) {
    assert.match(api, new RegExp(action));
  }
});

test("administrator writes are permission checked on both UI and API", async () => {
  const [api, admin, voting, cms] = await Promise.all([
    read("app/api/demo/route.ts"),
    read("app/admin/AdminClient.tsx"),
    read("app/admin/VotingAdmin.tsx"),
    read("app/admin/CmsAdmin.tsx"),
  ]);
  assert.match(api, /adminPermissions/);
  assert.match(api, /status:\s*403/);
  assert.match(api, /review_application:\s*\["coordinator"\]/);
  assert.match(api, /generate_export:\s*\["finance"\]/);
  assert.match(admin, /auditor/);
  assert.match(admin, /Vetëm lexim/);
  assert.match(voting, /actorRole/);
  assert.match(cms, /actorRole/);
});

test("member workflows rehydrate stored state and expose real controls", async () => {
  const portal = await readPortal();
  for (const record of [
    "rsvps",
    "suggestions",
    "contributions",
    "notifications",
    "volunteerInterests",
    "privacyRequests",
    "preferences",
  ]) {
    assert.match(portal, new RegExp(record));
  }
  assert.match(portal, /downloadText/);
  assert.match(portal, /receipt/);
  assert.match(portal, /mark_notifications_read/);
});

test("public QA accounts require example domains and forms do not expose seeded personal data", async () => {
  const [hero, accountAccess, activation, authApi] = await Promise.all([
    read("app/components/HeroEnrollmentForm.tsx"),
    read("app/components/accountAccess.ts"),
    read("app/aktivizo/ActivationDemo.tsx"),
    read("app/api/hostinger-auth/route.ts"),
  ]);
  // The landing card and the sign-in form check addresses with one shared rule, the same one the server applies.
  assert.match(accountAccess, /@\(demo\\\.\)\?example\\\.com/);
  assert.match(hero, /emailError\(values\.email\)/);
  const rule = (source, name) => source.match(new RegExp(`const ${name} = (.+);`))?.[1];
  assert.ok(rule(authApi, "QA_EMAIL"));
  assert.equal(rule(accountAccess, "QA_EMAIL"), rule(authApi, "QA_EMAIL"));
  // A person's name has one rule, kept in the data API's rules: the account forms and the
  // server's registration use it rather than a copy of their own.
  for (const source of [accountAccess, authApi]) assert.doesNotMatch(source, /const DISPLAY_NAME/);
  assert.match(
    accountAccess,
    /import \{ NAME_MAX_LENGTH, personNameError \} from "@\/app\/api\/demo\/rules"/,
  );
  assert.match(authApi, /const error = displayNameError\(displayName\);/);
  assert.match(authApi, /const firstProblem = namePartError\(firstName, "Emri"\);/);
  assert.match(authApi, /const QA_EMAIL/);
  assert.match(authApi, /@example\.com/);
  assert.match(activation, /useState\(""\)/);
  // The fields start empty and are never filled with a registry record. The fictional
  // pairs of the QA registry are only listed in the page's QA note, for testers to copy.
  assert.doesNotMatch(activation, /useState\("[^"]+"\)/);
  assert.doesNotMatch(activation, /(?:value|defaultValue)=\{?"[^"]*(?:VV-QA|@)/);
  assert.match(activation, /aria-label="Çiftet e testimit"[\s\S]*TEST_PAIRS\.map/);
});

test("poll settings are submitted rather than decorative", async () => {
  const voting = await read("app/admin/VotingAdmin.tsx");
  for (const value of ["audience", "resultVisibility", "durationDays", "ballotType"]) {
    assert.match(voting, new RegExp(value));
  }
});

test("internal links use native document navigation and logout uses a revoking POST control", async () => {
  const safeLink = await read("app/components/SafeLink.tsx");
  assert.match(safeLink, /<a\s+\{\.\.\.props\}>\{children\}<\/a>/);
  assert.doesNotMatch(safeLink, /from\s+["']next\/link["']/);

  const safeLinkConsumers = await Promise.all([
    read("app/page.tsx"),
    read("app/apliko/ApplicationWizard.tsx"),
    read("app/components/PublicInteractiveSections.tsx"),
    read("app/components/SiteChrome.tsx"),
    read("app/portal/PortalClient.tsx"),
  ]);
  for (const consumer of safeLinkConsumers) {
    assert.doesNotMatch(consumer, /from\s+["']next\/link["']/);
    assert.match(consumer, /SafeLink as Link/);
  }
  const [activation, shell, login, logout] = await Promise.all([
    read("app/aktivizo/ActivationDemo.tsx"),
    read("app/components/ProductShell.tsx"),
    read("app/login/page.tsx"),
    read("app/components/LogoutControl.tsx"),
  ]);
  assert.match(activation, /<a href="\/">Mbyll<\/a>/);
  assert.match(shell, /LogoutControl className="sidebar-exit"/);
  assert.match(login, /Kthehu në faqen kryesore/);
  assert.match(logout, /method: "POST"/);
  assert.match(logout, /action: "logout"/);
  assert.match(logout, /clearEnrollmentStorage/);
});

test("application, member portal, and admin routes use server identity and authorization", async () => {
  const [applyPage, portalPage, activationPage, adminPage, auth, api, login] = await Promise.all([
    read("app/apliko/page.tsx"),
    read("app/portal/page.tsx"),
    read("app/aktivizo/page.tsx"),
    read("app/admin/page.tsx"),
    read("app/chatgpt-auth.ts"),
    read("app/api/demo/route.ts"),
    read("app/login/page.tsx"),
  ]);
  assert.match(applyPage, /requireChatGPTUser\("\/apliko"\)/);
  assert.match(portalPage, /requireChatGPTUser\("\/portal"\)/);
  assert.match(activationPage, /requireChatGPTUser\("\/aktivizo"\)/);
  assert.match(adminPage, /getAdminAccess/);
  assert.match(adminPage, /allowedRoles=\{access\.roles\}/);
  // An account without a role is refused with 403 and the page in forbidden.tsx, not a success page.
  assert.match(adminPage, /if \(!access\.roles\.length\) forbidden\(\);/);
  const adminForbidden = await read("app/admin/forbidden.tsx");
  assert.match(adminForbidden, /Kjo llogari nuk ka rol administrativ\./);
  assert.match(adminForbidden, /chatGPTSignOutPath\("\/login\?mode=admin"\)/);
  // The portal refuses an administrative account the same way: 403 and the page in its own forbidden.tsx, called
  // before any portal renders, after a signed-out visitor has been sent to sign in.
  assert.match(
    portalPage,
    /const user = await requireChatGPTUser\("\/portal"\);[\s\S]*?if \(isAdminUser\(user\)\) forbidden\(\);\s*return \(\s*<MemberPortal/,
  );
  assert.doesNotMatch(portalPage, /access-denied/, "the refusal is not rendered by the portal page itself");
  const portalForbidden = await read("app/portal/forbidden.tsx");
  assert.match(portalForbidden, /Kjo llogari është administrative\./);
  assert.match(portalForbidden, /<a className="button" href="\/admin">/);
  assert.match(portalForbidden, /chatGPTSignOutPath\("\/login\?mode=login&return_to=%2Fportal"\)/);
  assert.match(auth, /QA_ADMIN_ROLE_ASSIGNMENTS/);
  assert.match(auth, /QA_ADMIN_ROLE_ASSIGNMENTS/);
  assert.match(auth, /return \{ roles: \[\], centerIds: \[\] \}/);
  assert.match(api, /getChatGPTUser/);
  assert.match(api, /Kjo llogari nuk ka qasje administrative/);
  assert.match(login, /isAdminUser\(user\) \? "\/admin" : "\/portal"/);
  assert.match(login, /HostingerLoginForm/);
  assert.match(login, /initialMode/);
});

test("public entry points open the correct enrollment, member, and admin journeys", async () => {
  const [chrome, mobile, auth, login] = await Promise.all([
    read("app/components/SiteChrome.tsx"),
    read("app/components/PublicMobileNavigation.tsx"),
    read("app/chatgpt-auth.ts"),
    read("app/login/page.tsx"),
    read("app/components/LogoutControl.tsx"),
  ]);
  // "Apliko" opens the landing card, the registration form that also asks for the municipality.
  assert.match(compact(chrome), /href="\/#fillo">Apliko/);
  assert.match(compact(chrome), /href="\/login\?return_to=\/portal">Hyr/);
  assert.match(compact(chrome), /href="\/login\?mode=admin&return_to=\/admin">Admin/);
  assert.match(mobile, /Apliko \/ krijo llogari/);
  assert.match(mobile, /Portali i anëtarit/);
  assert.match(auth, /safeReturnTo\.startsWith\("\/apliko"\)/);
  assert.match(auth, /safeReturnTo\.startsWith\("\/admin"\)/);
  assert.match(login, /!user && !isHostingerRuntime\(\)/);
  assert.match(login, /redirect\(chatGPTSignInPath\(sitesReturnTo\)\)/);
});

test("submitted application identity persists and status flows from CRM back to the member", async () => {
  const [runtime, api, portal, admin, applications, dashboard] = await Promise.all([
    read("lib/demo-db.ts"),
    read("app/api/demo/route.ts"),
    readPortal(),
    read("app/admin/AdminClient.tsx"),
    read("app/admin/Applications.tsx"),
    read("app/admin/Dashboard.tsx"),
  ]);
  assert.match(runtime, /demo_application_profiles/);
  assert.match(runtime, /demo_application_status_history/);
  for (const field of ["firstName", "lastName", "birthDate", "municipality", "phone", "personalNumber"])
    assert.match(api, new RegExp(field));
  assert.match(api, /applicationHistory/);
  assert.match(portal, /account\.reference_number/);
  assert.match(portal, /application-tracker/);
  assert.match(applications, /row\.first_name/);
  assert.match(admin, /data\.members/);
  assert.match(dashboard, /data\.audits/);
  assert.match(admin, /Baza e lidhur/);
});

test("admin member registry and audit screen use durable database records", async () => {
  const [runtime, api, members, security, adminApi] = await Promise.all([
    read("lib/demo-db.ts"),
    read("app/api/demo/route.ts"),
    read("app/admin/Members.tsx"),
    read("app/admin/Security.tsx"),
    read("app/admin/adminApi.ts"),
  ]);
  assert.match(runtime, /CREATE TABLE IF NOT EXISTS demo_members/);
  assert.match(runtime, /idx_demo_members_status_updated/);
  assert.match(api, /members: memberPageRows/);
  assert.match(api, /memberPage:/);
  assert.match(api, /INSERT INTO demo_members/);
  assert.doesNotMatch(members, /const rows = \[\["VV-DEMO-02481"/);
  assert.match(compact(members), /functionMembers\(\{rows,page,onLoad,(onOpenApplication,)?\}/);
  assert.match(security, /<AuditLog role=\{role\}/);
  const audit = await read("app/admin/AuditLog.tsx");
  assert.match(audit, /scope: "audit"/);
  assert.match(audit, /adminRead</);
  assert.match(adminApi, /cache: "no-store"/);
  assert.match(audit, /Rifresko auditin/);
});

test("enrollment is a journey of six named steps with announced progress and a phone-specific progress row", async () => {
  const [wizard, model, styles, globals] = await Promise.all([
    read("app/apliko/ApplicationWizard.tsx"),
    read("app/apliko/wizard-model.ts"),
    read("app/app-ui.css"),
    read("app/globals.css"),
  ]);
  // One name per step, used by the list of steps, the heading and the review.
  for (const label of ["Të dhënat", "Qendra", "Komunikimi", "Kontributi", "Deklaratat", "Rishikimi"]) {
    assert.match(model, new RegExp(`label: "${label}"`));
  }
  // A completed step is said in words and announced politely, in the page and not in an overlay.
  assert.match(model, /saved: "Të dhënat u ruajtën\."/);
  assert.match(wizard, /role="status" aria-live="polite"/);
  assert.doesNotMatch(compact(styles), /\.apply-kicker[^{]*\{[^}]*position:(fixed|absolute)/);
  // The open step is marked for assistive technology; steps ahead are plain text, not disabled buttons.
  assert.match(wizard, /aria-current="step"/);
  assert.match(styles, /\.apply-steps li\[data-state="upcoming"\] > span/);
  // Progress is shown by names and filled markers only: no counters, ordinals or percentages.
  assert.doesNotMatch(
    wizardSource(),
    /index \+ 1|aria-valuenow|counter-(reset|increment)|Hapi \d|\d+ nga \d+/,
  );
  // Phones get a row of markers instead of the side list.
  assert.match(styles, /\.apply-progress i\[data-state="current"\]/);
  assert.match(compact(styles), /\.apply-sidebar,\.apply-header-note\{display:none;?\}/);
  assert.match(compact(globals), /prefers-reduced-motion:reduce/);
});

test("continuing cannot submit the wizard before explicit final review", async () => {
  const wizard = await read("app/apliko/ApplicationWizard.tsx");
  const source = compact(wizard);
  // The form's own submit event can only move on to the next step; it never sends.
  assert.match(source, /onSubmit=\{\(event\)=>\{[^}]*event\.preventDefault\(\);next\(\);\}\}/);
  assert.doesNotMatch(wizard, /type="submit"/);
  // Sending is refused anywhere but on the review, right after a step appeared and while a request runs.
  assert.match(
    source,
    /asyncfunctionsubmit\(\)\{if\(!isReview\|\|!settled\(\)\|\|sendingRef\.current\)return;/,
  );
  assert.match(source, /functionnext\(\)\{if\(!settled\(\)\|\|isReview\)return;/);
  assert.match(wizard, /Dorëzo aplikimin/);
  // Problems are listed with links to their fields and focus moves to the first one.
  assert.match(wizard, /FormErrorSummary/);
  assert.match(source, /document\.getElementById\(fieldId\(attempt\.field\)\)/);
});

test("while another account is signed in, the review offers a quiet re-check instead of sending", async () => {
  const wizard = await read("app/apliko/ApplicationWizard.tsx");
  const source = compact(wizard);
  // A staff refusal is the same warning: the wizard only opens for a member.
  assert.match(
    source,
    /if\(data\.code==="account_mismatch"\|\|data\.code==="staff_account"\)returnsetFailure\(accountFailure\(session\.email\)\);/,
  );
  // The warning's own link is the way out: signing in as this account in another tab.
  assert.match(wizard, /<a className="button" href=\{switchBackHref\} target="_blank"/);
  // The action bar of the review then holds a quiet button that checks the session again, not "Dorëzo".
  const actions = source.match(/<divclassName="apply-actionsneeds-script"[\s\S]*?<\/div>/)?.[0] ?? "";
  assert.match(
    actions,
    /\{isReview&&failure\?\.kind==="account"\?\([\s\S]*?<buttontype="button"className="apply-back"onClick=\{\(\)=>voidcheckSession\(true\)\}/,
  );
  assert.match(actions, /"Kontrollopërsërillogarinë"/);
  const recheck = actions.match(/failure\?\.kind==="account"\?\(([\s\S]*?)\):isReview\?/)?.[1] ?? "";
  assert.doesNotMatch(
    recheck,
    /Dorëzo|className="button"|submit\(\)/,
    "no loud sending button during the warning",
  );
  assert.match(
    actions,
    /:isReview\?\(<buttontype="button"className="button"onClick=\{\(\)=>voidsubmit\(\)\}/,
  );
  // The check clears the warning once the right account is back, says so, and otherwise shows it again.
  assert.match(
    source,
    /if\(current\.userId!==session\.userId\)returnsetFailure\(accountFailure\(session\.email\)\);/,
  );
  assert.match(source, /shown\?\.kind==="account"\|\|shown\?\.kind==="session"\?null:shown/);
  assert.match(
    source,
    /if\(pressed\)setSavedNote\(`Jesërish\$\{session\.email\}\.Mundtadorëzoshaplikimin\.`\);/,
  );
  // Returning to the tab runs the same check.
  assert.match(source, /window\.addEventListener\("focus",onReturn\);/);
});

test("an in-page hash keeps the open module, and in-content links open modules at the top", async () => {
  const navigation = await read("app/components/useModuleNavigation.ts");
  const ts = (await import("typescript")).default;
  const { outputText } = ts.transpileModule(navigation.replace(/^"use client";/, ""), {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  });
  const { moduleForHash, itemForHash, moduleOfView } = await import(
    `data:text/javascript,${encodeURIComponent(outputText.replace(/^import .*$/m, ""))}`
  );
  const modules = ["dashboard", "ideas", "privacy"];
  assert.equal(moduleForHash("#ideas", modules, "dashboard"), "ideas");
  assert.equal(moduleForHash("#idea-title", modules, "ideas"), "ideas", "a field link keeps the form open");
  assert.equal(moduleForHash("#module-content", modules, "privacy"), "privacy");
  assert.equal(moduleForHash("", modules, "ideas"), "dashboard");
  assert.equal(moduleForHash("#unknown", modules, "gone"), "dashboard");
  // An address can name one event or one poll; it opens the module that shows it.
  assert.equal(moduleForHash("#ngjarja-event-1", ["dashboard", "events"], "dashboard"), "events");
  assert.equal(moduleForHash("#votimi-poll-1", ["dashboard", "voting"], "events"), "voting");
  assert.equal(
    moduleForHash("#votimi-", ["dashboard", "voting"], "voting"),
    "voting",
    "an empty id names no item, so the open module stays",
  );
  assert.deepEqual(itemForHash("#ngjarja-qa-activity-v27-event-1"), {
    module: "events",
    id: "qa-activity-v27-event-1",
  });
  assert.deepEqual(itemForHash("#votimi-poll-1"), { module: "voting", id: "poll-1" });
  assert.equal(itemForHash("#idea-title"), null);
  assert.equal(itemForHash("#votimi-"), null);
  // An address can name one view of a module: #kalendari opens the events, on their month view.
  assert.equal(moduleForHash("#kalendari", ["dashboard", "events"], "dashboard"), "events");
  assert.equal(moduleForHash("#kalendari", modules, "ideas"), "ideas", "without the events it names nothing");
  assert.equal(moduleOfView("#kalendari"), "events");
  assert.equal(moduleOfView("#constructor"), null);
  assert.equal(moduleOfView("#events"), null);

  const portal = await read("app/portal/PortalClient.tsx");
  assert.match(
    portal,
    /function openModule\(id: string\) \{\s*setActive\(id\);\s*window\.scrollTo\(\{ top: 0/,
  );
  assert.doesNotMatch(portal, /onNavigate=\{setActive\}/, "links inside modules go through openModule");
  // An event the home pointed to is shown once; the next visit to the events opens at the top.
  const events = await read("app/portal/MemberEvents.tsx");
  assert.match(portal, /onFocused=\{eventFocused\}/);
  assert.match(portal, /const eventFocused = useCallback\(\(\) => setEventFocus\(null\), \[\]\);/);
  assert.match(events, /const card = cards\.current\.get\(focus\.id\);\s*onFocused\?\.\(\);/);
  // A poll the home or a link pointed to is shown once in the same way.
  assert.match(portal, /onFocused=\{pollFocused\}/);
  assert.match(portal, /const pollFocused = useCallback\(\(\) => setPollFocus\(null\), \[\]\);/);
  // An item address is read in an effect, never while the loading portal renders.
  assert.match(portal, /const item = itemForHash\(window\.location\.hash\);/);
  assert.match(portal, /window\.addEventListener\("hashchange", showItem\);/);
});

test("a vote from the home opens that exact ballot, and voting sits in the phone bar", async () => {
  const [portal, home] = await Promise.all([
    read("app/portal/PortalClient.tsx"),
    read("app/portal/Home.tsx"),
  ]);
  // Each open poll on the home opens its own ballot; only the "more" row opens the voting as a whole.
  assert.match(home, /run: \(\) => \(onOpenPoll \? onOpenPoll\(poll\.id\) : onNavigate\("voting"\)\)/);
  assert.doesNotMatch(home, /action: "Voto",\s*run: \(\) => onNavigate\("voting"\)/);
  assert.match(portal, /onOpenPoll=\{openPoll\}/);
  assert.match(
    portal,
    /function openPoll\(pollId: string\) \{\s*setPollFocus\(\{ id: pollId \}\);\s*openModule\("voting"\);/,
  );
  // The phone bar holds the first four modules: voting comes before the notifications and the ideas.
  const nav = portal.slice(
    portal.indexOf("const baseNav"),
    portal.indexOf("];", portal.indexOf("const baseNav")),
  );
  const order = [...nav.matchAll(/id: "([a-z]+)"/g)].map((match) => match[1]);
  assert.ok(order.indexOf("voting") >= 0 && order.indexOf("voting") < 4, order.join(", "));
  assert.ok(order.indexOf("voting") < order.indexOf("notifications"), order.join(", "));
  assert.ok(order.indexOf("voting") < order.indexOf("ideas"), order.join(", "));
});

test("a failed vote or voting list never replaces the portal or claims there is nothing to vote on", async () => {
  const [portal, voting, home] = await Promise.all([
    read("app/portal/PortalClient.tsx"),
    read("app/portal/Voting.tsx"),
    read("app/portal/Home.tsx"),
  ]);
  // The voting module reads only the voting list, and quietly after a refused vote.
  assert.match(compact(portal), /<Votingdata=\{voting\}error=\{votingError\}onReload=\{reloadVoting\}/);
  assert.doesNotMatch(portal, /onReload=\{\(\) => load\(\)\}/);
  assert.match(voting, /void onReload\(\{ quiet: true \}\)\.catch/);
  assert.match(voting, /"Vota nuk u regjistrua\."/);
  // A choice refused because a vote already exists is named, never shown as counted.
  assert.match(voting, /Ke votuar më parë në këtë votim\./);
  assert.match(voting, /nuk u regjistrua\.`/);
  // The home says the votes could not be checked, with a retry.
  assert.match(portal, /votingError=\{votingError\}/);
  assert.match(home, /const votingUnknown = member && !voting && Boolean\(votingError\);/);
  assert.match(home, /Votimet nuk u kontrolluan\./);
  assert.match(
    home,
    /\.sort\(\(a, b\) => a\.closes_at - b\.closes_at\)/,
    "the vote that closes first comes first",
  );
  // A named ballot does not promise secrecy in its results.
  assert.match(
    voting,
    /secret\s*\?\s*"Shfaqen vetëm numrat e përbashkët, kurrë kush si votoi\."\s*:\s*"Kjo ishte votë me emër/,
  );
});

test("a decision notice says what was decided and leads to where the decision shows", async () => {
  const [route, notifications] = await Promise.all([
    read("app/api/demo/route.ts"),
    read("app/portal/Notifications.tsx"),
  ]);
  for (const title of [
    "Aplikimi yt u aprovua",
    "Aplikimi yt nuk u aprovua",
    "Administrata kërkon të dhëna shtesë për aplikimin tënd",
    "Anëtarësia jote u pezullua",
    "Anëtarësia jote u lidh me këtë llogari",
    "Anëtarësia jote nuk u lidh me këtë llogari",
  ])
    assert.ok(route.includes(`"${title}"`) || route.includes(`'${title}'`), title);
  assert.doesNotMatch(route, /Statusi i aplikimit u përditësua|Verifikimi i llogarisë u përditësua/);
  assert.match(
    notifications,
    /member\s*\?\s*\{ module: "dashboard", label: "Shiko kartelën e anëtarit", card: true \}\s*:\s*\{ module: "dashboard", label: "Shiko statusin e aplikimit" \}/,
  );
});
