# MUWAZIB manual playlists (no YouTube Data API)

Edit one of these files:
- `js/playlists/quran-playlists.js`
- `js/playlists/salah-playlists.js`

Add an object to the exported array:

```js
{
  id: 'quran-basics',
  title: 'Quran Basics',
  description: 'A guided introduction.',
  language: 'en', // en, bn, ar, ur or hi
  category: 'Quran Learning',
  enabled: true,
  items: [
    { id: 'VIDEO_ID_11', title: 'Lesson one', titleBn: 'প্রথম পাঠ', duration: 420, channel: 'Channel name' },
    { id: 'VIDEO_ID_22', title: 'Lesson two', duration: 615 }
  ]
}
```

Replace each example ID with the 11-character ID from the video's YouTube URL (`watch?v=...`). `duration` is optional and measured in seconds. `titleBn`, `channel`, and `description` are optional. The order in `items` is the playback order. Set `enabled: false` to hide a playlist without deleting it.

MUWAZIB stores only this catalogue in the app bundle. Video playback still uses the official YouTube IFrame Player; no Data API key, Google Cloud project, server, or Vercel environment variable is required. Metadata and order will not update automatically when the YouTube playlist changes.
