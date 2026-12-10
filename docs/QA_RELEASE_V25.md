# Anëtari Platform Kosovë — v25 audit follow-up

12 September 2026 · Fictional-data QA only

## Outcome

This release addresses the supplied six-page technical audit dated 10 September 2026 and polishes the affected member, enrollment and administration experiences. It continues `vv-deploy-v20`; it is not a replacement application. The VV asset, native navigation, existing data, six-step enrollment and equal membership rights are preserved.

**Implemented and locally verified, not yet live-verified.** Hostinger publication requires the operator to restore the expired hosting session and verify its existing staff-role configuration. Browser completion of receipt/CSV downloads remains open. See the delivery report for publication status after this source release.

## Finding-by-finding disposition

| Audit | Change | Evidence / remaining limit |
| --- | --- | --- |
| QA-01 · Staff scope | Explicit malformed, empty or unmatched assignment maps deny access. Catalogued centers only; unknown CMS scope cannot become an unfiltered query. National and local coordination have different labels. | Executed authorization tests and runtime municipal cross-scope denials pass. Two independent bounded reviews completed. Reserved Hostinger national access remains only when no nonempty map is configured. Live configuration must be checked before deployment. |
| QA-02 · Date of birth | Shared calendar/future-date validation on both the enrollment step and API. | Future 2099 blocked visibly before advancing; impossible/future API input rejected. Leap-date tests pass. |
| QA-03 · Enrollment prefill | Member registration and member login transfer matching-email prefill to the returned account identity. Restored account-owned drafts take precedence; prefill fills empty fields only. | Browser registration carried first/last name and phone through all six steps. Existing-login transfer and draft-precedence code inspected. No overwrite of an existing submitted application. A separate fresh existing-login draft browser case is still recommended. |
| QA-04 · Event RSVP | Applicant-owned public RSVPs are returned on reload. Going, waiting and cancelled states are explicit; duplicate clicks are guarded. | Runtime applicant RSVP/repeated request/rehydration pass. Browser confirmation survived reload, sign-out/sign-in and preview restart. |
| QA-05 · Corrections | Description, review and explicit confirmation precede creation. Description is stored atomically and visible to authorized privacy staff, not another member. | Empty correction rejected; description persistence and cross-account isolation pass. Browser reviewed/saved a request and admin displayed its description. Old requests remain intact and ask for clarification instead of inventing content. |
| QA-06 · Eligibility | Inactive members see an explanatory status path before editable idea/volunteer forms. | Browser eligibility gate inspected. Server still rejects ineligible writes with 403. |
| QA-07 · Event details | Event cards show date, place, organization, audience, capacity and a truthful description fallback. | Expanded details inspected at 320px; no blank panel. Albanian month/day labels and 24-hour time are explicit. |
| QA-08 · Downloads | Downloads use a DOM-attached anchor and delayed object-URL cleanup. CSVs include a UTF-8 BOM; each export has a unique ID and audit entry with exact filename, row count and SHA-256 of downloaded bytes. | API content, permissions and BOM-aware audit hash pass. The in-app browser did not emit a completion event. Independent Chrome and Edge download/open checks are **not verified**; do not close QA-08 yet. |

## Design polish

- Member events now have readable date cards, purposeful location filters, details and durable confirmation states.
- Correction requests use a guided compose → review → saved journey with clear human-review expectations.
- Administration distinguishes national authority from assigned centers and avoids unused metric columns.
- Small-phone layouts use readable forms, touch-sized controls and focused feedback. Desktop and 320/390px layouts were inspected. Mobile navigation was tested after scrolling, including Escape and focus restoration.
- No invented engagement figures, fake activity, hidden demo labels or changes to contribution rights.

## Verification

- 39 automated tests passed, including executable authorization/date tests and real SQLite upgrade, integrity, batch and rollback checks. Many inherited tests are source assertions, not full end-to-end tests.
- Hostinger production build, type checks and full-project lint passed. The production dependency audit reported no known vulnerabilities on 12 September 2026; this is not a whole-system security clearance.
- Isolated runtime workflows passed: application, approval, membership state, scoped events/CMS, voting, simulated contributions, privacy requests and audit.
- Auth negatives passed: member → admin 403, logout replay 401, abuse limits 429.
- Browser flow passed: fictional registration → six steps → explicit review → submit → member portal; local admin sign-in; correction review/admin display; event registration persistence.
- All test data is fictional. The supplied audit's records were not deleted or changed by this work.

## Database and release safety

The additive `drizzle/0003_exotic_angel.sql` migration creates request-description storage. Sites applies the generated migration. The Hostinger adapter applies the same SQL once and takes an integrity-checked `.pre-v25-…sqlite` snapshot before upgrading an existing request database. Tests confirmed old records survive, new descriptions persist after close/reopen, and reopening does not repeat the migration. This is local rollback protection, not an off-site backup service.

Deploy this as the existing managed Node web app, **not a static public_html upload**. Include `drizzle/0003_exotic_angel.sql` at runtime. Preserve the live database and previous release archive. Never deploy `.data`, local preview credentials or private access files. Do not drop additive tables during rollback. Session-signing secrets remain unchanged as instructed.

Before publication, inspect `QA_ADMIN_ROLE_ASSIGNMENTS` privately. An invalid explicit map no longer grants national authority. Correct configuration must reflect existing authorized scope; do not broaden roles to work around a denial. Finance/privacy/auditor-only roles can omit centers; a coordinator needs catalogued centers or an explicitly authorized standalone `*`.

## Five-minute tester handout

1. Confirm `/release.json` shows `v25-2026-09-12` on the domain under test; otherwise this release is not deployed there.
2. Create an individual fictional `@example.com` account at `/login?mode=register` on Hostinger. Use no real political, personal or payment data. Sites uses ChatGPT sign-in instead.
3. Start enrollment from the landing page. Check carried data, reject a future birth date, go back/forward, and submit only from the final review. A voluntary contribution may remain zero.
4. Sign in again and verify the saved application. Register for a public event, reload, inspect its details and confirm the saved status. Inactive members should see eligibility guidance for ideas and volunteering.
5. In Privacy, describe a correction, review it, submit it and retain its reference. An authorized privacy tester should see that description. Another member must not.
6. Use separately assigned center administrators to check record and CMS isolation. A national role must be labelled national. Never share admin credentials in a public tester group.
7. Download a receipt and CSV in Chrome and Edge. Open the files, verify expected columns/values and record browser/version, filename and matching audit reference. This outstanding check is required to close QA-08.

## Not production clearance

The earlier production gates remain: written party/brand/data authorization, approved organization/policies, production identity/email ownership and recovery, MFA, individual staff provisioning, privacy/security review, encryption/key management, off-site restore, monitoring, real provider validation and independently reviewed voting governance. The exposed historical session secret remains a known unresolved risk because rotation was declined. No real data should be introduced. The 400,000-record/50,000-session figures remain unverified engineering targets. No capacity certification, legal approval or complete repository-wide security clearance is claimed.
