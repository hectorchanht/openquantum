# Known bugs never fail CI and were never filed

Severity: medium. Source: `.planning/audits/drift-2026-12-29.md` D4, checked at `f3b6f98`.

## Evidence
`test.js:211-213` prints known bugs and exits on `failed` only, so a sixth known-bug check starting to fail stays green. An already fixed one (`test-coverage-2.js:380-381`) that regresses is also reported as known, not failed. The five current ones lived only in audit prose: `.planning/todos/pending/` was empty before this sweep.

## Do
Pin the expected known-bug names in `test.js`: fail on any name not on the list, and turn fixed checks at `test-coverage-2.js:380-381` into plain `ok`.
