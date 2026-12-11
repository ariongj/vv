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
- Finance exports are permission-checked. Settlement, payment webhooks, refunds, source-of-funds verification and real receipts are not implemented; they require providers and approved policy.

## Communications

Use only explicit organizational scope and channel consent. In-app campaigns create real QA portal notifications. Email/SMS/push actions store test records only; there is no external delivery or working scheduling provider. Do not create psychographic, persuadability, vulnerability or inferred-belief targeting.

## Voting and consultations

- Open **Votime dhe konsultime** with the server-assigned coordinator role.
- Write one neutral question and mutually understandable options, including abstention where appropriate.
- Creation opens the QA poll and freezes its eligible audience. Later approvals and activations do not add voters. A frozen-list account must still have active membership when casting; reactivation restores only pre-existing eligibility.
- A second-person pre-opening approval workflow is not implemented. For `after_audit` results, a different assigned auditor must release results after close. This is not statutory-election certification.
- Do not view interim results when the poll rule says results remain hidden.
- For a secret ballot, audit participation and administration events without logging the selected option.
- Escalate disputes without editing the original ballot records.

The demo consultation is not a statutory election and must not be represented as one.

## CMS publishing

- Open **Përmbajtja / CMS** and create a named draft, body, language, surface and organizational target. Centre-scoped coordinators cannot publish national or other-centre content.
- Review the entry as a draft; its immutable version snapshot and creation event are persisted.
- Use **Publiko** only after the appropriate content approval.
- Confirm the published version on its intended surface. The public landing displays national public content only; local published content appears only for eligible members of that centre/point. Later drafts remain private.
- Confirm that the publication audit event exists.

The private concept stores fictional draft bodies and workflow metadata; it is not authorized to publish official content.

## Privacy and security

Privacy requests have persisted status/deadline tracking. Automated legal holds, erasure fulfilment and secure external exports remain production work. MFA is explicitly configuration-required and must never be reported as active. Logout revokes the Hostinger session and clears browser enrollment drafts. Drafts are isolated by account; registration prefill is discarded when the email changes. Use fictional data only.
