# The page promises an analytics opt-out it does not have

Severity: medium. Source: `.planning/audits/drift-2026-12-29.md` D2, checked at `f3b6f98`.

## Evidence
`index.html:176` says "opt-out in footer/settings". Nothing on the page calls `DA.setOptOut` (`test-coverage-2.js:394`). The footer links to https://dawnstudio.app/privacy, whose switch writes `dawn-analytics-off` to localStorage. localStorage is per origin, so by code reading that switch cannot turn analytics off on openquantum.dawnstudio.app (not tried in a browser). Do-Not-Track does work.

## Do
Add an opt-out control on this origin wired to `DA.setOptOut`. Prefer doing it once in the shared dawn-chrome footer: other subdomains using the same module and footer should have the same gap.
