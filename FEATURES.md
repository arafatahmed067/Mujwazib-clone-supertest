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


## 0.22.0 — Quran Memorization (Self-Confirmed)
- User picks any ayah or ayah range (up to 50 per action) from the Quran Reader — zero auto-suggestions, recommendations, or pre-selections.
- **Memorize** tab inside Quran Reader (`#quran/memorize`) with Ready to revise (oldest-due first, paginated 10 at a time), Learning, Memorized, and By surah sections.
- Self-confirmation dialog ("Mark this ayah as memorized? This is your own confirmation.") with Undo bar.
- Calm spaced review (`1, 3, 7, 14, 30` days) with **I recalled it**, **I need more practice**, **Snooze 1 day**, **Dismiss**, **Listen**, **Open**, and **Remove**.
- Optional **Test myself** toggle (OFF by default) hiding Arabic behind a **Reveal** button.
- Offline-only text reading from saved `read:surah:N` cache (plus cached English only when enabled) with attribution and optional **Save this surah offline** button.
- Included in `backupVersion: 4` export/import and Home daily activity summary (`countedOn` never double-counts).


## 0.22.1 — Hifz Ledger & Skip This Round
- Permanent `counted` ledger preserves first-time memorized ayah counts even after removing an ayah (and backfills 0.22.0 records automatically).
- **Skip this round** advances `nextDue` by the current stage interval without logging a review or altering status/stage.

## 0.23.0 — 30 Minutes for the Akhirah
- Optional personal daily/weekly practice (`#akhirah`) with 3 parts derived strictly from existing trackers: ayahs (Hifz ledger), Hadith (first-read count, paused cleanly if no unread Hadith remain), and repetitions of one chosen dhikr (Tasbih).
- Saturday–Friday weekly target (3–7 days/week), last 12 weeks history, total successful weeks, best run, current run (only when `> 0`), and calm Home summary card shown only after setup.
- Zero timers, zero ranking, zero suggestions, zero duplicated logs, and included in `backupVersion: 4` exports.


## 0.23.1 — Small Fixes
- Aligned phase labels across `ROADMAP.md`, `PRODUCT_SPECIFICATION.md`, and `FEATURES.md` (Phase 3 = Quran listen/read/memorize; Phase 5 = Engagement with Akhirah done in 0.23.0; Phase 8 = UI/UX).
- Date-stable Hadith "nothing left to read" cutoff in `js/services/akhirah.js` so past days stay historically accurate after reading the final unread Hadith.
- Marked the week containing `startedOn` as `starting` (excluded from run counts unless actually completed).
- Documented `tasbihSelect` target behavior in `DATA_MODEL.md`.

## 0.24.0 — Return & Home Experience (Phase 8)
- **First-run welcome** (`muwazib-home-v1`): accessible dialog with focus trap and Escape = Skip shown only on fresh installs. Existing installs silently stay on `steady`; restoring a backup never triggers the welcome dialog.
- **Home levels** (`restart`, `build`, `steady`): `steady` matches 0.23.0 Home; `build` places heat map and areas inside closed `<details class="home-more">`; `restart` keeps the essentials and a quick-links row visible and tucks secondary sections inside closed `<details class="home-more">`.
- **Welcome back card** (`muwazib-lastopen-v1`, device-only): calm prompt shown after a real gap of 3 or more local calendar days, never on first-ever open, never again the same day once dismissed. Links to Record a prayer and Continue where you left off (only if a last-read ayah exists). Zero missed-day counts, streaks, or red tones.
- **Today so far** line under the five daily prayers reusing `activitySummaryText`, with calm empty copy.
- **Install help** in Settings: short Android Chrome and iPhone Safari step lists when not installed and no native install prompt is available.
- **Optional feedback link**: `FEEDBACK_URL = ""` in `js/config.js`; rendered in Settings only when non-empty and starting with `https://`.
- **Backup shortcut** verified on Home backup reminder card (`id="export"` calls existing `actions.export()`).
