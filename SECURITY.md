# Security policy for this concept

The repository is a private fictional-data demonstration. Do not enter real membership, identity, political-affiliation, contact, payment or staff information.

## In scope

- Authentication and authorization boundaries.
- Municipal/geographical access controls.
- Sensitive-data storage, encryption and logging.
- Consent, messaging and export authorization.
- Contribution-limit, webhook, refund and reconciliation integrity.
- Upload, QR-token, session and audit-log security.

## Prohibited

- Public member lookup or directory.
- Scraped political-contact lists.
- Psychographic, persuadability, loyalty, vulnerability or inferred-belief scores.
- Raw card data, CVV, authentication tokens or full identity numbers in logs.
- Automated final membership decisions.

## Implemented controls

These describe what the code does today. They are QA-grade controls for fictional data, verified by `pnpm test` and `pnpm run test:integration`, and are not a certification.

### Response headers

`proxy.ts` runs before every page, API route and public file in both runtimes.

- Pages receive a content security policy built around a fresh nonce for each response: scripts run only from this origin with that nonce, there is no `unsafe-inline` or `unsafe-eval` for scripts, framing is refused, `base-uri` and `object-src` are `none`, and forms may post only to this origin. Inline `style` attributes remain allowed because several components size progress bars that way. Development mode uses a relaxed policy so hot reloading works.
- API responses receive `default-src 'none'`, `Cache-Control: no-store` and `Cross-Origin-Resource-Policy: same-origin`. Every answer under `/api` is JSON with an Albanian sentence: an unknown address gets a JSON 404, a method an address does not take gets a JSON 405 with an `Allow` header, and `OPTIONS` names only the methods that work.
- Both receive `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, a `Permissions-Policy` that switches off camera, microphone, geolocation, payment and similar features, `Cross-Origin-Opener-Policy: same-origin` and, outside development mode, `X-Frame-Options: DENY`.
- `Strict-Transport-Security` is sent whenever the request arrived over HTTPS or `PUBLIC_APP_URL` is an HTTPS address. The Node entry adds it, with `nosniff`, to build assets as well.
- Pages are served `no-store`, the not-found page included, since every page carries the signed-in person's name. Public files such as icons keep their own short caching. Fingerprinted build assets under `/_next/static/` are served `immutable` for a year. On Cloudflare the asset store answers those files before the worker runs, so their headers come from the generated `dist/client/_headers` file.

### Cross-site requests

- The proxy refuses any request with a write method that a browser marks as coming from another site (`Sec-Fetch-Site`) or whose `Origin` does not match the deployment. Clients that send neither header, such as command-line tools, are not browsers carrying a victim's cookie and are let through.
- The sign-in endpoint is stricter: it requires positive same-origin evidence and a JSON or same-origin form body before it reads anything, and it reads at most 8 KB, counting the bytes as they arrive rather than trusting `Content-Length`. The Node entry refuses any request body above 128 KB before it reaches the application, chunked uploads included. A page on another site therefore cannot sign a visitor into an account of the attacker's choosing or sign them out.
- The session cookie is `SameSite=Strict`.
- The member app (`mobile-app/`) is the one client that may sign in without same-origin evidence. It names itself with the header `x-anetari-client: app`, and only a request that carries that header and neither `Sec-Fetch-Site` nor `Origin` counts as the app. Every browser adds one of those to a cross-site write, so a page on another site cannot pass as the app. The app must send JSON; a form post with the app header gets 415.
- A sign-in or registration form sent without script is answered with a redirect. Its address names only the kind of refusal and, when one answer was refused, that field's name from a fixed set (`field=email`); nothing the visitor typed is put in it, and the page shows a fixed sentence for each kind and field, so a crafted link cannot put its own words on the page. The landing card's registration returns to the card, every other form to `/login`.
- A return path after sign-in must be a path inside this site. It is normalised before it is checked, so a value such as `/.//other.example` or one containing a backslash cannot become a redirect to another host.

### Accounts and sessions on the Node runtime

- Passwords are stored as PBKDF2-HMAC-SHA256 with 600,000 iterations and a random salt for each account. Hashes created with the earlier work factor are upgraded the next time their owner signs in. New passwords need at least twelve characters with mixed character classes.
- A sign-in attempt for an unknown address performs the same derivation as a wrong password and returns the same message and status, so neither the answer nor its timing reveals whether an account exists.
- Registration does reveal it, deliberately: an address that already has an account gets 409 with "Kjo llogari ekziston. Përdor hyrjen për të vazhduar.", so a person who forgot they registered is sent to sign in instead of being left guessing. Anyone can therefore learn whether an address is registered by trying to register it. That is accepted for this concept because every attempt, the refused ones included, is charged to the registration limit below before the address is looked up, so one visitor address can test at most 12 addresses an hour and all visitors together 80. The integration run checks both sides: the duplicate registration gets 409 while an unknown and a known address answer sign-in alike, and after one registration from a visitor address, twelve more attempts from it at once yield eleven accounts and one 429. A deployment that must not reveal registered addresses would answer registration the same way in both cases and confirm by email.
- Failed sign-ins are counted in a fifteen-minute window and block for twenty minutes: 7 for one account from one visitor address, 30 for one account from all addresses together, and 40 from one visitor address across all accounts. A visitor who guesses the administrator's password therefore blocks themselves long before they block the administrator.
- Registration accepts fictional `@example.com` and `@demo.example.com` addresses only and is limited to 12 attempts an hour from one visitor address, 80 attempts an hour overall and 1,000 accounts in total. Every attempt that passes the form checks (address domain, name, password strength) is charged before any existence check or password hashing, including those then refused because the address is taken. A request refused for its form is answered before the limit and before any lookup, so it reveals nothing about existing accounts.
- A session is a server-side record with a random identifier plus a cookie holding an HMAC-SHA256 signed payload that refers to it. The cookie is named `__Host-vv_session` and is `HttpOnly`, `Secure`, `SameSite=Strict`, host-only and valid for twelve hours. Signing out revokes the server record, so a copied cookie stops working, and a cookie whose signature does not verify is ignored. Administrator sessions are additionally bound to the current administrator address and password and end when either changes. The server revokes them when it starts under the new value and whenever one is presented, so setting the earlier password again does not revive them.
- The administrator is the single address in `VV_QA_ADMIN_EMAIL`; it cannot be registered publicly. It is staff, never a member: the data API refuses it every member action (applying, activating, ideas, event registration, volunteering, contributions, preferences, votes and privacy requests), because nobody else could decide its records and they would count in the figures it reviews. The member portal and the public pages lead it to the administration instead of offering it member actions. Roles and centre scope come from `QA_ADMIN_ROLE_ASSIGNMENTS` on the server and never from the browser. The centres of an assignment limit every role in it, not only the coordinator.
- The member app gets its session in the sign-in answer as a token, never as a cookie, and sends it back as `Authorization: Bearer`. The token is the same HMAC-signed payload as the cookie and refers to the same kind of server-side record, so signing out revokes it and a forged signature is ignored. An app session lasts thirty days, is issued only to member accounts, and the answer that carries it is marked `Cache-Control: no-store`. A staff account is refused in the app with `staff_in_browser` and no token: the console works only in the browser, where a session lasts a working day. The app keeps the token in the phone's keychain or keystore (`expo-secure-store`), and the integration run checks sign-in, use, a forged token, the refusals and sign-out.
- Secrets are compared in constant time.

### Visitor address

Rate limits need an address the visitor cannot choose. The Node entry (`hostinger-entry.mjs`) is the only component that sees the network connection, so it decides the address and passes it to the application in a header prefixed with a token minted at startup; the application ignores any address without that token. With `VV_TRUSTED_PROXY_HOPS=1` (the default) the address is the last entry of `X-Forwarded-For`, which is the one the hosting proxy appended; entries further left are supplied by the visitor and are ignored. IPv6 addresses are grouped by their /64 network. If the hop count is set higher than the real number of proxies, visitors can choose their own address again, so set it to the real topology.

### Health probe

`/api/health` answers `{"status":"ok"}` or, with status 503, `{"status":"unavailable"}`. It needs no sign-in, reveals no version, configuration or record counts, and caches its database check for a few seconds so it cannot be used to load the database.

### Data layer

- Reads are cut to the role as well: the console's administration read sends an applicant's phone number and the email of an activation claim only to the coordinator who acts on them; the auditor gets the same records without them.
- Privacy requests, the finance register and the audit log follow the centres of the assignment too: a role limited to Prishtina reads and handles the requests and contributions of Prishtina's members, and its auditor reads the log entries about Prishtina's records and members. A request made by an account that belongs to no centre is handled by a national role. Nobody handles a privacy request of their own: the server refuses every change, answer, correction and copy from the account that made it.
- Every write to the data API checks the caller's role, centre scope and ownership on the server, validates its input field by field and answers a failure as JSON with an Albanian sentence; no stack trace or SQL text leaves the server. A value the interface offers from a list (country of residence, idea category, volunteering opportunity, batch size) is accepted only from that list, and numbers and text are not coerced from other types.
- Results held for an audit are released by an auditor other than the poll's author. The rule is refused when nobody else holds the auditor role for the poll's audience, which is always the case on the Node runtime with its single administrator principal, because such a poll could never show its results.
- A ballot in a secret poll is stored without any link to the voter. Whether a member has voted is kept separately from what was chosen, and a secret poll is refused for a group too small to hide a choice. When the results of a secret poll become visible with fewer than five ballots cast, only the number of ballots is shown, not the count by option.
- Decisions that must not be half-applied (reviews, activations, votes, poll creation and early closing, publishing and withdrawing content, edits of event drafts, privacy requests, contributions) are written together with their log entry in one transaction. Closing a poll early and withdrawing published content each require a written reason, which is kept in the log entry.
- Contributions share one yearly ceiling per account with the pledge made in the application: a monthly amount, in the wizard or in the portal, may not pass 166 € and counts twelve times, and the ceiling is checked by the insert itself so contributions arriving together cannot pass it. An application filed after portal contributions may pledge only what they left of that year's ceiling. The application row checks the ceiling itself in the same way, so an application and a contribution sent at the same moment cannot both pass it. A refused application's pledge leaves the ceiling; reopening it counts the pledge again, lowered in the same transaction to what that year's contributions left, with the first amount kept beside it.
- Actions a single account can repeat have a budget per account: ideas sent in a day, and registration changes for events, preference changes, polls opened and test notifications sent in an hour. A refusal names the time actually left in the window, in its sentence and in `Retry-After`.
- A place freed by a cancellation goes to whoever has waited longest, and that promotion has its own log entry under the promoted guest, after the cancellation that freed it.
- On the Node runtime the SQLite file is opened in write-ahead mode with full synchronisation, foreign keys, a busy timeout and secure deletion; the database and its snapshot files are readable by the owner only, and the file is closed cleanly when the server receives a stop signal.

## Trust model

- **Node runtime.** The entry strips every incoming `oai-authenticated-user-*` header and forces the password runtime, so identity comes only from the signed session cookie. The application server listens on a loopback port that only the entry reaches.
- **Cloudflare/Sites runtime.** There is no password sign-in. The application believes the `oai-authenticated-user-*` headers because the Sites edge authenticates the visitor, removes any copy the visitor sent and sets its own. This is safe only while the worker is reachable exclusively through that edge. Deploying the same worker to a plain Cloudflare route, or putting any other proxy in front of it, would let anyone claim any identity. The worker cannot verify this from the inside.
- **Local preview.** `scripts/preview-audit.mjs` uses public fixture credentials and must never be used as a deployment command.

## Known limits

- No email ownership verification, password recovery or multi-factor sign-in. There is one administrator credential rather than individually provisioned staff accounts.
- Rate-limit counters live in the application database, so they are per deployment and are not a defence against a distributed attack.
- Profile fields are stored in plaintext; column names containing `encrypted` describe a production design, not the QA runtime.
- The content security policy still allows inline `style` attributes.
- The data API smoke suite runs on both runtimes: `pnpm run test:integration` on Node with SQLite, and `pnpm run test:worker` on the worker build with a local D1 database through wrangler's local mode. The local D1 is the same SQLite engine as Cloudflare's, but it is not the hosted service, so limits and timing of the hosted D1 are not tested.
- The audit log is kept for the life of a deployment; a retention period for it is a legal decision for a production service. A notification is deleted 180 days after it was read, the next time its owner reads notifications; unread notifications are kept until they are read.
- `pnpm audit` reports advisories in build and development tooling (the Cloudflare local runtime, the bundler and the migration generator). They are not part of the deployed server code, and clearing them requires upgrading those tools together.

## Reporting

Report suspected issues privately to the designated security owner after one is appointed. Do not include real member data in a report.
