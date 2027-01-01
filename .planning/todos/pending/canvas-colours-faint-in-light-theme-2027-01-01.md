# The exhibit's chart is faint in the light theme

Severity: medium. Source: `.planning/audits/coverage-2027-01-01.md`, checked at `0520a5c`.

## Evidence
`draw()` in `doubleslit.js` paints fixed colours over the themed canvas background (`--bg-2`). On the light `#f6f1e6`, histogram
bars `#ff8a3d` reach 2.08:1 and the predicted curve `#7fc8ff` 1.61:1; WCAG 1.4.11 asks 3:1. Known-bug check in `test-coverage-6.js`.

## Do
Read the two colours from theme tokens (`--edge-orange` and `--edge-blue` already have light values), and redraw when `data-theme`
changes. Then turn the check into a plain `ok`.
