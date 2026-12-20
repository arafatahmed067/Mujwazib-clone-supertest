## 0.14.0

## 0.15.0
- Daily Dhikr library: 421 entries from DeenOne in 18 categories, with Arabic, Bangla pronunciation, Bangla meaning, English and the source reference. Daily occasions, search in three scripts, per-day completion with history, favourites, Tasbih hand-off, offline, backup and restore.

Activities playlists in MUWAZIB's own player (Quran and Salah) with custom controls, cached playlist details and offline notice. Hadith unread list and Read section. One favourite star everywhere. Application-wide motion with reduced-motion support. Rewritten Good Deed explanations with See source. Weekday-aligned home calendar. Video Tutorial merged into Activities.

# Features
Salah tracker, Quran streaming and downloads, Surah search, searchable reciter sheet, mini-player, lock-screen controls, three themes, English and Bangla, backup and restore.

## 0.20.1 Reliability & Data Safety
- Local-timezone prayer times and Hijri date keys (`localIso()`).
- Safe manual service worker updates with waiting banner and online-only cache repair button.
- Complete backup/restore (`backupVersion: 4`) including Quran/Hadith/Dua bookmarks, learned names, watched lessons, player prefs, location, and Hijri adjustment.
- Quota-safe `localStorage` helper with oldest-first cache pruning, cache caps, storage usage display, and Clear Cached Data button in Settings.
- Fard-only Next Prayer calculation (Sunrise displayed separately with "Fajr ends at sunrise").
- Midnight/visibility/online prayer auto-refresh, stale-date offline warning, GPS label display, and request race guards.
- Honest privacy wording and one-time GPS notice.
- Dynamic Ramadan timetable loader with honest fallback.
- Optional SHA-256 Quran Arabic integrity verifier (`scripts/build-quran-integrity.mjs`).
- Subpath-safe audio proxy path, compass screen-orientation compensation, and honest Hijri unavailable fallback.

## 0.20.2 Safe Improvements
- Separate `userSaveFailed` warning (throttled toast + Settings banner) leaving Quran audio `storageFull` intact.
- Full Undo revert for v4 backup imports (`userDataAbsent`).
- Accurate full-year Ramadan Hijri scan (handles 2030 double-Ramadan safely).
- Calm 30-day Home backup reminder card with 14-day snooze.
- Optional **Save all 114 surahs (~4.5 MB)** offline reader download with progress, cancel, and strict quota handling.
- Read-only **App health** diagnostics in Settings with privacy-safe **Copy report**.

## 0.21.0 — Local Prayer Reminders & Calendar (.ics) Export
- Opt-in browser prayer reminders while MUWAZIB is open (zero backend, zero push server, zero data leaving device).
- Per-prayer toggles (Fajr, Dhuhr, Asr, Maghrib, Isha), lead time (`0 / 5 / 10 / 15` minutes), optional sunrise reminder, optional daily Quran & Dhikr reminder, and Send test reminder.
- Graceful in-app banner fallback when notification permission is not granted; calm Home catch-up banner for prayers passed within 90 minutes and not marked fulfilled.
- Offline RFC 5545 `.ics` calendar export (7 / 14 / 30 days) with UTC timestamps, UTF-8 octet-aware folding, stable UIDs, `VALARM`, and zero GPS coordinates.
- App Health shows notification permission, reminders status, and last delivered timestamp (Copy Health Report omits times and places).
