import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { runDataApiChecks } from "./runtime-data-api.mjs";
import { runAdminConsoleChecks } from "./runtime-admin-console.mjs";

const base = (process.argv[2] || "http://localhost:3002").replace(/\/$/, "");
const api = `${base}/api/demo`;
const runId = randomUUID().replaceAll("-", "");
const tag = runId.slice(0, 12).toUpperCase();
// Names hold no digits, so the part of the tag used in a surname spells them as letters.
const nameTag = tag.slice(0, 6).replace(/\d/g, (digit) => "ABCDEFGHIJ"[Number(digit)]);
const memberHeaders = {
  "Content-Type": "application/json",
  "oai-authenticated-user-id": `runtime-member-${runId}`,
  "oai-authenticated-user-email": `member-${runId}@runtime.example.com`,
};
const adminHeaders = {
  "Content-Type": "application/json",
  "oai-authenticated-user-id": "local-qa-owner",
  "oai-authenticated-user-email": "admin@demo.example.com",
};

async function readJson(response, label) {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    assert.fail(`${label}: expected JSON but received ${text.slice(0, 300)}`);
  }
}

async function get(query, expected, headers, label) {
  let response;
  try {
    response = await fetch(`${api}?${new URLSearchParams(query)}`, { headers });
  } catch (error) {
    assert.fail(
      `${label}: could not reach ${api}. Start the local app first. ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const data = await readJson(response, label);
  assert.equal(response.status, expected, `${label}: ${JSON.stringify(data)}`);
  return data;
}

async function post(body, expected, headers, label = body.action) {
  let response;
  try {
    response = await fetch(api, { method: "POST", headers, body: JSON.stringify(body) });
  } catch (error) {
    assert.fail(
      `${label}: could not reach ${api}. Start the local app first. ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const data = await readJson(response, label);
  assert.equal(response.status, expected, `${label}: ${JSON.stringify(data)}`);
  return data;
}

function assertEmpty(value, label) {
  assert.ok(Array.isArray(value), `${label}: expected an array`);
  assert.equal(value.length, 0, `${label}: expected role projection to omit all rows`);
}

// Each read requires an explicit server-authorized role. Naming a role in a
// member request must not grant either read or write access.
for (const role of ["coordinator", "finance", "privacy", "auditor"]) {
  const state = await get({ scope: "admin", adminRole: role }, 200, adminHeaders, `admin read as ${role}`);
  assert.equal(state.demo, true);
  assert.equal(state.access.role, role);
}
await get({ scope: "admin", adminRole: "coordinator" }, 403, memberHeaders, "member admin read denied");
// The console page answers an account without an administrative role with 403 and the page that says why.
const deniedConsole = await fetch(`${base}/admin`, { headers: memberHeaders, redirect: "manual" });
const deniedConsoleHtml = await deniedConsole.text();
assert.equal(deniedConsole.status, 403, "member opening the console");
assert.match(deniedConsoleHtml, /<main class="access-denied">/);
assert.match(deniedConsoleHtml, /Kjo llogari nuk ka rol administrativ\./);
assert.match(deniedConsoleHtml, /href="\/portal"/);
assert.doesNotMatch(deniedConsoleHtml, /id="admin-role"/, "no console is rendered");
assert.match(deniedConsole.headers.get("cache-control") || "", /no-store/, "the refusal is never stored");
assert.match(deniedConsole.headers.get("content-security-policy") || "", /script-src 'self' 'nonce-/);
const adminConsole = await fetch(`${base}/admin`, { headers: adminHeaders, redirect: "manual" });
assert.equal(adminConsole.status, 200, "administrator opening the console");
// The refusal page travels in the page data as the fallback for later navigations, but it is not rendered.
const adminConsoleHtml = await adminConsole.text();
assert.match(adminConsoleHtml, /id="admin-role"/, "the console is rendered");
assert.doesNotMatch(adminConsoleHtml, /<main class="access-denied"/);
// The portal answers an administrative account the same way: 403 and the page that leads to the console, with
// nothing of the portal in the page or in the page data a later navigation reads.
const staffPortal = await fetch(`${base}/portal`, { headers: adminHeaders, redirect: "manual" });
const staffPortalHtml = await staffPortal.text();
assert.equal(staffPortal.status, 403, "an administrative account opening the portal");
assert.match(staffPortalHtml, /<main class="access-denied">/);
assert.match(staffPortalHtml, /Kjo llogari është administrative\./);
assert.match(staffPortalHtml, /<a class="button" href="\/admin">Hap administratën<\/a>/);
assert.doesNotMatch(staffPortalHtml, /MemberPortal/, "no portal is rendered or sent");
assert.match(staffPortal.headers.get("cache-control") || "", /no-store/, "the refusal is never stored");
assert.match(staffPortal.headers.get("content-security-policy") || "", /script-src 'self' 'nonce-/);
const staffPortalData = await fetch(`${base}/portal.rsc`, {
  headers: { ...adminHeaders, RSC: "1" },
  redirect: "manual",
});
const staffPortalPayload = await staffPortalData.text();
assert.equal(
  staffPortalData.status,
  403,
  "the page data of the portal refuses an administrative account too",
);
assert.match(staffPortalPayload, /Kjo llogari është administrative\./);
assert.doesNotMatch(staffPortalPayload, /MemberPortal/, "the page data holds no portal");
const memberPortal = await fetch(`${base}/portal`, { headers: memberHeaders, redirect: "manual" });
const memberPortalHtml = await memberPortal.text();
assert.equal(memberPortal.status, 200, "a member opening the portal");
assert.doesNotMatch(memberPortalHtml, /<main class="access-denied"/, "a member is never refused the portal");
const signedOutPortal = await fetch(`${base}/portal`, { redirect: "manual" });
await signedOutPortal.arrayBuffer();
assert.ok([302, 303, 307].includes(signedOutPortal.status), "a signed-out visitor is sent to sign in");
assert.match(signedOutPortal.headers.get("location") || "", /return_to=%2Fportal/);

// The pages of the public site render on the server for anyone, carry the QA ribbon like every page
// and are never stored. A notice that is not published publicly has no page.
const QA_RIBBON = "MJEDIS PUBLIK QA · MOS PËRDOR TË DHËNA PERSONALE REALE";
for (const path of ["/levizja", "/qendrat", "/ngjarjet", "/njoftime", "/perfshihu"]) {
  const page = await fetch(`${base}${path}`, { redirect: "manual" });
  const html = await page.text();
  assert.equal(page.status, 200, `${path} answers`);
  assert.match(page.headers.get("cache-control") || "", /no-store/, `${path} must not be stored`);
  assert.ok(html.includes(QA_RIBBON), `${path} carries the QA ribbon`);
  assert.equal(html.match(/<h1[\s>]/g)?.length, 1, `${path} has one main heading`);
}
const publicNow = await get({ scope: "public" }, 200, {}, "public scope for the site pages");
assert.ok(publicNow.content.length > 0, "the public site has at least one published notice");
const noticePage = await fetch(`${base}/njoftime/${encodeURIComponent(publicNow.content[0].id)}`);
const noticeHtml = await noticePage.text();
assert.equal(noticePage.status, 200, "a published public notice has its own page");
assert.ok(noticeHtml.includes(QA_RIBBON), "the notice page carries the QA ribbon");
assert.match(noticePage.headers.get("cache-control") || "", /no-store/);
for (const id of [`nope-${runId}`, "a%2Fb"]) {
  const missingNotice = await fetch(`${base}/njoftime/${id}`);
  const missingHtml = await missingNotice.text();
  assert.equal(missingNotice.status, 404, `/njoftime/${id} is not a public notice`);
  assert.match(
    missingNotice.headers.get("cache-control") || "",
    /no-store/,
    `/njoftime/${id} is never stored`,
  );
  assert.ok(missingHtml.includes(QA_RIBBON), `/njoftime/${id} still carries the QA ribbon`);
}
// The calendar file holds the upcoming public events, and nothing for an event it does not list.
const calendar = await fetch(`${base}/ngjarjet/kalendari.ics`);
const calendarText = await calendar.text();
assert.equal(calendar.status, 200, "the public calendar file answers");
assert.match(calendar.headers.get("content-type") || "", /^text\/calendar/);
assert.match(calendar.headers.get("cache-control") || "", /no-store/);
assert.match(calendarText, /^BEGIN:VCALENDAR\r\n/);
assert.equal(
  (calendarText.match(/\r\nBEGIN:VEVENT\r\n/g) || []).length,
  publicNow.events.length,
  "one calendar entry per upcoming public event",
);
// The file leaves the site: its name and every title carry the concept mark, and registration leads to the
// event's own row in the portal. It is written by the same builder as the member's file.
const calendarLines = calendarText.replace(/\r\n /g, "").split("\r\n");
assert.ok(calendarLines.some((line) => /^X-WR-CALNAME:.*koncept QA/.test(line)));
for (const line of calendarLines.filter((item) => item.startsWith("SUMMARY:")))
  assert.ok(line.endsWith(" (koncept QA)"), line);
for (const event of publicNow.events)
  assert.ok(calendarLines.includes(`UID:${event.id}@anetari.invalid`), event.id);
const missingEvent = await fetch(`${base}/ngjarjet/kalendari.ics?ngjarja=nope-${runId}`);
await missingEvent.arrayBuffer();
assert.equal(missingEvent.status, 404, "an event outside the public calendar has no calendar file");

await post(
  {
    action: "create_event",
    actorRole: "coordinator",
    title: `Unauthorized ${tag}`,
    eventDate: Date.now() + 86_400_000,
  },
  403,
  memberHeaders,
  "member admin write denied",
);

// All four consent decisions are independent. One missing decision blocks the
// application; the complete payload creates the center-scoped record.
const applicationPayload = {
  action: "submit_application",
  termsAccepted: true,
  declarationAccepted: true,
  politicalDataConsent: true,
  codeAccepted: true,
  firstName: "Runtime",
  lastName: `Tester-${nameTag}`,
  birthDate: "1990-01-01",
  municipality: "Prishtinë",
  centerId: "center-prishtina",
  pointId: "point-prishtina-dardani",
  address: "Rruga TEST 1",
  country: "Kosovë",
  phone: "+383 44 000 000",
  language: "Shqip",
  personalNumber: `TEST-${tag}`,
  channels: ["email"],
  contribution: 0,
  cadence: "one_time",
};
for (const birthDate of ["2099-01-01", "2026-02-30"])
  await post({ ...applicationPayload, birthDate }, 422, memberHeaders, "QA-02 invalid birthdate rejected");
const publicBefore = await get({ scope: "public" }, 200, memberHeaders, "public event fixture");
const publicEvent = publicBefore.events.find((item) => item.event_date > Date.now());
assert.ok(publicEvent, "public RSVP fixture must exist");
await post(
  { action: "rsvp", eventId: publicEvent.id, status: "going" },
  200,
  memberHeaders,
  "QA-04 applicant public RSVP",
);
const repeatedRsvp = await post(
  { action: "rsvp", eventId: publicEvent.id, status: "going" },
  200,
  memberHeaders,
  "QA-04 duplicate RSVP",
);
assert.equal(repeatedRsvp.existing, true);
const applicantState = await get({ scope: "member" }, 200, memberHeaders, "QA-04 applicant RSVP persistence");
assert.equal(applicantState.hasActiveMembership, false);
assert.equal(applicantState.rsvps.filter((item) => item.event_id === publicEvent.id).length, 1);
assert.equal(applicantState.rsvps.find((item) => item.event_id === publicEvent.id).status, "going");
await post(
  {
    action: "submit_suggestion",
    title: "Applicant idea",
    description: "Blocked before active membership",
    category: "Organizim",
  },
  403,
  memberHeaders,
  "QA-06 inactive suggestion denied",
);
await post(
  { action: "volunteer_interest", opportunityId: "volunteer-welcome" },
  403,
  memberHeaders,
  "QA-06 inactive volunteer denied",
);
await post(
  { action: "create_privacy_request", requestType: "correction" },
  422,
  memberHeaders,
  "QA-05 empty correction denied",
);
const correctionDetails = "Telefoni i testimit duhet te korrigjohet: TEST 044000000.";
const correction = await post(
  { action: "create_privacy_request", requestType: "correction", details: correctionDetails },
  201,
  memberHeaders,
  "QA-05 actionable correction",
);
const otherMember = await get(
  { scope: "member" },
  200,
  { ...memberHeaders, "oai-authenticated-user-id": "isolated-other-" + runId },
  "QA-05 other user isolation",
);
assert.ok(!otherMember.privacyRequests.some((item) => item.id === correction.id));
await post({ ...applicationPayload, codeAccepted: false }, 422, memberHeaders, "incomplete consent rejected");
const application = await post(applicationPayload, 201, memberHeaders, "complete application accepted");
// The administrator's privacy role is limited to Prishtina, so it reads the request once its author belongs there.
const privacyView = await get(
  { scope: "admin", adminRole: "privacy" },
  200,
  adminHeaders,
  "QA-05 privacy staff details",
);
assert.equal(
  privacyView.privacyRequests.find((item) => item.id === correction.id).details,
  correctionDetails,
);
assert.equal(application.status, "submitted");
assert.match(application.reference, /^APL-QA-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);

let memberState = await get({ scope: "member" }, 200, memberHeaders, "submitted member state");
assert.equal(memberState.account.reference_number, application.reference);
assert.equal(memberState.account.status, "submitted");
assert.deepEqual(memberState.preferences.channels, { email: true, sms: false, phone: false, push: false });
await post(
  {
    action: "review_application",
    actorRole: "coordinator",
    applicationId: application.id,
    status: "approved",
    reason: "Aprovuar nga testi runtime end-to-end.",
  },
  200,
  adminHeaders,
  "coordinator approves application",
);
memberState = await get({ scope: "member" }, 200, memberHeaders, "approved member state");
assert.equal(memberState.account.status, "approved");
assert.equal(memberState.account.assigned_center_id, "center-prishtina");
assert.equal(memberState.account.assigned_point_id, "point-prishtina-dardani");
assert.ok(memberState.applicationHistory.some((entry) => entry.to_status === "approved"));

// Draft events stay hidden. Publishing exposes the members-only event to the
// approved member and allows a persisted RSVP.
const event = await post(
  {
    action: "create_event",
    actorRole: "coordinator",
    title: `Runtime event ${tag}`,
    description: "Ngjarje për verifikimin runtime të publikimit dhe RSVP-së.",
    location: "Prishtinë",
    eventDate: Date.now() + 7 * 86_400_000,
    visibility: "members",
    targetUnitId: "point-prishtina-dardani",
    capacity: 10,
  },
  201,
  adminHeaders,
  "create event draft",
);
memberState = await get({ scope: "member" }, 200, memberHeaders, "draft event hidden");
assert.ok(!memberState.events.some((item) => item.id === event.id));
await post(
  { action: "publish_event", actorRole: "coordinator", eventId: event.id },
  200,
  adminHeaders,
  "publish event",
);
memberState = await get({ scope: "member" }, 200, memberHeaders, "published event visible");
assert.ok(memberState.events.some((item) => item.id === event.id));
const rsvp = await post(
  { action: "rsvp", eventId: event.id, status: "going" },
  200,
  memberHeaders,
  "member RSVP",
);
assert.equal(rsvp.status, "going");
memberState = await get({ scope: "member" }, 200, memberHeaders, "RSVP persisted");
assert.ok(memberState.rsvps.some((item) => item.event_id === event.id && item.status === "going"));

// In-portal communication is an actual persisted delivery scoped to the point.
// External channels remain provider-free audience tests.
const notificationTitle = `Runtime point notice ${tag}`;
const portalCampaign = await post(
  {
    action: "test_campaign",
    actorRole: "coordinator",
    channel: "inapp",
    language: "sq",
    targetUnitId: "point-prishtina-dardani",
    title: notificationTitle,
    message: "Ky është njoftim i targetuar për Pikën QA.",
  },
  201,
  adminHeaders,
  "deliver point notification",
);
assert.equal(portalCampaign.status, "portal_delivered");
assert.ok(portalCampaign.recipientCount >= 1);
memberState = await get({ scope: "member" }, 200, memberHeaders, "targeted notification persisted");
assert.ok(
  memberState.notifications.some(
    (item) => item.title === notificationTitle && item.target_unit_id === "point-prishtina-dardani",
  ),
);
const externalCampaign = await post(
  {
    action: "test_campaign",
    actorRole: "coordinator",
    channel: "email",
    language: "sq",
    targetUnitId: "center-prishtina",
    title: `Runtime email test ${tag}`,
    message: "Ky është vetëm një test audience pa dërgim të jashtëm.",
  },
  201,
  adminHeaders,
  "external campaign remains test only",
);
assert.equal(externalCampaign.status, "test_created");
assert.equal(externalCampaign.deliveryPerformed, false);

// The center snapshot must include the newly approved member. One secret ballot
// succeeds, its receipt persists, and a duplicate is rejected.
const poll = await post(
  {
    action: "create_poll",
    actorRole: "coordinator",
    title: `Runtime poll ${tag}`,
    options: ["Po", "Jo"],
    ballotType: "secret",
    audience: "center",
    resultVisibility: "after_close",
    durationDays: 3,
  },
  201,
  adminHeaders,
  "create center poll",
);
assert.equal(poll.audience, "center");
assert.ok(Number(poll.eligibilityCount) >= 1);
assert.ok(Number(poll.eligibilityFrozenAt) > 0);

// A member approved after opening must not be appended to the frozen poll
// electorate. This keeps the snapshot reproducible for review and disputes.
const lateRunId = randomUUID().replaceAll("-", "");
const lateHeaders = {
  "Content-Type": "application/json",
  "oai-authenticated-user-id": `runtime-late-${lateRunId}`,
  "oai-authenticated-user-email": `late-${lateRunId}@runtime.example.com`,
};
const lateApplication = await post(
  {
    ...applicationPayload,
    firstName: "Late",
    lastName: `Tester-${nameTag}`,
    personalNumber: `TEST-LATE-${tag}`,
  },
  201,
  lateHeaders,
  "late application accepted",
);
await post(
  {
    action: "review_application",
    actorRole: "coordinator",
    applicationId: lateApplication.id,
    status: "approved",
    reason: "Aprovuar pas hapjes për kontrollin e snapshot-it.",
  },
  200,
  adminHeaders,
  "late application approved",
);
const lateVotingState = await get(
  { scope: "voting" },
  200,
  lateHeaders,
  "late member excluded from frozen electorate",
);
assert.ok(!lateVotingState.polls.some((item) => item.id === poll.id));
let votingState = await get({ scope: "voting" }, 200, memberHeaders, "eligible voting state");
const votingPoll = votingState.polls.find((item) => item.id === poll.id);
const votingOption = votingState.pollOptions.find((item) => item.poll_id === poll.id);
assert.ok(votingPoll, "approved center member should be eligible for the poll");
assert.ok(votingOption, "eligible member should receive poll options");
await post(
  {
    action: "review_application",
    actorRole: "coordinator",
    applicationId: application.id,
    status: "suspended",
    reason: "Pezullim QA për kontrollin e të drejtës së votës.",
  },
  200,
  adminHeaders,
  "suspend eligible member",
);
await post(
  { action: "vote", pollId: poll.id, optionId: votingOption.id },
  403,
  memberHeaders,
  "suspended member cannot cast frozen eligibility",
);
await post(
  {
    action: "review_application",
    actorRole: "coordinator",
    applicationId: application.id,
    status: "approved",
    reason: "Riaktivizim QA i anëtarit të listës së ngrirë.",
  },
  200,
  adminHeaders,
  "reactivate existing eligible member",
);
const ballot = await post(
  { action: "vote", pollId: poll.id, optionId: votingOption.id },
  201,
  memberHeaders,
  "cast secret ballot",
);
assert.equal(ballot.secretBallot, true);
assert.match(ballot.receipt, /^VOTA-/);
await post(
  { action: "vote", pollId: poll.id, optionId: votingOption.id },
  409,
  memberHeaders,
  "duplicate ballot rejected",
);
votingState = await get({ scope: "voting" }, 200, memberHeaders, "voting receipt persisted");
const votedPoll = votingState.polls.find((item) => item.id === poll.id);
assert.equal(votedPoll.has_voted, 1);
assert.equal(votedPoll.receipt, ballot.receipt);
assert.equal(votedPoll.results_available, 0);

// Contributions are capped cumulatively per account and UTC calendar year. A
// monthly amount is paid twelve times, so 12 € a month takes 144 € of it.
const contributionA = await post(
  { action: "simulate_contribution", amount: 12, cadence: "monthly" },
  201,
  memberHeaders,
  "first contribution",
);
const contributionB = await post(
  { action: "simulate_contribution", amount: 1856, cadence: "one_time" },
  201,
  memberHeaders,
  "reach annual contribution cap",
);
await post(
  { action: "simulate_contribution", amount: 1, cadence: "one_time" },
  409,
  memberHeaders,
  "annual contribution cap enforced",
);
memberState = await get({ scope: "member" }, 200, memberHeaders, "contribution total persisted");
assert.equal(memberState.annualContributionTotalCents, 200_000);
assert.ok(memberState.contributions.some((item) => item.id === contributionA.id));
assert.ok(memberState.contributions.some((item) => item.id === contributionB.id));
const privacyRequest = await post(
  { action: "create_privacy_request", requestType: "export" },
  201,
  memberHeaders,
  "create privacy request",
);
await post({ action: "enable_mfa" }, 409, memberHeaders, "unconfigured MFA cannot claim protection");

// CMS versions are immutable and geographically scoped. The local coordinator
// can publish to Prishtina, but cannot push that content onto the national
// public surface or another center.
const cmsTitle = `Runtime CMS ${tag}`;
const draft = await post(
  {
    action: "create_content_draft",
    actorRole: "coordinator",
    title: cmsTitle,
    language: "sq",
    surface: "public",
    targetUnitId: "center-prishtina",
    content: "Versioni i parë i përmbajtjes publike runtime.",
  },
  201,
  adminHeaders,
  "create CMS draft",
);
assert.equal(draft.item.version, 1);
const cmsVersion = await post(
  {
    action: "create_content_version",
    actorRole: "coordinator",
    contentId: draft.item.id,
    title: `${cmsTitle} v2`,
    surface: "public",
    content: "Versioni i dytë dhe i publikuar i përmbajtjes runtime.",
  },
  200,
  adminHeaders,
  "create CMS version",
);
assert.equal(cmsVersion.version, 2);
await post(
  { action: "publish_content", actorRole: "coordinator", contentId: draft.item.id },
  200,
  adminHeaders,
  "publish CMS version",
);
const publicState = await get({ scope: "public" }, 200, undefined, "public CMS read");
const publishedContent = publicState.content.find((item) => item.id === draft.item.id);
assert.equal(publishedContent, undefined, "center content must not leak onto the national public surface");
memberState = await get(
  { scope: "member" },
  200,
  memberHeaders,
  "center CMS content visible to matching member",
);
const memberContent = memberState.content.find((item) => item.id === draft.item.id);
assert.ok(memberContent, "published center content should be visible to the matching member");
assert.equal(memberContent.title, `${cmsTitle} v2`);
// A Prishtina member reads national material and the material of their own Center and Point, never another
// Center's. A national item may still name a place in its title, as the fixture guides do.
assert.ok(
  memberState.content.every(
    (item) =>
      item.target_unit_id === "national" ||
      item.target_unit_id === "center-prishtina" ||
      item.target_unit_id === "point-prishtina-dardani",
  ),
  `a member reads no other Center's material: ${JSON.stringify(memberState.content.map((item) => item.target_unit_id))}`,
);
await post(
  {
    action: "create_content_draft",
    actorRole: "coordinator",
    title: `Cross-center ${tag}`,
    language: "sq",
    surface: "member",
    targetUnitId: "center-prizren",
    content: "Ky draft duhet të refuzohet jashtë fushës së koordinatorit.",
  },
  403,
  adminHeaders,
  "cross-center CMS creation denied",
);

// Run projection assertions after creating data so empty arrays demonstrate
// role separation rather than an empty database.
const coordinator = await get(
  { scope: "admin", adminRole: "coordinator", limit: "100", memberLimit: "100" },
  200,
  adminHeaders,
  "coordinator projection",
);
assert.deepEqual(coordinator.access, {
  role: "coordinator",
  scope: "centers",
  centerIds: ["center-prishtina"],
});
assert.ok(coordinator.applications.some((item) => item.id === application.id));
assert.ok(
  coordinator.members.some((item) => item.application_id === application.id && item.status === "active"),
);
assert.ok(coordinator.applications.every((item) => item.assigned_center_id === "center-prishtina"));
assert.ok(coordinator.members.every((item) => item.local_center_id === "center-prishtina"));
assert.ok(coordinator.organizationUnits.some((item) => item.id === "point-prishtina-dardani"));
assert.ok(coordinator.adminEvents.some((item) => item.id === event.id && item.status === "published"));
assertEmpty(coordinator.contributions, "coordinator contributions");
assertEmpty(coordinator.privacyRequests, "coordinator privacy requests");
assert.equal(coordinator.financeSummary, null);

const finance = await get({ scope: "admin", adminRole: "finance" }, 200, adminHeaders, "finance projection");
for (const [label, value] of [
  ["applications", finance.applications],
  ["members", finance.members],
  ["suggestions", finance.suggestions],
  ["privacy requests", finance.privacyRequests],
  ["events", finance.adminEvents],
  ["data operations", finance.dataOperations],
  ["activation requests", finance.activationRequests],
])
  assertEmpty(value, `finance ${label}`);
assert.equal(finance.capacity, null);
assert.equal(finance.population, null);
// The finance register holds the amounts as recorded: 12 € and 1.856 €.
assert.ok(finance.financeSummary && Number(finance.financeSummary.amount_cents) >= 186_800);
assert.ok(finance.contributions.some((item) => item.id === contributionA.id));
assert.ok(finance.contributions.some((item) => item.id === contributionB.id));

const privacy = await get({ scope: "admin", adminRole: "privacy" }, 200, adminHeaders, "privacy projection");
for (const [label, value] of [
  ["applications", privacy.applications],
  ["members", privacy.members],
  ["suggestions", privacy.suggestions],
  ["contributions", privacy.contributions],
  ["events", privacy.adminEvents],
  ["data operations", privacy.dataOperations],
  ["activation requests", privacy.activationRequests],
])
  assertEmpty(value, `privacy ${label}`);
assert.equal(privacy.capacity, null);
assert.equal(privacy.population, null);
assert.equal(privacy.financeSummary, null);
assert.ok(privacy.privacyRequests.some((item) => item.id === privacyRequest.id));

const auditor = await get(
  { scope: "admin", adminRole: "auditor", limit: "100", memberLimit: "100" },
  200,
  adminHeaders,
  "auditor projection",
);
// The Centers of an assignment limit every role in it, not only the coordinator.
assert.deepEqual(auditor.access, { role: "auditor", scope: "centers", centerIds: ["center-prishtina"] });
assert.ok(auditor.applications.every((item) => item.assigned_center_id === "center-prishtina"));
assert.ok(auditor.members.every((item) => item.local_center_id === "center-prishtina"));
assertEmpty(auditor.dataOperations, "national import plans for a Center auditor");
assert.ok(auditor.applications.some((item) => item.id === application.id));
assert.ok(auditor.members.some((item) => item.application_id === application.id));
assert.ok(auditor.contributions.some((item) => item.id === contributionA.id));
assert.ok(auditor.privacyRequests.some((item) => item.id === privacyRequest.id));
assert.ok(
  auditor.audits.some((item) => item.action === "application.reviewed" && item.target_id === application.id),
);

for (const role of ["coordinator", "auditor"]) {
  const cmsState = await get({ scope: "cms", adminRole: role }, 200, adminHeaders, `${role} CMS read`);
  assert.deepEqual(cmsState.access, { centerIds: ["center-prishtina"] });
  assert.ok(
    cmsState.contentItems.every(
      (item) =>
        item.target_unit_id === "center-prishtina" || item.target_unit_id.startsWith("point-prishtina-"),
    ),
    `${role} reads the content of its own Center only`,
  );
}
// An auditor assigned without Centers covers the whole country.
const nationalAuditorHeaders = {
  "Content-Type": "application/json",
  "oai-authenticated-user-id": `runtime-auditor-${runId}`,
  "oai-authenticated-user-email": "auditor@demo.example.com",
};
const nationalAuditor = await get(
  { scope: "admin", adminRole: "auditor", limit: "100" },
  200,
  nationalAuditorHeaders,
  "national auditor projection",
);
assert.deepEqual(nationalAuditor.access, { role: "auditor", scope: "national", centerIds: [] });
assert.ok(Array.isArray(nationalAuditor.dataOperations));
await get({ scope: "cms", adminRole: "finance" }, 403, adminHeaders, "finance CMS read denied");
await get(
  { scope: "voting", view: "admin", adminRole: "coordinator" },
  200,
  adminHeaders,
  "coordinator voting read",
);
await get(
  { scope: "voting", view: "admin", adminRole: "finance" },
  403,
  adminHeaders,
  "finance voting read denied",
);

console.log(
  JSON.stringify(
    {
      ok: true,
      base,
      application: application.reference,
      event: event.id,
      poll: poll.id,
      receipt: ballot.receipt,
      cms: draft.item.id,
      annualContributionTotalCents: memberState.annualContributionTotalCents,
      privacyRequest: privacyRequest.reference,
    },
    null,
    2,
  ),
);
// QA-08 the export is bound to the exact downloaded bytes, not just a generic audit event.
const financeBeforeExport = await get(
  { scope: "admin", adminRole: "finance" },
  200,
  adminHeaders,
  "finance totals before export",
);
const auditedExport = await post(
  { action: "generate_export", adminRole: "finance", exportType: "accounting" },
  200,
  adminHeaders,
  "QA-08 audited export",
);
// The name says what the file is, that it is QA data, its period and the day it was made.
assert.match(auditedExport.filename, /^kontabiliteti-qa-e-plote-\d{4}-\d{2}-\d{2}-[A-Za-z0-9-]{8}\.csv$/);
// A finance role limited to a Center exports what it reads: that Center's contributions.
assert.equal(auditedExport.rowCount, Number(financeBeforeExport.financeSummary.record_count));
assert.equal(auditedExport.content.split("\n")[0], "Referenca,Shuma (EUR),Lloji,Statusi,Krijuar (UTC)");
assert.ok(
  auditedExport.content
    .split("\n")
    .slice(1)
    .every((line) => /,(Mujor|Një herë),Simuluar,\d{4}-\d{2}-\d{2}T/.test(line)),
  "every row names its type and state in Albanian",
);
assert.equal(
  auditedExport.sha256,
  createHash("sha256")
    .update("\uFEFF" + auditedExport.content)
    .digest("hex"),
);
const financeAudit = await get(
  { scope: "admin", adminRole: "finance" },
  200,
  adminHeaders,
  "QA-08 export audit linkage",
);
const linkedAudit = financeAudit.audits.find((item) => item.target_id === auditedExport.exportId);
assert.ok(linkedAudit);
assert.equal(JSON.parse(linkedAudit.safe_metadata_json).filename, auditedExport.filename);
assert.equal(JSON.parse(linkedAudit.safe_metadata_json).sha256, auditedExport.sha256);
console.log(
  JSON.stringify({
    auditFollowup: true,
    applicantRsvp: true,
    correctionDetails: true,
    negativeEligibility: true,
    exportHash: true,
  }),
);

// Regression report 2026-09-13: protected document, explicit language fallback,
// current audit entries and application entry guard, using isolated fixture data.
const receiptDownload = await fetch(`${base}/api/contribution-receipt?id=${contributionA.id}`, {
  headers: memberHeaders,
});
assert.equal(receiptDownload.status, 200);
assert.match(receiptDownload.headers.get("content-disposition"), /^attachment;/);
assert.match(await receiptDownload.text(), /Asnjë pagesë reale nuk u krye/);
assert.equal(
  (await fetch(`${base}/api/contribution-receipt?id=${contributionA.id}`, { headers: adminHeaders })).status,
  404,
  "another account cannot download member receipt",
);
const receiptPage = await fetch(`${base}/portal/receipt?id=${contributionA.id}`, { headers: memberHeaders });
assert.equal(receiptPage.status, 200);
assert.match(await receiptPage.text(), /Regjistri i kontributit/);
// An account that already applied is told where it stands and gets no second form.
const applyPage = await (await fetch(`${base}/apliko`, { headers: memberHeaders })).text();
assert.match(applyPage, /apply-status-card/);
assert.match(applyPage, /Hap portalin/);
assert.doesNotMatch(applyPage, /apliko-step-title|Dorëzo aplikimin/);
await get({ scope: "audit", adminRole: "auditor" }, 403, memberHeaders, "member audit access denied");
const auditFresh = await get(
  { scope: "audit", adminRole: "finance", query: auditedExport.exportId },
  200,
  adminHeaders,
  "fresh export audit",
);
assert.equal(auditFresh.scope, "own");
assert.ok(auditFresh.entries.some((item) => item.target_id === auditedExport.exportId));
const allAudit = await get(
  { scope: "audit", adminRole: "auditor" },
  200,
  nationalAuditorHeaders,
  "auditor global log",
);
assert.equal(allAudit.scope, "all");
assert.ok(allAudit.entries.length <= 50);
// An auditor whose assignment lists a Center reads the log of that Center, not the whole country.
const centerAudit = await get(
  { scope: "audit", adminRole: "auditor" },
  200,
  adminHeaders,
  "auditor Center log",
);
assert.equal(centerAudit.scope, "centers");
if (allAudit.nextCursor) {
  const next = await get(
    { scope: "audit", adminRole: "auditor", cursor: allAudit.nextCursor },
    200,
    nationalAuditorHeaders,
    "audit cursor page",
  );
  assert.ok(next.entries.every((item) => !allAudit.entries.some((old) => old.id === item.id)));
}
const fallback = await get(
  { scope: "public", language: "sr" },
  200,
  {},
  "public controlled language fallback",
);
assert.equal(fallback.contentLanguage.resolved, "sq");
assert.equal(fallback.contentLanguage.fallback, true);
assert.ok(fallback.content.every((item) => item.language === "sq"));
console.log(
  JSON.stringify({
    regressionV28: true,
    receiptOwnership: true,
    receiptAttachment: true,
    receiptPage: true,
    applicationGuard: true,
    auditFreshness: true,
    languageFallback: true,
  }),
);

// Validation, authorization, repetition and paging rules of the data API,
// each proven with real requests against the same server.
console.log(JSON.stringify(await runDataApiChecks(base)));
// What each staff role may read and do in the administration console.
console.log(JSON.stringify(await runAdminConsoleChecks(base)));
