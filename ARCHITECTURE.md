# 0.14.0 additions
- Activities (`js/modules/learn.js`: routes, list, playlist page; `learn-player.js`: player UI and controls). Routes `#activities`, `#activities/<set>/<playlist>[/<videoId>]`; the shell does not repaint inside Activities (like Knowledge), the module handles its own hash changes. Video choice uses `replaceState`, so one Back leaves the playlist.
- Services (pure or injectable, tested in Node): `youtube-url.js` (YouTube video ID validation and URL helpers), `playlists.js` (manual playlist validation/catalogue and last-video position under `yt-last:`), `youtube-player.js` (IFrame Player wrapper), `media-format.js`, `motion.js` (tokens and helpers; CSS has the same values).
- Configuration: `js/playlists/quran-playlists.js` and `salah-playlists.js` contain manually maintained video metadata. No Data API key or build-time secret is used.
- Video Tutorial area removed; `tutorials.js` service remains for `tutorial-videos.js`. `app.js` redirects `#tutorials` to `#activities`.
- Knowledge: `splitByRead` (hadith-progress.js) drives the unread list and the Read page (`#knowledge/read`). One favourite component (`.fav-btn`) updates in place.
- The YouTube cache is not part of backups. External YouTube and image hosts are never cached by the service worker.

# Architecture
- js/app.js: startup, hash routing, rendering, events, theme and language state.
- js/core/registry.js: module registration. js/modules/index.js lists modules.
- js/modules: views and icons; no database access.
- js/services: database, backup, pwa. js/i18n: all text.

## Modules
Fields: id, requires, stores, enabled, area, view, init, dispose. A module that is disabled, lacks a dependency or store, or fails in init is left out and the rest runs. `stop(id)` calls dispose.

## Add a feature
1. Create js/modules/name.js with a view. 2. Register it in index.js. 3. Add text to both i18n files and an icon. 4. If it needs a store, append a migration and add the store name to the registry list. 5. Add the file to FILES.
Turn an area off in js/config.js; stored data is kept.

## Phase 2 (0.6.0)
services/tracker.js holds all date, Qada, streak and level logic (pure functions). modules/salah.js renders it and Home reuses it. All records are read into memory after each write; revisit if that becomes slow.

## 0.6.1
services/theme.js is the only place that applies the theme. app.js queues all database writes.

## 0.13.0
- New modules: js/modules/worship.js (My Worship overview, reads only), js/modules/tutorials.js (Salah and Quran videos).
- New services: js/services/hadith-progress.js (daily goal, streaks, next unread; pure, tested), js/services/tutorials.js (video ID parsing and grouping; pure, tested).
- js/services/knowledge.js: `datasets()` caches the parsed collection once per page; `setHadithRead` is the single place that changes read state.
- js/quran/mini.js: one drag engine for the card and the restore button, each with its own key.
- Tutorial configuration: js/playlists/tutorial-videos.js.
