# Database migration (0.7.0)

Database name: `muwazib`. Schema version: 2 → 3.

## What was added
- `quran` store (no key path, string keys):
  - `last`: `{surah, position, duration, updatedAt}`. The last played Surah and where it stopped.
  - `dl:N`: `{surah, size, savedAt, source}`. Metadata for a downloaded Surah.
- `audio` store (key = Surah number): `{blob}`. The downloaded MP3 itself.

Migration 3 only creates these two stores. It does not read, change or delete `settings` or `prayers`.

## Safety
- The migration list in `js/services/database.js` is append-only. Migrations 1 and 2 are untouched.
- An upgrade from schema 2 runs only the new migration. An install from scratch runs all three.
- Metadata (`dl:N`) and blob (`audio`) are written in one transaction, so a Surah is never shown as downloaded without its audio.

## Backups
- Backup format stays at 2. Quran data is not included, so old backups import unchanged and do not erase prayer records.
- Restoring a backup does not touch `quran` or `audio`.

## Tested
- `tests/upgrade-browser.py` (run with `OLD_APP=/path/to/0.6.1`): data written by the real 0.6.1 app (two prayer records, theme) is kept after the app upgrades to schema 3. Passed 5 of 5 checks.
- `tests/smoke.py` upgrade check: an older database keeps settings. Passed.
- Not yet tested on a real phone or with a large number of downloads.
