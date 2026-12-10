# Anëtari Platform Kosovë — Hostinger deployment

This project supports two runtimes: its existing OpenAI Sites/Cloudflare build and a Hostinger Node.js web-app build. The Hostinger build uses a persistent SQLite database through a D1-compatible server adapter.

## Hostinger build settings

- Framework: Other
- Node.js: 22.x
- Package manager: pnpm
- Install command: `pnpm install --frozen-lockfile`
- Build command: `pnpm run build:hostinger`
- Entry point: `node hostinger-entry.mjs` (the existing archive-wrapper deployment uses this proxy entry)
- Output directory: `dist`
- Application port: Hostinger's `PORT` environment variable

## Required environment variables

- `VV_HOSTINGER_RUNTIME=1`
- `VV_SESSION_SECRET`
- `VV_QA_ADMIN_EMAIL`
- `VV_QA_ADMIN_PASSWORD`
- `QA_ADMIN_ROLE_ASSIGNMENTS`
- `PUBLIC_APP_URL`
- `VV_DATA_PATH=.data/vv-platform.sqlite` (resolves to `<host-home>/.vv-platform-data/.data/vv-platform.sqlite`, outside the replaceable checkout; an absolute path overrides the base)

Optional provider modes may remain `disabled` for QA until real providers are configured. Never place environment values or private QA credentials in the deployment archive.

Use a new high-entropy session secret for deployment. Rotating it invalidates all sessions. The v24 server-backed session format also requires existing testers to sign in again. Member accounts and applications remain in the existing database; do not replace or reset it. Back up and verify the existing database before migration. Never deploy `scripts/preview-audit.mjs` as a production startup command or use its local fixture password.

For the existing Git archive-wrapper setup, its build command is `node hostinger-bootstrap.mjs`; it extracts the selected source ZIP and runs `scripts/build-hostinger.mjs`. This differs from direct-source deployment above. Keep the proxy entry, the external SQLite path, environment and domain unchanged. Save the previous archive/commit for rollback. The schema migration is additive (session table and CMS scope columns); rolling back code does not require dropping those additions.

## Readiness boundary

This Hostinger configuration is intended for fictional-data QA with protected member and administrator access. The QA SQLite file is kept outside the replaceable deployment checkout so a code redeploy does not intentionally replace it. This is still not a managed backup or high-availability database. SQLite is suitable for controlled testing, not the stated 400,000-person production capacity target. A production launch requires Hostinger MySQL or another managed database, a production identity provider, reviewed political-data privacy controls, backups, monitoring, and approved public content.
