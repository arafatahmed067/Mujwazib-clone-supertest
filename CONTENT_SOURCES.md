# Content
Before adding religious content, record its source, reference, grading, translator, licence, reviewer and last-checked date. Never invent or paraphrase religious text as a quotation.

As of 0.11.0 the app contains verified material only, with its source shown beside it: 3 Sahih hadith (HadeethEnc.com), 3 beneficial deeds that cite those hadith, and the 99 Names of Allah (Ibn Uthaymin's selection, English glosses editorial, Bangla not verified). The Dhikr page is empty until verified entries exist.

Full details, the translation terms and every gap: docs/ISLAMIC_CONTENT_SOURCES.md.
Daily encouragement lines elsewhere in the app remain plain text attributed to no one.


## Daily Dhikr (0.15.0): an exception to "verified material only"
Source: DeenOne Dua API, github.com/riadmonir/dua-api, file `deenone_all_duas.json` (MIT licence as stated by the repository). 421 records, 18 categories. Retrieved 2026-12-17; SHA-256 of the file is in `data/deenone-duas.json`.
The texts and references are shown exactly as the source gives them. They have **not** been independently verified or graded by MUWAZIB, and the app says so on every entry. The owner will review them by hand. Do not describe this dataset as verified until that review is done. Full import statistics: `docs/DHIKR_IMPORT_REPORT.md`.
