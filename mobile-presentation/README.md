# VV Mobile Presentation

Independent static presentation imported from vv-handoff-site-2026-09-20.zip. Existing VV production is untouched. Sites project appgprj_6ab006afe6588191aa7afeb07e80b6a8; public demonstration at https://portalm.itdks.tech/.

Serve only dist. Run start.ps1 at fixed http://127.0.0.1:3350/. No install/build or environment variables are required. Stop with Ctrl+C.

Primary routes: mobile-v3.html, mobile-v2.html, admin-v2.html, admin-v1.html. Presenter accounts, instructions and boundaries: dist/demo-guide.html. mobile-review.html and docs remain historical design references.

## Functional demo audit, 2026-10-04

The connected runtime adds local demo account validation, sign-up/recovery, per-account drafts, shared application/admin decisions, RSVP, single participation, ideas, preferences, privacy cases, publishing, organization grants and export previews. State is stored in localStorage under vv-functional-demo-v1. Reset uses the in-page Rifillo demon control. Store contains fictional data only; no plaintext custom passwords. Seed credentials are intentionally public demo credentials.

This is a static browser-local demonstration, not production authentication or access control. Never enter real political/personal data. No payments, email, SMS, real identity verification or cross-device database. Date-based scenarios remain fixed for demonstration. Browser download restrictions have an inspectable content/copy fallback. Biometrics and 2FA remain explicitly proposed reference capabilities.

Run node audit-demo.cjs for repeatable state, validation, screen and role regression checks. No package dependencies. Detailed evidence is in audit-report.json. Source version 1 remains available as rollback in Sites.
