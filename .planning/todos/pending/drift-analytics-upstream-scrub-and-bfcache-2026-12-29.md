# Two analytics bugs wait on the shared module

Severity: medium. Source: `.planning/audits/drift-2026-12-29.md` D5, checked at `f3b6f98`.

## Evidence
`scrub()` lets values from a JSON.parse error through (`test-coverage-3.js:57`); a page restored by the Back button stops counting (`test-coverage-4.js:173`). Both are filed upstream in dawn-analytics `.planning/todos/pending/`: `drift-2026-12-22-error-scrub-leaks-typed-text.md`, `drift-2026-12-22-bfcache-restore-stops-collection.md`. Canon v1.5.0 has no `pageshow` listener, so D3 alone does not fix the second.

## Do
Do not patch the copy here. When upstream ships the fixes, re-inline (see D3) and confirm both KNOWN BUG lines are gone.
