import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { compact } from "./support/source.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/** A module compiled on its own; each import it makes must be one of `modules`. */
function compile(source, modules = {}) {
  const compiled = { exports: {} };
  new Function(
    "exports",
    "require",
    ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
  )(compiled.exports, (specifier) => {
    assert.ok(specifier in modules, `unexpected import of ${specifier}`);
    return modules[specifier];
  });
  return compiled.exports;
}

/** Exported top-level functions of a file, compiled without the rest of it (which may hold JSX). */
function exported(path, ...names) {
  const source = read(path);
  return compile(
    names
      .map((name) => {
        const found = source.match(new RegExp(`\\nexport function ${name}\\([\\s\\S]*?\\n}\\n`))?.[0];
        assert.ok(found, `${name} not found in ${path}`);
        return found;
      })
      .join("\n"),
  );
}

// The public calendar file itself is built by lib/event-calendar.ts and tested in tests/event-calendar.test.mjs.
test("an event has one name in every address: on /ngjarjet, in the portal and in the calendar file", () => {
  const address = compile(read("lib/event-address.ts"));
  assert.equal(address.eventAnchor("public-event-takim-i-hapur"), "ngjarja-public-event-takim-i-hapur");
  assert.equal(address.eventPagePath("public-event-a"), "/ngjarjet#ngjarja-public-event-a");
  assert.equal(address.portalEventPath("public-event-a"), "/portal#ngjarja-public-event-a");
  assert.equal(address.calendarHref(), "/ngjarjet/kalendari.ics");
  assert.equal(address.calendarHref("a b&c"), "/ngjarjet/kalendari.ics?ngjarja=a%20b%26c");
  // The portal opens the same name as the event's row, and sign-in names the part of the portal it leads to.
  const navigation = read("app/components/useModuleNavigation.ts");
  assert.match(navigation, /ITEM_HASHES: Record<string, string> = \{ "ngjarja-": "events"/);
  const destination = compile(read("app/login/destination.ts"));
  const portalPath = address.portalEventPath("public-event-a");
  assert.equal(destination.sectionHash(portalPath.slice("/portal".length)), "#ngjarja-public-event-a");
  assert.equal(destination.destinationName(portalPath), "Portali i anëtarit · Ngjarjet");
  // The longest record id still fits the address a section may have.
  const longest = address.portalEventPath(
    `event-${"0".repeat(8)}-${"0".repeat(4)}-${"0".repeat(4)}-${"0".repeat(4)}-${"0".repeat(12)}`,
  );
  assert.ok(destination.sectionHash(longest.slice("/portal".length)), longest);
});

test("a notice links to its own page and shows the opening of its text, on its list and on the home page", () => {
  const { noticePath, noticeExcerpt } = exported(
    "app/njoftime/NoticeList.tsx",
    "noticePath",
    "noticeExcerpt",
  );
  assert.equal(noticePath("public-notice-shqyrtimi"), "/njoftime/public-notice-shqyrtimi");
  assert.equal(noticePath("a/b c"), "/njoftime/a%2Fb%20c");
  assert.equal(noticeExcerpt("Hyrja e shkurtër.\n\nParagrafi tjetër."), "Hyrja e shkurtër.");
  assert.equal(noticeExcerpt("Rresht\nme   hapësira"), "Rresht me hapësira");
  const long = noticeExcerpt("fjalë ".repeat(80), 160);
  assert.ok(long.length <= 160, long);
  assert.ok(long.endsWith("…"));
  assert.doesNotMatch(long, /\s…$/, "cut at a word");

  // The home page shows the same opening and leads each title to the notice's page.
  const sections = read("app/components/PublicInteractiveSections.tsx");
  assert.match(sections, /import \{ noticeExcerpt, noticePath \} from "\.\.\/njoftime\/NoticeList";/);
  assert.match(
    compact(sections),
    /<h3><Linkhref=\{noticePath\(item\.id\)\}>\{item\.title\}<\/Link><\/h3><p>\{noticeExcerpt\(item\.body,160\)\}<\/p>/,
  );
  assert.doesNotMatch(sections, /<p>\{item\.body\}<\/p>/, "never the whole text collapsed on one line");
  // Without JavaScript the home page's meetings point to the page that lists them from the server, and the
  // sentence above the link says the same instead of asking the visitor to sign in first.
  assert.match(
    compact(sections),
    /<noscript>[\s\S]*?<LinkclassName="text-link"href="\/ngjarjet">[\s\S]*?<\/noscript>/,
  );
  assert.match(sections, /"Pa të, takimet publike i gjen te faqja Ngjarjet; regjistrimi bëhet në portal\."/);
  assert.doesNotMatch(sections, /takimet i gjen në portal pas hyrjes/);
});

test("the notices pages list every language, keep working when a read fails and label their search text", () => {
  const list = read("app/njoftime/page.tsx");
  const notice = read("app/njoftime/[id]/page.tsx");
  const missing = read("app/njoftime/[id]/not-found.tsx");
  // Both read the list that keeps every language; the language-matched reader is the API's.
  for (const source of [list, notice]) {
    assert.match(source, /\bpublicNoticeList\(/);
    assert.doesNotMatch(source, /\bpublicNotices\(/);
  }
  // A failed read of the list leaves the page standing and says so.
  assert.match(
    list,
    /async function readNotices\(\) \{\s*try \{\s*return await publicNoticeList\(\);\s*\} catch \{\s*return null;/,
  );
  assert.match(list, /Njoftimet nuk u lexuan tani\./);
  // The other notices are only a suggestion: when they cannot be read, the notice is shown without them.
  assert.match(
    compact(notice),
    /publicNoticeList\(OTHERS_IN_VIEW\+1\)\.then\(\(list\)=>list\.items,\(\)=>\[\]/,
  );
  // Search results show the description alone, so it says what the notice is.
  assert.match(
    notice,
    /description: `\$\{noticeExcerpt\(notice\.body, \d+\)\} Tekst shembull me të dhëna fiktive\.`/,
  );
  // In the portal a public notice reaches active members only, and no page promises the list holds every notice.
  assert.match(compact(notice), /Nëportal,te«Materialepëranëtarët»,përanëtarëtaktivë\./);
  for (const source of [list, notice, missing])
    assert.doesNotMatch(source, /të gjitha në listë|Të gjitha njoftimet/);
});

test("volunteering is described as the portal does it: sample opportunities and a stored interest", () => {
  const sources = [
    "app/page.tsx",
    "app/perfshihu/page.tsx",
    "app/portal/Volunteer.tsx",
    "app/portal/PortalClient.tsx",
    "lib/content.ts",
    "lib/demo-db.ts",
  ].map((path) => [path, read(path).replace(/\s+/g, " ")]);
  for (const [path, source] of sources) {
    // No console module lists the interests, so nobody agrees a schedule or writes to volunteers in particular.
    assert.doesNotMatch(
      source,
      /cakton koordinatori|caktoni bashkë|Caktohet me koordinatorin|të kontakton për orarin/,
      path,
    );
    assert.doesNotMatch(
      source,
      /Aktivitetet e publikuara|aktivitetet vullnetare të Qendrës|i shkruan brenda portalit/,
      path,
    );
  }
  const perfshihu = read("app/perfshihu/page.tsx");
  assert.match(
    perfshihu,
    /Mundësitë shembull të konceptit janë te Vullnetarizmi në portal, të njëjtat për të gjithë\./,
  );
  // The way to ideas and votes is an active membership, whether it came from an application or an activation.
  for (const path of ["app/page.tsx", "lib/content.ts"])
    assert.doesNotMatch(read(path), /Pas aktivizimit/, path);
});

test("the jump links of Përfshihu bring the focused link into view on the sideways row of a phone", () => {
  const page = read("app/perfshihu/page.tsx");
  const links = read("app/perfshihu/JumpLinks.tsx");
  assert.match(page, /<JumpLinks parts=\{PARTS\} \/>/);
  assert.match(links, /^"use client";/);
  assert.match(links, /<a href=\{`#\$\{part\.id\}`\} onFocus=\{reveal\}>/);
  assert.match(links, /event\.currentTarget\.scrollIntoView\(\{ block: "nearest", inline: "nearest" \}\)/);
  // On a phone the row stays under the sticky header while the page scrolls, in CSS alone, and each part the
  // links lead to comes to rest below both, so its heading is never hidden under them.
  const styles = compact(read("app/site-perfshihu.css"));
  const phone = styles.slice(styles.indexOf("@media(max-width:620px){.vs-perfshihu-jump,"));
  assert.ok(phone.length > 0, "the phone rules of the row");
  assert.match(
    phone,
    /\.vs-perfshihu-jump\{position:sticky;top:var\(--vs-header-height\);z-index:calc\(var\(--layer-topbar\)-1\);/,
  );
  assert.match(
    phone,
    /\.public-page\.vs-perfshihu-jump~\[id\]\{scroll-margin-top:calc\(var\(--vs-header-height\)\+var\(--vs-jump-height\)\+8px\);\}/,
  );
  // The header the row sits under is that tall at this width.
  assert.match(
    compact(read("app/landing-unique.css")),
    /@media\(max-width:980px\)\{\.site-header\{min-height:64px;/,
  );
  // The parts are siblings after the row, so the rule reaches each of them.
  const parts = compact(page);
  for (const part of [
    "anetaresohu",
    "aktivizo",
    "vullnetar",
    "ngjarjet",
    "ide",
    "kontribuo",
    "privatesia",
    "ekipi",
  ]) {
    assert.match(parts, new RegExp(`</section><sectionid="${part}"`), part);
    // The part takes the focus on arrival, so focus never falls back to the page and the next Tab goes on there.
    assert.match(parts, new RegExp(`<sectionid="${part}"[^>]*tabIndex=\\{-1\\}>`), part);
  }
});

test("the Përfshihu page leads each reader to what their account opens", () => {
  const destination = compile(read("app/login/destination.ts"));
  const access = compile(read("app/perfshihu/access.ts"), {
    "../login/destination": destination,
    "@/lib/event-address": compile(read("lib/event-address.ts")),
  });
  const account = {
    displayName: "Test",
    email: "t@example.com",
    admin: false,
    adminModules: [],
    signOutHref: "/dil",
  };
  const staff = (modules) => ({ ...account, admin: true, adminModules: modules });

  assert.equal(access.readerOf(null, null), "visitor");
  assert.equal(access.readerOf(staff([]), { href: "/admin" }), "staff");
  assert.equal(access.readerOf(account, { href: "/portal" }), "member");
  for (const href of ["/apliko", "/aktivizo", "/portal#privacy"])
    assert.equal(access.readerOf(account, { href }), "account", href);

  // A visitor goes through sign-in and comes back to the part of the portal; a member opens it directly.
  assert.equal(access.portalHref("visitor", "voting"), "/login?mode=login&return_to=%2Fportal%23voting");
  assert.equal(access.portalHref("member", "voting"), "/portal#voting");
  assert.equal(access.portalHref("account", "events"), "/portal#events");
  assert.equal(access.portalHref("member", "requests"), "/portal#requests");
  // The calendar shortcut: the public page for a visitor and for staff, the portal's month view for anyone
  // signed in who may register, which is where the meetings of their Qendra are too.
  const calendarOf = (reader, session) =>
    access.shortcuts(reader, session).find((item) => /^Kalendari/.test(item.title))?.href;
  assert.equal(calendarOf("visitor", null), "/ngjarjet");
  assert.equal(calendarOf("staff", staff(["events"])), "/ngjarjet");
  assert.equal(calendarOf("account", account), "/portal#kalendari");
  assert.equal(calendarOf("member", account), "/portal#kalendari");
  const perfshihuPanel = compact(read("app/perfshihu/page.tsx"));
  assert.match(
    perfshihuPanel,
    /title="Regjistrohunëportal\."[\s\S]*?<LinkclassName="button"href=\{PORTAL_CALENDAR\}>Hapkalendarin/,
  );

  // The registration link of one public event opens that event's row in the portal; a visitor signs in and
  // lands on the same row; a staff account gets no portal link at all.
  assert.equal(
    access.portalEventHref("visitor", "public-event-a"),
    "/login?mode=login&return_to=%2Fportal%23ngjarja-public-event-a",
  );
  assert.equal(access.portalEventHref("account", "public-event-a"), "/portal#ngjarja-public-event-a");
  assert.equal(access.portalEventHref("member", "public-event-a"), "/portal#ngjarja-public-event-a");
  assert.equal(access.portalEventHref("staff", "public-event-a"), null);
  // Sign-in reads the event's address out of return_to and names where it leads.
  const back = new URLSearchParams(access.portalEventHref("visitor", "public-event-a").split("?")[1]);
  assert.equal(back.get("return_to"), "/portal#ngjarja-public-event-a");
  assert.equal(destination.destinationName(back.get("return_to")), "Portali i anëtarit · Ngjarjet");

  // A staff account reaches a console module only when one of its roles opens it, and never the portal.
  assert.equal(access.consoleHref(staff(["events"]), "events"), "/admin#events");
  assert.equal(access.consoleHref(staff(["finance"]), "events"), "/admin");
  for (const modules of [[], ["events"], ["finance"], ["events", "finance"]]) {
    const hrefs = access.shortcuts("staff", staff(modules)).map((item) => item.href);
    assert.ok(
      hrefs.every((href) => !href.startsWith("/portal")),
      `staff ${modules.join(",")}: ${hrefs.join(" ")}`,
    );
    assert.equal(hrefs.includes("/admin#events"), modules.includes("events"));
    assert.equal(hrefs.includes("/admin#finance"), modules.includes("finance"));
  }
  for (const item of access.shortcuts("visitor", null))
    assert.ok(
      item.href === "/ngjarjet" || item.href.startsWith("/login?mode=login&return_to=%2Fportal%23"),
      item.href,
    );
  assert.ok(access.shortcuts("member", account).every((item) => item.standing.open));

  // readerOf counts on this: of the ways forward a signed-in person is offered, only an active
  // member's leads to the portal's front page.
  const session = read("app/components/publicSession.ts");
  const nextStep = session.match(/export async function getAccountNextStep\([\s\S]*?\n}\n/)?.[0] ?? "";
  assert.equal(nextStep.match(/\n\s+href: "\/portal",/g)?.length, 1);
  assert.match(
    nextStep,
    /if \(road\.linkedMember \|\| status === "approved"\)\s*return \{\s*href: "\/portal",/,
  );
});

test("every public text that cites the published statute names its revision and that the movement must confirm it", () => {
  const sources = [
    "app/page.tsx",
    "app/levizja/page.tsx",
    "app/qendrat/page.tsx",
    "app/ngjarjet/page.tsx",
    "app/njoftime/page.tsx",
    "app/perfshihu/page.tsx",
    "lib/content.ts",
  ];
  let citing = 0;
  for (const path of sources) {
    const text = read(path).replace(/\s+/g, " ");
    if (!/statut\w* (?:i|të) publikuar/i.test(text)) continue;
    citing += 1;
    assert.match(text, /26 dhjetorit 2021/, `${path} names the revision`);
    assert.match(text, /para çdo përdorimi zyrtar/, `${path} says the movement must confirm it`);
  }
  assert.ok(citing >= 5, "the home page, Lëvizja, Qendrat, Përfshihu and the questions cite it");
  // The structure on /levizja is the statute's, read from one place, beside the published text.
  const levizja = read("app/levizja/page.tsx");
  assert.match(levizja, /\bSTATUTORY_STRUCTURE\b/);
  assert.match(levizja, /\bPUBLISHED_STATUTE_PDF\b/);
});

test("the public wording on events, Centres and the diaspora follows what the platform does", () => {
  const text = (path) => read(path).replace(/\s+/g, " ");
  // The console shows the organisers how many registered and how many wait, never who.
  for (const path of ["app/ngjarjet/page.tsx", "app/portal/MemberEvents.tsx"]) {
    assert.doesNotMatch(text(path), /e sheh vetëm ekipi/i, path);
    assert.match(text(path), /sheh vetëm sa veta janë regjistruar dhe sa presin/, path);
  }
  // A Centre's public events reach people who applied there too, not its members alone.
  assert.doesNotMatch(text("app/levizja/page.tsx"), /i sheh vetëm anëtari i saj/);
  // Someone living abroad finds the diaspora part of /qendrat from its first screen and from the home page.
  assert.match(
    compact(read("app/qendrat/page.tsx")),
    /<aclassName="text-link"href="#mergata">JetonjashtëKosovës\?/u,
  );
  assert.match(read("app/page.tsx"), /href="\/qendrat#mergata"/);
});

test("every registration link of a public event opens that event in the portal, and never for staff", () => {
  // /ngjarjet: each event's button leads to its own row; staff keeps the console's link.
  const ngjarjet = read("app/ngjarjet/page.tsx");
  assert.match(
    compact(ngjarjet),
    /<LinkclassName="button"href=\{action\.eventHref\(event\.id\)\}>\{action\.register\}<spanclassName="sr-only">:\{event\.title\}<\/span><\/Link>/,
  );
  assert.match(ngjarjet, /const eventHref = \(id: string\) => portalEventHref\(reader, id\) \?\? list;/);
  assert.match(ngjarjet, /return \{ \.\.\.console, eventHref: \(\) => console\.href \};/);
  assert.match(ngjarjet, /eventsAction\(session, readerOf\(session, next\)\)/);
  // /perfshihu: each of the soonest events has its own registration link, unless a staff account reads.
  const perfshihu = compact(read("app/perfshihu/page.tsx"));
  assert.match(perfshihu, /constregister=portalEventHref\(reader,event\.id\);/);
  assert.match(
    perfshihu,
    /\{register&&\(<LinkclassName="text-linkvs-perfshihu-event-register"href=\{register\}>/,
  );
  assert.match(perfshihu, /<UpcomingEventsevents=\{events\}reader=\{reader\}\/>/);
  // The home page's meetings: an opened meeting leads to its own row in the portal.
  const sections = compact(read("app/components/PublicInteractiveSections.tsx"));
  assert.match(sections, /constreader=staff\?"staff":signedIn\?"account":"visitor";/);
  assert.match(sections, /constregister=portalEventHref\(reader,event\.id\);/);
  assert.match(sections, /\{register&&\(<LinkclassName="lp-link"href=\{register\}>/);
  // The note that the portal could not open one event is gone with the limit.
  for (const path of [
    "app/ngjarjet/page.tsx",
    "app/perfshihu/page.tsx",
    "app/perfshihu/access.ts",
    "app/components/PublicInteractiveSections.tsx",
  ])
    assert.doesNotMatch(read(path), /does not open a single event|in the name of its link/, path);
});

test("the public site sends requests to Kërkesat e mia and names the portal's parts as the portal does", () => {
  const sitePages = [
    "app/page.tsx",
    "app/levizja/page.tsx",
    "app/qendrat/page.tsx",
    "app/ngjarjet/page.tsx",
    "app/njoftime/page.tsx",
    "app/njoftime/[id]/page.tsx",
    "app/perfshihu/page.tsx",
    "app/perfshihu/access.ts",
    "app/components/SiteChrome.tsx",
    "app/components/PublicInteractiveSections.tsx",
    "app/components/publicSession.ts",
    "lib/content.ts",
  ];
  // Requests live in their own part of the portal; no public page leads to the profile to make one.
  for (const path of sitePages) {
    const source = read(path);
    assert.doesNotMatch(source, /\/portal#privacy|%2Fportal%23privacy|portalHref\(reader, "privacy"\)/, path);
    assert.doesNotMatch(source, /Privatësia në portal|Privatësinë në portal|Hyr te Privatësia/, path);
  }
  const perfshihu = compact(read("app/perfshihu/page.tsx"));
  assert.match(
    perfshihu,
    /<LinkclassName="button"href=\{portalHref\(reader,"requests"\)\}>\{reader==="visitor"\?"HyrteKërkesatemia":"HapKërkesatemianëportal"\}/,
  );
  const chrome = read("app/components/SiteChrome.tsx");
  assert.match(chrome, /<Link href="\/portal#requests">Kërkesat e mia në portal<\/Link>/);
  assert.match(
    chrome,
    /<Link href="\/login\?return_to=%2Fportal%23requests">Kërkesat e mia në portal<\/Link>/,
  );
  // Where a page describes the portal, it uses the portal's own names: the Kalendari view in Ngjarjet, Voto in
  // the phone bar, notices that open their item, and the places left before registering.
  const words = (path) => read(path).replace(/\s+/g, " ");
  assert.match(words("app/perfshihu/page.tsx"), /Pamja Kalendari/);
  assert.match(words("app/perfshihu/page.tsx"), /te “Voto”, në shiritin e poshtëm të portalit/);
  assert.match(words("app/ngjarjet/page.tsx"), /Pamja Kalendari/);
  assert.match(words("app/ngjarjet/page.tsx"), /Portali tregon sa vende kanë mbetur/);
  assert.match(words("app/ngjarjet/page.tsx"), /njoftimi të vjen në portal dhe të çon drejt te takimi/);
  assert.match(words("app/perfshihu/access.ts"), /secili njoftim të çon te ajo për të cilën flet/);
  assert.match(words("lib/content.ts"), /në pamjen Kalendari, shiko sa vende kanë mbetur/);
  assert.match(words("lib/content.ts"), /te Kërkesat e mia/);
  // The portal really has those parts under those names.
  assert.match(read("app/portal/MemberEvents.tsx"), /\["calendar", "Kalendari"\]/);
  assert.match(
    read("app/portal/PortalClient.tsx"),
    /\{ id: "voting", label: "Votime dhe konsultime", short: "Voto" \}/,
  );
  assert.match(
    read("app/portal/PortalClient.tsx"),
    /\{ id: "requests", label: "Kërkesat e mia", short: "Kërkesat" \}/,
  );
  assert.match(read("app/portal/EventRow.tsx"), /<dt>Vende të lira<\/dt>/);
});
