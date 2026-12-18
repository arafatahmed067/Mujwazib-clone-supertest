# Islamic content: sources, verification and limits (MUWAZIB 0.11.0)

Accessed and checked: 2026-12-14. Every entry in `data/` keeps its own source fields. Nothing is shown without a source.

## 1. Hadith: HadeethEnc.com

- Publisher: HadeethEnc.com, "Encyclopedia of Translated Prophetic Hadiths".
- English: https://hadeethenc.com/en/browse/hadith/<id>. Bangla: https://hadeethenc.com/bn/browse/hadith/<id>.
- Republishing terms (from the source home page, read 2026-12-14): no modification, addition or deletion of the content; clearly cite HadeethEnc.com; mention the version number; keep version information in the document; notify the source of any note on a translation; update to the latest version; no inappropriate advertising.
- How MUWAZIB complies: the Arabic, English and Bangla text is copied unchanged from the source pages. No editorial note is attached to any hadith text. Each hadith shows the publisher, a link, and the date it was checked.
- Limitation: the source pages show no version number for their translations. The app says so. This is a gap against term 3 and must be resolved before wider release (ask HadeethEnc for a version identifier, or use their downloadable dataset with its version).

### Verified hadith in this release (3 of a target of 100)

| ID | Topic | Reference (per source) | Grade (per source) | Takhrij |
|---|---|---|---|---|
| hdt-4560 | Faith and sincerity | Sahih Muslim 1907 | Authentic / صحيح | Agreed upon |
| hdt-3591 | Salah | Sahih Muslim 233 | Authentic / সহীহ | Narrated by Muslim |
| hdt-5365 | Good character | Sahih al-Bukhari 6077 | Authentic / সহীহ | Agreed upon |

Each of the three was checked on both the English and the Bangla page. The Bangla page for hdt-5365 lists its takhrij as "agreed upon (Bukhari and Muslim)".

Why only three: each HadeethEnc page costs a full fetch, and the target of 100 Sahih hadith was not reachable in this build. The brief says to report the real number rather than lower the standard. The schema, validation and UI already accept more entries of the same form, so the remaining hadith can be added by the same checks.

Not done: the grades were taken as stated by HadeethEnc. We did not independently re-grade any hadith against the collections. Hadith selected from the "more" lists were not verified.

## 2. Daily Dhikr: Athkar API (not imported)

- Candidate source: https://athkar.thkee.com/en/ (API base https://athkar-api.thkeecdn.com). The API is in beta.
- The build environment cannot call this API, so nothing was imported. `data/dhikr.json` is an empty dataset with that status written in it.
- Rule for later import: only entries marked `published`. Drafts and in-review entries are rejected. Arabic text, repeat counts, references and translation metadata must be kept as the API supplies them. Bangla is shown only when a verified Bangla translation exists; an AI-generated Bangla text is never presented as authenticated.

## 3. Beneficial deeds (3 entries)

Each deed cites one verified hadith from section 1. The deed title and explanation are MUWAZIB editorial summaries of that hadith. They are not official translations and were not reviewed by a scholar. They state no reward beyond what the hadith itself says.

| Deed | Source hadith | Note |
|---|---|---|
| Sincere intention | hdt-4560 | Summary of the principle "actions depend on intention". |
| Keeping the five daily prayers | hdt-3591 | The five prayers are obligatory. The entry adds no prayer and claims no guaranteed forgiveness. |
| Greeting first and not cutting off a Muslim brother | hdt-5365 | Summary of the prohibition on desertion beyond three nights and the preference for starting with the greeting. |

No Quran reference is used. None of the deeds is presented as obligatory unless the source says so. The app records completion only as a personal mark, with no points or ranking.

## 4. The 99 Names of Allah

### Source and selection
- Selection: Shaykh Muhammad ibn Salih al-Uthaymeen, in *al-Qawa'id al-Muthla*. Presented at https://doacollection.com/99-names-ibn-uthaymeen/?lang=en (checked 2026-12-14).
- The source gives 99 names: 81 Qur'anic and 18 Sunnah (Prophetic) names, and 30 that differ from the other list on that site. The app's data checks these exact counts.
- Arabic spelling, transliteration and short English meanings come from that page.

### The scholarly distinction (important)
- The authentic hadith establishes that whoever enumerates the 99 Names enters Paradise. It does not give one fixed, authenticated enumeration, and it does not limit Allah's Names to 99.
- The list used here is therefore one scholar's selection, not a Prophetic list. The app says this in its method section.
- The source states that Shaykh Ibn ʿUthaymīn expressed reservations about counting two names: الحفي (Al-Ḥafiyy) and المحسن (Al-Muḥsin). Both entries carry that note. The qualification is kept, not hidden.

### What is verified and what is not
- Verified against the page: all 99 Arabic names, transliterations, category counts and the 30 "differs" flags. The data checks these.
- Editorial: every English meaning. They are short glosses of the page's wording, not official translations. Name 01 reads "Allah, the One worthy of worship". Name 05 reads "The Deity worthy of worship"; the source's wording for this name was reworded so that the divine name is Allah throughout.
- NOT verified: Bangla meanings. No Bangla meaning could be checked against this selection; the Bangla sources found disagree with one another and with the numbering. The Bangla field is empty for all 99 and the app says "Bangla meaning not yet verified". No Bangla meaning was invented.
- NOT verified: verse-level Quran references. The source gives only category references ("Qur'anic names", "Sunnah names"). No verse numbers have been added. The app says so on each name.
- NOT verified: diacritics. The Arabic is as printed on the page; it was not compared with a second edition.
- Pronunciation: the transliteration serves as the pronunciation guide. No separate audio or phonetic guide was sourced.

## 5. Translation status summary

| Content | Translator or author | Status |
|---|---|---|
| Hadith English and Bangla | HadeethEnc.com | Official source text, reproduced unchanged; version not stated |
| Deed explanations (EN and BN) | MUWAZIB editorial | Editorial, unreviewed |
| 99 Names English meanings | Editorial gloss of the source page | Editorial, unreviewed |
| 99 Names Bangla meanings | none | Not verified; empty |

## 6. Known limits
- 3 hadith, 3 deeds, 0 Dhikr, 99 names with 0 verified Bangla meanings.
- The HadeethEnc translation version is not stated on the source; the terms ask for it.
- Arabic is shown with the device's installed Arabic-capable font. No Arabic font is bundled, so appearance varies by device. This should be reviewed on a real phone.
- The Athkar API has not been checked from the app, so it has no effect on this release.

## 7. Next steps before the target is met
1. Verify further Sahih hadith on HadeethEnc, both languages, and add them to `data/hadith.json` with the same fields.
2. Check the Athkar API for `published` entries with references, then import them into `data/dhikr.json`.
3. Find a reviewed Bangla source for the 99 Names, or ask a qualified reviewer to check Bangla meanings. Until then the field stays empty.
4. Add verse references for the Qur'anic names from a checked Qur'anic source.
5. Obtain a HadeethEnc version identifier.
