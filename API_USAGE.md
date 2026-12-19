# MUWAZIB — External API Usage & Offline Fallbacks

MUWAZIB is an **offline-first PWA**. Core worship tracking, Salah history, Tasbih, Daily Dhikr (154 entries), Sahih Hadith (365 deduplicated entries), Beneficial Deeds (22 entries), 99 Names, and the default Islamic Hijri calendar all work **100% offline with zero API keys**.

Below is every external API or CDN resource used across MUWAZIB:

| # | Feature | API / Endpoint | Purpose | Auth / Cost | Offline Fallback |
|---|---|---|---|---|---|
| 1 | **Quran Audio Recitation** | Recitation catalog via `js/quran/catalogue.js` (`mp3quran.net` / configured audio endpoint) | Streams full-surah Quran recitation and supports optional local download into IndexedDB (`quran` store). | Free, no API key | Previously downloaded surahs play offline from IndexedDB. |
| 2 | **Quran Reading — Arabic & Bangla Translation** | `https://cdn.jsdelivr.net/npm/quran-json@3.1.2/dist/chapters/{n}.json` | Validated Arabic text and Bangla translation per surah (verified ayah count, sequence, Arabic & Bengali script checks before caching). | Free CDN, no key | Cached per surah in IndexedDB (`read:surah:{n}`) after first read. |
| 3 | **Quran Reading — Word-by-Word Transliteration & Bangla Meaning** | `https://api.quran.com/api/v4/verses/by_chapter/{n}?language=bn&words=true&word_fields=text_uthmani,transliteration&per_page=300` | Adds verified Uthmani word-by-word Arabic, scholarly Latin phonetic transliteration, and Bengali word meaning toggles. | Free public API, no key | Cached per surah in `localStorage` (`muwazib-quran-wbw-v1:{n}`). |
| 4 | **Islamic (Hijri) Calendar** | `https://api.aladhan.com/v1/gToHCalendar/{month}/{year}` | Syncs accurate monthly Gregorian-to-Hijri mapping alongside the native calendar card. | Free public API, no key | Instant native browser `Intl.DateTimeFormat('en-u-ca-islamic-umalqura')` calculation; AlAdhan results cached for 7 days in `localStorage`. |
| 5 | **Activities / Learning Video Player** | YouTube official IFrame Player API (`youtube.com/iframe_api`) & thumbnails (`i.ytimg.com/vi/{id}/...`) | Plays curated Quran & Salah learning playlists inside MUWAZIB's distraction-free Focus Mode player without redirects or clutter. | Free, no key (user playback via YouTube IFrame) | Requires internet to stream video; playlist metadata & watched-lesson progress stay saved offline in `localStorage`. |

## Accuracy Note on Bangla Quran Pronunciation (বাংলা উচ্চারণ)
At the time of release (`0.19.0`), **no verified free public API** offers scholar-reviewed Bengali-script phonetic pronunciation (বাংলা উচ্চারণ) for all 6,236 ayahs without risk of Tajweed / makhraj errors. MUWAZIB intentionally refuses to auto-generate unverified Bengali spellings and instead provides:
- Exact validated **Arabic Uthmani script**
- Scholar-sourced **word-by-word phonetic transliteration** (Quran.com v4)
- **Word-by-word Bangla meaning** (Quran.com v4)
- Verified **Bangla translation** (`quran-json@3.1.2`)
