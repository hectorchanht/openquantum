# Smoke docs are out of date

Severity: low. Source: `.planning/audits/drift-2026-12-29.md` D8, checked at `f3b6f98`.

## Evidence
`.smoke/RESULTS.md:3` is a 2026-12-10 run with 4155 chars; today it is 4137, still PASS. The vendored `.smoke/check-site.py` docstring says a dot-dir means "the deploy gate never ships it", but `24e42fa` records that Pages uploaded every tracked file; what hides it now is `functions/_middleware.js`.

## Do
Drop the dated result table and keep the re-run section (CI is the record). Fix the docstring in dawn-test-kit, then re-vendor.
