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

const SITE = "https://anetari.example";

test("the calendar file escapes, folds and lists each upcoming public event once", () => {
  const calendar = compile(read("app/ngjarjet/calendar.ts"));
  assert.equal(calendar.eventAnchor("public-event-takim-i-hapur"), "ngjarja-public-event-takim-i-hapur");
  assert.equal(calendar.calendarHref(), "/ngjarjet/kalendari.ics");
  assert.equal(calendar.calendarHref("a b&c"), "/ngjarjet/kalendari.ics?ngjarja=a%20b%26c");

  const start = Date.UTC(2026, 11, 22, 16, 0, 0);
  const events = [
    {
      id: "public-event-a",
      title: "Takim; me, presje\\ dhe vijë",
      description: `Rreshti sipër\r\nRreshti poshtë\u0007${" Ë".repeat(60)}`,
      location: "Prishtinë",
      event_date: start,
      capacity: 60,
      target_unit_id: "national",
    },
    {
      id: "public-event-b",
      title: "Dita e vullnetarëve",
      description: "  ",
      location: "  ",
      event_date: start + 86_400_000,
      capacity: 20,
      target_unit_id: "national",
    },
  ];
  const file = calendar.eventsCalendar(events, { origin: SITE, now: start - 60_000 });

  // Every line ends in CRLF and none is longer than 75 octets; a continuation starts with a space.
  assert.ok(file.endsWith("\r\n"));
  assert.doesNotMatch(file.replace(/\r\n/g, ""), /[\r\n]/, "no bare line break");
  const physical = file.split("\r\n").slice(0, -1);
  for (const line of physical) assert.ok(Buffer.byteLength(line, "utf8") <= 75, line);
  assert.ok(
    physical.some((line) => line.startsWith(" ")),
    "the long description is folded",
  );

  const lines = file.replace(/\r\n /g, "").split("\r\n");
  assert.equal(lines[0], "BEGIN:VCALENDAR");
  assert.equal(lines.at(-2), "END:VCALENDAR");
  assert.equal(lines.filter((line) => line === "BEGIN:VEVENT").length, events.length);
  assert.ok(lines.includes("UID:public-event-a@anetari.example"));
  assert.ok(lines.includes("DTSTAMP:20261222T155900Z"));
  assert.ok(lines.includes("DTSTART:20261222T160000Z"));
  assert.ok(lines.includes("DTSTART:20261223T160000Z"));
  // Separators and backslashes are escaped, so a title never splits a field. The file leaves the site,
  // so the calendar's name and every title, which are what a calendar shows, say that it is the concept.
  assert.ok(lines.includes("SUMMARY:Takim\\; me\\, presje\\\\ dhe vijë (koncept QA)"));
  assert.ok(lines.includes("X-WR-CALNAME:Ngjarjet publike · koncept QA · Platforma e Anëtarësimit"));
  const summaries = lines.filter((line) => line.startsWith("SUMMARY:"));
  assert.equal(summaries.length, events.length);
  for (const summary of summaries) assert.ok(summary.endsWith(" (koncept QA)"), summary);
  assert.ok(lines.includes(`URL:${SITE}/ngjarjet#ngjarja-public-event-a`));
  // Line breaks travel as \n and control characters are dropped.
  const described = lines.find((line) => line.startsWith("DESCRIPTION:Rreshti"));
  assert.match(described, /^DESCRIPTION:Rreshti sipër\\nRreshti poshtë Ë Ë/);
  assert.ok(!described.includes("\u0007"), "the bell character is dropped");
  assert.match(described, /Regjistrimi bëhet në portal: https:\/\/anetari\.example\/portal#events/);
  assert.match(described, /të dhëna fiktive/);
  // An event without a place has no LOCATION, and an empty description says that none was written.
  assert.deepEqual(
    lines.filter((line) => line.startsWith("LOCATION:")),
    ["LOCATION:Prishtinë"],
  );
  assert.ok(lines.some((line) => line.startsWith("DESCRIPTION:Organizatori nuk ka shtuar ende përshkrim.")));

  // No events still make a valid calendar, with nothing in it.
  const empty = calendar.eventsCalendar([], { origin: SITE, now: start });
  assert.match(empty, /^BEGIN:VCALENDAR\r\n[\s\S]*\r\nEND:VCALENDAR\r\n$/);
  assert.doesNotMatch(empty, /VEVENT/);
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
});

test("the Përfshihu page leads each reader to what their account opens", () => {
  const destination = compile(read("app/login/destination.ts"));
  const access = compile(read("app/perfshihu/access.ts"), { "../login/destination": destination });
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
