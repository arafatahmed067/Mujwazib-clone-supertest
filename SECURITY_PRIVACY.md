

# Quran audio (0.8.0)
Reciters and URLs come from https://cdn.islamic.network/quran/info/by-surah/info.json. No key, backend, MP3 upload or URL editing. The app requests that manifest and audio from cdn.islamic.network. The catalogue and downloaded audio stay in IndexedDB and are not part of backups. Downloads need CORS from the CDN; streaming does not.
No account, analytics or tracking. The service worker caches only the app shell.
