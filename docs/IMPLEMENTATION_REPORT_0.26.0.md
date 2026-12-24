# MUWAZIB 0.26.0 — Salah & After Salah Amal System Upgrade

## Summary
Added a complete, local-first **After Salah Amal** system inside the existing `#salah` screen without altering existing prayer fulfillment, Qada, missed-prayer tracking, streaks, heatmap, or calendar features.

## Key Capabilities
- **One Shared Amal Dataset (`data/after-salah-amals.json`)**: Contains the exact supplied Arabic, Bangla pronunciation, Bangla meaning, and virtues text (references preserved inline inside `virtues_bn`; no separate `source` field).
- **Five Independent Trackers**: Fajr, Dhuhr, Asr, Maghrib, and Isha each maintain independent active checklists, cycle IDs, sub-step progress, completed cycle counters, completion history, and manual resets.
- **Atomic & Idempotent Cycle Completion**: Completing all 5 Amals for a prayer permanently records history, increments only that prayer's counter by 1, starts a fresh empty cycle with a new unique ID, and shows a confirmation animation. Unlimited cycles supported.
- **Manual Reset Tasks**: Confirmation dialog clarifies that only the selected prayer's active checklist resets while its completed-cycle counter and history stay preserved.
- **Tasbih Fatimah Integration (33 + 33 + 34 = 100)**: Reuses the existing Tasbih module (`#dhikr/after-salah/{prayer}`) with its orb, vibration, ripple/halo animations, and general stats preserved. Shows the final declaration and requires explicit confirmation to mark complete.
- **Ayat al-Kursi Integration**: Reuses the existing Quran reader at exact verse `#quran/read/2/255?as={prayer}&item=ayat_al_kursi`.
- **Three Quls Integration**: One checklist item with exact order **Al-Ikhlas (112) → An-Nas (114) → Al-Falaq (113)** inside the existing Quran reader. Enforces **3×** per Surah after Fajr & Maghrib, and **1×** after Dhuhr, Asr & Isha, with backtracking that preserves progress.
- **Localization & Backup**: Full EN & BN key parity in `js/i18n/en.js` and `js/i18n/bn.js`. Registered under `userData.afterSalah` in `js/services/user-data.js` while keeping older backups fully compatible.
- **Service Worker**: Cache bumped to `muwazib-shell-0.26.0` with all new assets precached.

## Added / Modified Files
- `data/after-salah-amals.json` (new) — Shared Amal dataset with exact supplied text.
- `js/services/after-salah.js` (new) — Pure state machine, atomic cycle completion, reset, Tasbih/Three Quls sub-steps, sanitizer, persistence.
- `js/modules/after-salah.js` (new) — Compact expandable UI, 5-prayer overview, guided checklist, reset confirmation dialog, history.
- `css/upgrade-26.css` (new) — Additive styles harmonized with Glass/Clay, all 3 themes, all 4 palettes, reduced motion.
- `js/modules/salah.js` (modified) — Appends After Salah section below existing tracker.
- `js/modules/index.js` (modified) — Registers `initAfterSalah` on `salah` module.
- `js/modules/tasbih.js` (modified) — Adds `#dhikr/after-salah/{prayer}` guided Tasbih Fatimah mode reusing the existing counter.
- `js/modules/quran.js` (modified) — Parses optional `?as=...` query params on `#quran/read/{surah}/{ayah}`.
- `js/quran-reading/view.js` (modified) — Displays guided return/repetition bar for Ayat al-Kursi and Three Quls.
- `js/services/user-data.js` (modified) — Registers `afterSalah` key for backup/restore/undo.
- `js/i18n/en.js`, `js/i18n/bn.js` (modified) — Added matching `as_*` localization keys.
- `js/config.js` (modified) — Bumped `VERSION` to `0.26.0`.
- `index.html` (modified) — Linked `css/upgrade-26.css` after `css/upgrade-25.css`.
- `service-worker.js` (modified) — Bumped cache to `muwazib-shell-0.26.0` and added new files.
- `tests/after-salah.test.mjs` (new) — Unit test suite covering content exactness, independence, idempotency, reset, undo, Tasbih, Three Quls, backup, i18n, and SW.

## Notes
- Zero backend or external database introduced; 100% local-first.
- Online Quran reading fetches verses via the existing Quran module and caches them offline in IndexedDB once loaded.
