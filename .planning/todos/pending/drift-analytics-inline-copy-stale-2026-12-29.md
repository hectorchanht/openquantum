# Inlined Dawn Analytics is v1.3.0, canon is v1.5.0, and nothing checks it

Severity: medium. Source: `.planning/audits/drift-2026-12-29.md` D3, checked at `f3b6f98`.

## Evidence
`index.html:285` has `$lib_version: '1.3.0'`. `node ~/repos/dawn-analytics/scripts/check-inline.mjs index.html` exits 1 (stale or edited copy, canonical 1.5.0). Canon moved on 2026-12-13 (`8b90cfc`: session_end sends `duration_s`, not `duration_bucket`), so this site still sends the old field. The header (`index.html`, "inline THIS file byte-for-byte") names the check, but no workflow in `.github/workflows/` runs it.

## Do
Re-inline v1.5.0, update the pins in `test-coverage-3.js:41` ($lib_version) and `test-coverage-2.js:380` (duration_bucket), and add check-inline to `test.yml` as is done for dawn-chrome.
