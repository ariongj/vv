// Server rules behind the administration console, run against a real server
// by tests/runtime-smoke.mjs: what each staff role may read, how privacy
// requests are handled and answered, and what the audit log records.
// Fictional identities only.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

export async function runAdminConsoleChecks(base) {
  const api = `${base}/api/demo`;
  const run = randomUUID().replaceAll("-", "").slice(0, 10);
  const identity = (name) => ({
    "Content-Type": "application/json",
    "oai-authenticated-user-id": `admin-console-${name}-${run}`,
    "oai-authenticated-user-email": `${name}-${run}@runtime.example.com`,
  });
  const admin = {
    "Content-Type": "application/json",
    "oai-authenticated-user-id": "local-qa-owner",
    "oai-authenticated-user-email": "admin@demo.example.com",
  };

  async function send(method, headers, body, query) {
    const response = await fetch(query ? `${api}?${new URLSearchParams(query)}` : api, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      assert.fail(
        `${method} ${JSON.stringify(query ?? body).slice(0, 120)}: not JSON: ${text.slice(0, 200)}`,
      );
    }
    return { status: response.status, data };
  }
  const post = (headers, body) => send("POST", headers, body);
  const get = (headers, query) => send("GET", headers, undefined, query);
  async function expect(promise, status, label, check = {}) {
    const result = await promise;
    assert.equal(result.status, status, `${label}: ${JSON.stringify(result.data)}`);
    for (const [key, value] of Object.entries(check))
      if (value instanceof RegExp) assert.match(String(result.data[key]), value, `${label}: ${key}`);
      else assert.deepEqual(result.data[key], value, `${label}: ${key}`);
    if (status >= 400) {
      assert.equal(typeof result.data.error, "string", `${label}: a sentence for the person`);
      assert.doesNotMatch(
        JSON.stringify(result.data),
        /SQLITE|constraint failed|at async|\.ts:|node:internal|SELECT |INSERT /,
        `${label}: no technical detail`,
      );
    }
    return result.data;
  }
  const application = (overrides = {}) => ({
    action: "submit_application",
    termsAccepted: true,
    declarationAccepted: true,
    politicalDataConsent: true,
    codeAccepted: true,
    firstName: "Provë",
    lastName: "Konsole",
    birthDate: "1990-01-01",
    municipality: "Prishtinë",
    centerId: "center-prishtina",
    pointId: "point-prishtina-dardani",
    address: "Rruga TEST 1",
    country: "Kosovë",
    phone: "",
    language: "Shqip",
    personalNumber: "",
    channels: ["email"],
    contribution: 0,
    cadence: "one_time",
    ...overrides,
  });

  // Privacy requests: the member's words and identity reach only the privacy role.
  const requester = identity("requester");
  const filed = await expect(post(requester, application()), 201, "requester applies");
  const phoneText = `Numri im i ri i telefonit është +383 44 987 654, ju lutem korrigjojeni. ${run}`;
  const correction = await expect(
    post(requester, { action: "create_privacy_request", requestType: "correction", details: phoneText }),
    201,
    "correction request",
  );
  const asRole = async (adminRole) =>
    (await expect(get(admin, { scope: "admin", adminRole }), 200, `${adminRole} view`)).privacyRequests.find(
      (item) => item.id === correction.id,
    );
  const audited = await asRole("auditor");
  assert.ok(audited, "the auditor sees the request");
  assert.equal(audited.details, null, "the auditor does not read the member's words");
  assert.equal(audited.requester_name, undefined, "the auditor does not learn who asked");
  assert.equal(audited.requester_phone, undefined, "the auditor gets no phone number");
  const handled = await asRole("privacy");
  assert.equal(handled.details, phoneText, "the privacy role reads the request");
  assert.equal(handled.requester_name, "Provë Konsole", "the privacy role knows who asked");
  assert.equal(handled.requester_application, filed.reference);

  const update = (status, message) =>
    post(admin, {
      action: "update_privacy_request",
      adminRole: "privacy",
      requestId: correction.id,
      status,
      message,
    });
  const correct = (field, value) =>
    post(admin, {
      action: "correct_privacy_profile",
      adminRole: "privacy",
      requestId: correction.id,
      field,
      value,
    });
  await expect(correct("phone", "+383 44 987 654"), 409, "no correction before the request is taken", {
    code: "request_not_in_progress",
  });
  await expect(update("in_progress"), 200, "taken into work without a message", { memberNotified: true });
  await expect(update("completed", ""), 422, "completing needs the answer", { field: "message" });
  await expect(update("restricted", "short"), 422, "restricting needs a reason", { field: "message" });
  await expect(correct("phone", "nuk kam"), 422, "a correction is validated", { field: "value" });
  await expect(correct("email", "x@example.com"), 422, "only listed fields are corrected", {
    field: "field",
  });
  await expect(
    post(admin, {
      action: "correct_privacy_profile",
      adminRole: "coordinator",
      requestId: correction.id,
      field: "phone",
      value: "+383 44 987 654",
    }),
    403,
    "a coordinator does not correct profiles",
  );
  await expect(correct("phone", "+383 44 987 654"), 200, "phone corrected", { memberNotified: true });
  // The corrected number now lets the member switch SMS on, as the refusal promised.
  await expect(
    post(requester, {
      action: "update_preferences",
      channels: { email: true, sms: true, phone: false, push: false },
    }),
    200,
    "SMS after the correction",
  );
  await expect(
    post(admin, {
      action: "answer_privacy_request",
      adminRole: "privacy",
      requestId: correction.id,
      kind: "answer",
      body: "Numri u korrigjua; mund të aktivizosh SMS.",
    }),
    201,
    "an answer to the member",
    { memberNotified: true },
  );
  await expect(
    post(admin, {
      action: "answer_privacy_request",
      adminRole: "privacy",
      requestId: correction.id,
      kind: "note",
      body: "Verifikuar me thirrje prove.",
    }),
    201,
    "an internal note",
    { memberNotified: false },
  );
  await expect(
    post(admin, {
      action: "answer_privacy_request",
      adminRole: "privacy",
      requestId: correction.id,
      kind: "gossip",
      body: "Tekst i mjaftueshëm.",
    }),
    422,
    "an unknown kind of note",
    { field: "kind" },
  );
  await expect(
    update("completed", "Kërkesa u përfundua: numri është i saktë."),
    200,
    "completed with an answer",
  );
  const member = await expect(get(requester, { scope: "member" }), 200, "member view");
  // The member reads the team's words under the request itself, newest first: the status messages, the
  // correction made and the answer. The internal note, an empty status message and who wrote each are not read.
  const teamWords = member.privacyNotes.filter((note) => note.request_id === correction.id);
  assert.deepEqual(
    teamWords.map((note) => note.kind).sort(),
    ["answer", "correction", "status"],
    JSON.stringify(teamWords),
  );
  assert.ok(teamWords.some((note) => note.body === "Numri u korrigjua; mund të aktivizosh SMS."));
  assert.ok(teamWords.some((note) => note.body === "Kërkesa u përfundua: numri është i saktë."));
  assert.ok(
    teamWords.every((note) => note.body !== "Verifikuar me thirrje prove."),
    "internal notes stay internal",
  );
  assert.ok(member.privacyNotes.every((note) => !("author_user_id" in note) && !("by_me" in note)));
  assert.deepEqual(
    teamWords.map((note) => note.created_at),
    teamWords.map((note) => note.created_at).sort((a, b) => b - a),
  );
  const bystanderNotes = (
    await expect(get(identity("notes-bystander"), { scope: "member" }), 200, "another account's view")
  ).privacyNotes;
  assert.ok(!bystanderNotes.some((note) => note.request_id === correction.id));
  const privacyNotices = member.notifications.filter((item) => item.notification_type === "Privatësi");
  assert.ok(
    privacyNotices.some((item) => /në trajtim/.test(item.title)),
    "the member is told the request was taken",
  );
  assert.ok(
    privacyNotices.some((item) => item.body === "Kërkesa u përfundua: numri është i saktë."),
    "the member reads the closing answer",
  );
  assert.ok(
    privacyNotices.every((item) => item.body !== "Verifikuar me thirrje prove."),
    "internal notes stay internal",
  );
  // Every notice about the request names it, so the portal opens that request.
  assert.ok(
    privacyNotices.every(
      (item) => item.target_type === "privacy_request" && item.target_id === correction.id,
    ),
    JSON.stringify(privacyNotices.map((item) => [item.title, item.target_type, item.target_id])),
  );
  const notes = (await expect(get(admin, { scope: "admin", adminRole: "privacy" }), 200, "privacy notes"))
    .privacyNotes;
  const history = notes.filter((note) => note.request_id === correction.id).map((note) => note.kind);
  assert.deepEqual(
    history.sort(),
    ["answer", "correction", "note", "status", "status"],
    "the request keeps its history",
  );
  assert.deepEqual(
    (await expect(get(admin, { scope: "admin", adminRole: "auditor" }), 200, "auditor notes")).privacyNotes,
    [],
    "the auditor does not read the history's words",
  );
  const trail = await expect(
    get(admin, { scope: "audit", adminRole: "auditor", query: correction.id }),
    200,
    "trail",
  );
  const corrected = trail.entries.find((entry) => entry.action === "privacy.profile_corrected");
  assert.ok(corrected, "the correction is audited");
  assert.doesNotMatch(corrected.safe_metadata_json, /987/, "the audit keeps the field, not the value");

  // A copy of the data is prepared only for an export request in work, and audited with its fingerprint.
  const exportRequest = await expect(
    post(requester, { action: "create_privacy_request", requestType: "export" }),
    201,
    "export request",
  );
  const copy = () =>
    post(admin, { action: "export_privacy_subject", adminRole: "privacy", requestId: exportRequest.id });
  await expect(copy(), 409, "no copy before the request is taken", { code: "request_not_in_progress" });
  await expect(
    post(admin, {
      action: "update_privacy_request",
      adminRole: "privacy",
      requestId: exportRequest.id,
      status: "in_progress",
    }),
    200,
    "export taken",
  );
  const prepared = await expect(copy(), 200, "copy prepared");
  const content = JSON.parse(prepared.content);
  assert.equal(content.profili.reference_number, filed.reference, "the copy holds the profile");
  assert.equal(content.profili.phone, "+383 44 987 654", "the copy holds the corrected data");
  assert.match(prepared.sha256, /^[0-9a-f]{64}$/);
  await expect(
    post(admin, { action: "export_privacy_subject", adminRole: "privacy", requestId: correction.id }),
    409,
    "no copy from a correction request",
    { code: "wrong_request_type" },
  );

  // The audit names who acted and the record by its reference, and can follow one account.
  const byReference = await expect(
    get(admin, { scope: "audit", adminRole: "auditor", query: correction.reference }),
    200,
    "audit search by reference",
  );
  const staffEntry = byReference.entries.find((entry) => entry.action === "privacy.request_updated");
  assert.ok(staffEntry, "a privacy change is found by the request's reference");
  assert.equal(staffEntry.target_label, correction.reference);
  assert.equal(staffEntry.actor_kind, "staff");
  assert.equal(staffEntry.actor_email, "admin@demo.example.com", "the staff account is named");
  // Who asked about their data reaches only the privacy role: the log keeps the member's step without the account,
  // and following that account never lists it.
  const memberEntry = byReference.entries.find((entry) => entry.action === "privacy.request_created");
  assert.ok(memberEntry, "the member's request is in the log");
  assert.equal(memberEntry.actor_kind, "withheld");
  assert.equal(memberEntry.actor_email, null, "a member is not named by address");
  assert.equal(memberEntry.actor_name, null, "nor by name");
  assert.equal(memberEntry.actor_user_id, null, "nor by an account to follow");
  assert.ok(
    !JSON.stringify(byReference.entries).includes(requester["oai-authenticated-user-id"]),
    "the requester's account is nowhere in the entries",
  );
  const followed = await expect(
    get(admin, {
      scope: "audit",
      adminRole: "auditor",
      actor: requester["oai-authenticated-user-id"],
      query: correction.reference,
    }),
    200,
    "audit following the requester",
  );
  assert.equal(followed.entries.length, 0, "following the requester does not reveal the request");
  const mine = await expect(
    get(admin, { scope: "audit", adminRole: "auditor", actor: "me", query: correction.reference }),
    200,
    "audit of one account",
  );
  assert.ok(mine.entries.length > 0);
  assert.ok(
    mine.entries.every((entry) => entry.actor_user_id === "local-qa-owner"),
    "only the chosen account",
  );
  assert.ok(byReference.staff.some((item) => item.email === "admin@demo.example.com"));

  // Privacy requests follow the Centers of the assignment, and nobody handles a request of their own.
  const nationalAuditor = {
    "Content-Type": "application/json",
    "oai-authenticated-user-id": `admin-console-auditor-${run}`,
    "oai-authenticated-user-email": "auditor@demo.example.com",
  };
  const elsewhere = identity("prizren-requester");
  await expect(
    post(
      elsewhere,
      application({ centerId: "center-prizren", pointId: "point-prizren-qender", municipality: "Prizren" }),
    ),
    201,
    "a member of another Center applies",
  );
  const distant = await expect(
    post(elsewhere, { action: "create_privacy_request", requestType: "export" }),
    201,
    "a request from another Center",
  );
  for (const adminRole of ["privacy", "auditor"])
    assert.equal(
      (
        await expect(get(admin, { scope: "admin", adminRole }), 200, `${adminRole} queue of one Center`)
      ).privacyRequests.some((item) => item.id === distant.id),
      false,
      `the Prishtina ${adminRole} role does not see a Prizren request`,
    );
  await expect(
    post(admin, {
      action: "update_privacy_request",
      adminRole: "privacy",
      requestId: distant.id,
      status: "in_progress",
    }),
    404,
    "a request outside the Centers is not handled",
    { code: "not_found" },
  );
  assert.ok(
    (
      await expect(get(nationalAuditor, { scope: "admin", adminRole: "auditor" }), 200, "national queue")
    ).privacyRequests.some((item) => item.id === distant.id),
    "a national auditor sees every Center",
  );
  const centerTrail = await expect(
    get(admin, { scope: "audit", adminRole: "auditor", query: distant.reference }),
    200,
    "Center audit search",
  );
  assert.equal(centerTrail.scope, "centers");
  assert.equal(centerTrail.entries.length, 0, "the Prishtina auditor does not read Prizren entries");
  const nationalTrail = await expect(
    get(nationalAuditor, { scope: "audit", adminRole: "auditor", query: distant.reference }),
    200,
    "national audit search",
  );
  assert.equal(nationalTrail.scope, "all");
  assert.ok(nationalTrail.entries.some((entry) => entry.action === "privacy.request_created"));
  const ownRequest = await expect(
    post(admin, { action: "create_privacy_request", requestType: "export" }),
    201,
    "a staff account asks for its own data",
  );
  await expect(
    post(admin, {
      action: "update_privacy_request",
      adminRole: "privacy",
      requestId: ownRequest.id,
      status: "in_progress",
    }),
    403,
    "nobody handles their own request",
    { code: "own_request" },
  );
  await expect(
    post(admin, {
      action: "answer_privacy_request",
      adminRole: "privacy",
      requestId: ownRequest.id,
      kind: "note",
      body: "Shënim për kërkesën time.",
    }),
    403,
    "nor writes in it",
    { code: "own_request" },
  );

  // An answer to a request for information lands on the application, in front of the reviewer.
  const tag = run.replace(/\d/g, (digit) => "abcdefghij"[Number(digit)]);
  const surname = `Çela-${tag[0].toUpperCase()}${tag.slice(1)}`;
  const answering = identity("answering");
  const asked = await expect(
    post(answering, application({ firstName: "Ëndrra", lastName: surname })),
    201,
    "applicant with diacritics applies",
  );
  const coordinatorList = (query) =>
    get(admin, { scope: "admin", adminRole: "coordinator", limit: "100", ...query });
  const findIn = async (query, label) =>
    (await expect(coordinatorList(query), 200, label)).applications.find((row) => row.id === asked.id);
  for (const query of [`endrra ${tag}`, `ËNDRRA ${tag}`, `cela ${tag}`, tag, `Ëndrra Çela-${tag}`])
    assert.ok(await findIn({ query }, `name search ${query}`), `«${query}» finds the applicant`);
  const searched = await expect(coordinatorList({ query: `Çela ${tag}` }), 200, "search echo");
  assert.equal(searched.applicationPage.query, `Çela ${tag}`, "the search is echoed as typed");
  assert.equal(
    await findIn({ query: `ela ${tag}` }, "middle of a word"),
    undefined,
    "a word is matched from its start",
  );
  assert.ok(
    await findIn({ query: asked.reference.replace(/^APL-QA-/, "") }, "reference search"),
    "a reference still finds it",
  );

  const oldest = await expect(
    coordinatorList({ applicationOrder: "oldest", applicationStatus: "submitted" }),
    200,
    "oldest first",
  );
  assert.equal(oldest.applicationPage.order, "oldest");
  const times = oldest.applications.map((row) => row.submitted_at);
  assert.deepEqual(
    times,
    [...times].sort((left, right) => left - right),
    "the queue reads oldest first",
  );
  assert.ok(Array.isArray(oldest.pendingApplications), "the dashboard gets the oldest waiting work");
  const members = (await expect(coordinatorList({ memberOrder: "newest" }), 200, "members by joining"))
    .members;
  const joinDates = members.map((row) => row.joined_at);
  assert.deepEqual(
    joinDates,
    [...joinDates].sort((left, right) => right - left),
    "members are ordered by joining date",
  );

  const review = (status, reason, adminRole = "coordinator") =>
    post(admin, { action: "review_application", adminRole, applicationId: asked.id, status, reason });
  const answer = (details) => post(answering, { action: "answer_information_request", details });
  await expect(answer("Dokumenti u dërgua sot."), 409, "no answer before a request", { code: "not_waiting" });
  await expect(
    review("additional_information_requested", "Shkruaj adresën e plotë me numrin e hyrjes."),
    200,
    "information requested",
  );
  await expect(answer("shkurt"), 422, "an answer has a length", { field: "details" });
  const answerText = `Adresa e plotë: Rruga TEST 1, hyrja B. ${run}`;
  await expect(answer(answerText), 201, "the applicant answers", { status: "under_local_review" });
  await expect(answer(answerText), 200, "the same answer twice", { existing: true });
  await expect(answer("Një përgjigje tjetër e mjaftueshme."), 409, "nothing is waiting any more", {
    code: "not_waiting",
  });
  // A second request is answered on its own, even in the words of the first answer: only an answer given since
  // the latest request counts as already given.
  await expect(
    review("additional_information_requested", "Shkruaj edhe një herë adresën, me hyrjen."),
    200,
    "information requested a second time",
  );
  await expect(answer(answerText), 201, "the second request is answered in the same words", {
    status: "under_local_review",
  });
  await expect(answer(answerText), 200, "the second answer sent twice", { existing: true });
  const rounds = (
    await expect(
      get(admin, { scope: "application_history", adminRole: "coordinator", applicationId: asked.id }),
      200,
      "history after two rounds",
    )
  ).history;
  assert.equal(
    rounds.filter((step) => step.to_status === "additional_information_requested").length,
    2,
    "both requests are in the history",
  );
  assert.equal(
    rounds.filter((step) => step.is_answer && step.public_reason === answerText).length,
    2,
    "each request has its own answer",
  );
  const answered = await findIn({ query: asked.reference }, "answered row");
  assert.equal(answered.status, "under_local_review", "the application goes back to the reviewer");
  assert.ok(answered.answered_at > 0, "the list marks the answer");

  const historyAs = (adminRole) =>
    get(admin, { scope: "application_history", adminRole, applicationId: asked.id });
  const steps = (await expect(historyAs("coordinator"), 200, "history for the coordinator")).history;
  const reply = steps.find((step) => step.is_answer);
  assert.equal(reply.public_reason, answerText, "the coordinator reads the answer");
  assert.equal(reply.to_status, "under_local_review");
  assert.ok(
    steps.some((step) => step.to_status === "additional_information_requested" && step.by_me),
    "the request appears as this coordinator's step",
  );
  const audited2 = (await expect(historyAs("auditor"), 200, "history for the auditor")).history;
  assert.equal(
    audited2.find((step) => step.is_answer).public_reason,
    null,
    "the auditor does not read the answer",
  );
  await expect(historyAs("finance"), 403, "finance does not read application history");
  await expect(
    get(admin, { scope: "application_history", adminRole: "coordinator", applicationId: "app-missing" }),
    404,
    "an unknown application",
  );
  const member2 = await expect(get(answering, { scope: "member" }), 200, "applicant view");
  assert.ok(
    member2.notifications.some((item) => item.title === "Informatat u dërguan"),
    "the applicant is told the answer arrived",
  );
  assert.equal(
    (
      await expect(get(admin, { scope: "admin", adminRole: "privacy" }), 200, "privacy queue")
    ).privacyRequests.some((item) => item.requester_application === asked.reference),
    false,
    "nothing reaches the privacy queue",
  );

  // A member is found without diacritics, by first name and surname, and by any part of a compound surname.
  const joining = identity("joining");
  const joined = await expect(
    post(joining, application({ firstName: "Ëndrra", lastName: surname })),
    201,
    "second applicant applies",
  );
  await expect(
    post(admin, {
      action: "review_application",
      adminRole: "coordinator",
      applicationId: joined.id,
      status: "approved",
      reason: "Të dhënat e testimit janë të plota.",
    }),
    200,
    "second applicant approved",
  );
  for (const memberQuery of [`endrra ${tag}`, `CELA ${tag}`, tag, `Ëndrra Çela-${tag}`]) {
    const found = (
      await expect(
        get(admin, { scope: "admin", adminRole: "coordinator", memberQuery, memberLimit: "100" }),
        200,
        `member search ${memberQuery}`,
      )
    ).members;
    assert.ok(
      found.some((row) => row.application_reference === joined.reference),
      `«${memberQuery}» finds the member`,
    );
  }

  // A published event is cancelled with a reason that reaches everyone registered.
  const coordinatorPost = (body) => post(admin, { adminRole: "coordinator", ...body });
  const eventDraft = await expect(
    coordinatorPost({
      action: "create_event",
      title: `Takim prove për anulim ${run}`,
      description: "Ngjarje prove për anulimin me njoftim.",
      location: "Prishtinë",
      eventDate: Date.now() + 9 * 86_400_000,
      visibility: "public",
      targetUnitId: "center-prishtina",
      capacity: 20,
    }),
    201,
    "event draft",
  );
  await expect(coordinatorPost({ action: "publish_event", eventId: eventDraft.id }), 200, "event published");
  await expect(
    post(requester, { action: "rsvp", eventId: eventDraft.id, status: "going" }),
    200,
    "registered",
  );
  const listed = (await expect(coordinatorList({}), 200, "events with registrations")).adminEvents.find(
    (row) => row.id === eventDraft.id,
  );
  assert.equal(listed.going_count, 1, "the console counts who is registered");
  const cancel = (reason, adminRole = "coordinator") =>
    post(admin, { action: "cancel_event", adminRole, eventId: eventDraft.id, reason });
  await expect(cancel("Shtyhet."), 422, "a cancellation needs a reason", { field: "reason" });
  await expect(cancel("Salla nuk është e lirë atë ditë.", "finance"), 403, "finance does not cancel events");
  await expect(cancel("Salla nuk është e lirë atë ditë."), 200, "event cancelled", {
    status: "cancelled",
    notified: 1,
  });
  await expect(cancel("Salla nuk është e lirë atë ditë."), 200, "cancelled twice", { existing: true });
  const told = await expect(get(requester, { scope: "member" }), 200, "registrant view");
  assert.ok(
    told.notifications.some(
      (item) => item.title.startsWith("Ngjarja u anulua") && item.body === "Salla nuk është e lirë atë ditë.",
    ),
    "the registrant reads why",
  );
  assert.ok(!told.events.some((item) => item.id === eventDraft.id), "a cancelled event leaves the portal");
  // The registrant still finds the meeting among their own registrations for a week, with the reason.
  const stillListed = told.cancelledEvents.find((item) => item.id === eventDraft.id);
  assert.ok(stillListed, "the cancelled meeting stays with the registrant");
  assert.equal(stillListed.cancel_reason, "Salla nuk është e lirë atë ditë.");
  assert.equal(stillListed.rsvp_status, "going");
  // Someone who was not registered has nothing there.
  const bystander = await expect(get(joining, { scope: "member" }), 200, "non-registrant view");
  assert.ok(
    !bystander.cancelledEvents.some((item) => item.id === eventDraft.id),
    "a non-registrant is not shown the cancellation",
  );
  await expect(
    post(requester, { action: "rsvp", eventId: eventDraft.id, status: "going" }),
    404,
    "no registration for a cancelled event",
  );

  // Every version of a content item can be read back, with the one members see marked.
  const contentDraft = await expect(
    coordinatorPost({
      action: "create_content_draft",
      title: `Udhëzim prove ${run}`,
      language: "sq",
      surface: "member",
      targetUnitId: "center-prishtina",
      content: "Versioni i parë i udhëzimit prove.",
    }),
    201,
    "content draft",
  );
  await expect(
    coordinatorPost({ action: "publish_content", contentId: contentDraft.item.id, version: 1 }),
    200,
    "content published",
  );
  await expect(
    coordinatorPost({
      action: "create_content_version",
      contentId: contentDraft.item.id,
      title: `Udhëzim prove ${run}`,
      surface: "member",
      content: "Versioni i dytë, ende draft.",
    }),
    200,
    "second version",
  );
  const versions = (
    await expect(
      get(admin, { scope: "cms", adminRole: "auditor", contentId: contentDraft.item.id }),
      200,
      "content versions",
    )
  ).versions;
  assert.deepEqual(
    versions.map((item) => [item.version, item.status]),
    [
      [2, "draft"],
      [1, "published"],
    ],
    "the history shows the live version under the waiting draft",
  );
  await expect(
    get(admin, { scope: "cms", adminRole: "coordinator", contentId: "content-missing" }),
    404,
    "unknown content",
  );

  // The three finance files answer three questions, for the whole register or one month.
  const financeFile = (exportType, period) =>
    post(admin, {
      action: "generate_export",
      adminRole: "finance",
      exportType,
      ...(period ? { period } : {}),
    });
  const files = {};
  for (const type of ["accounting", "legal", "settlements"])
    files[type] = await expect(financeFile(type), 200, `${type} file`);
  assert.equal(new Set(Object.values(files).map((file) => file.sha256)).size, 3, "three different files");
  assert.equal(files.legal.content.split("\n")[0], "Muaji,Lloji,Kontribute,Shuma (EUR)");
  assert.match(
    files.legal.content.split("\n").at(-1),
    /^Gjithsej,,\d+,\d+\.\d{2}$/,
    "the summary closes with a total",
  );
  assert.match(files.settlements.content.split("\n")[0], /^Dita,Kontribute,/);
  assert.match(files.settlements.filename, /^pajtimi-ditor-qa-e-plote-\d{4}-\d{2}-\d{2}-/);
  await expect(financeFile("accounting", "2026-13"), 422, "an impossible month", { field: "period" });
  const month = new Date().toISOString().slice(0, 7);
  const monthly = await expect(financeFile("accounting", month), 200, "one month");
  assert.match(monthly.filename, new RegExp(`^kontabiliteti-qa-${month}-`));
  assert.ok(monthly.rowCount <= files.accounting.rowCount, "a month holds no more than the register");
  const register = await expect(
    get(admin, { scope: "finance", adminRole: "finance", limit: "2" }),
    200,
    "finance register page",
  );
  assert.ok(register.contributions.length <= 2);
  assert.equal(
    register.periodSummary.record_count,
    files.accounting.rowCount,
    "the totals cover the register",
  );
  if (register.hasMore) {
    const next = await expect(
      get(admin, { scope: "finance", adminRole: "finance", limit: "2", cursor: register.nextCursor }),
      200,
      "next finance page",
    );
    assert.ok(
      next.contributions.every((row) => !register.contributions.some((seen) => seen.id === row.id)),
      "a page never repeats a row",
    );
  }
  await expect(
    get(admin, { scope: "finance", adminRole: "coordinator" }),
    403,
    "the coordinator does not read finances",
  );
  await expect(
    get(admin, { scope: "finance", adminRole: "auditor", period: "nëntor" }),
    422,
    "a period is a month",
    {
      field: "period",
    },
  );

  // A refusal is reopened only by someone who did not refuse.
  await expect(review("declined", "Adresa nuk është brenda Qendrës së zgjedhur."), 200, "declined");
  await expect(
    review("under_local_review", "Rishqyrtim pas ankesës së aplikantit."),
    403,
    "the same person reopens",
    {
      code: "same_reviewer",
    },
  );
  const trail2 = await expect(
    get(admin, { scope: "audit", adminRole: "auditor", query: asked.reference }),
    200,
    "audit by application reference",
  );
  assert.ok(
    trail2.entries.some((entry) => entry.action === "application.information_provided"),
    "the answer is audited",
  );
  assert.ok(
    trail2.entries.some((entry) => entry.action === "application.reviewed"),
    "decisions are found by the application's reference",
  );

  // An idea is answered or closed with a reply that reaches its author, while the console never learns who that is.
  const ideaTitle = `Kënd leximi për fëmijët ${run}`;
  const idea = await expect(
    post(joining, {
      action: "submit_suggestion",
      title: ideaTitle,
      description: "Një cep me libra në zyrën e Qendrës për fëmijët e anëtarëve.",
    }),
    201,
    "idea sent",
  );
  const respond = (body, headers = admin) =>
    post(headers, { action: "respond_suggestion", adminRole: "coordinator", suggestionId: idea.id, ...body });
  await expect(respond({ outcome: "answered", reason: "Po." }), 422, "a reply needs words", {
    field: "reason",
  });
  await expect(
    respond({ outcome: "deleted", reason: "Ideja u pranua për vitin e ardhshëm." }),
    422,
    "outcome",
    {
      field: "outcome",
    },
  );
  await expect(
    respond({ outcome: "answered", reason: "Ideja u pranua për vitin e ardhshëm.", adminRole: "finance" }),
    403,
    "finance does not answer ideas",
  );
  await expect(
    respond({ outcome: "answered", reason: "Ideja u pranua për vitin e ardhshëm." }, joining),
    403,
    "a member does not answer ideas",
  );
  await expect(
    coordinatorPost({ action: "assign_suggestion", suggestionId: idea.id }),
    200,
    "idea assigned",
    { status: "assigned" },
  );
  const ideaReply = "Ideja u pranua; këndi hapet në pranverë dhe të njoftojmë kur të jetë gati.";
  await expect(respond({ outcome: "answered", reason: ideaReply }), 200, "idea answered", {
    status: "answered",
  });
  await expect(respond({ outcome: "answered", reason: ideaReply }), 200, "answered twice", {
    existing: true,
  });
  await expect(
    respond({ outcome: "closed", reason: "Mbyllet sepse u trajtua në një tjetër ide." }),
    409,
    "an answered idea keeps its answer",
    { code: "invalid_transition" },
  );
  const consoleIdea = (
    await expect(get(admin, { scope: "admin", adminRole: "coordinator" }), 200, "ideas in the console")
  ).suggestions.find((row) => row.id === idea.id);
  assert.equal(consoleIdea.status, "answered");
  assert.equal(consoleIdea.response_text, ideaReply, "the console shows what the member was told");
  assert.ok(!("user_id" in consoleIdea), "the console still does not learn the author");
  const author = await expect(get(joining, { scope: "member" }), 200, "author view");
  assert.ok(
    author.notifications.some(
      (item) =>
        item.notification_type === "Ide" &&
        item.title === `Ideja jote mori përgjigje: ${ideaTitle}` &&
        item.body === ideaReply &&
        item.target_type === "idea" &&
        item.target_id === idea.id,
    ),
    "the author reads the answer, and the notice opens the idea",
  );
  assert.equal(author.suggestions.find((row) => row.id === idea.id)?.response_text, ideaReply);
  const closing = await expect(
    post(joining, {
      action: "submit_suggestion",
      title: `Ide e përsëritur ${run}`,
      description: "E njëjta ide.",
    }),
    201,
    "second idea sent",
  );
  const closeReason = "E kemi tashmë në plan nga një propozim i mëparshëm, prandaj e mbyllim.";
  await expect(
    post(admin, {
      action: "respond_suggestion",
      adminRole: "coordinator",
      suggestionId: closing.id,
      outcome: "closed",
      reason: closeReason,
    }),
    200,
    "idea closed without assignment",
    { status: "closed" },
  );
  const closedFor = await expect(get(joining, { scope: "member" }), 200, "author view after closing");
  assert.ok(
    closedFor.notifications.some(
      (item) => item.title.startsWith("Ideja jote u mbyll") && item.body === closeReason,
    ),
    "the author reads why the idea was closed",
  );
  const ideaTrail = await expect(
    get(admin, { scope: "audit", adminRole: "auditor", query: ideaTitle }),
    200,
    "audit by idea title",
  );
  const answeredEntry = ideaTrail.entries.find((entry) => entry.action === "suggestion.answered");
  assert.ok(answeredEntry, "the answer is audited");
  assert.equal(answeredEntry.target_label, ideaTitle, "the entry names the idea");
  assert.equal(JSON.parse(answeredEntry.safe_metadata_json).reason, ideaReply);
  assert.equal(answeredEntry.actor_kind, "staff", "the coordinator who answered is named");
  // The console never learns who wrote an idea, the audit included.
  const submittedEntry = ideaTrail.entries.find((entry) => entry.action === "suggestion.submitted");
  assert.ok(submittedEntry, "the idea's submission is audited");
  assert.equal(submittedEntry.actor_kind, "withheld");
  assert.equal(submittedEntry.actor_name, null, "the author is not named");
  assert.equal(submittedEntry.actor_user_id, null, "the author's account is not given");

  // The poll builder shows the same voter count the poll freezes when it opens.
  const voting = await expect(
    get(admin, { scope: "voting", view: "admin", adminRole: "coordinator" }),
    200,
    "voting view",
  );
  assert.equal(voting.voters.national, null, "a role bound to a Center sees no national count");
  const expectedVoters = voting.voters.centers["center-prishtina"];
  assert.ok(Number.isInteger(expectedVoters) && expectedVoters > 0, "the Center has voters");
  const opened = await expect(
    coordinatorPost({
      action: "create_poll",
      title: `Votim prove për numrin e votuesve ${run}`,
      options: ["Po", "Jo"],
      ballotType: "identified",
      audience: "center",
      centerId: "center-prishtina",
      resultVisibility: "after_close",
      durationDays: 3,
    }),
    201,
    "poll opened",
  );
  assert.equal(opened.eligibilityCount, expectedVoters, "the preview and the frozen list agree");

  // A message and the audit entry about it are found by the message's title.
  const notice = `Njoftim prove për gjurmën ${run}`;
  await expect(
    coordinatorPost({
      action: "test_campaign",
      channel: "sms",
      language: "sq",
      title: notice,
      message: "Mesazh prove që nuk dërgohet jashtë portalit.",
      targetUnitId: "center-prishtina",
    }),
    201,
    "message test",
  );
  const noticeTrail = await expect(
    get(admin, { scope: "audit", adminRole: "auditor", query: notice }),
    200,
    "audit by message title",
  );
  assert.ok(
    noticeTrail.entries.some((entry) => entry.target_type === "campaign" && entry.target_label === notice),
    "the entry names the message",
  );

  return { adminConsole: true };
}
