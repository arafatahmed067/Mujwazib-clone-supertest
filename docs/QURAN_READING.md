# Quran Reading (0.16.0)

## Source (verified against the live package files)
- Provider: quran-json, npm package, pinned to **3.1.2**, served via jsDelivr (no key, no rate-limit policy stated).
- Endpoint used: `https://cdn.jsdelivr.net/npm/quran-json@3.1.2/dist/chapters/bn/{surah}.json`
- Shape confirmed from the 3.1.2 chapter file: `{id, name, transliteration, translation, type, total_verses, verses:[{id, text, translation, transliteration}]}`. The `bn` chapter file is documented by the package but its exact fields were NOT fetched in this session. The validator rejects it if the shape differs, so nothing wrong is shown.
- Arabic: Uthmani text, from The Noble Qur'an Encyclopedia (quranenc.com), as packaged by quran-json.
- Bangla: Muhiuddin Khan (`bn.bengali`), sourced via tanzil.net, as documented by quran-json.
- Licence: CC-BY-SA 4.0 (package). The underlying tanzil.net and quranenc.com terms were NOT separately checked. Verify before any redistribution.

## Why not alquran.cloud
The alquran.cloud Bangla edition could not be checked from the build environment (network blocked). Its identifier and translator were therefore unverified, so it was not used.

## Validation (src: js/quran-reading/source.js)
A Surah is shown only if all of these hold: surah id matches; ayah count equals the Surah's known count in js/quran/surahs.js; ayah ids run 1..N; Arabic letters are present; Bangla (U+0980–U+09FF) letters are present. Any failure shows an error and nothing else.

## Storage
IndexedDB, existing `quran` store, key `read:surah:{n}` = `{version, translation, verses, savedAt}`. Only validated Surahs are written. Audio keys (`last`, `dl:N`, `audio` store) are untouched. No schema change (SCHEMA_VERSION stays 3).

## Offline behaviour
Each Surah is cached on-device after its first successful load. Cached Surahs read offline. Failed or invalid responses are never saved. Caching is for personal on-device use; redistribution is not covered.

## Implemented
- READ | LISTEN switch on the Quran screen. LISTEN is the unchanged audio screen (default).
- Surah index for all 114 Surahs, with search by name or number.
- Continuous reading: Arabic first, Bangla directly underneath each Ayah.
- Arabic and Bangla size controls, previous/next Surah, attribution footer.

## Not yet implemented
Bookmarks, reading progress and Continue Reading, Juz navigation, Arabic/Bangla full-text search, per-Ayah audio, download management UI, backup inclusion of reading data, and the Bangla UI strings still need a native speaker's review.

## Verification (browser, synthetic data)
`python tests/quran-reading-browser.py` runs the Read flow in Chromium at 360px and 1280px with jsDelivr mocked by synthetic data: search, open Surah, size controls, next Surah, sticky bar, back, Listen/Read switch, cached offline read, offline error. Result: all checks pass, no console errors, no horizontal overflow. This does NOT verify the real Quran text. Real-network loading of quran-json bn chapters was not tested here.
