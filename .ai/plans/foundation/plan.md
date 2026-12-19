# Plan: foundation
Status: approved
Backlog item: [BACKLOG.md → Now → foundation](../../context/BACKLOG.md)    PRD: [Features → Project setup, deploy, login…](../../context/PRD.md)

Design (source of truth): `docs/superpowers/specs/2026-12-19-gym-management-design.md`, sections **Users and devices**, **Shared front-desk PC**, **Audit log**, **Owner-only actions**, **Data model**, **Migrations**, **Environments, testing, delivery**, **Stack**, **Code structure**, **API**, **Security**, **Theme**.

## Goal
A deployed, tested skeleton that every later feature builds on: the app runs locally, on staging and on production (`*.workers.dev`); people log in through Cloudflare Access and the app admits only active staff; owner, staff and the shared front-desk account get the right permissions; front-desk writes require a staff PIN; the owner manages staff and pairs the tablet as a device; every write lands in an append-only audit log the owner can browse; CI checks every push. The UI shell uses the approved red-and-black theme.

## Success criteria (checkable)
Unit/API tests run with Vitest in the Workers pool against local D1 (`npm test`); E2E with Playwright against `wrangler dev` (`npm run test:e2e`).

- [ ] **Access JWT required outside local.** With `ENVIRONMENT=staging`, a request with no `Cf-Access-Jwt-Assertion`, a bad signature, wrong audience or an expired token gets `401 {error:{code:"unauthenticated"}}`; a forged `Cf-Access-Authenticated-User-Email` header alone is ignored. Test: `src/server/auth/access.test.ts` (sign test tokens with a local key pair and a stubbed JWKS).
- [ ] **Dev identity only in local.** The `.dev.vars` dev identity works when `ENVIRONMENT=local` and is refused (401) for any other value. Test: `src/server/auth/access.test.ts`.
- [ ] **Only active staff get in.** A valid identity whose email is not in `staff`, or whose row is `active=false`, gets `403 {error:{code:"not_staff"}}`; the UI shows a "Not authorised" screen. Test: `src/server/auth/auth.routes.test.ts`; E2E `e2e/auth.spec.ts`.
- [ ] **`GET /api/me`** returns `{id,name,email,kind}` for owner, staff and front-desk. Test: `auth.routes.test.ts`.
- [ ] **Owner-only routes refuse others** (design criterion 14, part). `staff` and `front_desk` get 403 on `/api/staff*`, `/api/devices*`, `/api/audit`. Test: `src/server/staff/staff.routes.test.ts`, `devices.routes.test.ts`, `audit.routes.test.ts`.
- [ ] **Front-desk writes need a PIN** (design criterion 13). Through the `front_desk` account a write with no actor/PIN gets `401 {code:"pin_required"}`; wrong PIN `401 {code:"pin_invalid"}`; the 5th wrong try locks that person (`423 {code:"pin_locked"}`) until the owner unlocks; correct PIN applies the write and the audit row has `actorId` = that person and `via` = the front-desk account. A `front_desk` account can never be the actor. Personal logins (owner, staff) write with no PIN and are the actor themselves. Test: `src/server/auth/pin.test.ts`; client PIN-retry unit tests; E2E `e2e/pin.spec.ts` covers the owner login (no dialog) and the "via" display. The full front-desk PIN write E2E moves to members-and-card: the foundation has no staff-level write (design → Owner-only actions), and faking the save was rejected.
- [ ] **Staff management.** Owner can create (name, email, kind), edit, deactivate/reactivate, set/reset PIN, and unlock a PIN. Emails unique (case-insensitive). Deactivated staff are refused on their next request. PINs are exactly 4 digits and stored salted+hashed, never returned. Test: `staff.routes.test.ts`.
- [ ] **Devices** (design criterion 14, part). Owner creates a device and gets its token **once**; only the hash is stored. A device token authenticates only `/api/station/*` (here: `GET /api/station/ping` → `{deviceName}`); on every other `/api` route it is refused (401). A revoked token is refused everywhere. Test: `src/server/devices/devices.routes.test.ts`.
- [ ] **Station page pairs.** `/station` (outside Access) asks for a device token once, stores it in the browser, calls `/api/station/ping`, and shows "Paired as <name>" or "Not paired / revoked". E2E: `e2e/station.spec.ts`.
- [ ] **Audit log.** Every write above (staff create/edit/deactivate/PIN set/reset/unlock, device create/revoke) writes one `audit_log` row in the **same D1 batch** as the change, with actor, via, action, entity, before/after JSON, time. There is no update/delete path for audit rows. `GET /api/audit` (owner) filters by actor, action, date range, paginated. Test: `src/server/audit/audit.test.ts` (including: if the write fails, no audit row; if the audit insert fails, no write).
- [ ] **Error format.** Every API error is `{error:{code,message}}` with the right status; Zod validation errors are `400 {code:"invalid", fields:{...}}`; unknown routes 404 in the same shape; unhandled errors 500 without stack traces. Test: `src/server/app.test.ts`.
- [ ] **Theme and shell.** App shell (sidebar on desktop, menu on phones) with Dashboard placeholder, Staff, Devices, Activity log; owner-only items hidden for others. Tailwind + shadcn/ui themed only through the design tokens; Barlow Condensed / Barlow loaded; no raw hex in components (`npm run lint` rule or grep check in CI). Manual check against the approved preview.
- [ ] **Deployed.** Staging and production Workers each have their own D1 and R2, migrations applied, sample seed on staging and production (demo). Access protects both apps; `/station` and `/api/station/*` (and later `/api/checkins`) bypass Access. Manual: owner logs in from a phone on mobile data and sees the shell with their name (design criterion 15, login part).
- [ ] **CI green.** GitHub Actions on push/PR runs lint, typecheck, unit/API tests, build. A failing test fails the run.
- [ ] `AGENTS.md` → Validation and `context/BASELINE.md` filled in by the orchestrator from the real commands.

## Out of scope
- Members, plans, payments, attendance, check-in, cards, reminders, reports, import, backup export (later plans). Their tables are **not** created here.
- `POST /api/checkins` (check-in plan); the station page only pairs and pings here.
- Dashboard numbers (placeholder only).
- Email of any kind; custom domain.
- Light mode.

## Context to read
- Files: none yet (empty repo apart from AI files and the design).
- Context / reference: design doc sections listed at the top; `AGENTS.md` (code conventions, off-limits); `context/DECISIONS.md`.
- External docs to check while building (current versions, not memory): Cloudflare Vite plugin + React template (`npm create cloudflare`), Hono on Workers, Drizzle with D1 (`drizzle-kit` + `wrangler d1 migrations`), `@cloudflare/vitest-plugin` (successor of `vitest-pool-workers`), Cloudflare Access JWT validation (team domain, `aud`, `/cdn-cgi/access/certs`), Access for `workers.dev`, shadcn/ui with Tailwind v4 + Vite.
- Do not load: `.superpowers/` (old previews), `node_modules/`.

## Approach
- **Scaffold** with C3's React + Vite template on the Cloudflare Vite plugin (one Worker serves the SPA as static assets and `/api/*` via Hono). TypeScript strict. npm.
- **Layout** per design: `src/server/<feature>/{routes,service,repo}.ts` (service and repo are classes; deps via constructor, built per request in a small `buildServices(env, ctx)`); `src/client/` (React Router routes, TanStack Query, shadcn/ui components under `src/client/components/ui`); `src/shared/` (Zod schemas, types, pure functions).
- **Database (this plan's tables only)**: `staff` (id, name, email unique lower-case, kind `owner|staff|front_desk`, pin_hash, pin_salt, pin_failed_count, pin_locked_at, active, created/updated), `devices` (id, name, token_hash unique, created_by, revoked_at, last_seen_at), `audit_log` (id, actor_type `staff|device|system`, actor_id, via_id nullable, action, entity_type, entity_id, before_json, after_json, created_at), `settings` (key, value; seed `gym_name`). Drizzle schema in `src/server/db/schema.ts`; `drizzle-kit generate` → `migrations/`; applied with `wrangler d1 migrations apply`.
- **Auth**: Hono middleware resolves identity: if `ENVIRONMENT=local` and `DEV_IDENTITY_EMAIL` is set, use it; otherwise verify `Cf-Access-Jwt-Assertion` with `jose` (`createRemoteJWKSet(https://<team>.cloudflareaccess.com/cdn-cgi/access/certs)`, issuer = team domain, audience = `ACCESS_AUD`). Then load the `staff` row by email; 403 if missing/inactive. Puts `{staff}` on the context. `requireOwner` guard.
- **Device auth**: separate middleware on `/api/station/*` only: `Authorization: Bearer <token>` → SHA-256 → lookup non-revoked device. Device tokens: 32 random bytes, base64url. Staff identity is never accepted on station routes and device tokens are never accepted elsewhere.
- **PIN / actor**: `resolveActor` middleware on write routes. Personal login → actor = self. `front_desk` → requires `X-Actor-Id` + `X-Actor-Pin` headers; checks the person is active, kind `owner|staff`, not locked; verifies PIN = SHA-256(salt‖pin) compared in constant time (cheap enough for the 10 ms CPU limit; the lockout is the real protection for a 4-digit PIN). 5 consecutive failures → locked. Client: a `PinDialog` (pick name + 4-digit PIN) that the API client shows when `/api/me` says `kind=front_desk`, then retries with the headers. The PIN is not remembered between writes.
- **Audit**: `AuditRepo.entry(...)` returns a prepared statement; services pass the change statement(s) and the audit statement to `db.batch([...])` so both commit or neither does. Before/after are plain JSON of the changed row (never PIN hashes or tokens).
- **Errors**: `HTTPException`-based app errors with codes, one `onError` + `notFound` handler producing the shape; Zod via `@hono/zod-validator` with a hook that formats `400 invalid`.
- **Environments**: `wrangler.jsonc` with `env.staging` and `env.production` (own `name`, D1, R2 bucket, vars `ENVIRONMENT`, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`). Local uses `.dev.vars` (`ENVIRONMENT=local`, `DEV_IDENTITY_EMAIL`); `.dev.vars.example` committed. R2 binding created now (empty) so later plans don't touch infra.
- **Seed**: `scripts/seed.sql` (or TS) with made-up data: one owner, two staff with PINs, one front-desk account, `gym_name = "IronGym"` placeholder. Never real data.
- **UI**: Tailwind v4 + shadcn/ui; map shadcn CSS variables (`--background`, `--primary`, `--destructive`, …) onto the design tokens in one CSS file; `dark` only. Fonts via `@fontsource/barlow` and `@fontsource/barlow-condensed`. Lucide icons (shadcn default). Screens: Not authorised, Shell, Dashboard placeholder, Staff list + form + PIN set/reset/unlock, Devices list + create (token shown once with copy button) + revoke, Activity log table with filters, `/station` pairing screen (black, red frame, per the preview).
- **Risk first**: Task 1 proves Access on `workers.dev` with a bypass path before anything depends on it. If it fails, stop and return to the developer (fallbacks to discuss: a cheap domain, or in-app login).

## Tasks
- [x] 1. **Access spike (orchestrator + developer, before delegating)**
  - [x] 1.1 Developer creates the Cloudflare account, runs `npx wrangler login`, enables Zero Trust (free plan; note whether a card was required) and picks the team name.
  - [x] 1.2 Deploy a throwaway hello-world Worker to `workers.dev`; enable Access on it with a One-time PIN login and an "everyone" policy; add a **bypass** policy for `/station*` and `/api/station/*`.
  - [x] 1.3 Confirm: protected path asks for the email PIN and the Worker receives `Cf-Access-Jwt-Assertion`; bypass paths load without login; note the team domain and the app `aud`. Record results in the Progress log. Delete the throwaway Worker. **If any check fails, stop the plan.**
- [x] 2. **Scaffold and tooling** (commit 07bb4ff on `foundation`)
  - [x] 2.1 C3 React + Vite template on the Cloudflare Vite plugin; add Hono for `/api/*`; TS strict; folder layout `src/server`, `src/client`, `src/shared`.
  - [x] 2.2 ESLint (typescript-eslint, react-hooks) + Prettier; scripts `lint`, `typecheck`, `test`, `test:e2e`, `build`, `dev`, `db:generate`, `db:migrate:local`, `db:seed:local`.
  - [x] 2.3 Vitest with `@cloudflare/vitest-plugin` (was `vitest-pool-workers`, now deprecated) (migrations applied to the test D1 in setup); Playwright against `wrangler dev`/`vite dev`; one passing smoke test each.
  - [x] 2.4 `.dev.vars.example`; confirm `.gitignore` covers `.dev.vars`, `.wrangler/`, `node_modules/`, `dist/`, Playwright reports.
- [x] 3. **API core** (commit b4c76f2): Hono app, error handler + not-found, Zod hook, `buildServices`, typed `Env` bindings. Tests for the error shape.
- [x] 4. **Database** (commit 9414a7b): Drizzle schema for `staff`, `devices`, `audit_log`, `settings`; first migration; seed script with made-up data.
- [x] 5. **Auth** (commit eaff3e9): Access JWT + dev identity middleware, staff lookup, `requireOwner`, `GET /api/me`. Tests per criteria.
- [x] 6. **Audit** (commit 4f96ccf): `AuditRepo`, batch helper, `GET /api/audit` (owner, filters, pagination). Atomicity tests.
- [x] 7. **PIN / actor** (commit 4597ad2): hashing helpers (pure, tested), `resolveActor` middleware, lockout. Tests per criteria.
- [x] 8. **Staff management API** (commit c5e959b): routes/service/repo, all writes through actor + audit. Tests.
- [x] 9. **Devices API + station auth** (commit 3fd297e): create (token once), list, revoke, `GET /api/station/ping`. Tests.
- [x] 10. **UI foundation** (commit 8c19028): Tailwind + shadcn/ui, theme mapping, fonts, React Router, TanStack Query, API client with error handling and the PIN retry, app shell, Not authorised screen.
- [x] 11. **UI screens** (commit 7f49f7c): Staff, Devices, Activity log, `/station` pairing. Playwright specs `auth`, `pin`, `station`.
- [x] 12. **CI** (commit f6b203f) [parallel with 11: edits only `.github/`]: GitHub Actions workflow (Node 24, `npm ci`, lint, typecheck, test, build; Playwright optional job).
- [x] 13. **README** (commit e0fa49e) [parallel with 11: edits only `README.md`]: what, why, stack, local setup, scripts, environments, screenshots placeholder. Sample data only.
- [ ] 14. **Deploy (orchestrator + developer)**: create staging/production D1 + R2; set vars; apply migrations; seed; deploy both; configure Access apps (protect app, bypass station paths) for both; manual checks from a phone on mobile data.
- [ ] 15. **Close-out (orchestrator)**: fill `AGENTS.md` → Validation and `context/BASELINE.md`; verify every success criterion; write `build-report.md` and `validation.md`.

Builders own tasks 2–13 (sequential in one worktree, except 12 and 13 which may run alongside 11 in their own worktrees). Tasks 1, 14 and 15 are the orchestrator's with the developer, because they need the Cloudflare account and touch production.

## Validation
- Automated (after task 2 these become the `AGENTS.md` Validation block):
  ```
  npm run lint
  npm run typecheck
  npm test
  npm run build
  npm run test:e2e
  ```
  Compared against `context/BASELINE.md` (first baseline is taken at the end of task 2).
- Manual:
  - Local: `npm run dev`; switch `DEV_IDENTITY_EMAIL` between the seeded owner, a staff member and the front-desk account; check menus, owner-only refusals, and the PIN dialog only on front-desk writes.
  - Staging: log in through Access with an unknown email → "Not authorised"; with the owner email → shell; add a staff member, set a PIN; log in as the front-desk account in another browser and edit that staff member's name with the PIN; check the activity log shows the person and "via Front desk".
  - Tablet (or a phone as stand-in): open `/station` on staging without logging in, pair with a new device token, see "Paired as …"; revoke it in Devices, reload, see "revoked".
  - Owner phone on mobile data: production URL → Access PIN → shell with their name.

## Progress log
<!-- date: what was done, what's next, any gotchas. Update before every reset. -->
- 2026-12-19: Plan written. Next: task 1 (Access spike) with the developer once the Cloudflare account exists.
- 2026-12-19: **Task 1 done, Access works on workers.dev.** Team domain `jessi-build.cloudflareaccess.com`. Zero Trust free plan required a payment card. Checks on the throwaway Worker: `/` and `/api/other` → 302 to the Access login; `/station` and `/api/station/ping` → 200 without login; after the email PIN the Worker received `Cf-Access-Jwt-Assertion` with `iss` = team domain and `aud` = the app's AUD tag. Throwaway Worker deleted.
  Gotchas for task 14 (dashboard, not docs-obvious):
  - One-time PIN is not on by default: Zero Trust → Integrations → Identity providers → Add → One-time PIN.
  - A hand-made self-hosted app on a workers.dev host did nothing by itself. What protects production is the Worker's **Access tab → Protect this Worker behind Access → "All traffic"** with an Allow/Everyone policy. The Domains & Routes toggle alone only covered **Previews**.
  - Path bypass works as separate self-hosted apps with the **full** host (`<worker>.<subdomain>.workers.dev`) + path, policy Bypass/Everyone. The domain field splits host and domain: easy to drop the worker-name part.
  - The `aud` is per Access application: read the real one from the app created for each environment and put it in `ACCESS_AUD`.
  - Account workers.dev subdomain was auto-created as `access-spike` by the first deploy; developer to rename it (Workers & Pages → Account details → workers.dev subdomain) before task 14.
  - Leftover dashboard items to delete: the `station`, `api/station` and `access-spike - Cloudflare Workers` Access applications.
  Next: task 2 (builders).
- 2026-12-19: Developer renamed the workers.dev subdomain to `jessi-build` (Workers serve at `<worker>.jessi-build.workers.dev`) and deleted the three leftover spike Access applications. Task 14 prerequisites clear.
- 2026-12-19: **Task 2 done** (builder-1, commit 07bb4ff on branch `foundation`, worktree `../gym-management-sys-foundation`). All five checks green; baseline taken. Deviations accepted: `@cloudflare/vitest-plugin` 1.13 + vitest 5 (pool-workers deprecated); TypeScript 6.0.3 (typescript-eslint 8.76 doesn't support 7); `@cloudflare/vite-plugin` kept at 1.72 (2.x just released; duplicate wrangler/workerd until upgraded); `allowScripts` in package.json for npm 12; `worker-configuration.d.ts` generated by `wrangler types`, not committed. Gotchas: `db:generate`/`db:seed:local` fail until task 4; CI (task 12) must keep `allowScripts` and run `npx playwright install chromium`. Next: task 3 (API core).
- 2026-12-19: Tasks 3 and 4 done (builder-2, builder-3 on Claude). PIN storage format fixed: salt = 16 random bytes as lower-case hex, hash = hex(SHA-256(salt-hex + pin)); task 7 must match. Seed: owner has no PIN; Maria 1234, Paolo 5678. Tasks 5–9 switch to Codex (orchestrator installs packages first). Next: task 5 (auth).
- 2026-12-19: Task 5 done (Codex, with two fixes). Staff auth is app-wide middleware (fail closed); only `/api/health` and `/api/station/*` skip it, so task 9's station routes must use that prefix. Codex on Linux needed an AppArmor userns profile for bubblewrap; its sandbox can't open loopback, so tests/e2e are run outside it. Task 14: `ENVIRONMENT=local` is a top-level wrangler var; staging/production must set their own. Next: task 6 (audit).
- 2026-12-19: Task 6 done (Codex high reasoning; test isolation fixed by a Claude subagent). Services write through `AuditRepo.entry()` + `AuditRepo.batch()`. D1 is shared across tests in a file: rule added to AGENTS.md. Next: task 7 (PIN / actor), must match the PIN format above.
- 2026-12-19: Task 7 done (Codex high, no fixes). Write routes use `resolveActor` → `c.var.actor = {actorId, viaId}`. Every failed PIN attempt is audited (`staff.pin_failed`), plus `staff.pin_locked` and `staff.pin_failures_cleared`. Next: task 8 (staff API).
- 2026-12-19: Task 8 done (Codex high, no fixes). Routes: GET/POST /api/staff, PATCH /:id, POST /:id/deactivate|reactivate, PUT /:id/pin, POST /:id/pin/unlock. Gap found: owner can edit own email and lose Access match; fix goes with task 9. Next: task 9 (devices + station auth).
- 2026-12-19: Task 9 done (Codex high; last-seen fix by Codex). Server side complete (tasks 2–9). Device routes: POST/GET /api/devices, POST /api/devices/:id/revoke, GET /api/station/ping (Bearer). Any Bearer header off /api/station/* is 401. `last_seen_at` ≤ once per 5 min, not audited (AGENTS.md exception). Staff edit refuses own email (409 self_email_change). Next: task 10 (UI foundation) on a Claude subagent (installs).
- 2026-12-19: Task 10 done (Claude). `npm test` runs two Vitest projects: `workers` (server) and `client` (node, mocked fetch). Workers project pins ENVIRONMENT/DEV_IDENTITY_EMAIL/ACCESS_* so `.dev.vars` can't leak into tests; any new auth-related var must be pinned there too. Design `--muted`/`--border` stored as `--muted-token`/`--border-token` (clash with shadcn). PIN dialog uses a numeric staff ID until task 11 adds `GET /api/staff/actors`. Next: task 11 (screens + Playwright).
- 2026-12-19: Developer decision: no faked front-desk save in E2E. The real front-desk PIN write E2E moves to members-and-card (first staff-level write: add member). Pending before committing task 11: `X-Dev-Identity` hardening (top-level `ENVIRONMENT=local` in wrangler.jsonc makes a deploy without `--env` accept the header).
- 2026-12-19: Task 11 done (Claude; faked front-desk E2E removed; X-Dev-Identity hardened). `GET /api/staff/actors` (any login) feeds the PIN dialog. E2E: `X-Dev-Identity` header picks the user, only with ENVIRONMENT=local on localhost/127.0.0.1; `npm run e2e:db` resets `.wrangler/e2e`; Vite plugin sets ENVIRONMENT=local when E2E=1. `wrangler.jsonc` has no top-level ENVIRONMENT: task 14 must set it per env (never `local`). Not checked yet: phone layout of new screens, keyboard-only dialogs (manual checks). Next: tasks 12 (CI) and 13 (README) in parallel.
- 2026-12-19: Tasks 12 and 13 done (Codex, parallel worktrees), merged into `foundation` one at a time with full validation after each (76 tests, 6 e2e). CI is unverified until the first push. All builder tasks (2–13) done. Next: task 14 (deploy, orchestrator + developer), then 15 (close-out).
- 2026-12-19: Pushed `main` and `foundation`. First CI run on `foundation` (run 50502450260) green: `check` 59s (12 test files passed, npm 12.0.2 on the runner), `e2e` 1m0s (6 passed). Next: task 14 (deploy).
