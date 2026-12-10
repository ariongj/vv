# Competitor review — civic participation and party membership tools

Reviewed 17 September 2026 from public product pages and reviews. Purpose: decide which patterns the VV platform adopts, which it deliberately rejects, and where it goes further. Each adoption is tied to a screen ID in the mobile prototype or the web admin portal.

## Tools reviewed

| Tool | Type | Where it is strong | Where it falls short for VV |
| --- | --- | --- | --- |
| Decidim (decidim.org) | Open-source participatory democracy platform (councils, coops, unions) | Participatory *processes* with phases; meetings with registration and attendee limits; surveys with downloadable results; proposals with a creation wizard; transparency and traceability as design goals | Built around public participation, not secret member ballots with frozen eligibility; heavyweight for a party's Centre/Point hierarchy; comments and public proposals are the default posture |
| Consul Democracy | Open-source, municipal | Four fixed models: proposals/petitions, participatory budgets, consultations and voting, commented legislation | Same public-first posture; no membership application review, no organisational scope model |
| Loomio | Group decision-making (used by parties: NYC DSA 13k members, WA Greens) | Decisions kept with their reasoning as a searchable record; decision deadlines with automatic reminders; self-hosting for data sovereignty; clause-by-clause policy writing | Forum-shaped: discussion threads, visible positions, pie-chart feedback — the opposite of a secret ballot; no application/membership review |
| NationBuilder | Supporter CRM for campaigns and parties | Unified people database with permission sets; membership statuses (active/expired) as filters; activity history; email + SMS with scheduling | Reviewers report a clunky, menu-buried interface; membership tool rated poorly; the model is fundraising-led (bronze → silver upgrades) which VV forbids |
| Raklet | Membership software with white-label apps | Branded iOS/Android apps, push and in-app messages, RSVP, digital card scanning and check-in | Sells memberships and premium newsletters — tiered membership is the product; digital card contradicts the "no credential pass" rule |
| Party-specific apps (e.g. the Ukrainian "Varta" app, Romania's AUR app) | Native member apps | Internal votes on party issues with results; online meetings; notifications; profile with fee payment | Like/dislike voting with visible results; gamified donation tiers (Standard / Silver / Gold with perks); supporter "teams" and captains — every one of these is ruled out by the VV wording rules |

## Patterns adopted

| Pattern | Seen in | Applied where |
| --- | --- | --- |
| Deadline + automatic reminder on every open decision | Loomio | M26 shows server-time deadline; admin `Konsultimet` schedules a reminder broadcast that goes through the normal A08 preview/publish path |
| Decision record kept with its reasoning | Loomio, Decidim | Admin `Auditimi` (audit log) stores actor, role, scope, before/after and reason on every transition; M17 shows the *public* part of that reason |
| Meetings with capacity and attendee limits | Decidim | M21/M22 capacity and waitlist; admin `Ngjarjet` sets capacity and audience path |
| Phased processes with a visible current phase | Decidim | Admin `Konsultimet` shows scheduled → open → closed → audited → released as a phase strip; each phase is a distinct server state |
| Permission sets per staff user | NationBuilder | Admin `Organizimi & rolet`: role × unit scope matrix, stable unit IDs, fail-closed on empty assignment |
| Status-driven filters (active, pending, expired) | NationBuilder | Admin `Aplikimet & anëtarët` filters are server-side statuses, never client-only |
| Recipient count computed before send | NationBuilder, Raklet | A08 and admin `Komunikimi`: fresh server count and explicit national-scope confirmation |
| Self-hosting / data sovereignty | Loomio | Called out as a deployment requirement in the README: political membership data stays under the organisation's control |
| Guided demo of the product | Decidim online demo | `VV Mobile v2` gains a scripted "Demo e udhëzuar" walkthrough with narration |

## Patterns rejected, with the rule they break

| Pattern | Seen in | Rule |
| --- | --- | --- |
| Donation tiers with perks (Standard / Silver / Gold) | AUR app, NationBuilder memberships, Raklet | Equal rights at every amount including zero; no tiers, badges or ranking (M12, M38) |
| Like/dislike voting with live results | Varta, AUR | Ballot is secret; results are released only after independent audit by a different identity (M28–M31, A10) |
| Visible member positions / pie charts during a decision | Loomio | No popularity nudges; equal option treatment (M28) |
| Supporter teams, captains, referral leaderboards | AUR | No ranking, no reward for recruitment |
| Digital member card with scan/check-in | Raklet | The profile card is not a credential; no QR or wallet pass (M18) |
| Public proposal feed with comments | Decidim, Consul | Ideas are private submissions; publication requires separate consent (M33) |
| Activity feed of who joined/unsubscribed | NationBuilder | Attendance and participation are private; no social feed (M20, M23) |
| Engagement scoring / "most influential supporters" | NationBuilder | No engagement ranking of members anywhere, including the CMS reader (M46) |
| Bulk personal-data export from mobile | NationBuilder mobile | Mass export is a dedicated web workflow with a controlled entry and audit record (A14, admin `Eksporti`) |

## Where VV goes further than the field

- **Application review as a first-class workflow.** None of the tools reviewed model "account ≠ application ≠ membership" as three states with human review, public reason and audit. The admin portal's review queue and decision record are the differentiator.
- **Frozen eligibility snapshot per consultation.** Decidim and Loomio check eligibility at vote time; VV freezes it at creation and still requires active membership when casting (M27, admin `Konsultimet`).
- **Separation of duties in results release.** The creator of a consultation cannot release its result. The admin portal enforces this in the UI and the audit log records both identities.
- **Sensitive-by-default data posture.** Privacy centre, request tracking, and protected-cache clearing are built into the member app rather than left to policy pages.

## Sources

- decidim.org/features, decidim.org/blog/2019-01-14-consul-comparison
- loomio.com, loomio.com/progressive-movements, github.com/loomio/loomio
- nationbuilder.com/feature_guide, capterra.com/p/130934/NationBuilder, softwareadvice.com/nonprofit/nationbuilder-profile
- raklet.com/political-party-software
- political.party/harnessing-digital-innovation-political-parties-app-advantage (AUR case study)
- apps.apple.com — Варта України member app listing
