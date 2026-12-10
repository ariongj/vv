# Handoff: VV Mobile Application (Anëtari Platform Kosovë)

## Overview

Native mobile design for the VV member platform: account entry, a six-step membership application, member portal (home, application history, profile, organization), events and RSVP, notification inbox, participation (consultations, secret ballot, ideas, volunteering), voluntary contributions, a privacy centre, and a scoped staff workspace. 61 screens: **M01–M47** member, **A01–A14** staff.

Source of truth for requirements: `VV_Mobile_App_Design_Handoff.md` (web baseline v27, QA deployment checks dated 13 September 2026). Every requirement in the tables below is taken from that document — where the two disagree, the document wins.

## About the design files

The files in this bundle are **design references created in HTML** — prototypes showing intended look and behaviour. They are **not production code to copy**. The task is to recreate these designs in the target codebase's existing environment (SwiftUI, Jetpack Compose, React Native, Flutter…) using its established patterns, navigation stack and component library. If no mobile environment exists yet, choose the framework appropriate for the project and implement there.

The prototypes are plain HTML/JS and open directly in a browser. Two files:

- `VV Mobile.dc.html` — the review board: all 59 handoff-table screens, each with its required-behaviour notes, the seven-state matrix, iPhone 390pt / Android 360dp frames, and three account roles.
- `VV Mobile v2.dc.html` — the connected prototype: the seven required user journeys as step-through flows, shared state across roles (a staff decision in A03 rewrites what the applicant sees), native overlay patterns (searchable unit picker, unsaved-work dialog, filter sheet, decision confirmation), and platform-specific chrome. It also carries three things the review board does not: a **dark appearance** (full token pass, no separate layout), the **CMS reader screens M46–M47**, and a **Redlines overlay** (gutters, safe areas, hit-area outlines and the measurement legend).

## Additions beyond the handoff table

Three items in `v2` are design proposals, not requirements read out of the source document. They are marked **Proposed** in the index and need the same sign-off as any other proposal.

- **M46 Lajme dhe njoftime / M47 Artikulli** — the member-side reader for content published through the staff CMS (A12). The source document specifies the authoring side but no reading surface. The reader lists only the published version for the member's own scope, orders strictly by publication date, and shows immutable version context (publication number, date, publishing scope). No read counter, no engagement ranking, no algorithmic recommendation. Offline shows a labelled cached version and never presents it as current.
- **Dark appearance** — a token swap only (`.vvdark` on the root). Every screen reads the same variables, so there is no second layout and no divergent state behaviour. Implementers should map these to the platform's own semantic colours rather than shipping a fixed palette.
- **Redlines overlay** — a review aid, not part of the product.

## Redline rules

| Rule | Value |
| --- | --- |
| Gutter | 20 px each side |
| Block spacing | 24 px between blocks, 12–14 px within a block |
| Touch target | Minimum 48 × 48 px for every control, including 20 px icons |
| Type scale | 12 meta · 13 helper · 14 list · 15–16 body · 20–24 screen title |
| Rules | 1 px row rule, 2 px section rule; no shadows between cards |
| Radius | 12 px fields and buttons, 0 px tags and rules |
| Contrast | Body ≥ 4.5:1, titles ≥ 3:1, in both appearances |

## Albanian copy — sign-off status

**The Albanian strings in these files are not signed off.** They were written to match the behaviour each screen must express, and they follow the source document's wording rules, but no authorized owner has approved them. Treat them as specification of *meaning*, not as final product copy.

Rules the strings were written against, which any replacement must also hold:

- Account creation is never described as membership approval.
- No response-time promise, no invented mailbox, no celebratory language on consent or submission.
- Nothing is described as confirmed before the server has persisted it.
- Contribution copy states equal rights at every amount, including zero; no tiers or ranking.
- Denial copy states that protected content was removed from the device, not merely hidden.
- QA and simulation states say so on the screen.

Sign-off needed from: organizational secretariat (membership and participation wording), privacy owner (M40–M45), and finance owner (M37–M39).

Screen IDs (M01, A03…) are **design references, not app routes**.

## Fidelity

**High fidelity for structure, states, wording, behaviour and surface treatment. Medium fidelity for brand identity only.**

- Layout, hierarchy, copy (approved Albanian strings), state coverage and interaction rules: implement as specified.
- Colour, type and the logo: the palette is a **starting reference, not an approved brand manual** (per §17 of the source document). The logo in these files is a placeholder VV mark — obtain authorized vector and app-icon masters before release. Typography is intentionally the platform text styles, not a licensed brand face.

## Screens and views

Status column: **Preserve** = behaviour exists in web v27 and must be preserved; **Current** = current capability, mobile treatment defined here; **Proposed** = new design proposal, needs usability testing; **Launch gate** = design complete but blocked on a backend or policy dependency before release.

### Entry and sign-in

Account creation, application and membership approval are three separate things and the UI must never merge them.

| ID | Screen | Status | Required behaviour |
| --- | --- | --- | --- |
| M01 | Mirë se vjen | Preserve | Apply and Sign in carry equal weight; no compulsory carousel. Environment disclosure stays visible — QA profiles are fictional. Logo remains visible and correctly proportioned across entry, application and portal. |
| M02 | Hyr në llogari | Current | Email and password with show/hide; allow password-manager fill and paste. States: pending, invalid credentials, rate limit, network failure. Never put a password in an application payload, draft or analytics event. |
| M03 | Krijo llogari | Preserve | Registration success means "account created" — not membership. Required terms confirmation is separate from later declarations. Closing this form must not submit an application. |
| M04 | Verifiko email-in | Launch gate | Proposed production capability; email ownership verification is not delivered. States: pending, expired link, resend restriction, wrong account. Show as design work with a backend dependency. |
| M05 | Rikthe hyrjen | Launch gate | Neutral confirmation — never disclose whether an account exists. Self-service recovery is not a native-ready service yet. Support escalation uses an approved destination only. |
| M06 | Aktivizo anëtarësimin | Current | Human-review request using membership reference and account context. States: pending, mismatch, already linked, declined. Member identity is never a staff credential. |
| M07 | Riktheje seancën | Preserve | Explain expiration; reauthenticate and return to the saved destination. A pending action must not be submitted on return. Expiry preserves destination, not authorization. |

### Six-step application

Progress describes the form, not approval. The draft is device-scoped; consent is never retained as reusable approval.

| ID | Screen | Status | Required behaviour |
| --- | --- | --- | --- |
| M08 | Hapi 1 · Llogaria | Preserve | Confirm identity; account terms separate from later declarations. Offer a safe account switch that clears local drafts first. Progress describes the form, not membership approval. |
| M09 | Hapi 2 · Të dhënat | Preserve | Inline errors beside their field; calendar-valid, non-future birth date. Point must belong to the Centre; changing Centre resets the Point. No geolocation, document scan or real personal number. |
| M10 | Hapi 3 · Deklarata | Preserve | Unchecked by default; readable full text; no bundled consent. No celebratory pressure or animation on acceptance. Reopened consent steps require confirmation again. |
| M11 | Hapi 4 · Komunikimi | Preserve | In-portal information plus independent external-channel choices. Email, SMS, phone and push are separate and initially off. External channels are preferences, not delivery integrations. |
| M12 | Hapi 5 · Kontributi | Preserve | Zero has equal prominence; never preselect a paid option. No tiers, badges, ranking or paid privileges. No payment is collected in QA; amount validation only. |
| M13 | Hapi 6 · Rishikimi | Preserve | Edit one section without losing other answers. Read back account, applicant, Centre/Point, consents, channels, amount. Final submission is explicit and separate. |
| M14 | Aplikimi u ruajt | Preserve | Show saved only after server acknowledgement — never a green check on failure. On timeout, check for an existing reference before offering another submission. An existing submission is not a new success. |
| M15 | Ruaj ose largohu | Current | Explain exactly what is saved and where; device-scoped draft only. Never claim cross-device draft sync in v27. Consent confirmations are not retained as reusable approval. |

### Member portal

An empty account stays empty — never pad it with invented activity.

| ID | Screen | Status | Required behaviour |
| --- | --- | --- | --- |
| M16 | Kreu | Preserve | Applicant: status, reference and next action above activity content. Member: organization, next meeting, unread messages, open consultations. Never fill an empty account with fictional personal activity. |
| M17 | Historiku i aplikimit | Preserve | Reference, current status, dated public history, reason, next action. Show the public review reason without internal staff notes. Preserve backend state identifiers; normalize Albanian labels. |
| M18 | Profili | Preserve | Approved edit or request options only; no default public exposure. The card is not a certified membership credential. No QR pass, wallet pass or verified badge. |
| M19 | Organizimi im | Current | National, Centre and Point path with a provisional QA marker. Organization changes are reviewed transfer requests. A transfer must not rewrite old votes or audit history. |

### Events and RSVP

Attendance is private. Registration outcomes survive reload.

| ID | Screen | Status | Required behaviour |
| --- | --- | --- | --- |
| M20 | Lista e ngjarjeve | Preserve | Upcoming plus own registrations; retain filters and scroll on return. Distinguish "no events" from "no matches". Attendance is private. |
| M21 | Detaji i ngjarjes | Preserve | Title, date/time with time zone, location, organizer scope, audience, capacity. Detail stays available after registration closes. Calendar and map open only on explicit user action. |
| M22 | Rezultati i regjistrimit | Preserve | Going, waitlist, cancelled, expired and error survive reload. Waitlist must look clearly different from confirmed. Disable duplicate submission while pending; restore after error. |

### Notifications

Lock-screen copy stays generic: "Ke një njoftim të ri."

| ID | Screen | Status | Required behaviour |
| --- | --- | --- | --- |
| M23 | Njoftimet | Preserve | Badges use the actual unread count; empty differs from failed-to-load. Date grouping is useful; no social feed or public reactions. Preference saved, scheduled, sent, delivered and read are distinct. |
| M24 | Njoftimi | Preserve | Opening rechecks access and handles revoked or deleted content. Lock-screen wording stays generic: "Ke një njoftim të ri." Never expose decisions, poll participation or private titles on a locked device. |

### Participation, consultations and ballot

Server time controls deadlines. Eligibility is frozen at poll creation. The ballot is secret.

| ID | Screen | Status | Required behaviour |
| --- | --- | --- | --- |
| M25 | Pjesëmarrja | Proposed | Groups consultations, ideas and volunteering; must be usability-tested. Restricted actions explain the actual missing condition. Capabilities come from the server, not a local badge. |
| M26 | Konsultimet | Preserve | Eligible polls with open/closed status, deadline and participation state. Draft is not closed; scheduled, open, closed, voted, released are distinct. Server time controls deadlines, not the phone clock. |
| M27 | Rregullat dhe e drejta | Preserve | Audience, ballot mode, result-release rule, closing time, eligibility reason. Eligibility is frozen when the poll is created. A snapshotted account still needs active membership when casting. |
| M28 | Fletëvotimi | Preserve | Equal treatment of all options including abstention. This action advances to review; it does not cast the vote. No recommendations, popularity nudges or unequal option styling. |
| M29 | Konfirmimi | Preserve | Explain irreversibility; Back preserves the choice. The final action is explicit and separate. Never queue or auto-submit a ballot offline. |
| M30 | Dëftesa e pjesëmarrjes | Preserve | Server-confirmed participation reference only. A secret-ballot receipt never shows the selected option. Replace the action with the receipt after success. |
| M31 | Rezultatet | Preserve | Hidden, pending independent audit, released, unavailable. After-audit release requires a different authorized identity from the creator. Do not simulate independent approval inside one QA admin account. |
| M32 | Kushtet e pjesëmarrjes | Preserve | Inactive membership, not in snapshot, closed poll, already voted. Give the supported next step, not a dead end. The server atomically consumes eligibility and rejects duplicates. |
| M33 | Idetë e mia | Current | Own submissions with category, title, status and update date. Suggestions are private; publication needs separate consent. A status label is not proof a reply body exists. |
| M34 | Idea e re | Current | Preserve typed text on validation failure. Confirm before abandoning an unsaved composition. Attachments are not implied by the existing text form. |
| M35 | Vullnetarizmi | Current | Available QA opportunities with relevant location or type. Active membership is required for write paths. An applicant sees why the action is unavailable, not a failing form. |
| M36 | Mundësia | Current | "Interest saved" is not acceptance, assignment or confirmed attendance. Keep participation optional; no pressure to volunteer. The server rejects the action if membership status changed. |

### Voluntary contributions

Zero contribution carries equal weight. No tiers, badges, ranking or paid privileges — ever.

| ID | Screen | Status | Required behaviour |
| --- | --- | --- | --- |
| M37 | Historiku i kontributit | Current | Simulated transactions and annual total — mark simulations clearly. QA does not charge a card, settle funds or issue a fiscal receipt. The €2,000 QA value is a test limit, not legal guidance. |
| M38 | Zgjidh kontributin | Preserve | None, €5, €12, €20, custom and cadence with equal membership rights. No bronze, silver or gold; no preferential access or ranking. Contribution cancellation is separate from membership withdrawal. |
| M39 | Dëftesa e kontributit | Launch gate | The current result is a simulation; real confirmation needs integration. Never infer success from returning from a provider. Share and download are explicit choices with a privacy warning. |

### Privacy and account control

Political membership data is sensitive by default.

| ID | Screen | Status | Required behaviour |
| --- | --- | --- | --- |
| M40 | Qendra e privatësisë | Current | Preferences, notices, request history and account controls in one place. Political membership data is sensitive by default. Protected caches clear at logout. |
| M41 | Kërkesë e re | Current | Type, required description for corrections, purpose and what happens next. The correction workflow stores a description; it is not profile editing. Never ask for passwords, codes or payment credentials. |
| M42 | Rishiko dhe dërgo | Current | Read back the request; explicit confirmation. Make no immediate-change claim. Recorded, assigned, completed and restricted are different outcomes. |
| M43 | Ndjekja e kërkesës | Current | Reference, open or in-progress status, outcome and contact path. Visible only to authorized parties. No invented mailbox or response-time promise. |
| M44 | Fshirja e llogarisë | Launch gate | Distinguish login removal, membership withdrawal, data deletion and retention. Apple requires an in-app deletion path; Play requires an external path. Security and privacy owners must approve the policy. |
| M45 | Siguria dhe ndihma | Proposed | Devices, recovery and MFA controls are proposed, not decorative toggles. Current logout and truthful availability only. Support never asks for passwords, codes or identity numbers. |

### Staff workspace

Mobile is for scoped review. Full administration, bulk import and mass export stay on the web.

| ID | Screen | Status | Required behaviour |
| --- | --- | --- | --- |
| A01 | Kreu i stafit | Proposed | Assigned scope, queue counts and latest relevant actions. Keep a persistent "working as" role and geographic scope. Full administration stays on the web. |
| A02 | Radha e aplikimeve | Current | Server-side status and reference-prefix search; paginated list. Opening a case must not lose filters. UI filters do not grant permission. |
| A03 | Shqyrtimi i aplikimit | Current | Detail, public reason, permitted decision and confirmation. On conflict, reload the record rather than overwriting another reviewer. No "approved" toast before the persisted response. |
| A04 | Kërkim anëtari | Current | Minimal relevant fields; status and organizational path. No offline staff registry or bulk personal-data cache. Scope denial removes stale content, not just a button. |
| A05 | Shqyrtim aktivizimi | Current | Human review with mismatch, linked or declined outcome. Membership reference is verified server-side. Decisions are auditable. |
| A06 | Organizimi | Current | Read the hierarchy and assigned scope; not arbitrary role editing. Stable unit identifiers drive authorization, not labels. Invalid or empty assignment fails closed. |
| A07 | Ngjarjet | Current | Compose or review supported event fields and audience. Preview shows the audience path before publication. Creating an event is not evidence a message was sent. |
| A08 | Komunikimi | Current | In-app message, target, preview and explicit publish action. Recipient counts come from a fresh server calculation. A national broadcast needs explicit scope confirmation. |
| A09 | Konsultimet | Current | Question, options, audience, result rule and current open behavior. Poll creation opens the poll and freezes its audience. Do not label this "save draft". |
| A10 | Auditimi i rezultatit | Current | Read counts only as allowed; independent release where supported. The creator cannot approve their own result release. Secret ballot choices are never exposed. |
| A11 | Moderimi i ideve | Current | Scoped private submissions and supported status changes. Replies, assignment and escalation are new capabilities where absent. Only records within permitted scope appear. |
| A12 | CMS | Current | Draft, preview, publication and immutable version context. Later draft editing must not leak to members. Demonstrate denied cross-scope publication. |
| A13 | Rastet e privatësisë | Current | Description, deadline or status and permitted transitions. Access is limited to privacy role holders. No financial operations from this role. |
| A14 | Financa dhe auditimi | Current | Role-specific read views and controlled export entry. No membership decisions from this role. Mass export stays a dedicated web workflow. |


## Interactions and behaviour

### Navigation
- Member: five-tab bar — Kreu, Ngjarje, Njoftime, Pjesëmarrja, Profili. Tab stays highlighted for every screen in its group.
- The application (M08–M15) is a **full-screen flow**: no tab bar, a close affordance that raises the unsaved-work dialog, and a six-segment step indicator.
- iOS: large title below the bar, chevron back. Android: inline 19px app-bar title, arrow back. Do not ship one chrome for both.
- Deep links and protected destinations re-check access on open (M24): handle revoked, deleted and out-of-scope content.

### The seven states — every screen must implement all that apply
1. **Normal** — server-confirmed content.
2. **Loading** — skeletons; nothing reads as confirmed until the server responds.
3. **Empty** — genuinely empty, visually distinct from failed-to-load; no badge, no invented rows.
4. **Error** — validation or server failure; typed input preserved, no action marked complete.
5. **Offline** — persistent banner, cached data labelled as cached. **Never queue a vote, a decision or a payment.**
6. **403 / out of scope** — remove stale protected content from the device, not just the button.
7. **401 session expiry** — preserve destination, do not submit the pending action on return.

### Rules that are easy to get wrong
- Success is shown **only after server acknowledgement**. On timeout, check for an existing reference before offering a second submission (M14, M30, M39).
- Ballot: selecting advances to review; only the confirmation step casts. The receipt never shows the chosen option (M28–M30).
- Results release requires a **different** authorized identity from the poll creator (M31, A10) — do not simulate it in one account.
- Consents are unchecked by default, individually acceptable, and re-confirmed if the step is reopened (M10). Do not animate consent, contribution amount or vote selection.
- Point must belong to the Centre; changing Centre resets Point (M09).
- A transfer must not rewrite old votes or audit history (M19).
- Staff: UI filters never grant permission; the server validates authority and the transition (A02, A03). On a concurrent edit, reload the record rather than overwrite.

### Accessibility and motion
- Minimum touch target 48×48 logical units; body text 16–17 units and must scale with OS text settings.
- Visible focus: 2px accent outline, 2px offset. Never rely on colour alone — pair every status colour with text or weight.
- Honour reduced motion. Transitions explain continuity; a brief step-completed indication is fine, pressure is not.

## State management

Prototype v2 models one shared world; implement the equivalent server-driven state:

| State | Values | Written by | Read by |
| --- | --- | --- | --- |
| `application.status` | none, pending, info, approved, declined | M13 submit, A03 decision | M16, M17, M21, M25, M32, M33, M37 |
| `application.reference` | e.g. VV-APL-24815 | server on submit | M14, M17, A02, A03 |
| `membership.active` | boolean, derived from status | server | every write path and eligibility gate |
| `event.registration` | none, going, waitlist, cancelled | M21 | M20, M21, M22 |
| `poll.participation` | not voted, voted (+ reference) | M29 confirm | M26, M30, M31, M32 |
| `privacy.request` | recorded, assigned, completed, restricted | M42 | M40, M43, A13 |
| `contribution` | amount + cadence | M38 | M12, M37, M39 |
| `staff.scope` | role + unit assignment | server session | every A screen |

Two invariants the prototype enforces and the app must too: **no screen may assert an application status different from `application.status`**, and **no account-scoped list (own ideas, own contributions) may render rows unless `membership.active`**.

Capability flags come from the server, never from a local badge. Protected caches clear at logout.

## Design tokens

Two documents govern the surface: §17 of the mobile handoff and **VV Logo & Design Guidelines (Design Kit v1, 15 September 2026)**, which is the more specific and more recent. Where they differ, the kit wins. Both state the same caveat: these are **proposals, not approved official brand standards**.

| Token | Hex | Use |
| --- | --- | --- |
| ink | #11110F | Primary text |
| paper | #F4F1EA | Page background |
| surface | #FFFFFF | Working surface — cards, fields, tab bar |
| action | #D92831 | Main action and selected navigation **only** — not every label |
| muted | #67645D | Secondary text, labels |
| divider | #D9D4CA | Decorative separators — never the sole visible boundary of an input |
| field border | #8E8A82 | Visible field boundaries (3.88:1 on white) |

Contrast pairs from the kit, valid for these solid colors only: white/action 4.89:1 · ink/paper 16.76:1 · muted/paper 5.23:1 · field border/white 3.88:1 · focus/white 5.55:1. Validate every native state and scaled-text case yourself.

**Three reds exist and must be reconciled deliberately, not silently:** the base stylesheet uses #D92831, landing styles use #D71920, and the source symbol contains #ED1C24. This build uses #D92831 as the app action token and leaves the source symbol's own color untouched.

### Typography (kit §04)

Platform system font, or a reviewed Geist build — the kit does not redistribute font binaries, so document the license before bundling. Full Albanian glyph coverage required (ë, ç), long Centre/Point labels must wrap, and system text scaling must work — no fixed-height text boxes.

| Role | Size / line | Where |
| --- | --- | --- |
| Display | 32 / 38 | Entry screens only (M01) |
| Title | 24 / 30 | Screen titles in the header |
| Section | 20 / 26 | Section and card headings |
| Body | 16 / 24 | All running copy and field text |
| Label / caption | 12–13 | Field labels, metadata, captions |

Essential labels use **sentence case** — no uppercase micro-labels, and captions never carry essential instructions.

### Layout (kit §04)

- 4-unit base, 8-unit rhythm. Phone side padding **20**, card padding **16**, spacing between sections **24**.
- Card corners **12**. Bottom sheets 16 on the top corners.
- Buttons and fields at least **52** high; every touch target at least **48**.
- Safe areas and keyboard clearance are layout inputs, not afterthoughts.

### Header

Light field: paper background, ink title at 24/30 (iOS large-title position; Android puts a 20/26 title inline in the bar row), 13px muted kicker, ink back and close controls at 48×48, a 1px divider under the block. The six-segment application step indicator is ink for reached and #D9D4CA for unreached.

The header is deliberately **not** a dark band: the mark may only sit on a plain white or light neutral field (kit §02), and there is no approved reversed master.

### Components (kit §05)

One primary action per task area, each with default, pressed, loading, disabled and retry variants; loading must prevent duplicate writes. Labels stay visible above fields, errors sit next to their field and preserve entered values, and the keyboard type follows the data. Cards are for a coherent record or action, not decoration. A saved checkmark requires server acknowledgement. Pending-review, approved, waitlisted, declined and unavailable must be visually distinct — red alone cannot explain an error and green alone cannot certify membership.

Build these as variants with documented focus, touch area, text scaling, long content and destructive behaviour: button, text field, search/select, date input, consent checkbox, neutral radio choice, status chip, list row, card, tabs, progress, alert, confirmation sheet, empty and error state.

**Never reward a sensitive decision.** No confetti, popularity counts or preferential styling around consent, contributions or ballot choices. Zero contribution keeps equal visibility; all ballot options get equal treatment.

**In-prototype spec notes:** the grey requirement microcopy inside the phone is annotation, not UI. It is hidden by default and toggled by "Shënime në ekran" on the review board — do not ship those strings as app copy.

## Assets and the logo

Both prototypes now carry the real symbol: `assets/vv-symbol-reference.png`, **extracted from the supplied Design Kit PDF** (1024×960, red on white). It is placed at the kit's rules — original aspect ratio, 40 units wide in the app header and 48 on the entry screen, clear space of 25% of the displayed width on every side, on the paper header field, with "Anëtari Platform Kosovë" set as separate live text beside it. Earlier drafts used an invented red "VV" monogram square, which kit §02 forbids twice; that is gone from both files.

**This raster is a reference, not the production master.** Before release, replace it with:

- `vv-symbol-reference.svg` — the unchanged vector retrieved from Wikimedia Commons on 15 September 2026, credited to Lëvizja VETËVENDOSJE!, CC BY-SA 4.0. It is named in the kit but was not delivered with it; request it from the kit owner. Keep the vector and its attribution together. Do not redraw the symbol from a screenshot and do not alter its geometry or color.
- A transparent PNG conversion of that vector (1024px wide) — a format conversion, not a separate approved variant. The PDF-extracted file shipped here is flattened onto white, so it must not be used on a colored ground.
- `legacy-web-logo-reference-only.png` — the degraded 500×500 web asset, for comparison only, never a production master. The old `public/favicon.svg` K mark must not enter the app.

Placement rules: full original aspect ratio; clear space at least 25% of the displayed symbol width on every side; start at 40 units wide in a phone header and test at 32, 40 and 48. Plain white or light neutral field only — never on a similar red ground and never recolored white without an approved reversed master. Pair it with the platform name as **separate live text**, not as a new logo lockup. No stretch, crop, rotation, outline, bevel, shadow, opacity or animated geometry; never hide the mark after registration.

Copyright licensing is not trademark permission or endorsement — confirm the authorized master and usage rights with the brand owner before public release.

**The app icon is a separate deliverable**: it needs a brand-approved composition, mask-safe area and platform export set. Neither the source symbol nor the legacy favicon is a certified icon master.

Other assets: tab and utility icons are inline SVG on a 24×24 grid (replace with the platform set or Lucide); no photography, illustration or bundled fonts. All names, references, amounts and activity in these files are fictional QA content.

## Web admin portal (proposed, 17 September 2026)

`VV Admin Portal.dc.html` is the desktop counterpart to the scoped staff workspace: full administration that the source document keeps off mobile. Ten areas, all Albanian: **Paneli** (W01), **Aplikimet & anëtarët** (W02, whose import/export entry opens W10 only for finance role holders), **Organizimi & rolet** (W03), **Ngjarjet** (W04), **Konsultimet & auditimi i rezultatit** (W05), **CMS** (W06), **Komunikimi** (W07), **Rastet e privatësisë** (W09, desktop counterpart of A13), **Financa & auditimi** (W10, counterpart of A14), **Regjistri i auditimit** (W08).

W09 and W10 are role-gated at the area level: without the `privacy` or `finance` capability the area renders a 403 block, loads no rows or amounts, and writes the refusal to the audit register (switch to Njomza Rexhepi or Valon Kastrati to see them). W09 identifies members by reference only, allows exactly the transitions recorded → assigned → completed | restricted, and requires a written outcome before closing. W10 is read-only apart from the controlled export request, which needs a dataset, a reason and a recipient and is logged as `finance.export`; zero contribution is listed first with equal weight, and no membership decision is reachable from that role.

Rules the portal enforces in the UI and which the backend must enforce too: privacy and finance are separate roles with no overlap (no financial operation from privacy, no membership decision from finance); permission = role × unit ID (never label), fail-closed on empty assignment; decisions require a public reason and server acknowledgement; the consultation creator cannot release its own result; recipient counts are computed fresh before publish and a national broadcast needs explicit confirmation; every transition (including server refusals) lands in the immutable audit register. Switch "Duke punuar si" in the sidebar to see scope denial behave per role.

Data comes from `demo-data.json` — one fictional dataset shared by the portal, the mobile prototype's narrative and any deck. The **Demo e udhëzuar** button in `VV Mobile v2` runs an 18-step scripted walkthrough that mutates the shared world (submit → staff decision → applicant view → ballot → dark appearance).

`competitor-review.md` records which patterns from Decidim, Consul, Loomio, NationBuilder, Raklet and party-specific apps were adopted, which were rejected and why, each tied to a screen ID.

## Two visual directions

The same screens exist in two surface treatments. Structure, copy, states and behaviour are identical; only colour, type, radius and rules differ. Pick one before build.

| | Original (`VV Mobile v2`, `VV Admin Portal`) | Soft (`VV Mobile v3`, `VV Admin Portal v2`) |
| --- | --- | --- |
| Ink / ground | #11110F on #F4F1EA warm paper | #141B2D on #F3F5F9 cool paper |
| Type | System UI stack | Manrope headings · IBM Plex Sans body |
| Rules | 2 px section, 1 px row, no shadow | 1 px hairline, soft shadow on cards |
| Radius | 12 px fields, 0 px cards and tags | 14 px fields, 16 px cards, pill tags |
| Dark mode | Warm charcoal | Cool navy (#0F1420 / #171E2E) |

Accent red #D92831 (dark #FF5C60) is unchanged in both. The redline rules table above describes the original; under the soft direction, section rules are 1 px and card radius is 16 px — every other value holds.

## Building this as a web presentation

The bundle is static: no build step, no network calls except the Google Fonts link in the soft-styled files.

1. Unzip and serve the folder over HTTP (`npx serve .`, `python3 -m http.server`, or any static host — Netlify, Vercel, GitHub Pages, S3). Opening the files from `file://` breaks `demo-data.json` loading in the admin portal because of browser fetch rules.
2. `index.html` redirects to `Start.dc.html`, the entry page that links every prototype and document.
3. Keep the folder structure intact — `support.js`, `_ds/`, `assets/` and `demo-data.json` are referenced by relative path.
4. For an offline copy (email, USB), any of the `.dc.html` files can be handed over on its own only together with `support.js`, `_ds/` and `assets/`.

Demo credentials are not needed: role switching is a control inside each prototype.

## Files

| File | What it is |
| --- | --- |
| `index.html` → `Start.dc.html` | Entry page for the bundle: opens every prototype and document; serve this at the site root |
| `VV Admin Portal.dc.html` | Web admin portal, 10 areas, role-scoped, shared demo data — original hard-ruled styling |
| `VV Admin Portal v2.dc.html` | Same portal, soft styling (see "Two visual directions") — **the version to present** |
| `demo-data.json` | Fictional QA dataset: organisation, staff, applications, events, polls, articles, broadcasts, privacy requests, finance (simulated), audit |
| `competitor-review.md` | Competitor review with adoption/rejection lists |
| --- | --- |
| `VV Mobile.dc.html` | 59-screen review board with per-screen requirement notes and the state matrix |
| `VV Mobile v2.dc.html` | Connected prototype: 7 journeys, shared cross-role state, native overlays — original styling |
| `VV Mobile v3.dc.html` | Same prototype, soft styling, light and dark — **the version to present** |
| `support.js` | Runtime the HTML files need to render (no product logic) |
| `screens.json` | The screen index (ID, title, status, required-behaviour notes) as data |
| `assets/vv-symbol-reference.png` | The symbol used by both prototypes, extracted from the kit PDF — reference, not master |
| `_ds/` | Stylesheet and bundle the prototypes link for base component classes |
| `VV_Mobile_App_Design_Handoff.md` | The original requirements document — authoritative |
| `VV_Logo_Design_Guidelines.pdf` | Design Kit v1 — logo provenance, placement, color, type, layout and component rules |
| `screens.json` | The 59 screens with status and required-behaviour notes, machine-readable |

Open either HTML file directly in a browser. In the board, switch device, role and state from the top strip; in v2, pick a journey in the left rail and step through it.

## Open dependencies before release

1. Email verification and self-service recovery (M04, M05) — backend not delivered.
2. Payment provider confirmation (M39) — current result is a simulation.
3. Account deletion policy (M44) — Apple requires an in-app path, Play also an external one; needs security, privacy and legal sign-off.
4. MFA, device list and account recovery (M45) — must be functional, not decorative.
5. **Authorized logo master, usage permission and app-icon composition** — the placeholder in these files blocks release; also final Albanian copy sign-off.
6. Dark mode — a complete token and asset pass, not automatic inversion.
