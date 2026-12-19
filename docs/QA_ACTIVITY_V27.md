# v27 fictional activity pack

User-requested demonstration data, 13 September 2026. Additive to existing QA records.

- 72 application profiles across eight QA centres, 48 approved synthetic members and 24 review cases.
- 16 events: two nationally visible public QA events, centre/point meetings, four past meetings and two drafts. Future dates extend into September 2026.
- Six consultations: three open, two closed with explicitly synthetic responses, one draft. Real/tester users receive no invented votes or attendance. Open-poll eligibility snapshots include only existing active users in scope, matching ordinary poll creation. Later applicants require the normal approval/new-poll workflow.
- 12 CMS items and versions, including meeting notes and guides, with published/draft states.
- 20 ideas and 20 voluntary contribution simulations. No provider is called and no money is received.
- Eight in-portal QA communications. Recipient counts come from actual notification records. No external email, SMS or push is sent, and consent preferences are untouched.

All new people have fictional Albanian names drawn from fixed lists without numbers and carry the surname marker Fiktiv QA; databases created before schema version 12 had numbered names, which the version 12 migration renames in place. All event and poll titles start [QA], and descriptive text discloses the fiction. No credentials or authentication accounts are seeded. Personal histories are not assigned to existing users.

`lib/qa-activity.mjs` uses a stable pack ID, insert-only deterministic identifiers and bounded batches. Existing records and edits are preserved. Completion is marked in the audit log only after insertion, with counts refreshed from storage. An interrupted run can resume without duplicates. Inserting the pack needs no schema bump or reset; only the later rename of the numbered names runs as part of schema version 12.

The pack is dated, not a rolling activity simulation. It does not fabricate current activity every time a page loads. Existing production/privacy/secret/provider/scale gates remain unchanged. Hostinger still needs the signed-in hosting panel before publication there.

Verification: isolated database checks cover concurrent/repeated loading, preserved edits, centre boundaries, connected votes/attendance and zero new authentication accounts. The runtime workflow and authentication audits passed. Desktop and 390px mobile admin views were inspected. Draft polls now display DRAFT rather than incorrectly displaying closed; draft counts remain hidden. Publication verification is recorded separately from local checks.
