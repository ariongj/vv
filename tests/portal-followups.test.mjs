// The member portal rendered with its real modules: what a person sees for an
// answer the administration asked for, a reply to an idea, who an event is
// open to and where a notice about the member card leads.
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { compact } from "./support/source.mjs";

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, "..");
const read = (file) => readFileSync(path.join(root, file), "utf8");

/** Loads a source file and, through it, the real files it imports; stubs replace only what is named. */
function loader(stubs = {}) {
  const cache = new Map();
  function resolve(from, id) {
    const base = id.startsWith("@/") ? path.join(root, id.slice(2)) : path.resolve(path.dirname(from), id);
    for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")])
      if (existsSync(candidate) && !candidate.endsWith(path.sep)) return candidate;
    throw new Error(`Cannot resolve ${id} from ${from}`);
  }
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const mod = { exports: {} };
    cache.set(file, mod);
    const code = ts.transpileModule(readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
      },
    }).outputText;
    new Function("require", "module", "exports", code)(
      (id) => {
        if (Object.hasOwn(stubs, id)) return stubs[id];
        if (id.startsWith(".") || id.startsWith("@/")) return load(resolve(file, id));
        return require(id);
      },
      mod,
      mod.exports,
    );
    return mod.exports;
  }
  return (file) => load(path.join(root, file));
}

const now = Date.UTC(2026, 11, 13, 10);
const account = {
  id: "app-1",
  reference_number: "VV-QA-TEST-0001",
  status: "additional_information_requested",
  assigned_center_id: "center-prishtina",
  assigned_point_id: "point-prishtina-dardani",
  submitted_at: now - 86_400_000,
  updated_at: now,
  first_name: "Arta",
  last_name: "Test",
  birth_date: "1990-01-01",
  municipality: "Prishtinë",
  country: "Kosovë",
  phone: "+383 44 000 000",
  preferred_language: "Shqip",
};
const empty = {
  hasActiveMembership: false,
  account: null,
  applicationHistory: [],
  rsvps: [],
  suggestions: [],
  contributions: [],
  annualContributionTotalCents: 0,
  annualPledgeCents: 0,
  notifications: [],
  volunteerInterests: [],
  privacyRequests: [],
  preferences: null,
  events: [],
  content: [],
};
const noop = () => {};
const resolved = async () => ({ existing: false });

function renderHome(data) {
  const { Home } = loader()("app/portal/Home.tsx");
  return renderToStaticMarkup(
    React.createElement(Home, {
      data: { ...empty, ...data },
      voting: null,
      votingError: null,
      session: { displayName: "Arta Test", email: "arta@example.com" },
      onNavigate: noop,
      onOpenEvent: noop,
      onRequest: noop,
      onRetryVoting: resolved,
      onAnswer: resolved,
      onReload: resolved,
    }),
  );
}

test("the administration's request for information is answered on the home, not as a privacy request", () => {
  const asked = renderHome({
    account,
    applicationHistory: [
      {
        id: "h-2",
        from_status: "submitted",
        to_status: "additional_information_requested",
        public_reason: "Shkruaj adresën e plotë me numrin e hyrjes.",
        created_at: now,
      },
    ],
  });
  assert.match(asked, /Përgjigju administratës/);
  assert.match(asked, /<label[^>]*for="pt-answer-details"[^>]*>[\s\S]*?Të dhënat e kërkuara/);
  assert.match(asked, /<textarea[^>]*id="pt-answer-details"[^>]*aria-required="true"/);
  assert.match(asked, /maxLength="2000"/);
  assert.match(asked, /<button class="button" type="submit"[^>]*>Dërgo të dhënat e kërkuara<\/button>/);
  assert.match(
    asked,
    /Shkruaj adresën e plotë me numrin e hyrjes\./,
    "the request stays readable above the form",
  );

  // Once answered, the application waits for its reviewer and no form is offered.
  const waiting = renderHome({ account: { ...account, status: "under_local_review" } });
  assert.doesNotMatch(waiting, /pt-answer-details|Dërgo të dhënat e kërkuara/);
  assert.match(waiting, /Aplikimi yt është në shqyrtim\./);

  // The answer goes to the application through its own action; the privacy form is not involved.
  const home = read("app/portal/Home.tsx");
  const portal = read("app/portal/PortalClient.tsx");
  assert.doesNotMatch(home, /onRequest\("correction"/, "the button no longer opens a correction request");
  assert.match(portal, /postDemo\(\{ action: "answer_information_request", details \}\)/);
  assert.match(portal, /onAnswer=\{answerInformationRequest\}/);
  // A refusal keeps the text: the draft is cleared only after the answer is stored.
  assert.match(
    home,
    /const \{ existing, waiting \} = await onAnswer\(text\);\s*if \(waiting\) \{[^}]*setError\([^}]*return;\s*\}\s*clearDraft\(ANSWER_DRAFT, owner\);\s*onAnswered\(/,
  );
  // The server records the same words again for a later request. Should an answer ever come back as already given
  // while the application still waits, the field says so and keeps the text instead of reporting a success that
  // moved nothing.
  assert.match(portal, /const waiting = status === "additional_information_requested";/);
  assert.match(portal, /return \{ existing: result\.existing === true, waiting \};/);
  assert.match(home, /Këtë tekst e ke dërguar tashmë si përgjigje për një kërkesë të mëparshme\./);
  // The confirmation stands only while the application waits for its reviewer, not beside a later decision.
  assert.match(home, /\) : answered && pending \? \(/);
  assert.match(home, /caught instanceof PortalError && caught\.status === 409\) setStale\(true\)/);
  assert.match(home, /<ProblemNote\s+problem=\{problem\}\s+module="dashboard"/);
});

test("an idea shows the team's reply, its date and its state", () => {
  const { Ideas } = loader()("app/portal/Ideas.tsx");
  const respondedAt = Date.UTC(2026, 11, 10, 12);
  const html = renderToStaticMarkup(
    React.createElement(Ideas, {
      owner: "arta@example.com",
      onSubmit: async () => {},
      items: [
        {
          id: "s-1",
          category: "Komunitet",
          title: "Kënd leximi në lagje",
          description: "Një kënd i vogël leximi për fëmijët.",
          status: "answered",
          private_submission: 1,
          response_text: "Faleminderit, e shqyrtojmë në takimin e muajit.",
          responded_at: respondedAt,
          created_at: Date.UTC(2026, 11, 1),
          updated_at: respondedAt,
        },
        {
          id: "s-2",
          category: "Komunitet",
          title: "Orar më i gjatë",
          status: "closed",
          private_submission: 1,
          response_text: "Nuk mund ta zgjasim orarin këtë vit.",
          responded_at: respondedAt,
          created_at: Date.UTC(2026, 11, 1),
          updated_at: respondedAt,
        },
        {
          id: "s-3",
          category: "Komunitet",
          title: "Ende pa përgjigje",
          status: "submitted",
          private_submission: 1,
          response_text: null,
          responded_at: null,
          created_at: Date.UTC(2026, 11, 1),
          updated_at: Date.UTC(2026, 11, 1),
        },
      ],
    }),
  );
  assert.match(html, /Me përgjigje/);
  assert.match(html, /E mbyllur/);
  assert.match(html, /<details open=""><summary>Përgjigjja e ekipit, më 10 dhjetor 2026<\/summary>/);
  assert.match(html, /Faleminderit, e shqyrtojmë në takimin e muajit\./);
  assert.match(html, /Arsyeja e mbylljes nga ekipi, më 10 dhjetor 2026/);
  assert.match(html, /Nuk mund ta zgjasim orarin këtë vit\./);
  assert.equal(html.match(/<details open="">/g)?.length, 2, "an idea without a reply has no reply block");
});

test("an event says who may come by the console's rule: the public only for national public events", () => {
  const { eventAudience } = loader()("app/portal/portal-data.ts");
  assert.equal(eventAudience({ visibility: "public", target_unit_id: "national" }), "E hapur për publikun");
  assert.equal(eventAudience({ visibility: "public", target_unit_id: null }), "E hapur për publikun");
  assert.equal(
    eventAudience({ visibility: "public", target_unit_id: "center-prishtina" }),
    "E hapur për të gjitha llogaritë e Qendrës",
  );
  assert.equal(
    eventAudience({ visibility: "public", target_unit_id: "point-prishtina-dardani" }),
    "E hapur për të gjitha llogaritë e Pikës",
  );
  assert.equal(eventAudience({ visibility: "members", target_unit_id: "national" }), "Vetëm për anëtarë");
  assert.equal(
    eventAudience({ visibility: "members", target_unit_id: "center-prishtina" }),
    "Vetëm për anëtarët e Qendrës",
  );

  const { MemberEvents } = loader()("app/portal/MemberEvents.tsx");
  const event = (id, visibility, target) => ({
    id,
    title: `Takim ${id}`,
    description: "Takim provë.",
    location: "Salla TEST",
    event_date: Date.now() + 7 * 86_400_000,
    visibility,
    capacity: 20,
    target_unit_id: target,
  });
  const html = renderToStaticMarkup(
    React.createElement(MemberEvents, {
      items: [event("a", "public", "national"), event("b", "public", "center-prishtina")],
      rsvps: [],
      onStatus: async () => "going",
      onNavigate: noop,
    }),
  );
  assert.equal(html.match(/E hapur për publikun/g)?.length, 1, "only the national event is public");
  assert.match(html, /E hapur për të gjitha llogaritë e Qendrës/);
  assert.match(html, /Organizon<\/dt><dd>Qendra Prishtinë/);
});

test("a notice about the membership brings the member card into view once, as an event link does", () => {
  const { Notifications } = loader()("app/portal/Notifications.tsx");
  const notice = (id, type, title) => ({
    id,
    notification_type: type,
    title,
    body: "Njoftim prove.",
    created_at: now,
    read_at: now,
  });
  const items = [
    notice("n-1", "Anëtarësim", "Aplikimi yt u aprovua"),
    notice("n-2", "Ide", "Ideja jote mori përgjigje: Kënd leximi"),
  ];
  const render = (member) =>
    renderToStaticMarkup(
      React.createElement(Notifications, {
        items,
        member,
        onMarkRead: async () => ({ ok: true, updated: 0 }),
        onNavigate: noop,
        onOpenCard: noop,
      }),
    );
  const member = render(true);
  assert.match(member, />Shiko kartelën e anëtarit</);
  assert.match(member, />Shiko idetë e tua</, "a reply to an idea leads to the ideas");
  const applicant = render(false);
  assert.match(applicant, />Shiko statusin e aplikimit</);
  assert.doesNotMatch(applicant, /Shiko kartelën|Shiko idetë/);

  // The card can take focus, and the request to show it is spent once shown.
  const html = renderHome({ hasActiveMembership: true, account: { ...account, status: "approved" } });
  assert.match(
    html,
    /<section class="pt-member-card" aria-label="Kartela digjitale e anëtarit" tabindex="-1">/,
  );
  const notifications = read("app/portal/Notifications.tsx");
  const portal = read("app/portal/PortalClient.tsx");
  const home = read("app/portal/Home.tsx");
  assert.match(notifications, /followUp\.card \? onOpenCard\(\) : onNavigate\(followUp\.module\)/);
  assert.match(
    portal,
    /function openCard\(\) \{\s*setCardFocus\(\{ card: true \}\);\s*openModule\("dashboard"\);/,
  );
  assert.match(portal, /const cardFocused = useCallback\(\(\) => setCardFocus\(null\), \[\]\);/);
  assert.match(portal, /onOpenCard=\{openCard\}/);
  assert.match(
    home,
    /onCardFocused\?\.\(\);\s*const target = card\.current;\s*if \(!target\) return;\s*target\.scrollIntoView\(\{ block: "center" \}\);\s*target\.focus\(\{ preventScroll: true \}\);/,
  );
});

/** A moment at noon in Prishtina, some calendar days from today, so "nesër" holds whatever the hour of the run. */
function kosovoNoon(daysFromToday) {
  const { dateParts } = loader()("lib/format.ts");
  const today = dateParts(Date.now());
  return Date.UTC(today.year, today.month - 1, today.day + daysFromToday, 11);
}
const poll = (id, title, fields = {}) => ({
  id,
  title,
  description: "",
  ballot_type: "secret",
  result_visibility: "after_close",
  status: "open",
  closes_at: kosovoNoon(5),
  has_voted: 0,
  results_available: 0,
  receipt: null,
  ...fields,
});
const options = (pollId) => [
  { id: `${pollId}-a`, poll_id: pollId, label: "Po", position: 1 },
  { id: `${pollId}-b`, poll_id: pollId, label: "Jo", position: 2 },
];

function renderVoting(polls, props = {}) {
  const { Voting } = loader()("app/portal/Voting.tsx");
  return renderToStaticMarkup(
    React.createElement(Voting, {
      data: { polls, pollOptions: polls.flatMap((item) => options(item.id)), pollVotes: [] },
      error: null,
      onReload: resolved,
      onVoted: resolved,
      ...props,
    }),
  );
}
const ballotTitle = (html) => html.match(/<h2 id="pt-ballot-title"[^>]*>([^<]*)<\/h2>/)?.[1];

test("a poll pointed to from the home or a link opens its own ballot, not the one that closes first", () => {
  // The server lists the newer poll first; the older one closes first and waits first.
  const polls = [
    poll("poll-new", "Cila ditë i përshtatet më shumë takimit të lagjes?", { closes_at: kosovoNoon(6) }),
    poll("poll-old", "A duhet Qendra të hapë një kënd leximi?", { closes_at: kosovoNoon(2) }),
  ];
  assert.equal(ballotTitle(renderVoting(polls)), "A duhet Qendra të hapë një kënd leximi?");
  const pointed = renderVoting(polls, { focus: { id: "poll-new" }, onFocused: noop });
  assert.equal(ballotTitle(pointed), "Cila ditë i përshtatet më shumë takimit të lagjes?");
  assert.doesNotMatch(pointed, /Ky votim nuk është në listën tënde\./);

  // A poll outside the member's list is said so above the ballot that waits first.
  const missing = renderVoting(polls, { focus: { id: "poll-elsewhere" }, onFocused: noop });
  assert.match(missing, /Ky votim nuk është në listën tënde\./);
  assert.match(missing, /Lista e votuesve ngrihet në çastin kur hapet votimi\./);
  assert.equal(ballotTitle(missing), "A duhet Qendra të hapë një kënd leximi?");
});

test("the ballot that closes first comes first, says when it closes, and comes before the list", () => {
  const html = renderVoting([
    poll("poll-later", "Orari i bibliotekës së lagjes", { closes_at: kosovoNoon(5) }),
    poll("poll-soon", "Vendi i takimit të dhjetorit", { closes_at: kosovoNoon(1) }),
  ]);
  assert.equal(ballotTitle(html), "Vendi i takimit të dhjetorit");
  assert.match(html, /Mbyllet nesër në orën \d{2}:\d{2}/);
  assert.match(html, /<span class="pt-chip pt-chip-warning">Mbyllet nesër<\/span>/);
  assert.match(html, /Mbyllet pas 5 ditësh, më /);
  // The ballot comes first; the list of polls follows it, grouped under words, with no counts.
  assert.ok(html.indexOf('id="pt-ballot-title"') < html.indexOf('class="pt-poll-list"'));
  assert.match(html, /<nav class="pt-poll-list" aria-label="Votimet ku ke të drejtë pjesëmarrjeje">/);
  assert.match(html, /<h3>Presin votën tënde<\/h3>/);
  assert.doesNotMatch(html, /Nuk të pret asnjë votim tani\./);
});

test("after a vote the receipt can be copied and the next ballot is one step away", () => {
  const voted = poll("poll-voted", "Vendi i takimit të dhjetorit", {
    has_voted: 1,
    receipt: "VOTIM-QA-7K2M",
    closes_at: kosovoNoon(1),
  });
  const html = renderVoting([voted, poll("poll-next", "Orari i bibliotekës së lagjes")], {
    focus: { id: "poll-voted" },
    onFocused: noop,
    onNavigate: noop,
  });
  assert.equal(ballotTitle(html), "Vendi i takimit të dhjetorit");
  assert.match(html, /Kodi i pjesëmarrjes/);
  // The button and its result call the value what its label calls it, a code; the hint is not announced again.
  assert.match(
    html,
    /<strong>VOTIM-QA-7K2M<\/strong><button type="button">Kopjo<span class="sr-only"> kodin VOTIM-QA-7K2M<\/span><\/button>/,
  );
  assert.match(
    html,
    /<p><span role="status" aria-live="polite"><\/span>Ruaje nëse do të vërtetosh që ke marrë pjesë\.<\/p>/,
  );
  const copy = read("app/apliko/CopyReference.tsx");
  assert.match(copy, /code: \{ the: "Kodi", it: "kodin" \}/);
  assert.match(copy, /`\$\{word\.the\} u kopjua\.`/);
  assert.match(html, /Të pret një votim tjetër: «Orari i bibliotekës së lagjes»/);
  assert.match(html, /<button class="button" type="button">Vazhdo te votimi tjetër<\/button>/);

  // With nothing else waiting, the way back to the home, and the quiet line above the ballot.
  const last = renderVoting([voted], { onNavigate: noop });
  assert.match(last, /Nuk të pret asnjë votim tjetër\./);
  assert.match(last, />Kthehu te përmbledhja<\/button>/);
  assert.match(last, /Nuk të pret asnjë votim tani\./);
  assert.doesNotMatch(last, /Vazhdo te votimi tjetër/);
  // Without a way to navigate the button is not offered.
  assert.doesNotMatch(renderVoting([voted]), /Kthehu te përmbledhja/);
});

test("closed polls fold under their results, and each says both its state and its results", () => {
  const html = renderVoting([
    poll("poll-open", "Vendi i takimit të dhjetorit", { closes_at: kosovoNoon(3) }),
    poll("poll-closed-a", "Kënd leximi në lagje", {
      status: "closed",
      closes_at: kosovoNoon(-4),
      has_voted: 1,
      results_available: 1,
    }),
    poll("poll-closed-b", "Orari i verës", { status: "closed", closes_at: kosovoNoon(-9) }),
  ]);
  assert.match(html, /<details class="pt-poll-group"><summary>Votimet e mbyllura dhe rezultatet<\/summary>/);
  assert.match(
    html,
    /Kënd leximi në lagje<\/strong><span><span class="pt-chip pt-chip-success">Ke votuar<\/span><span class="pt-chip pt-chip-neutral">I mbyllur<\/span><span class="pt-chip pt-chip-success">Rezultatet janë gati<\/span>/,
  );
  assert.match(html, /U mbyll më /);
  // The confirm step restates the question and the secrecy promise.
  const voting = read("app/portal/Voting.tsx");
  assert.match(voting, /<p className="pt-ballot-question">\{poll\.title\}<\/p>/);
  assert.match(voting, /Votë e fshehtë: sistemi ruan që ke votuar, por jo cilën alternativë zgjodhe\./);
  assert.match(voting, /Votë me emër: organizatorët e autorizuar e shohin zgjedhjen tënde\./);
});

test("an empty voting list says why a poll may be missing and where to go next", () => {
  const html = renderVoting([], { onNavigate: noop });
  assert.match(html, /Nuk ka asnjë votim për ty tani\./);
  assert.match(html, /Lista e votuesve ngrihet në çastin kur hapet votimi/);
  assert.match(html, />Shiko kalendarin e takimeve<\/button>/);
  assert.match(
    compact(read("app/portal/Voting.tsx")),
    /onClick=\{\(\)=>\(onOpenCalendar\?onOpenCalendar\(\):onNavigate\?\.\("events"\)\)\}>Shikokalendarinetakimeve</,
  );
  // A notice is promised only because a new poll sends one to every voter on its list.
  assert.match(html, /e gjen këtu dhe merr njoftim në portal\./);
  const route = read("app/api/demo/route.ts");
  const createPoll = route.slice(
    route.indexOf('body.action === "create_poll"'),
    route.indexOf('body.action === "vote"'),
  );
  assert.match(
    createPoll,
    /'Votim', \?, \?, \?, 'poll', \?, \?, NULL\s*FROM demo_poll_eligibility e WHERE e\.poll_id = \?/,
  );
});

test("the home names when each open vote closes and still opens the voting without a ballot link", () => {
  const { Home } = loader()("app/portal/Home.tsx");
  const html = renderToStaticMarkup(
    React.createElement(Home, {
      data: { ...empty, hasActiveMembership: true, account: { ...account, status: "approved" } },
      voting: {
        polls: [poll("poll-soon", "Vendi i takimit të dhjetorit", { closes_at: kosovoNoon(1) })],
        pollOptions: [],
        pollVotes: [],
      },
      votingError: null,
      session: { displayName: "Arta Test", email: "arta@example.com" },
      onNavigate: noop,
      onOpenEvent: noop,
      onRequest: noop,
      onRetryVoting: resolved,
      onAnswer: resolved,
      onReload: resolved,
    }),
  );
  assert.match(
    html,
    /<strong>Voto: Vendi i takimit të dhjetorit<\/strong><p>Mbyllet nesër në orën \d{2}:\d{2}\.<\/p>/,
  );
  assert.match(html, /aria-label="Voto: Vendi i takimit të dhjetorit"/);
});

/** An event of the member's Centre, some calendar days from today at noon in Prishtina. */
const meeting = (id, title, daysFromToday, fields = {}) => ({
  id,
  title,
  description: "Takim provë me të dhëna fiktive.",
  location: "Salla TEST e Qendrës",
  event_date: kosovoNoon(daysFromToday),
  visibility: "public",
  capacity: 20,
  target_unit_id: "center-prishtina",
  ...fields,
});

function renderEvents(items, props = {}) {
  const { MemberEvents } = loader()("app/portal/MemberEvents.tsx");
  return renderToStaticMarkup(
    React.createElement(MemberEvents, {
      items,
      rsvps: [],
      onStatus: async () => "going",
      onNavigate: noop,
      ...props,
    }),
  );
}

function renderMemberHome(data, props = {}) {
  const { Home } = loader()("app/portal/Home.tsx");
  return renderToStaticMarkup(
    React.createElement(Home, {
      data: { ...empty, hasActiveMembership: true, account: { ...account, status: "approved" }, ...data },
      voting: null,
      votingError: null,
      session: { displayName: "Arta Test", email: "arta@example.com" },
      onNavigate: noop,
      onOpenEvent: noop,
      onRequest: noop,
      onRetryVoting: resolved,
      onAnswer: resolved,
      onReload: resolved,
      ...props,
    }),
  );
}

test("the events read as days under their month, with the calendar and the details one tap away", () => {
  const { dayHeading, monthHeading } = loader()("lib/format.ts");
  const html = renderEvents([
    meeting("e-later", "Forum i hapur i lagjes", 9),
    meeting("e-soon", "Takim i lagjes", 1),
  ]);
  const soon = kosovoNoon(1);
  assert.match(html, new RegExp(`<h2>${monthHeading(soon)}</h2>`));
  assert.match(html, new RegExp(`<h3>${dayHeading(soon, Date.now())}</h3>`));
  assert.match(html, /<h3>Nesër · /, "tomorrow is named");
  assert.ok(
    html.indexOf("Takim i lagjes") < html.indexOf("Forum i hapur i lagjes"),
    "the sooner event first",
  );
  assert.match(html, /<div class="pt-segments" role="group" aria-label="Shfaq ngjarjet">/);
  assert.match(html, /aria-pressed="false">Kalendari<\/button>/);
  // Each view has one name. A phone shows the shorter name of the member's registrations in place of the full one,
  // which it begins; only one of the two is shown at a time, so the button's name is always the text on screen.
  assert.match(html, /aria-pressed="true">Në vijim<\/button>/);
  assert.match(
    html,
    /aria-pressed="false"><span class="pt-segment-full">Regjistrimet e mia<\/span><span class="pt-segment-short">Regjistrimet<\/span><\/button>/,
  );
  assert.doesNotMatch(read("app/portal/MemberEvents.tsx"), /pt-segment-short" aria-hidden/);
  // An address that asks for the month view (#kalendari) opens the events on it.
  const asked = renderEvents([meeting("e-soon", "Takim i lagjes", 1)], { viewRequest: { view: "calendar" } });
  assert.match(asked, /aria-pressed="true">Kalendari<\/button>/);
  assert.match(asked, /class="pt-month"/);
  const client = read("app/portal/PortalClient.tsx");
  assert.match(
    client,
    /if \(moduleOfView\(window\.location\.hash\) === "events"\) setEventsView\(\{ view: "calendar" \}\);/,
  );
  assert.match(client, /viewRequest=\{eventsView\}\s+onViewShown=\{eventsViewShown\}/);
  // The shorter name stands in only on a narrow screen, where the full one is not shown and not announced.
  const polish = read("app/audit-polish.css");
  assert.match(polish, /\.pt-segment-short \{\n {2}display: none;\n\}/);
  const narrow = polish.match(/@media \(max-width: 560px\) \{\n([\s\S]*?)\n\}/)?.[1] ?? "";
  assert.match(narrow, /\.pt-segment-full \{\n {4}display: none;/);
  assert.match(narrow, /\.pt-segment-short \{\n {4}display: inline;/);
  assert.match(html, /<summary>Detajet<span class="sr-only">: Takim i lagjes<\/span><\/summary>/);
  assert.match(
    html,
    /<h4>Takim i lagjes<\/h4><p class="pt-event-meta">Salla TEST e Qendrës · Organizon Qendra Prishtinë<\/p>/,
  );
  assert.match(html, /placeholder="Kërko sipas titullit, vendit ose organizatorit"/);
  // The details are closed until asked for, except for an event another screen pointed to.
  assert.doesNotMatch(html, /<details[^>]*open/);
  const pointed = renderEvents([meeting("e-soon", "Takim i lagjes", 1), meeting("e-later", "Forum", 9)], {
    focus: { id: "e-later" },
    onFocused: noop,
  });
  assert.equal(pointed.match(/<details class="pt-event-details" open="">/g)?.length, 1);
  assert.ok(
    pointed.indexOf('open=""') > pointed.indexOf("<h4>Forum</h4>"),
    "the pointed event is the open one",
  );
});

test("the places left are said before registering, and a full event leads to the waiting list", () => {
  const html = renderEvents([
    meeting("e-full", "Takim i plotë", 2, { going_count: 20 }),
    meeting("e-few", "Takim me pak vende", 3, { going_count: 17 }),
    meeting("e-room", "Takim me shumë vende", 4, { going_count: 2 }),
    meeting("e-unknown", "Takim pa numërim", 5),
  ]);
  assert.match(html, /<span class="pt-chip pt-chip-warning">Vendet janë plotësuar<\/span>/);
  assert.match(
    html,
    /aria-label="Hyr në listën e pritjes: Takim i plotë, [^"]+, ora \d{2}:\d{2}"[^>]*>Hyr në listën e pritjes<\/button>/,
  );
  assert.match(html, /Nëse lirohet një vend, regjistrimi konfirmohet vetë dhe merr njoftim\./);
  assert.match(html, /<span class="pt-chip pt-chip-neutral">Kanë mbetur pak vende<\/span>/);
  assert.equal(html.match(/Kanë mbetur pak vende/g)?.length, 1, "plenty of places need no chip");
  assert.match(html, /<dt>Vende të lira<\/dt><dd>3<\/dd>/);
  assert.match(html, /<dt>Vende të lira<\/dt><dd>0<\/dd>/);
  assert.match(html, /aria-label="Regjistrohu: Takim me shumë vende, [^"]+, ora \d{2}:\d{2}"/);
  // Without a count from the server nothing is claimed about the places.
  assert.equal(html.match(/<dt>Vende të lira<\/dt>/g)?.length, 3);
  assert.match(html, /aria-label="Regjistrohu: Takim pa numërim, [^"]+, ora \d{2}:\d{2}"/);
});

test("an event published since the last visit is marked new, and only then", () => {
  const published = Date.now() - 3_600_000;
  const items = [meeting("e-new", "Takim i ri", 2, { published_at: published })];
  assert.match(
    renderEvents(items, { seenAt: published - 60_000 }),
    /<span class="pt-chip pt-chip-accent">E re<\/span>/,
  );
  assert.doesNotMatch(renderEvents(items, { seenAt: published + 60_000 }), />E re</);
  assert.doesNotMatch(renderEvents(items), />E re</, "without a last visit nothing is marked");
  const home = renderMemberHome({ events: items }, { eventsSeenAt: published - 60_000 });
  assert.match(home, /<span class="pt-chip pt-chip-accent">E re<\/span><strong>Takim i ri<\/strong>/);
});

test("the events promise no notice that publishing does not send", () => {
  const events = read("app/portal/MemberEvents.tsx");
  const home = read("app/portal/Home.tsx");
  for (const source of [events, home]) {
    assert.doesNotMatch(source, /merr edhe njoftim/);
    assert.doesNotMatch(source, /e gjen këtu dhe merr njoftim/);
  }
  const html = renderEvents([], { onNavigate: noop });
  assert.match(html, /Nuk ka asnjë ngjarje të ardhshme për ty\./);
  assert.match(html, />Kthehu te përmbledhja<\/button>/);
  assert.doesNotMatch(html, /njoftim/);
  const upcoming = renderMemberHome({}).match(/<section class="pt-card pt-upcoming"[\s\S]*?<\/section>/)?.[0];
  assert.match(upcoming, /Nuk ka takime të publikuara për ty\./);
  assert.match(upcoming, /e gjen këtu të shënuar «E re»/);
  assert.doesNotMatch(upcoming, /merr njoftim/);
});

test("the home registers in one tap where it can, and opens the event where it cannot", () => {
  const items = [
    meeting("e-open", "Takim i lagjes", 3),
    meeting("e-full", "Forum i plotë", 4, { going_count: 20 }),
  ];
  const html = renderMemberHome({ events: items }, { onRsvp: async () => "going" });
  assert.match(
    html,
    /<button class="pt-btn" type="button"[^>]*aria-label="Regjistrohu: Takim i lagjes, [^"]+, ora \d{2}:\d{2}"[^>]*>Regjistrohu<\/button>/,
  );
  assert.match(
    html,
    /aria-label="Hyr në listën e pritjes: Forum i plotë, [^"]+, ora \d{2}:\d{2}"[^>]*>Hyr në listën e pritjes<\/button>/,
  );
  assert.match(html, />Hap kalendarin<\/button>/);
  assert.doesNotMatch(html, /Të gjitha ngjarjet/);
  // "Hap kalendarin" opens the month view, Kalendari, as the calendar shortcut of the public site does.
  assert.match(
    compact(read("app/portal/Home.tsx")),
    /onClick=\{\(\)=>\(onOpenCalendar\?onOpenCalendar\(\):onNavigate\("events"\)\)\}>Hapkalendarin</,
  );
  const portalClient = compact(read("app/portal/PortalClient.tsx"));
  assert.match(
    portalClient,
    /functionopenCalendar\(\)\{setEventsView\(\{view:"calendar"\}\);openModule\("events"\);\}/,
  );
  assert.equal(portalClient.match(/onOpenCalendar=\{openCalendar\}/g)?.length, 2, "the home and the voting");
  // Without the one-tap action the row opens the event, as before.
  const linked = renderMemberHome({ events: items });
  assert.match(
    linked,
    /<button class="pt-link" type="button" aria-label="Regjistrohu: Takim i lagjes, [^"]+, ora \d{2}:\d{2}">Regjistrohu<\/button>/,
  );
  // The outcome sits under its row; the next step to the event takes focus.
  const home = read("app/portal/Home.tsx");
  assert.match(home, /"U regjistrove\. Takimin e gjen te «Regjistrimet e mia»\."/);
  assert.match(home, /setFocusRow\(\{ id: event\.id, target: "open" \}\)/);
  assert.match(home, /<ProblemNote problem=\{result\.problem\} module="dashboard" \/>/);
  assert.match(read("app/portal/PortalClient.tsx"), /onRsvp=\{changeRsvp\}/);
});

test("the home names the next meeting, reminds of tomorrow's and lists every waiting list", () => {
  const items = [
    meeting("e-mine", "Takimi i Qendrës", 1, { location: "Salla e madhe TEST" }),
    meeting("e-other", "Forum i hapur", 2),
    meeting("e-third", "Pastrim i parkut", 6),
  ];
  const html = renderMemberHome({ events: items, rsvps: [{ event_id: "e-mine", status: "going" }] });
  assert.match(html, /Takimi yt i radhës/);
  assert.match(html, /<p class="pt-next-when">Nesër, ora \d{2}:\d{2}<\/p><h3>Takimi i Qendrës<\/h3>/);
  assert.match(html, /<span class="pt-chip pt-chip-warning">Nesër<\/span>/);
  assert.match(
    html,
    /<button class="button" type="button" aria-label="Shiko takimin: Takimi i Qendrës">Shiko takimin<\/button>/,
  );
  // The reminder in the card that asks for attention, with the time and the place.
  assert.match(html, /<strong>Nesër: Takimi i Qendrës<\/strong><p>Ora \d{2}:\d{2} · Salla e madhe TEST<\/p>/);
  // The highlighted meeting is not listed again; the others wait for a registration.
  assert.equal(html.match(/<h3>Takimi i Qendrës<\/h3>/g)?.length, 1);
  assert.doesNotMatch(html, /<strong>Takimi i Qendrës<\/strong><p>/);
  assert.match(html, /<strong>Forum i hapur<\/strong>/);
  // The card shows what kind each row is with its drawing instead of a sentence that lists the kinds.
  const attention = html.match(/<section class="pt-card pt-attention"[\s\S]*?<\/section>/)?.[0];
  assert.match(
    attention,
    /<h2 id="pt-attention-title" tabindex="-1">Kërkon vëmendjen tënde<\/h2><\/div><\/div>/,
  );
  assert.match(
    attention,
    /<span class="pt-task-icon is-calendar" aria-hidden="true"><svg[\s\S]*?<\/svg><\/span><div><strong>Nesër: Takimi i Qendrës<\/strong>/,
  );

  const waiting = renderMemberHome({
    events: items,
    rsvps: [
      { event_id: "e-other", status: "waitlist" },
      { event_id: "e-third", status: "waitlist" },
    ],
  });
  assert.match(waiting, /Je në listën e pritjes: Forum i hapur/);
  assert.match(waiting, /Je në listën e pritjes: Pastrim i parkut/);
  assert.doesNotMatch(waiting, /Takimi yt i radhës/, "a place on a waiting list is not a meeting yet");
});

test("the calendar shows the month with a button only on days that have events", () => {
  const { formatDate, monthHeading } = loader()("lib/format.ts");
  const today = kosovoNoon(0);
  const html = renderEvents(
    [
      meeting("e-today", "Takim i lagjes", 0),
      meeting("e-today-2", "Forum i hapur", 0),
      meeting("e-far", "Pastrim i parkut", 40),
    ],
    { rsvps: [{ event_id: "e-today", status: "going" }], initialView: "calendar" },
  );
  assert.match(html, /<table class="pt-month"><caption class="sr-only">[^<]+<\/caption>/);
  assert.match(html, new RegExp(`<h2 id="pt-calendar-title">${monthHeading(today)}</h2>`));
  assert.match(html, /<th scope="col"><abbr title="e hënë">Hë<\/abbr><\/th>/);
  assert.match(html, /<abbr title="e diel">Di<\/abbr>/);
  // One button for the one day with events; every other day is plain text, so Tab skips it.
  assert.equal(html.match(/<button class="pt-month-day"/g)?.length, 1);
  assert.match(
    html,
    new RegExp(
      `<button class="pt-month-day" type="button" data-day="[\\d-]+" aria-pressed="false" aria-current="date" aria-label="${formatDate(today, "weekday")}: Takim i lagjes, je regjistruar; Forum i hapur">`,
    ),
  );
  assert.match(
    html,
    /<span class="pt-month-mark is-going"><\/span><span class="pt-month-mark is-open"><\/span>/,
  );
  assert.match(html, /aria-label="Muaji i kaluar: [^"]+" aria-disabled="true"/);
  assert.match(html, /aria-label="Muaji tjetër: [^"]+" aria-disabled="false"/);
  assert.doesNotMatch(html, /type="search"/, "the search belongs to the lists, not the month");
  assert.match(html, /<h3>Sot · /);

  // A month without events points to the month of the next one.
  const empty = renderEvents([meeting("e-far", "Pastrim i parkut", 40)], { initialView: "calendar" });
  assert.match(empty, /Asnjë takim në këtë muaj\./);
  assert.match(empty, />Shko te muaji me takimin e radhës<\/button>/);
});

test("a meeting with a place held can be added to the member's own calendar", () => {
  const items = [meeting("e-mine", "Takimi i Qendrës", 2), meeting("e-open", "Forum i hapur", 3)];
  const html = renderEvents(items, { rsvps: [{ event_id: "e-mine", status: "going" }] });
  // A plain link to the calendar file, without a download attribute, so a phone hands it to its calendar.
  assert.match(
    html,
    /<a class="pt-link" href="\/api\/event-calendar\?id=e-mine" aria-label="Shto në kalendar: Takimi i Qendrës">Shto në kalendar<\/a>/,
  );
  assert.equal(html.match(/>Shto në kalendar</g)?.length, 1, "only the meeting the member holds a place at");
  assert.doesNotMatch(html, /download=/);
  const waiting = renderEvents(items, { rsvps: [{ event_id: "e-open", status: "waitlist" }] });
  assert.match(waiting, /aria-label="Shto në kalendar: Forum i hapur"/);
  // The note after registering points to the calendar as well.
  const row = read("app/portal/EventRow.tsx");
  assert.match(row, /"Pjesëmarrja jote u konfirmua\. Shtoje në kalendarin tënd që të mos e harrosh\."/);
  assert.match(row, /outcome\.calendar && going && !closed && \(/);
  // The next meeting on the home has it too.
  const home = renderMemberHome({ events: items, rsvps: [{ event_id: "e-mine", status: "going" }] });
  assert.match(
    home,
    /aria-label="Shiko takimin: Takimi i Qendrës">Shiko takimin<\/button><a class="pt-link" href="\/api\/event-calendar\?id=e-mine" aria-label="Shto në kalendar: Takimi i Qendrës">Shto në kalendar<\/a>/,
  );
});

test("a meeting under way stays under today without registration buttons, and a cancelled place can be taken again", () => {
  const started = { ...meeting("e-started", "Takim që ka nisur", 0), event_date: Date.now() - 3_600_000 };
  const html = renderEvents([started, meeting("e-later", "Forum i hapur", 3)], {
    rsvps: [{ event_id: "e-started", status: "going" }],
  });
  assert.match(html, /<span class="pt-chip pt-chip-neutral">Po zhvillohet<\/span>/);
  assert.doesNotMatch(html, /Anulo regjistrimin: Takim që ka nisur/);
  assert.doesNotMatch(html, /Regjistrimet janë mbyllur/);
  assert.doesNotMatch(html, /Shto në kalendar: Takim që ka nisur/, "a reminder no longer helps");
  assert.match(html, /<summary>Detajet<span class="sr-only">: Takim që ka nisur<\/span><\/summary>/);
  const again = renderEvents([meeting("e-again", "Takim i lagjes", 3)], {
    rsvps: [{ event_id: "e-again", status: "cancelled" }],
  });
  assert.match(
    again,
    /aria-label="Regjistrohu sërish: Takim i lagjes, [^"]+, ora \d{2}:\d{2}"[^>]*>Regjistrohu sërish<\/button>/,
  );
});

test("a cancelled meeting stays under the member's registrations with the organiser's reason", () => {
  const cancelled = {
    ...meeting("e-gone", "Takimi i anuluar i lagjes", 2),
    description: undefined,
    cancel_reason: "Salla nuk është e lirë atë ditë.",
    rsvp_status: "going",
  };
  const html = renderEvents([meeting("e-open", "Forum i hapur", 3)], {
    initialView: "mine",
    cancelledEvents: [cancelled],
  });
  assert.match(html, /<span class="pt-chip pt-chip-warning">U anulua<\/span>/);
  assert.match(html, /<h4>Takimi i anuluar i lagjes<\/h4>/);
  assert.match(html, /Arsyeja e organizatorit: Salla nuk është e lirë atë ditë\./);
  assert.match(
    html,
    /<a class="pt-link" href="\/api\/event-calendar\?id=e-gone" aria-label="Shëno anulimin në kalendar: Takimi i anuluar i lagjes">Shëno anulimin në kalendar<\/a>/,
  );
  // The file marks the meeting cancelled; it does not promise that every calendar removes it.
  assert.doesNotMatch(html, /Hiqe nga kalendari/);
  assert.match(
    html,
    /<button class="pt-btn" type="button" data-focus="action">Shiko takimet e tjera<\/button>/,
  );
  assert.match(html, /disa kalendarë e shënojnë si të anuluar; në të tjerët fshije me dorë\./);
  assert.doesNotMatch(
    html,
    /Forum i hapur/,
    "the open event without a registration is not among the member's own",
  );
  // Only among the member's own registrations: the coming events do not list it.
  assert.doesNotMatch(
    renderEvents([meeting("e-open", "Forum i hapur", 3)], { cancelledEvents: [cancelled] }),
    /U anulua/,
  );
  // With nothing else coming, the cancelled meeting is still reachable, and an address to it opens the right list.
  const pointed = renderEvents([], {
    cancelledEvents: [cancelled],
    focus: { id: "e-gone" },
    onFocused: noop,
  });
  assert.match(pointed, /aria-pressed="true"><span class="pt-segment-full">Regjistrimet e mia<\/span>/);
  assert.match(pointed, /Arsyeja e organizatorit/);
});

test("the member's past meetings are listed apart, claiming nothing beyond the registration", () => {
  const past = [
    { ...meeting("e-older", "Takimi i nëntorit", -20), going_count: 4 },
    meeting("e-past", "Pastrim i parkut", -3),
  ];
  const html = renderEvents([], { initialView: "mine", pastEvents: past });
  assert.match(html, /Nuk je regjistruar ende në asnjë ngjarje të ardhshme\./);
  assert.match(html, />Shiko ngjarjet e ardhshme<\/button>/);
  assert.match(html, /<h2>Të kaluarat<\/h2>/);
  assert.equal(html.match(/<span class="pt-chip pt-chip-neutral">Ishe regjistruar<\/span>/g)?.length, 2);
  assert.ok(html.indexOf("Pastrim i parkut") < html.indexOf("Takimi i nëntorit"), "the newest first");
  // An address or a notice pointing to a past meeting lands on its details, the one control the row has.
  assert.match(
    html,
    /<summary data-focus="action">Detajet<span class="sr-only">: Pastrim i parkut<\/span><\/summary>/,
  );
  assert.doesNotMatch(html, /Shto në kalendar|Regjistrohu|Anulo/);
  assert.doesNotMatch(html, /Vende të lira|Vende gjithsej/, "places belong to meetings still ahead");
  assert.match(html, /<dt>Kur<\/dt>/);
  // Without past meetings there is no such heading.
  const none = renderEvents([meeting("e-open", "Forum i hapur", 3)], {
    initialView: "mine",
    rsvps: [{ event_id: "e-open", status: "going" }],
  });
  assert.doesNotMatch(none, /Të kaluarat/);
});

test("a cancelled row stays with its note, and a freed place shows while the page is open", () => {
  const events = read("app/portal/MemberEvents.tsx");
  // The rows changed during this view stay in "Regjistrimet e mia" until the view changes.
  assert.match(events, /isMine\(item\.id\) \|\| kept\.includes\(item\.id\)/);
  assert.match(events, /function show\(next: View\) \{[\s\S]*?setKept\(\[\]\);/);
  assert.match(events, /export const PROMOTED_MESSAGE = "U lirua një vend: regjistrimi yt u konfirmua\.";/);
  assert.match(events, /item\.status === "going" && before\.get\(item\.event_id\) === "waitlist"/);
  // The page reads again every two minutes while the member waits for a place and looks at the events or the home.
  const portal = read("app/portal/PortalClient.tsx");
  assert.match(portal, /const PLACE_CHECK_MS = 120_000;/);
  assert.match(portal, /\(active === "events" \|\| active === "dashboard"\)/);
  assert.match(
    portal,
    /if \(document\.visibilityState !== "visible"\) return;\s*loadedAt\.current = Date\.now\(\);/,
  );
  assert.match(portal, /cancelledEvents=\{data\.cancelledEvents\}/);
  assert.match(portal, /pastEvents=\{data\.pastEvents\}/);
});

test("two meetings with one title are told apart by the names of their actions", () => {
  const twins = [meeting("e-first", "Takim informues", 2), meeting("e-second", "Takim informues", 9)];
  const names = (html, action) =>
    [...html.matchAll(new RegExp(`aria-label="(${action}: Takim informues[^"]*)"`, "g"))].map(
      (match) => match[1],
    );
  const listed = names(renderEvents(twins), "Regjistrohu");
  assert.equal(listed.length, 2);
  assert.notEqual(listed[0], listed[1], "the day and the time follow the title");
  const held = names(
    renderEvents(twins, {
      rsvps: [
        { event_id: "e-first", status: "going" },
        { event_id: "e-second", status: "going" },
      ],
    }),
    "Anulo regjistrimin",
  );
  assert.equal(new Set(held).size, 2);
  const home = names(renderMemberHome({ events: twins }, { onRsvp: async () => "going" }), "Regjistrohu");
  assert.equal(new Set(home).size, 2);
});

test("an event the portal no longer lists is said to be gone, and a freed place is read out once", () => {
  const items = [meeting("e-open", "Forum i hapur", 3)];
  const gone = renderEvents(items, { focus: { id: "event-gone" }, onFocused: noop });
  assert.match(gone, /<strong>Kjo ngjarje nuk është më në listën tënde\.<\/strong>/);
  assert.match(gone, /Mund të ketë kaluar ose të jetë anuluar më herët\./);
  assert.ok(gone.indexOf("nuk është më në listën") < gone.indexOf("Forum i hapur"), "above the list");
  assert.match(
    renderEvents([], { focus: { id: "event-gone" }, onFocused: noop }),
    /nuk është më në listën tënde/,
  );
  assert.doesNotMatch(
    renderEvents(items, { focus: { id: "e-open" }, onFocused: noop }),
    /nuk është më në listën tënde/,
  );
  assert.doesNotMatch(renderEvents(items), /nuk është më në listën tënde/);
  // A place freed while the page is open is said in a region that is on the page from the start, also when its row
  // is not shown; the note under the row is then not a second live region.
  const html = renderEvents(items);
  assert.match(html, /<div class="pt-stack"><p class="sr-only" role="status"><\/p>/);
  const events = read("app/portal/MemberEvents.tsx");
  assert.match(events, /\{ tone: "success", message: PROMOTED_MESSAGE, announced: true \}/);
  assert.match(events, /`U lirua një vend te «\$\{title\}»: regjistrimi yt u konfirmua\.`/);
  const { EventRow } = loader()("app/portal/EventRow.tsx");
  const row = (outcome) =>
    renderToStaticMarkup(
      React.createElement(EventRow, {
        event: items[0],
        status: "going",
        now: Date.now(),
        isNew: false,
        busy: false,
        locked: false,
        confirming: false,
        outcome,
        detailsOpen: false,
        rowRef: noop,
        onRegister: noop,
        onAskCancel: noop,
        onKeep: noop,
        onCancel: noop,
        onEscape: noop,
        onToggleDetails: noop,
      }),
    );
  assert.match(
    row({ tone: "success", message: "U lirua një vend: regjistrimi yt u konfirmua.", announced: true }),
    /<div class="pt-note pt-note-success">U lirua një vend/,
  );
  assert.match(
    row({ tone: "success", message: "Gati." }),
    /<div class="pt-note pt-note-success" role="status">Gati\./,
  );
  // Clearing a search that found nothing keeps the view it was typed in.
  assert.match(
    events,
    /if \(needle\) \{[\s\S]*?setQuery\(""\);\s*searchField\.current\?\.focus\(\);\s*\} else showFromList\("upcoming"\);/,
  );
});

test("a vote on its way keeps focus on its button, and the confirmation is never covered on a phone", () => {
  const voting = read("app/portal/Voting.tsx");
  const confirm = voting.slice(
    voting.indexOf('className="pt-ballot-confirm"'),
    voting.indexOf('className="pt-ballot-form"'),
  );
  assert.doesNotMatch(confirm, /\sdisabled=\{busy\}/, "a disabled button would drop focus to the page");
  assert.equal(confirm.match(/aria-disabled=\{busy\}/g)?.length, 2);
  assert.match(confirm, /if \(casting\.current\) return;/);
  assert.match(voting, /if \(!poll \|\| !selected \|\| casting\.current\) return;/);
  const polish = read("app/audit-polish.css");
  for (const [, selector, body] of polish.matchAll(/([^{}]+)\{([^{}]*)\}/g))
    if (selector.includes(".pt-ballot-confirm")) assert.doesNotMatch(body, /sticky/, selector.trim());
  assert.match(polish, /\.pt-ballot-form > \.button \{\n {4}position: sticky;/);
  // The confirmation opens whole in view when it fits, its heading clear of the top bar.
  assert.match(
    voting,
    /heading\?\.focus\(\{ preventScroll: true \}\);\s*heading\?\.closest\("\.pt-ballot-confirm"\)\?\.scrollIntoView\(\{ block: "nearest" \}\);/,
  );
  assert.match(
    polish,
    /\.pt-ballot-confirm \{\n {2}display: grid;\n {2}gap: 12px;\n {2}scroll-margin-top: calc\(var\(--shell-topbar\) \+ 16px\);/,
  );
  // The bottom bar, and on a ballot the sticky button, never hide the control that has focus.
  assert.match(
    polish,
    /html:has\(\.mobile-product-nav\) \{\n {4}scroll-padding-bottom: calc\(var\(--shell-bar\) \+ 16px \+ env\(safe-area-inset-bottom\)\);/,
  );
  assert.match(
    polish,
    /html:has\(\.pt-ballot-form > \.button\) \{\n {4}scroll-padding-bottom: calc\(var\(--shell-bar\) \+ 80px \+ env\(safe-area-inset-bottom\)\);/,
  );
});

test("a notice that names its item opens that item, says so, and is read once followed", () => {
  const { Notifications } = loader()("app/portal/Notifications.tsx");
  const notice = (id, type, title, fields = {}) => ({
    id,
    notification_type: type,
    title,
    body: "Njoftim prove.",
    created_at: now,
    read_at: null,
    ...fields,
  });
  const items = [
    notice("n-event", "Ngjarje", "U lirua një vend për ty", { target_type: "event", target_id: "event-1" }),
    notice("n-cancel", "Ngjarje", "Ngjarja u anulua: Takimi i Qendrës", {
      target_type: "event",
      target_id: "event-2",
    }),
    notice("n-poll", "Votim", "Votim i ri: Vendi i takimit", { target_type: "poll", target_id: "poll-1" }),
    notice("n-idea", "Ide", "Ideja jote mori përgjigje: Kënd leximi", {
      target_type: "idea",
      target_id: "s-1",
    }),
    notice("n-request", "Privatësi", "Përgjigje për kërkesën PRV-QA-0001", {
      target_type: "privacy_request",
      target_id: "privacy-1",
    }),
    notice("n-privacy", "Privatësi", "Kërkesa jote është në trajtim"),
    notice("n-old-poll", "Votim", "Votim i ri: Pa adresë"),
  ];
  const render = (member, props = {}) =>
    renderToStaticMarkup(
      React.createElement(Notifications, {
        items,
        member,
        onMarkRead: async () => ({ ok: true, updated: 1 }),
        onNavigate: noop,
        onOpenCard: noop,
        onOpenTarget: noop,
        ...props,
      }),
    );
  const member = render(true);
  // Each follow-up names its subject for a screen reader, not only "Shiko ngjarjen" again and again.
  assert.match(member, /aria-label="Shiko ngjarjen: U lirua një vend për ty">Shiko ngjarjen<\/button>/);
  assert.match(
    member,
    /aria-label="Shiko anulimin: Ngjarja u anulua: Takimi i Qendrës">Shiko anulimin<\/button>/,
  );
  assert.match(member, /aria-label="Hap votimin: Votim i ri: Vendi i takimit">Hap votimin<\/button>/);
  assert.match(
    member,
    /aria-label="Lexo përgjigjen: Ideja jote mori përgjigje: Kënd leximi">Lexo përgjigjen</,
  );
  assert.match(member, /aria-label="Shiko kërkesën: Përgjigje për kërkesën PRV-QA-0001">Shiko kërkesën</);
  assert.match(
    member,
    /aria-label="Shiko kërkesat e tua: Kërkesa jote është në trajtim">Shiko kërkesat e tua</,
  );
  assert.match(
    member,
    /aria-label="Hap votimin: Votim i ri: Pa adresë">Hap votimin</,
    "a poll notice for a member",
  );
  // Polls and ideas belong to members: without membership those notices lead nowhere.
  const applicant = render(false);
  assert.doesNotMatch(applicant, /Hap votimin|Lexo përgjigjen/);
  assert.match(applicant, />Shiko ngjarjen</);
  assert.match(applicant, />Shiko kërkesën</);
  // Without a way to open items, a notice leads to the module of its kind, as before.
  const modules = render(true, { onOpenTarget: undefined });
  assert.doesNotMatch(modules, /Shiko ngjarjen|Shiko anulimin|Lexo përgjigjen|Shiko kërkesën</);
  assert.match(modules, /aria-label="Hap ngjarjet: U lirua një vend për ty">Hap ngjarjet</);
  assert.match(modules, />Shiko idetë e tua</);
  // Following a notice reads it first, then opens the item, or else the module.
  const source = read("app/portal/Notifications.tsx");
  assert.match(
    source,
    /if \(!item\.read_at\) void onMarkRead\(item\.id\);\s*if \(followUp\.target && onOpenTarget\) return onOpenTarget\(followUp\.target\);\s*return followUp\.card \? onOpenCard\(\) : onNavigate\(followUp\.module\);/,
  );
  const portal = read("app/portal/PortalClient.tsx");
  assert.match(portal, /onOpenTarget=\{openTarget\}/);
  assert.match(portal, /if \(target\.type === "event"\) openEvent\(target\.id\);/);
  assert.match(portal, /else if \(target\.type === "poll"\) openPoll\(target\.id\);/);
  assert.match(portal, /const ideaFocused = useCallback\(\(\) => setIdeaFocus\(null\), \[\]\);/);
  assert.match(portal, /data\.privacyRequests\.find\(\(item\) => item\.id === target\.id\)/);
});

test("an idea or a request opened from a notice is brought into view and marked", () => {
  const { Ideas } = loader()("app/portal/Ideas.tsx");
  const idea = (id, title) => ({
    id,
    category: "Komunitet",
    title,
    status: "answered",
    private_submission: 1,
    response_text: "Faleminderit.",
    responded_at: now,
    created_at: now - 86_400_000,
    updated_at: now,
  });
  const ideas = (focus) =>
    renderToStaticMarkup(
      React.createElement(Ideas, {
        owner: "arta@example.com",
        onSubmit: async () => {},
        items: [idea("s-1", "Kënd leximi"), idea("s-2", "Orar më i gjatë")],
        focus,
        onFocused: noop,
      }),
    );
  const pointed = ideas({ id: "s-2" });
  assert.equal(pointed.match(/class="pt-idea is-focused"/g)?.length, 1);
  assert.match(
    pointed,
    /<li class="pt-idea is-focused"><span class="pt-idea-icon" aria-hidden="true"><svg[\s\S]*?<\/svg><\/span><h3 tabindex="-1">Orar më i gjatë<\/h3>/,
  );
  assert.doesNotMatch(ideas(null), /is-focused/);

  // The requests live in «Kërkesat e mia»; a request a notice names is marked there in the same way.
  const { Requests } = loader()("app/portal/Requests.tsx");
  const request = (id, reference) => ({
    id,
    reference_number: reference,
    request_type: "contact",
    status: "completed",
    created_at: now - 86_400_000,
    updated_at: now,
  });
  const requests = (focus) =>
    renderToStaticMarkup(
      React.createElement(Requests, {
        account: null,
        requests: [request("privacy-1", "PRV-QA-0001"), request("privacy-2", "PRV-QA-0002")],
        notes: [],
        focus,
        onFocused: noop,
        onRequest: noop,
      }),
    );
  const opened = requests({ kind: "row", reference: "PRV-QA-0002" });
  assert.equal(opened.match(/class="is-focused"/g)?.length, 1);
  assert.ok(opened.indexOf('class="is-focused"') > opened.indexOf("PRV-QA-0001"), "the row pointed to");
  // A request opened from elsewhere is not called new; only one just sent is.
  assert.doesNotMatch(opened, />E re</);
  assert.match(requests({ kind: "requests", reference: "PRV-QA-0001" }), /class="is-new"/);
});

test("«Kërkesat e mia» makes and follows requests, and offers only what the account can ask", () => {
  const { Requests } = loader()("app/portal/Requests.tsx");
  const request = (id, reference, fields = {}) => ({
    id,
    reference_number: reference,
    request_type: "contact",
    status: "open",
    due_at: Date.now() + 10 * 86_400_000,
    created_at: Date.now() - 86_400_000,
    updated_at: Date.now() - 86_400_000,
    ...fields,
  });
  const render = (props) =>
    renderToStaticMarkup(
      React.createElement(Requests, {
        account: null,
        requests: [request("privacy-1", "PRV-QA-0001"), request("privacy-2", "PRV-QA-0002")],
        notes: [],
        focus: null,
        onFocused: noop,
        onRequest: noop,
        ...props,
      }),
    );
  // Opened from another screen: that row is marked and can take focus.
  const pointed = render({ focus: { kind: "row", reference: "PRV-QA-0001" } });
  assert.equal(pointed.match(/class="is-focused"/g)?.length, 1);
  assert.match(pointed, /<li class="is-focused" tabindex="-1">/);
  assert.ok(pointed.indexOf('class="is-focused"') < pointed.indexOf("PRV-QA-0002"), "the first request");
  // Both sections, the list heading as the place focus goes to.
  assert.match(pointed, /<h2 id="pt-requests-make-title"[^>]*>Bëj një kërkesë<\/h2>/);
  assert.match(pointed, /<h2 id="pt-requests-title" tabindex="-1">Kërkesat e dërguara<\/h2>/);
  // Without an application there is nothing to correct or withdraw from.
  assert.match(pointed, /Kërko një kopje të të dhënave/);
  assert.match(pointed, /Bëj një pyetje për privatësinë/);
  assert.doesNotMatch(pointed, /Kërko korrigjim|Tërhiqu nga anëtarësimi/);
  const applicant = render({ account });
  assert.match(applicant, /Kërko korrigjim/);
  assert.match(applicant, /Tërhiqu nga anëtarësimi/);
  // Nothing sent yet: the list says what will show there.
  const none = render({ requests: [] });
  assert.match(none, /Nuk ke dërguar ende asnjë kërkesë\./);
  assert.match(
    none,
    /Kur dërgon një kërkesë, këtu shfaqen referenca, statusi, afati dhe përgjigjja e ekipit\./,
  );
  // A request to link a membership that a person checks is listed here as on the home, read only, with its page.
  const activation = {
    reference_number: "ACT-QA-0001",
    status: "human_review",
    review_reason: null,
    created_at: Date.now() - 86_400_000,
  };
  const checking = render({ requests: [], activation });
  assert.match(
    checking,
    /<li class="pt-request-activation"><span class="pt-request-icon" aria-hidden="true"><svg[\s\S]*?<\/svg><\/span><div class="pt-chip-row"><strong>Kërkesa për aktivizim të anëtarësisë<\/strong><span class="pt-chip pt-chip-warning">Në verifikim<\/span>/,
  );
  assert.match(checking, /<dd class="pt-reference">ACT-QA-0001<\/dd>/);
  assert.match(checking, /<a class="pt-link" href="\/aktivizo">Shiko kërkesën për aktivizim<\/a>/);
  assert.doesNotMatch(checking, /Nuk ke dërguar ende asnjë kërkesë/);
  // A decided one is on the home and in the notices, not here.
  assert.match(
    render({ requests: [], activation: { ...activation, status: "rejected" } }),
    /Nuk ke dërguar ende/,
  );
  assert.match(
    read("app/portal/PortalClient.tsx"),
    /notes=\{data\.privacyNotes\}\s+activation=\{data\.activation\}/,
  );
});

test("a request says when the answer is due, when that date has passed, and what the team wrote", () => {
  const { Requests } = loader()("app/portal/Requests.tsx");
  const day = 86_400_000;
  const late = {
    id: "privacy-late",
    reference_number: "PRV-QA-LATE",
    request_type: "export",
    status: "open",
    due_at: Date.now() - 2 * day,
    created_at: Date.now() - 32 * day,
    updated_at: Date.now() - 32 * day,
  };
  const restricted = {
    id: "privacy-restricted",
    reference_number: "PRV-QA-KUFI",
    request_type: "correction",
    status: "restricted",
    due_at: Date.now() - 2 * day,
    created_at: Date.now() - 40 * day,
    updated_at: Date.now() - 3 * day,
  };
  const render = (requests, notes = []) =>
    renderToStaticMarkup(
      React.createElement(Requests, {
        account,
        requests,
        notes,
        focus: null,
        onRequest: noop,
      }),
    );
  const overdue = render([late]);
  assert.match(overdue, /pt-chip-warning">Afati kaloi</);
  assert.match(overdue, /<dt>Afati ishte më<\/dt>/);
  assert.doesNotMatch(overdue, /Përgjigjja pritet deri më/);
  assert.match(
    overdue,
    /Ekipi ende nuk është përgjigjur\. Afati ka kaluar; kërkesa mbetet e hapur te ekipi\s+i privatësisë\./,
  );
  // Restricted processing waits on the member's case, not on a deadline: no date is claimed for it.
  const paused = render([restricted]);
  assert.match(paused, />Përpunim i kufizuar</);
  assert.doesNotMatch(paused, /Afati/);
  assert.doesNotMatch(paused, /Përgjigjja pritet/);
  assert.match(paused, /<dt>Ndryshimi i fundit<\/dt>/);

  // The team's latest message is open under the request; what came before folds into its history, without names.
  const answered = render(
    [late],
    [
      {
        request_id: "privacy-late",
        kind: "status",
        to_status: "in_progress",
        body: "Po e përgatisim kopjen.",
        created_at: Date.now() - 5 * day,
      },
      {
        request_id: "privacy-late",
        kind: "answer",
        to_status: "in_progress",
        body: "Kopja është gati për t'u dërguar.",
        created_at: Date.now() - day,
      },
      {
        request_id: "privacy-other",
        kind: "answer",
        to_status: "open",
        body: "Përgjigje për një kërkesë tjetër.",
        created_at: Date.now(),
      },
    ],
  );
  assert.match(
    answered,
    /<details class="pt-request-answer" open=""><summary>Përgjigjja e ekipit, më [^<]+<\/summary><p>Kopja është gati për t&#x27;u dërguar\.<\/p><\/details>/,
  );
  assert.match(
    answered,
    /<details class="pt-request-history"><summary>Historia e kërkesës<\/summary><ul><li><time[^>]*>[^<]+<\/time><p>Po e përgatisim kopjen\.<\/p><\/li><\/ul><\/details>/,
  );
  assert.doesNotMatch(answered, /Përgjigje për një kërkesë tjetër/, "only this request's messages");
  // An answer has come, so the late request no longer claims the team has not written.
  assert.doesNotMatch(answered, /Ekipi ende nuk është përgjigjur/);
  assert.match(answered, /Afati ka kaluar; kërkesa mbetet e hapur/);
  // The deadline rule is the console's own, so the two never disagree.
  const source = read("app/portal/Requests.tsx");
  assert.match(source, /import \{ privacyDeadline \} from "@\/lib\/privacy-deadline";/);
  const data = read("app/portal/portal-data.ts");
  assert.match(
    data,
    /export const isOpenPrivacyRequest = \(status: string\) => status === "open" \|\| status === "in_progress";/,
  );
  assert.match(data, /isOpenPrivacyRequest\(status\) \|\| status === "restricted"/);
});

test("the request form lives in «Kërkesat e mia» and goes back to where it was opened", () => {
  const portal = read("app/portal/PortalClient.tsx");
  // The module sits in the phone bar, before the notifications, which the bell covers.
  const nav = portal.slice(
    portal.indexOf("const baseNav"),
    portal.indexOf("];", portal.indexOf("const baseNav")),
  );
  const order = [...nav.matchAll(/id: "([a-z]+)"/g)].map((match) => match[1]);
  assert.deepEqual(order.slice(0, 4), ["dashboard", "events", "voting", "requests"]);
  assert.match(nav, /\{ id: "requests", label: "Kërkesat e mia", short: "Kërkesat" \}/);
  assert.match(
    portal,
    /requests: \["Kërkesat e mia", "Bëj një kërkesë te ekipi dhe ndiq përgjigjen deri në fund\."\]/,
  );
  assert.match(
    portal,
    /privacy: \["Profili dhe privatësia", "Të dhënat e tua, kanalet e kontaktit dhe hyrja\."\]/,
  );
  assert.match(portal, /\{active === "requests" &&\s*\(requestDraft \? \(\s*<PrivacyRequestComposer/);
  assert.doesNotMatch(portal, /active === "privacy" &&\s*\(requestDraft/);
  // A draft kept before the module existed is still read; leaving the form goes back to where it was opened.
  assert.match(portal, /\(draft\.from === undefined \|\| requestOrigins\.includes\(draft\.from\)\)/);
  assert.match(portal, /if \(from === "requests"\) closeRequest\(\{ kind: "action", type: draft\.type \}\);/);
  assert.match(portal, /onDone=\{\(reference\) => closeRequest\(\{ kind: "requests", reference \}\)\}/);
  assert.match(portal, /onRequest=\{\(type, details\) => openRequest\(type, details, "privacy"\)\}/);
  assert.match(portal, /onRequest=\{\(type, details\) => openRequest\(type, details, "dashboard"\)\}/);
  // The home and a notice open the request itself.
  assert.match(portal, /onOpenRequest=\{openRequestRow\}/);
  assert.match(
    portal,
    /function openRequestRow\(reference: string\) \{\s*setRequestsFocus\(\{ kind: "row", reference \}\);\s*openModule\("requests"\);/,
  );
  assert.match(read("app/portal/Notifications.tsx"), /const REQUESTS_MODULE = "requests";/);
  // The profile keeps a pointer to the requests.
  const { Profile } = loader()("app/portal/Profile.tsx");
  const profile = renderToStaticMarkup(
    React.createElement(Profile, {
      account,
      session: { displayName: "Arta Test", email: "arta@example.com" },
      preferences: null,
      onSavePreferences: resolved,
      onRequest: noop,
      onOpenRequests: noop,
    }),
  );
  assert.match(
    profile,
    /Kërkesat për të dhënat e tua \(kopje, korrigjim, pyetje, tërheqje\) janë te «Kërkesat e mia»\./,
  );
  assert.match(profile, /<button class="pt-btn" type="button">Hap kërkesat e mia<\/button>/);
  assert.doesNotMatch(profile, /Kërkesat e dërguara|Tërhiqu nga anëtarësimi/);
  // The confirmation names the date the answer is due when the data API returns it.
  const composer = read("app/portal/PrivacyRequestComposer.tsx");
  assert.match(composer, /`Përgjigjja pritet deri më \$\{formatDate\(saved\.dueAt\)\}\.`/);
  assert.match(composer, /`Përgjigjja pritet brenda \$\{PRIVACY_ANSWER_DAYS\} ditësh\.`/);
  assert.match(portal, /dueAt: typeof result\.dueAt === "number" \? result\.dueAt : null,/);
});

test("the home lists what every account has sent, and a pending activation instead of a new application", () => {
  // A person waiting for a membership to be linked is not sent to apply again.
  const pendingActivation = {
    reference_number: "ACT-QA-AB12-CD34",
    status: "human_review",
    review_reason: null,
    created_at: now - 86_400_000,
    updated_at: now - 86_400_000,
  };
  const waiting = renderHome({ account: null, activation: pendingActivation, privacyNotes: [] });
  assert.match(waiting, /Kërkesa jote për aktivizim po verifikohet\./);
  assert.match(waiting, /ACT-QA-AB12-CD34/);
  assert.match(
    waiting,
    /Një person i administratës krahason të dhënat me regjistrin\. Vendimin e sheh këtu dhe te njoftimet\./,
  );
  assert.match(waiting, /<a class="pt-btn" href="\/aktivizo">Shiko kërkesën për aktivizim<\/a>/);
  assert.doesNotMatch(waiting, /Fillo aplikimin/);
  assert.doesNotMatch(waiting, /Kjo llogari nuk ka ende një aplikim/);
  // Refused, with nothing else on the account: the reason, another number, or a new application.
  const refused = renderHome({
    account: null,
    activation: {
      ...pendingActivation,
      status: "rejected",
      review_reason: "Numri nuk përputhet me regjistrin.",
    },
    privacyNotes: [],
  });
  assert.match(refused, /Anëtarësia nuk u lidh me këtë llogari\./);
  assert.match(refused, /Numri nuk përputhet me regjistrin\./);
  assert.match(refused, /<a class="button" href="\/aktivizo">Provo me një numër tjetër anëtari<\/a>/);
  assert.match(refused, /<a class="pt-btn" href="\/apliko">Apliko si anëtar i ri<\/a>/);

  // An applicant's own request is on the home, with its deadline and the way to it.
  const applicant = renderHome({
    account: { ...account, status: "under_local_review" },
    privacyRequests: [
      {
        id: "privacy-1",
        reference_number: "PRV-QA-0001",
        request_type: "export",
        status: "open",
        due_at: Date.now() + 20 * 86_400_000,
        created_at: Date.now() - 86_400_000,
      },
    ],
    privacyNotes: [
      {
        request_id: "privacy-1",
        kind: "status",
        to_status: "open",
        body: "Po e përgatisim kopjen.",
        created_at: Date.now(),
      },
    ],
  });
  assert.match(applicant, /<h2 id="pt-progress-title">Kërkesat e mia<\/h2>/);
  assert.match(applicant, /Përgjigjja pritet deri më /);
  assert.match(applicant, /class="pt-progress-excerpt">Ekipi: Po e përgatisim kopjen\.</);
  assert.match(
    applicant,
    /aria-label="Shiko kërkesën: Kopje e të dhënave, PRV-QA-0001">Shiko kërkesën<\/button>/,
  );
  assert.match(applicant, /<button class="pt-btn" type="button">Bëj një kërkesë<\/button>/);
  assert.match(applicant, />Të gjitha kërkesat</);

  // The administration waiting for an answer comes first, quoting what it asked.
  const asked = renderHome({
    account,
    applicationHistory: [
      {
        id: "h-1",
        from_status: "submitted",
        to_status: "additional_information_requested",
        public_reason: "Shkruaj adresën e plotë.",
        created_at: now,
      },
    ],
    privacyNotes: [],
  });
  assert.match(asked, /Administrata pret përgjigjen tënde/);
  assert.match(asked, /class="pt-progress-quote">«Shkruaj adresën e plotë\.»</);
  assert.match(asked, /aria-label="Përgjigju: Përgjigju administratës">Përgjigju<\/button>/);

  // A member's answered idea shows its reply; one still handled shows its state; an account with nothing has no card.
  const member = renderHome({
    hasActiveMembership: true,
    account: { ...account, status: "approved" },
    privacyNotes: [],
    suggestions: [
      {
        id: "s-1",
        category: "Komunitet",
        title: "Kënd leximi",
        status: "answered",
        private_submission: 1,
        response_text: "Faleminderit, e shqyrtojmë.",
        responded_at: Date.now() - 86_400_000,
        created_at: Date.now() - 5 * 86_400_000,
        updated_at: Date.now() - 86_400_000,
      },
      {
        id: "s-2",
        category: "Komunitet",
        title: "Orar më i gjatë",
        status: "in_review",
        private_submission: 1,
        created_at: Date.now() - 3 * 86_400_000,
        updated_at: Date.now() - 3 * 86_400_000,
      },
    ],
  });
  assert.match(member, /Ideja jote mori përgjigje: Kënd leximi/);
  assert.match(member, /aria-label="Lexo përgjigjen: Kënd leximi">Lexo përgjigjen<\/button>/);
  assert.match(member, /Orar më i gjatë/);
  const quietMember = renderHome({
    hasActiveMembership: true,
    account: { ...account, status: "approved" },
    privacyNotes: [],
  });
  assert.match(quietMember, /Ke një pyetje për të dhënat e tua\?/);
  const nothing = renderHome({ account: { ...account, status: "under_local_review" }, privacyNotes: [] });
  assert.doesNotMatch(nothing, /pt-progress-title/);
  // The shell says the same while the activation waits: its own role, its reason and the way to the request.
  const portal = read("app/portal/PortalClient.tsx");
  assert.match(
    portal,
    /const activationPending = profileReady && !data\.account && data\.activation\?\.status === "human_review";/,
  );
  assert.match(portal, /\? "Kërkesa jote për aktivizim po verifikohet\."/);
  assert.match(portal, /\? "Aktivizim · në verifikim"/);
  assert.match(
    portal,
    /`Kërkesa jote për aktivizim \$\{data\.activation\?\.reference_number \?\? ""\} po verifikohet nga një person i administratës\. Sapo të miratohet, kjo hapësirë hapet vetë dhe merr njoftim në portal\.`/,
  );
  assert.match(
    portal,
    /<Link className="button" href="\/aktivizo">\s*Shiko kërkesën për aktivizim\s*<\/Link>/,
  );
  // A refused activation's notice leads back to the request, where another number can be tried.
  const { Notifications } = loader()("app/portal/Notifications.tsx");
  const notice = {
    id: "n-activation",
    notification_type: "Anëtarësim",
    title: "Anëtarësia jote nuk u lidh me këtë llogari",
    body: "Numri nuk përputhet me regjistrin.",
    created_at: now,
    read_at: now,
  };
  const inbox = (activationRefused) =>
    renderToStaticMarkup(
      React.createElement(Notifications, {
        items: [notice],
        member: false,
        onMarkRead: async () => ({ ok: true, updated: 0 }),
        onNavigate: noop,
        onOpenCard: noop,
        onOpenTarget: noop,
        activationRefused,
      }),
    );
  assert.match(
    inbox(true),
    /<a class="pt-link" href="\/aktivizo" aria-label="Shiko kërkesën për aktivizim: Anëtarësia jote nuk u lidh me këtë llogari">Shiko kërkesën për aktivizim<\/a>/,
  );
  assert.match(inbox(false), />Shiko statusin e aplikimit</);
});
