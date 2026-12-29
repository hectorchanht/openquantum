# A stray % in the link kills the exhibit

Severity: medium. Source: `.planning/audits/drift-2026-12-29.md` D1, checked at `f3b6f98`.

## Evidence
`doubleslit.js:105` says parseState "never throws"; `doubleslit.js:111-112` call `decodeURIComponent` unguarded. `?ref=50%` gives `URI malformed`, the page wiring aborts and no button works. Reproduced by `test-coverage.js:85` and `:188`. Reported 2026-12-07, open through five coverage audits.

## Do
Wrap the decode in try/catch and treat a bad pair as absent. Both KNOWN BUG lines then turn into passes.
