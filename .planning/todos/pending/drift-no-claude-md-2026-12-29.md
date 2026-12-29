# No CLAUDE.md, so the repo's rules are scattered

Severity: low. Source: `.planning/audits/drift-2026-12-29.md` D6, checked at `f3b6f98`.

## Evidence
No CLAUDE.md or AGENTS.md is tracked or in history. The rules sit in file comments: `dawn-chrome.json:2` (edit, then sync), `.github/workflows/dawn-publish.yml:3` (new site file: run sync), `.smoke/RESULTS.md:38` (do not edit check-site.py), index.html's analytics header (do not fork). Pitfall seen: burns #3 and #4 sat unpushed on local main, so CI never ran them (`.planning/audits/coverage-2026-12-28.md:7`).

## Do
Write a short CLAUDE.md: test commands, the four vendored or shared parts with their sync commands, EN + 繁中 copy kept in both markup and dictionary, push after merging to main.
