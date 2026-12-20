# Product
MUWAZIB, "Consistency in Worship": a private, offline-first Islamic companion for Muslims building steady habits, all year.

## Implemented (0.3.0)
Home, Settings, three themes, English and Bangla, backup and restore with one undo, installable offline shell.

## Planned, not built
Salah, Quran, Dhikr, Knowledge, Activities, Ramadan. Each shows a preview page only.

## Boundaries
No accounts, backend, tracking or notifications. Not a fatwa service. A streak is a habit indicator, not a measure of faith.

## Phase 2 (0.6.0)
Implemented: Salah tracker, Qada list, month calendar, four calendar colours, statistics, Home progress. Tracking starts at the earliest recorded date; every unfulfilled prayer on a passed day since then is outstanding. Today never breaks a streak. Completion percent covers passed days only. The app records entries and gives no rulings.

## 0.6.1
This replaces the 0.6.0 rule: unrecorded prayers are not automatically outstanding. Completion is fulfilled / (fulfilled + missed) on past days. An unrecorded day still does not count towards a streak.


## Current status (0.25.0)
Implemented: Home, Salah tracker (on-time/qadha/missed/stats/calendar), Prayer Times/Qibla/Hijri/Ramadan, Quran Audio (114 surahs, offline downloads), Quran Reader (Uthmani Arabic, Muhiuddin Khan Bangla, optional English, Tafsir drawer, word-by-word, clean continuous reading, Save All 114 offline), **Quran Memorization / Hifz** (user-chosen ayahs & ranges, self-confirmed memorization, calm spaced review, optional Test myself mode, per-surah progress, offline cached reading, 3-step How it works card), **30 Minutes for the Akhirah** (auto-counts all Tasbih repetitions, no upper target caps, fixed 7-day weekly target from `dailyFrom`, same-week `2×` extra-day make-ups, daily streaks), Dhikr (421 entries), Tasbih, Hadith, Duas, Beneficial Deeds, 99 Names, Activities playlists, Local Prayer Reminders & `.ics` export, App Health diagnostics, `backupVersion: 4` export/import (v1–v4 compatible) with Undo, collapsible Settings groups, Glass/Clay styles, Emerald/Ivory/Olive themes, 4 palettes, and full English/Bangla UI.

Core boundary: MUWAZIB never suggests, pre-selects, recommends, assigns, or auto-completes any ayah, Hadith, or dhikr, and never changes memorization status automatically. All personal records stay locally on the device.


## Phase Alignment & Return Experience (0.23.1 / 0.24.1 / 0.25.0)
- **Phase 3 — Quran (Listen, Read, Memorize):** Audio, reader, Save All 114 offline, and Quran Memorization / Hifz (0.22.0 / 0.22.1; 0.25.0 Hifz clarity, clean continuous reading, Tafsir drawer, and removal of the 604-page Mushaf view).
- **Phase 5 — Engagement:** "30 Minutes for the Akhirah" (0.23.0; 0.23.1 date-stable Hadith cutoff & starting week status; 0.25.0 automatic all-dhikr Tasbih counting, uncapped daily targets, fixed 7-day weekly target from `dailyFrom`, same-week `2×` extra-day make-ups, and daily streaks).
- **Phase 8 — UI/UX:** Return & Home Experience (0.24.0 / 0.24.1 / 0.25.0): single full Home layout, calm Welcome Back card after 3+ days away (device-only, zero guilt/missed-days/streaks), "Today so far" line under the five prayers, Qibla compass readout & edge marker, Bangla readability polish, collapsible Settings groups with jump row, Android/iOS install steps in Settings, and an optional `https://` feedback link (hidden when `FEEDBACK_URL` is empty).

