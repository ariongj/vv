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
  const memberEntry = byReference.entries.find((entry) => entry.action === "privacy.request_created");
  assert.equal(memberEntry.actor_kind, "member");
  assert.equal(memberEntry.actor_email, null, "a member is not named by address");
  assert.equal(memberEntry.actor_name, "Provë Konsole");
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

  return { adminConsole: true };
}
