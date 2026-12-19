# Gym Management System: agent rules

Admin-only web app for a local gym in the Philippines: QR check-in, members and virtual ID cards, payments and walk-ins, and SMS expiry reminders. TypeScript on Cloudflare (Hono on Workers, React + Vite, D1 with Drizzle, R2, Cron Triggers). Own portfolio project, built for a real gym.

## Where things are
- Own project: `.ai/`, `AGENTS.md` and `CLAUDE.md` are committed and public. The AI block in `.gitignore` says which working files stay local.
- Design (source of truth for behaviour, theme and success criteria): `docs/superpowers/specs/2026-12-19-gym-management-design.md`.
- Context: `.ai/context/` (README lists them). PRD, DECISIONS (don't re-argue these), BACKLOG (what's next), PROGRESS (session log).
- Each feature has a folder `.ai/plans/<feature>/` (copy `.ai/plans/_template/`): `plan.md` (the plan), `build-report.md` (written at the end of the build), `validation.md` (written at validation), and `agents/` (subagent outputs). Stages hand off through these files, not the chat.
- Subagent contracts: `.ai/agents/<role>/CONTEXT.md`. Output format for every subagent: `.ai/agents/RESULT.md`.
- Test baseline: `.ai/context/BASELINE.md`.

## Off-limits
- **The repo is public.** Never commit real member data: the gym's member spreadsheet, CSV exports, photos, phone numbers, addresses. Use made-up sample data only.
- Never deploy to production, run remote D1 migrations, or change Cloudflare settings. The orchestrator does that with the developer.
- Never send real SMS or email from tests or dev. Providers are faked locally.
- Don't add dependencies the plan doesn't name without saying why in your Result block.

## Code conventions
- TypeScript strict. One language for `src/server`, `src/client`, `src/shared`.
- Server features live in `src/server/<feature>/` as `<feature>.routes.ts` (HTTP only), `<feature>.service.ts` (business rules, a class), `<feature>.repo.ts` (Drizzle queries only, a class). Dependencies come in through constructors, built per request.
- Data stays as plain typed objects from Drizzle: no entity classes, no base repository class, no DI container, no inheritance hierarchies.
- Stateless rules (date math, expiry checks) are pure functions with unit tests.
- Every request body is validated with the shared schemas in `src/shared/`.
- Every write goes in the same D1 batch as its audit-log entry. Exception: housekeeping fields that aren't a person's action (e.g. a device's `last_seen_at`, throttled to once per 5 minutes) are written without an audit row.
- Tests in one file share one D1 database: start each test from known state (e.g. a `beforeEach` that empties the tables the file uses); never assume a fresh database.
- Dates and the daily job use Asia/Manila time.
- UI uses the theme tokens from the design doc (CSS variables); no raw hex in components. Status is never shown by color alone.

## Validation
Run from the repo root with Node 24 after `npm ci` (first time: `npx playwright install chromium`).
```
npm run lint        # ESLint + Prettier check
npm run typecheck   # wrangler types + tsc
npm test            # Vitest in workerd against local D1
npm run build
npm run test:e2e    # Playwright (Chromium) against vite dev
```
- Compare results with `.ai/context/BASELINE.md`. Report only new failures, and paste the raw output for them.
- Write the results to `.ai/plans/<feature>/validation.md`.

## Secrets
- Never put secrets in AI files. `.env` / `.env.local` / `.dev.vars` stay gitignored; `.env.example` / `.dev.vars.example` is committed.
- Production secrets (SMS API key, Access settings) live in Worker secrets only.
- **Scrub raw output as you write it** into `validation.md`, `build-report.md` or a Result block: replace tokens, keys, connection strings, emails, internal URLs and home-directory paths with `<redacted>` (paths: `~/…`). Check again before committing.

## Working on a delegated task (any builder: Claude subagent or Codex)
- Follow your contract (`.ai/agents/<role>/CONTEXT.md`, or the absolute path in your prompt): touch only what it allows.
- Never edit `.ai/context/`, `AGENTS.md`, `CLAUDE.md`, or the plan. Don't commit, merge or push: the orchestrator commits after checking your work.
- When your prompt gives absolute paths for the plan, contract or output file, use those, not a `.ai/` copy in your worktree.
- Write your output to the file your prompt names, ending with the Result block from `.ai/agents/RESULT.md`. Status is honest: anything unchecked is `partial`.
