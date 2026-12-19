# 0.10.3
- Why the button felt unreliable: the pressed look depended only on CSS `:active`, the resting position was 4px up and the pressed position 4px down (an 8px jump), and hover stayed on after touch. Now one `is-pressed` class is set on press and removed on every end-of-press path.
- Counting was already serialized and click-based; kept. Listeners are now added once.
- Vibration: `PULSE` 50ms. Browsers set duration only, not motor strength. Not verified on a real Android phone.
- Data: no change, no migration. Built-in meanings live in code, not in saved data.
- Tests: `node --test tests/*.test.mjs` (41 pass), `tests/tasbih-browser.py` (13 pass in headless Chromium).
- Known remaining failures in the existing smoke test, present in 0.10.2 too: axe colour contrast on some pages, a Salah label mismatch, and an external Quran CDN request that fails when offline.

# 0.10.1
- Data: `settings.tasbih` (schema stays 3). Built from `settings.play` once; `play` is left untouched as a recovery copy (it still holds unused game scores).
- Legacy counts have no timestamps; old daily totals are kept as stored.
- Total is never reset by a cycle: cycles = floor(total / size).
- Backup version 3 adds `tasbih`; versions 1 and 2 import and leave Tasbih as it is.
- Playlists: edit `js/playlists/*.js`.
- Not verified: vibration on a real phone, live YouTube playback.
