# CI tests run on Node 20, past end of life

Severity: low. Source: `.planning/audits/drift-2026-12-29.md` D9, checked at `f3b6f98`.

## Evidence
`.github/workflows/test.yml` sets `node-version: 20` (end of life April 2026); `.github/workflows/dawn-publish.yml` uses 24.

## Do
Set 24 in `test.yml` and confirm the run is green.
