# Curated Daily Dhikr data integration (0.16.1)

MUWAZIB now understands the curated `muwazib-dhikr.json` schema (`dh-001` IDs, category IDs, source arrays, scholarly grades, occasion and count metadata).

## Install the supplied dataset

Replace `data/dhikr.json` with the supplied `muwazib-dhikr.json` file. Keep the filename exactly `dhikr.json` and keep it inside the project's `data/` folder. The existing `data/deenone-duas.json` remains in the project as a legacy comparison/migration source; it is not overwritten.

The loader first reads `data/dhikr.json`. If that file is still the original empty placeholder, it safely falls back to `data/deenone-duas.json`.

## Saved user data

The existing `knowledge` record and backup format are unchanged. Old `dk-*` IDs are accepted by validation. When an old entry and a curated entry have a unique exact match on both normalized Arabic text and reference, the app migrates that entry's favourites and daily completion IDs. Ambiguous or unmatched IDs are left untouched; they are never guessed or deleted. Preferences and all unrelated knowledge data are unchanged.

## Content display

The app now retains and displays each entry's source links, individual source references, scholar-specific grades, authenticity notes, translation/transliteration notes, occasion, repetition count and count note. A null count is not treated as a prescribed count. A dataset's `VERIFIED` marker is not presented as independent religious verification.

## Version and offline support

The app version and service-worker cache are bumped to 0.16.1. `data/dhikr.json` is already in the offline precache list, so the curated dataset remains available offline after the app is installed and the first successful online load completes.
