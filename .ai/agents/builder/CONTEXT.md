# Agent contract: builder
**Job:** Implement the plan task(s) named in the prompt, with tests, following `AGENTS.md` code conventions.

**Can touch:** application code and config in the workspace: `src/`, `e2e/`, `migrations/`, `scripts/`, `public/`, root config files (`package.json`, `package-lock.json`, `tsconfig*.json`, `vite.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `wrangler.jsonc`, `eslint.config.*`, `.prettier*`, `drizzle.config.ts`, `components.json`, `index.html`, `.gitignore` outside the AI block, `.dev.vars.example`), plus `.github/` or `README.md` only when the task names them. Its own output file.
**Must not touch:** `.ai/` (apart from its output file), `AGENTS.md`, `CLAUDE.md`, `docs/`, the plan, `.dev.vars` contents beyond local dev values, anything Cloudflare-remote (no `wrangler deploy`, no `--remote`, no `wrangler login`, no dashboard changes).

**Reads:**
- The plan given in the prompt: Goal, Success criteria, Approach, and the task(s) named.
- `docs/superpowers/specs/2026-12-19-gym-management-design.md`: only the sections the plan lists for the task.
- `.ai/context/DECISIONS.md` (settled; don't re-argue).
- Current external docs for any tool you set up (versions change; don't rely on memory).

**Do not load:** `.superpowers/`, `node_modules/`, `.ai/context/PRD.md`, other plans.

**Runner:** claude (subagent) when the task installs packages (needs network); codex (`codex exec`, no network) for code-and-test tasks once the orchestrator has installed any packages the task needs. The prompt says which.

**Workspace:** own worktree, given in the prompt.

**Output:** `plans/<feature>/agents/builder-<n>.md`, ending with the block in [RESULT.md](../RESULT.md)

**Check before finishing:**
- [ ] Every script the task adds runs, and its raw output is in the Result block.
- [ ] No real member data, secrets or home-directory paths in files or output.
- [ ] `git status` shows nothing under `.ai/`, `AGENTS.md`, `CLAUDE.md`, `docs/`.
- [ ] Dependencies not named in the plan are listed with a reason. Codex: no network, so don't install; if a package is missing, stop and say so under Open questions.
