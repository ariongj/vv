# Administrator guide

## Access and scope

Open `/login?mode=admin`. Sites uses ChatGPT identity with server-assigned roles; Hostinger requires the server-provisioned administrator credentials. Public member registration cannot claim staff authority. The server resolves roles and geographical scope before serving CRM/CMS data. The deprecated `QA_ADMIN_EMAILS` grants no access. Never share admin credentials with public testers.

Use the least-privileged available role. The implemented QA roles are coordinator, finance, privacy and auditor. Municipal coordinators may process only their assigned centres and child points. Auditors are read-only except the distinct-person release of closed, after-audit poll results. Additional real party offices and individually provisioned Hostinger staff accounts are not yet implemented.

## Application review

- Open **Aplikimet** and confirm the displayed geographical scope.
- Review only the data required by the approved procedure.
- Never automatically merge a potential duplicate.
- Request additional information with a public-facing reason when necessary.
- Record a human decision and a documented reason. Restricted notes must not appear to the applicant.
- Confirm the status-history and audit entries after the change.

Phone numbers and claimed email addresses are shown to the coordinator role only. Finance, privacy and auditor roles see the same application without them; the server leaves those fields empty rather than hiding them in the page.

Application search is server-side and prefix-based. Use the status filters and reference prefix, then continue with **Faqja tjetër**. Do not request or export an unbounded list to work around pagination.

## Population and data operations

- Treat 400K as a capacity model, not a verified population statistic.
- Use **Popullsia dhe të dhënat** to inspect the configured target, aggregate freshness, batch size, query controls and durable operation history.
- **Ruaj planin e thatë** records a plan and audit event only. It does not import people or create synthetic rows.
- A real import requires an approved object, checksum, schema/version validation, malware scan, worker queue, checkpoint, idempotency key, failure report and reconciliation total.
- Never run a population import synchronously from the browser or API request.

## Finance

- Current contributions are simulated records, never payments. €5/€12/€20 are voluntary choices; no contribution has the same membership rights.
- The €2,000 annual QA test ceiling is not a verified legal rule.
- Finance exports are permission-checked. Each file carries Albanian column headers (`Referenca`, `Shuma (EUR)`, `Lloji`, `Statusi`, `Krijuar (UTC)`) and a descriptive name such as `kontabiliteti`, `raporti-ligjor` or `pajtimet`. Settlement, payment webhooks, refunds, source-of-funds verification and real receipts are not implemented; they require providers and approved policy.

## Communications

Use only explicit organizational scope and channel consent. In-app campaigns create real QA portal notifications. Email/SMS/push actions store test records only; there is no external delivery or working scheduling provider. Do not create psychographic, persuadability, vulnerability or inferred-belief targeting.

## Voting and consultations

- Open **Votime dhe konsultime** with the server-assigned coordinator role.
- Write one neutral question and mutually understandable options, including abstention where appropriate.
- Creation opens the QA poll and freezes its eligible audience. Later approvals and activations do not add voters. A frozen-list account must still have active membership when casting; reactivation restores only pre-existing eligibility.
- A second-person pre-opening approval workflow is not implemented. For `after_audit` results, a different assigned auditor must release results after close, so the server accepts that rule only when another staff member holds the auditor role for the poll's audience; the Node runtime signs in a single administrator principal, so there polls show their results after close. The voting read for the console reports which rules can be offered in `resultRules`. This is not statutory-election certification.
- Do not view interim results when the poll rule says results remain hidden.
- A secret ballot needs at least five eligible members. When fewer than five ballots were cast, neither the console nor the portal shows the count by option; both show only how many ballots were cast, so that a small group cannot work out who chose what.
- **Mbyll para kohe** ends an open vote immediately. It asks for a written reason of at least ten characters, which the audit log keeps together with the planned closing time. Ballots sent after that moment are refused, and an early close cannot be undone.
- For a secret ballot, audit participation and administration events without logging the selected option.
- Escalate disputes without editing the original ballot records.

The demo consultation is not a statutory election and must not be represented as one.

## CMS publishing

- Open **Përmbajtja / CMS** and create a named draft, body, language, surface and organizational target. Centre-scoped coordinators cannot publish national or other-centre content.
- Review the entry as a draft; its immutable version snapshot and creation event are persisted.
- Use **Publiko** only after the appropriate content approval.
- Confirm the published version on its intended surface. The public landing displays national public content only; local published content appears only for eligible members of that centre/point. Later drafts remain private.
- Confirm that the publication audit event exists.
- **Tërhiq nga publikimi** removes every published version of an item from its surface at once, for example when a text turns out to be wrong. It asks for a written reason that is kept in the audit log. The text stays in the version history, its state becomes **Tërhequr**, and **Publiko** can bring it back later.

## Events

- Open **Ngjarjet** and use **Ngjarje e re**. A new event is saved as a draft and members do not see it.
- **Ndrysho draftin** changes a draft in place, including one whose date has passed. Each change is recorded in the audit log.
- A published event is never changed, because members may already have registered on what it said. Use **Krijo një draft të ri nga kjo ngjarje** for a corrected copy.
- **Publiko** shows the event at once: public national events reach the public site, all others appear only in the portal of the chosen unit. Invitation-only events are not published until an invitation module exists.

The private concept stores fictional draft bodies and workflow metadata; it is not authorized to publish official content.

## Privacy and security

Privacy requests have persisted status/deadline tracking. Automated legal holds, erasure fulfilment and secure external exports remain production work. MFA is explicitly configuration-required and must never be reported as active. A notification a member has read is deleted 180 days after it was read; unread notifications are kept until they are read. Logout revokes the Hostinger session and clears browser enrollment drafts. Drafts are isolated by account; registration prefill is discarded when the email changes. Use fictional data only.
