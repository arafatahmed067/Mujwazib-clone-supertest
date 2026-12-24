## 0.14.0
Before release: add at least one manually configured Quran and Salah playlist. On a real phone and desktop: open the playlist, play, seek, change speed and volume, let a video end (next starts), fullscreen (iPhone uses a full-window fallback), go offline and reopen. Check one Quran and one Salah playlist, English and Bangla. Back up, update, and confirm Hadith progress, favourites, prayers and language are unchanged. Not verified before release: real YouTube playback, physical devices, Safari, Firefox, screen readers.

# Release
1. Bump VERSION in js/config.js and the cache name and FILES in service-worker.js.
2. Update CHANGELOG and docs.
3. Run both test commands.
4. Deploy a preview, check install, offline and update on a phone.
5. Back up before any schema change, then promote.

## 0.10.3
After deploying, on a real Android phone: press and hold the Tasbih button, slide off, release (no count, no stuck look); tap 33 times (one halo, one pulse each tap); confirm the five built-in meanings; run `python tests/tasbih-browser.py`.

## Phase 2 (0.6.0)
Schema 2 cannot be downgraded. Export a backup before updating, then check old records on a phone.

## 0.6.1
After deploying, press Update now in the banner and confirm the version in Settings.

## 0.11.0
Before promoting: run `node --test tests/*.test.mjs`, `python tests/smoke.py`, `python tests/tasbih-browser.py`, `python tests/knowledge-browser.py`. Confirm data/*.json still matches docs/ISLAMIC_CONTENT_SOURCES.md (counts, grades, references). Check HadeethEnc for updated translations and the Athkar API for new published entries. On a real phone, check Arabic display and offline reading. Export a backup, restore it, and confirm favourites and completed deeds survive.
