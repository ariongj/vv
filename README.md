# Private Membership Platform Concept

A responsive membership, CRM, CMS, civic participation, and leadership voting web application. It is an independent private concept and does not imply endorsement by any political organization.

## Product areas

- `/` — public home page: a map of the test Centres that lights up and fills in the account card, the portal's own screens, ways to take part, public events and notices read on the server, the centres finder, contributions and FAQ. `/?komuna=<municipality>#fillo` opens the account card with that municipality chosen, if it is on the test list
- `/levizja` — how the movement is organised according to the published statute (2021 revision, to be confirmed by the movement before official use), how membership works on this platform, and links to the official site
- `/qendrat` — the test list of Centres and their Points, on a map and as rows, with the way to apply in each; not the official register
- `/ngjarjet` — upcoming public national events, rendered on the server. Each event's registration link opens that event in the portal at `/portal#ngjarja-<id>`; a visitor passes through sign-in with that address as `return_to` and lands on the event's row, and staff accounts get the console instead of portal links. The same holds on `/perfshihu` and in the events block of the home page
- `/ngjarjet/kalendari.ics` — the upcoming public national events as a calendar file, or one of them with `?ngjarja=<id>`, without a session
- `/njoftime` and `/njoftime/[id]` — published public national notices from the CMS, newest first and in the language each was written in, each on a page of its own
- `/perfshihu` — every way to take part in one place: applying, activation, volunteering, events, ideas and consultations, voluntary contributions, privacy, and the console for Centre teams. Requests about one's own data go to Kërkesat e mia (`/portal#requests`). On phones the “Në këtë faqe” row stays under the site header and each section stops below it
- `/donacione` — voluntary contribution preview, as a guest or with an account, without real payments
- `/login` — one test entry hub for application, member portal, and authorized administration
- `/apliko` — stepped membership application with granular consent
- `/aktivizo` — fictional membership activation and human-review demo
- `/portal` — member dashboard, civic timeline, events, ideas, volunteering, voluntary contributions, requests, privacy, and voting. Ngjarjet shows the meetings as a list or in the Kalendari view by month, with the places left and the waiting list; Voto sits in the phone bar; Kërkesat e mia (`#requests`) gathers the account's data and privacy requests with the team's answer, its deadline and its state, and lists a request to link an existing membership while a person checks it; a notice opens the event, vote or request it is about. An item has an address of its own, `#ngjarja-<id>` for an event and `#votimi-<id>` for a ballot, which survives sign-in, and `#kalendari` opens Ngjarjet on the Kalendari view, where the calendar shortcut of `/perfshihu` leads a signed-in person
- `/api/event-calendar?id=<id>` — the calendar file of one event for the signed-in account, with a reminder the day before; it serves only an event the registration rules let that account see, or a cancelled one it was registered or waiting for, and lists no people
- `/admin` — role-aware operations dashboard, CRM, application review, member management, communications, finance, CMS, privacy, audit, and poll creation
- `/legal` — privacy, communications, contributions, terms, accessibility, and cookie information
- `/api/demo` — fictional demo actions and poll workflow, stored in D1 on Sites or SQLite on Hostinger
- `/api/health` — unauthenticated liveness probe for uptime checks; it reports only `ok` or `unavailable`

## Test access

Sites uses ChatGPT sign-in. Hostinger uses individual QA email/password accounts; create one at `/login?mode=register`, then sign in at `/login`. Hostinger administration has a separate `/login?mode=admin` entry and requires the server-provisioned administrator principal, not a publicly registered email. `QA_ADMIN_ROLE_ASSIGNMENTS` scopes authorized staff. When this setting is absent or empty, the reserved Hostinger admin retains its documented national QA access. When a nonempty assignment map is supplied, malformed maps, missing entries, invalid roles, or invalid centers deny access: there is no national fallback. Coordinators require catalogued center IDs or an explicit standalone `*`. Finance/privacy/auditor-only assignments may omit centers, which makes them national. When an assignment lists centers, they limit every role in it: an assignment `{roles, centerIds: ["center-prishtina"]}` reads and acts on Prishtina whichever of its roles is chosen, including the auditor's and finance officer's views, CMS content, voting and exports. `QA_ADMIN_EMAILS` grants no access. Verify the live assignment map before upgrading from v24. Never package credentials.

To try activation of an existing membership at `/aktivizo`, sign in with any test account and use one of the fictional registry pairs seeded into a fresh database: `VV-QA-02481` with `arta.berisha@demo.example.com`, or `VV-QA-01730` with `besnik.rexha@demo.example.com`. `VV-QA-00914` belongs to a suspended record and shows the refusal for suspended memberships. Each number can be linked to one account; the request waits for a coordinator of the Prishtina Center to verify it.

Member numbers begin with `VV-QA-`. Application references begin with `APL-QA-` (for example `APL-QA-7K3M-9XQ2`), so the two are not taken for each other; references issued before carry `VV-QA-` and are still read, searched and recognised everywhere. A reference of either kind typed into the member-number field of `/aktivizo` is named as an application reference rather than refused as a malformed number.

Applications persist per account and appear in the scoped admin CRM. Human review creates status history and a portal notification. Existing-member activation is isolated per account. Roles selected in the browser never grant authority. Logout revokes the server-side Hostinger session; administrator password rotation invalidates previous admin sessions.

Public Hostinger registration accepts fictional `@example.com` / `@demo.example.com` accounts only, with pre-hash registration limits (12 per client/hour, 80 globally/hour, 1,000 accounts total). This is a controlled QA limit, not a production registration system. Email ownership verification, password recovery, MFA, and multiple individually provisioned Hostinger staff accounts still require production implementation.

## Large-population design

The admin CRM is dimensioned around a 400,000-record engineering target without claiming that this is a verified voter or membership figure. It uses scoped API reads, indexed server-side prefix search, keyset pagination, maintained aggregates, capacity configuration, population snapshots, and durable dry-run operation plans. Real bulk imports and national ballot peaks remain blocked until the certification programme in `docs/SCALE_READINESS.md` is completed.

## Guardrails

- The landing page uses a local copy of the VV icon verified against the official website, while every public surface remains labelled as a private, non-official concept.
- The public pages link to the official site for the movement's own content (statute, organigram, governance, programme, news, financial reports) through `lib/official-links.ts`, and invent none of it: no positions, news, statistics or people. The one passage about the movement itself, "Rreth Lëvizjes" on `/` and `/levizja`, tells how it began in a few sentences and links to the movement's own article.
- The website shows the photographs in `public/photos`, the set chosen for the public test address. They illustrate and report nothing, and the site footer says so. Their sources and licences are not recorded in this repository yet: record them, or replace them with authorized photography, before any official use.
- `public/illustrations` holds a drawing under the same name and at the same sizes as every photograph, generated with AI for this concept: no real person, place, event, flag or logo. The member app shows the drawings; `artSrc` in `app/components/Art.tsx` decides which set the website shows.
- `public/photos/albin-kurti-2024.jpg` is the only documentary photograph: Albin Kurti at the European Commission on 4 December 2024, © European Union, 2024 / EC, Photo: Xavier Lejeune, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), from [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Albin_Kurti_2024.jpg). It is shown unaltered, with this credit beside it. The licence covers the picture; it is no endorsement of this concept, and the written authorization stays a condition for any official use.
- The public build is a QA environment. Use fictional names, addresses and telephone numbers. An optional identifier must start with `TEST-` or `VV-QA-`; it is masked. QA profiles persist in D1 on Sites or SQLite on Hostinger.
- The €5, €12, and €20 choices are voluntary contributions. Contribution level never changes membership or voting rights.
- The demo enforces a €2,000 annual individual QA ceiling and rejects anonymous contributions. This test rule is not a statement of current law; real contribution rules require approval.
- Email, SMS, and telephone channels are opt-in and independently revocable.
- Political affiliation is treated as sensitive personal data, with explicit consent, minimization, audit, export, correction, and deletion-request controls.
- Payment, email, SMS, identity, and file-storage providers remain disabled until authorization and provider configuration are complete.

## Local development

Requirements: Node.js 22.18 or later (the tests import TypeScript sources directly) and pnpm.

```bash
pnpm install
pnpm run dev
pnpm run format:check
pnpm run lint
pnpm run typecheck
pnpm test
pnpm run build
pnpm run build:hostinger
pnpm run test:integration
```

`pnpm run dev` serves the Cloudflare variant against a local D1 database, where identity comes from request headers that only the Sites edge sets; the member and administration screens therefore cannot be entered locally. `pnpm run build` followed by `pnpm run test:worker` runs the data API smoke suite against that worker build with a local D1 database, after applying the migrations in `drizzle/` as Sites does on publication. To exercise the whole product, use the Node variant: `pnpm run build:hostinger`, then `node scripts/preview-audit.mjs` (port 3002 by default; pass another port as the argument). The preview runs the same entry a deployment uses, bound to this machine only, with a throwaway session secret, its own database file under `.data/` and the public fixture credentials written in the script. Open it as `http://localhost:<port>` rather than by IP address: the session cookie is `Secure`, which browsers and command-line clients accept over plain HTTP for `localhost`. The fixture credentials must never become deployed environment values.

`pnpm run test:integration` starts the Node build against disposable SQLite databases and runs the workflow suite and the authentication suite, each against its own server. It uses port 3002 unless `AUDIT_PORT` names another free port, so stop a preview on that port first. It must not be pointed at a public deployment: its concurrency, lockout and rate-limit cases are deliberately local-only.

`pnpm start` runs the Node entry (`hostinger-entry.mjs`) and expects the environment described in `HOSTINGER_DEPLOYMENT.md`. `.env.example` lists every variable the code reads.

Continuous integration (`.github/workflows/ci.yml`) runs formatting, lint, types, the unit and source tests, both builds and the integration suites.

## Security posture

`SECURITY.md` describes the controls that are implemented and the limits that remain. In short: pages and API responses carry a restrictive header set, pages use a per-request nonce content security policy, writes from another site are refused, sign-in is throttled per account and per visitor, and Hostinger sessions are signed, server-revocable and bound to a `__Host-` cookie. None of this makes the build suitable for real personal data.

## Data and deployment

The effective QA runtime migrates `demo_*` tables through `lib/demo-db.ts` (demo schema version 14: notices record the item they are about, and a cancelled event keeps the reason its registrants were told; new columns arrive only through the runtime migrations); the separate Drizzle schema is a production design, not proof those controls are active. The `PUBLIC_SITE_PACK` marker (`public-site-v32`) re-applies the seeded public wording to seeded items nobody has changed. Sites uses D1 `DB`; Hostinger uses the Node SQLite adapter. `FILES` is declared but no real upload provider is active. QA profile fields are plaintext; a column name containing `encrypted` does not provide encryption. A public QA deployment may contain fictional data only. Real membership data remains blocked pending written authorization, appropriate security/privacy implementation and operational verification.

See `docs/TECHNICAL_ARCHITECTURE.md`, `docs/DEPLOYMENT.md`, `docs/DPIA_TEMPLATE.md`, and the operational guides for the production handover path.

## Mobile demo and meeting presentation

The independent [mobile and staff demo](mobile-presentation/README.md) runs from mobile-presentation/dist. The [Albanian PDF and editable PowerPoint](presentation/) cover both the platform and the mobile demo. Use fictional data for demonstrations.


## Native member app for iOS and Android

[`mobile-app`](mobile-app/README.md) is the member portal built natively with React Native (Expo) for iPhone and Android phones. It talks to the same Node QA deployment as the website and shares its pure modules: the status words, the calendar grid, the application wizard's rules, account rules, dates and money. Members sign in with an app session kept in the phone's secure storage (see `SECURITY.md`); staff accounts are refused and use the console in the browser. The workflow `.github/workflows/mobile-app.yml` checks and bundles it on every push, and builds an Android APK or an iOS build for TestFlight when asked.

## iOS app for TestFlight

[`ios-app`](ios-app/README.md) is a Capacitor shell that opens the Node QA deployment on iPhone and iPad. The workflow `.github/workflows/ios-testflight.yml` builds it on a GitHub macOS runner and uploads it to TestFlight once the Apple team, bundle ID and App Store Connect API key are set as repository variables and secrets. Inside the app, exports and the text copy of the receipt open the iOS share sheet instead of downloading, Print opens the iOS print dialog, and an unreachable deployment shows a native screen with a retry. The app carries no credentials and keeps the QA labelling.
