# Technical architecture

## Delivery status

This repository is a private, fictional-data concept. It is not an authorized production system. Real identity, membership, messaging, files and payments remain disabled until the gates below are completed.

## Runtime

- Vinext/React/TypeScript strict-mode user interface rendered through a Cloudflare-compatible worker.
- Cloudflare D1 logical binding `DB` for structured records and R2 logical binding `FILES` for future approved uploads and receipts.
- Drizzle schema and generated migrations for the full domain model.
- Provider-neutral boundaries for payments, email, SMS, push and object storage. The concept API records simulations only.

## Surfaces

- `/`: public membership information, centers, public events, equal-rights contribution explanation and FAQ.
- `/apliko`: six-step, mobile-first application simulator with separate, versioned consent evidence. Fictional QA profile fields are stored in the isolated demo database so the CRM path can be exercised.
- `/aktivizo`: existing-member activation simulator with a mandatory human-review outcome.
- `/portal`: fictional member dashboard, short-lived-token card concept, events, inbox, suggestions, volunteering, contributions, privacy controls, and an eligibility-gated consultation ballot.
- `/admin`: role-scoped operational dashboard and CRM for applications, members, events, finance, communications, moderation, privacy, CMS, security, and leadership-created consultations.
- `/legal`: structured provisional privacy, communication, contribution, terms, accessibility and cookie notices.
- `/api/demo`: D1-backed demonstration actions. It accepts fictional QA profile fields, but no payment credentials, identity-provider documents, file uploads, or real outbound communication.

## Scale-aware data path

The platform treats 400,000 as a technical capacity assumption, never as a verified population claim. Admin, member, voting, CMS and activation reads use separate API scopes. Application lists are limited to 25 rows and continue through a keyset cursor; dashboard totals use maintained aggregates rather than loading the population table. The schema includes capacity configurations, population snapshots, durable bulk-operation records and indexes aligned to the live query patterns.

The private Sites/D1 deployment is an implementation concept, not a 400K production certification. A real launch requires synthetic load and recovery testing, an approved queue/worker topology and a measured decision between D1 and a managed PostgreSQL system of record. See `docs/SCALE_READINESS.md`.

## Security boundaries

Production requires a reviewed identity provider, staff MFA, database-backed RBAC provisioning, geographical scopes, field-level encryption backed by managed keys, secure session handling, CSRF and rate-limiting controls, malware scanning, secrets management, monitoring, encrypted backups and periodic penetration tests. The QA runtime resolves administrator roles and centre scope from a server-only assignment secret and rejects client-only role claims. Sensitive fields in `db/schema.ts` are named explicitly as encrypted values so plaintext demo storage is not mistaken for an acceptable production implementation.

The QA API receives and stores the fictional name, address, telephone, municipality, birth date, and test-identifier fields entered in the application wizard. It never receives the password, a real national identity number, payment credentials, or uploaded identity documents. The interface and server validation require the `TEST-...` or `VV-DEMO-...` identifier convention and warn testers not to submit real personal data. Moving beyond fictional QA data requires encryption, minimization, retention, access-review, and migration approval.

The fictional runtime uses dedicated `demo_*` tables so its QA records cannot collide with or be mistaken for the full production-domain schema. The CMS demonstration persists body content, destination surface, immutable version snapshots, publication state, update time, and audit events in D1; published versions feed the public/member surfaces.

## Voting integrity

Leadership roles can define a question, alternatives, audience, opening/closing dates, ballot mode, and result-visibility rule. Eligibility is snapshotted per poll and consumed atomically so a member cannot vote twice. For secret ballots, the participation audit records that a vote occurred but never records the selected alternative. Statutory elections remain out of scope until their procedure, independent verification, dispute route, and audit model are formally approved.

## Financial controls

`ComplianceRule` is versioned. The initial individual annual-cap concept is €2,000 and linked to the Kosovo political-finance law, but the application must load the active approved rule rather than hard-code a permanent limit. Contributions and statutory membership fees use different accounting classifications. A payment adapter must enforce idempotency, contributor identification, cumulative limits and pre-charge stopping for recurring agreements.

## Production gates

1. Written authorization for name, logo, brand kit and real membership processing.
2. Approved statute, eligibility rules, application fields and human-review procedure.
3. DPIA, processing register, lawful-basis matrix, retention schedule, DPO/privacy contact and approved notices.
4. Identity architecture and authorization matrix approved by security and privacy owners.
5. Kosovo bank/payment-provider confirmation for political-entity onboarding, recurring tokenization, 3DS/SCA, refunds, reconciliation and reporting.
6. Approved email, SMS and push processors with data-processing agreements and transfer review.
7. Threat model, security tests, recovery test, incident exercises and independent penetration test.
8. Official brand assets and written approval of the final user interface.
9. Complete the 400K synthetic-data, proposed ballot-peak, checkpoint/resume, backup/restore and observability certification programme.
