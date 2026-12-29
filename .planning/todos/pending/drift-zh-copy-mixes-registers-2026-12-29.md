# 繁中 page mixes Cantonese and written Chinese

Severity: low. Source: `.planning/audits/drift-2026-12-29.md` D7, checked at `f3b6f98`.

## Evidence
In the `const I` dictionary (`index.html:171`), zh `promise` and `sections` are Cantonese ("由而家起…唔再神秘"), while `status`, `gate` and all of `doubleslit.js:163-199` are written Chinese. `test.js` forbids Cantonese characters in the entrance only, and its roadmap checks (`test.js:140-141`) pin Cantonese strings.

## Do
Hector picks one register for the page; then rewrite the odd part and update the pinned strings in `test.js`.
