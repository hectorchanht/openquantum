# No structured data and no sitemap

Severity: low. Source: `.planning/audits/drift-2026-12-29.md` D12, checked at `f3b6f98`.

## Evidence
The Dawn consistency template v1 asks public pages for structured data and a sitemap entry. `index.html` has no `application/ld+json`; https://openquantum.dawnstudio.app/sitemap.xml answers 404. Title, description, canonical and social preview are present. Whether a central Dawn sitemap lists this site was not checked.

## Do
Add JSON-LD and a sitemap (add the file to `_routes.json` through dawn-publish sync), or record that dawnstudio.app's sitemap covers it.
