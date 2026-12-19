# Baseline

What the checks report on a **clean checkout**, before any of my changes. `/validate` compares against this and reports only new failures.
Refresh it when main moves (after a merge or an update from the client), and note when.

Taken: 2026-12-19 (refreshed after tasks 12–13)    Commit: 2381db4    Branch: foundation (not yet merged to main)
Toolchain (+ zod, @hono/zod-validator, drizzle-orm 0.45, drizzle-kit 0.31, jose 6.3, tailwindcss 4.3, shadcn 4.24, react-router 8.5, @tanstack/react-query 5.108): Node 24.20.0, npm 12.0.2, wrangler 4.176.0, vite 8.4.4, @cloudflare/vite-plugin 1.72.3, vitest 5.1.2, @cloudflare/vitest-plugin 1.13.0, hono 5.0.3, @playwright/test 1.66.1 (Chromium), TypeScript 6.0.3, ESLint 10.17.0, typescript-eslint 8.76.0; Linux

| Check | Command | Result | Known failures |
|---|---|---|---|
| Lint / analyze | `npm run lint` | 0 issues | none |
| Typecheck | `npm run typecheck` | 0 errors | none |
| Unit/API tests | `npm test` | 76 passed, 0 failed (workers + client projects) | none |
| Build | `npm run build` | ok | none |
| E2E | `npm run test:e2e` | 6 passed (own reset DB; no .dev.vars needed) | none |

## Known failures (details)
- none
