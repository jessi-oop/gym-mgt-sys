# Subagent output format

Every subagent writes its output to a file, never only to chat:

`plans/<feature>/agents/<role>.md` (or `<role>-<n>.md` when the same role runs more than once)

The file can hold any notes the job needs, but it must **end with this block**, exactly in this shape:

```
## Result
Status: done · partial · blocked
Files changed:
- path/to/file          (or "none")
Commands run:
    <command>
    <raw output, trimmed to the relevant part>
Open questions:
- ...                   (or "none")
```

Rules
- **Raw output, not a summary.** "Tests pass" is not enough. Paste the line that shows the totals, scrubbed as `AGENTS.md` → Secrets says.
- **Status is honest.** Anything that wasn't checked is `partial`, with what's missing listed under open questions.
- The orchestrator checks this block (re-running a command if in doubt), then records what it accepted in `build-report.md`. Subagents never edit `context/`, `AGENTS.md`, or the plan.
