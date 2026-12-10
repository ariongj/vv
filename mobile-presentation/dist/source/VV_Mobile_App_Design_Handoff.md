# VV Mobile Application Design Handoff

Anëtari Platform Kosovë

Prepared for the product design and mobile engineering team

13 September 2026 · Handoff version 1 · Web baseline v27

We want a thoughtful mobile application for membership, local organization and participation. Use the existing platform as the functional baseline. Translate its workflows into a native phone experience while preserving the application history, permissions, consent choices and separation between member and staff access.

The design should make five tasks easy: apply, understand the application status, find the relevant local meeting, read a notification and participate in an eligible consultation. Staff need a focused way to review cases and coordinate their assigned organizational area. A compressed copy of the desktop dashboard is not the intended result.

## Current delivery status

The web QA platform is deployed at https://mediumseagreen-ferret-808197.hostingersite.com/ and exposes member and administrator portals. Its v27 activity pack includes 72 fictional application profiles, 48 fictional members, 16 events and meetings, six polls, 12 CMS items and eight in-portal communications. These are additions, not totals or real adoption figures.

On 13 September, live checks passed for registration, member and admin access, member-to-admin denial, logout revocation and the added event, poll and CMS records. Earlier local regression and workflow checks support the baseline. This is not a native-app test, a full production audit or formal party approval.

## How to use this handoff

“Current” describes inspected v27 behavior. “Preserve” identifies a requirement carried from this project. “Proposed” means a native design recommendation requiring product review. “Launch gate” means a dependency that must be resolved before real use. Screen identifiers are design references, not existing app routes.

The output requested from the team is a complete, connected iOS and Android design specification and prototype, with a component library, interaction states, responsive rules and engineering annotations. No mobile application has been built or approved by this handoff.

<!-- PAGE -->
# 01 Product scope and reading guide

## Design intent

The interface should feel credible, readable and deliberate. Make the next action visible and make its outcome understandable. The user should never have to guess whether a form saved, whether they became a member or whether a vote was accepted. Retain useful familiarity with the current cream, dark-ink and red identity without freezing the web layout.

The member application is the primary native product. Proposed scope for staff is a protected mobile workspace for focused tasks, with full administration still available on the web. Whether staff use a separate binary or a role-gated area is an open product and security decision. Do not silently remove staff requirements or ship all desktop operations on a phone.

| Read this section | Purpose |
| --- | --- |
| 02 to 04 | Roles, organization and proposed navigation |
| 05 to 08 | Access, six-step enrollment, status and member home |
| 09 to 14 | Events, notifications, voting, engagement, contributions and privacy |
| 15 to 16 | Staff coverage and connected review workflows |
| 17 to 19 | Design system and conceptual phone layouts |
| 20 to 22 | Native behavior, engineering boundary and Albanian wording |
| 23 to 26 | Required deliverables, acceptance, decisions and references |

## Hard constraints carried into mobile

- Account creation, application submission and membership approval are different events. Do not congratulate an applicant on becoming a member before approval.
- Contribution amounts of €5, €12 and €20 are voluntary. Zero contribution must remain an equal, visible choice. Never use membership tiers or paid privileges.
- Organizational assignment determines relevant records and communications. UI filters do not grant permission.
- The logo must remain visible, correctly proportioned and consistent across entry, application and portal screens. Obtain approved master assets before official distribution.
- Every step must be complete and rewarding through useful feedback, not pressure, fabricated activity or decorative success.
- Public QA remains fictional. An attractive mobile design does not authorize real political or personal data collection.

<!-- PAGE -->
# 02 Users roles and access

Treat organizational office, account identity and software permission as separate concepts. A person may hold a party office without automatically receiving a matching app role. The actual authority matrix requires party approval.

| Identity or role | Current baseline | Mobile design implication |
| --- | --- | --- |
| Visitor | Public information and public QA events | Read without exposing private member records; clear sign-in and application entry |
| Registered applicant | Own application, history, preferences and permitted public event actions | Home emphasizes status and next step; membership-only actions explain eligibility |
| Active member | Eligible events, ideas, volunteering, member content and polls | Show capabilities returned by the server, not inferred from a local badge |
| Coordinator | Applications, activation, member registry, events, communication, polls and CMS within assigned centres or explicit national scope | Persistent scope label; member identity is not a staff credential |
| Finance | Financial records and authorized exports | No membership decisions or private suggestion access |
| Privacy | Privacy cases and related audit | No financial operations or membership decisions |
| Auditor | Broad read access and eligible release of closed after-audit poll results | Read-only controls; creator cannot approve their own result release |

## Account states to design

Visitor; signed-in applicant without a submission; pending review; additional information requested; approved active member; suspended or inactive member; session expired; access revoked; staff with one role; staff with multiple assigned roles; invalid staff configuration.

Current Hostinger QA uses one server-provisioned administrator identity. It does not implement independently provisioned accounts for every director, neighbourhood or city. Four implemented permission roles are not a complete national staff identity system.

Proposed staff access must use individual accounts, reviewed geographic assignments, strong authentication and auditable actions. Do not distribute a shared administrator password to the design team or external testers. Request approved least-privilege access through the project owner.

<!-- PAGE -->
# 03 Organizational structure and targeting

## The implemented tree

National organization contains Centres, and Centres contain Points. The current QA catalogue has eight Centres and three illustrative Points per Centre. A member selects a municipality and Point during enrollment. Stable unit identifiers, not translated labels, must drive storage and authorization.

Layout reference TREE: National organization > Qendra Prishtinë > Pika Dardani. This is an example path; server permissions control access.

The current Centres are Prishtinë, Prizren, Gjilan, Ferizaj, Pejë, Gjakovë, Mitrovicë and Fushë Kosovë. This is not a complete or verified official registry. Diaspora organization, transfers, multiple affiliations and office-holder assignments require approved requirements and data.

## Selection experience

Proposed screen M09 uses searchable selection in sequence: municipality or Centre, then Point. Do not require geolocation. Reset or flag an incompatible Point when the Centre changes; never silently keep a Point from another Centre. Show the final full path before submission. Provide an honest “not listed” review path only after the backend supports it.

Current web defaults select Prishtinë and a Point. Proposed native behavior should ask for an explicit choice rather than silently assigning a person. This is a deliberate change for product review, not an existing rule.

## Targeting rules

Public events and public CMS items require a national public audience in the current API. Private Centre or Point content appears only to eligible users within its scope. Coordinators cannot publish into another Centre simply by changing a client value.

In staff composers, always show the target path, audience type and visibility together. Recipient counts must come from a fresh server calculation. A national action needs an explicit national assignment; an invalid or empty assignment must fail closed. Do not add inferred-belief, persuasion, vulnerability or behavioural profiling filters.

<!-- PAGE -->
# 04 Proposed mobile navigation

## Member navigation

Use five persistent destinations: Kreu, Ngjarje, Njoftime, Pjesëmarrja and Profili. Keep the current eight web modules reachable. “Pjesëmarrja” groups consultations, ideas and volunteering; voluntary contributions remain available from Profile and contextual home links. This grouping is proposed and must be usability-tested.

| Destination | Screens and content | Entry behavior |
| --- | --- | --- |
| Kreu | M16 Home, M17 Application timeline, relevant CMS updates | Applicant sees status first; active member sees upcoming work |
| Ngjarje | M20 Event list, M21 Event detail, M22 RSVP result | Retain filters and scroll position when returning |
| Njoftime | M23 Inbox, M24 Notification detail | Badges use actual unread count; links recheck access |
| Pjesëmarrja | M25 Participation hub, M26 to M32 Polls, M33 to M36 Ideas and volunteering | Restricted actions explain the actual missing condition |
| Profili | M18 Profile, M19 Organization, M37 to M39 Contributions, M40 to M45 Privacy and account controls | No public member directory or default public profile |

## Entry and staff navigation

Entry screens M01 to M07 cover welcome, sign-in, registration, recovery proposals, activation and session recovery. Enrollment uses M08 to M15 as a contained flow, with its own Back and Close behavior. Staff screens A01 to A14 are a separate, clearly identified workspace.

Native tab switches should preserve each tab’s navigation stack. Opening a push or external link should preserve the intended destination through authentication, then revalidate its availability. Do not take a person to the wrong account’s content after a sign-in switch.

Do not copy the website’s marketing sections into the member home. Keep public explanatory content available through welcome and help. Do not make an eight-item scrolling bottom bar or hide the main action behind a desktop hamburger by default.

<!-- PAGE -->
# 05 Access registration and recovery screens

| ID | Screen | Required behavior and states |
| --- | --- | --- |
| M01 | Welcome | Clear Apply and Sign in actions; environment disclosure; no compulsory carousel |
| M02 | Member sign in | Email and password; show or hide password; pending, invalid credentials, rate limit, network failure |
| M03 | Create account | Name, email, password and required terms confirmation; duplicate-account path; no auto-submission of membership |
| M04 | Verify email | Proposed production capability; pending, expired link, resend restriction and wrong account |
| M05 | Recover access | Proposed production capability; neutral confirmation, expired reset and support escalation |
| M06 | Activate existing membership | Current human-review request using membership reference and account context; pending, mismatch, already linked and declined |
| M07 | Session recovery | Explain expiration; reauthenticate and return safely without submitting a pending action |

## Current behavior to preserve

Hostinger supports application-owned email/password registration and member login, with server-side sessions and throttling. Sites uses a different ChatGPT identity adapter. Do not make ChatGPT sign-in a universal native requirement. The team must select and review a production identity architecture.

QA uses fictional example-domain emails. Email ownership verification, self-service password recovery, production MFA and individual staff onboarding are not complete native-ready services. Show these as required design work with backend dependencies, not as delivered screens.

Allow password-manager filling, appropriate keyboards and accessible password visibility. Never disable paste into passwords or OTP fields. Do not put a password in an application payload, analytics event or draft. Distinguish OS biometric device unlock from server authentication and membership verification.

Registration success means “account created.” The next action resumes enrollment or the originally requested destination. Closing the account form should not submit an application. Switching identity must clear or isolate local drafts before another person sees them.

<!-- PAGE -->
# 06 Six step enrollment specification

Preserve the six-step sequence. Keep one clear primary action near the thumb area, visible above the keyboard. Progress describes the application form, not completion of membership approval.

| ID and step | Content | Validation and interaction |
| --- | --- | --- |
| M08 Llogaria | Signed-in account and terms | Confirm identity; separate account terms from later declarations; offer safe account switch |
| M09 Të dhënat | Name, birth date, organization and contact details | Inline field errors; calendar-valid, non-future birth date; Point must belong to Centre |
| M10 Deklarata | Separate declaration, political-data QA consent and code confirmation | Unchecked by default; readable full text; no bundled consent or celebratory pressure |
| M11 Komunikimi | In-portal information plus separate external-channel choices | Email, SMS, phone and push independent; external options initially off |
| M12 Kontributi | None, €5, €12, €20 or another amount; cadence | Zero has equal prominence; no payment collected in QA; amount validation |
| M13 Rishikimi | Account, applicant, Centre and Point, consents, communication and amount | Edit individual sections without losing other answers; explicit final submission |
| M14 Saved result | Server-created reference and next action | Only show saved after server acknowledgement; existing submission is not a new success |
| M15 Resume or leave | Local progress and safe exit | Explain what is saved and where; never claim cross-device draft sync in v27 |

## Field contract for the design

Current profile fields include first and last name, birth date, municipality, Centre ID, Point ID, address, country, phone, language and optional QA identifier. Identity email comes from the signed-in account. A password is not part of the application submission. The current flow stores a masked test identifier, not a verified national ID.

Production field necessity, age eligibility, identity checks and legal wording require approval. Do not add document scans, camera capture, location collection or a real personal number because they appear typical of an enrollment form. Address and phone input need an approved necessity rule before real-data launch.

<!-- PAGE -->
# 07 Enrollment states and review lifecycle

## Application state model

Current review states include submitted, local review, additional information requested, approved and declined. Suspended, inactive, withdrawn and archived states also appear in the wider membership lifecycle. Preserve backend state identifiers; normalize their Albanian labels in the design rather than inventing transitions.

Layout reference FLOW: Submitted > Local review > Approved > Active status. Local review may also request additional information or decline the application. Transitions require server validation.

New account creation does not grant active-member capabilities. An approved application can establish a membership record; the server determines active membership and poll eligibility separately. The “additional information” case must clearly show the request and supported response route. Do not assume unrestricted inline editing or automatic resubmission exists.

## Save and interruption behavior

The current web draft is account-scoped browser session storage. Passwords and consent confirmations are not retained as reusable approval. Reopened consent steps require confirmation again. There is no proven cross-device application draft service.

Proposed native drafts require encrypted account-bound storage and a reviewed retention policy. If server draft sync is selected, specify version conflicts, signed-out handling, deletion and last-saved time. A failed save must never be represented by a green checkmark.

When final submission times out, check for an existing application/reference before offering another submission. Keep “checking whether your application was saved” separate from failure. The server already prevents duplicate application creation in the QA flow; the native client must use that outcome.

## Prototype scenarios

- Resume after closing the app during step two; switch accounts and prove isolation.
- Reject impossible and future birth dates without clearing valid answers.
- Return from final review to change Point; retain unrelated fields and revalidate.
- Submit once, lose connectivity, reconnect and recover the same reference.
- Display a public review reason without exposing internal staff notes.

<!-- PAGE -->
# 08 Member home profile and organization

## Home screen M16

For an applicant, place current status, reference and required next action above activity content. For an active member, show their organization, next relevant meeting, unread messages and eligible open consultations. Use actual server data; do not fill an empty account with fictional personal actions.

Proposed order: greeting and account context; primary next action; upcoming registered or eligible event; recent unread message; consultation shortcut; published member guidance. Limit simultaneous primary buttons. Do not imply urgency without a real deadline.

| ID | Screen | Required content |
| --- | --- | --- |
| M17 | Application timeline | Reference, current status, dated public history, reason and available next action |
| M18 | Profile | Name and account details with approved edit/request options; status text; no default public exposure |
| M19 | My organization | National, Centre and Point path; provisional QA marker where applicable; support route for errors |

## Profile and membership card

A card may summarize identity and organization, but the current card artwork is not a certified membership credential. Do not invent a scannable QR access pass, Apple Wallet pass, verified badge or official membership entitlement. Such features need an issuer, verification service, revocation and abuse requirements first.

Organization changes should be treated as reviewed transfer requests unless an approved policy allows direct changes. Design submitted, under-review, approved and declined outcomes as proposals. A transfer must trigger server-side recalculation of relevant content; it must not rewrite old votes or audit history.

Provide empty, partially completed, pending-review and inactive versions of Home. Hide sensitive content in app-switcher previews as a proposed native privacy safeguard. If one module fails, retain the other successfully loaded sections and offer a local retry.

<!-- PAGE -->
# 09 Events meetings and attendance

Meetings are represented as events in v27, not a separate meeting-management product. Event records contain title, description, location text, date/time, visibility, capacity, target unit and publication state. Attendance is private.

| ID | Screen | Design requirements |
| --- | --- | --- |
| M20 | Event list | Upcoming and own registrations; text search and useful filters; distinguish no events from no matches |
| M21 | Event detail | Full title, date/time, time zone, location, organizer scope, audience, capacity and description |
| M22 | RSVP outcome | Going, waitlist, cancelled, expired registration and error; persistent state after reload |

## Connected attendance behavior

Current RSVP requests are server-backed. When capacity is reached, the request can enter a waitlist. Cancelling releases the registration and supports the queue workflow. Do not show “confirmed” for a waitlisted member or rely on a stale displayed capacity.

Use one action whose label follows the current state. Disable duplicate submission while pending; restore interaction after an error. If the response is lost, reload the stored RSVP before retrying. Event details remain available when registration has closed.

Proposed additions are calendar export, external map opening and explicit schedule-change notices. Calendar access should be requested only when the user chooses that action; manual organization selection needs no location permission. Display event-local time with a time-zone label, and consider the member’s local time when different. Current web time display follows the browser and should not be copied without a time-zone contract.

Do not assume room booking, video conferencing, live streaming, QR check-in, attendance certificates, recording or minutes approval are implemented. CMS can hold fictional meeting notes, but this is not an integrated minutes workflow.

Test full events, concurrent last-seat requests, cancellation, offline action attempts, changed schedules, inaccessible content and very long Albanian place names.

<!-- PAGE -->
# 10 Notifications and published content

## Inbox screens

M23 lists actual notifications with title, preview, date, unread state and organizational context. M24 opens a notification and its permitted destination. Empty and failed-to-load states must differ. Proposed grouping by date is useful; do not create a social feed or public reactions without approval.

Current in-app campaigns create persistent notification records. External email, SMS and push settings are preferences or simulations, not delivery integrations. Design “preference saved,” “scheduled,” “sent,” “delivered” and “read” as distinct states, and expose only those backed by evidence.

## Native push proposal

Ask for OS permission after explaining a concrete benefit, such as updates to an existing registration. Refusal must not prevent use of the inbox. Separate the app’s channel preference from the operating system’s permission. Include allowed, denied, disabled in app, provider unavailable and token-expired states.

Default lock-screen wording should be generic, such as “Ke një njoftim të ri.” Do not expose membership, application decisions, poll participation or a private meeting title on a locked device. Opening a notification reauthenticates where necessary, rechecks access and handles revoked or deleted content.

## CMS reader behavior

Published member content is selected by audience and version. The member reads the published version, not a newer unpublished draft. Provide readable article typography, revision date, optional attachments only when supported, safe external links and an unavailable-content state.

Preserve Centre and Point boundaries on list, detail, search and deep-link access. A cached article may become inaccessible after a role or organization change. Proposed caching must clear or lock protected content when authorization is revoked.

Proposed analytics should measure technical delivery and task completion only after privacy approval. Do not record notification bodies, political preferences or inferred persuasion profiles.

<!-- PAGE -->
# 11 Consultations and voting

| ID | Screen | Essential behavior |
| --- | --- | --- |
| M25 | Participation hub | Clear routes to consultations, ideas and volunteering |
| M26 | Consultation list | Eligible polls, open or closed status, deadline and participation status |
| M27 | Rules and eligibility | Audience, ballot mode, result-release rule, closing time and eligibility explanation |
| M28 | Ballot | One option including abstention where configured; equal treatment of alternatives |
| M29 | Confirmation | Explain irreversibility; Back preserves choice; final action is explicit |
| M30 | Receipt | Server-confirmed participation reference; no selected option on a secret-ballot receipt |
| M31 | Results | Hidden, pending independent audit, released or unavailable states |
| M32 | Eligibility or conflict | Inactive membership, not in snapshot, closed poll or already voted; supported next step |

## Rules to preserve

The current system freezes eligible accounts when a poll is created. Later approvals do not automatically add voters. A snapshotted account still needs active membership when casting. The server atomically consumes eligibility and rejects duplicate votes.

For secret ballots, participation and the selected option are separated in storage and audit. This is an implementation property, not a certification of election secrecy or resistance to all correlation attacks. Do not log selected options, store them in analytics, or put them in notifications.

Current result modes are after close and after audit. After-audit release requires a different authorized identity from the creator. Switching roles within Hostinger’s single QA admin account does not make a second person. Do not simulate successful independent approval in that account.

Draft is not closed. Scheduled, open, closed, voted and released are distinct concepts. If submission times out, check participation before retrying. Never queue or automatically submit a ballot offline. Do not add recommendations, popularity nudges, confetti tied to an option or unequal option styling. Statutory elections need separate governance and independent review.

<!-- PAGE -->
# 12 Ideas and volunteering

## Ideas screens M33 and M34

M33 lists the member’s own submissions with category, title, status and update date. M34 supports composition, review, submission and later status. Current suggestions are private; public anonymized publication requires separate consent and a supported workflow.

Show submitted, in review and answered states without inventing a substantive answer. A status label is not proof that a reply body exists. Do not convert ideas into a public discussion board, direct-message system or popularity ranking.

Preserve typed text on validation failure. Offer a clear confirmation before abandoning an unsaved composition. Proposed attachment support requires file limits, scanning, retention, access rules and a backend service; it is not an implied part of the existing text form.

## Volunteering screens M35 and M36

M35 lists available QA opportunities and their relevant location or type. M36 shows the opportunity and the member’s recorded interest. “Interest saved” is different from acceptance, a shift assignment or confirmed attendance.

Active membership is required for the current idea and volunteering write paths. An applicant should see why the action is unavailable and a link to application status, not an enabled form that fails only at the end.

## Required prototype states

- No opportunities, no own submissions and filtered results with no matches.
- Eligible and ineligible users using the same destination.
- Server rejects an action after membership status changes.
- Save fails, retry succeeds and the list shows exactly one stored item.
- A long private suggestion remains readable without exposing it in a notification preview.

A staff moderation view must show only records within its permitted scope. Proposed replies, assignment, escalation and publication review should be marked as new capabilities where absent. Keep participation optional and avoid pressure to volunteer or publish personal opinions.

<!-- PAGE -->
# 13 Voluntary contributions

| ID | Screen | Current and proposed distinction |
| --- | --- | --- |
| M37 | Contribution history | Current simulated transactions and annual total; mark simulations clearly |
| M38 | Choose contribution | None, €5, €12, €20, custom amount and cadence; equal membership rights |
| M39 | Confirmation or receipt | Current simulation result; proposed real provider confirmation requires integration |

## Nonnegotiable presentation

No bronze, silver or gold tiers, preferential access, upgraded membership badges or ranking by contribution. A person contributing nothing retains equal membership rights. Do not preselect a paid option to improve conversion. Contribution cancellation and membership withdrawal are separate actions.

The web QA flow records simulations; it does not charge a card, transfer money, settle funds, issue a fiscal receipt or operate recurring billing. The €2,000 value in QA is a configured test limit, not verified legal guidance. Do not repeat it in the native app as law.

## Proposed real payment experience

Before designing a production payment sheet, obtain approved rules on contributor eligibility, accounting classification, limits, payment provider, recurring authorization, refunds and cancellation. The payment and app-store approach requires specialist review; this document does not select an in-app purchase or external payment policy.

If enabled, design amount review, provider handoff, authentication, processing, confirmed receipt, failed payment, unknown outcome, cancellation and reconciliation-pending states. Never store card details in the app or infer success from returning from the provider. Server-confirmed payment state governs the result.

A native share/download action must use an explicit user choice. It should warn when a document contains private information and should not automatically save sensitive receipts to shared photo storage. QA receipt and CSV browser-download completion remains an open baseline verification item; native file opening and sharing need separate device tests.

<!-- PAGE -->
# 14 Privacy account control and support

| ID | Screen | Required experience |
| --- | --- | --- |
| M40 | Privacy centre | Preferences, notices, request history and account controls |
| M41 | Request composition | Type, required description for corrections, purpose and what happens next |
| M42 | Review and submit | Read back the request; explicit confirmation; no immediate change claim |
| M43 | Request tracking | Reference, open or in-progress status, outcome and supported contact path |
| M44 | Account deletion | Proposed production request and confirmation flow; separate from membership withdrawal |
| M45 | Security and support | Proposed devices, recovery and MFA controls; current logout and truthful availability |

The current correction workflow stores a description and exposes it to authorized privacy staff. It is not automatic profile editing, legal erasure fulfillment or a complete account-deletion service. Explain whether a request was recorded, assigned, completed or restricted; these are different outcomes.

Proposed account deletion must distinguish login removal, membership withdrawal, data deletion and retention obligations. Security and privacy owners must approve the policy and any exceptions. Apple requires an in-app deletion path for apps that create accounts; Google Play also requires an applicable external deletion request path. Check current store rules at submission [S1, S2].

Design support without asking for passwords, authentication codes, full identity numbers or payment credentials. Use an approved contact destination; do not invent a mailbox or response-time promise. A QA privacy request is not a replacement for a production support service.

Treat political membership data as sensitive. Proposed safeguards include account-bound encrypted local storage, generic lock-screen notifications, protected app-switcher previews, explicit exports and clearing protected caches at logout. Staff MFA and recovery must be operational, not decorative toggles. The known historical session-secret exposure remains an unresolved launch risk; no secret is included in this handoff.

<!-- PAGE -->
# 15 Staff mobile workspace coverage

These screens preserve the breadth of administration while keeping phone tasks focused. Full spreadsheets, bulk operations and complex analysis can remain on the web. This is a proposed division of work, subject to approval.

| ID | Screen | Phone task and restriction |
| --- | --- | --- |
| A01 | Staff home | Assigned scope, queue counts and latest relevant actions |
| A02 | Application queue | Server-side status and reference-prefix search; paginated list |
| A03 | Application review | Detail, public reason, permitted decision and confirmation |
| A04 | Member lookup | Minimal relevant fields; status and organizational path |
| A05 | Activation review | Human review, mismatch, linked or declined outcome |
| A06 | Organization | Read hierarchy and assigned scope; not arbitrary role editing |
| A07 | Event management | Compose or review supported event fields and audience |
| A08 | Communication composer | In-app message, target, preview and explicit publish action |
| A09 | Consultation management | Question, options, audience, result rule and current open behavior |
| A10 | Result audit | Read counts only as allowed; independent release where supported |
| A11 | Ideas moderation | Scoped private submissions and supported status changes |
| A12 | CMS | Draft, preview, publication and immutable version context |
| A13 | Privacy cases | Description, deadline/status and permitted transitions |
| A14 | Finance and audit | Role-specific read views and controlled export entry |

Keep a persistent “working as” role and geographic scope. Switching among already assigned roles is not permission creation. If the role changes, clear previous protected data before loading the new scope. Permission denial must remove stale content, not merely hide a button.

No public tester may select an admin role during sign-up. Individually provisioned staff identities and their assignment lifecycle are production work. Bulk imports, capacity plans, finance reconciliation, security configuration and mass export need dedicated web workflows unless explicitly brought into mobile scope.

<!-- PAGE -->
# 16 Connected staff journeys

## Review an application

A01 queue count opens A02 with the same scope. A02 opens A03 without losing filters. A03 shows the current stored status and only permitted transitions. Staff enter a meaningful public reason, review the consequence and confirm. The server validates authority and transition, saves history and updates the applicant’s visible status. On conflict, reload the current record rather than overwriting another reviewer.

The mobile prototype must show a second reviewer changing the case, a revoked assignment, an invalid decision and a network timeout. Do not display an “approved” toast before the persisted response. Never automatically approve real membership through an AI or UI shortcut.

## Publish a meeting and notification

A07 captures title, description, date/time, location, capacity, visibility and organizational target. Preview shows the audience path. Publication makes the event available to the intended member view. A08 is a separate communication step; creating an event is not evidence that a message was sent.

The current in-app campaign path persists notifications. External channels must show unavailable or simulated behavior until integrated. A proposed audience preview should show counts without listing unnecessary personal details. A national broadcast requires explicit scope and consequence confirmation.

## Publish content

A12 creates a draft with language, public/member surface and target. Preview uses the intended phone typography. Publish points readers to the published immutable version. Later draft editing must not leak to members. Demonstrate Centre-level and national versions with denied cross-scope publication.

## Manage a consultation

Current poll creation opens the poll and freezes its audience. Do not label this action “save draft” or assume a pre-opening approval stage already exists. A richer draft, preview, schedule and approval flow is proposed backend work. After close, an independent authorized auditor may release after-audit results; the creator’s identity must remain visible to that decision logic without exposing secret ballot choices.

<!-- PAGE -->
# 17 Visual system and component requirements

## Brand and typography

Use the current palette as a starting reference, not an approved brand manual: ink #11110F, paper #F4F1EA, white #FFFFFF, concept red #D92831, line #D9D4CA and muted #67645D. Other web styles override some values; the native library must consolidate tokens and validate contrast. The existing logo file is public/vv-logo.png. Obtain authorized vector and app-icon masters before release.

Proposed native typography uses platform-friendly text styles with Albanian glyph coverage. Body text should begin around 16 to 17 logical units and scale with accessibility settings. Do not reproduce oversized landing-page headings inside forms or use all-caps microcopy as essential instructions.

| Component family | Required variants |
| --- | --- |
| Navigation | Tab, pushed detail, back, close, protected destination, deep-link recovery |
| Inputs | Empty, focused, filled, disabled, error, helper text, long value, autofill |
| Selection | Single option, multi-choice consent, searchable Centre/Point, date, amount |
| Actions | Primary, secondary, destructive, pending, disabled, success and retry |
| Records | Event, notification, application, poll, CMS article, privacy case |
| Feedback | Inline validation, persistent success, offline banner, permission explanation |
| Overlays | Confirmation sheet, filter sheet, unsaved-work dialog, full-screen flow |

Use an 8-unit spacing rhythm with 4-unit adjustments as a proposal. Target at least 48 by 48 logical units for important controls; Android recommends 48dp touch targets [S3]. Respect platform conventions rather than copying web pixels. Provide visible focus and descriptive accessibility labels; do not rely on color alone.

Transitions should explain continuity. A brief step-completed indication can be rewarding without delaying progress. Honor reduced motion and text scaling. Do not animate consent acceptance, contribution amount or vote selection in ways that pressure a decision. Dark mode is a design decision requiring a complete token and asset pass, not automatic color inversion.

<!-- PAGE -->
# 18 Conceptual home and enrollment layouts

These low-fidelity layouts illustrate information priority, not final artwork or approved pixels. All sample identity and activity content is fictional. The design team should explore visual treatments without changing the workflow contracts.

Layout reference WIREFRAMES_HOME: Home shows the greeting, application status and reference, Centre and Point, upcoming QA meeting and inbox, followed by a status action and tab navigation. Enrollment shows Back and Close, step 2 of 6, identity fields, Centre and Point selection and a Continue action.

## Layout notes

Home keeps the relevant next action above optional content. Applicant and active-member variants use the same shell but different priorities. An empty account must not receive an invented notification badge.

Enrollment keeps progress and a meaningful heading visible, but does not use the desktop side rail. Field labels remain outside inputs, errors sit beside their fields and the primary action moves above the keyboard. Back preserves answers. Close opens a clear save-or-leave explanation.

A preview of the selected Centre and Point can make the step feel rewarding. It must not look like an issued official membership card. User-entered names should wrap naturally, and every bottom control must remain reachable with large text and screen-reader navigation.

<!-- PAGE -->
# 19 Conceptual event and ballot layouts

These proposals use the existing event and consultation data. They do not add maps, live video, QR attendance, recommendations or new voting rules.

Layout reference WIREFRAMES_ACTIONS: Event detail shows title, time and place, audience, stored RSVP state and the applicable registration action. Ballot shows rules, one neutral question, equal-weight options including abstention, and a Continue to confirmation action. Casting happens only in the later confirmation step.

## Interaction notes

The event action reflects the stored state: register, waitlisted or cancel registration. Detail content includes actual audience, capacity and location. Avoid claiming a free place based only on a cached count. A waiting-list result must be visibly different from confirmed attendance.

The ballot presents equal-weight choices and the result rule before confirmation. The first action advances to review; it does not cast the vote. The final confirmation explains that the submitted vote cannot be changed. Back is available before casting. After success, replace the action with the participation receipt.

An interrupted submission must resolve through the server’s participation state. Never show a second editable ballot after a successful cast merely because the animation or acknowledgement was lost. Secret-ballot choices must not appear in screenshots used for support, logs or notification previews.

<!-- PAGE -->
# 20 Native capabilities and offline policy

The app needs native navigation, secure lifecycle handling and accessible controls. A WebView wrapper alone does not resolve authentication, permissions, offline state or store readiness. React Native is a reasonable candidate because the current product uses React and TypeScript, but framework selection is an engineering decision, not a requirement established by this handoff.

| Capability | Proposed behavior | Dependency |
| --- | --- | --- |
| Authentication | System-approved login flow and secure token/session storage | Reviewed native identity contract; web cookies are not automatically a mobile API |
| Push | Generic preview and authorized deep link; user can decline | APNs/FCM or approved provider, consent and token lifecycle |
| Biometrics | Optional device unlock of an existing session | Keychain/Keystore design; never a substitute for server membership checks |
| Calendar and maps | User-initiated add/open action | Event time-zone and location contract; minimal permissions |
| Files | User-initiated native share/open with privacy warning | Authorized download, retention and device verification |
| App lifecycle | Recover after interruption, expired session and process termination | Persisted navigation and account-bound draft policy |

## Recommended offline rules

Public help can be cached with a last-updated date. Protected content caching needs explicit privacy approval, expiry and revocation handling. The initial default should be no offline staff registry or bulk personal-data cache.

Show cached data as cached. Draft editing may be local if protected and clearly labelled. Do not queue votes, membership decisions, payments, publications or outbound communications for automatic submission. Reconnect, reload authority/current state and ask for a new confirmation when consequences may have changed.

Network errors must preserve user-entered text without falsely marking an action complete. Design airplane mode, slow connection, process kill, background return, clock drift and sign-out on another device. Server time controls deadlines and eligibility; the phone clock is not authoritative.

<!-- PAGE -->
# 21 Backend handoff and data contracts

The existing platform is Vinext, React and TypeScript. Hostinger runs a managed Node application with persistent SQLite outside the replaceable checkout; Sites uses Cloudflare D1. The environments have separate authentication adapters and data. Do not assume the two domains share accounts or databases.

| Current contract | Use in v27 | Native requirement |
| --- | --- | --- |
| /api/hostinger-auth | Registration, login and logout with server sessions | Review native authentication and recovery; never copy secrets into the app |
| /api/demo?scope=member | Own account, history, notifications, events, preferences and related state | Typed, versioned response with field minimization and capability flags |
| scope=voting | Eligible polls, options, participation and permitted results | Explicit deadlines, ballot mode, eligibility and uncertainty handling |
| scope=admin | Role-scoped bounded lists and counters | Keep cursor pagination, scoped search and conflict behavior |
| scope=cms and scope=activation | Content management and activation records | Preserve audience/version and human-review contracts |
| POST /api/demo | Named actions for connected QA workflows | Do not adopt an unversioned demo endpoint as a production mobile API |

Core identifiers include user, application, membership, organization unit, event, RSVP, poll, option, eligibility record, receipt, notification, content/version and privacy request. Preserve stable identifiers across clients. A label or displayed Centre name is not an authorization key.

Specify 401 session expiry, 403 denial, 409 conflict or duplicate state, 422 validation and 429 rate limiting. The actual QA payloads may not yet expose all desired machine-readable error details; improving that contract is engineering work. No secret values, access tokens or private records belong in Figma annotations.

Before native implementation, define a versioned API specification, capability matrix, server timestamps, pagination envelopes, idempotency rules, conflict versions, upload/download authorization and retention behavior. The 400,000-record and 50,000-ballot-session figures remain unverified engineering targets. Do not load the full registry onto a phone or claim that current hosting is capacity-certified.

<!-- PAGE -->
# 22 States accessibility and Albanian wording

Every screen needs realistic loading, empty, partial-data, success, validation, denied, expired-session, offline and server-failure states where applicable. A stale or failed response must not overwrite a confirmed local draft or a newer server state.

| Situation | Suggested Albanian wording | Required meaning |
| --- | --- | --- |
| Application saved | Aplikimi u ruajt. Referenca jote është… | Saved request, not official membership |
| Draft stored locally | Drafti u ruajt në këtë pajisje. | Not cross-device sync; use only if true |
| Unknown submission | Po kontrollojmë nëse kërkesa u ruajt. | No automatic duplicate submission |
| Waitlist | Je në listën e pritjes. | Not confirmed attendance |
| Ineligible poll | Nuk ke të drejtë pjesëmarrjeje në këtë konsultim. | Show approved reason and status route |
| Vote saved | Vota u regjistrua. Ruaje referencën e pjesëmarrjes. | No disclosure of the secret selection |
| Contribution | Kontribut vullnetar. Të drejtat mbeten të njëjta. | No tier or privilege |
| Expired session | Seanca përfundoi. Hyr përsëri për të vazhduar. | Preserve safe destination, not authorization |

These strings are proposed content for review. The current product is Albanian-first. Additional app languages require a complete translation scope, including errors, accessibility labels, dates, notifications and store listings. A language preference field does not prove a translated interface exists.

Use real Albanian diacritics and consistent Qendra, Pika, Aplikimi and Kontribut vullnetar terminology. Format date/time explicitly and avoid ambiguous numeric dates. Label long identifiers and allow safe copying without exposing them by default in previews.

Design and test with VoiceOver and TalkBack, large text, reduced motion, high contrast, screen magnification and switch/keyboard access where relevant. Apple’s guidance emphasizes adapting to user accessibility settings [S4]. Announce field errors and saved outcomes. Keep focus in modal flows and return it meaningfully after dismissal. No essential state may depend on red versus green alone.

<!-- PAGE -->
# 23 Required design deliverables and acceptance

## Design team package

Deliver an editable Figma file or the team’s agreed equivalent, organized into foundations, components, member flows, staff flows, states, prototypes and handoff notes. Use the M and A screen IDs in frame names. Include component variants, layout constraints, token definitions, icon sources and export-ready approved assets.

Provide connected prototypes for new enrollment, returning applicant, active member RSVP, waitlist cancellation, consultation voting, privacy correction and scoped staff review. Use fictional content from the QA pack. Include a compact change log separating preserved behavior, proposed improvements and unresolved dependencies.

Target iOS and Android phone frames, including a small 360-wide Android reference and a 390-wide reference. Also test larger text and smaller effective content widths; existing 320px web tests do not certify native behavior. Produce platform-specific navigation and keyboard annotations instead of treating frames as interchangeable screenshots.

## Acceptance scenarios

| Scenario | Pass condition |
| --- | --- |
| New applicant | Six steps, valid data, explicit review, one stored reference and clear status |
| Resume and account switch | Correct account-owned draft; no leaked fields; required consent reconfirmed |
| Scoped staff | Denied cross-centre access on list, detail, action and deep link |
| RSVP | Confirmed/waitlist/cancelled states survive reload; no duplicate registration |
| Ballot conflict | One participation record; secret choice hidden; unknown outcome reconciled |
| CMS and notification | Only authorized published content appears; drafts and private targets do not leak |
| Privacy request | Description reviewed, stored and visible only to authorized parties |
| Native interruption | Back, keyboard, offline, process kill and expired session have intentional outcomes |
| Accessibility | Readable scaled text, meaningful focus, labelled controls and usable touch targets |

Review in this order: workflow correctness, role/data safety, content accuracy, navigation and accessibility, visual refinement, then engineering readiness. Product approval of a visual direction is not proof that a backend integration or native build works.

<!-- PAGE -->
# 24 Decisions dependencies and launch gates

| Decision | Proposed owner | Required resolution |
| --- | --- | --- |
| Native scope | Product owner with design lead | Member app first; confirm staff workspace scope and app packaging |
| Identity and recovery | Engineering and security | Individual accounts, verification, MFA, device/session revocation and recovery |
| Party organization | Authorized party operations | Official Centre/Point registry, office-to-role mapping, transfers and diaspora |
| Membership policy | Party and privacy/legal owners | Required fields, age/eligibility, review, decline, appeal and withdrawal |
| Brand and content | Authorized brand owner | Name/logo permission, icon assets, final wording and languages |
| Payments and messaging | Finance, privacy and engineering | Provider approval, consent, settlement/cancellation and delivery evidence |
| Voting governance | Authorized governance and security owners | Eligibility rules, independent review, secrecy model and disputes |
| Data operations | Engineering and privacy | Retention, encryption, backups, restore, monitoring and capacity testing |

## Recommended delivery sequence

First, approve flows and role boundaries using fictional prototypes. Next, validate the native authentication/API approach with a thin working slice. Then implement enrollment and status end to end, followed by events/inbox, participation, privacy and selected staff workflows. Enable external providers only after their contracts and operational checks pass.

App-store preparation requires the authorized publishing organization, appropriate developer accounts, privacy policy, data disclosures, account deletion paths, support contact, age/content declarations, permission explanations and working review access. Recheck current Apple and Google rules before submission [S1, S2, S5]. Do not use QA records as real promotional engagement or screenshots implying official endorsement.

Existing release evidence does not close production security or governance gates. Known outstanding items include historical session-secret exposure, incomplete real-provider and identity services, individual staff provisioning, native file handling, independent voting review, off-site restore and national-scale load validation. Secret rotation was previously deferred by the owner; this handoff does not authorize changing it or disclose its value.

No new mobile technology, provider, policy, release date or budget is approved here. Design can proceed with explicit assumptions; consequential decisions above must be signed off before implementation depends on them.

<!-- PAGE -->
# 25 Reference package and traceability

## Current web references

Website: https://mediumseagreen-ferret-808197.hostingersite.com/

Member access: https://mediumseagreen-ferret-808197.hostingersite.com/login

Staff access: https://mediumseagreen-ferret-808197.hostingersite.com/login?mode=admin

Release marker: https://mediumseagreen-ferret-808197.hostingersite.com/release.json

Alternative Sites QA: https://anetari-platform-kosove.ariongj.chatgpt.site/

Baseline source commit: 2806fa494e7fee731048c87f405c30616784441a. Hostinger deployment branch commit begins d6a7474b. The latter wraps the source archive; it is not a different product baseline. Release dates and QA findings in this handoff are point-in-time evidence from 13 September 2026.

## Source files for engineering

Use VV-FULL-PROJECT-v27-2026-09-13.zip, provided separately by the project owner. SHA-256: 2ca8c0cbeb40527089ab610baf7b8b7e73484a329aa85933154020482b3480a1. Do not include PRIVATE_ACCESS, live databases, secrets or real user exports in the design-team package.

| Reference | What it governs |
| --- | --- |
| ApplicationWizard.tsx and lib/birth-date.ts | Six steps, field checks, account-scoped draft and submission |
| PortalClient.tsx and MemberEvents.tsx | Member modules, eligibility and event interactions |
| AdminClient.tsx, VotingAdmin.tsx, CmsAdmin.tsx | Staff navigation, roles, poll rules and publishing |
| app/api/demo/route.ts and app/chatgpt-auth.ts | Server actions, access checks and identity boundary |
| lib/organization.ts and lib/qa-activity.mjs | Illustrative tree and connected fictional activity |
| docs/QA_RELEASE_V25.md through QA_ACTIVITY_V27.md | Changes, evidence and unresolved QA limits |

<!-- PAGE -->
# 26 Platform guidance and source boundaries

The references below inform proposed native behavior. They do not certify the existing web platform or the future application. Engineering should check the current platform rules again when implementation and store submission begin.

## External guidance checked for this handoff

[S1] Apple account deletion: https://developer.apple.com/support/offering-account-deletion-in-your-app

[S2] Google Play account deletion: https://support.google.com/googleplay/android-developer/answer/13327111?hl=en

[S3] Android accessibility and touch targets: https://developer.android.com/guide/topics/ui/accessibility/views/apps-views

[S4] Apple accessibility guidance: https://developer.apple.com/design/human-interface-guidelines/accessibility

[S5] Apple review guidelines: https://developer.apple.com/app-store/review/guidelines/

These sources support platform guidance, not party authorization or legal compliance. The project owner must provide the approved current party documents and brand masters.

## How the team should use this document

Treat the Current items as a web baseline to inspect, Preserve items as product constraints, Proposed items as design recommendations, and Launch gates as unresolved dependencies. Record the decision owner and approval before replacing an assumption with a production requirement.

Use the screen IDs to connect design frames, prototype paths, engineering tickets and QA evidence. Review this document together with the live fictional-data environment and the v27 source package; never copy private access files into a shared design workspace.
