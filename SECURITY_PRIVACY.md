# Security & Privacy (MUWAZIB 0.21.0)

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
- The service worker caches only the offline app shell (`muwazib-shell-0.20.2`).

## Prayer Reminders & Calendar (.ics) Export (0.21.0)
- **Zero data leaves your device** for reminders or `.ics` export. There is no backend, no push server, no Firebase/FCM, and no external scheduling service.
- Notification permission is requested **only** when you explicitly click **Enable reminders**.
- Exported `.ics` files never include GPS coordinates (`lat`/`lng`).
- Copy Health Report includes only `Notification Permission` and `Reminders: enabled/disabled` (never delivery times, prayer times, city names, or coordinates).
- Restoring a backup never auto-enables reminders unless notification permission is already granted on the device.
