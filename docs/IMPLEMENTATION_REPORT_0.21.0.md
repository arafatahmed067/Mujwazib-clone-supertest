# MUWAZIB 0.21.0 — Implementation Report (Phase C, Checkpoint 2)

## Summary
- **Release:** `0.21.0` (`muwazib-shell-0.21.0`)
- **Scope:** Opt-in local browser prayer reminders + offline RFC 5545 `.ics` calendar export (zero backend, zero push server, zero Firebase/FCM, zero new external services).
- **Data safety:** No IndexedDB schema change (`SCHEMA_VERSION = 3`). No renamed `localStorage` keys. Backups v1–v4 remain importable. Restoring a backup forces `enabled: false` when notification permission is not `'granted'`.

## Issue Status Table
| ID | Item | Status |
|---|---|---|
| C1 | Local browser reminder engine (`js/services/reminders.js`) with cached prayer reads, 30s check + focus/visibility/online, 7-day pruned dedupe, SW `showNotification` + in-app banner fallback | Done |
| C2 | Settings > Prayer reminders UI (EN/BN), permission request only on explicit Enable click, per-prayer toggles, lead `0/5/10/15`, sunrise toggle, daily Quran/Dhikr reminder + time, Send test reminder, iOS 16.4+ & denied-permission help, honest battery-saver/closed-app note | Done |
| C3 | Service worker `notificationclick` handler, `muwazib-shell-0.21.0`, precache `reminders.js` & `ics.js` | Done |
| C4 | Calm dismissible Home catch-up banner (`#catchup-banner`) for unfulfilled prayers within 90 min (never a system notification) | Done |
| C5 | Pure client-side RFC 5545 `.ics` calendar export (`7/14/30` days), UTC timestamps only with explicit offset/IANA timezone (never guesses), CRLF, escaping, UTF-8 75-octet folding (Bangla safe), stable UIDs, `VALARM`, zero GPS coordinates | Done |
| C6 | App Health UI shows notification permission, reminders status & last delivered timestamp; Copy Health Report omits times, places, and coordinates | Done |
| C7 | Backup/restore/Undo includes `muwazib-reminders-v1` and safely forces `enabled: false` on restore without granted permission | Done |
| C8 | Automated Node tests (`tests/upgrade-0.21.0.test.mjs`), Playwright script (`tests/reminders-browser.py`), docs updated | Done (Node run; Playwright **not run**) |

## Automated Test Results
- `node --test tests/*.test.mjs`: **229 pass, 0 fail** (28 test files, including 13 new tests in `tests/upgrade-0.21.0.test.mjs`).
- `tests/reminders-browser.py`: **not run** (Playwright is not installed in this environment).

## Before / After Line Counts (`0.20.2 -> 0.21.0`)
| File | Before | After | Delta |
|---|---:|---:|---:|
| `API_USAGE.md` | 14 | 19 | +5 |
| `CHANGELOG.md` | 268 | 285 | +17 |
| `DATA_MODEL.md` | 79 | 86 | +7 |
| `FEATURES.md` | 29 | 36 | +7 |
| `SECURITY_PRIVACY.md` | 19 | 26 | +7 |
| `TESTING.md` | 82 | 87 | +5 |
| `css/upgrade-20.css` | 1489 | 1537 | +48 |
| `js/app.js` | 104 | 104 | 0 (edited) |
| `js/config.js` | 10 | 10 | 0 (edited) |
| `js/i18n/bn.js` | 351 | 351 | 0 (edited) |
| `js/i18n/en.js` | 351 | 351 | 0 (edited) |
| `js/modules/home.js` | 307 | 307 | 0 (edited) |
| `js/modules/settings.js` | 65 | 138 | +73 |
| `js/services/health.js` | 113 | 116 | +3 |
| `js/services/ics.js` | NEW | 280 | +280 |
| `js/services/reminders.js` | NEW | 469 | +469 |
| `js/services/user-data.js` | 377 | 391 | +14 |
| `service-worker.js` | 28 | 28 | 0 (edited) |
| `tests/clay.test.mjs` | 60 | 60 | 0 (edited) |
| `tests/dhikr.test.mjs` | 140 | 140 | 0 (edited) |
| `tests/nav-lens.test.mjs` | 25 | 25 | 0 (edited) |
| `tests/reminders-browser.py` | NEW | 42 | +42 |
| `tests/shell.test.mjs` | 20 | 20 | 0 (edited) |
| `tests/upgrade-0.20.1.test.mjs` | 236 | 236 | 0 (edited) |
| `tests/upgrade-0.20.2.test.mjs` | 180 | 180 | 0 (edited) |
| `tests/upgrade-0.20.test.mjs` | 115 | 115 | 0 (edited) |
| `tests/upgrade-0.21.0.test.mjs` | NEW | 317 | +317 |

## Real-Phone Verification Checklist (Manual)
1. **Android Chrome (HTTPS / installed PWA):** Open Settings > Prayer reminders > Enable reminders > grant permission > Send test reminder -> confirm notification appears and tapping it focuses/opens `#worship`.
2. **iOS Safari (iOS 16.4+):** Verify Add-to-Home-Screen hint appears in Safari tab; install to Home Screen and verify Enable reminders works inside the standalone app.
3. **Closed app / Battery saver honesty:** Confirm the warning note is clearly visible and verify the exported `.ics` file imports cleanly into Google Calendar / Apple Calendar with the right UTC-converted local time and `VALARM` reminder.
4. **Re-import deduplication:** Re-export and re-import the same week's `.ics` file -> verify existing events update instead of duplicating (stable `UID`).
5. **Bangla UI & UTF-8 folding:** Switch language to বাংলা, export `.ics`, and open in a calendar app -> confirm Bangla event summaries render with no garbled characters.
6. **Backup restore safety:** Export a backup with reminders enabled, revoke browser notification permission (or use a fresh browser profile), restore the backup -> verify reminders stay switched off with the honest notice.
7. **Privacy check:** Click **Copy report** in Settings > App health -> confirm no coordinates, no city, no bookmarks, and no reminder times appear. Inspect the downloaded `.ics` file in a text editor -> confirm no latitude/longitude appear.

## Optional Future Suggestions (NOT Implemented)
- Web Push server (e.g., VAPID) if you ever decide to support true background notifications when the app is fully closed on Android/iOS.
- Automated Playwright CI job once Chromium + Playwright are available.
