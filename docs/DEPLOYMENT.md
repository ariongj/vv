# Deployment and environment variables

## Environments

Maintain separate development, staging and production projects, databases, object buckets, keys and provider accounts. Production data must never be copied into development.

## Variables

`.env.example` lists the logical configuration. Real secrets belong in the hosting secret manager, not files or source control.

- `PAYMENT_PROVIDER_MODE`: remains `disabled` until an approved political-entity gateway and adapter are configured.
- `EMAIL_PROVIDER_MODE`, `SMS_PROVIDER_MODE`: remain `disabled` until processors, consent rules and templates are approved.
- `FIELD_ENCRYPTION_KEY`: managed key reference for application-layer field encryption; never a plaintext key in source.
- `QR_SIGNING_KEY`: managed key reference for short-lived, revocable card/check-in tokens.
- `PUBLIC_APP_URL`: canonical production origin.

## Release gate

Require type check, lint, unit/integration/end-to-end tests, production build, accessibility checks, migration inspection, dependency review, security review, staging smoke tests and signed privacy/brand/payment approvals before production deployment.

For the 400K capacity target, production release additionally requires synthetic population data only, measured query plans, concurrent ballot tests, queue checkpoint/retry tests, backup restoration, monitoring alarms and an approved D1-versus-PostgreSQL decision. The private concept deployment does not satisfy this gate by itself.
