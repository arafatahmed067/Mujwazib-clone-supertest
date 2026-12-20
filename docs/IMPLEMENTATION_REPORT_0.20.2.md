# MUWAZIB 0.20.2 — Implementation Report (Checkpoint 1)

## Issue Status Table
| Issue ID | Status | Files changed | Test added | Test run |
|---|---|---|---|---|
| A1 | fixed | `js/i18n/en.js`, `js/i18n/bn.js`, `js/services/storage.js`, `js/app.js`, `js/modules/settings.js` | `upgrade-0.20.2.test.mjs` | yes (pass) |
| A2 | fixed | `js/services/user-data.js`, `js/services/database.js`, `js/app.js` | `upgrade-0.20.2.test.mjs` | yes (pass) |
| A3 | fixed | `js/modules/ramadan.js` | `upgrade-0.20.2.test.mjs` (2027, 2028, 2030, out-of-range) | yes (pass) |
| A4 | fixed (kept link honestly w/ ready `@font-face`) | `assets/fonts/LICENSE`, `css/upgrade-20.css`, `SECURITY_PRIVACY.md` | `upgrade-0.20.2.test.mjs` (font host vs docs) | yes (pass) |
| B1 | fixed | `js/services/backup-reminder.js` (new), `js/services/user-data.js`, `js/modules/home.js`, `js/app.js`, `css/upgrade-20.css`, `js/i18n/en.js`, `js/i18n/bn.js` | `upgrade-0.20.2.test.mjs` (never, 29d, 31d, snoozed) | yes (pass) |
| B2 | fixed | `js/quran-reading/store.js`, `js/quran-reading/view.js`, `css/upgrade-20.css` | `upgrade-0.20.2.test.mjs` (wiring check) | yes (pass); live 114 download not run |
| B3 | fixed | `js/services/health.js` (new), `js/modules/settings.js`, `js/app.js`, `js/services/ummah-api.js`, `js/services/hijri.js`, `js/quran-reading/tafsir.js`, `js/quran-reading/store.js`, `css/upgrade-20.css` | `upgrade-0.20.2.test.mjs` (`formatHealthText`, API errors) | yes (pass) |

## Test Results
Node test suite: **27 files, 216 passed, 0 failed**.
Python/Playwright browser tests (`tests/*.py`): **not run** (Playwright not installed).

## Line Counts (0.20.1 -> 0.20.2)
| File | Before | After |
|---|---:|---:|
| `CHANGELOG.md` | 253 | 268 |
| `DATA_MODEL.md` | 73 | 79 |
| `FEATURES.md` | 21 | 29 |
| `TESTING.md` | 78 | 82 |
| `assets/fonts/LICENSE` | 99 | 115 |
| `css/upgrade-20.css` | 1429 | 1489 |
| `js/app.js` | 95 | 104 |
| `js/modules/home.js` | 287 | 307 |
| `js/modules/ramadan.js` | 206 | 249 |
| `js/modules/settings.js` | 38 | 65 |
| `js/quran-reading/store.js` | 52 | 66 |
| `js/quran-reading/tafsir.js` | 99 | 101 |
| `js/quran-reading/view.js` | 1289 | 1367 |
| `js/services/backup-reminder.js` | NEW | 90 |
| `js/services/health.js` | NEW | 113 |
| `js/services/hijri.js` | 194 | 197 |
| `js/services/storage.js` | 243 | 277 |
| `js/services/ummah-api.js` | 235 | 241 |
| `js/services/user-data.js` | 327 | 377 |
| `tests/upgrade-0.20.2.test.mjs` | NEW | 180 |
