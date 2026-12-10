# Anëtari Platform Kosovë — v24.2 QA release

7 September 2026. Authoritative source: `vv-deploy-v20`, continued from commit `990c5502efd6a620bd0c30449b988ea91e8a6293`.

## What changed

- Mobile authentication: flexible input sizing keeps the password-visibility button fully visible and touchable on narrow screens. v24.2 includes the v24.1 navigation fix below.
- Navigation: the final live browser audit found hydrated framework links throwing before navigation, despite direct routes working. The shared SafeLink now renders native anchors, preserving keyboard activation, normal browser history, hash links and server-side access checks across public/member/admin routes. v24.1 supersedes v24.
- Enrollment: six distinct stages, progress feedback, live profile preview, readable controls, visible/focused validation, account-isolated drafts and a separate final review. Fixed a browser-confirmed bug where the step-five Continue button could submit before review.
- Member portal: real notification/event/voting activity drives the dashboard. No fabricated weekly activity, fake QR credential or falsely enabled MFA. Module URLs survive refresh; navigation includes working logout and public-home access.
- Administration: role-specific pending work and actual audit events replace duplicate metric rows and static activity. Capacity planning follows operational work instead of dominating the dashboard. Search/filter state survives refresh after actions.
- Visual system: improved contrast, typography, panel hierarchy, spacing, 16px form controls, mobile navigation/drawer, focus handling and reduced-motion support. The existing VV asset and project identity are retained.
- Identity: staff authority requires a server-provisioned principal; publicly registered member emails cannot claim an admin assignment. Registration is rate/capacity-limited before password hashing. Failed-login counts use atomic increments.
- Sessions: server-side session IDs, revoking POST logout, same-origin checks, active-account verification and administrator-password-version checks. Shared-tab prefill is discarded after identity mismatch.
- CMS: organizational targets, scoped drafts, versions, reads and publishing; local content is delivered to eligible local members, not leaked onto the national public landing.
- Voting: frozen opening-time electorate, active-membership check at cast, atomic consumption and replay rejection. Later approvals do not join already-open polls.
- SQLite: synchronous transactional batch execution prevents concurrent transaction interleaving. Existing pre-v7 databases receive an integrity-checked snapshot beside the database before migration; migration fails closed if snapshot creation fails.

## Verified locally

| Check | Result and evidence |
| --- | --- |
| Static/unit regression suite | 35 tests pass; includes actual SQLite batch rollback/concurrency and pre-v7 snapshot integrity checks. Many other tests are source assertions, not substitutes for runtime QA. |
| Type checking / lint | Both pass. |
| Hostinger build | Passes all five build stages. |
| Production dependency audit | No known vulnerabilities reported by `pnpm audit --prod` on 7 September 2026. This is not a whole-system security clearance. |
| Runtime workflow | Disposable databases: application validation/submission, human approval, member status/history, event publication/RSVP, scoped CMS, suggestions, simulated contribution ceiling and privacy requests pass. |
| Voting negatives | Late-approved member excluded; suspended member denied; reactivated existing eligible member allowed; duplicate ballot rejected. |
| Authentication negatives | Member admin access 403; replay after logout 401; GET logout 405; cross-origin logout denied; concurrent failed logins and registration limits return 429. |
| Browser enrollment | New fictional account completed all six steps, stopped on review, then submitted only after explicit confirmation. |
| Browser admin/member | Admin login, exact application search, reason-required human approval, member notifications, persisted read-state after reload and mobile logout exercised. |
| Responsive inspection | Desktop and 390px member/admin screens inspected; 320px CMS form has no horizontal overflow and visible inputs compute to 16px. Responsive rendering is not certification of every device or assistive technology. |

Run `pnpm test`, `pnpm run typecheck`, `pnpm run lint`, `pnpm run build:hostinger`, then `node scripts/audit-runtime.mjs` with the project's registered port 3002 free. The runtime harness is local-only: do not run its stress/lockout cases on a public site.

## Tester handout

1. Open `/login?mode=register` on Hostinger and create an individual fictional `@example.com` account. Do not reuse a real password.
2. Complete `/apliko`. Leave contributions at zero if desired; all choices are voluntary and preserve equal membership rights.
3. Open `/portal` to check status. A different authorized tester signs in at `/login?mode=admin`, opens Applications, records a reason and approves or requests information.
4. Sign in again as the applicant and verify the corresponding status, history and notification. Try events and consultation voting only once eligibility is active.
5. Test organizational scope using separate assigned centres. A centre administrator must not read or publish another centre's CMS content.
6. Sign out and verify the protected portal requires authentication again. Record the browser/device, exact route, action and visible error for any failed test.

Sites uses ChatGPT identity; Hostinger uses application-owned QA credentials. Staff access details are delivered privately, never in this archive. `/release.json` identifies the deployed version independently of a cached landing page.

## Release and recovery

The source ZIP is a Node web-app project, not a static `public_html` upload. Use the existing Hostinger Git archive-wrapper with `hostinger-entry.mjs`, the documented environment and the persistent SQLite path. Preserve the previous release archive for rollback. Do not replace the live database with test fixtures. Schema additions are backward-compatible; rollback must not drop new tables/columns.

The automatic pre-v7 snapshot is local rollback protection only. No off-machine restore test or managed backup service has been verified in this audit. Do not delete snapshot files until an operator has confirmed a recoverable off-machine backup and retention policy.

The local preview uses deliberately disposable fixture credentials. It is not the public startup command and its password must not be copied to hosting environment variables.

## Explicit remaining gates

This release is **fictional-data QA, not production-ready for political membership data**. A public URL and passing tests do not remove these gates:

- Obtain written brand/data authorization and approved organizational registry, policy, legal text, retention and privacy contacts. Current centre/point records remain QA fixtures.
- Implement and verify production identity/email ownership, account recovery, MFA and individually provisioned staff accounts for all required organizational offices.
- Complete real-data encryption/key management, least-privileged infrastructure, monitoring, off-machine backup/restore, migration/rollback exercises and independent security review.
- Configure and test real messaging/payment/upload providers only when authorized. Current external messages/payments are not delivered; contributions remain simulation records. The €2,000 ceiling is a test rule, not a legal conclusion.
- Complete production voting governance and independent review. Internal QA consultations are not certified statutory elections.
- Prove the 400,000-person and 50,000-ballot-session targets with realistic load, durable queues, database design, recovery and concurrency testing. Current tests are small-scale and do not certify these targets.
- The earlier full security scan's canonical baseline coverage was not fully recoverable. Retained candidate evidence and its threat model are preserved separately; this release's targeted remediation tests are not a completed repository-wide security certification.
- Verify the exact release on each deployed domain after publication. Local test results alone cannot establish live readiness.
