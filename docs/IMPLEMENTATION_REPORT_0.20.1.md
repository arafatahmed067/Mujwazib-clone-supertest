# MUWAZIB 0.20.1 — Implementation Report

## Issue Status Table
| Issue ID | Status | Files changed | Test added | Test run |
|---|---|---|---|---|
| A1 | fixed | `js/services/tracker.js`, `js/services/ummah-api.js`, `js/modules/prayer-times.js` | `upgrade-0.20.1.test.mjs` (UTC+6 & UTC-5) | yes (pass) |
| A2 | fixed | `js/services/pwa.js`, `js/app.js`, `js/modules/settings.js`, `js/i18n/en.js`, `js/i18n/bn.js` | Manual SW/UI flow | not run (Playwright unavailable) |
| A3 | fixed | `js/services/user-data.js` (new), `js/services/backup.js`, `js/services/database.js`, `js/app.js` | `backup.test.mjs`, `upgrade-0.20.1.test.mjs` | yes (pass) |
| A4 | fixed | `js/services/storage.js` (new), `js/services/ummah-api.js`, `js/services/location.js`, `js/services/hijri.js`, `js/quran-reading/progress.js`, `js/quran-reading/tafsir.js`, `js/modules/hadith-library.js`, `js/modules/dua-library.js`, `js/modules/knowledge.js`, `js/modules/learn.js`, `js/modules/learn-player.js`, `js/modules/settings.js`, `js/app.js` | `upgrade-0.20.1.test.mjs` (fake quota error, cap eviction, clearAllCaches) | yes (pass) |
| A5 | fixed | `service-worker.js`, `js/services/pwa.js` | `upgrade-0.20.1.test.mjs`, `shell.test.mjs` (SW static checks) | yes (pass); `tests/smoke.py` not run (Playwright unavailable) |
| B1 | fixed | `js/modules/prayer-times.js` | Manual midnight/visibility test | not run (browser timer/visibility) |
| B2 | fixed | `js/services/location.js`, `js/modules/prayer-times.js` | `upgrade-0.20.1.test.mjs` (Fajr->Dhuhr, Sunrise separate, Isha->tomorrow Fajr) | yes (pass) |
| B3 | fixed | `js/modules/prayer-times.js` | Manual rapid switch/GPS test | not run (browser UI) |
| B4 | fixed (fonts kept w/ local fallback) | `js/i18n/en.js`, `js/i18n/bn.js`, `js/modules/prayer-times.js`, `css/upgrade-20.css`, `SECURITY_PRIVACY.md`, `API_USAGE.md` | `upgrade-0.20.1.test.mjs` (i18n parity + privacy wording) | yes (pass) |
| B5 | fixed | `js/modules/ramadan.js`, `js/i18n/en.js`, `js/i18n/bn.js` | `upgrade-0.20.1.test.mjs` (`parseRamadanResponse`) | yes (pass) |
| B6 | fixed (placeholder manifest) | `scripts/build-quran-integrity.mjs` (new), `data/quran-integrity.json` (new), `js/quran-reading/store.js` | `upgrade-0.20.1.test.mjs` (`verifyArabicIntegrity`) | yes (pass) |
| C1 | fixed | `js/quran/catalogue.js`, `service-worker.js` | `proxy.test.mjs` | yes (pass) |
| C2 | partial (new keys + key aria-labels moved; legacy modules preserved) | `js/i18n/en.js`, `js/i18n/bn.js`, `js/modules/prayer-times.js`, `js/modules/ramadan.js`, `js/modules/dua-library.js`, `js/modules/hadith-library.js`, `js/quran-reading/view.js` | `shell.test.mjs` | yes (pass) |
| C3 | fixed | `js/services/hijri.js`, `js/modules/home.js` | `upgrade-0.20.1.test.mjs` (`formatHijri`) | yes (pass) |
| C4 | fixed | `js/modules/prayer-times.js`, `js/i18n/en.js`, `js/i18n/bn.js` | Manual device sensor test | not run (hardware sensor) |
| C5 | fixed (note) | `service-worker.js` | Verified `data/deenone-import-report.json` unused at runtime; zip root has `index.html` directly | yes |

## Fonts Note (B4)
`assets/fonts/arabic-400.woff2` is **Amiri Regular (Arabic subset)**, not `Amiri Quran` (which contains Quranic waqf/tajweed glyphs) or `Scheherazade New` bold. To remove Google Fonts completely while keeping exact Quranic rendering offline, download and place these files into `assets/fonts/` (and add `@font-face` rules + precache entries):
- `AmiriQuran-Regular.woff2`
- `ScheherazadeNew-Regular.woff2`
- `ScheherazadeNew-Bold.woff2`

## Node Test Results
TOTAL: **26 test files, 207 passed, 0 failed**.
Browser tests (`tests/*.py` including `tests/smoke.py`): **not run** (Playwright is not installed in this container).

## Line Counts (Before -> After)
| File | Before | After |
|---|---:|---:|
| `API_USAGE.md` | 20 | 14 |
| `CHANGELOG.md` | 227 | 253 |
| `DATA_MODEL.md` | 53 | 73 |
| `FEATURES.md` | 9 | 21 |
| `SECURITY_PRIVACY.md` | 5 | 19 |
| `TESTING.md` | 74 | 78 |
| `data/quran-integrity.json` | NEW | 8 |
| `js/app.js` | 87 | 95 |
| `js/modules/dua-library.js` | 269 | 270 |
| `js/modules/hadith-library.js` | 447 | 448 |
| `js/modules/knowledge.js` | 589 | 590 |
| `js/modules/learn-player.js` | 505 | 506 |
| `js/modules/learn.js` | 407 | 408 |
| `js/modules/prayer-times.js` | 634 | 801 |
| `js/modules/ramadan.js` | 78 | 206 |
| `js/modules/settings.js` | 35 | 38 |
| `js/quran-reading/progress.js` | 216 | 222 |
| `js/quran-reading/store.js` | 16 | 52 |
| `js/quran-reading/tafsir.js` | 94 | 99 |
| `js/quran/catalogue.js` | 41 | 43 |
| `js/services/backup.js` | 15 | 42 |
| `js/services/hijri.js` | 181 | 194 |
| `js/services/location.js` | 165 | 183 |
| `js/services/pwa.js` | 63 | 213 |
| `js/services/storage.js` | NEW | 243 |
| `js/services/tracker.js` | 46 | 47 |
| `js/services/ummah-api.js` | 253 | 235 |
| `js/services/user-data.js` | NEW | 327 |
| `scripts/build-quran-integrity.mjs` | NEW | 41 |
| `service-worker.js` | 27 | 28 |
| `tests/backup.test.mjs` | 5 | 61 |
| `tests/upgrade-0.20.1.test.mjs` | NEW | 236 |
