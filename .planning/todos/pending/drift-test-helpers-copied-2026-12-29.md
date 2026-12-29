# Test helpers are copied between coverage files

Severity: low. Source: `.planning/audits/drift-2026-12-29.md` D11, checked at `f3b6f98`.

## Evidence
dup-sweep: 7 clones, 68 duplicated lines of 2227, all in tests, none in product code. The fake page in `test-coverage.js:90-127` is an older copy of `page()` in `test-coverage-2.js:22-65`, which is already exported. The run-alone footer is repeated in `test-coverage.js:188`, `test-coverage-2.js:401`, `test-coverage-3.js:150` and `test-coverage-4.js:173`.

## Do
Have `test-coverage.js` reuse the exported `page()`, and move the footer and `knownBug` into one small test helper. Target: 0 clones.
