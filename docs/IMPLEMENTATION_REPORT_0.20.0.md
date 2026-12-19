# MUWAZIB 0.20.0 — Implementation Report & Religious Data Audit

Baseline: `MUWAZIB 0.19.0`  
Target Release: `MUWAZIB 0.20.0`  
Architecture: Zero-build, local-first ES Module PWA (GitHub & Vercel ready)

> Note: Section 11 of the brief mentioned `0.17.0` (older draft typo), while the header, context, and final instruction specify `MUWAZIB 0.20.0` upgrading from `0.19.0`. All code, service worker cache keys, and tests are consistently versioned at **`0.20.0`**.

---

## 1. Features Implemented & Enhanced

### Quran Reading Experience Redesign (`js/quran-reading/*`)
- **Quran Home**: Continue Reading hero card with exact last-read Surah + Ayah + completion progress bar, plus sub-tabs for **Surahs (114)**, **Juz (30)**, **Bookmarks**, **History**, and **Offline Reading Library**.
- **Makki / Madani revelation filter** matched to canonical `surahs.js` (`'Makki'` / `'Madani'`).
- **Distraction-free Reader**: Independent **Auto / Light / Dark** reading theme, adjustable Arabic & translation font sizes, adjustable line spacing (Normal / Relaxed / Spacious), Surah quick-jump dropdown, Ayah number jump, and Surah completion marker.
- **Preserved Primary Text**: Pinned `quran-json@3.1.2` Uthmani Arabic + **Muhiuddin Khan Bangla translation** remains untouched and default.
- **Optional Verified English Translation**: On-demand `sahih_international` from UmmahAPI (hidden by default, toggleable independently).
- **604-Page Mushaf Layout Mode**: Text-based 15-line Uthmani layout from UmmahAPI `/api/quran/page/:page` (explicitly labeled as text layout, not scanned page images).
- **Interactive Word-by-Word Learning**: Tap any Arabic word to inspect Arabic, transliteration, and meaning. Supports both **Bangla (`Quran.com v4`)** and **English (`UmmahAPI`)** — never manufactures missing Bangla meanings.
- **Tafsir Panel**: Separate from Quran translation, with 4 verified sources from UmmahAPI (`ibn_kathir`, `maarif`, `muyassar`, `ibn_kathir_ar`), displaying author, language, and educational disclaimer.
- **On-Demand Offline Reading Manager**: Quick-download essential Surahs, inspect cached Surahs, and remove individual entries.
- **Quran Audio Player**: Preserved all existing playback, reciter picker, mini-player, repeat/autoplay, and offline downloads; added **playback speed selector** (`0.75×`, `1×`, `1.25×`, `1.5×`).

### Knowledge Center Overhaul (`js/modules/knowledge.js`, `hadith-library.js`, `dua-library.js`)
- **Reorganized Knowledge Center Home** with clear sections: Quran Learning, Hadith & Supplications, and Remembrance & Essentials.
- **Primary Hadith Dataset Preserved**: `data/hadith.json` (HadeethEnc 300+ verified trilingual entries) remains primary, with existing 5 Hadith/day streak, read/unread split, plus **Random Hadith** and **Web Share**.
- **Global Hadith Collections (`#knowledge/library`)**: Browse 10 UmmahAPI collections (`bukhari`, `muslim`, `abudawud`, `tirmidhi`, `ibnmajah`, `nasai`, `malik`, `nawawi`, `qudsi`, `dehlawi`) with pagination, keyword search, collection-specific numbering, Arabic + English only, and grades displayed strictly when returned by API.
- **Daily Dua Library (`#knowledge/duas`)**: 27 categories / 127 categorized supplications from UmmahAPI with Arabic, transliteration, English meaning, exact source & reference, repeat count, search, bookmarks, copy, and share. Kept separate from Digital Tasbih and Daily Dhikr.
- **99 Names of Allah Enhanced**: Preserves `data/99-names-of-allah.json` as primary dataset; adds interactive **Detail Panel** with optional supplementary English explanation from UmmahAPI `/api/asma-ul-husna` and **learning progress tracking (`0–99`)**.
- **Beneficial Deeds Preserved**: All 20 deeds in `data/beneficial-deeds.json` preserved with new completion progress bar.

### Prayer Times, Qibla, Hijri Calendar & Ramadan (`js/services/ummah-api.js`, `location.js`, `hijri.js`, `modules/prayer-times.js`, `modules/ramadan.js`)
- **Prayer Times (`#worship` + compact Home strip)**: Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha (+ precautionary Imsak clearly distinguished), live countdown, Today & Monthly timetable, calculation method selector (defaults to `Karachi` / `Hanafi` for Dhaka, Bangladesh), GPS permission handling, manual city presets & offline caching. **Salah completion tracker & heatmap (`#salah`) remain completely separate and unchanged.**
- **Qibla Compass (`#worship` → Qibla tab)**: Great-circle true-north calculation (works 100% offline, cross-checked with UmmahAPI `/api/qibla`), precision SVG compass, `DeviceOrientationEvent` live rotation with iOS permission flow, honest sensor-unavailable fallback & calibration guidance.
- **Hijri Calendar Upgraded**: Added configurable **moon-sighting day adjustment (`-2` to `+2` days)**, live upcoming Islamic event via UmmahAPI `/api/islamic-events`, and explicit moon-sighting variance disclaimer.
- **Ramadan Timetable (`#ramadan`)**: Replaced planned preview stub with full 30-day timetable via UmmahAPI `/api/ramadan` with year switcher, countdown/day number, clear Suhoor End (Fajr) vs Sunrise distinction, moon-sighting note, and offline caching.

---

## 2. UmmahAPI Endpoint Audit (Live-Verified 2026-12-19)

| Feature | Endpoint | Status | Notes |
| --- | --- | --- | --- |
| Daily Prayer Times | `GET /api/prayer-times` | Integrated | CORS `*`, returns timezone-aware `prayer_datetimes` |
| Monthly Timetable | `GET /api/prayer-times/month` | Integrated | Full month table |
| Prayer Methods | `GET /api/prayer-times/methods` | Verified | Includes `Karachi`, `MWL`, `UmmAlQura`, `Egyptian`, `ISNA`, `Hanafi`/`Shafi` |
| Qibla Direction | `GET /api/qibla` | Integrated | True-north bearing + Kaaba distance; backed by offline math |
| Hijri Date | `GET /api/hijri-date` | Verified | Umm al-Qura calendar |
| Islamic Events | `GET /api/islamic-events` | Integrated | Upcoming occasion + annual list |
| Ramadan Timetable | `GET /api/ramadan` | Integrated | 30-day table; `suhoor_ends === fajr` |
| Quran Word-by-Word | `GET /api/quran/words/:s/:a` | Integrated | Arabic + English transliteration + English meaning only |
| Quran 604-Page Layout | `GET /api/quran/page/:p` | Integrated | Text-based Uthmani 15-line layout (no scanned images) |
| Quran Surah / Juz | `GET /api/quran/surah/:s`, `/juz/:j` | Integrated | Used strictly for optional English `sahih_international` toggle |
| Tafsir | `GET /api/tafsir/:key/surah/:s/ayah/:a` | Integrated | `ibn_kathir`, `maarif`, `muyassar`, `ibn_kathir_ar` |
| Hadith Collections | `GET /api/hadith/collections`, `/:col` | Integrated | 10 collections; Arabic + English only |
| Daily Duas | `GET /api/duas`, `/duas/category/:cat` | Integrated | 27 categories, 127 duas; Arabic + transliteration + English |
| 99 Names of Allah | `GET /api/asma-ul-husna` | Integrated | Supplementary English explanation only |
| `/api/moon-phase` | `GET /api/moon-phase` | Rejected | Returned HTTP 404 (`Endpoint not found`) |
| `/api/hijri-calendar` | `GET /api/hijri-calendar` | Rejected | Returned HTTP 404 (`Endpoint not found`) |
| `/api/quran/tafsir/:s/:a` | `GET /api/quran/tafsir/:s/:a` | Rejected | Returned HTTP 404; real route is `/api/tafsir/:key/surah/:s/ayah/:a` |
| Bangla WBW from UmmahAPI | — | Excluded | Not available in UmmahAPI; kept verified `Quran.com v4` Bangla WBW |
| Bangla Hadith/Duas from UmmahAPI | — | Excluded | Not supplied; never fabricated |

---

## 3. Religious Data Audit

- **Preserved Primary Datasets (Untouched)**:
  - Quran Arabic + Bangla (`Muhiuddin Khan`): `quran-json@3.1.2` (CC-BY-SA 4.0)
  - Hadith (`data/hadith.json`): HadeethEnc.com (300+ trilingual AR/EN/BN entries)
  - 99 Names (`data/99-names-of-allah.json`): User-prepared bilingual dataset
  - Beneficial Deeds (`data/beneficial-deeds.json`): 20 deeds linked to `hadithId`
  - Daily Dhikr (`data/dhikr.json`, `data/deenone-duas.json`): Preserved intact
- **Secondary Live Additions (UmmahAPI — clearly labeled & separate)**:
  - Optional English Quran translation (`sahih_international`)
  - Optional English Word-by-Word
  - 4 Scholarly Tafsir sources (separate from translation)
  - 10 Global Hadith collections (AR/EN only; grades shown only if returned)
  - 127 Categorized Duas (AR/transliteration/EN only)
  - Supplementary English explanations for 99 Names
  - Prayer times, Qibla, Hijri events, Ramadan timetable

---

## 4. Verification Summary

- All 25 Node unit test suites passed (`0` failures), including new `tests/upgrade-0.20.test.mjs`.
- `node --check` passed on every `.js` file in `js/`.
- `service-worker.js` cache updated to `muwazib-shell-0.20.0` with all 91 app files precached and verified by `tests/shell.test.mjs`.

---

## 5. GitHub & Vercel Deployment

This ZIP is the complete, standalone, zero-build static PWA.
1. Unzip and push all files to your GitHub repository.
2. Connect the repository to Vercel (Framework Preset: **Other**, Build Command: *(empty)*, Output Directory: `.`).
3. `vercel.json` is preserved intact for `/cdn/*` audio rewrites.
