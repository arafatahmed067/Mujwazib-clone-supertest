# Security & Privacy (MUWAZIB 0.25.0)

MUWAZIB has **no user account, no analytics, no ads, and no tracking**. Your prayer tracker history, Tasbih counts, bookmarks, and preferences are stored locally on your device in IndexedDB and `localStorage`.

## External Services Contacted (Only When Online Features Are Used)
When you use online features, MUWAZIB requests data directly from these third-party services (no MUWAZIB backend exists):
1. **`ummahapi.com`** — Receives your selected city coordinates or GPS coordinates (only when you enable GPS) for prayer times, monthly schedules, Qibla bearing, Hijri events, calculated Ramadan schedules, and optional Hadith/Dua/Tafsir/Word-by-Word lookups. A one-time notice is shown before first GPS/location use.
2. **`api.quran.com`** — Fetches Quran word-by-word data and Bangla/English Tafsir.
3. **`api.aladhan.com`** — Syncs monthly Gregorian-to-Hijri calendar mappings (cached locally for 7 days).
4. **`cdn.jsdelivr.net`** — Fetches pinned `quran-json@3.1.2` Uthmani Arabic & Bangla Quran text and Bangla Hadith files (`fawazahmed0/hadith-api@1`).
5. **`cdn.islamic.network`** — Fetches the reciter manifest and streams/downloads Quran MP3 recitations.
6. **Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`)** — Loads `Amiri Quran` and `Scheherazade New` display fonts when online (with bundled `AR` Amiri Regular subset as offline fallback).
7. **YouTube (`youtube.com`, `i.ytimg.com`)** — Loaded only when you explicitly open a video in Activities.

## Local Storage & Caches
- **User data** (Quran bookmarks/last-read, Hadith/Dua bookmarks, learned 99 Names, watched lessons, player preferences, location/method/madhab, Hijri adjustment, auto-update toggle) is backed up in `backupVersion: 4` JSON exports and is **never** pruned automatically.
- **API & reading caches** (`muwazib-ummah-v1:*`, `muwazib-tafsir-v2:*`, `muwazib-quran-wbw-v1:*`, `muwazib-hadith-bn-v1`, `muwazib-hijri-cache-v1`) are excluded from backups and can be cleared safely from Settings without affecting your saved data.
- **Quran audio blobs & catalogue** stay in IndexedDB (`quran` and `audio` stores) and are not part of backups.
- The service worker caches only the offline app shell (`muwazib-shell-0.25.0`).

## Prayer Reminders & Calendar (.ics) Export (0.21.0)
- **Zero data leaves your device** for reminders or `.ics` export. There is no backend, no push server, no Firebase/FCM, and no external scheduling service.
- Notification permission is requested **only** when you explicitly click **Enable reminders**.
- Exported `.ics` files never include GPS coordinates (`lat`/`lng`).
- Copy Health Report includes only `Notification Permission` and `Reminders: enabled/disabled` (never delivery times, prayer times, city names, or coordinates).
- Restoring a backup never auto-enables reminders unless notification permission is already granted on the device.


## Quran Memorization / Hifz (0.22.0)
- **Zero data leaves your device.** All memorization items, review logs, and `testMode` preferences stay strictly in local `localStorage` (`muwazib-hifz-v1`) and optional local JSON backups.
- Opening the **Memorize** tab performs **zero automatic network requests**; it only reads ayahs already saved in local IndexedDB (`read:surah:N`) and cached English (`muwazib-ummah-v1:qsurah:N`) if enabled. Network download happens only if you explicitly tap **Save this surah offline**.
- No analytics, telemetry, rankings, or cloud sync exist.


## 30 Minutes for the Akhirah (0.23.0)
- **Zero data leaves your device.** Settings stay in local `localStorage` (`muwazib-akhirah-v1`) and optional local JSON backups.
- Zero external requests, analytics, telemetry, timers, or rankings.


## Return & Home Experience (0.24.0 / 0.24.1)
- Last-open date (`muwazib-lastopen-v1`) is **device-only** and intentionally excluded from backups. It never leaves the device and is never used for tracking or analytics.
- Any leftover `muwazib-home-v1` key from 0.24.0 is removed once on startup; `userData.home` in older backups is ignored.
- `FEEDBACK_URL` in `js/config.js` is empty by default. If a deployer configures an `https://` URL, Settings displays an optional external link that opens only when you tap it.

## 0.25.0 Updates
- All new UI state keys (`muwazib-hf-how-open`, `muwazib-settings-groups-v1`) live in tab-local `sessionStorage` only and never leave the device.
- Akhirah `dailyFrom` and `makeups` stay strictly in local `muwazib-akhirah-v1` (and optional local JSON backups). No external network requests were added.

