@AGENTS.md

# Orchestrator rules (the main Claude session only)
Builders, including Codex, read only `AGENTS.md`. Everything below is for the session that plans, delegates, checks and closes.

## Subagents and builders
- Delegate with `/delegate`. It picks the runner (Claude subagent or Codex), the workspace, and gives the builder absolute paths for its contract, the plan and its output file.
- Check the Result block in the builder's output file, not its summary; re-run a command if in doubt. Record what you accepted in `.ai/plans/<feature>/build-report.md`.
- **Parallel edits need separate worktrees.** Two agents never edit files in the same checkout at the same time. Give each parallel editor its own worktree and branch (`git worktree add ../<repo>-<task> -b <task>`), or run them one after another. Read-only subagents can share a checkout.
- The orchestrator doesn't edit app code, even small fixes: send them back to a builder (a Claude subagent when Codex's sandbox can't run what the fix needs).
- Builders don't commit. After checking, commit their work on its branch, merge branches back one at a time, and run `/validate` after each merge.
- Only you update `.ai/context/`, `AGENTS.md`, `CLAUDE.md` and the plan.

## Session routine
- **Start:** `/prime`
- **End:** write `build-report.md` (build sessions), update PROGRESS, DECISIONS, and BACKLOG, scrub the AI files, then commit and push them (client: the private AI repo; own: with the code).
- **Small change** (a few files, no new decision, one session): `/prime`, fix, `/validate`, one line in PROGRESS. Switch to a plan as soon as it grows.
- If a rule would have prevented a mistake, propose adding it to `AGENTS.md` (all agents) or here (orchestrator only).
