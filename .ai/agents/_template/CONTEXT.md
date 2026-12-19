# Agent contract: <role>
Copy this folder to `agents/<role>/` for any subagent that edits files or that will be used again.

**Job:** <one sentence>

**Can touch:** <files or folders>
**Must not touch:** `context/`, `AGENTS.md`, `CLAUDE.md`, `plans/<feature>/plan.md`, <others>

**Reads:**
- <links to global files, and which section>

**Do not load:** <files that would only add noise>

**Runner:** claude (subagent) · codex (`codex exec`)

**Workspace:** same checkout · own worktree (required if it edits files while another agent does)

**Output:** `plans/<feature>/agents/<role>.md`, ending with the block in [RESULT.md](../RESULT.md)

**Check before finishing:**
- [ ] <command or condition>
