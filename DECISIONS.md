## 0.14.0

## 0.15.0

- **Daily Dhikr is imported in full and shown as supplied, not as verified.** The owner chose to import the whole DeenOne dataset and review it by hand afterwards. Every entry therefore shows its source reference and a note that MUWAZIB has not independently checked or graded it. No grading is invented.
- **Nothing is invented to fill gaps.** 12 records have no Arabic, 18 no Bangla meaning, 33 no pronunciation and 67 no reference. They stay in the library, flagged, and the entry page names what is empty. No repetition count exists in the source, so none is shown and none is passed to Tasbih.
- **Daily dhikr and general duas stay apart.** Only three source categories (Morning & Evening, Salah & Dhikr, Sleep & Waking Up) are presented as dhikr and worship. The other 15 are shown as duas for particular situations. Morning and evening are one occasion because the source keeps them in one chapter.
- **Chapter grouping**: the source's `chapter` is kept exactly. Where it is blank (202 records) the record takes the chapter of the record directly before it in the same category, because the source writes a chapter on the first record of a run only. This is stored separately (`grp`, `inh`) from the source value.
- **Storage reuses the knowledge record.** Daily completion is one list of entry IDs per local day, so rollover needs no reset job and history is kept. The record version stays 2 so older builds still read it.
- **The dataset ships inside the app.** There is no run-time call to GitHub. The builder script is how the file is regenerated.
- **A real Arabic font is bundled** (Amiri, OFL), because system fonts vary on lower-end Android and drop vowel marks.
- **Search folds spelling**: Arabic marks and letter variants, Bangla hasanta and joiners, ী/ূ, apostrophes and digit scripts, on both the query and the text.

- One learning entry (Activities). Tutorials were merged, not deleted: old links redirect and single videos still load.
- Manual local playlist metadata; no YouTube Data API key or backend. Playback uses the official YouTube IFrame Player.
- Controls sit below the video and the iframe takes no pointer events: no element is drawn over YouTube's picture, and YouTube branding and a Watch on YouTube link stay visible.
- Playlist cache lives in the `settings` store to avoid a migration and keep it out of backups.
- Hero float animation removed: the motion system allows no decorative looping.

# Decisions
- Vanilla ES modules, no build step: small and easy to host.
- Three themes. The newer instructions replace the blueprint's six.
- Logo: five strokes form an M and stand for the five daily prayers. Chosen over a five-part ring (reads as a loading spinner) and a lone continuity loop (says nothing about the name).
- Backup import replaces settings after confirmation and keeps one undo copy.
- appVersion was added to backup format 1; older files still import.


## 0.12.0
- Knowledge uses the address hash for its inner screens instead of private state, so the browser, the Android back gesture and the in-app Back button share one history. Chosen over pushState-only state because refresh and direct links then work for free. New entries are made with `history.pushState` (and tagged with a counter) so the in-app Back can tell "step back in history" from "go up one level" on a direct link.
- Mini player state lives in js/quran/mini.js and talks only to js/quran/player.js. Hide is a UI flag; Stop is an engine action.
- Position is saved as fractions of the free area, not pixels, so rotation and resizing keep the same relative place.

## 0.13.0
- Hadith counts toward the daily goal only the first time it is ever marked read. Unmarking changes the read list but never reduces a completed day, and re-reading never counts twice. Chosen so that streaks cannot be inflated or silently lost.
- Streak arithmetic uses calendar day strings (tracker.addDays), not millisecond differences, so timezone and daylight-saving changes cannot shift a day.
- Knowledge record bumped to v2 inside the existing settings store, not a new IndexedDB store. Avoids a schema migration and keeps backups compatible.
- Hadith reference limit raised to 2000 characters. The old 200 limit hid 117 valid HadeethEnc hadith. Source text is never edited.
- The "God" rule checks only MUWAZIB-written text. HadeethEnc wording is published as-is and is kept verbatim.
- Restore button has its own saved position so moving it never moves the card, and vice versa.
- Worship is an overview only. Existing modules remain the only sources of truth; no duplicated trackers.
- Tutorials are a separate area with their own configuration file. The older Activities playlists remain for playlist-style content; both use privacy-enhanced YouTube embeds.
- Deed explanations are short MUWAZIB editorial summaries drawn from the linked Hadith. They are labelled as not scholar-reviewed.
