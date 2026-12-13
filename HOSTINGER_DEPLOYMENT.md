# Anëtari Platform Kosovë — Hostinger deployment

This project supports two runtimes: its existing OpenAI Sites/Cloudflare build and a Hostinger Node.js web-app build. The Hostinger build uses a persistent SQLite database through a D1-compatible server adapter.

## Hostinger build settings

- Framework: Other
- Node.js: 22.x (22.18 or later)
- Package manager: pnpm
- Install command: `pnpm install --frozen-lockfile`
- Build command: `pnpm run build:hostinger`
- Entry point: `node hostinger-entry.mjs` (`pnpm start` runs the same command; the existing archive-wrapper deployment uses this proxy entry)
- Output directory: `dist`
- Application port: Hostinger's `PORT` environment variable

The entry is the only supported way to start the Node build. It strips identity headers a visitor could forge, decides which visitor address the rate limits may believe, adds transport headers to build assets and answers while the application is still loading. Do not start the framework server directly on a public host.

## Environment variables

Required:

- `VV_SESSION_SECRET` — at least 32 random characters. Rotating it invalidates all sessions.
- `VV_QA_ADMIN_EMAIL` and `VV_QA_ADMIN_PASSWORD` — the single server-provisioned administrator. Without them the administration sign-in stays closed. Changing either ends every administrator session opened before the change when the server restarts, and setting the earlier value again does not bring those sessions back.
- `QA_ADMIN_ROLE_ASSIGNMENTS` — server-owned role and centre map. `README.md` explains what an absent or malformed map means.
- `PUBLIC_APP_URL` — the public HTTPS origin. It feeds canonical links, robots and the sitemap, the same-origin check on writes and the `Strict-Transport-Security` header.
- `VV_DATA_PATH=.data/vv-platform.sqlite` (resolves to `<host-home>/.vv-platform-data/.data/vv-platform.sqlite`, outside the replaceable checkout; an absolute path overrides the base)

Optional:

- `VV_TRUSTED_PROXY_HOPS` — how many reverse proxies stand between visitors and the process. The default is `1`. See the next section.
- `HOST` — interface to listen on; the default is every interface.
- `VV_QA_MEMBER_PASSWORD` — lets the legacy QA member address create its account on first sign-in. Leave it unset unless that migration is needed.
- `VV_LOG_FORWARDING=1` — temporary aid for confirming the hop count, described below.

`VV_HOSTINGER_RUNTIME=1` no longer has to be set: the entry forces the password runtime itself. An existing value of `1` is harmless. The value `0` selects the identity-header runtime for the local test harness and must never be set on a host.

`.env.example` lists the same names with placeholders. The provider-mode and key names that earlier versions of this guide mentioned are read by no code; payment, email, SMS and field encryption are not implemented. Never place environment values or private QA credentials in the deployment archive.

At startup the entry writes a `[hostinger-proxy] configuration:` line to the runtime log for each problem it can see: a missing or short session secret, missing administrator credentials, a missing or invalid `PUBLIC_APP_URL`. Check the log after the first start.

## Visitor address and rate limits

Sign-in and registration limits are counted per visitor address. The entry reads that address from `X-Forwarded-For`, counting `VV_TRUSTED_PROXY_HOPS` entries from the right, because only the entries appended by the hosting proxies are trustworthy; anything further left is chosen by the visitor.

- If the value is lower than the real number of proxies, every visitor appears to come from a proxy's address. Limits then apply to all visitors together, so one person's failed sign-ins can block others for the block period.
- If the value is higher, a visitor can put any address in the header and evade the per-visitor limits.

To confirm the value on a new host, set `VV_LOG_FORWARDING=1`, restart, and request the health probe from your own connection with a made-up header:

```bash
curl -H 'X-Forwarded-For: 198.51.100.7' https://<your-domain>/api/health
```

The runtime log then shows a `forwarding check` line with the header the entry received and the visitor address it chose. The chosen address must be your own public address. If it is `198.51.100.7`, lower the hop count; if it is an address belonging to the host, raise it. Remove `VV_LOG_FORWARDING` afterwards. Only requests for the health probe are logged this way.

## Health check

`GET /api/health` returns `{"status":"ok"}` with status 200 when the application and its database answer, and status 503 with `{"status":"unavailable"}` otherwise. It needs no sign-in and reveals nothing else, so it can be given to an uptime monitor. While the application is still loading, every path answers 503 with `Retry-After`.

## Upgrading an existing deployment

Use a new high-entropy session secret for deployment. The v24 server-backed session format also requires existing testers to sign in again. Member accounts and applications remain in the existing database; do not replace or reset it. Back up and verify the existing database before migration. Never deploy `scripts/preview-audit.mjs` as a production startup command or use its local fixture password.

Passwords stored with the earlier hashing work factor keep working and are re-hashed the first time their owner signs in; no migration step is needed. The sign-in endpoint now accepts only same-origin JSON requests, so any external script that posted to `/api/hostinger-auth` must send `Content-Type: application/json` and an `Origin` header matching the site.

The first start after this upgrade rebuilds the ballot table so that a stored ballot no longer names its voter. No snapshot is taken for that step on purpose, because a copy would keep the link being removed. Snapshot files written by earlier upgrades, named `<database>.pre-v7-*.sqlite` and `<database>.pre-v25-*.sqlite` beside the database, still contain that link: delete them once the upgraded deployment is confirmed to work.

For the existing Git archive-wrapper setup, its build command is `node hostinger-bootstrap.mjs`; that file is not part of this repository. It extracts the selected source ZIP and runs `scripts/build-hostinger.mjs`. This differs from direct-source deployment above. Keep the proxy entry, the external SQLite path, environment and domain unchanged. Save the previous archive/commit for rollback. The schema migration is additive (session table and CMS scope columns); rolling back code does not require dropping those additions.

## Readiness boundary

This Hostinger configuration is intended for fictional-data QA with protected member and administrator access. The QA SQLite file is kept outside the replaceable deployment checkout so a code redeploy does not intentionally replace it. This is still not a managed backup or high-availability database. SQLite is suitable for controlled testing, not the stated 400,000-person production capacity target. A production launch requires Hostinger MySQL or another managed database, a production identity provider, reviewed political-data privacy controls, backups, monitoring, and approved public content.
