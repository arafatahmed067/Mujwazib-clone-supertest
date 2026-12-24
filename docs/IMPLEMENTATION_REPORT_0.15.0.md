# MUWAZIB 0.15.0 Daily Dhikr: implementation report

## Source
- The URL in the brief (`hisnul_muslim_all_duas.json`) returns 404. The repository README is out of date. The real file is `deenone_all_duas.json`, used here.
- Actual source records: **421**. Imported: **421**. Not imported: 0. Categories: **18**. Duplicate IDs: none. Global ID range 1 to 422 (346 is absent in the source).
- Missing fields (kept and flagged): Arabic 12, Bangla meaning 18, Bangla pronunciation 33, English 0, reference 67, category 0.
- 19 records hold Bangla text in the English field (kept, not shown as English). 107 entries belong to several categories. 202 records have a blank chapter (see DECISIONS.md).
- Only text change: an invisible byte order mark removed from 6 Arabic fields.
- Full statistics: `docs/DHIKR_IMPORT_REPORT.md`.

## Files created
js/modules/dhikr-library.js, js/services/dhikr.js, scripts/build-dhikr.mjs, data/deenone-duas.json, data/deenone-import-report.json, data/source/deenone_all_duas.json, assets/fonts/arabic-400.woff2 (Amiri, OFL), docs/DHIKR_IMPORT_REPORT.md, docs/IMPLEMENTATION_REPORT_0.15.0.md, tests/dhikr.test.mjs, tests/dhikr-browser.py, tests/upgrade-0.15-browser.py

## Files modified
js/modules/knowledge.js (route, import, home card), js/services/knowledge.js (validate and de-duplicate three optional fields), js/modules/tasbih.js (one export and an optional back link), js/i18n/en.js and bn.js (strings), css/app.css (appended), service-worker.js (cache name and precache), js/config.js (version), assets/fonts/LICENSE, tests/shell.test.mjs and tests/knowledge-browser.py (version and Dhikr assertions), README, CHANGELOG, FEATURES, DECISIONS, DATA_MODEL, CONTENT_SOURCES, TESTING.

## Features
Dashboard with four daily occasions and category groups; complete library (browse, category, chapter, original-ID sort, search in Bangla, English and Arabic, tags, references, IDs); entry page (Arabic with adjustable size, Bangla pronunciation, Bangla meaning, English, source reference, verification note); per-day completion with history and lifetime totals; favourites; Tasbih hand-off with a way back; Bangla and English interface; offline; backup and restore; glass checkbox, lists and progress bars.

## Tests performed
| Test | Result |
|---|---|
| Unit tests (`node --test tests/*.test.mjs`) | 166 of 166 (137 existing plus 29 new) |
| `dhikr-browser.py` | 31 of 31 on the final tree |
| `upgrade-0.15-browser.py` (0.14.1 to 0.15.0 and back) | 6 of 6 |
| `knowledge-browser.py` | 13 of 13 |
| `tasbih-browser.py` | 13 of 13 |
| `release-0.13-browser.py` | 12 of 12 |
| `smoke.py` | 19 of 19 except the Quran CDN console message |
| axe-core, 2 languages x 3 themes x 4 pages | 0 violations |

## Unresolved or unverified
- `dhikr-browser.py` layout check failed in 2 of 5 full runs, both while another heavy browser suite ran at the same time. It passed 3 of 3 when run alone. Cause not proven.
- Fail identically on untouched 0.14.1: `quran-browser.py` and two `mini-nav-browser.py` checks.
- `release-0.14-browser.py` gave no result on 0.14.1 or 0.15.0 within the time allowed. Unverified.
- The Quran CDN lookup (`/cdn/manifest.json`) logs a console error on a local server; Vercel supplies that rewrite.
- Not tested: a real Android phone, scrolling on low-end devices, a real Vercel deployment.
- The DeenOne texts and references are shown as supplied and are not verified by MUWAZIB. The owner reviews them.
