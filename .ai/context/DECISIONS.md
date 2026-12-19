# Decision log

| Date | Decision | Why | By |
|---|---|---|---|
| 2026-12-19 | Web-hosted, not local-only | Owner checks attendance from home; developer needs remote maintenance | developer |
| 2026-12-19 | Cloudflare Workers + D1 + R2 + Cron, TypeScript (Hono, React + Vite, Drizzle) | Free, always on, data near PH; developer wants a new stack. Rejected: Supabase (pauses, no backups), VPS (cost, upkeep), Vercel Hobby (non-commercial), Render (DB expires), Hyperdrive + external Postgres (free-tier limits) | developer, on Claude's recommendation |
| 2026-12-19 | SMS (PhilSMS or Semaphore); Messenger deferred | SMS about ₱0.35–0.56/text and needs no opt-in; Messenger needs member opt-in, a Meta app and approved templates | developer |
| 2026-12-19 | Expired members blocked at scan; staff renew or record a ₱50 walk-in | Matches the gym's current rule | developer |
| 2026-12-19 | Record payments and walk-ins; fixed plan prices, no discounts; void (latest only), never delete | Owner sees income remotely; prices never change | developer |
| 2026-12-19 | Owner + per-person staff accounts; staff can do everything; full audit log; PIN per write on the shared PC | Accountability for each staff action | developer |
| 2026-12-19 | Tablet is a check-in-only device; manual check-in by name as fallback; paper during outages | Safer if the tablet walks off; same login model for the future IoT scanner | developer |
| 2026-12-19 | QR holds a random revocable token, not personal data | Screenshots would leak data; lost phones need revocation | Claude, accepted |
| 2026-12-19 | One-time CSV import with no payments; owner-only adjust expiry with reason | Existing members are in a spreadsheet; avoid inflating income | developer |
| 2026-12-19 | Login via Cloudflare Access email PIN; app allows only active staff emails | No domain, so the app cannot send email; Access sends the code for free. Password hashing does not fit the 10 ms CPU limit | developer |
| 2026-12-19 | Light repository pattern with OOP: service and repo classes per feature, plain data, pure functions for rules; no base classes or DI container | Developer wants OOP practice; fuller patterns fight Drizzle and add no value here | developer |
| 2026-12-19 | Dark-only red-and-black theme; red as accent; status by icon + words | Approved preview | developer |
| 2026-12-19 | Own portfolio project: AI files public | Developer's call; real member data must never be committed | developer |
| 2026-12-19 | No domain for now: SMS-only reminders (3 days before + expiry day); email deferred | Resend needs a verified domain | developer |
| 2026-12-19 | Proposal stage: build to a demo on workers.dev with sample data and SMS log provider; real launch only if the gym adopts it | Gym hasn't committed; portfolio permission granted | developer |
| 2026-12-19 | All accounts are the developer's; developer maintains, free | Developer's call | developer |
| 2026-12-19 | Members without photos get a placeholder card until renewal | Existing members have no photos yet | developer |
| 2026-12-19 | Archived members auto-erased after 6 months | Retention limit set by developer | developer |
| 2026-12-19 | Local, staging and production environments; Vitest (Workers pool) + Playwright; GitHub Actions CI; manual deploys; one API error format | Safe changes and checkable criteria | Claude, accepted |
| 2026-12-19 | Shared front-desk account (PIN per write, recorded as that staff member); personal logins need no PIN | Several staff share the front-desk PC; Access logs in one email per browser | developer |
| 2026-12-19 | UI: Tailwind CSS + shadcn/ui themed with the design tokens; React Router; TanStack Query; npm | Developer wants a real UI toolkit, not plain CSS | developer |
