# 0.14.0 rules
- To add a playlist, edit only `js/playlists/quran-playlists.js` or `salah-playlists.js` (see YOUTUBE_PLAYLIST_SETUP.md). Never type video IDs, titles or thumbnails.
- Never put an API key in git unrestricted or in a playlist file. Never read or store YouTube stream addresses.
- Motion: use the tokens (`--dur-1..3`, `--ease-out`) and animate only opacity and transform. Keep CSS and `js/services/motion.js` in step (tests check it).
- Favourites: use `fav()` in `js/modules/knowledge.js`; do not style a star with `aria-pressed` rules.
- Every new script must be added to FILES in `service-worker.js` (a test fails otherwise).

# Rules for every change (people and AI assistants)
1. Read this file, ARCHITECTURE.md, DATA_MODEL.md and CHANGELOG.md, then the affected code.
2. Change the smallest set of files. Never regenerate the app for a small feature.
3. Shared files, edit with care: js/app.js, js/services/*, service-worker.js, css tokens.
4. Never delete or rename a database store or an earlier migration.
5. Keep exactly three themes. Interface text is English or Bangla, in js/i18n. No Arabic script.
6. No backend, accounts, analytics, tracking or unverified religious quotations.
7. Run the tests, update CHANGELOG.md, and change the cache name in service-worker.js on every release.
   A new file must also be added to its FILES list.
