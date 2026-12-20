# Phase 3: Quran module (0.7.0)

## What was built
- All 114 Surahs in canonical order, with Arabic name, transliteration, English meaning, ayah count and revelation type. Ayah total checked against 6,236.
- Search by name, meaning, number or Arabic text, with clear and empty-result states.
- Quran home: Continue Listening (or an empty state), counts for Surahs, downloads and storage, the player, the list, and download management.
- Player: one native audio element. Play, pause, previous, next, a seek bar, time display, loading, blocked-playback, offline and error states. Never autoplays.
- Last Surah and position are saved while playing and restored after reload, without playing.
- One reciter. One download at a time per Surah, with progress, cancel, retry, duplicate prevention and delete.
- Offline playback from the saved copy. Downloaded Surahs play from a local blob, so seeking works offline.
- Audio not configured: honest state, disabled Play and Download, no fake progress and no dead buttons.
- English and Bangla strings. Three themes through existing tokens. Quran in the main navigation (mobile and desktop).

## Where things live
- `js/config.js`: version, `AUDIO_BASE_URL`, `RECITER_NAME`, `AUDIO_OVERRIDES`.
- `js/quran/surahs.js`: the 114 Surahs.
- `js/quran/logic.js`: pure helpers (audio URLs, search, previous/next, resume rule, time format).
- `js/quran/player.js`: the single audio element, selection, saving progress, errors.
- `js/quran/downloads.js`: download manager.
- `js/services/quran-store.js`: IndexedDB access for playback state and audio.
- `js/services/database.js`: migration 3 and a generic `tx()` helper.
- `js/modules/quran.js`: the screen and its interactions.

## Why audio is not in the app cache
The service worker caches the app shell. Audio is stored separately in IndexedDB. Updates replace the shell but keep downloads. Audio is never cached automatically and is never in backups.

## Testing (actually run)
- `node --test tests/*.test.mjs`: 28 passed (13 existing, 15 new Quran tests).
- `python tests/smoke.py`: all Phase 2 checks passed, including axe, with one pre-existing finding (see below).
- `python tests/quran-browser.py`: 14 checks passed, using generated MP3s, a local CORS and Range server, real playback, resume, download, offline play, error and delete.
- Mobile (390px) and desktop screenshots checked; no sideways overflow.

## Known and not done
- Real Cloudflare audio was not tested. Only generated tones on a local server.
- Not tested on a real phone, Firefox, Safari, or a screen reader.
- Pre-existing (Phase 2, unchanged): axe reports `label-content-name-mismatch` on a Salah calendar cell. The 0.6.1 build shows the same finding.
- Bangla Surah names are not included. Names are shown in transliteration with English meaning.
- Revelation type follows the common Tanzil classification. Check it against your preferred source.
- No reciter selection UI, no translation, no tafsir, no verse highlighting (out of scope).
