# MUWAZIB — External API Usage & Offline Fallbacks (0.21.0)

MUWAZIB is an **offline-first PWA**. Core worship tracking, Salah history, Tasbih, Daily Dhikr, Sahih Hadith, Beneficial Deeds, 99 Names, and the default `Intl` Islamic Hijri calendar work offline with zero API keys.

| # | Feature | API / Endpoint | Data Sent | Auth / Cost | Offline Fallback |
|---|---|---|---|---|---|
| 1 | **Prayer Times, Qibla, Hijri Events, Ramadan, Optional Library** | `https://ummahapi.com/api/*` | Selected city or GPS `lat`/`lng`, `method`, `madhab`, local `date` | Free, no key | Cached per key in `localStorage` (`muwazib-ummah-v1:*`). |
| 2 | **Quran Audio Recitation** | `https://cdn.islamic.network/quran/info/by-surah/info.json` & `/audio-surah/*` (proxy fallback `/cdn/*` or `<base>/cdn/*`) | Reciter/surah path | Free CDN, no key | Downloaded surahs play offline from IndexedDB (`audio` store). |
| 3 | **Quran Reading — Arabic & Bangla** | `https://cdn.jsdelivr.net/npm/quran-json@3.1.2/dist/chapters/bn/{n}.json` | Surah number | Free CDN, no key | Cached per surah in IndexedDB (`read:surah:{n}`); validated for ayah count, sequence, scripts, and optional SHA-256 via `data/quran-integrity.json`. |
| 4 | **Quran Word-by-Word & Tafsir (BN/EN)** | `https://api.quran.com/api/v4/*` | Surah/ayah number, Tafsir ID | Free public API, no key | Cached in `localStorage` (`muwazib-quran-wbw-v1:*` capped at 40 surahs; `muwazib-tafsir-v2:*` capped at 60 entries). |
| 5 | **Bangla Hadith Translations** | `https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/...` | Collection/number | Free CDN, no key | Cached in `localStorage` (`muwazib-hadith-bn-v1`). |
| 6 | **Islamic (Hijri) Calendar Sync** | `https://api.aladhan.com/v1/gToHCalendar/{month}/{year}` | Year & month | Free public API, no key | Native `Intl.DateTimeFormat('en-u-ca-islamic-umalqura')` (shows "Hijri date unavailable" if unsupported). |
| 7 | **Arabic Quran Display Fonts** | `https://fonts.googleapis.com` (`Amiri Quran`, `Scheherazade New`) | Standard font request | Free, no key | Falls back to bundled `assets/fonts/arabic-400.woff2` (Amiri Regular subset, `AR`). |
| 8 | **Activities Video Player** | YouTube IFrame Player API & `i.ytimg.com` | Video ID when played | Free, no key | Requires internet to stream; watched progress stays in `localStorage`. |

## Local Prayer Reminders & .ics Export (0.21.0)
- Reminders read existing cached entries from `muwazib-ummah-v1:pt:*` and `muwazib-ummah-v1:ptm:*` only. **No new API endpoint and no new external service** was added.
- `.ics` export checks local cache first and, if future dates in the selected 7/14/30-day window are missing, calls the existing `getMonthlyPrayerTimes()` function on `ummahapi.com`.
- If neither an explicit ISO offset (`prayer_datetimes`) nor an IANA `timezone` field is present, `.ics` export refuses to guess and reports the missing timezone information clearly.


## Return & Home Experience & Optional Feedback Link (0.24.0)
- Zero new API endpoints and zero new automatic network requests.
- `FEEDBACK_URL` in `js/config.js` defaults to `""` (disabled). If set to a non-empty `https://` URL, Settings shows an optional external "Send feedback" link (`target="_blank" rel="noopener noreferrer"`). No data is attached or sent automatically.
