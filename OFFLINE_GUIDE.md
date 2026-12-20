# Offline use (0.9.0)
- App shell: cached by the service worker after one online visit.
- Surah names and search: built into the app. Reciter list: saved in IndexedDB after it first loads.
- Audio: only Surahs you download play offline (IndexedDB, per reciter). Streaming is not cached.
- Delete downloads under Manage downloads; prayer records and settings are not touched.
- Limits: browsers may evict storage, especially on iOS; background playback varies by device.
