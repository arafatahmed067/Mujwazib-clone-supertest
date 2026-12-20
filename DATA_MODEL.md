## 0.14.0

## 0.15.0
- `data/deenone-duas.json` (built from `data/source/deenone_all_duas.json` by `scripts/build-dhikr.mjs`): `dataset`, `categories[{id,name,nameEn,declared,n}]`, `entries[{id:'dk-<global_id>', gid, sid, cat, cats, name, chapter, grp, inh?, tags, ar, tr, bn, en, ref, flags?}]`. `gid` is the source `global_id`; `sid` is the source `id`.
- `knowledge` record (still v2) gains optional fields: `dhikrLog` `{ 'YYYY-MM-DD': ['dk-12', ...] }` (entries done on each local day, no duplicates), `dhikrFav` `['dk-12', ...]`, `dhikrPrefs` `{ arSize: 1-5, en: 'auto'|'on'|'off' }`. Absent fields mean empty. Invalid shapes are rejected on restore; duplicates are removed on read.
- Tasbih: a started entry is stored as a custom Dhikr with the id `dk-<n>`.

No schema change. Added keys in the existing `settings` store: `yt:<playlistId>` (cached playlist details, metadata only) and `yt-last:<set>-<id>` (last video watched). Neither is part of backups. Hadith read/unread, favourites and deed records are unchanged; the Read section is a view over `hadithRead`.

# Data
IndexedDB `muwazib`, schema 1, store `settings` (keys: theme, language, previous).
`previous` holds the settings replaced by the last import, for Undo.
Migrations: append a step to MIGRATIONS in services/database.js. A failed upgrade is rolled back by the browser.

## Backup, format 1
`{app:"muwazib", backupVersion:1, createdAt, schemaVersion:1, settings:{theme,language}, records:[]}`
Import replaces settings after confirmation, in one transaction. Invalid or unknown versions are rejected.
Before raising the schema version, make parseBackup accept the older versions.

Browser storage can be cleared or evicted. Keep backups.

## Failure behaviour
- A failed or interrupted write is rolled back and the screen keeps the old value.
- If storage cannot open, a warning stays on screen and defaults are used.
- Open tabs are told of changes through BroadcastChannel and reload settings.
- Invalid stored values are ignored in favour of defaults.

## Phase 2 (0.6.0)
Schema 2 adds store `prayers` (key `date:prayer`, so no duplicates; indexes date, prayer, status, fulfillmentType). Fields: id, date (local YYYY-MM-DD), prayer, status (pending, fulfilled, missed), fulfillmentType (on_time, qada, null), fulfilledAt, qadaPerformedAt, createdAt, updatedAt. Settings add `palette`; `previous` also holds records for undo.
Backup format 2 (schema 2): settings {theme, language, palette}, records[]. Format 1 files still import and leave prayer records untouched.

## 0.6.1
No schema change. Outstanding means status `missed` only; a past day with no record is unrecorded. Records need createdAt and updatedAt; fulfilled needs fulfilledAt; Qada also needs qadaPerformedAt. localStorage `muwazib-theme` only mirrors the theme for first paint.

## 0.7.0 Quran (schema 3)
- `quran` store: `last` = {surah, position, duration, updatedAt}; `dl:N` = {surah, size, savedAt, source}.
- `audio` store, key = Surah number: {blob}. Written together with its `dl:N` record.
- Not in backups. Backup format stays at 2.

## Islamic knowledge (0.11.0)
- Bundled content: `data/hadith.json`, `data/beneficial-deeds.json`, `data/dhikr.json`, `data/99-names-of-allah.json` (the supplied file, unchanged). Each file has a `dataset` block (id, version, publisher or source, lastVerified, status) and an `entries` array. Every entry keeps its own source fields.
- User records: settings store, key `knowledge`: `{v:1, favorites:{hadith:[ids], deeds:[ids], names:[ids]}, deedsDone:{deedId:'YYYY-MM-DD'}}`. Validated by `validKnowledge`.
- Backup version 3 may include `knowledge` (same shape). Older backups have no such field and leave it unchanged.

## 0.13.0 knowledge record (version 2)
- `knowledge` (settings store) now: `{v:2, favorites, deedsDone, hadithRead, hadithCounted}`.
- `hadithRead`: {hadithId: 'YYYY-MM-DD'} for Hadith currently marked read (value = date marked).
- `hadithCounted`: {hadithId: 'YYYY-MM-DD'} permanent. The day a Hadith was first ever marked read. Drives the daily goal and streaks. Never reduced by unmarking.
- v1 records (0.11.0, 0.12.0) are accepted and upgraded on read (`upgradeKnowledge`). Stored as-is until the next write. No schema change, no migration step.
- Backup format stays at version 3. The `knowledge` field may be v1 or v2; `parseBackup` upgrades it.
- Restore button position: localStorage `muwazib-chip-v1` (fractions, like `muwazib-mini-v1`). Not in backups.
- Tutorials: configuration only (`js/playlists/tutorial-videos.js`). No stored user data.
- Bundled data: `data/hadith.json` unchanged (436 Authentic). `data/beneficial-deeds.json` has 22 deeds (version 0.13.0-1).


## Backup Format v4 (`0.20.1`)
`createBackup(settings, records, tasbih, knowledge, userData)` writes `backupVersion: 4`, `schemaVersion: 2`, and `appVersion: "0.20.1"`.
`parseBackup()` remains backward-compatible with `backupVersion: 1` (`schemaVersion: 1`), `2`, and `3` (`schemaVersion: 2`). Older backups without `userData` leave existing local user data untouched.

Optional `userData` fields (registry in `js/services/user-data.js`):
- `quranRead` (`muwazib-quran-read-v1`) — last-read, bookmarks (max 200), history (max 50), completed surahs, reader prefs
- `hadithBookmarks` (`muwazib-ummah-hadith-bm-v1`) — max 200 items
- `hadithLang` (`muwazib-hadith-lang-v1`) — `'bn' | 'en' | 'both'`
- `duaBookmarks` (`muwazib-dua-bm-v1`) — max 200 items
- `learnedNames` (`muwazib-names-learned-v1`) — unique integers 1–99
- `learnWatched` (`muwazib-learn-watched-v1`) — playlist key -> video ID list
- `learnPlayer` (`muwazib-player`) — `{ vol, muted, rate }`
- `location` (`muwazib-location-v1`) — city/GPS coordinates, `method`, `madhab`, `source`
- `hijriAdjust` (`muwazib-hijri-adjust-v1`) — integer `-2..2`
- `autoUpdate` (`muwazib-auto-update-v1`) — boolean

Excluded from backups (caches only): `muwazib-ummah-v1:*`, `muwazib-tafsir-v2:*`, `muwazib-quran-wbw-v1:*`, `muwazib-hadith-bn-v1`, `muwazib-hijri-cache-v1`.
IndexedDB schema (`SCHEMA_VERSION = 3`) is completely unchanged.

## 0.20.2 Additions
- Added optional `lastBackupAt` (`muwazib-last-backup-v1`) to `USER_DATA_KEYS` registry and `backupVersion: 4` exports.
- Added device-local `muwazib-backup-snooze-v1` (14-day snooze for the Home backup reminder; not required in backups).
- Added optional `userDataAbsent` string array inside IndexedDB `settings.previous` undo snapshots so Undo removes newly imported keys.
- IndexedDB schema (`SCHEMA_VERSION = 3`) remains unchanged.

## 0.21.0 — Prayer Reminder Keys (No IndexedDB Schema Change)
IndexedDB remains at `SCHEMA_VERSION = 3`. New `localStorage` keys (none renamed):
- `muwazib-reminders-v1` (included in backup/restore/Undo via `USER_DATA_KEYS.reminders`): `{ enabled, prayers: { fajr, dhuhr, asr, maghrib, isha }, leadMinutes: 0|5|10|15, sunriseReminder, dailyReminder: { enabled, time: "HH:MM" } }`. Restoring a backup forces `enabled: false` if `Notification.permission !== 'granted'`.
- `muwazib-reminders-sent-v1` (ephemeral, NOT in backups): dedupe map keyed by `YYYY-MM-DD|prayer|lead`, pruned to 7 days.
- `muwazib-reminders-catchup-v1` (ephemeral, NOT in backups): dismissed catch-up banner keys `YYYY-MM-DD|prayer`.
- `muwazib-reminders-last-v1` (ephemeral, NOT in backups): epoch ms timestamp of last delivered reminder.


## 0.22.0 — Quran Memorization Key (No IndexedDB Schema Change)
IndexedDB remains at `SCHEMA_VERSION = 3`. `backupVersion` remains `4` (v1–v4 still import).
- `muwazib-hifz-v1` (included in backup/restore/Undo via `USER_DATA_KEYS.hifz`):
  - `v`: `1`
  - `testMode`: `boolean` (default `false`)
  - `items`: map keyed by `"${surah}:${ayah}"` (max `6236`), each entry containing:
    - `surah`, `ayah` (validated against `SURAHS`)
    - `status`: `"learning" | "memorized"`
    - `addedOn`, `memorizedOn`, `countedOn`: local `YYYY-MM-DD` or `null` (`countedOn` is set only on first confirmation and never cleared by undo/reset/snooze/remove)
    - `stage`: integer `0..5` (review intervals `[1, 3, 7, 14, 30]` days; stage 5 repeats every 30 days)
    - `nextDue`, `snoozedUntil`: local `YYYY-MM-DD` or `null`
    - `reviews`: array of up to `60` entries `{ day: "YYYY-MM-DD", recalled: boolean }`


## 0.22.1 — Hifz Permanent Ledger
- `muwazib-hifz-v1` adds `counted: { "<surah>:<ayah>": "YYYY-MM-DD" }` (max `6236` entries, validated against `SURAHS` and `YYYY-MM-DD`).
- Set only the first time an ayah is ever confirmed memorized; never deleted by `remove()`, `undoConfirm()`, `reviewResult()`, `snooze()`, or `skipRound()`.
- Sanitizer automatically backfills `counted` from 0.22.0 items carrying `countedOn`. `countedOn` remains on items for compatibility.

## 0.23.0 — 30 Minutes for the Akhirah Key (No IndexedDB Schema Change)
IndexedDB remains at `SCHEMA_VERSION = 3`. `backupVersion` remains `4` (older backups without `akhirah` still import).
- `muwazib-akhirah-v1` (registered in `USER_DATA_KEYS.akhirah`, included in backup/restore/Undo):
  - `v`: `1`
  - `startedOn`: local `YYYY-MM-DD`
  - `dhikrId`: existing built-in or custom Tasbih dhikr ID (default `"subhan"`)
  - `weeklyTarget`: integer `3..7` (default `5`)
  - `targets`: `{ ayahs: 1..10 (default 2), hadith: 1..10 (default 2), dhikr: 1..1000 (default 33) }`
- No progress or history is stored separately; every day and week is derived on the fly from `muwazib-hifz-v1`, `knowledge`, and `tasbih`.


## 0.23.1 — Tasbih Hand-Off Note
- `tasbihSelect({ id, target = 0 })` in `js/modules/tasbih.js` selects the chosen built-in or custom dhikr and sets `targets[id] = target` **only when `target > 0` and that dhikr has no target set yet** (`!x.targets[id]`). Existing user-set targets are never overwritten.

## 0.24.0 / 0.24.1 — Device-Only Last-Open Key (No IndexedDB Schema Change)
IndexedDB remains at `SCHEMA_VERSION = 3`. `backupVersion` remains `4`.
- `muwazib-lastopen-v1` (**device-only**, intentionally **NOT** in `USER_DATA_KEYS` or backups):
  - `v`: `1`
  - `lastOpenOn`: local `YYYY-MM-DD` (updated at most once per local calendar day)
  - `dismissedOn`: local `YYYY-MM-DD` or `null` (date the Welcome Back card was dismissed)
  - `firstOpenedOn`: local `YYYY-MM-DD` or `null`
- **Removed in 0.24.1:** `muwazib-home-v1` and session key `muwazib-home-more-open` were removed along with the stage/Home-level feature. Incoming 0.24.0 backups that still contain `userData.home` import cleanly (the key is silently ignored). On startup, any leftover `muwazib-home-v1` key in `localStorage` is deleted inside `try/catch`.

## 0.25.0 — Akhirah Rules, Session Keys & Mushaf Removal (No IndexedDB Schema Change)
IndexedDB remains at `SCHEMA_VERSION = 3`. `backupVersion` remains `4` (0.23.x and 0.24.x backups still import without error).
- `muwazib-akhirah-v1` (registered in `USER_DATA_KEYS.akhirah`, included in backup/restore/Undo):
  - `v`: `1`
  - `startedOn`: local `YYYY-MM-DD`
  - `dailyFrom`: local `YYYY-MM-DD` (set on first setup; migrated once on load to today's local date for older records missing `dailyFrom`)
  - `targets`: `{ ayahs, hadith, dhikr }` — minimum `1`, no upper target cap (internal sanity bound `100000`), defaults `{ ayahs: 2, hadith: 2, dhikr: 33 }`
  - `makeups`: `{ "<coveredYYYY-MM-DD>": "<extraYYYY-MM-DD>" }` (max `60` entries; both days `>= dailyFrom`, same Saturday–Friday week, `covered < extra`, unique `extra`, never future)
  - Legacy `dhikrId` is accepted if present in old backups and ignored (Akhirah now counts **all** Tasbih repetitions automatically via `tasbihTotalOnDay`).
  - Legacy `weeklyTarget` (`3..7`) is kept read-only for weeks ending strictly before `dailyFrom`. Weeks ending on or after `dailyFrom` always use the fixed 7-day weekly target (`LIMITS.weeklyTarget = 7`).
- **Tasbih hand-off update (0.25.0):** Akhirah no longer displays a dhikr picker and no longer calls `tasbihSelect`. The 0.23.1 note above documents the behaviour of `tasbihSelect` itself (kept unchanged in `js/modules/tasbih.js`).
- **Session-only UI keys (`sessionStorage`, never backed up):**
  - `muwazib-hf-how-open`: open/closed state of the Hifz 3-step `How it works` `<details>` card.
  - `muwazib-settings-groups-v1`: open/closed state of the 6 collapsible Settings `<details>` groups.

