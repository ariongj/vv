# Scale readiness for a 400K capacity target

## Status and meaning

`400,000` is an engineering capacity assumption supplied for this project. It is not a verified number of voters, members, supporters, or eligible ballot participants. The private concept must continue to display that distinction anywhere the figure appears.

The current release implements scale-aware data paths and durable planning controls. It does not certify that a national production launch can sustain the proposed peak. Certification requires the load, recovery, security, privacy, and operational gates below.

## Capacity envelope

| Dimension | Design target | Current evidence |
| --- | ---: | --- |
| Structured person/application records | 400,000 | Schema, indexed query paths, aggregate counters, keyset pagination |
| Admin application page | 25 records | Server-enforced limit with cursor-based next page |
| Planned import batch | 5,000 records | Durable dry-run plan; no real import worker enabled |
| Concurrent ballot sessions | 50,000 | Test target only; not yet load-certified |
| Bulk files | R2 object storage | Binding declared; real upload/import disabled |

## Implemented database controls

- Query-driven indexes cover application status/time, member status, message delivery status, poll eligibility consumption, suggestion status, document scan status, bulk-operation state, and audit chronology.
- Admin searches use a reference prefix and keyset cursor. The browser never receives the entire population table.
- Dashboard totals come from maintained operational counters in the fictional runtime; the production model uses time-stamped population snapshots.
- Capacity configuration and bulk data operations are first-class schema records rather than hard-coded UI state.
- Poll eligibility is snapshotted and consumed atomically per member and poll.
- `PRAGMA optimize` runs after runtime index creation so SQLite can refresh planner statistics.

## Read scopes

`/api/demo` requires a bounded scope for each surface:

- `scope=member` returns only the fictional member's own workflow state.
- `scope=voting` returns polls, options, and aggregate vote counts.
- `scope=cms` returns content workflow metadata.
- `scope=activation` returns the activation queue sample.
- `scope=admin` returns bounded admin collections, aggregate counters, capacity configuration, and operation plans.

These scopes reduce payload size; production authorization must still enforce identity, role, field, and geographical scope on the server.

## Production topology decision

The Sites deployment currently uses D1 for the private fictional concept. Before processing real population-scale data, run the same workload against the intended production region and choose one of two reviewed paths:

1. Keep D1 only if measured latency, write contention, backup/restore, residency, operational tooling, and provider limits meet the approved SLOs.
2. Move the transactional system of record to managed PostgreSQL, with queue workers, idempotent jobs, object storage for source files, and read models for dashboards.

Either path requires a managed queue with checkpoint/retry/dead-letter behavior. An HTTP request must never attempt to import hundreds of thousands of rows synchronously.

## Proposed certification targets

These are acceptance targets, not achieved measurements:

- p95 admin list/search under 500 ms at the expected regional latency.
- p95 eligibility check and ballot submission under 750 ms during the proposed peak.
- Zero duplicate eligibility consumption under concurrency tests.
- Import resumes from the last committed checkpoint without duplicate records.
- Restore-point objective and recovery-time objective approved by the business, privacy, and security owners.
- Dashboards lag the transactional source by no more than the agreed snapshot window.

## Required load and recovery programme

1. Generate 400,000 synthetic records with no real identity or political data.
2. Run indexed search, status queue, export authorization, and aggregate-refresh scenarios.
3. Ramp ballot sessions to the proposed peak with unique synthetic eligibility records.
4. Inject worker failures, duplicate messages, slow storage, and database contention.
5. Prove checkpoint resume, idempotency, rollback, backup restore, audit completeness, and secret-ballot separation.
6. Repeat after every material schema, identity, hosting, or queue change.

## Privacy and safety gates

Real data remains blocked until authorization, DPIA, lawful-basis mapping, retention rules, data-subject procedures, encryption/key management, staff MFA, server-side RBAC, rate limits, monitoring, incident response, processor agreements, and independent security review are complete.
