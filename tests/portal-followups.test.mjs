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

// An account that asked to link a registry membership, as /aktivizo stores it.
const activationRequest = (status, extra = {}) => ({
  id: `activation-${status}`,
  reference_number: "ACT-QA-AB12-CD34",
  member_number: "VV-QA-02481",
  status,
  review_reason: null,
  created_at: now - 86_400_000,
  updated_at: now,
  ...extra,
});
const statusCard = (html) => {
  const match = html.match(/<section class="pt-card pt-home-status[\s\S]*?<\/section>/);
  assert.ok(match, "the home opens with a status card");
  return match[0];
};

test("a pending activation request is the home's status card, with no offer to apply or activate again", () => {
  const { formatDate } = loader()("lib/format.ts");
  const card = statusCard(renderHome({ activationRequests: [activationRequest("human_review")] }));
  assert.match(card, /Kërkesa jote për lidhjen e anëtarësisë është në verifikim\./);
  assert.match(card, />Në verifikim</, "its state");
  assert.match(card, /<dt>Numri i anëtarit<\/dt><dd class="pt-reference">VV-QA-02481<\/dd>/);
  assert.match(card, /<dt>Referenca e kërkesës<\/dt><dd class="pt-reference">ACT-QA-AB12-CD34<\/dd>/);
  assert.ok(card.includes(`<dt>Dërguar më</dt><dd>${formatDate(now - 86_400_000)}</dd>`), "the date it was sent");
  assert.match(card, /<a[^>]*href="\/aktivizo"[^>]*>Hap kërkesën<\/a>/);
  assert.doesNotMatch(card, /href="\/apliko"|Fillo aplikimin|Jam anëtar|nuk ka ende një aplikim/);
  assert.doesNotMatch(card, /numer=tjeter|Provo me një numër tjetër/, "no second request while one waits");

  // A closed application does not hide the request that now waits for its decision.
  const afterDecline = statusCard(
    renderHome({ account: { ...account, status: "declined" }, activationRequests: [activationRequest("human_review")] }),
  );
  assert.match(afterDecline, /Kërkesa jote për lidhjen e anëtarësisë është në verifikim\./);
});

test("a refused activation request still lets the person try another number, as /aktivizo does", () => {
  const card = statusCard(
    renderHome({
      activationRequests: [
        activationRequest("rejected", { review_reason: "Emaili i regjistrit nuk i përket kësaj llogarie." }),
      ],
    }),
  );
  assert.match(card, /Kërkesa jote për lidhjen e anëtarësisë nuk u miratua\./);
  assert.match(card, />E refuzuar</);
  assert.match(card, /Emaili i regjistrit nuk i përket kësaj llogarie\./, "the reviewer's reason");
  assert.match(card, /VV-QA-02481/);
  assert.match(card, /ACT-QA-AB12-CD34/);
  assert.match(card, /<a[^>]*href="\/aktivizo\?numer=tjeter"[^>]*>Provo me një numër tjetër<\/a>/);
  assert.match(card, /<a[^>]*href="\/apliko"[^>]*>Fillo aplikimin<\/a>/, "applying stays open");
  // Without a reason the card still says what happened.
  const unexplained = statusCard(renderHome({ activationRequests: [activationRequest("rejected")] }));
  assert.match(unexplained, /Anëtarësia nuk u lidh me këtë llogari\./);

  // /aktivizo opens on its form for that link, and only after a refusal.
  const page = read("app/aktivizo/page.tsx");
  const demo = read("app/aktivizo/ActivationDemo.tsx");
  assert.match(page, /const anotherNumber = params\.numer === "tjeter";/);
  assert.match(page, /anotherNumber=\{anotherNumber\}/);
  assert.match(demo, /if \(anotherNumber && record\?\.status === "rejected"\) setRetrying\(true\);/);
});

test("without an activation request in view the home keeps its other cards", () => {
  // Nothing sent: apply, or link an existing membership.
  const nothing = statusCard(renderHome({}));
  assert.match(nothing, /Kjo llogari nuk ka ende një aplikim për anëtarësim\./);
  assert.match(nothing, /href="\/apliko"/);
  assert.match(nothing, /href="\/aktivizo"/);
  // An application sent after a refused request is what the home follows.
  const applied = statusCard(
    renderHome({
      account: { ...account, status: "under_local_review" },
      activationRequests: [activationRequest("rejected")],
    }),
  );
  assert.match(applied, /Aplikimi yt është në shqyrtim\./);
  assert.doesNotMatch(applied, /ACT-QA-/);
  // A verified request has linked the account, which is a member: no status card at all.
  const linked = renderHome({
    hasActiveMembership: true,
    account: { ...account, reference_number: "VV-QA-02481", status: "active" },
    activationRequests: [activationRequest("verified")],
  });
  assert.doesNotMatch(linked, /pt-home-status|ACT-QA-/);
});

test("the header's status line agrees with the home card", () => {
  const { accountStatusLine, activationInView } = loader()("app/portal/portal-data.ts");
  const line = (data) => accountStatusLine({ ...empty, ...data });
  assert.equal(line({}), "Pa aplikim");
  assert.equal(line({ activationRequests: [activationRequest("human_review")] }), "Aktivizim · në verifikim");
  assert.equal(line({ activationRequests: [activationRequest("rejected")] }), "Aktivizim · i refuzuar");
  assert.equal(
    line({ account: { ...account, status: "declined" }, activationRequests: [activationRequest("human_review")] }),
    "Aktivizim · në verifikim",
  );
  assert.equal(
    line({ account: { ...account, status: "under_local_review" }, activationRequests: [activationRequest("rejected")] }),
    "Aplikim · në shqyrtim",
  );
  assert.equal(
    line({
      hasActiveMembership: true,
      account: { ...account, status: "active" },
      activationRequests: [activationRequest("verified")],
    }),
    "Anëtar testues · aktiv",
  );
  // A request still waiting wins over an older refusal listed after it.
  assert.equal(
    activationInView({
      ...empty,
      activationRequests: [activationRequest("human_review"), activationRequest("rejected")],
    })?.status,
    "human_review",
  );
  // The header and the closed modules read the same helper as the home.
  const portal = read("app/portal/PortalClient.tsx");
  assert.match(portal, /: accountStatusLine\(data\);/);
  assert.match(portal, /const activation = activationInView\(data\);/);
  assert.match(portal, /const lockAction = activation \? \(/);
  assert.doesNotMatch(portal, /"Pa aplikim"/, "the words live in one place");
});

test("the profile does not offer an application while an activation request waits", () => {
  const { Profile } = loader()("app/portal/Profile.tsx");
  const render = (activation) =>
    renderToStaticMarkup(
      React.createElement(Profile, {
        account: null,
        activation,
        session: { displayName: "Arta Test", email: "arta@example.com" },
        preferences: null,
        requests: [],
        focus: null,
        onSavePreferences: async () => {},
        onRequest: noop,
      }),
    );
  const waiting = render(activationRequest("human_review"));
  assert.doesNotMatch(waiting, /href="\/apliko"|Fillo aplikimin/);
  assert.match(waiting, /<a[^>]*href="\/aktivizo"[^>]*>Hap kërkesën e aktivizimit<\/a>/);
  const refused = render(activationRequest("rejected"));
  assert.match(refused, /<a[^>]*href="\/apliko"[^>]*>Fillo aplikimin<\/a>/);
});
