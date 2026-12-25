# MUWAZIB Roadmap

## Core Principle
MUWAZIB never chooses, assigns, or judges. The user freely picks any ayah of the Quran and any Hadith from the whole collection. Targets are optional personal tasks, never requirements. The app never suggests, pre-selects, recommends, or auto-completes religious content, and never changes a status automatically.

## Phases (0–11)
- **Phase 0 — Blueprint (Done):** Product spec, architecture, data model, offline-first principles.
- **Phase 1 — Audit & Stability (Done):** Reliability, quota-safe storage, local timezone dates, integrity checks.
- **Phase 2 — Worship Foundation (Done):** Salah tracker, Qadha list, month calendar, streaks, Tasbih, Prayer Times, Qibla, Ramadan timetable.
- **Phase 3 — Quran (Listen, Read, Memorize) (Done):** Audio streaming/downloads (114 surahs), Uthmani Arabic + Muhiuddin Khan Bangla reader, Save All 114 offline, clean continuous reading & Tafsir drawer (0.25.0; 604-page Mushaf view removed), and Quran Memorization / Hifz (0.22.0 / 0.22.1 / 0.25.0).
- **Phase 4 — Knowledge Library (Done):** Hadith library, Beneficial Deeds, 421 Daily Dhikr entries, Duas, 99 Names of Allah, Tasbih hand-off.
- **Phase 5 — Engagement (In progress):** "30 Minutes for the Akhirah" (0.23.0, 0.23.1, upgraded in 0.25.0 with automatic all-dhikr Tasbih counting, uncapped daily targets, fixed 7-day weekly target from `dailyFrom`, same-week `2×` extra-day make-ups, and daily streaks). Pending: Daily Deen Companion, Friday experience, Universal Tracker summaries.
- **Phase 6 — Private Records (Done):** Local-only IndexedDB & localStorage user-data registry (`SCHEMA_VERSION = 3`), zero accounts, zero tracking.
- **Phase 7 — Calendar & Reminders (Done):** Hijri calendar, opt-in browser prayer reminders (zero backend), catch-up banner, RFC 5545 `.ics` export.
- **Phase 8 — UI/UX (Updated in 0.25.0):** Glass/Clay styles, Emerald/Ivory/Olive themes, 4 palettes, EN/BN, liquid glass nav lens, single full Home layout, calm welcome-back card, "Today so far" line, Qibla compass readout & edge marker, Bangla readability polish, collapsible Settings groups with jump row, install help in Settings, and optional feedback link are done.
- **Phase 9 — Update, Settings & Backup (Done):** Manual safe service worker updates, cache repair, App Health diagnostics, `backupVersion: 4` export/import (v1–v4 compatible) with Undo.
- **Phase 10 — Testing & Launch (Pending):** Real-phone acceptance testing across Android/iOS (notifications, battery saver, audio, offline reinstall, calendar import).
- **Phase 11 — Maintenance (Ongoing):** Dataset integrity, accessibility refinement, and careful release hygiene.

---

## Archived earlier roadmap
# Roadmap
- Phase 0-1, foundation: current.
- 2, worship tracker: five daily prayers, calendar and heatmap (one square a day), history, one unified streak, Qada. A day completes only when all five assigned prayers are fulfilled. A later Qada updates the original day, stays marked as Qada, and history and streak are recalculated. No separate streaks.
- 3, Quran: 114 surahs, one reciter, streaming, per-surah downloads, offline playback, progress, download and storage controls. Audio is stored apart from the app cache.
- 4, verified knowledge, Dhikr. 5, learning. 6, Ramadan.
- Later: reminders, notifications, personal insights.
- 7, full testing and launch. 8, maintenance.

Open: backup of future records, day boundaries when travelling, correcting mistakes, audio rights.

## Phase 2 (0.6.0)
Phase 2 (worship tracker): built in 0.6.0; real-device acceptance still pending. Phase 3 and later: not started.

## 0.6.1
Phase 2 is not signed off until tested on a real phone. Phase 3 not started.

## 0.7.0 (Phase 3, Quran)
Phase 3 is built in 0.7.0 with audio not yet configured. Still pending, by you: paste the audio base URL and reciter name in `js/config.js` (see AUDIO-SETUP-GUIDE.md), confirm hosting permission, and test real audio on a phone. Phase 2 sign-off is still pending a real phone test.

