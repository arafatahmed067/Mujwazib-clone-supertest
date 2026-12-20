## 0.14.0

## 0.15.0
- `node --test tests/*.test.mjs`: 166 tests (29 new in `tests/dhikr.test.mjs`: import completeness, text unchanged, IDs, search, completion, local-day rules, validation, backup round trip, wiring).
- `python tests/dhikr-browser.py`: 31 checks in Chromium (library, search, completion, midnight rollover with a fake clock, favourites, Bangla, Tasbih, backup, 320 to 1280 px layout, offline, no API calls).
- `OLD_APP=<0.14.1 folder> python tests/upgrade-0.15-browser.py`: data created in 0.14.1 survives, and 0.14.1 still reads the new record.
- Known, unrelated: `quran-browser.py` and two `mini-nav-browser.py` checks already fail on 0.14.1 (a player overlaps the pointer target); the Quran CDN lookup 404s on a local server.

- `node --test tests/*.test.mjs`: 149 pass.
- `python tests/release-0.14-browser.py`: 59 of 59 pass at 1280, 390 and 320 px. YouTube is simulated (`tests/yt_mock.py`), so this proves MUWAZIB's behaviour, not real YouTube playback.
- `OLD_APP=<0.13.0> python tests/upgrade-0.14-browser.py`: 8 of 8 pass (all stored records identical after the update).
- Older browser suites updated for the new behaviour (five Knowledge cards, Read section, new star, Activities). `smoke.py` and the accessibility scan need `axe-core` at `/tmp/ax` and were not run here; its console check reports the same Quran CDN lookup failure as 0.13.0 in this offline sandbox.
- Not run: physical phones, Firefox, Safari, screen reader, real YouTube playback.

# Testing
`node --test tests/*.test.mjs` (backup, module isolation) and `python tests/smoke.py` (headless Chromium, local server).

## 0.6.1 results
Logic tests: 13 passed.

| Browser test (headless Chromium) | Result |
|---|---|
| Manifest and icons | PASS |
| Theme switching and persistence | PASS |
| Language switching | PASS |
| Navigation and skip link | PASS |
| Backup export, import, undo | PASS |
| Failed write keeps old setting | PASS |
| Two tabs stay in step | PASS |
| Keyboard activation | PASS |
| Install button flow (simulated event) | PASS |
| Ask to keep data | PASS |
| Blocked storage warning | PASS |
| axe scan: 3 themes, 2 languages, 4 pages | PASS |
| Offline reload and use | PASS |
| No sideways overflow, 7 widths | PASS |
| Salah: offline save, Qada, palette, export, contrast | PASS |
| Upgrade from 0.5.0 database keeps settings | PASS |
| Quick taps are all saved; restore defaults | PASS |
| Theme mirror matches saved theme | PASS |
| Service worker update keeps data | PASS |
| Console errors | PASS |
| Installed PWA on a phone | NOT TESTED |
| Screen reader, Firefox, Safari | NOT TESTED |
| Storage quota full, import interrupted by closing the app | NOT TESTED |

## 0.7.0 results
- `node --test tests/*.test.mjs`: 28 passed (13 existing, 15 new Quran tests).
- `python tests/quran-browser.py`: 14 of 14 passed. Uses generated tones on a local CORS and Range server, not real reciter audio.
- `python tests/smoke.py`: 19 of 20 passed. The one failure is `label-content-name-mismatch` on a Salah calendar cell, which the 0.6.1 build also reports (pre-existing, not changed). axe-core must be installed in /tmp/ax (`npm install axe-core@4`).
- `OLD_APP=/path/to/0.6.1 python tests/upgrade-browser.py`: 5 of 5 passed.
- Not run: real phone, Firefox, Safari, screen reader, real Cloudflare audio.

## 0.9.0 results
31 unit tests pass. Browser run with a simulated CDN at 360px: reciter search and switch, Surah search, download, offline playback and seek, offline reciter list, Salah/Settings/Home render, no page errors. Not tested: real CDN, live Vercel rewrites, streaming seek, real devices.


## 0.12.0: floating mini player and Knowledge navigation
- `node --test tests/*.test.mjs` includes `mini.test.mjs` (position parsing, bounds, safe areas, navigation bar, resize, Surah boundaries) and `knowledge-nav.test.mjs` (address parsing).
- `python tests/mini-nav-browser.py` (playwright + chromium, audio CDN simulated) covers: audio kept across every section, one audio element, Hide/restore, mouse and touch (DevTools emulation) drag, click after drag, position persistence and invalid saved values, viewport and navigation clearance, resize, Previous/Next/boundaries, Play/Pause sync, Media Session handlers, Stop (keeps downloads), keyboard move, Bangla labels, and the Knowledge Back/Forward/refresh/direct-link/duplicate-entry/state-kept cases.
- `tests/smoke.py` needs axe-core: `mkdir /tmp/ax && cd /tmp/ax && npm i axe-core`.
- Not covered: a physical Android device and its system back gesture (history.back() is used as the equivalent).

## 0.13.0 results
- `node --test tests/*.test.mjs`: 101 pass.
- `python tests/release-0.13-browser.py`: 11 of 11 pass. Covers Hadith read/unread and re-marking, persistence across reload, Unread/Read tabs, five-read goal message, Next unread and Back, deed filters, My Worship, Tutorials empty state and back, hero without pattern and with reduced motion, restore button drag with its own position and audio kept, no console errors.
- `python tests/knowledge-browser.py`: 13 of 13. `python tests/mini-nav-browser.py`: 30 of 30. `python tests/tasbih-browser.py`: 13 of 13.
- `python tests/smoke.py`: 19 of 21. The two failures also occur on 0.12.0 (verified by running the original build): label-content-name-mismatch on a Salah calendar cell, and one external request that cannot resolve offline.
- Not run: physical Android phone, Firefox, Safari, screen reader, real YouTube playback (no tutorial links were supplied).


## 0.17.0 Clay style checks
- Unit: `node --test tests/*.test.mjs` includes `tests/clay.test.mjs` (style defaults, backup round-trip/validation/old-backup compatibility, lazy-load & SW precache, CSS hard rules).
- Browser: `python tests/clay-browser.py` checks zero `clay.css` fetch in Glass, 3 themes × 2 styles × 2 languages × 6 screens overflow check, and reduced motion.

## 0.20.1 Test Run
- Node test suite: **26 files, 207 passed, 0 failed** (includes new `tests/upgrade-0.20.1.test.mjs`).
- Python/Playwright browser tests (including `tests/smoke.py`): **not run** (Playwright is not installed in the build environment).

## 0.20.2 Test Run
- Node test suite: **27 files, 216 passed, 0 failed** (includes new `tests/upgrade-0.20.2.test.mjs`).
- Python/Playwright browser tests (`tests/*.py` including `tests/smoke.py`): **not run** (Playwright is not installed in the build environment).

## 0.21.0
- `node --test tests/*.test.mjs`: **229 / 229 pass (0 fail)** across 28 test files (13 new tests in `tests/upgrade-0.21.0.test.mjs` covering lead times 0/5/10/15, dedupe across reloads, 7-day pruning, midnight rollover, explicit-offset timestamps, disabled prayers, missing cached data, 90-minute catch-up banner rules, `sanitizeReminderPrefs`, `.ics` CRLF/escaping/UTF-8 75-octet Bangla folding/UTC conversion/no-timezone refusal/zero lat-lng, `formatHealthText` privacy, `service-worker.js` `notificationclick`, and EN/BN key parity).
- `tests/reminders-browser.py`: **not run** (Playwright is not installed in this build environment).
- Real-device notification/battery-saver/calendar-import checklist documented in `docs/IMPLEMENTATION_REPORT_0.21.0.md`.


## 0.22.0 Test Run
- `node --test tests/*.test.mjs`: **250 / 250 pass (0 fail)** across 29 test files (237 existing + 13 new tests in `tests/upgrade-0.22.0.test.mjs` covering `defaultHifz`, no suggestion/recommendation exports, Surah/ayah bounds, sanitizer, `addRange` 50-cap & dedupe, `[1,3,7,14,30]` schedule across month/year/leap boundaries, `countedOn` never double-counts across undo/re-confirm/reset/snooze/remove, oldest-due `dueList` + limit + snooze, `perSurahProgress` + `allMarked`, `backupVersion: 4` round-trip & Undo + legacy validation, `activity.js` `hifz` count without changing `otherTotal`, zero `<nav>` under `js/`, offline-only `readKey`, EN/BN key parity, and calm tone).
- Headless Chromium verification (`playwright-core`): **passed (0 console/page errors)** across `360px`, `768px`, and `1280px` — checked Home due link, `#quran/memorize` navigation, 0 hifz/reader text network requests, calm confirm sheet + Undo bar preserving `countedOn`, `testMode` toggle & cached Arabic Reveal button, review recall advancing stage to 1, tab switch clearing `#quran/memorize` hash, reader ayah Memorize toggle + Add range controls, Bangla reload, zero horizontal overflow, and zero `#nav` overlap.
- Python/Playwright scripts (`tests/*.py` including `tests/smoke.py`): **not run** (Python `pip`/Playwright is not installed in this environment).


## 0.22.1 & 0.23.0 Test Run
- `node --test tests/*.test.mjs`: **265 / 265 pass (0 fail)** across 31 test files (all 250 existing tests + 6 in `tests/upgrade-0.22.1.test.mjs` + 9 in `tests/upgrade-0.23.0.test.mjs`).
- Headless Chromium verification (`playwright-core`): **passed (0 console/page errors)** across `360px`, `768px`, and `1280px` — checked Home before setup (no Akhirah card), `#explore` link, `#akhirah` setup form -> Today + 7 Sat–Fri dots + 12 history weeks, zero horizontal overflow, Home compact card after setup, `Open Tasbih` handoff selecting built-in `Alhamdulillah` without adding to `custom`, `Skip this round` inside `#quran/memorize` (advancing `nextDue` by stage 2 = +7 days with 0 reviews logged and ledger intact), and editing settings preserving `startedOn`.
- Self-review: zero `<nav` under `js/`, zero `toISOString` in new/changed files, EN/BN parity **772 / 772**, all new JS/CSS files in `service-worker.js` precache (`muwazib-shell-0.23.0`), no existing key/route/store renamed.
- Python/Playwright scripts (`tests/*.py` including `tests/smoke.py`): **not run** (Python `pip`/Playwright is not installed in this environment).


## 0.24.0 Verification (including 0.23.1 Fixes)
- **Node unit & static test suite** (`node --test tests/*.test.mjs`): **275/275 passed**, 0 failed, 0 skipped.
  - Includes `tests/upgrade-0.23.1.test.mjs` (phase label alignment, date-stable Hadith cutoff, starting week status & run exclusion, `tasbihSelect` doc) and `tests/upgrade-0.24.0.test.mjs` (home-prefs whitelist & existing-user detection, backup round-trip, welcome-back 2/3/10-day gaps & month/year/leap-year rollovers & device-only isolation, `FEEDBACK_URL` https validation, EN/BN 805/805 parity, calm wording & static checks).
- **Headless Chromium E2E** (Playwright at `360×800` & `1280×800`): all assertions passed — fresh install welcome dialog (focus trap, Escape = Skip), existing user silent `steady`, Welcome Back card (with and without last-read, `#quran/read/2/255` navigation, same-day dismiss persistence across reload), `restart` / `build` / `steady` Home layouts, `<details class="home-more">` closed by default with sessionStorage persistence, Settings Home layout / Show welcome again / install steps / hidden feedback link when `FEEDBACK_URL === ''`, 0 page errors, 0 horizontal overflow, 0 `#nav` overlap. (External `cdn.islamic.network` audio catalogue fetch logged expected sandbox CORS/404 console errors.)
- **Python tests** (`tests/*.py`): **not run** (outside Node test suite).
- **Real-phone acceptance testing:** **not run** (Android Chrome / iPhone Safari install, notifications, offline reload).
