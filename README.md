# MUWAZIB 0.15.0

Daily Dhikr (0.15.0): the complete DeenOne library (421 entries) inside Knowledge, with per-day completion, favourites, search in Bangla, English and Arabic, and a hand-off to the Tasbih. Works offline. Regenerate the data with `node scripts/build-dhikr.mjs`.

Activities (0.14.1): Quran and Salah learning playlists played in MUWAZIB's own player using a manually maintained local catalogue. Add playlists with PLAYLISTS_GUIDE.md; no YouTube Data API key is required. Hadith: unread list plus a Read section. See CHANGELOG.md.

Islamic Knowledge (0.11.0): verified Sahih hadith with source, grade and publisher; beneficial deeds that each cite a hadith; the 99 Names of Allah with sources and open gaps shown. Full sources and limits: docs/ISLAMIC_CONTENT_SOURCES.md.

Tasbih (0.10.3): tap the round button to count. The button shows a pressed state while held and clears it on release, cancel, focus loss or hidden page. Built-in Dhikr meanings: SubhanAllah, Glory be to Allah; Alhamdulillah, All praise is due to Allah; Allahu Akbar, Allah is the Greatest; Astaghfirullah, I seek forgiveness from Allah.; La ilaha illallah, There is no deity worthy of worship except Allah. "Change" picks a Dhikr; the gear holds cycle, target and vibration settings.
Consistency in Worship. A private, offline-first companion. Phase 0-1.

Run `python -m http.server 8000` and open http://localhost:8000. Deploy as a static site (GitHub, then Vercel; no build step).
Install from Settings when the button appears, or from the browser menu. Back up from Settings > Your data.
Read PROJECT_GUIDE.md before changing code.

Test: `node --test tests/*.test.mjs`, `python tests/release-0.14-browser.py`, `python tests/smoke.py`, `python tests/tasbih-browser.py` and `python tests/knowledge-browser.py`. Status: see TESTING.md.

## Quran audio
Streams from cdn.islamic.network. `vercel.json` rewrites `/cdn/*` to it as a fallback when the browser may not read a file directly; fallback traffic counts toward Vercel bandwidth. Local static servers have no rewrites.

### Verify a deployment
`vercel.json` must sit beside `index.html` in the Vercel Root Directory. Then run `node scripts/check-live.mjs https://your-app.vercel.app` (Node 18+). Every line must say OK.

## 0.9.0
See FEATURES.md and OFFLINE_GUIDE.md. Deploy as before: all files at the repository root, including vercel.json.


## Activities playlists (API-free)
Quran and Salah learning playlists are maintained manually in `js/playlists/quran-playlists.js` and `js/playlists/salah-playlists.js`. Add each YouTube video ID, title and optional duration to a playlist's `items` array. Playback continues to use the official YouTube IFrame Player; no YouTube Data API key, Google Cloud project or backend is needed. See `PLAYLISTS_GUIDE.md`.
