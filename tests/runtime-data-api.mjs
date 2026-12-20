// Regression checks for the data API, run against a real server by
// tests/runtime-smoke.mjs. Every check sends real requests; the checks at the
// end also read the throwaway database the audit runner created.
//
// The activation checks link a member of the seeded registry to an account,
// so they expect the fresh database that `pnpm run test:integration` starts
// with. The administrator is the Prishtina coordinator the runner configures.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";

const REFERENCE_CODE = "[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}";

export async function runDataApiChecks(base) {
  const api = `${base}/api/demo`;
  const run = randomUUID().replaceAll("-", "").slice(0, 10);
  const identity = (name) => ({
    "Content-Type": "application/json",
    "oai-authenticated-user-id": `data-api-${name}-${run}`,
    "oai-authenticated-user-email": `${name}-${run}@runtime.example.com`,
  });
  const admin = {
    "Content-Type": "application/json",
    "oai-authenticated-user-id": "local-qa-owner",
    "oai-authenticated-user-email": "admin@demo.example.com",
  };

  // Every answer of this API is JSON, whatever the status.
  async function send(method, headers, body, query) {
    const response = await fetch(query ? `${api}?${new URLSearchParams(query)}` : api, {
      method,
      headers,
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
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
    return { status: response.status, data, headers: response.headers };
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
  const tally = (results) => {
    const counts = {};
    for (const result of results) counts[result.status] = (counts[result.status] ?? 0) + 1;
    return counts;
  };
  const application = (overrides = {}) => ({
    action: "submit_application",
    termsAccepted: true,
    declarationAccepted: true,
    politicalDataConsent: true,
    codeAccepted: true,
    firstName: "Provë",
    lastName: "Rregullash",
    birthDate: "1990-01-01",
    municipality: "Prishtinë",
    centerId: "center-prishtina",
    pointId: "point-prishtina-dardani",
    address: "Rruga TEST 1",
    country: "Kosovë",
    phone: "+383 44 000 000",
    language: "Shqip",
    personalNumber: "",
    channels: ["email"],
    contribution: 0,
    cadence: "one_time",
    ...overrides,
  });
  const approve = (applicationId, reason = "Miratim për kontrollin e rregullave.") =>
    post(admin, {
      action: "review_application",
      actorRole: "coordinator",
      applicationId,
      status: "approved",
      reason,
    });
  async function activeMember(name) {
    const headers = identity(name);
    const submitted = await expect(post(headers, application()), 201, `${name} applies`);
    await expect(approve(submitted.id), 200, `${name} approved`);
    return { headers, application: submitted };
  }
  const yearsAgo = (years, days = 0) => {
    const date = new Date(Date.now() - days * 86_400_000);
    date.setUTCFullYear(date.getUTCFullYear() - years);
    return date.toISOString().slice(0, 10);
  };

  // Failures of the request itself are answered as JSON with a fitting status.
  const visitor = identity("visitor");
  for (const method of ["PUT", "PATCH", "DELETE"]) {
    const refused = await send(method, visitor, {});
    assert.equal(refused.status, 405, method);
    assert.equal(refused.data.code, "method_not_allowed");
    assert.equal(refused.headers.get("allow"), "GET, POST");
  }
  // The address /api itself, with or without the closing slash, is an unknown
  // API address: the JSON 404 with the API's headers, never the HTML page.
  for (const [method, path] of [
    ["GET", "/api"],
    ["GET", "/api/"],
    ["POST", "/api"],
    ["DELETE", "/api/"],
  ]) {
    const response = await fetch(`${base}${path}`, { method });
    const text = await response.text();
    assert.equal(response.status, 404, `${method} ${path}`);
    assert.match(response.headers.get("content-type") || "", /application\/json/, `${method} ${path}`);
    assert.deepEqual(
      JSON.parse(text),
      { error: "Kjo adresë nuk ekziston në API-në e platformës.", code: "not_found" },
      `${method} ${path}`,
    );
    assert.equal(response.headers.get("cache-control"), "no-store", `${method} ${path}`);
    assert.match(response.headers.get("content-security-policy") || "", /^default-src 'none'/, path);
    assert.equal(response.headers.get("cross-origin-resource-policy"), "same-origin", path);
  }
  await expect(
    send("POST", { ...visitor, "Content-Type": "text/plain" }, JSON.stringify({ action: "rsvp" })),
    415,
    "body that is not declared as JSON",
    { code: "unsupported_media_type" },
  );
  await expect(send("POST", visitor, "{not json"), 400, "malformed JSON", { code: "invalid_json" });
  for (const body of ["[]", "null", '"text"', "{}", '{"action":7}'])
    await expect(send("POST", visitor, body), 400, `body ${body}`, { code: "invalid_action" });
  await expect(
    post(visitor, { action: "submit_suggestion", title: "x".repeat(70 * 1024) }),
    413,
    "oversized body",
    { code: "payload_too_large" },
  );
  await expect(post({ "Content-Type": "application/json" }, { action: "rsvp" }), 401, "no session");
  for (const scope of ["member", "admin", "cms", "audit", "voting", "activation", "session"])
    await expect(get({}, { scope }), 401, `scope ${scope} without a session`);
  await expect(get(visitor, { scope: "everything" }), 400, "unknown scope");
  // The session read names the signed-in account and nothing else.
  const signedIn = await expect(get(visitor, { scope: "session" }), 200, "session read");
  assert.deepEqual(Object.keys(signedIn).sort(), ["demo", "email", "userId"]);
  assert.equal(signedIn.email, visitor["oai-authenticated-user-email"]);
  // Names that exist on every JavaScript object are not actions.
  for (const action of [
    "constructor",
    "__proto__",
    "toString",
    "hasOwnProperty",
    "valueOf",
    "no_such_action",
  ])
    for (const headers of [visitor, admin])
      await expect(post(headers, { action, adminRole: "coordinator" }), 400, `action ${action}`);

  // The application is validated on the server, field by field.
  const applicant = identity("applicant");
  for (const birthDate of [
    yearsAgo(0),
    yearsAgo(0, 1),
    yearsAgo(5),
    yearsAgo(15),
    yearsAgo(121),
    "1990-13-01",
  ])
    await expect(post(applicant, application({ birthDate })), 422, `birth date ${birthDate}`, {
      field: "birthDate",
    });
  await expect(post(applicant, application({ birthDate: yearsAgo(15) })), 422, "under the minimum age", {
    error: /16 vjeç/,
  });
  for (const [contribution, cadence] of [
    [167, "monthly"],
    [2000, "monthly"],
    [2001, "one_time"],
    [-5, "one_time"],
    [1.5, "one_time"],
    ["shumë", "one_time"],
  ])
    await expect(
      post(applicant, application({ contribution, cadence })),
      422,
      `pledge ${contribution} ${cadence}`,
      { field: "contribution" },
    );
  await expect(post(applicant, application({ cadence: "weekly" })), 422, "unknown cadence", {
    field: "cadence",
  });
  for (const phone of ["telefoni im", "12", "+383 44 000 000 000 000 000", "044/123-45x"])
    await expect(post(applicant, application({ phone })), 422, `phone ${phone}`, { field: "phone" });
  for (const channels of [["sms"], ["phone"], ["email", "sms"]])
    await expect(post(applicant, application({ phone: "", channels })), 422, `${channels} without a number`, {
      field: "phone",
    });
  await expect(post(applicant, application({ channels: ["fax"] })), 422, "unknown channel", {
    field: "channels",
  });
  const identifierMessages = new Set();
  for (const personalNumber of ["ABC-12345", "TEST-AB CD", "TEST-AB", `TEST-${"A".repeat(30)}`]) {
    const refused = await expect(
      post(applicant, application({ personalNumber })),
      422,
      `identifier ${personalNumber}`,
      { field: "personalNumber" },
    );
    identifierMessages.add(refused.error);
  }
  assert.equal(identifierMessages.size, 4, "each identifier problem has its own message");
  for (const [field, value] of [
    ["firstName", { name: "x" }],
    ["firstName", ""],
    ["lastName", "x".repeat(200)],
    ["municipality", "Atlantidë"],
    ["address", "x".repeat(400)],
    ["language", "Klingon"],
    // Choices from a list accept only the list.
    ["country", "Planeti Mars"],
    ["country", "kosovë"],
  ])
    await expect(post(applicant, application({ [field]: value })), 422, `${field} ${JSON.stringify(value)}`, {
      field,
    });
  await expect(
    post(applicant, application({ accountEmail: "dikush-tjeter@runtime.example.com" })),
    409,
    "form filled in for another account",
    { code: "account_mismatch" },
  );
  assert.equal(
    (await expect(get(applicant, { scope: "member" }), 200, "nothing stored by refused attempts")).account,
    null,
  );
  // Sent together, a duplicate application becomes one record.
  const submissions = await Promise.all(
    Array.from({ length: 6 }, () => post(applicant, application({ personalNumber: "VV-QA-PROVE1" }))),
  );
  assert.deepEqual(tally(submissions), { 200: 5, 201: 1 }, "one application from parallel submissions");
  assert.equal(new Set(submissions.map((result) => result.data.reference)).size, 1);
  const submitted = submissions.find((result) => result.status === 201).data;
  // An application reference begins with APL-QA-, so it cannot be taken for a member number (VV-QA-…).
  assert.match(submitted.reference, new RegExp(`^APL-QA-${REFERENCE_CODE}$`), "short readable reference");
  await expect(post(applicant, application()), 200, "repeated application", {
    existing: true,
    reference: submitted.reference,
  });

  // Activation is only for members who have no account yet.
  const activation = (memberNumber, email) => ({ action: "activate_membership", memberNumber, email });
  const registry = ["VV-QA-02481", "arta.berisha@demo.example.com"];
  await expect(post(applicant, activation(...registry)), 409, "applicant cannot activate", {
    code: "application_in_review",
  });
  const member = await activeMember("member");
  await expect(post(member.headers, activation(...registry)), 409, "active member cannot activate", {
    code: "already_member",
  });
  const claimant = identity("claimant");
  await expect(post(claimant, activation("12345", registry[1])), 422, "malformed number", {
    field: "memberNumber",
  });
  // An application reference typed where the member number belongs is named as one, in either spelling.
  for (const reference of ["APL-QA-AB12-CD34", "vv-qa-ab12-cd34"]) {
    const mistaken = await expect(
      post(claimant, activation(reference, registry[1])),
      422,
      `application reference ${reference}`,
      { field: "memberNumber" },
    );
    assert.match(mistaken.error, /referencë aplikimi, jo numër anëtari/);
  }
  await expect(post(claimant, activation(registry[0], "jo-email")), 422, "malformed email", {
    field: "email",
  });
  const unknownNumber = await expect(
    post(claimant, activation("VV-QA-99999", registry[1])),
    404,
    "unknown number",
    { code: "registry_mismatch" },
  );
  const wrongEmail = await expect(
    post(claimant, activation(registry[0], "tjeter@demo.example.com")),
    404,
    "wrong email",
    { code: "registry_mismatch" },
  );
  assert.equal(unknownNumber.error, wrongEmail.error, "the registry cannot be probed");
  await expect(
    post(claimant, activation("VV-QA-00914", "lira.dervishi@demo.example.com")),
    409,
    "suspended registry member",
    { code: "member_suspended" },
  );
  // Several accounts claiming one number together: one claim, the rest are told why.
  const rivals = Array.from({ length: 5 }, (_, index) => identity(`rival${index}`));
  const claims = await Promise.all(
    [claimant, ...rivals].map((headers) => post(headers, activation(...registry))),
  );
  assert.deepEqual(tally(claims), { 201: 1, 409: 5 }, "one claim per member number");
  for (const claim of claims.filter((result) => result.status === 409))
    assert.equal(claim.data.code, "claim_pending");
  const winnerIndex = claims.findIndex((result) => result.status === 201);
  const winner = [claimant, ...rivals][winnerIndex];
  const claim = claims[winnerIndex].data;
  assert.match(claim.reference, new RegExp(`^ACT-QA-${REFERENCE_CODE}$`));
  await expect(post(winner, activation(...registry)), 200, "same claim again", {
    existing: true,
    reference: claim.reference,
  });
  await expect(
    post(winner, activation(` ${registry[0].replace("VV-QA-", "vv-demo-")} `, registry[1].toUpperCase())),
    200,
    "same claim written with the retired prefix, other letter case and stray spaces",
    { existing: true, reference: claim.reference },
  );
  await expect(
    post(winner, activation("VV-QA-01730", "besnik.rexha@demo.example.com")),
    409,
    "second number for one account",
    { code: "activation_pending" },
  );
  // While a person checks the claim, the claimant's own portal reads it: there is nothing else to apply for.
  const claimed = await expect(get(winner, { scope: "member" }), 200, "claimant reads the claim");
  assert.equal(claimed.account, null);
  assert.equal(claimed.activation?.status, "human_review");
  assert.equal(claimed.activation?.reference_number, claim.reference);
  assert.equal(claimed.activation?.review_reason, null);
  assert.equal(
    (await expect(get(identity("no-claim"), { scope: "member" }), 200, "an account without a claim"))
      .activation,
    null,
  );
  // Contact details reach the coordinator, who acts on claims and applications, and never the auditor.
  const contacts = async (adminRole) => {
    const view = await expect(get(admin, { scope: "admin", adminRole }), 200, `${adminRole} admin read`);
    const request = view.activationRequests?.find((row) => row.id === claim.id);
    const filed = view.applications?.find((row) => row.reference_number === submitted.reference);
    return { request, filed };
  };
  const coordinatorView = await contacts("coordinator");
  assert.equal(coordinatorView.request?.claim_email, registry[1]);
  assert.equal(coordinatorView.filed?.phone, "+383 44 000 000");
  const auditorView = await contacts("auditor");
  assert.ok(auditorView.request && auditorView.filed, "the auditor sees the same records");
  assert.equal(auditorView.request.claim_email, null, "no claim email for the auditor");
  assert.equal(auditorView.filed.phone, null, "no phone number for the auditor");
  const verify = () =>
    post(admin, {
      action: "review_activation",
      actorRole: "coordinator",
      requestId: claim.id,
      status: "verified",
      reason: "Verifikim për kontrollin e rregullave.",
    });
  const verdicts = await Promise.all([verify(), verify(), verify()]);
  assert.ok(
    verdicts.every((result) => result.status === 200 || result.status === 409),
    `repeated decisions never fail: ${JSON.stringify(verdicts.map((result) => result.data))}`,
  );
  assert.equal(verdicts.filter((result) => result.status === 200 && !result.data.existing).length, 1);
  // A decision that was taken is not overturned, and not acknowledged, by asking for the opposite one.
  await expect(
    post(admin, {
      action: "review_activation",
      actorRole: "coordinator",
      requestId: claim.id,
      status: "rejected",
      reason: "Refuzim i vonuar pas verifikimit.",
    }),
    409,
    "opposite decision on a decided request",
    { code: "already_decided" },
  );
  const linkedState = await expect(get(winner, { scope: "member" }), 200, "claimant is linked", {
    hasActiveMembership: true,
  });
  // The municipality of a registry member is their Center's, spelled as the organisation spells it.
  assert.equal(linkedState.account.assigned_center_id, "center-prishtina");
  assert.equal(linkedState.account.municipality, "Prishtinë");
  const latecomer = identity("latecomer");
  await expect(post(latecomer, activation(...registry)), 409, "number already linked", {
    code: "member_already_linked",
  });
  // A refused claim shows on the claimant's portal with the reason written for them.
  const refusedClaimant = identity("refused-claimant");
  const refusedClaim = await expect(
    post(refusedClaimant, activation("VV-QA-01730", "besnik.rexha@demo.example.com")),
    201,
    "claim to refuse",
  );
  const refusal = "Të dhënat nuk përputhen me regjistrin e testimit.";
  await expect(
    post(admin, {
      action: "review_activation",
      actorRole: "coordinator",
      requestId: refusedClaim.id,
      status: "rejected",
      reason: refusal,
    }),
    200,
    "claim refused",
  );
  const refusedState = await expect(get(refusedClaimant, { scope: "member" }), 200, "refused claimant read");
  assert.equal(refusedState.hasActiveMembership, false);
  assert.equal(refusedState.activation?.status, "rejected");
  assert.equal(refusedState.activation?.reference_number, refusedClaim.reference);
  assert.equal(refusedState.activation?.review_reason, refusal);
  // Guessing is limited per account.
  const guesser = identity("guesser");
  const guesses = [];
  for (let attempt = 0; attempt < 12; attempt += 1)
    guesses.push(await post(guesser, activation(`VV-QA-7${String(attempt).padStart(4, "0")}`, registry[1])));
  assert.deepEqual(tally(guesses), { 404: 10, 429: 2 }, "activation attempts are limited");
  assert.equal(guesses.at(-1).data.code, "too_many_attempts");
  // The wait is what is left of the hour that began with the first guess, in the header and in words.
  const activationWait = Number(guesses.at(-1).headers.get("retry-after"));
  assert.ok(activationWait > 3000 && activationWait <= 3600, `retry-after ${activationWait}`);
  assert.equal(guesses.at(-1).data.retryAfterSeconds, activationWait);
  assert.match(
    guesses.at(-1).data.error,
    new RegExp(`provo përsëri pas rreth ${Math.ceil(activationWait / 60)} minutash\\.$`, "i"),
  );

  // Administrative actions and read scopes need a role the server assigned.
  const adminActions = [
    "review_application",
    "review_activation",
    "create_poll",
    "release_poll_results",
    "create_content_draft",
    "create_content_version",
    "publish_content",
    "unpublish_content",
    "create_event",
    "edit_event",
    "publish_event",
    "close_poll",
    "test_campaign",
    "assign_suggestion",
    "respond_suggestion",
    "create_population_plan",
    "update_privacy_request",
    "generate_export",
  ];
  for (const action of adminActions)
    for (const adminRole of ["coordinator", "finance", "privacy", "auditor", undefined])
      await expect(post(member.headers, { action, adminRole }), 403, `member ${action} as ${adminRole}`);
  // Capacity planning is national: the Prishtina coordinator may not plan it,
  // a coordinator of every Center may.
  await expect(
    post(admin, {
      action: "create_population_plan",
      actorRole: "coordinator",
      targetRows: 400000,
      batchSize: 5000,
      sourceLabel: "Plan kombëtar nga koordinatori lokal",
    }),
    403,
    "national import plan by a Center coordinator",
    { code: "national_role_required" },
  );
  await expect(
    post(
      {
        "Content-Type": "application/json",
        "oai-authenticated-user-id": `data-api-national-planner-${run}`,
        "oai-authenticated-user-email": "national@demo.example.com",
      },
      {
        action: "create_population_plan",
        actorRole: "coordinator",
        targetRows: 400000,
        batchSize: 5000,
        sourceLabel: "Plan kombëtar",
      },
    ),
    201,
    "national import plan by a national coordinator",
  );
  // The plan takes numbers as numbers and its name as text, nothing coerced.
  for (const [field, value] of [
    ["sourceLabel", { nested: true }],
    ["sourceLabel", "x".repeat(101)],
    ["targetRows", "400000"],
    ["targetRows", 4000.5],
    ["batchSize", "5000"],
    ["batchSize", 3000],
  ])
    await expect(
      post(
        {
          "Content-Type": "application/json",
          "oai-authenticated-user-id": `data-api-national-planner-${run}`,
          "oai-authenticated-user-email": "national@demo.example.com",
        },
        {
          action: "create_population_plan",
          actorRole: "coordinator",
          targetRows: 400000,
          batchSize: 5000,
          sourceLabel: "Plan kombëtar",
          [field]: value,
        },
      ),
      422,
      `plan ${field} ${JSON.stringify(value).slice(0, 20)}`,
      { field },
    );
  for (const [action, adminRole] of [
    ["generate_export", "coordinator"],
    ["update_privacy_request", "coordinator"],
    ["release_poll_results", "coordinator"],
    ["review_application", "finance"],
    ["create_poll", "auditor"],
    ["publish_content", "privacy"],
    ["create_event", undefined],
    ["create_event", "owner"],
  ])
    await expect(post(admin, { action, adminRole }), 403, `${action} with role ${adminRole}`);
  for (const query of [
    { scope: "admin", adminRole: "coordinator" },
    { scope: "admin", adminRole: "auditor" },
    { scope: "cms", adminRole: "coordinator" },
    { scope: "audit", adminRole: "auditor" },
    { scope: "voting", view: "admin", adminRole: "coordinator" },
  ])
    await expect(get(member.headers, query), 403, `member read ${JSON.stringify(query)}`);
  await expect(get(admin, { scope: "admin" }), 403, "admin read without naming a role");
  await expect(get(admin, { scope: "admin", adminRole: "owner" }), 403, "admin read with unknown role");

  // A coordinator of one Center cannot act on another Center.
  const prizrenApplicant = identity("prizren");
  const prizrenApplication = await expect(
    post(
      prizrenApplicant,
      application({ municipality: "Prizren", centerId: "center-prizren", pointId: "point-prizren-qender" }),
    ),
    201,
    "application in another Center",
  );
  const crossCenter = await approve(prizrenApplication.id);
  assert.ok([403, 404].includes(crossCenter.status), `review across Centers: ${crossCenter.status}`);
  const scoped = await expect(
    get(admin, { scope: "admin", adminRole: "coordinator", query: prizrenApplication.reference }),
    200,
    "search for a record of another Center",
  );
  assert.equal(scoped.applications.length, 0);
  const pollRequest = {
    action: "create_poll",
    actorRole: "coordinator",
    title: `A duhet kjo provë? ${run}`,
    options: ["Po", "Jo"],
    ballotType: "secret",
    audience: "center",
    resultVisibility: "after_audit",
    durationDays: 3,
  };
  await expect(post(admin, { ...pollRequest, centerId: "center-prizren" }), 403, "poll for another Center", {
    field: "centerId",
  });
  await expect(
    post(admin, { ...pollRequest, audience: "all_active" }),
    403,
    "national poll by a Center role",
  );
  for (const centerId of ["center-nowhere", "point-prishtina-dardani", "national", 7, ["center-prizren"]])
    await expect(post(admin, { ...pollRequest, centerId }), 422, `poll for ${centerId}`, {
      field: "centerId",
    });
  // A role that covers every Center has no Center of its own, so a Center
  // poll must name one; the Center it names is the one the poll belongs to.
  const staff = (name) => ({
    "Content-Type": "application/json",
    "oai-authenticated-user-id": `data-api-${name}-coordinator`,
    "oai-authenticated-user-email": `${name}@demo.example.com`,
  });
  const national = staff("national");
  const prizren = staff("prizren");
  await expect(post(national, pollRequest), 422, "Center poll without a Center by a role that covers all", {
    field: "centerId",
    code: "center_required",
  });
  // The Center the request names is the one whose members are frozen as the
  // electorate. (The refusal of a secret ballot below five voters is proven
  // in tests/data-api-rules.test.mjs: every seeded Center has more.)
  const namedCenter = await expect(
    post(national, { ...pollRequest, centerId: "center-prizren" }),
    201,
    "secret ballot for a named Center",
    { centerId: "center-prizren", audience: "center" },
  );
  assert.ok(Number(namedCenter.eligibilityCount) >= 5, JSON.stringify(namedCenter));
  assert.ok(Number(namedCenter.eligibilityFrozenAt) > 0);
  // The coordinator of a second Center acts inside it and nowhere else.
  await expect(
    post(prizren, { ...pollRequest, ballotType: "identified" }),
    201,
    "poll by the coordinator of another Center, in their own Center",
    { centerId: "center-prizren" },
  );
  await expect(
    post(prizren, { ...pollRequest, centerId: "center-prishtina" }),
    403,
    "poll outside the second coordinator's Center",
    { field: "centerId" },
  );
  await expect(
    post(prizren, { ...pollRequest, audience: "all_active" }),
    403,
    "national poll by the second Center's role",
  );
  await expect(
    post(prizren, {
      action: "review_application",
      actorRole: "coordinator",
      applicationId: prizrenApplication.id,
      status: "approved",
      reason: "Miratim nga koordinatori i Qendrës së vet.",
    }),
    200,
    "the second coordinator decides inside their own Center",
  );
  // Closing early ends voting at once, needs a reason and stays inside the role's Centers.
  const early = await expect(
    post(admin, { ...pollRequest, ballotType: "identified", title: `Mbyllje e hershme ${run}` }),
    201,
    "poll to close early",
  );
  // Each voter on a poll's frozen list is told in the portal, and the notice names the poll it opens. Nobody else
  // is told: not a member of another Centre, nor one approved after the poll opened.
  const noticesOf = async (headers, label) =>
    (await expect(get(headers, { scope: "member" }), 200, label)).notifications;
  const pollNotices = (notices, pollId) =>
    notices.filter((item) => item.target_type === "poll" && item.target_id === pollId);
  const voterNotices = await noticesOf(member.headers, "a voter's notices after a new poll");
  assert.deepEqual(
    pollNotices(voterNotices, early.id).map((item) => [item.notification_type, item.title, item.read_at]),
    [["Votim", `Votim i ri: Mbyllje e hershme ${run}`, null]],
  );
  assert.match(
    pollNotices(voterNotices, early.id)[0].body,
    /^Ke të drejtë vote\. Votimi mbyllet më \d{1,2} \S+ \d{4}, \d{2}:\d{2}\.$/,
    "a named ballot is not called secret, and the notice holds no choice",
  );
  assert.equal(pollNotices(voterNotices, namedCenter.id).length, 0, "a poll of another Centre");
  const prizrenNotices = await noticesOf(prizrenApplicant, "a member of another Centre");
  assert.equal(pollNotices(prizrenNotices, early.id).length, 0, "a member of another Centre is not told");
  assert.equal(
    pollNotices(prizrenNotices, namedCenter.id).length,
    0,
    "a member approved after the poll opened is not told",
  );
  const closeEarly = (headers, reason = "Pyetja u zëvendësua nga një konsultim i ri.") =>
    post(headers, { action: "close_poll", actorRole: "coordinator", pollId: early.id, reason });
  await expect(closeEarly(admin, "shkurt"), 422, "early close without a real reason", { field: "reason" });
  await expect(closeEarly(prizren), 404, "early close by the coordinator of another Center", {
    code: "not_found",
  });
  await expect(closeEarly(admin), 200, "close early");
  await expect(closeEarly(admin), 200, "close again", { existing: true });
  const earlyPaper = await expect(
    get(member.headers, { scope: "voting" }),
    200,
    "ballot paper after closing",
  );
  assert.equal(earlyPaper.polls.find((entry) => entry.id === early.id)?.status, "closed");
  const earlyOption = earlyPaper.pollOptions.find((option) => option.poll_id === early.id);
  const lateBallot = await post(member.headers, {
    action: "vote",
    pollId: early.id,
    optionId: earlyOption.id,
  });
  assert.equal(lateBallot.status, 409, "no ballot after an early close");
  assert.equal(lateBallot.data.error, "Votimi nuk është i hapur.");
  const future = Date.now() + 3 * 86_400_000;
  await expect(
    post(admin, {
      action: "create_event",
      actorRole: "coordinator",
      title: "Jashtë fushës",
      visibility: "public",
      eventDate: future,
      targetUnitId: "center-prizren",
    }),
    403,
    "event for another Center",
  );
  await expect(
    post(admin, {
      action: "test_campaign",
      actorRole: "coordinator",
      channel: "inapp",
      title: "Jashtë fushës",
      message: "Njoftim që nuk duhet të dërgohet.",
      targetUnitId: "center-prizren",
    }),
    403,
    "notification for another Center",
  );
  // Nobody decides on their own record.
  const ownApplication = await post(admin, application({ firstName: "Vetë", lastName: "Shqyrtues" }));
  assert.ok([200, 201].includes(ownApplication.status));
  await expect(approve(ownApplication.data.id), 403, "own application", { code: "own_record" });

  // Review decisions: one outcome however often and however fast they arrive.
  const reviewed = identity("reviewed");
  const reviewedApplication = await expect(post(reviewed, application()), 201, "application for review");
  const decisions = await Promise.all(Array.from({ length: 6 }, () => approve(reviewedApplication.id)));
  assert.ok(
    decisions.every((result) => [200, 409].includes(result.status)),
    JSON.stringify(tally(decisions)),
  );
  assert.equal(decisions.filter((result) => result.status === 200 && !result.data.existing).length, 1);
  const reviewedState = await expect(get(reviewed, { scope: "member" }), 200, "reviewed member state");
  assert.equal(
    pollNotices(reviewedState.notifications, early.id).length,
    0,
    "a member approved after the poll opened is not told about it",
  );
  assert.equal(
    reviewedState.applicationHistory.filter((entry) => entry.to_status === "approved").length,
    1,
    "one history entry for one decision",
  );
  // One notice for one decision; its title names the decision and its body is the reviewer's reason.
  assert.deepEqual(
    reviewedState.notifications
      .filter((item) => item.body === "Miratim për kontrollin e rregullave.")
      .map((item) => item.title),
    ["Aplikimi yt u aprovua"],
  );
  await expect(
    post(admin, {
      action: "review_application",
      actorRole: "coordinator",
      applicationId: reviewedApplication.id,
      status: "submitted",
      reason: "Kthim i palejuar në fillim.",
    }),
    422,
    "status outside the workflow",
  );
  await expect(
    post(admin, {
      action: "review_application",
      actorRole: "coordinator",
      applicationId: reviewedApplication.id,
      status: "suspended",
      reason: "x",
    }),
    422,
    "decision without a real reason",
    { field: "reason" },
  );

  // Places at an event are never given out twice.
  const capacityEvent = await expect(
    post(admin, {
      action: "create_event",
      actorRole: "coordinator",
      title: `Ngjarje me dy vende ${run}`,
      visibility: "public",
      capacity: 2,
      eventDate: future,
      targetUnitId: "center-prishtina",
    }),
    201,
    "event with two places",
  );
  // A draft is edited in place with the same checks as a new one; a published event is not.
  const edit = (extra) =>
    post(admin, {
      action: "edit_event",
      actorRole: "coordinator",
      eventId: capacityEvent.id,
      title: `Ngjarje me dy vende ${run}`,
      visibility: "public",
      capacity: 2,
      eventDate: future,
      targetUnitId: "center-prishtina",
      location: "Salla e Qendrës",
      ...extra,
    });
  await expect(edit({ capacity: 0 }), 422, "edit with no places", { field: "capacity" });
  await expect(edit({ targetUnitId: "center-prizren" }), 403, "edit into another Center", {
    field: "targetUnitId",
  });
  const shownEvent = async () =>
    (await expect(get(admin, { scope: "admin", adminRole: "coordinator" }), 200, "events")).adminEvents.find(
      (event) => event.id === capacityEvent.id,
    );
  const openedAt = (await shownEvent()).updated_at;
  await expect(edit({ updatedAt: "dje" }), 422, "edit with a version that is not a time", {
    field: "updatedAt",
  });
  await expect(edit({ updatedAt: openedAt }), 200, "edit the draft", { status: "draft" });
  // A second form opened on the old version may neither overwrite nor publish the change unseen.
  await expect(edit({ updatedAt: openedAt, location: "Salla e vjetër" }), 409, "edit an outdated draft", {
    code: "event_changed",
  });
  await expect(
    post(admin, {
      action: "publish_event",
      actorRole: "coordinator",
      eventId: capacityEvent.id,
      updatedAt: openedAt,
    }),
    409,
    "publish an outdated draft",
    { code: "event_changed" },
  );
  const editedEvent = await shownEvent();
  assert.equal(editedEvent.location, "Salla e Qendrës");
  assert.equal(editedEvent.status, "draft", "a refused publication leaves the draft as it was");
  const rsvp = (headers, status = "going") =>
    post(headers, { action: "rsvp", eventId: capacityEvent.id, status });
  await expect(rsvp(member.headers), 404, "draft event is not open for registration");
  // The calendar file of an event follows the rule of the registration: never for a draft, and never a sign that
  // an event the account may not see exists.
  const calendarFile = async (headers, eventId) => {
    const response = await fetch(`${base}/api/event-calendar?${new URLSearchParams({ id: eventId })}`, {
      headers,
    });
    return { status: response.status, headers: response.headers, text: await response.text() };
  };
  const calendarRefused = async (headers, eventId, label) => {
    const answer = await calendarFile(headers, eventId);
    assert.equal(answer.status, 404, `${label}: ${answer.text}`);
    assert.deepEqual(
      JSON.parse(answer.text),
      { error: "Ngjarja nuk u gjet ose nuk është e hapur për ty." },
      label,
    );
  };
  await calendarRefused(member.headers, capacityEvent.id, "calendar file of a draft");
  await expect(
    post(admin, {
      action: "publish_event",
      actorRole: "coordinator",
      eventId: capacityEvent.id,
      updatedAt: editedEvent.updated_at,
    }),
    200,
    "publish",
  );
  await expect(
    post(admin, { action: "publish_event", actorRole: "coordinator", eventId: capacityEvent.id }),
    200,
    "publish again",
    { existing: true },
  );
  await expect(edit({ title: "Titull i ri pas publikimit" }), 409, "edit after publication", {
    code: "event_published",
  });
  const guests = [member.headers, reviewed, applicant, winner, identity("guest")];
  // The last guest has no record in this Center and may not register for its event.
  const answers = await Promise.all(guests.map((headers) => rsvp(headers)));
  assert.equal(answers.at(-1).status, 403, "event of a Center the account does not belong to");
  const seated = answers.slice(0, 4);
  assert.ok(
    seated.every((result) => result.status === 200),
    JSON.stringify(seated.map((result) => result.data)),
  );
  assert.equal(seated.filter((result) => result.data.status === "going").length, 2, "two places, two guests");
  assert.equal(seated.filter((result) => result.data.status === "waitlist").length, 2);
  const waiting = guests.filter((_, index) => seated[index]?.data.status === "waitlist");
  const going = guests.filter((_, index) => seated[index]?.data.status === "going");
  await expect(rsvp(waiting[0]), 200, "asking again keeps the place in the queue", {
    status: "waitlist",
    existing: true,
  });
  await expect(rsvp(going[0], "cancelled"), 200, "cancel", { status: "cancelled" });
  await expect(rsvp(going[0], "cancelled"), 200, "cancel again", { existing: true });
  const promoted = [];
  for (const headers of waiting) {
    const state = await expect(get(headers, { scope: "member" }), 200, "waiting guest state");
    const row = state.rsvps.find((item) => item.event_id === capacityEvent.id);
    if (row.status === "going") {
      promoted.push(headers);
      assert.ok(
        state.notifications.some((item) => item.body.includes(`Ngjarje me dy vende ${run}`)),
        "the promoted guest is told",
      );
    }
  }
  assert.equal(promoted.length, 1, "exactly one waiting guest takes the free place");
  // The promotion is a write of its own: the log's last word for that guest is "going".
  const eventLog = await expect(
    get(admin, { scope: "audit", adminRole: "auditor", query: capacityEvent.id }),
    200,
    "audit of the event registrations",
  );
  const registrations = eventLog.entries.filter((entry) => entry.action === "event.rsvp_changed");
  const statusOf = (entry) => JSON.parse(entry.safe_metadata_json).status;
  assert.equal(
    registrations.filter((entry) => statusOf(entry) === "cancelled").length,
    1,
    "one cancellation",
  );
  const promotion = registrations.filter(
    (entry) => JSON.parse(entry.safe_metadata_json).fromWaitlist === true,
  );
  assert.equal(promotion.length, 1, "one promotion entry");
  assert.equal(statusOf(promotion[0]), "going");
  const promotedState = await expect(get(promoted[0], { scope: "member" }), 200, "promoted guest");
  const promotedEntries = registrations.filter((entry) => entry.actor_user_id === promotion[0].actor_user_id);
  assert.equal(statusOf(promotedEntries[0]), "going", "newest entry for the promoted guest says going");
  assert.ok(
    promotedEntries.some((entry) => statusOf(entry) === "waitlist"),
    "the waiting entry stays below it",
  );
  assert.ok(
    promotedState.rsvps.some((item) => item.event_id === capacityEvent.id && item.status === "going"),
  );
  // The notice of the freed place names the event, so it opens that event.
  assert.deepEqual(
    promotedState.notifications
      .filter(
        (item) =>
          item.title === "U lirua një vend për ty" && item.body.includes(`Ngjarje me dy vende ${run}`),
      )
      .map((item) => [item.target_type, item.target_id]),
    [["event", capacityEvent.id]],
  );
  // A member's read says how many places are held before registering: a count, never who holds them.
  const placesRead = await expect(get(member.headers, { scope: "member" }), 200, "member events with places");
  const counted = placesRead.events.find((event) => event.id === capacityEvent.id);
  assert.equal(counted.going_count, 2, "both places are held after the promotion");
  assert.equal(typeof counted.published_at, "number", "the time of publication marks new events");
  assert.deepEqual(
    Object.keys(counted).sort(),
    [
      "capacity",
      "description",
      "event_date",
      "going_count",
      "id",
      "location",
      "published_at",
      "target_unit_id",
      "title",
      "visibility",
    ],
    "an event carries no account, only the count",
  );
  for (const headers of guests)
    assert.doesNotMatch(JSON.stringify(placesRead.events), new RegExp(headers["oai-authenticated-user-id"]));
  // The member adds their Centre's published event to their own calendar: the event only, never a person.
  const added = await calendarFile(member.headers, capacityEvent.id);
  assert.equal(added.status, 200, added.text);
  assert.match(added.headers.get("content-type") || "", /^text\/calendar/);
  // The route says private, no-store; the proxy owns the header of every API answer and keeps it no-store.
  assert.match(added.headers.get("cache-control") || "", /\bno-store\b/);
  assert.match(
    added.headers.get("content-disposition") || "",
    /^attachment; filename="ngjarja-[\w-]+\.ics"$/,
  );
  assert.match(added.text, /\r\nBEGIN:VEVENT\r\n/);
  // The title carries the concept mark, as in the public calendar file.
  assert.ok(
    added.text.replace(/\r\n /g, "").includes(`\r\nSUMMARY:Ngjarje me dy vende ${run} (koncept QA)\r\n`),
  );
  assert.match(added.text, /\r\nTRIGGER:-P1D\r\n/);
  assert.doesNotMatch(added.text, /ATTENDEE|ORGANIZER|MAILTO/i);
  assert.doesNotMatch(added.text, /@(?!anetari\.invalid)/, "no e-mail address");
  for (const headers of guests) assert.ok(!added.text.includes(headers["oai-authenticated-user-email"]));
  const signedOut = await calendarFile({}, capacityEvent.id);
  assert.equal(signedOut.status, 401, signedOut.text);
  assert.equal(JSON.parse(signedOut.text).error, "Kyçu për të shtuar ngjarjen në kalendar.");
  await calendarRefused(
    identity("stranger"),
    capacityEvent.id,
    "calendar file for an account outside the Centre",
  );
  await calendarRefused(member.headers, `event-unknown-${run}`, "calendar file of an unknown event");
  // Events of another Centre are left out before the limit of fifty: fifty sooner ones there neither show nor
  // push this Centre's event off the member's list. They are written in the throwaway database when it can be.
  if (process.env.VV_DATA_PATH && existsSync(process.env.VV_DATA_PATH)) {
    const { DatabaseSync } = await import("node:sqlite");
    const elsewhere = Array.from({ length: 50 }, (_, position) => `elsewhere-${position}-${run}`);
    const membersOnly = Array.from({ length: 50 }, (_, position) => `elsewhere-national-${position}-${run}`);
    // The linked account once applied in another Centre and was declined; its unit is now the linked member's.
    const oldApplication = `elsewhere-application-${run}`;
    const writer = new DatabaseSync(process.env.VV_DATA_PATH);
    try {
      writer.exec("PRAGMA busy_timeout = 5000");
      writer
        .prepare(
          `INSERT INTO demo_membership_applications (id, reference_number, status, assigned_center_id, assigned_point_id, safe_demo_payload, submitted_at, created_at, updated_at)
           VALUES (?, ?, 'declined', 'center-prizren', 'point-prizren-qender', '{}', ?, ?, ?)`,
        )
        .run(oldApplication, `APL-QA-${run}`, Date.now(), Date.now(), Date.now());
      writer
        .prepare(
          `INSERT INTO demo_application_profiles (application_id, auth_user_id, first_name, last_name, birth_date, municipality, address, country, phone, preferred_language, created_at, updated_at)
           VALUES (?, ?, 'Provë', 'Rregullash', '1990-01-01', 'Prizren', 'Rruga TEST 1', 'Kosovë', '+383 44 000 000', 'Shqip', ?, ?)`,
        )
        .run(oldApplication, winner["oai-authenticated-user-id"], Date.now(), Date.now());
      const insert = writer.prepare(
        `INSERT INTO demo_admin_events (id, title, event_date, visibility, capacity, description, location, target_unit_id, status, created_at, updated_at)
         VALUES (?, ?, ?, 'public', 10, '', 'Prizren', 'center-prizren', 'published', ?, ?)`,
      );
      for (const id of elsewhere)
        insert.run(id, `Ngjarje e një Qendre tjetër ${run}`, Date.now() + 3_600_000, Date.now(), Date.now());
      writer
        .prepare(
          `INSERT INTO demo_admin_events (id, title, event_date, visibility, capacity, description, location, target_unit_id, status, created_at, updated_at)
           VALUES (?, ?, ?, 'members', 10, '', 'Prizren', 'center-prizren', 'published', ?, ?)`,
        )
        .run(
          `elsewhere-members-${run}`,
          `Takim anëtarësh i një Qendre tjetër ${run}`,
          Date.now() + 3_600_000,
          Date.now(),
          Date.now(),
        );
    } finally {
      writer.close();
    }
    try {
      const listed = await expect(get(member.headers, { scope: "member" }), 200, "member events past others");
      assert.ok(
        listed.events.some((event) => event.id === capacityEvent.id),
        "the member's own Centre event stays on the list",
      );
      assert.ok(
        !listed.events.some((event) => elsewhere.includes(event.id)),
        "another Centre's events are not listed",
      );
      await calendarRefused(
        member.headers,
        `elsewhere-members-${run}`,
        "calendar file of another Centre's members-only event",
      );
      // A linked member's unit is the linked member's: the Centre of an old, declined application takes no place.
      const linkedList = await expect(
        get(winner, { scope: "member" }),
        200,
        "linked member events past others",
      );
      assert.ok(
        linkedList.events.some((event) => event.id === capacityEvent.id),
        "the linked member's own Centre event stays on the list",
      );
      assert.ok(
        !linkedList.events.some((event) => elsewhere.includes(event.id)),
        "the old application's Centre is not the linked member's",
      );
      // Fifty sooner members-only events for the whole country: an applicant is not shown them, and they do not
      // push the applicant's own Centre's public event off the list.
      const nationalWriter = new DatabaseSync(process.env.VV_DATA_PATH);
      try {
        nationalWriter.exec("PRAGMA busy_timeout = 5000");
        const insertNational = nationalWriter.prepare(
          `INSERT INTO demo_admin_events (id, title, event_date, visibility, capacity, description, location, target_unit_id, status, created_at, updated_at)
           VALUES (?, ?, ?, 'members', 10, '', 'Prishtinë', 'national', 'published', ?, ?)`,
        );
        for (const id of membersOnly)
          insertNational.run(
            id,
            `Takim vetëm për anëtarë ${run}`,
            Date.now() + 3_600_000,
            Date.now(),
            Date.now(),
          );
      } finally {
        nationalWriter.close();
      }
      const applicantList = await expect(
        get(applicant, { scope: "member" }),
        200,
        "applicant events past others",
      );
      assert.equal(applicantList.hasActiveMembership, false);
      assert.ok(
        applicantList.events.some((event) => event.id === capacityEvent.id),
        "the applicant's own Centre public event stays on the list",
      );
      assert.ok(
        !applicantList.events.some((event) => event.visibility !== "public"),
        "an applicant is shown no members-only event",
      );
    } finally {
      const cleaner = new DatabaseSync(process.env.VV_DATA_PATH);
      try {
        cleaner.exec("PRAGMA busy_timeout = 5000");
        cleaner.prepare("DELETE FROM demo_admin_events WHERE id LIKE ?").run(`elsewhere-%-${run}`);
        cleaner.prepare("DELETE FROM demo_application_profiles WHERE application_id = ?").run(oldApplication);
        cleaner.prepare("DELETE FROM demo_membership_applications WHERE id = ?").run(oldApplication);
      } finally {
        cleaner.close();
      }
    }
  }
  await expect(rsvp(identity("stranger")), 403, "stranger to the Center");
  await expect(
    post(member.headers, { action: "rsvp", eventId: { $ne: "" }, status: "going" }),
    422,
    "event id",
  );
  await expect(rsvp(member.headers, "maybe"), 422, "unknown RSVP status", { field: "status" });

  // A cancelled meeting stays with the people registered or waiting for it, with the organiser's reason; their
  // calendar file now marks it cancelled. Nobody else learns of it.
  const cancelReason = `Salla e Qendrës është e zënë atë ditë ${run}.`;
  await expect(
    post(admin, {
      action: "cancel_event",
      adminRole: "coordinator",
      eventId: capacityEvent.id,
      reason: cancelReason,
    }),
    200,
    "cancel the event with two places",
    { status: "cancelled" },
  );
  for (const [headers, status] of [
    [going[1], "going"],
    [promoted[0], "going"],
    ...waiting.filter((headers) => headers !== promoted[0]).map((headers) => [headers, "waitlist"]),
  ]) {
    const state = await expect(get(headers, { scope: "member" }), 200, "registrant after the cancellation");
    assert.ok(
      !state.events.some((event) => event.id === capacityEvent.id),
      "the cancelled event leaves the list",
    );
    const kept = state.cancelledEvents.find((event) => event.id === capacityEvent.id);
    assert.ok(kept, "the registrant still finds the cancelled meeting");
    assert.deepEqual(
      state.notifications
        .filter((item) => item.body === cancelReason)
        .map((item) => [item.target_type, item.target_id]),
      [["event", capacityEvent.id]],
      "the notice of the cancellation opens the cancelled meeting",
    );
    assert.equal(kept.cancel_reason, cancelReason);
    assert.equal(kept.rsvp_status, status);
    const cancelledFile = await calendarFile(headers, capacityEvent.id);
    assert.equal(cancelledFile.status, 200, cancelledFile.text);
    assert.match(cancelledFile.text, /\r\nSTATUS:CANCELLED\r\n/);
    assert.match(cancelledFile.text, /\r\nSEQUENCE:1\r\n/);
    assert.doesNotMatch(cancelledFile.text, /VALARM/);
  }
  // The guest who cancelled their own place, and an account that never registered, are told nothing.
  const formerGuest = await expect(
    get(going[0], { scope: "member" }),
    200,
    "former guest after the cancellation",
  );
  assert.ok(!formerGuest.cancelledEvents.some((event) => event.id === capacityEvent.id));
  await calendarRefused(going[0], capacityEvent.id, "calendar file after the own registration was cancelled");
  await calendarRefused(
    identity("guest"),
    capacityEvent.id,
    "calendar file of a cancelled event for a non-registrant",
  );

  // An event that started an hour ago is still listed, so a member running late finds the place, but nobody can
  // register any more. Sixty days back, the member's own past meetings are listed apart. The dates are moved in the
  // throwaway database when it can be written.
  if (process.env.VV_DATA_PATH && existsSync(process.env.VV_DATA_PATH)) {
    const startedEvent = await expect(
      post(admin, {
        action: "create_event",
        actorRole: "coordinator",
        title: `Takim që ka nisur ${run}`,
        visibility: "public",
        capacity: 10,
        eventDate: future,
        targetUnitId: "center-prishtina",
      }),
      201,
      "event that will have started",
    );
    await expect(
      post(admin, { action: "publish_event", actorRole: "coordinator", eventId: startedEvent.id }),
      200,
      "publish the event that will have started",
    );
    await expect(
      post(member.headers, { action: "rsvp", eventId: startedEvent.id, status: "going" }),
      200,
      "register before the start",
    );
    const moveTo = async (eventDate) => {
      const { DatabaseSync } = await import("node:sqlite");
      const writer = new DatabaseSync(process.env.VV_DATA_PATH);
      try {
        writer.exec("PRAGMA busy_timeout = 5000");
        writer
          .prepare("UPDATE demo_admin_events SET event_date = ? WHERE id = ?")
          .run(eventDate, startedEvent.id);
      } finally {
        writer.close();
      }
    };
    await moveTo(Date.now() - 3_600_000);
    const underWay = await expect(
      get(member.headers, { scope: "member" }),
      200,
      "member read while under way",
    );
    assert.ok(
      underWay.events.some((event) => event.id === startedEvent.id),
      "an event under way stays listed",
    );
    assert.ok(!underWay.pastEvents.some((event) => event.id === startedEvent.id));
    for (const status of ["going", "cancelled"])
      await expect(
        post(member.headers, { action: "rsvp", eventId: startedEvent.id, status }),
        409,
        `rsvp ${status} after the start`,
      );
    assert.equal(
      (await calendarFile(member.headers, startedEvent.id)).status,
      200,
      "its file is still given",
    );
    await moveTo(Date.now() - 2 * 86_400_000);
    const later = await expect(get(member.headers, { scope: "member" }), 200, "member read two days later");
    assert.ok(!later.events.some((event) => event.id === startedEvent.id), "a past meeting leaves the list");
    const attended = later.pastEvents.find((event) => event.id === startedEvent.id);
    assert.ok(attended, "the member's past meeting is listed apart");
    assert.deepEqual(
      Object.keys(attended).sort(),
      ["capacity", "description", "event_date", "id", "location", "target_unit_id", "title", "visibility"],
      "a past meeting carries the event only",
    );
    const stranger = await expect(get(identity("guest"), { scope: "member" }), 200, "another account's read");
    assert.ok(!stranger.pastEvents.some((event) => event.id === startedEvent.id), "only the member's own");
  }

  // The yearly ceiling holds when contributions arrive together.
  const contributor = await activeMember("contributor");
  const contributions = await Promise.all(
    Array.from({ length: 12 }, () =>
      post(contributor.headers, { action: "simulate_contribution", amount: 300, cadence: "one_time" }),
    ),
  );
  assert.deepEqual(tally(contributions), { 201: 6, 409: 6 }, "six times 300 € fit under 2.000 €");
  const refusedContribution = contributions.find((result) => result.status === 409).data;
  assert.equal(refusedContribution.code, "annual_ceiling");
  assert.equal(refusedContribution.field, "amount");
  assert.equal(
    (await expect(get(contributor.headers, { scope: "member" }), 200, "total")).annualContributionTotalCents,
    180_000,
  );
  for (const amount of [0, 0.5, 2000.01, "10,555", "abc", null, [5]])
    await expect(
      post(contributor.headers, { action: "simulate_contribution", amount }),
      422,
      `amount ${JSON.stringify(amount)}`,
      { field: "amount" },
    );
  // The portal applies the wizard's rule: a monthly amount is paid twelve
  // times a year, so it may not pass 166 € and counts twelve times.
  const monthly = identity("monthly");
  await expect(
    post(monthly, { action: "simulate_contribution", amount: 167, cadence: "monthly" }),
    422,
    "monthly amount above the monthly maximum",
    { field: "amount", code: "monthly_limit", error: /166 € në muaj/ },
  );
  await expect(
    post(monthly, { action: "simulate_contribution", amount: 166, cadence: "monthly" }),
    201,
    "largest monthly amount",
  );
  await expect(
    post(monthly, { action: "simulate_contribution", amount: 9, cadence: "one_time" }),
    409,
    "more than what twelve monthly payments leave",
    { code: "annual_ceiling", remainingCents: 800, error: /mund të shtosh edhe 8 €\.$/ },
  );
  // Twelve payments of the smallest amount (1 €) no longer fit, so the refusal
  // does not offer a monthly amount below it.
  await expect(
    post(monthly, { action: "simulate_contribution", amount: 1, cadence: "monthly" }),
    409,
    "a monthly amount once twelve payments no longer fit",
    { code: "annual_ceiling", remainingCents: 800, error: /8 €, por vetëm si kontribut i njëhershëm\.$/ },
  );
  assert.equal(
    (await expect(get(monthly, { scope: "member" }), 200, "monthly total")).annualContributionTotalCents,
    199_200,
  );
  // The pledge of an application counts against the same ceiling.
  const pledger = identity("pledger");
  await expect(
    post(pledger, application({ contribution: 2000, cadence: "one_time" })),
    201,
    "application with the largest pledge",
  );
  const afterPledge = await expect(
    post(pledger, { action: "simulate_contribution", amount: 1, cadence: "one_time" }),
    409,
    "contribution beyond the pledge",
    { code: "annual_ceiling", remainingCents: 0 },
  );
  // Amounts are written as Albanian readers write them, thousands grouped.
  assert.match(afterPledge.error, /kontributi prej 2\.000 € i premtuar në aplikim/);
  const pledgerState = await expect(get(pledger, { scope: "member" }), 200, "pledge total");
  assert.equal(pledgerState.annualContributionTotalCents, 200_000);
  assert.equal(pledgerState.annualPledgeCents, 200_000);
  // In the other order the same ceiling holds: what was contributed in the
  // portal this year leaves only the rest for the pledge of the application.
  const earlyContributor = identity("early-contributor");
  await expect(
    post(earlyContributor, { action: "simulate_contribution", amount: 1500, cadence: "one_time" }),
    201,
    "portal contribution before applying",
  );
  for (const [contribution, cadence, largest] of [
    [600, "one_time", /më së shumti 500 €\.$/],
    [50, "monthly", /më së shumti 41 € në muaj\.$/],
  ])
    await expect(
      post(earlyContributor, application({ contribution, cadence })),
      422,
      `pledge of ${contribution} ${cadence} beyond what the portal left`,
      { field: "contribution", code: "annual_ceiling", remainingCents: 50_000, error: largest },
    );
  await expect(
    post(earlyContributor, application({ contribution: 500, cadence: "one_time" })),
    201,
    "pledge of what the portal left",
  );
  assert.equal(
    (await expect(get(earlyContributor, { scope: "member" }), 200, "contributor total"))
      .annualContributionTotalCents,
    200_000,
  );
  // An application and a portal contribution sent at the same moment share the ceiling: whichever is written
  // first leaves the other no room, and nothing of a refused application stays behind to block a new one.
  const together = identity("together");
  const [pledgedTogether, contributedTogether] = await Promise.all([
    post(together, application({ contribution: 2000, cadence: "one_time" })),
    post(together, { action: "simulate_contribution", amount: 2000, cadence: "one_time" }),
  ]);
  const pair = `${pledgedTogether.status} ${contributedTogether.status}`;
  assert.ok(["201 409", "422 201"].includes(pair), `exactly one of the two fits: ${pair}`);
  const togetherState = await expect(get(together, { scope: "member" }), 200, "total of the pair");
  assert.equal(togetherState.annualContributionTotalCents, 200_000);
  if (pledgedTogether.status === 422) {
    assert.equal(pledgedTogether.data.code, "annual_ceiling");
    assert.equal(togetherState.annualPledgeCents, 0);
    await expect(post(together, application()), 201, "an application without a pledge after the refused one");
  }
  // Reopening a refused application counts its pledge again, held to what the contributions of its year left.
  // Only someone other than the refusing reviewer may reopen, so the refusal is handed to another reviewer in
  // the throwaway database when it can be.
  if (process.env.VV_DATA_PATH && existsSync(process.env.VV_DATA_PATH)) {
    const { DatabaseSync } = await import("node:sqlite");
    const reconsider = async (name, pledge, cadence, contributed, expectedCents, keptEuro) => {
      const headers = identity(name);
      const filed = await expect(
        post(headers, application({ contribution: pledge, cadence })),
        201,
        `${name}: application with a pledge`,
      );
      const decide = (status, reason) =>
        post(admin, {
          action: "review_application",
          actorRole: "coordinator",
          applicationId: filed.id,
          status,
          reason,
        });
      await expect(decide("declined", "Refuzim për kontrollin e kufirit."), 200, `${name}: declined`);
      await expect(
        post(headers, { action: "simulate_contribution", amount: contributed, cadence: "one_time" }),
        201,
        `${name}: contribution while the application stands declined`,
      );
      const database = new DatabaseSync(process.env.VV_DATA_PATH);
      try {
        database.exec("PRAGMA busy_timeout = 5000");
        database
          .prepare(
            "UPDATE demo_application_status_history SET actor_user_id = ? WHERE application_id = ? AND to_status = 'declined'",
          )
          .run(`another-reviewer-${run}`, filed.id);
      } finally {
        database.close();
      }
      await expect(decide("under_local_review", "Rishqyrtim pas ankesës."), 200, `${name}: reopened`);
      const state = await expect(get(headers, { scope: "member" }), 200, `${name}: after reopening`);
      assert.equal(state.annualPledgeCents, expectedCents, `${name}: pledge held to what was left`);
      assert.ok(state.annualContributionTotalCents <= 200_000, `${name}: within the ceiling`);
      const reader = new DatabaseSync(process.env.VV_DATA_PATH, { readOnly: true });
      try {
        const kept = reader
          .prepare(
            "SELECT json_extract(safe_demo_payload, '$.pledgeBeforeReconsideration') AS euro FROM demo_membership_applications WHERE id = ?",
          )
          .get(filed.id);
        assert.equal(kept.euro, keptEuro, `${name}: the first pledge is kept beside the lowered one`);
      } finally {
        reader.close();
      }
    };
    await reconsider("reopened", 2000, "one_time", 1500, 50_000, 2000);
    await reconsider("reopened-monthly", 150, "monthly", 1000, 99_600, 150);
    await reconsider("reopened-within", 500, "one_time", 1000, 50_000, null);
  }
  const txReference = contributions.find((result) => result.status === 201).data.reference;
  assert.match(txReference, new RegExp(`^QA-TX-${REFERENCE_CODE}$`));

  // Polls: one ballot per voter, results stay closed while the poll is open.
  await expect(post(admin, { ...pollRequest, options: ["Po"] }), 422, "one option");
  await expect(post(admin, { ...pollRequest, options: ["Po", "po "] }), 422, "same option twice", {
    field: "options",
  });
  await expect(
    post(admin, { ...pollRequest, options: Array.from({ length: 9 }, (_, index) => `Alternativa ${index}`) }),
    422,
    "more options than a ballot holds",
    { field: "options" },
  );
  await expect(post(admin, { ...pollRequest, durationDays: 400 }), 422, "duration", {
    field: "durationDays",
  });
  await expect(post(admin, { ...pollRequest, ballotType: "public" }), 422, "ballot type", {
    field: "ballotType",
  });
  const poll = await expect(post(admin, pollRequest), 201, "poll", { centerId: "center-prishtina" });
  const secretNotices = pollNotices(await noticesOf(member.headers, "notice of a secret poll"), poll.id);
  assert.equal(secretNotices.length, 1, "one notice per voter");
  assert.match(secretNotices[0].body, / Vota është e fshehtë\.$/);
  assert.equal(
    pollNotices(await noticesOf(applicant, "an applicant's notices"), poll.id).length,
    0,
    "an applicant is not a voter and is not told",
  );
  const ballotPaper = await expect(get(member.headers, { scope: "voting" }), 200, "ballot paper");
  const options = ballotPaper.pollOptions.filter((option) => option.poll_id === poll.id);
  assert.equal(options.length, 2);
  const foreignOption = ballotPaper.pollOptions.find((option) => option.poll_id !== poll.id);
  if (foreignOption)
    await expect(
      post(member.headers, { action: "vote", pollId: poll.id, optionId: foreignOption.id }),
      422,
      "option of another poll",
    );
  await expect(
    post(identity("outsider"), { action: "vote", pollId: poll.id, optionId: options[0].id }),
    403,
    "account outside the frozen list",
  );
  await expect(
    post(applicant, { action: "vote", pollId: poll.id, optionId: options[0].id }),
    403,
    "applicant is not a voter",
  );
  const ballots = await Promise.all(
    Array.from({ length: 8 }, (_, index) =>
      post(member.headers, { action: "vote", pollId: poll.id, optionId: options[index % 2].id }),
    ),
  );
  assert.deepEqual(tally(ballots), { 201: 1, 409: 7 }, "one ballot from parallel attempts");
  const receipt = ballots.find((result) => result.status === 201).data.receipt;
  assert.match(receipt, new RegExp(`^VOTA-${REFERENCE_CODE}-[2-9A-HJKMNP-Z]{4}$`));
  for (const [headers, query] of [
    [member.headers, { scope: "voting" }],
    [admin, { scope: "voting", view: "admin", adminRole: "coordinator" }],
    [admin, { scope: "voting", view: "admin", adminRole: "auditor" }],
  ]) {
    const view = await expect(get(headers, query), 200, "voting view while open");
    assert.ok(
      !view.pollVotes.some((row) => row.poll_id === poll.id),
      "no counts are shown while the poll is open",
    );
    assert.doesNotMatch(JSON.stringify(view), /voter_user_id|ballot_receipt_hash|BALLOT-PROOF/);
  }
  const release = (adminRole) => post(admin, { action: "release_poll_results", adminRole, pollId: poll.id });
  await expect(release("auditor"), 409, "release by the account that opened the poll", {
    code: "own_record",
  });
  // The builder offers results held for an audit only while another auditor exists.
  const builderView = await expect(
    get(admin, { scope: "voting", view: "admin", adminRole: "coordinator" }),
    200,
    "result rules for the builder",
  );
  assert.deepEqual(builderView.resultRules, { afterClose: true, afterAudit: true });
  await expect(
    post(admin, { action: "release_poll_results", adminRole: "auditor", pollId: "poll-that-does-not-exist" }),
    404,
    "release of an unknown poll",
  );

  // A closed secret ballot with a single ballot shows that one ballot was
  // cast, never which option it chose. Closing needs time to pass, so the
  // check moves the closing time back in the throwaway database when it can.
  if (process.env.VV_DATA_PATH && existsSync(process.env.VV_DATA_PATH)) {
    const small = await expect(
      post(admin, { ...pollRequest, resultVisibility: "after_close", title: `Pak vota ${run}` }),
      201,
      "secret poll for a small tally",
    );
    const smallPaper = await expect(get(member.headers, { scope: "voting" }), 200, "small ballot paper");
    const smallOption = smallPaper.pollOptions.find((option) => option.poll_id === small.id);
    await expect(
      post(member.headers, { action: "vote", pollId: small.id, optionId: smallOption.id }),
      201,
      "one ballot",
    );
    const { DatabaseSync } = await import("node:sqlite");
    const writer = new DatabaseSync(process.env.VV_DATA_PATH);
    try {
      writer.exec("PRAGMA busy_timeout = 5000");
      writer.prepare("UPDATE demo_polls SET closes_at = ? WHERE id = ?").run(Date.now() - 1000, small.id);
    } finally {
      writer.close();
    }
    // Once closed, an auditor other than the poll's author releases its results.
    const closer = new DatabaseSync(process.env.VV_DATA_PATH);
    try {
      closer.exec("PRAGMA busy_timeout = 5000");
      closer.prepare("UPDATE demo_polls SET closes_at = ? WHERE id = ?").run(Date.now() - 1000, poll.id);
    } finally {
      closer.close();
    }
    const secondAuditor = {
      "Content-Type": "application/json",
      "oai-authenticated-user-id": `data-api-auditor-${run}`,
      "oai-authenticated-user-email": "auditor@demo.example.com",
    };
    await expect(release("auditor"), 409, "release of a closed poll by its author", { code: "own_record" });
    await expect(
      post(secondAuditor, { action: "release_poll_results", adminRole: "auditor", pollId: poll.id }),
      200,
      "release by a second auditor",
    );
    const releasedPaper = await expect(get(member.headers, { scope: "voting" }), 200, "released results");
    assert.equal(releasedPaper.polls.find((entry) => entry.id === poll.id)?.results_available, 1);
    for (const [headers, query] of [
      [member.headers, { scope: "voting" }],
      [admin, { scope: "voting", view: "admin", adminRole: "coordinator" }],
      [admin, { scope: "voting", view: "admin", adminRole: "auditor" }],
    ]) {
      const view = await expect(get(headers, query), 200, "closed small secret ballot");
      const row = view.polls.find((entry) => entry.id === small.id);
      assert.equal(row.results_withheld, 1, `${JSON.stringify(query)}: the tally is held back`);
      assert.equal(row.ballots_cast, 1);
      assert.ok(!view.pollVotes.some((vote) => vote.poll_id === small.id), "no count by option");
    }
  }

  // Content: versions never collide and exactly the reviewed version is published.
  const draft = await expect(
    post(admin, {
      action: "create_content_draft",
      actorRole: "coordinator",
      title: `Njoftim prove ${run}`,
      content: "Përmbajtje prove për kontrollin e versioneve.",
      language: "sq",
      surface: "member",
      targetUnitId: "center-prishtina",
    }),
    201,
    "draft",
  );
  for (const [field, value] of [
    ["language", "de"],
    ["surface", "homepage"],
    ["content", "x".repeat(4001)],
    ["title", "x".repeat(161)],
    ["title", ["lista"]],
  ])
    await expect(
      post(admin, {
        action: "create_content_draft",
        actorRole: "coordinator",
        title: "Titull",
        content: "Përmbajtje e mjaftueshme.",
        [field]: value,
      }),
      422,
      `draft ${field}`,
      { field },
    );
  const version = (extra) =>
    post(admin, {
      action: "create_content_version",
      actorRole: "coordinator",
      contentId: draft.item.id,
      content: `Version i ruajtur në ${Date.now()} ${randomUUID()}`,
      ...extra,
    });
  const versions = await Promise.all(Array.from({ length: 5 }, () => version()));
  const stored = versions.filter((result) => result.status === 200).map((result) => result.data.version);
  assert.ok(
    versions.every((result) => [200, 409].includes(result.status)),
    JSON.stringify(tally(versions)),
  );
  assert.equal(new Set(stored).size, stored.length, "no version is given out twice");
  const latest = Math.max(...stored);
  await expect(version({ baseVersion: 1 }), 409, "edit written against an old version", {
    code: "version_conflict",
  });
  const publish = (extra) =>
    post(admin, { action: "publish_content", actorRole: "coordinator", contentId: draft.item.id, ...extra });
  await expect(publish({ version: 1 }), 409, "publishing a version that is no longer current", {
    code: "version_conflict",
  });
  const publications = await Promise.all([publish(), publish(), publish()]);
  assert.ok(publications.every((result) => result.status === 200));
  assert.equal(publications.filter((result) => !result.data.existing).length, 1, "published once");
  assert.ok(publications.every((result) => result.data.version === latest));
  const afterPublish = await expect(
    get(admin, { scope: "audit", adminRole: "auditor", query: draft.item.id }),
    200,
    "audit of the content",
  );
  assert.equal(
    afterPublish.entries.filter((entry) => entry.action === "cms.content_published").length,
    1,
    "one log entry for one publication",
  );
  // Withdrawing takes the published text out of members' sight, needs a reason and can be undone by publishing.
  const memberSees = async () =>
    (await expect(get(member.headers, { scope: "member" }), 200, "member content")).content.some(
      (item) => item.id === draft.item.id,
    );
  assert.ok(await memberSees(), "published content reaches the member");
  const withdraw = (reason = "Teksti përmban një datë të gabuar.") =>
    post(admin, { action: "unpublish_content", actorRole: "coordinator", contentId: draft.item.id, reason });
  await expect(withdraw("shkurt"), 422, "withdrawal without a real reason", { field: "reason" });
  const listedItem = async () =>
    (
      await expect(get(admin, { scope: "cms", adminRole: "coordinator" }), 200, "content list")
    ).contentItems.find((item) => item.id === draft.item.id);
  assert.equal(
    (await listedItem()).live_version,
    (await listedItem()).version,
    "the console sees what is live",
  );
  await expect(withdraw(), 200, "withdraw", { status: "withdrawn" });
  assert.equal(await memberSees(), false, "withdrawn content is gone for the member");
  const withdrawnItem = await listedItem();
  assert.equal(withdrawnItem.live_version, null, "nothing of a withdrawn item is live");
  await expect(withdraw(), 200, "withdraw again", { existing: true });
  assert.equal(
    (await listedItem()).updated_at,
    withdrawnItem.updated_at,
    "a withdrawal that changes nothing leaves the item untouched",
  );
  await expect(
    post(prizren, {
      action: "unpublish_content",
      actorRole: "coordinator",
      contentId: draft.item.id,
      reason: "Tërheqje nga një Qendër tjetër.",
    }),
    403,
    "withdrawal by the coordinator of another Center",
  );
  const afterWithdrawal = await expect(
    get(admin, { scope: "audit", adminRole: "auditor", query: draft.item.id }),
    200,
    "audit of the withdrawal",
  );
  assert.equal(
    afterWithdrawal.entries.filter((entry) => entry.action === "cms.content_withdrawn").length,
    1,
    "one log entry for one withdrawal",
  );
  await expect(publish(), 200, "publish the withdrawn version again", { status: "published" });
  assert.ok(await memberSees(), "published again, the member sees it again");

  // Privacy requests: bounded, deduplicated, and moved only along the workflow.
  await expect(
    post(member.headers, {
      action: "create_privacy_request",
      requestType: "erase_everything",
      details: "x".repeat(20),
    }),
    422,
    "unknown request type",
    { field: "requestType" },
  );
  const exportRequest = await expect(
    post(member.headers, { action: "create_privacy_request", requestType: "export" }),
    201,
    "export request",
  );
  assert.match(exportRequest.reference, new RegExp(`^PRIV-QA-${REFERENCE_CODE}$`));
  // The confirmation names the day the answer is due: thirty days on, as stored.
  assert.ok(
    Math.abs(exportRequest.dueAt - (Date.now() + 30 * 86_400_000)) < 10 * 60_000,
    `dueAt ${exportRequest.dueAt}`,
  );
  await expect(
    post(member.headers, { action: "create_privacy_request", requestType: "export" }),
    200,
    "same request again",
    { existing: true, id: exportRequest.id, dueAt: exportRequest.dueAt },
  );
  const flood = await Promise.all(
    Array.from({ length: 9 }, (_, index) =>
      post(member.headers, {
        action: "create_privacy_request",
        requestType: "contact",
        details: `Kërkesë kontakti e veçantë ${index} ${run}`,
      }),
    ),
  );
  assert.deepEqual(tally(flood), { 201: 4, 409: 5 }, "five open requests per account");
  assert.equal(flood.find((result) => result.status === 409).data.code, "open_request_limit");
  // Completing or restricting a request needs the answer or reason the member reads.
  const move = (requestId, status) =>
    post(admin, {
      action: "update_privacy_request",
      adminRole: "privacy",
      requestId,
      status,
      message: "Përgjigje prove për anëtarin.",
    });
  await expect(move(exportRequest.id, "completed"), 200, "complete");
  // The member reads the team's message under the request itself, without who wrote it; nobody else reads it.
  const answeredRead = await expect(get(member.headers, { scope: "member" }), 200, "member reads the answer");
  assert.deepEqual(
    answeredRead.privacyNotes
      .filter((note) => note.request_id === exportRequest.id)
      .map((note) => [note.kind, note.to_status, note.body]),
    [["status", "completed", "Përgjigje prove për anëtarin."]],
  );
  assert.ok(
    answeredRead.privacyNotes.every((note) => !("author_user_id" in note)),
    "no author is read",
  );
  const otherRead = await expect(get(applicant, { scope: "member" }), 200, "another account's notes");
  assert.ok(!otherRead.privacyNotes.some((note) => note.request_id === exportRequest.id));
  const reopened = await expect(move(exportRequest.id, "in_progress"), 409, "completed stays completed", {
    code: "invalid_transition",
  });
  assert.doesNotMatch(reopened.error, /completed|in_progress/, "statuses are named in Albanian");
  await expect(move(exportRequest.id, "deleted"), 422, "unknown status");
  const contested = flood.find((result) => result.status === 201).data.id;
  const moves = await Promise.all([
    move(contested, "completed"),
    move(contested, "restricted"),
    move(contested, "in_progress"),
  ]);
  assert.ok(
    moves.every((result) => [200, 409].includes(result.status)),
    JSON.stringify(moves.map((r) => r.data)),
  );
  const privacyView = await expect(get(admin, { scope: "admin", adminRole: "privacy" }), 200, "privacy view");
  const finalStatus = privacyView.privacyRequests.find((item) => item.id === contested).status;
  const accepted = moves.filter((result) => result.status === 200).map((result) => result.data.status);
  assert.ok(accepted.includes(finalStatus), "the stored status is one that was acknowledged");

  // Member actions: bounded input, no duplicates, nothing touched that belongs to someone else.
  const idea = {
    action: "submit_suggestion",
    title: `Ide prove ${run}`,
    description: "Përshkrim i idesë së provës.",
  };
  const ideas = await Promise.all(Array.from({ length: 5 }, () => post(member.headers, idea)));
  assert.deepEqual(tally(ideas), { 200: 4, 201: 1 }, "one idea from parallel submissions");
  assert.equal(new Set(ideas.map((result) => result.data.id)).size, 1);
  for (const [field, value] of [
    ["title", "x".repeat(121)],
    ["title", "abc"],
    ["title", { $gt: "" }],
    ["description", "x".repeat(2001)],
    ["description", 5],
    ["category", "<script>alert(1)</script>"],
    ["category", "Kategori e shpikur 123"],
    ["isPrivate", "yes"],
  ])
    await expect(post(member.headers, { ...idea, [field]: value }), 422, `idea ${field}`, { field });
  // The daily idea budget names the real wait in hours, and Retry-After says the same.
  let ideaRefusal;
  for (let attempt = 0; attempt < 25 && !ideaRefusal; attempt += 1) {
    const result = await post(member.headers, { ...idea, title: `Ide e buxhetit ${run} ${attempt}` });
    if (result.status === 429) ideaRefusal = result;
    else assert.equal(result.status, 201, JSON.stringify(result.data));
  }
  assert.ok(ideaRefusal, "the daily idea budget refuses at last");
  const ideaWait = Number(ideaRefusal.headers.get("retry-after"));
  assert.ok(ideaWait > 23 * 3600 && ideaWait <= 24 * 3600, `retry-after ${ideaWait}`);
  assert.match(ideaRefusal.data.error, new RegExp(`pas rreth ${Math.ceil(ideaWait / 3600)} orësh\\.$`));
  await expect(
    post(member.headers, { action: "volunteer_interest", opportunityId: "volunteer-welcome" }),
    200,
    "volunteer interest",
  );
  await expect(
    post(member.headers, { action: "volunteer_interest", opportunityId: "volunteer-welcome" }),
    200,
    "volunteer interest again",
    { existing: true },
  );
  // An interest can be withdrawn and expressed again. The row keeps its place
  // with a status, and only a request that changes it writes a log entry.
  const volunteerId = member.headers["oai-authenticated-user-id"];
  const interest = (opportunityId, extra = {}) =>
    post(member.headers, { action: "volunteer_interest", opportunityId, ...extra });
  const interestOf = async (label) =>
    (await expect(get(member.headers, { scope: "member" }), 200, label)).volunteerInterests.find(
      (item) => item.opportunity_id === "volunteer-welcome",
    )?.status;
  const withdrawals = await Promise.all(
    Array.from({ length: 4 }, () => interest("volunteer-welcome", { withdraw: true })),
  );
  assert.deepEqual(tally(withdrawals), { 200: 4 }, "every withdrawal is answered as done");
  assert.ok(withdrawals.every((result) => result.data.status === "withdrawn"));
  assert.equal(withdrawals.filter((result) => !result.data.existing).length, 1, "one changed the row");
  assert.equal(await interestOf("after withdrawing"), "withdrawn");
  await expect(interest("volunteer-welcome", { withdraw: true }), 200, "withdraw again", {
    status: "withdrawn",
    existing: true,
  });
  await expect(interest("volunteer-digital", { withdraw: true }), 200, "withdraw what was never given", {
    status: "withdrawn",
    existing: true,
  });
  for (const withdraw of ["yes", 1, null])
    await expect(interest("volunteer-welcome", { withdraw }), 422, `withdraw ${withdraw}`, {
      field: "withdraw",
    });
  await expect(interest("volunteer-welcome", { withdraw: false }), 200, "interest again", {
    status: "interested",
    existing: undefined,
  });
  assert.equal(await interestOf("after expressing again"), "interested");
  const volunteerLog = (
    await expect(
      get(admin, { scope: "audit", adminRole: "auditor", query: "volunteer.interest_" }),
      200,
      "volunteer log",
    )
  ).entries.filter((entry) => entry.actor_user_id === volunteerId);
  const logged = {};
  for (const entry of volunteerLog) logged[entry.action] = (logged[entry.action] ?? 0) + 1;
  assert.deepEqual(
    logged,
    { "volunteer.interest_registered": 2, "volunteer.interest_withdrawn": 1 },
    "registered, withdrawn once, registered again",
  );
  assert.ok(volunteerLog.every((entry) => entry.target_id === "volunteer-welcome"));
  for (const opportunityId of ["x".repeat(300), "made.up:opportunity-zzz", "volunteer-welcome-2"])
    await expect(
      post(member.headers, { action: "volunteer_interest", opportunityId }),
      422,
      `opportunity id ${opportunityId.slice(0, 30)}`,
      { field: "opportunityId" },
    );
  const memberState = await expect(get(member.headers, { scope: "member" }), 200, "member state");
  const reviewedNotifications = (await expect(get(reviewed, { scope: "member" }), 200, "other member state"))
    .notifications;
  assert.ok(memberState.notifications.length > 0 && reviewedNotifications.length > 0);
  await expect(
    post(member.headers, { action: "mark_notifications_read", notificationId: reviewedNotifications[0].id }),
    404,
    "notification of another account",
  );
  assert.equal(
    (await expect(get(reviewed, { scope: "member" }), 200, "untouched")).notifications.find(
      (item) => item.id === reviewedNotifications[0].id,
    ).read_at,
    reviewedNotifications[0].read_at,
  );
  await expect(
    post(member.headers, {
      action: "mark_notifications_read",
      notificationId: memberState.notifications[0].id,
    }),
    200,
    "own notification",
  );
  await expect(post(member.headers, { action: "mark_notifications_read" }), 200, "all notifications");
  await expect(post(member.headers, { action: "mark_notifications_read" }), 200, "nothing left", {
    updated: 0,
  });
  // A notification read long ago is let go the next time the person reads; a recently read one stays, and an old
  // one that was never read is kept until it is read. The ages are set in the throwaway database when it can be.
  if (process.env.VV_DATA_PATH && existsSync(process.env.VV_DATA_PATH)) {
    const { DatabaseSync } = await import("node:sqlite");
    const day = 86400000;
    const owner = member.headers["oai-authenticated-user-id"];
    const ages = { longRead: [400, 200], recentlyRead: [30, 10], neverRead: [300, null] };
    const writer = new DatabaseSync(process.env.VV_DATA_PATH);
    try {
      writer.exec("PRAGMA busy_timeout = 5000");
      const insert = writer.prepare(
        `INSERT INTO demo_notifications (id, user_id, notification_type, title, body, created_at, read_at)
         VALUES (?, ?, 'Prova', 'Njoftim prove', 'Njoftim për kontrollin e ruajtjes.', ?, ?)`,
      );
      for (const [name, [createdDaysAgo, readDaysAgo]] of Object.entries(ages))
        insert.run(
          `retention-${name}-${run}`,
          owner,
          Date.now() - createdDaysAgo * day,
          readDaysAgo === null ? null : Date.now() - readDaysAgo * day,
        );
    } finally {
      writer.close();
    }
    await expect(post(member.headers, { action: "mark_notifications_read" }), 200, "read after a long time", {
      updated: 1,
    });
    const reader = new DatabaseSync(process.env.VV_DATA_PATH, { readOnly: true });
    try {
      const kept = reader
        .prepare("SELECT id FROM demo_notifications WHERE id LIKE ?")
        .all(`retention-%-${run}`)
        .map((row) => row.id)
        .sort();
      assert.deepEqual(kept, [`retention-neverRead-${run}`, `retention-recentlyRead-${run}`]);
    } finally {
      reader.close();
    }
  }
  const channels = { email: true, sms: true, phone: false, push: false };
  await expect(
    post(member.headers, { action: "update_preferences", channels }),
    200,
    "SMS with a number on file",
  );
  await expect(post(member.headers, { action: "update_preferences", channels }), 200, "same preferences", {
    existing: true,
  });
  // A member linked from the registry has no phone number on file.
  await expect(post(winner, { action: "update_preferences", channels }), 422, "SMS without a number", {
    code: "phone_required",
  });
  await expect(
    post(winner, { action: "update_preferences", channels: { ...channels, sms: false } }),
    200,
    "channels that need no number",
  );
  for (const bad of [null, [], { email: true }, { ...channels, fax: true }, { ...channels, sms: "po" }])
    await expect(
      post(member.headers, { action: "update_preferences", channels: bad }),
      422,
      "malformed channels",
    );

  // Search treats what people type as text, with or without the fixed prefix.
  const lookup = async (query) =>
    (await expect(get(admin, { scope: "admin", adminRole: "coordinator", query }), 200, `search ${query}`))
      .applications;
  const code = member.application.reference.replace("APL-QA-", "");
  for (const query of [
    member.application.reference,
    code,
    code.toLowerCase(),
    ` ${code} `,
    `VV-QA-${code}`,
  ]) {
    const found = await lookup(query);
    assert.deepEqual(
      found.map((row) => row.id),
      [member.application.id],
      `search ${query}`,
    );
  }
  // A reference issued before applications took APL-QA- is still found, whole, by its code or with either beginning.
  for (const query of ["VV-QA-2026-A81F", "2026-A81F", "vv-qa-2026-a81f", "APL-QA-2026-A81F"])
    assert.deepEqual(
      (await lookup(query)).map((row) => row.id),
      ["seed-app-1"],
      `stored reference ${query}`,
    );
  assert.equal((await lookup("ZZZZ-ZZZZ")).length, 0);
  // Names that begin with Ë or Ç are found whichever case is typed.
  const accented = identity("accented");
  const accentedApplication = await expect(
    post(accented, application({ firstName: "Ëndrra", lastName: `Çela${run.replace(/\d/g, "")}` })),
    201,
    "application with accented names",
  );
  await expect(approve(accentedApplication.id), 200, "accented member approved");
  for (const memberQuery of ["ëndr", "ËNDR", "Ëndrra", "çela", "ÇELA"]) {
    const found = await expect(
      get(admin, { scope: "admin", adminRole: "coordinator", memberQuery }),
      200,
      `member search ${memberQuery}`,
    );
    assert.ok(
      found.members.some((row) => row.application_id === accentedApplication.id),
      `member search ${memberQuery} finds the accented name`,
    );
  }
  for (const query of ["%", "_", "*", "?", "[A-Z]*", "' OR 1=1 --", '"', "\\", "😀"]) {
    await lookup(query);
    await expect(
      get(admin, { scope: "admin", adminRole: "coordinator", memberQuery: query }),
      200,
      `member search ${query}`,
    );
    await expect(get(admin, { scope: "audit", adminRole: "auditor", query }), 200, `audit search ${query}`);
  }
  assert.equal(
    (await expect(get(admin, { scope: "audit", adminRole: "auditor", query: "%" }), 200, "literal percent"))
      .entries.length,
    0,
    "a percent sign matches only a percent sign",
  );
  const underscore = await expect(
    get(admin, { scope: "audit", adminRole: "auditor", query: "_" }),
    200,
    "literal underscore",
  );
  assert.ok(
    underscore.entries.every((entry) =>
      `${entry.action}${entry.target_type}${entry.target_id}${entry.safe_metadata_json}${entry.target_label ?? ""}`.includes(
        "_",
      ),
    ),
  );

  // Paging walks every record once, in order, whatever the page size.
  const everything = await expect(
    get(admin, { scope: "admin", adminRole: "coordinator", limit: "100000", memberLimit: "-3" }),
    200,
    "largest page",
  );
  assert.equal(everything.applicationPage.limit, 100, "page size is bounded");
  assert.equal(everything.memberPage.limit, 25, "an invalid page size falls back to the default");
  const total = everything.applicationCounts.reduce((sum, row) => sum + Number(row.record_count), 0);
  const walked = [];
  let cursor = "";
  for (let page = 0; page < 200; page += 1) {
    const query = { scope: "admin", adminRole: "coordinator", limit: "4" };
    if (cursor) query.cursor = cursor;
    const result = await expect(get(admin, query), 200, "application page");
    assert.ok(result.applications.length <= 4);
    walked.push(...result.applications);
    assert.equal(result.applicationPage.hasMore, Boolean(result.applicationPage.nextCursor));
    if (!result.applicationPage.nextCursor) break;
    cursor = result.applicationPage.nextCursor;
  }
  assert.equal(new Set(walked.map((row) => row.id)).size, walked.length, "no record appears on two pages");
  assert.equal(walked.length, total, "every record is reached");
  for (let index = 1; index < walked.length; index += 1) {
    const previous = walked[index - 1],
      current = walked[index];
    assert.ok(
      previous.submitted_at > current.submitted_at ||
        (previous.submitted_at === current.submitted_at && previous.id > current.id),
      "newest first, ties broken by identifier",
    );
  }
  const walkedMembers = [];
  cursor = "";
  for (let page = 0; page < 200; page += 1) {
    const query = { scope: "admin", adminRole: "coordinator", memberLimit: "3" };
    if (cursor) query.memberCursor = cursor;
    const result = await expect(get(admin, query), 200, "member page");
    walkedMembers.push(...result.members);
    if (!result.memberPage.nextCursor) break;
    cursor = result.memberPage.nextCursor;
  }
  assert.equal(new Set(walkedMembers.map((row) => row.id)).size, walkedMembers.length);
  assert.ok(walkedMembers.some((row) => row.application_id === member.application.id));
  const auditEntries = [];
  cursor = "";
  for (let page = 0; page < 6; page += 1) {
    const query = { scope: "audit", adminRole: "auditor" };
    if (cursor) query.cursor = cursor;
    const result = await expect(get(admin, query), 200, "audit page");
    auditEntries.push(...result.entries);
    if (!result.nextCursor) break;
    cursor = result.nextCursor;
  }
  assert.equal(new Set(auditEntries.map((entry) => entry.id)).size, auditEntries.length);
  for (const bad of ["abc", "12", ":", "NaN:x", "1e400:x"])
    await expect(
      get(admin, { scope: "admin", adminRole: "coordinator", cursor: bad, memberCursor: bad }),
      200,
      `cursor ${bad}`,
    );

  // What the database itself holds after these requests. The audit runner
  // passes the path of its throwaway file; against any other server this part
  // is skipped.
  const databasePath = process.env.VV_DATA_PATH;
  let databaseChecked = false;
  if (databasePath && existsSync(databasePath)) {
    const { DatabaseSync } = await import("node:sqlite");
    const database = new DatabaseSync(databasePath, { readOnly: true });
    try {
      const ownRow = database
        .prepare("SELECT consumed_at FROM demo_poll_eligibility WHERE poll_id = ? AND user_id = ?")
        .get(poll.id, member.headers["oai-authenticated-user-id"]);
      if (ownRow) {
        databaseChecked = true;
        assert.ok(ownRow.consumed_at > 0, "participation is recorded");
        const ballot = database.prepare("SELECT * FROM demo_poll_votes WHERE poll_id = ?").all(poll.id);
        assert.equal(ballot.length, 1);
        assert.equal(ballot[0].voter_user_id, null, "a secret ballot names no voter");
        assert.notEqual(ballot[0].cast_at, ownRow.consumed_at, "and carries no time of its own");
        assert.match(
          database.prepare("SELECT sql FROM sqlite_master WHERE name = 'demo_poll_votes'").get().sql,
          /WITHOUT ROWID/,
        );
        const secret = "JOIN demo_polls p ON p.id = v.poll_id AND p.ballot_type = 'secret'";
        for (const [label, sql] of [
          [
            "participation time",
            `SELECT COUNT(*) AS n FROM demo_poll_votes v ${secret}
             JOIN demo_poll_eligibility e ON e.poll_id = v.poll_id AND e.consumed_at = v.cast_at`,
          ],
          [
            "receipt",
            `SELECT COUNT(*) AS n FROM demo_poll_votes v ${secret}
             JOIN demo_poll_receipts r ON r.poll_id = v.poll_id
              AND (r.created_at = v.cast_at OR r.receipt_code = v.ballot_receipt_hash)`,
          ],
          [
            "audit entry",
            `SELECT COUNT(*) AS n FROM demo_poll_votes v ${secret}
             JOIN demo_audit_logs a ON a.target_id = v.poll_id AND a.action = 'poll.ballot_cast' AND a.created_at = v.cast_at`,
          ],
        ])
          assert.equal(database.prepare(sql).get().n, 0, `no secret ballot can be matched by ${label}`);
        const logged = database
          .prepare(
            "SELECT safe_metadata_json FROM demo_audit_logs WHERE action = 'poll.ballot_cast' AND target_id = ?",
          )
          .all(poll.id);
        assert.equal(logged.length, 1);
        assert.doesNotMatch(logged[0].safe_metadata_json, /option/i, "the log does not record the choice");
        // Refused requests left nothing behind, and budgets are stored per account.
        assert.equal(
          database
            .prepare("SELECT COUNT(*) AS n FROM demo_activation_requests WHERE member_number = ?")
            .get(registry[0]).n,
          1,
          "one activation claim was stored for the contested number",
        );
        assert.equal(
          database
            .prepare("SELECT COUNT(*) AS n FROM demo_member_account_links WHERE member_id = 'member-seed-1'")
            .get().n,
          1,
        );
        assert.equal(
          database
            .prepare("SELECT COUNT(*) AS n FROM demo_rsvps WHERE event_id = ? AND status = 'going'")
            .get(capacityEvent.id).n,
          2,
          "the event holds exactly its capacity",
        );
        assert.equal(database.prepare("PRAGMA foreign_key_check").all().length, 0);
      }
    } finally {
      database.close();
    }
  }
  return { dataApi: true, databaseChecked, references: submitted.reference };
}
