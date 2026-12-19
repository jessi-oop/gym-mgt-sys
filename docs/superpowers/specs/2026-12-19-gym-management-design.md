# Gym Management System: design

Date: 2026-12-19 · Status: approved · Calls I made are marked *(my call)*; everything else was decided in conversation with the developer.

## Intent

A local gym in the Philippines tracks attendance in a paper logbook: every member writes their name when they arrive. This replaces it with an admin-only web app: QR check-in from a virtual member ID, member and payment records, and automatic SMS reminders before a membership expires. The owner wants to see attendance and income from home; the developer wants remote access for maintenance. The developer also wants to learn a new stack with this project.

Later (out of scope now): a small IoT device that scans member QR codes at the desk.

## Project context

- Own portfolio project, built free for the gym. The gym has given permission to show it in the developer's portfolio (with sample data only).
- It is a **proposal**: the gym has not committed to adopting it. Build for a convincing demo first: deployed on a free `*.workers.dev` address with sample data and SMS in log mode. Real launch steps happen only if the gym adopts it.
- All accounts (Cloudflare, SMS provider, any future domain) are the developer's. The developer maintains the app.
- No domain for now. Anything that needs a domain (sending email) is deferred.
- All UI and SMS text in English.

## Users and devices

- **Owner**: one account; everything staff can do, plus owner-only actions (below). Uses it from home on phone/PC.
- **Staff**: several accounts, one per person. Can do every day-to-day action. Every write is in the audit log.
- **Scanning station**: the front-desk tablet, fixed at the desk, logged in as a *device* that can only check members in. The future IoT scanner uses the same device login.
- Front-desk PC: staff use the full app here.

Scale: ~300 members, 20–30 check-ins/day, 50 peak. 1 owner + a few staff.

## Goals

1. QR check-in replaces the logbook.
2. Member CRUD with photo and a downloadable virtual ID card.
3. Renewals and walk-ins recorded as payments; owner sees attendance and income remotely.
4. Expiry reminders sent automatically.
5. Every staff action traceable by the owner.
6. Runs free (except SMS credits).

## Non-goals

- Member-facing app or login. Members never log in.
- Online payments. Payments are recorded, not processed (cash or GCash handled at the desk).
- Check-out times. Arrival only, like the logbook.
- Messenger integration (possible later; see Notifications).
- The IoT scanner itself (only its API contract is designed now).
- Multiple branches.

## Anti-goals (failure even if it "works")

- QR code that exposes personal data or can't be revoked.
- Expired members let in without staff noticing.
- A staff change the owner can't see in the audit log.
- Member data lost with no backup.
- Reminders sent twice, or not at all, without anyone being able to tell.

## Domain rules

### Plans (fixed prices; owner can edit in settings)

| Plan | Price | Length |
|---|---|---|
| Regular monthly | ₱800 | 1 month |
| Regular quarterly | ₱2,200 | 3 months |
| Student monthly | ₱700 | 1 month |
| Student quarterly | ₱1,900 | 3 months |

Walk-in fee: ₱50 (owner-editable setting).

- Student status is a flag on the member; staff verify a student ID by eye.
- Lengths are calendar months: Jan 15 + 1 month = Feb 15. Month-end clamps (Jan 31 + 1 month = Feb 28/29).
- Expiry date is the last day the membership is valid; a member is expired from the day after.
- Renewal before expiry extends from the current expiry date; renewal after expiry starts from today.
- All dates and the daily job run in Asia/Manila time.

### Check-in

1. Member shows the virtual ID on their phone; the tablet scans the QR.
2. Results:
   - **OK**: attendance recorded; tablet shows photo, name, plan, expiry, and a warning if expiring within 7 days.
   - **Expired**: blocked, nothing recorded; red screen with the expiry date. Staff then renew (member scans again) or record a walk-in.
   - **Already checked in**: same member scanned within the last 3 hours; shown, not counted again.
   - **Unknown / revoked code**: rejected.
   - Archived members are treated as unknown.
3. The tablet shows the result for a few seconds, then returns to scanning.
4. **Manual check-in fallback**: when scanning can't work (tablet down, member's phone dead), staff check a member in by name from the front-desk PC. Same rules (expired blocked, 3-hour duplicate), recorded as manual and attributed to the staff member.
5. **Full internet outage**: staff use the paper logbook; those entries are not typed in later.

### Walk-ins

Staff record a walk-in: optional name, ₱50, payment method. It creates a payment and an attendance entry marked "walk-in" (no member). Walk-ins can be existing expired members or non-members; linking to a member is optional.

### Payments

Fields: amount, method (cash / GCash), type (new membership / renewal / walk-in), member (optional for walk-ins), plan (for memberships), recorded by, time. Recording a membership payment moves the member's expiry. Payments are never deleted: they can be **voided** (with reason). Voided payments stay visible and are excluded from income totals.

- Prices are fixed: the amount always comes from the plan or the walk-in fee setting; there is no custom amount or discount.
- Each membership payment stores the member's expiry before and after it. *(builder's call, accepted)* Only a member's most recent membership payment can be voided; voiding restores its "expiry before" exactly.

### Existing members and expiry corrections

- **One-time import**: the gym's current members are in a spreadsheet. The owner uploads it as CSV (name, address, phone, email, student, plan, current expiry). Import creates members with that expiry and **no payments**, so launch-month income isn't inflated. Rows with errors are reported, not silently skipped. Photos are added afterwards, as members send them.
- **Adjust expiry** (owner only): sets a member's expiry by hand for corrections; requires a reason; shown prominently in the audit log.

### Members

Fields: name, address, phone, email (optional), photo, student flag, current plan, expiry date, QR token, consent given (date), created/updated, archived.

- Sign-up: member sends their photo to the gym on Facebook/Messenger; staff upload it while creating the member, tick consent (after showing a short privacy notice), and record the first payment.
- Photo is optional. Members without one (including all imported members) get a placeholder on their card; when they renew, staff add the photo and reissue the card.
- "Delete" = archive (history kept). Only the owner can permanently erase (Data Privacy Act requests); erasure removes personal data and photo but keeps anonymised attendance/payment rows so totals stay correct.
- **Retention**: an archived member is erased automatically 6 months after archiving (same erasure as above), by the daily job, and logged in the audit log as done by the system.

### Virtual ID card

Layout: gym name and "MEMBER ID" header; left side photo, name, address, phone, plan; right side the QR code. Drawn in the browser and downloaded as PNG; staff send it back to the member in the same Messenger chat.

- QR content: a random 128-bit token only (no ID, no personal data).
- Reissue generates a new token; the old one stops working immediately.

### Notifications

- **SMS only** (no domain, so no email): 3 days before expiry and on the expiry day. Email (Resend) is added later if a domain is bought.
- Daily job at 09:00 Asia/Manila. Each (member, expiry date, type) is sent at most once, even if the job reruns or a renewal changes nothing.
- Every send attempt is stored (time, channel, status, provider response) and visible to staff.
- If the daily job fails or any send fails, the owner's dashboard shows a red banner until it is seen.
- Providers: SMS via PhilSMS or Semaphore (choose at build; both have a simple HTTP API), behind one small sender interface with a **log provider** that records the message instead of sending it. Dev, staging and the demo use the log provider. Sender name registration with PH networks takes 2 days–4 weeks: only if the gym adopts it.
- Message text in English, e.g. "Hi Juan, your <Gym> membership expires on Dec 22. Renew at the front desk to keep training. -<Gym>".
- Messenger was considered and deferred: Meta retired the old reminder tags in 2026; utility messages need each member to message the Page and grant permission, plus a Meta app and approved templates.

### Owner-only actions

Manage staff accounts, create/revoke devices, edit plans and walk-in fee, view audit log, permanently erase a member, import members, adjust expiry. Everything else is open to staff.

### Shared front-desk PC

Staff share the front-desk PC. It is logged in with one shared **front-desk account** (an email the developer controls), which has staff permissions, never owner permissions. Every write made through the front-desk account asks the staff member to pick their name and enter their personal 4-digit PIN; the audit log records that person (and that it came through the front-desk account). Read-only screens need no PIN.

**Personal logins** (the owner on their phone, a staff member on their own device) act as themselves and need no PIN.

Account kinds in `staff`: `owner`, `staff`, `front_desk`. Only `owner` and `staff` people have PINs; the `front_desk` account has none and cannot be the actor of a write.

### Developer maintenance access

*(my call)* The developer maintains the app through the Cloudflare dashboard and deploys (secrets, migrations, backup restores). There is no developer role inside the app, so member data is visible only to gym accounts.

### Audit log

Every write (create/update/archive/erase/void/login/device change/settings) records: actor (staff or device), action, entity, before/after values, time. Written in the same database batch as the change. Append-only: no edit or delete through the app. Owner can filter by staff, action, date.

### Owner reports

Today's attendance (members and walk-ins separately), income today and this month, members expiring soon, a date-range summary.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (picked)** | All on Cloudflare: Workers + D1 + R2 + Cron Triggers | ₱0, never sleeps, data near PH, 7-day restore. Cloudflare lock-in; 10 ms CPU/request on free plan means heavy work (images) in the browser. |
| B | Supabase (Postgres, auth, storage, pg_cron) + front end on Cloudflare | Real Postgres and auth built in; free plan pauses after 7 idle days and has no backups. |
| C | ~$5/mo VPS with Postgres | No lock-in, familiar; costs money and the developer owns patching and backups. |

Also rejected: Vercel Hobby (non-commercial terms), Render free (DB expires after 30 days), Railway (credit-limited), Deno Deploy (sunset April 2027), Oracle Always Free (idle VMs reclaimed), Hyperdrive + external Postgres (brings back Neon/Supabase free-tier limits).

Picked A because it is free, always on, one platform to maintain, and the developer wants to learn a new stack (background: PHP/Laravel, FastAPI).

## Stack (decided)

- TypeScript end to end.
- API: Hono on Cloudflare Workers.
- UI: React + Vite, served by the same Worker (static assets). Works on desktop PC, tablet and phone.
- Database: Cloudflare D1 (SQLite) with Drizzle ORM and migrations.
- Files: Cloudflare R2 (private) for member photos.
- Scheduler: Cloudflare Cron Trigger.
- QR scanning: tablet camera in the browser.
- Card rendering: in the browser.
- Validation: shared schemas used by both API and UI.
- UI toolkit: Tailwind CSS with shadcn/ui components, themed with the tokens below; React Router; TanStack Query. No hand-written inline styles.

## Code structure (decided)

One repo, one deployed Worker.

```
src/
  server/
    <feature>/            members, checkins, payments, walkins, attendance,
                          reports, reminders, staff, devices, plans, audit, auth
      <feature>.routes.ts   HTTP only: parse, call service, respond
      <feature>.service.ts  business rules
      <feature>.repo.ts     Drizzle queries only
  client/                 React screens
  shared/                 types and validation schemas
migrations/
```

Light repository pattern, object-oriented where it fits:

- Services and repos are classes, one per feature. Dependencies (the Drizzle `db`, other repos) come in through the constructor; they are built per request because Workers hand out the D1 binding per request.
- Data stays as plain typed objects returned by Drizzle: no entity classes wrapping rows.
- Stateless rules (calendar-month addition with month-end clamp, "is expired on date", 3-hour duplicate check) are pure functions in `shared/` or `server/<feature>/`, called by services.
- No base repository class, no DI container, no inheritance hierarchies.

## Data model (decided at table level)

Builder picks exact columns, types and indexes. Money in whole pesos (integers). Dates as `YYYY-MM-DD` Manila dates; timestamps in UTC.

| Table | Holds | Links |
|---|---|---|
| `staff` | name, email, kind (owner/staff/front_desk), PIN hash, PIN lock, active | |
| `devices` | name, token hash, revoked | |
| `plans` | name, price, months, student | |
| `settings` | walk-in fee, gym name (key/value) | |
| `members` | personal fields, photo key, student, plan, expiry, QR token, consent date, archived at, erased at | → plans |
| `payments` | type, amount, method, expiry before/after, voided at/by/reason | → members (nullable), plans, staff |
| `attendance` | time, source (qr/manual/walk-in), walk-in name | → members (nullable), devices or staff |
| `reminders` | type (3-day/expiry-day), expiry date, status, provider response; unique (member, expiry date, type) | → members |
| `audit_log` | actor type/id, action, entity, before/after JSON, time | |
| `job_runs` | job name, started, finished, status, error (drives the dashboard banner) | |

### Migrations

- Drizzle Kit generates SQL migrations into `migrations/`; applied with Wrangler (`d1 migrations apply`).
- A migration is never edited once applied anywhere; fix forward with a new one.
- Order: local → staging → production. Builders apply local only; the orchestrator applies staging and production with the developer.
- Seed script for sample data (made-up members) used by local, staging and the demo.

## Environments, testing, delivery *(my calls, accepted)*

- **Local**: `wrangler dev` with local D1 and R2; SMS log provider; Access is absent locally, so a dev-only identity (set in `.dev.vars`, refused unless `ENVIRONMENT=local`) stands in for it.
- **Staging**: a second Worker with its own D1 and R2, on `workers.dev`, sample data only. Every change goes here first.
- **Production / demo**: its own Worker, D1 and R2. Until adoption it runs sample data with the log provider.
- **Tests**: Vitest with the Workers pool (`@cloudflare/vitest-pool-workers`) for pure rules, services and API routes against a real local D1; Playwright end-to-end for the main flows (check-in, renew, walk-in, void). Each success criterion maps to at least one test.
- **CI**: GitHub Actions runs lint, typecheck, unit/API tests and build on every push and PR. Deploys stay manual (`wrangler deploy --env staging|production`).
- **Errors**: every API error is `{ "error": { "code": "...", "message": "..." } }` with the right HTTP status; validation errors list fields. Workers observability logs on.
- **Docs**: README (portfolio: what, why, stack, screenshots with sample data, how to run) and a one-page staff guide.

## API (decided shape)

All under `/api`. Staff/owner identity comes from Cloudflare Access; device token for check-in.

| Area | Endpoints | Who |
|---|---|---|
| Auth | `GET me` (who am I, role); logout via Access's `/cdn-cgi/access/logout` | staff/owner |
| Check-in | `POST checkins {qrToken}` → ok / expired / already / unknown | device only |
| Manual check-in | `POST members/:id/checkin` (same results) | staff |
| Members | `GET/POST members`, `GET/PATCH members/:id`, `POST members/:id/archive`, `POST members/:id/photo`, `POST members/:id/reissue-card` | staff |
| Renew / walk-in | `POST members/:id/renew {planId, method}`, `POST walkins {name?, memberId?, method}` | staff |
| Payments | `GET payments`, `POST payments/:id/void {reason}` | staff |
| Attendance / reports | `GET attendance?date=`, `GET reports/summary?from=&to=` | staff |
| Reminders | `GET reminders` | staff |
| Owner | `staff` CRUD, `devices` create/revoke, `PATCH plans/:id`, `PATCH settings`, `GET audit`, `DELETE members/:id` (erase), `POST members/import` (CSV), `POST members/:id/adjust-expiry {date, reason}` | owner |

Write requests from the shared PC carry the acting staff member's id and PIN; the server verifies the PIN before applying the change.

## Security (decided)

- **Login: Cloudflare Access with one-time email PIN** (free up to 50 users; Cloudflare sends the code, so no domain is needed). The Access policy lets any email prove ownership; the app then allows only emails in its `staff` table with `active = true`, and refuses everyone else. Staff are added inside the app. No passwords (password hashing doesn't fit the free CPU limit).
- The Worker verifies the `Cf-Access-Jwt-Assertion` JWT on every request (signature against the team's public keys, audience, expiry). It never trusts identity headers alone.
- Access session length 30 days on the PC and the owner's phone. Deactivating a staff account takes effect on their next request, because the app checks `active` every time.
- **Verify first** (first task of the foundation plan): that Access can protect a `*.workers.dev` address, and that a bypass rule can exempt the tablet station page and `POST /api/checkins`. If Access can't do this, stop and come back to the developer.
- Staff PIN: 4 digits, stored salted and hashed; 5 wrong tries locks that staff member's PIN until the owner resets it; set and reset by the owner. A PIN identifies who acted on the shared PC; it is not a login by itself.
- Device token: random, stored hashed, check-in only, revocable by owner. The owner pairs the tablet once (the token is shown once and stored in the tablet's browser); the station page and check-in endpoint sit outside Access and accept only a valid device token.
- QR token: random 128-bit, revocable by reissue.
- Photos: private R2, served only through an authenticated route.
- Every request validated against shared schemas; role checked on every owner route.
- Audit log append-only and written atomically with the change.
- Backups: D1 7-day point-in-time restore, plus a weekly full export to R2.
- Data Privacy Act: privacy notice and consent at sign-up; owner-only erasure; archived members erased after 6 months.
- Secrets (SMS API key, Access audience) in Worker secrets or vars, never in the repo. The dev-only identity is refused outside `ENVIRONMENT=local`.
- Public repo: no real member data in code, fixtures, seeds or screenshots.

## Theme (approved)

Brand: red and black. Dark mode only. Approved preview: `.superpowers/brainstorm/*/content/theme-preview.html` (local, not committed).

```css
:root {
  --bg:#0A0A0A; --surface:#141414; --surface-2:#1F1F1F; --border:#2A2A2A;
  --text:#F5F5F5; --muted:#A3A3A3;
  --red:#DC2626; --red-hover:#B91C1C; --red-text:#F87171;   /* brand */
  --green:#22C55E; --green-fill:#15803D;                    /* ok / active */
  --amber:#FBBF24;                                          /* expiring, already checked in */
  --danger-fill:#991B1B;                                    /* expired, blocked */
  --font-head:'Barlow Condensed',sans-serif; --font-body:'Barlow',sans-serif;
}
```

All text pairs meet WCAG AA 4.5:1 (white on `--red` 4.8, on `--danger-fill` 8.3, on `--green-fill` 5.0; black on `--amber` 11.9).

Rules:
- Brand red is an accent only: primary buttons, active nav item, key numbers. No large red areas in the admin screens.
- Status never relies on color alone: icon plus words (✓ Active, ▲ 3 days left, ✕ Expired).
- Destructive actions (archive, void, erase) are red-outline buttons with a confirmation, not filled red.
- Tablet: black while waiting; full-screen green (checked in), crimson `--danger-fill` (blocked), amber with black text (already checked in).
- Layout: sidebar app shell with filterable tables on the PC; sidebar collapses to a menu on phones.
- Headings, labels and numbers in Barlow Condensed (uppercase for titles and table headers); body in Barlow. 16px base.
- ID card: dark card with a red top stripe; photo, name, address, phone, plan left; QR on a white square right.

## Success criteria (approved)

"Done" = every item below passes when performed in the deployed app. The orchestrator verifies these against the running app after the build (not only the builder's tests) and records the result in `build-report.md` / `validation.md`.

**Check-in**
1. Valid member scans on the tablet → photo and name shown, one attendance row recorded.
2. Expired member scans → red screen, nothing recorded.
3. Same member scans again within 3 hours → "already checked in", still one row.
4. Reissue a card → old QR rejected, new QR works.
5. Manual check-in by name on the PC → same rules, row marked manual.

**Members and money**
6. Create a member with photo and consent → downloadable card with the agreed layout; its QR works at the tablet.
7. Renew a member with 5 days left → new expiry extends from the old expiry, not today.
8. Void that renewal → old expiry restored, amount gone from income.
9. Record a ₱50 walk-in → appears in today's attendance (as walk-in) and today's income.
10. Import the spreadsheet CSV → members created with their expiry dates and ₱0 in payments; bad rows listed, not skipped silently.

**Reminders**
11. Member expiring in 3 days → SMS sent (log provider in the demo) at the next 9 AM run; running the job again sends nothing new.
12. The reminder list shows every send, including failures; a failed run shows the red banner on the owner's dashboard.

**Access and accountability**
13. Every write on the shared PC asks for a PIN; the audit log shows that person with before/after values.
14. A staff account is refused on owner-only actions; the device login is refused on everything except check-in.
15. Owner logs in from a phone outside the gym → sees today's attendance and income.
16. A member's QR contains only a random token.

**Demo-ready** (the build's finish line)
17. Deployed to the production Worker on `workers.dev` with sample data; weekly backup running; one test restore done.

**Launch checklist** (only if the gym adopts it)
18. Real member spreadsheet imported; SMS provider live and sender name registered; members told how to get their virtual ID.

## Left to the builder

- Exact columns, types and indexes (tables are fixed above).
- UI layout and components beyond the screens named here.
- QR scanning library and card rendering approach (must run in the browser).
- SMS provider choice between PhilSMS and Semaphore.
- How the weekly backup export is triggered.
