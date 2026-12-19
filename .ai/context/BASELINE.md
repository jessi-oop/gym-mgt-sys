# Baseline

What the checks report on a **clean checkout**, before any of my changes. `/validate` compares against this and reports only new failures.
Refresh it when main moves (after a merge or an update from the client), and note when.

Taken: <date>    Commit: <sha>    Branch: main
Toolchain: <language/framework versions, OS>

| Check | Command | Result | Known failures |
|---|---|---|---|
| Lint / analyze | | <n issues> | |
| Unit tests | | <passed / failed / skipped> | |
| Other tests | | | |
| Build | | | |

## Known failures (details)
<!-- Test name, error, and whether it's flaky. These are not mine to fix unless the backlog says so. -->
