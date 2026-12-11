# Working rules for this repository

## No counting, no number labels — ever

People can count on their own. Never add numbers whose only job is to count, rank, order or index things. This applies to the interface, the documentation and to replies in chat.

- No ordinal labels in the interface: no `01`, `02`, `03` in front of navigation items, sections, cards, steps, list rows or options. No `String(index + 1).padStart(...)`, no CSS counters, no hard-coded index digits.
- No step counters: no "Step 1 of 6", "Hapi 1", "01 / 06", "17% complete" or similar. Show progress with a bar, a filled marker or the name of the current step instead.
- No numbered lists in Markdown, docs, commit messages, pull requests or chat replies. Use plain bullets or prose. Do not sort or present things "by number".
- Order is expressed by position and layout alone.

Numbers that are real data stay: dates and times, amounts of money, record totals in dashboards, unread or pending badges, percentages of a real limit, law and reference identifiers, version markers.

When touching any screen, remove number labels you find there even if the task did not mention them.

## Project

Anëtari is a private, fictional-data membership platform concept: public site, application wizard, member portal, role-scoped administration, consultations, CMS and audit log. The interface language is Albanian. Keep the concept and QA labelling, and never introduce real personal data, real providers, a member directory or scoring of people (see `README.md` and `SECURITY.md`).

Stack: Vinext (Next.js App Router API on Vite), React, strict TypeScript, hand-written CSS in `app/*.css`. Two runtimes share the code: a Cloudflare worker with D1, and a Node server with SQLite built through `pnpm run build:hostinger`.

## Commands

```bash
pnpm install
pnpm run typecheck
pnpm run lint
pnpm test
pnpm run build
pnpm run build:hostinger
pnpm run test:integration
```

`pnpm test` contains assertions that match source text with regular expressions. When a change legitimately alters matched text, update the assertion to keep its intent; never delete or weaken a test just to get green.

## Verifying interface changes

Build the Node variant and look at the real pages in a browser at desktop and phone widths before calling interface work done. `scripts/preview-audit.mjs` serves a local-only preview with fixture credentials that must never be deployed.
