# QA regression release v28 — 15 September 2026

Scope: the seven findings in Anetari_Platform_Kosove_QA_Regression_Report_2026-09-13. This remains a fictional QA environment, not a production membership service.

| Finding | Change | Verification |
| --- | --- | --- |
| Silent receipt action | Authenticated, owner-only document page and downloadable text attachment; visible fallback if downloads are unavailable | Runtime: document body, attachment header, cross-account denial; browser: contribution-history link opens document |
| Incorrect privacy deadline label | Deadline is calculated independently from workflow status; closed cases remain closed | Actual component and helper tests cover overdue, future, closed, invalid and exact-boundary dates |
| Stale / inconsistent audit list | Dedicated fresh, scoped API; keyset pagination, search, retry and refresh; timestamps distinguish read time from action time | Runtime: new export appears immediately; member denied; own/all scopes; pagination deduplication |
| Second application entry | Server-rendered entry guard reopens existing application or linked membership; existing POST duplicate protection retained | Runtime: existing applicant sees existing-application link |
| Temporary false member identity | Neutral loading title, initials and status until profile resolves | Server-rendered component test excludes fallback identity/status |
| Empty SR / EN content | Explicit Albanian fallback when no published requested-language content exists; CMS explains translation status | Helper and runtime language/fallback tests; no invented translations |
| Auditor creation form | Creation controls absent for auditor; full-width review layout | Actual component test plus browser role-switch verification |

Checks: 47 automated tests; TypeScript; ESLint; Hostinger build; isolated workflow and Hostinger-auth integration suites. Runtime coverage includes registration, application decisions, member/admin isolation, voting, event eligibility, CMS targeting, privacy requests, contributions, export hashes, logout revocation and abuse limits. Final release reruns must remain green.

Visual checks: admin audit and auditor voting views; real receipt navigation; receipt layout at 390px and 320px. The attachment endpoint is verified; physical saving into Chrome/Edge Downloads is not verified in the available in-app browser. The document stays visible on screen regardless.

Operational boundaries: preserve existing database, administrator assignments, environment variables and session secret. No schema migration or reset. No real payment, external notification, translation approval, capacity certification or production-readiness claim. CodeRabbit CLI is unavailable on this Windows environment; its installer rejected the operating system, so no CodeRabbit result is claimed.

Deployment target: existing Hostinger site mediumseagreen-ferret-808197.hostingersite.com. The separate chatgpt.site deployment is not updated by the Hostinger release. Check /release.json for v28-2026-09-15, then run live member/admin access and regression smoke checks. Deployment results are recorded separately after publication.
