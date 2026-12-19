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
