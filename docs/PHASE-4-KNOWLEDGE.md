# Phase 4: Islamic knowledge (0.11.1 revision), implementation notes

## Status at a glance
| Area | Status in this release |
|---|---|
| 99 Names of Allah | Complete. Uses the supplied JSON file unchanged (SHA-256 pinned in tests). 99 cards. |
| Hadith | 3 verified records bundled. Build script ready; target of about 100 needs a run with internet access. |
| Daily Dhikr | Not implemented with data. Athkar API was not reachable from the build environment. Page is an honest empty state. |
| Beneficial Deeds | 3 deeds, each tied to a bundled hadith. No new deeds added. |

## Files
- `data/99-names-of-allah.json`: the supplied file. Do not edit. Replace only with a separately approved file.
- `data/hadith.json`: bundled hadith. Extended only by `scripts/build-hadith.mjs`.
- `data/beneficial-deeds.json`, `data/dhikr.json`: unchanged in content.
- `js/services/knowledge.js`: validation, dataset loading, normalising names for display, user favourites and completions.
- `js/modules/knowledge.js`: UI. Names are cards; hadith detail shows Arabic grade and attribution.
- `scripts/build-hadith.mjs`: HadeethEnc build script (Node 18+).
- `tests/build-hadith.test.mjs`, `tests/knowledge.test.mjs`, `tests/knowledge-browser.py`.

## Hadith: how to build the collection
On a machine with internet access, from the project folder:

    node scripts/build-hadith.mjs --target 120

The script:
1. Reads the English and Bangla category lists from `https://hadeethenc.com/api/v1/categories/list/`.
2. Takes the subcategories of "Virtues and Manners" (category 5), largest first.
3. Pages through `/hadeeths/list/` (50 per page) and skips ids already in `data/hadith.json`.
4. For each candidate, fetches `/hadeeths/one/` in Arabic, English and Bangla, and checks the returned id matches the requested id.
5. Writes an entry only if the Arabic grade is exactly صحيح (mapped to "Authentic"), and all three texts and the Bangla category title exist.
6. Merges by id into the existing file. Nothing is removed. Skips are counted and printed.

Text is never edited, translated, or invented. If the API response shape differs from what the script expects, the script fails on that record and reports it instead of guessing.

Known assumptions to check on first run: the English and Bangla single-hadith records use the key `hadeeth` for the text (the official README shows this key in the Arabic example only), and the Arabic record carries `grade`, `attribution` and `reference`.

## Names: data rules
Validated at load: exactly 99 entries, numbers 1 to 99 unique, Arabic, English and Bangla pronunciation, English and Bangla meaning present, and no use of the word "God" for Allah. Names keep the id format `name-NN`, so any earlier favourites still match.

## Hadith: grade policy
Only records graded Authentic are shown. The Arabic grade is kept verbatim in `gradeArabic`. Nothing is relabelled upward or downward. Hasan and Da'if records are skipped by the script.

## Offline
All bundled data is in the service-worker precache list. Cache name is `muwazib-shell-0.11.1-p4`. The old names file is no longer precached.

## Storage and backup
User favourites and completed deeds use the same `knowledge` record as before. No migration is needed. Names favourites keep their `name-NN` ids.

## Testing performed
- Node: 66 tests pass (includes 9 build-script tests run against mocked API responses shaped like the official README examples, and 16 knowledge tests including a SHA-256 check on the names file).
- Browser (Chromium via Playwright): Knowledge suite 13 of 13 pass, including names search, Bangla text and the no-"God" check. Names cards and Hadith detail checked at 390px width, no horizontal overflow.
- axe-core on the new Names and Hadith screens in all three themes: no violations.

## Not tested
- Live HadeethEnc API: the build environment could not resolve the host, so the script has not been run against the real API.
- Athkar API: not reachable; no Dhikr data imported.
- Full Quran audio: needs the external CDN, which is not reachable from the build environment.

## Known pre-existing issues (not introduced in this revision)
- The axe colour-contrast scan on the Explore, Settings, Home and Salah pages reports violations in the original 0.11.0 release too. Results vary between runs. Not fixed here.
- The Salah page reports one label-content-name mismatch in the original release.
