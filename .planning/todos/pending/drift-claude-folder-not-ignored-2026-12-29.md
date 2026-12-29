# `.claude/` is not ignored and merged worktrees pile up

Severity: low. Source: `.planning/audits/drift-2026-12-29.md` D10, checked at `f3b6f98`.

## Evidence
There is no `.gitignore`, so `git status` in the main checkout always shows `?? .claude/`, and Pages publishes from the tracked tree. Seven older worktrees under `.claude/worktrees/` are clean and have 0 commits missing from main.

## Do
Add a `.gitignore` with `.claude/worktrees/` and `.codegraph/`. Remove the seven worktrees after checking no live session uses them.
