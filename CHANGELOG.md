## 0.30.1
- Friday tab between Home and Salah on Fridays (glows); other days the card sits at the bottom of Salah.

## 0.30.0
- Friday Amal card on Salah home: glow with on/off, dua reminder, 4 durud checklist, Surah Al-Kahf listen/read shortcuts.

## 0.29.0 (Quran Reading Fix — Build 1)

### Fixed
- **Local KFGQPC Arabic font (`css/upgrade-20.css`, `service-worker.js`):** Added local `@font-face` for `assets/fonts/UthmanicHafs_V22.ttf` (unmodified) and precached it in `service-worker.js`. Applied `'UthmanicHafs'` exclusively to `quran-json` ayah text in Continuous (`.rd-flow-ar`), Ayah (`.rd-arabic`), Memorize (`.hf-arabic`), and Bismillah (`.rd-bismillah`) views, splitting them away from the `!important` `'Amiri Quran'` rule so KFGQPC marks (`U+0656`, `U+0657`, `U+065E`) render properly. Word-by-word, Hadith, Dua, Dhikr, and After Salah fonts are untouched.
- **Whole-word waqf highlighting (`js/quran-reading/waqf.js`, `css/upgrade-20.css`):** Moved `WAQF_GUIDE`, `formatArabicWithWaqf`, and `detectWaqfNote` out of `bn-translit.js` into `js/quran-reading/waqf.js`. Kept each waqf sign inside the same text node as its word (wrapping the whole word when highlighting is ON, and preserving every character verbatim when tags are stripped). Removed `font-weight: 700`, padding, margin, and border on `.wq-mark` that broke Arabic shaping; kept waqf chips, guide, and on/off setting working.
- **Independent Bangla and English translation switches (`js/quran-reading/view.js`):** Made `showBangla` and `showEnglish` independent across Continuous (inspector), Ayah, and Memorize views so all four on/off combinations work. Added a short offline/unavailable message when English is enabled and cannot load (never blank or another ayah's text).

### Removed
- **Quran reader transliteration only (`js/quran-reading/bn-translit.js`, `js/quran-reading/view.js`, `js/quran-reading/progress.js`, `service-worker.js`):** Removed Bangla and English transliteration from the Quran reader (including word-by-word popover, Bangla WBW fallback to `w[1]`, settings toggles, and default reader prefs). Legacy keys (`showTranslit`, `showBnTranslit`, `showEnTranslit`) in old preferences or backups are safely ignored. Kept word meanings and did not touch transliteration in Dua, Dhikr, or After Salah.

### Preserved
- **After Salah (0.26.0–0.28.0):** Screens, data, styles, pronunciation, Ayat al-Kursi bar, Three Quls steps, mark-recited/back buttons, and `#quran/read/...?as=...&item=...` links remain untouched.
- **Version & cache:** Bumped `VERSION` to `0.29.0` and `service-worker.js` `CACHE` to `muwazib-shell-0.29.0`. *(No entries were invented for missing versions 0.26.0–0.28.0.)*

## 0.29.1

- Waqf: saktah support, pause bar on the exact word, per-ayah colour explanations, word-by-word highlighting, fixed صلى / قلى symbols.

## 0.25.1 (Bangla Transliteration Fixes, Sanitizer, Bangla CSS & Data Audit Report)

### Fixed
- **Bangla transliteration engine (`js/quran-reading/bn-translit.js`):** Added shared `emitVowel(out, vowelKey)` used by both `latinWordToBangla` and `arabicWordToBangla` (dependent sign only after a Bangla consonant including nukta `য়`; independent letter otherwise). Fixed `ʿayn` (`‘আ`, `‘ই`, `‘ঈ`, `‘উ`, `‘ঊ`), hamza (independent vowel at word start, `’` + independent vowel mid-word), Latin long vowels (`aa`/`ā`, `ee`/`ī`, `oo`/`ū`), Arabic `sukun`/`shadda` (hasanta only between two consonants), silent plural `alif`/`waw` with `\u06DF`, and `ى` + sukun. Removed dead `LATIN_MULTI` table. Kept `CURATED_BN` source literals untouched and kept the "reading aid, not Tajweed-certified" note.
- **Safety net (`sanitizeBanglaPron`):** Exported and applied to every string returned by `getBanglaTransliteration`. Normalises to NFC, converts orphan dependent signs to independent vowel letters, drops stray hasantas (preserving valid `অ্যা`), collapses doubled vowel signs and doubled hyphens, strips `U+25CC`, and never throws.
- **Continuous mode & Bangla CSS (`css/upgrade-25.css`):** Verified inline `.rd-flow-sub` stays removed from `js/quran-reading/view.js`. Tightened `.rd-bn`, `.rd-bn-tr`, `.rd-tr-tag`, and reader panel buttons with `HS, 'Noto Sans Bengali', 'Hind Siliguri', sans-serif`, `line-height: 1.8`, `letter-spacing: normal`, `text-transform: none`, `text-align: start`, and `overflow-wrap: anywhere`.

### Added
- **`scripts/check-bangla-text.mjs`:** Reusable offline report-only scanner for `U+25CC`, orphan dependent vowel signs, doubled vowel signs, and stray hasantas (accepts `অ্যা`, `স্বয়ংক্রিয়`, `যিক্‌র`, and `র‍্যান্ডম`).
- **`docs/BANGLA_TEXT_REPORT.md`:** Full report-only audit of `data/*.json` (no data files modified) and `js/i18n/` + `js/modules/` (0 broken UI issues).
- **`tests/upgrade-0.25.1.test.mjs`:** Exact checks for all 6 required words, `sanitizeBanglaPron`, 104-word Latin+Arabic corpus, `CURATED_BN` check, Bangla CSS rules, and report/scanner verification.
- **Version & cache:** Bumped `VERSION` to `0.25.1` and `service-worker.js` `CACHE` to `muwazib-shell-0.25.1`.

## 0.25.0 (Akhirah Daily/Weekly Rules, Reading & Hifz UX, Qibla, Settings, Mushaf Removal)

### Changed
- **Part 1 — Akhirah counts all Tasbih automatically (`js/services/tasbih.js`, `js/modules/tasbih.js`, `js/services/akhirah.js`, `js/modules/akhirah.js`, `js/modules/home.js`):** Added pure `tasbihTotalOnDay(record, day)` summing `base.days`, `history[*].days`, and active events across every dhikr. Removed the dhikr picker dropdown and `tasbihSelect` hand-off from Akhirah, refreshed the Tasbih snapshot on every Tasbih commit and inside `hydrateHomeAsync`, and kept `dhikrCountOnDay` untouched.
- **Part 2 — Hifz labels & onboarding (`js/quran-reading/view.js`, `js/i18n/en.js`, `js/i18n/bn.js`):** Clearer labels (`Add to memorize`, `In my list ✓`, `I've memorized it`), collapsible 3-step `How it works` card (session key `muwazib-hf-how-open`), Learning list shown first, empty-state `Choose a surah` CTA, and Akhirah ayah label `"Ayahs memorized today"`.
- **Part 3 — Akhirah targets, fixed 7-day weeks, make-ups & daily streaks (`js/services/akhirah.js`, `js/modules/akhirah.js`, `js/modules/home.js`):** Removed upper caps on daily targets (minimum `1`, sanity bound `100000`, defaults `2 / 2 / 33`) with `−`/`+` steppers; fixed 7-day weekly target from `dailyFrom` onward (migrated once on load, keeping legacy `weeklyTarget` read-only for weeks ending before `dailyFrom`); same-week `2×` extra-day make-ups (max `60`, one-tap Undo); daily `currentStreak` + `bestStreak` (incomplete today never breaks yesterday); quiet `Open` dot and `Made up` badge.
- **Part 4 — Qibla compass (`js/modules/prayer-times.js`, `css/upgrade-25.css`):** Unified conflicting Qibla CSS rules, added inner ring, rotating edge marker pointing to Qibla, fixed top notch, aligned green state, and `"You: X° · Qibla: Y°"` readout without modifying sensor, smoothing, or bearing math.
- **Part 5 — Continuous Quran reading, Tafsir drawer & Bangla readability (`js/quran-reading/view.js`, `js/app.js`, `css/upgrade-25.css`):** Removed inline Bangla transliteration from the continuous Arabic RTL canvas;ayah action sheet starts closed, toggles on tap, has `✕` / Escape close, dynamic `padding-bottom` clearance, and scrolls tapped ayah into view; Tafsir drawer behaves as mobile bottom sheet and ~460px desktop side panel with body scroll lock, focus trap, Escape/backdrop close, and focus restore. Added Bangla font/line-height/overflow polish.
- **Part 6 — Collapsible Settings (`js/modules/settings.js`, `js/app.js`, `css/upgrade-25.css`):** Organized Settings into 6 collapsible `<details class="set set-group">` groups (`Look & language` and `Install & updates` open by default; state saved in `sessionStorage` under `muwazib-settings-groups-v1`) with a 5-button top jump row (`<div role="group">`, not `<nav>`). All existing button IDs and handlers preserved.
- **Part 7 — Polish (`css/upgrade-25.css`):** Responsive 360px/desktop spacing, 44px touch targets, focus rings, Glass/Clay compatibility, all 3 themes and 4 palettes, and `prefers-reduced-motion` support.
- **Part 8 — Mushaf 604-page view removed (`js/quran-reading/view.js`, `js/modules/knowledge.js`, `css/upgrade-20.css`):** Removed Mushaf UI controls, state, rendering, and unused `.rd-mushaf*` CSS; kept `getQuranPage()` in `js/services/ummah-api.js`; legacy `{ mode: 'mushaf' }` history state degrades safely to the Surah list.
- **Cache, CSS & tests:** Added `css/upgrade-25.css` linked after `css/upgrade-24.css` and precached in `service-worker.js`; bumped `VERSION` to `0.25.0` and `CACHE` to `muwazib-shell-0.25.0`; updated affected existing tests and added `tests/upgrade-0.25.0.test.mjs`.

## 0.24.1 (Remove User Stage Feature — Single Home Layout)

### Removed
- **First-run welcome dialog (`js/app.js`, `css/upgrade-24.css`):** Removed dialog markup, mount/close helpers, focus trap, Escape handler, `welcomeOpen` / `welcomePrevFocus` state, `welcome-level` handling, and startup detection (`shouldShowWelcome`, `isExistingUser`, `nonHomeUserKeys`, silent `steady` writes).
- **Home layout levels (`js/modules/home.js`, `css/upgrade-24.css`):** Removed `restart` and `build` branches, the quick-links row, and the collapsible `<details class="home-more">` wrapper (`HOME_MORE_SESSION_KEY` / `isHomeMoreOpen`). Home now always renders one single full layout (the 0.23.0 layout plus kept 0.24.0 additions).
- **Settings controls (`js/modules/settings.js`, `js/app.js`):** Removed the "Home layout" selector (`homeLayoutSection`) and "Show welcome again" button (`homeLevel`, `welcomeLevel` handlers).
- **Preference service & registry (`js/services/home-prefs.js`, `js/services/user-data.js`):** Deleted `js/services/home-prefs.js`, removed it from `service-worker.js` `FILES`, and removed `home` / `muwazib-home-v1` from `USER_DATA_KEYS`, sanitize, collect, restore, and Undo.
- **i18n strings (`js/i18n/en.js`, `js/i18n/bn.js`):** Removed unused `w_*`, `hl_homeLayout*`, `hl_level*`, `hl_showWelcome`, `home_more`, and `ql_*` keys while keeping identical EN/BN key sets and all App Health `hl_*` keys.

### Changed
- **Welcome-back card copy (`js/i18n/en.js`, `js/i18n/bn.js`):** Updated `wb_body` to `"Welcome back. Take one small step whenever you're ready."` (and matching natural Bangla). Behaviour, buttons, and device-only `muwazib-lastopen-v1` storage are unchanged.
- **Backward compatibility & cleanup (`js/services/user-data.js`, `js/app.js`):** Older 0.24.0 backups containing `userData.home` still import cleanly — the unknown `home` key is silently ignored without error or dialog. Once on startup, unused `muwazib-home-v1` is removed from `localStorage` inside `try/catch`.
- **Cache & tests:** Bumped `VERSION` to `0.24.1` and `service-worker.js` `CACHE` to `muwazib-shell-0.24.1`. Removed stage-only tests from `tests/upgrade-0.24.0.test.mjs` and added `tests/upgrade-0.24.1.test.mjs`.

## 0.24.0 (Return & Home Experience — Phase 8)

### Added
- **`js/services/home-prefs.js`:** Local preference service for `muwazib-home-v1` (registered in `USER_DATA_KEYS.home`, included in `backupVersion: 4` export/import/Undo) with strict level whitelist (`restart`, `build`, `steady`), `isExistingUser()`, and `shouldShowWelcome()`.
- **`js/services/welcome-back.js`:** Device-only helper for `muwazib-lastopen-v1` (intentionally excluded from `USER_DATA_KEYS` and backups) using calendar-based local date math (`WELCOME_BACK_DAYS = 3`), never firing on first-ever open, and honoring same-day dismiss.
- **First-run welcome dialog (`js/app.js`, `css/upgrade-24.css`):** Accessible dialog (`role="dialog" aria-modal="true"`, Tab/Shift+Tab focus trap, Escape = Skip) shown only on fresh installs. Existing installs silently default to `steady`, and restoring a backup never triggers the welcome dialog.
- **Home layout levels (`js/modules/home.js`):** `steady` matches 0.23.0 Home; `build` tucks heat map and areas inside closed `<details class="home-more">`; `restart` keeps today's prayers, "Today so far", compact prayer strip, active banners, Akhirah/Hifz cards if set up, and a quick-links row visible while placing secondary blocks under closed `<details class="home-more">` (open/closed state remembered per tab session via `sessionStorage`).
- **Welcome back card & "Today so far" line (`js/modules/home.js`):** Calm welcome-back card after 3+ days away with Record a prayer and Continue where you left off (opens exact `#quran/read/{surah}/{ayah}` only when `getLastRead()` exists). "Today so far" reuses `activitySummaryText` with a calm empty message.
- **Settings additions (`js/modules/settings.js`, `js/config.js`):** Home layout segmented control + "Show welcome again" button, Android Chrome & iPhone Safari install step lists when not installed and no native install prompt exists, and optional `FEEDBACK_URL = ''` rendered only when non-empty and `https://`.
- **Tests:** `tests/upgrade-0.23.1.test.mjs` and `tests/upgrade-0.24.0.test.mjs`.
- **Cache & docs:** Bumped `VERSION` to `0.24.0`, `service-worker.js` `CACHE` to `muwazib-shell-0.24.0`, precached new files, and updated docs.

## 0.23.1 (Small Fixes)

### Fixed
- **Aligned phase labels** across `ROADMAP.md`, `PRODUCT_SPECIFICATION.md`, and `FEATURES.md`.
- **Date-stable Hadith cutoff (`js/services/akhirah.js`):** Added `lastHadithReadDay()` so historical days keep Hadith included through the day the final unread Hadith was read, excluding Hadith only on strictly later days (explicit override flag preserved).
- **Starting week status (`js/services/akhirah.js`, `js/modules/akhirah.js`):** Marked the week containing `startedOn` as `starting` when incomplete and excluded it from run counts unless actually completed.
- **Docs:** Documented `tasbihSelect` target behavior in `DATA_MODEL.md`.

## 0.23.0 ("30 Minutes for the Akhirah" — Derived Daily & Weekly Practice)
### Added
- **`js/services/akhirah.js`:** Pure derivation service storing only user settings in `muwazib-akhirah-v1` (no duplicated logs, zero timers, zero suggestions). Derives Part 1 from the Hifz `counted` ledger, Part 2 from Hadith `dailyCount` (with calm exclusion when no unread Hadith remain), and Part 3 from Tasbih `dhikrCountOnDay` for the one chosen dhikr. Evaluates Saturday–Friday weeks (`WEEK_START = 6`), ignores weeks before `startedOn`, keeps current week `in_progress` (never `failed`), and reports last 12 weeks, total successful weeks, best run, and current run (shown only when `> 0`).
- **`js/services/tasbih.js`, `js/modules/tasbih.js`:** Added pure helper `dhikrCountOnDay(record, dhikrId, day)` plus read-only `tasbihSnapshot()` and safe `tasbihSelect({ id, target })` (existing functions untouched; built-in IDs are never pushed into `custom`).
- **`js/modules/akhirah.js`, `css/upgrade-23.css`, `index.html`:** New `akhirah` area registered in `js/config.js`, `js/modules/index.js`, and `js/modules/icons.js`. Setup/edit form for chosen dhikr and targets, Today card linking straight to `#quran/memorize`, `#knowledge/hadith`, and `#dhikr`, This week (Sat–Fri dots), Last 12 weeks history, and How this works note. Linked `css/upgrade-23.css` after `css/upgrade-20.css` and precached all new files.
- **`js/services/user-data.js`, `js/services/activity.js`, `js/modules/home.js`, `js/app.js`:** Registered `muwazib-akhirah-v1` in backup/restore/Undo (`backupVersion` stays `4`), hydrated Tasbih snapshot on app load, added read-only `akhirahComplete` marker on Home calendar preview, and added one compact Akhirah card on Home shown only after setup.
- **`js/i18n/en.js`, `js/i18n/bn.js`:** Added 48 matching EN/BN keys (`akhirah`, `d_akhirah`, `ak_*`) with calm, non-judgmental copy.
- **`tests/upgrade-0.23.0.test.mjs`:** Added comprehensive unit and static tests.

## 0.22.1 (Bug-Fix Release — Hifz Permanent Ledger & Skip Round)
### Fixed
- **Fix 1 (`js/services/hifz.js`):** Added permanent `counted: { "<surah>:<ayah>": "YYYY-MM-DD" }` ledger to `muwazib-hifz-v1`. Set once on first confirmation and never deleted by `remove()`, `undoConfirm()`, `reviewResult()`, `snooze()`, or `skipRound()`. `countedByDayMap()` and `counts().countedToday` now read strictly from the ledger. Sanitizer validates bounds/dates (max 6236) and backfills from 0.22.0 items carrying `countedOn`. Old backups without `counted` still import (`backupVersion` stays `4`).
- **Fix 2 (`js/services/hifz.js`, `js/quran-reading/view.js`, `js/i18n/en.js`, `js/i18n/bn.js`):** Added `skipRound()` (`nextDue = today + INTERVALS[stage]` or 30 after stage 4; records no review and alters no status/stage/ledger) and renamed Dismiss to **Skip this round** / **এই রাউন্ড বাদ দিন**. Kept **Snooze 1 day** unchanged.
- **`tests/upgrade-0.22.1.test.mjs`:** Added tests covering ledger persistence, re-add without double-count, 0.22.0 backfill, backup round-trip, sanitizer bounds, and `skipRound()`.

## 0.22.0 (Quran Memorization / Hifz + Docs Sync)
### Added
- **`js/services/hifz.js`:** Local-only Quran memorization service (`muwazib-hifz-v1`, no IndexedDB schema change) with strict validation, ayah ranges (max 50/action), self-confirmed memorization (`countedOn` set only on first confirmation and preserved across undo/reset/snooze/remove), calm spaced review schedule (`[1, 3, 7, 14, 30]` days, repeats 30d at stage 5), snooze, optional `testMode` (default OFF), oldest-due ordering, per-surah progress (`allMarked`), and `countedByDayMap`. Zero suggestion/recommendation logic.
- **`js/quran-reading/view.js`, `js/modules/quran.js`:** Added **Memorize** tab inside existing `<div class="rd-subtabs rd-quran-tabs">` (supports `#quran/memorize`), ayah-level **Memorize** toggle button (with confirm on remove), compact **Add range** control in reader toolbar, **Test myself** Arabic reveal toggle, calm confirmation sheet + Undo bar, offline-only cached ayah text reading (`readKey("read:surah:" + s)` + optional cached English when enabled) with explicit **Save this surah offline** button when uncached, Listen hand-off to existing audio player, and per-surah progress bars.
- **`js/services/user-data.js`:** Added `hifz: "muwazib-hifz-v1"` to `USER_DATA_KEYS`, backup validation, collection, and restore (v1–v4 backups still import; `backupVersion` stays `4`).
- **`js/services/activity.js`, `js/modules/home.js`:** Added read-only `hifz` first-time count per local day (without changing `otherTotal` or existing fields), appended `"{n} ayahs memorized"` / `"{n} আয়াত মুখস্থ"` to Home calendar hover summary when `> 0`, and added one calm `#quran/memorize` link line on Home only when ayahs are due.
- **`js/i18n/en.js`, `js/i18n/bn.js`:** Added 65 matching EN/BN `hf_*` strings with calm, non-judgmental copy.
- **`css/upgrade-20.css`:** Added scoped `.hf-*` styles for Glass/Clay, themes, palettes, 44px touch targets, and `prefers-reduced-motion` (global `nav` CSS and `css/app.css` untouched).
- **`tests/upgrade-0.22.0.test.mjs`:** Added comprehensive unit & static tests for Hifz.
### Docs & Version
- Synced `ROADMAP.md` (Phase 0–11 with earlier roadmap archived), `PRODUCT_SPECIFICATION.md`, `FEATURES.md`, `DATA_MODEL.md`, `SECURITY_PRIVACY.md`, `TESTING.md`, and `CHANGELOG.md`.
- Bumped `VERSION` to `0.22.0` and service worker cache to `muwazib-shell-0.22.0` (added `js/services/hifz.js` to precache).

## 0.21.2 (Bug-Fix Release — Reminders Throttle, Dedupe, Quran Tabs & Search CSS)

### Fixed
- **Fix 1 (`js/services/reminders.js`, `js/app.js`):** Added 5-minute throttle (`ENSURE_RETRY_MS`, `lastEnsureAttemptMs`) after failed `ensureTodayPrayerData()` attempts, optional `{ force: true }` bypass used by the `rem-load-btn` button, and changed `checkRemindersNow()` to invoke `ensureTodayPrayerData().catch(() => {})` fire-and-forget without blocking due reminder delivery.
- **Fix 2 (`js/services/reminders.js`):** `getDueReminders()` now treats a prayer (as well as `sunrise` and `daily`) as already sent if any key in `sentMap` starts with `${dateIso}|${id}|`, preventing duplicate reminders after changing `leadMinutes` while preserving the existing key format.
- **Fix 3 (`js/quran-reading/view.js`, `css/upgrade-20.css`):** Changed Quran section tabs wrapper from `<nav class="rd-tabs">` (which triggered the global fixed sidebar `nav` rule) to `<div class="rd-subtabs rd-quran-tabs">`, placed it directly above the Continue Reading card, and added scoped responsive CSS (horizontal static row on desktop; single horizontally scrollable row with hidden scrollbar and 44px touch targets on mobile `<= 800px`).
- **Fix 4 (`css/upgrade-20.css`):** Added CSS for `.rd-filter-bar`, `#rd-q` (full-width, 44px height, themed border/surface/text, `:focus-visible` accent outline), `.rd-chip-row`, and `.rd-surah-grid .qr-item .qr-names` (`min-width: 0; overflow-wrap: anywhere`).

### Version & Tests
- Bumped `VERSION` to `0.21.2` and service worker cache to `muwazib-shell-0.21.2` (no precache files removed, no IndexedDB schema change, no localStorage key changes, global `nav` CSS untouched, `reminderOpts` untouched).
- Appended 5 new tests in `tests/upgrade-0.21.0.test.mjs`.

## 0.21.1 (Bug-Fix Release — Reminders Reliability)

### Fixed
- **Fix 1 (`js/services/reminders.js`, `js/app.js`):** Added `ensureTodayPrayerData()` to fetch today's and tomorrow's prayer times via existing `getPrayerTimes()` cache/TTL when reminders are enabled and missing from cache (skipped when offline, wrapped in `try/catch`, never throws). Called inside `startReminderEngine()` and inside `checkRemindersNow()` only when the local date changes (`lastEnsuredDate`).
- **Fix 2 (`js/app.js`):** After restoring backup user data (and Undo), calls `startReminderEngine()` when reminders are enabled with granted permission or `stopReminderEngine()` when disabled, while preserving forced-disable when notification permission is not granted.
- **Fix 3 (`js/services/reminders.js`, `js/modules/settings.js`, `js/app.js`, `js/i18n/en.js`, `js/i18n/bn.js`):** Added `hasCachedPrayerData(dateIso, loc, store)`, added a "Load prayer times now" button beside the calm warning in Settings > Prayer reminders when enabled without today's cache, and re-runs `ensureTodayPrayerData()` once after "Clear cached data" if reminders are enabled and online.
- **Fix 4 (`js/services/reminders.js`):** `getCatchUpReminder()` now skips prayers already marked `missed` on that date (in addition to `fulfilled`), keeping the 90-minute window, dismiss state, and single-banner limit unchanged.

### Version & Tests
- Bumped `VERSION` to `0.21.1` and service worker cache to `muwazib-shell-0.21.1` (no precache files removed, no IndexedDB schema change, no localStorage key changes).
- Appended new tests in `tests/upgrade-0.21.0.test.mjs` for `missed` catch-up skip, `hasCachedPrayerData`, and offline `ensureTodayPrayerData`.

## 0.21.0 (Phase C — Checkpoint 2: Local Prayer Reminders & .ics Calendar Export)

### Added (Zero backend, zero push server, zero external service)
- **C1 (`js/services/reminders.js`):** Opt-in local browser prayer reminder engine (`REMINDERS_KEY = 'muwazib-reminders-v1'`). Reads only prayer times already cached in `localStorage` (`pt:` / `ptm:`) — never invents times. Checks every 30s while open plus `visibilitychange`, `focus`, and `online`. Deduplicates with a 7-day pruned map (`date|prayer|lead`). Delivers via `ServiceWorkerRegistration.showNotification` when permitted with quiet in-app banner fallback.
- **C2 (Settings > Prayer reminders):** Controls for enabling/disabling (permission requested ONLY on explicit Enable click), per-prayer toggles (Fajr, Dhuhr, Asr, Maghrib, Isha), lead time (`0 / 5 / 10 / 15` minutes), optional "Fajr ends at sunrise" toggle, optional daily Quran & Dhikr reminder + time picker, Send test reminder button, permission guidance (denied site settings, iOS 16.4+ Add-to-Home-Screen hint), and honest battery-saver/closed-app note.
- **C3 (`service-worker.js`):** Added `notificationclick` handler that closes the notification and focuses an existing MUWAZIB window or opens `./#worship`. Bumped cache to `muwazib-shell-0.21.0` and added `js/services/reminders.js` and `js/services/ics.js` to precache `FILES`.
- **C4 (`js/modules/home.js`):** Added one calm, dismissible catch-up banner (`#catchup-banner`) for a prayer passed within the last 90 minutes that is not yet marked fulfilled in the Salah tracker (never triggers a system notification).
- **C5 (`js/services/ics.js`):** Pure client-side RFC 5545 `.ics` calendar export for the next 7, 14, or 30 days. Converts real prayer times with explicit timezone offset or IANA `timezone` to UTC (`Z`), never guesses when timezone data is missing, uses CRLF, proper text escaping, UTF-8 octet-aware 75-octet line folding (safe for Bangla), stable UIDs (`muwazib-YYYYMMDD-prayer@muwazib`), `VALARM` (`-PT{lead}M`), and NEVER includes GPS coordinates.
- **C6 (`js/services/health.js` + Settings):** App Health shows notification permission, reminders enabled/disabled, and last delivered timestamp. Copy Health Report includes only `Notification Permission` and `Reminders: enabled/disabled` (no times, no places, no coordinates).
- **C7 (`js/services/user-data.js` + `js/app.js`):** Added `reminders` (`muwazib-reminders-v1`) to backup/restore/Undo. On restore, if notification permission is not `'granted'`, reminders are forced `enabled: false` so notifications are never auto-enabled silently.
- **C8 (Tests & Docs):** Added `tests/upgrade-0.21.0.test.mjs` (13 automated Node tests) and `tests/reminders-browser.py` (Playwright skeleton — not run in this environment). Updated `CHANGELOG.md`, `FEATURES.md`, `TESTING.md`, `DATA_MODEL.md`, `SECURITY_PRIVACY.md`, `API_USAGE.md`, and `docs/IMPLEMENTATION_REPORT_0.21.0.md`.

### Privacy & Constraints
- No backend, no push server, no Firebase/FCM, no background sync, no new external service.
- Zero data leaves the device for reminders or `.ics` export.
- No IndexedDB schema change (`SCHEMA_VERSION = 3`). No renamed `localStorage` keys. Backups v1–v4 remain importable.

# 0.20.2 (2026-12-19)

Bug-fix and safe-improvement release (Checkpoint 1). Preserves every feature, route, IndexedDB schema, localStorage key, Glass/Clay visual style, theme, palette, and Bangla/English copy. Backups v1–v4 remain compatible.

### Phase A — Bug Fixes
- **A1 (Separate user-data storage error message):** Restored `storageFull` in `en.js` and `bn.js` to its original Quran-audio wording (`"Not enough storage. Existing downloads are safe."`). Added `userSaveFailed` for critical user-data save failures, throttled the toast to once every 10 seconds in `js/app.js`, and added a visible warning in **Settings > Data** that clears after a successful critical save or **Clear cached data**.
- **A2 (Full Undo after v4 backup import):** Added `findAbsentUserDataKeys()` and `removeUserDataKeys()` in `js/services/user-data.js` (strictly restricted to registered user-data keys; never touches caches or unknown keys). Preserved `userDataAbsent` in `database.js` undo snapshots so Undo restores previously present keys and deletes newly added ones. Old snapshots without `userDataAbsent` continue working safely.
- **A3 (Accurate Ramadan Hijri year scan):** Replaced the drifting `hijriFor(\`${st.year}-03-01\`)` lookup in `js/modules/ramadan.js` with `findRamadansInYear()` / `findRamadanForYear()` scanning the full Gregorian year via `localIso()` and `hijriFor()`. Handles years with two Ramadans (e.g. 2030) and never crashes if none is found.
- **A4 (Font inspection & ready-to-enable local `@font-face`):** Inspected `assets/fonts/arabic-400.woff2` (`Amiri Regular v1.002`, 1,247 codepoints): covers 21/21 tashkeel, 24/24 `U+06D6–06ED`, and 27/45 `U+08D3–08FF` (18 missing: `U+08D3–08E3`, `U+08FF`). Updated `assets/fonts/LICENSE` with measured coverage, kept the Google Fonts link honestly (no invented font files), and added ready-to-enable commented `@font-face` blocks in `css/upgrade-20.css`.

### Phase B — Small Safe Improvements
- **B1 (Calm local backup reminder):** Added `js/services/backup-reminder.js` and registered `lastBackupAt` (`muwazib-last-backup-v1`) in `user-data.js`. Home shows one calm, dismissible card when no backup has been exported for 30 days (or never, once the user has at least 7 days of data). Dismissing snoozes for 14 days.
- **B2 (Save all 114 surahs for offline):** Confirmed existing `Save Essential Pack` only saves 8 surahs. Added `saveSurahStrict()` in `js/quran-reading/store.js` and a **Save all 114 surahs (~4.5 MB)** button with estimated size confirmation, sequential fetching with 150ms delay, progress counter, Cancel (`AbortController`), validation via `validateChapter`, and quota-error handling.
- **B3 (App health screen):** Added `js/services/health.js` and read-only **Settings > App health** section reporting version, service worker state, shell cache presence, IndexedDB status, localStorage usage (user vs cache), Quran integrity manifest status, and last API error per service (`ummahapi`, `aladhan`, `quran.com`, `quran-json`). **Copy report** outputs plain text with zero personal data.

# 0.20.1 (2026-12-19)

Bug-fix and reliability release. Preserves all existing features, routes, IndexedDB schema, localStorage keys, themes (Glass/Clay), palettes, and Bangla/English copy.

### Phase A — High Priority
- **A1 (Local date for prayer times & Hijri cache):** Replaced UTC `toISOString().slice(0, 10)` date keys in `js/services/ummah-api.js` (`getPrayerTimes`, `getHijriDate`) and `js/modules/prayer-times.js` (`todayIso`) with `localIso()` (re-exported alias of `iso()` in `js/services/tracker.js`). Fixes post-midnight (e.g. 12:00 AM–6:00 AM UTC+6) showing yesterday's prayer times and Fajr.
- **A2 (Safe update check button):** Fixed `triggerUpdateCheck()` in `js/services/pwa.js` to detect `reg.waiting` and `reg.installing` properly. Offline taps show `offlineCannotCheck` and do nothing. No-update taps show `upToDate` without reloading or wiping caches. Moved `hardRefreshApp()` behind an explicit online-only **Repair / reset app cache** button with a `confirm()` dialog warning that internet is required; saved user data in IndexedDB/localStorage is never deleted.
- **A3 (Complete user data backup & restore, backupVersion 4):** Added `js/services/user-data.js` registry covering all verified user-data `localStorage` keys (`muwazib-quran-read-v1`, `muwazib-ummah-hadith-bm-v1`, `muwazib-hadith-lang-v1`, `muwazib-dua-bm-v1`, `muwazib-names-learned-v1`, `muwazib-learn-watched-v1`, `muwazib-player`, `muwazib-location-v1`, `muwazib-hijri-adjust-v1`, `muwazib-auto-update-v1`). All caches are excluded. Bumped `backupVersion` to `4` while keeping full backward compatibility with versions 1, 2, and 3. Undo snapshots in `database.js`/`app.js` also capture and restore `userData`.
- **A4 (Safe storage helper & cache pruning):** Added `js/services/storage.js` (`safeSetItem`, `pruneCaches`, `clearAllCaches`, `enforceCacheCap`, `getStorageStats`). On `QuotaExceededError`, only cache entries are pruned oldest-first before retrying; user data is never pruned. Added entry caps for Tafsir cache (60 entries) and word-by-word cache (40 surahs). Critical save failures trigger a clear EN/BN warning toast. Added localStorage usage breakdown and **Clear cached data** button in Settings.
- **A5 (Consistent service worker update flow):** Removed `skipWaiting()` from `install` in `service-worker.js` (retained only on `'skip'` message). Removed `/js/config.js` and `/js/app.js` from `NETWORK_FIRST` so the JS shell runs one consistent version. Unified the duplicate `controllerchange` listeners in `js/services/pwa.js` behind a reload guard flag so only one reload occurs after tapping **Update now**. Bumped cache to `muwazib-shell-0.20.1`.

### Phase B — Medium Priority
- **B1 (Prayer refresh & countdown rollover):** Tracked `st.dayDate` in `js/modules/prayer-times.js`. Reloads today's data on midnight rollover, `visibilitychange`, and `online`. Recomputes next prayer and refreshes card labels when countdown reaches 0. Displays a clear stale-date warning when offline with older cached data. Stops the 1-second interval cleanly when `#pt-countdown` is absent.
- **B2 (Sunrise excluded from Next Prayer):** Updated `computeNextPrayer()` in `js/services/location.js` to evaluate `current`/`next` strictly over the 5 fard prayers (`fajr`, `dhuhr`, `asr`, `maghrib`, `isha`). Sunrise remains displayed separately with a "Fajr ends at sunrise" note.
- **B3 (GPS dropdown label & race guards):** Displayed `My location (GPS) (lat, lng)` as a selected `<option>` when `source === 'gps'`. Added request sequence counters (`dayReqId`, `monthReqId`, `qiblaReqId`) so stale async responses are discarded.
- **B4 (Honest privacy text & font fallback):** Updated privacy copy in `en.js`, `bn.js`, `SECURITY_PRIVACY.md`, and `API_USAGE.md` to list every external service contacted. Added a one-time dismissible notice before first GPS/location lookup to `ummahapi.com`. Added bundled `AR` (Amiri Regular subset) as offline fallback in `css/upgrade-20.css`; kept Google Fonts `<link>` for full Amiri Quran / Scheherazade New glyphs until local woff2 files are supplied.
- **B5 (Dynamic Ramadan timetable with honest fallback):** Updated `js/modules/ramadan.js` to compute years dynamically, call `getRamadanTimetable()` defensively, label results clearly as calculated (actual start depends on local moon sighting) with the Hijri adjustment note, and fall back to the honest placeholder card when offline/uncached/unexpected shape.
- **B6 (Optional Quran SHA-256 integrity verifier):** Added `scripts/build-quran-integrity.mjs`, placeholder `data/quran-integrity.json` (no invented hashes), and `verifyArabicIntegrity()` using `crypto.subtle.digest` in `js/quran-reading/store.js`.

### Phase C — Low Priority Cleanups
- **C1 (Subpath-safe audio proxy):** Updated `proxyFor()` in `js/quran/catalogue.js` to derive base path from HTTP(S) `document.baseURI` / `import.meta.url` (root-relative `/cdn/...` at root, subpath-relative when hosted under a subpath, and safe under `file:` in Node tests). Updated `service-worker.js` bypass regex to match.
- **C2 (i18n additions):** Moved new messages and localized previously English-only aria-labels in `dua-library.js`, `hadith-library.js`, `prayer-times.js`, and `view.js` into EN/BN strings.
- **C3 (Honest Hijri unavailable state):** `hijriLocal()` in `js/services/hijri.js` now returns `{ unavailable: true, source: 'unavailable' }` when `Intl` `'islamic-umalqura'` is unsupported instead of fabricating `1 Muharram 1448`. Updated `formatHijri()` and `home.js` accordingly.
- **C4 (Compass orientation & relative note):** Added `screen.orientation.angle` (with `window.orientation` fallback) in `js/modules/prayer-times.js` and kept the manual slider visible with a clear warning when only a relative rotation sensor is available.
- **C5 (Import report & zip root):** Confirmed `data/deenone-import-report.json` is dev/test-only (left out of precache) and zip root contains `index.html` directly.

## 0.19.0
- Deduplicated `data/hadith.json` (removed 71 exact normalized duplicates: 436 -> 365 unique Sahih hadith; verified 0 duplicates in `dhikr.json` [154] and `beneficial-deeds.json` [22]).
- Overhauled **Emerald Night Clay** tokens so slabs, prayer discs, and calendar tiles are luminous velvet emerald instead of dark pits.
- Added **rotating verified Sahih Hadith** in the Home hero banner (cycles every 15 minutes + manual refresh) and subtle hero floating motion.
- Added **live Islamic (Hijri) Calendar** card (`Intl` Umm al-Qura offline + optional free **AlAdhan API** sync cached locally).
- Upgraded Home calendar to **universal daily activity tracker** (Salah, Hadith, Dhikr, Deeds, Tasbih) with **interactive hover/focus preview** tooltip.
- Added **graded Qadha intensity** (`on_time = 20 pts`, `qada = 12 pts` per prayer, dashed visual indicator) plus **On-time streak** & `On time / Qadha` breakdown on Salah & Worship.
- Upgraded **Quran Reader** with exact **last-read ayah auto-tracking**, **bookmarks**, jump-to-ayah resume card, and **Quran.com v4** word-by-word transliteration + Bangla meaning toggles (with honest Tajweed accuracy note).
- Upgraded **Activities Video Player** with **distraction-free Focus Mode** (`T`/`Esc`), **watched-lesson tracking**, and playlist progress bar.
- Added smooth **theme-switch crossfade** and CSS scroll-progress hairline.
- Documented all external APIs and offline fallbacks in **`API_USAGE.md`** and bumped Service Worker cache to `muwazib-shell-0.19.0`.

## 0.18.0
- Added lightweight Liquid Glass sliding lens navigation (`js/services/lens.js`, `css/nav-motion.css`): GPU-only FLIP `transform` gliding active pill across both the desktop floating sidebar and mobile floating pill dock (zero layout-property transitions, respects `prefers-reduced-motion`).
- Redesigned desktop floating sidebar rail with sculpted brand mark well, uppercase group header, hover micro-shift, and clean edge indicator bar.
- Added unified sliding pill lenses to all segmented controls (`.segmented`, `.qr-modes`, `.dk-tabs`, `#kn .kn-seg`, `#kn .kn-tabs`, `.rd-sizes`).
- Refined route transitions with subtle micro-scale, staggered card arrivals, primary button glint sweep on pointer hover, and crisp spring press feedback.
- Bumped offline Service Worker cache to `muwazib-shell-0.18.0` and precached `css/nav-motion.css` + `js/services/lens.js`.

## 0.17.1
- Deepened **Clay** visual style (`css/clay.css`) inspired by the Lull Liquid Neumorphic reference across every screen (Home, Salah, Worship, Tasbih, Quran Listen + Read, Knowledge, Hadith, Deeds, 99 Names, Daily Dhikr, Activities, Ramadan, Explore, Settings).
- Added multi-stop matte ceramic shadow pairs (`--c-raised-xs/sm/md/lg`, `--c-inset-sm/md/lg`, subtle top bevel), recessed stadium wells, concentric Tasbih dial & orb depth, carved slider/progress tracks, circular prayer check discs, recessed palette sockets, sculpted stat tiles, and Lull-style two-dot stretch toggles — zero heavy libraries, zero `css/app.css` edits.

## 0.17.0
- Added optional **Clay** visual style (`data-style="clay"`) in a separate lazy-loaded stylesheet (`css/clay.css`), precached for offline use (`muwazib-shell-0.17.0`).
- **Glass** remains the default; `css/clay.css` is not fetched when Glass is active and `css/app.css` is untouched.
- Added Visual style selector (Glass / Clay) and optional Breathing orb toggle (two-dot stretch switch, off by default) in Settings; persisted in IndexedDB with `localStorage` mirrors and included safely in backups (old backups restore to Glass).
- Added `tests/clay.test.mjs` and `tests/clay-browser.py`.

## 0.16.1
- Daily Dhikr: supports the curated 154-entry JSON schema, `dh-*` IDs, all 22 categories, category-driven daily occasions, source links and scholar-specific grades.
- Daily Dhikr: repetition counts and explanatory notes are retained; null counts are not converted into a fixed target.
- Existing saved favourites and daily history are retained. IDs migrate only when Arabic text and reference match uniquely; unmatched IDs are not deleted or guessed.
- Rebuilt the legacy DeenOne import from its bundled source: 421/421 entries, restoring the exact source/category counts used by the tests.
- Bumped the app and offline cache to 0.16.1.

## 0.16.0
- Quran: new READ mode next to LISTEN. Reads all 114 Surahs with Arabic and Bangla (Muhiuddin Khan) per Ayah, cached per Surah on device.
- Reading data is validated before display. See docs/QURAN_READING.md for source, licence and limits.
- Version bumped to 0.16.0 (config, service worker cache, tests).

## 0.15.0 - Daily Dhikr
Adds the complete Daily Dhikr library to Knowledge (`#knowledge/dhikr`). No IndexedDB migration and no new store or key: everything the user does is kept in optional fields of the existing `knowledge` record, so backup, restore and undo already cover it (checked by tests/upgrade-0.15-browser.py).

### Added
- **The whole DeenOne dataset, bundled**: 421 of 421 source records, 18 categories, imported by `scripts/build-dhikr.mjs` into `data/deenone-duas.json`. Nothing is dropped; nothing is invented. The untouched source is kept in `data/source/`, with a full import report in `docs/DHIKR_IMPORT_REPORT.md`.
- **Dashboard**: today's progress, four daily occasions (morning and evening, upon waking, before sleep, after salah; each is a real chapter of the source), the three dhikr and worship categories, and the 15 categories of duas for other situations, kept clearly separate from daily dhikr.
- **Complete library**: browse all 421, by category, by chapter, by original ID; search in Bangla, English and Arabic (vowel marks optional), tags, references and IDs; Done / Not done / Favourites filters; rows load 60 at a time.
- **Entry page**: Arabic first (bundled Amiri font, RTL, adjustable size), Bangla pronunciation, Bangla meaning, English (shown by default in the English interface, behind a button in Bangla), the source reference exactly as given, and a clear note that MUWAZIB has not verified it.
- **Completion**: tick any entry as done for today. Each day is stored separately, so yesterday's tick never carries over, history is kept, and lifetime totals are shown. Local calendar days only; the screen redraws at midnight.
- **Favourites** and Arabic size, both remembered and included in backups.
- **Start counting**: opens the existing Tasbih on that entry (a custom Dhikr with a fixed ID, so it is reused) with a Back to Dhikr link. No repetition count is passed, because the source has no such field.
- Liquid Glass checkbox, glass lists and progress bars using the existing tokens, with no per-row blur.

### Changed
- `services/knowledge.js` validates and de-duplicates the three new optional fields (`dhikrLog`, `dhikrFav`, `dhikrPrefs`). The record version stays 2, so 0.14.x reads a 0.15.0 record and ignores the extras.
- `modules/tasbih.js` gains one export (`tasbihStart`) and an optional back link; counting is unchanged.
- The Knowledge home card for Daily Dhikr shows the real entry count instead of "Not yet verified".
- Service-worker cache `muwazib-shell-0.15.0` precaches the new module, service, dataset and Arabic font.
- Found and recorded: the repository README names `hisnul_muslim_all_duas.json`, which returns 404; the real file is `deenone_all_duas.json`.


# Changelog

## 0.14.1
- Removed all YouTube Data API v3 requests, API-key configuration and build-time key injection.
- Activities now reads manually maintained Quran/Salah playlist metadata from local JavaScript configuration.
- Kept the existing official YouTube IFrame Player and MUWAZIB player controls, playlist navigation, last-video resume, and older individual tutorial-video catalogue.
- Added `PLAYLISTS_GUIDE.md` for adding videos and playlists manually.
- Bumped the service-worker cache and app version.

Learning playlists, Hadith organisation, favourites, motion, Good Deeds text and the home calendar. No IndexedDB migration: every store and record is unchanged (checked by tests/upgrade-0.14-browser.py).

## Added
- **Playlists in MUWAZIB's own player** (Activities). Add a YouTube link to `js/playlists/quran-playlists.js` or `salah-playlists.js`; video titles, optional durations and order are maintained locally without the YouTube Data API. Custom controls on the official IFrame Player: play/pause, seek, time, volume, mute, speed, fullscreen, previous/next, auto-next. Desktop two-column and mobile vertical layouts, offline and error states, quota handling. Setup guide: `YOUTUBE_PLAYLIST_SETUP.md`. Key file: `js/playlists/youtube-config.js`; optional `scripts/set-youtube-key.mjs` for Vercel.
- **Hadith Read section**: the main list shows unread Hadith only; read Hadith are in a separate Read section with its own search and Mark as unread.
- **Motion system**: shared duration and easing tokens (CSS and `js/services/motion.js`), staggered card entrance, direction-aware screen transitions, animated expand/collapse, reduced-motion support.
- **Good Deeds**: **See source** button; the deed page separates "MUWAZIB explanation" from the supporting Hadith.

## Changed
- **Video Tutorial removed as a separate area.** Activities is the single learning destination. `#tutorials` links redirect to `#activities`. Videos configured in `tutorial-videos.js` still appear, as "Individual videos".
- **Favourite star** is one component for Hadith, Good Deeds and 99 Names. Cause of the old overlap: a pressed star matched the generic `button[aria-pressed=true]` style (dark text on a dark card plus a glow shadow). The star now has its own reserved space and fills in place.
- **All 22 Good Deed explanations rewritten** in English and Bangla and checked against their Hadith. `deed-excellence` retitled "Do everything with kindness and care" (the Hadith says kindness / ihsan). Dataset metadata now states 22 deeds and that the text is editorial.
- **Home calendar**: six weekday-aligned weeks, square cells, weekday header, month markers, legend, today ringed, future days dimmed. Same prayer records and colours.
- Progress bars animate with transform instead of width. The looping hero animation was removed.
- The Hadith All / Unread / Read tabs were replaced by the unread list plus the Read section. Streaks, daily goal and counts are unchanged.

## Removed
- `js/modules/tutorials.js` and its translation keys (the area was merged into Activities).

## Not verified
- Real YouTube playback: the sandbox cannot reach YouTube, so tests use a simulated Data API and IFrame player (`tests/yt_mock.py`). Try it once with your key and a real playlist.
- Physical phones, Firefox, Safari (including iPhone fullscreen, which uses a full-window fallback), screen readers.

## Tests
- `node --test tests/*.test.mjs`: 149 pass (new: youtube-url, youtube-api and cache, media-format, motion, activities navigation, deeds data, Read split, offline file list, translation keys).
- `python tests/release-0.14-browser.py`: 59 of 59 pass (simulated YouTube).
- `OLD_APP=<0.13.0 folder> python tests/upgrade-0.14-browser.py`: 8 of 8 pass.
- Earlier browser suites updated for the new behaviour, not weakened.

# 0.13.0 (cache muwazib-shell-0.13.0)
Worship, knowledge and user-experience upgrade. No existing feature removed; no IndexedDB migration.

## Added
- **Hadith reading**: Mark as read / Mark as unread on every Hadith; Unread, Read and All tabs; progress card (read, unread, completion percentage, today's count). Reading state persists locally and is included in backups.
- **Daily Hadith goal and streak**: goal of 5 unique Hadith per local day; current and longest streak; seven-day view. Encouraging messages in English and Bangla. No invented quotations.
- **Beneficial deeds**: 19 new deeds, each tied to an existing Authentic Hadith (22 in total). Deed list filters: All, Pending, Done, Favourites. Completing a deed is separate from reading its Hadith.
- **My Worship dashboard** (new area, nav label Worship): today's Salah with streak, Quran listening (last Surah, resume), Tasbih count, Hadith progress and next unread, deeds done and pending. Every figure is read from the existing module or service; the page keeps no separate records. Quran figures are listening only.
- **Tutorials** (new area): Salah tutorials and Quran learning, with categories, a privacy-enhanced YouTube player (no autoplay), previous and next navigation, and empty states. Videos are configured in `js/playlists/tutorial-videos.js`, which ships empty.
- **Restore button** for the hidden Quran player is draggable (mouse, touch, arrow keys). It has its own saved position (`muwazib-chip-v1`), stays inside the viewport and clear of the navigation bar, and dragging it never pauses audio.

## Changed
- Home hero: the repeating star pattern is removed. Soft light, a single crescent ornament and a gentle float (disabled by reduced motion). Same content and all three themes.
- Knowledge: back header stays visible while scrolling on phones (safe-area aware).
- Knowledge record moves to version 2 (adds Hadith reading and daily counts). Version 1 records are upgraded on read; no migration step is needed.
- Hadith validation: the reference limit rose from 200 to 2000 characters. HadeethEnc's long multi-line references had caused 117 valid Hadith to be hidden. All 436 Hadith now show.
- The "God" check applies only to MUWAZIB-written text (deeds, names). HadeethEnc's published wording is kept verbatim and is not checked.
- All new strings in English and Bangla.

## Fixed
- Restore button no longer slides in from the top-left corner on first display.

## Tests
- `node --test tests/*.test.mjs`: 101 pass (was 78; new: hadith progress and streaks, migration, tutorials, deed links).
- `python tests/release-0.13-browser.py`: 11 of 11 pass (new).
- `python tests/knowledge-browser.py`: 13 of 13 pass (counts updated to 436 Hadith and 22 deeds).
- `python tests/mini-nav-browser.py`: 30 of 30 pass.
- `python tests/tasbih-browser.py`: 13 of 13 pass.
- `python tests/smoke.py`: 19 of 21. The two failures (Salah calendar label mismatch; one external request) also occur on 0.12.0 and are unchanged.

## Known limitations
- Bangla deed explanations and tutorial titles are editorial and not reviewed by a scholar.
- Quran reading progress is not tracked; the dashboard shows listening only.
- Not tested on a physical Android phone (touch emulation only). Screen reader and Firefox/Safari not tested.
- YouTube links must be pasted in manually; no video is invented.

# 0.5.0

## 0.12.0 (cache muwazib-shell-0.12.0)
Version note: 0.11.1 shipped with `VERSION='0.11.0'` in js/config.js (only the changelog and cache name said 0.11.1). 0.12.0 sets both to the same number.
- Quran floating mini player (replaces the fixed bottom bar). Draggable by its grip or title (mouse, touch, and arrow keys on the grip), kept inside the screen, safe areas and clear of the navigation bar, position remembered (localStorage `muwazib-mini-v1`, stored as fractions so it survives resizing; bad values fall back to the bottom-right corner).
- Controls: Previous Surah, Play/Pause, Next Surah, Hide, Stop. Shows Surah, reciter, progress and time. Previous/Next reuse the existing `go()`; no wrap at Surah 1 or 114.
- Hide, Pause and Stop are separate. Hide only hides the card; audio is untouched and a round restore button appears. Stop (new `stop()` in js/quran/player.js) saves the position, unloads the audio and ends the session; downloads, reciter and settings are kept.
- The mini player appears once playback has been started in the current visit (it no longer appears just because a saved position exists). Audio is never paused by changing section, including Home.
- Media Session: same engine as before; now also reports playing, paused and none.
- Knowledge navigation: the address is now the source of truth (`#knowledge`, `#knowledge/hadith`, `#knowledge/hadith/<id>`, `#knowledge/deeds/<id>`, `#knowledge/names`, `#knowledge/dhikr`). Browser Back/Forward, the Android back gesture and the in-app Back button walk the same history. Detail returns to its list, a subpage to Knowledge, Knowledge to the previous section. Refresh and direct links keep the screen. A deed's Hadith link returns to that deed. Search text, Deed filter, reader language and scroll position are kept. Same address never adds a second history entry. Unknown addresses fall back to the landing page.
- app.js: only the first address segment selects the screen; moves inside Knowledge repaint only the Knowledge panel. A short screen-change animation now lives in app.js (was inside the Quran module); reduced motion is respected.
- Look: refreshed colours for Emerald, Ivory and Olive (same names), star pattern on the Home hero, depth and hover/press feedback, smoother transitions, Knowledge card alignment fixed, toast animation. The axe colour-contrast scan now passes for all three themes in both languages (it reported contrast failures on 0.11.1).
- New files: js/quran/mini.js, js/quran/mini-pos.js, tests/mini.test.mjs, tests/knowledge-nav.test.mjs, tests/mini-nav-browser.py.
- Behaviour change in tests: after a refresh the Knowledge screen stays where it was, so two steps in tests/knowledge-browser.py were adjusted. The appVersion assertion now expects 0.12.0.
- Not changed: Quran audio engine, downloads, IndexedDB schema, backup format, service-worker strategy, data files, Tasbih, tracker.
- Known: not tested on a physical Android phone (touch drag verified with Chrome DevTools touch emulation only). Pre-existing, untouched: tests/knowledge.test.mjs and the "three verified hadith" browser check still expect 3 hadith while data/hadith.json holds 123 (one explanation contains the word "God"); smoke.py reports a label-content-name mismatch on Salah day buttons and a network error for an external resource.

## 0.11.1 (Phase 4 revision, cache muwazib-shell-0.11.1-p4)
- 99 Names of Allah now use the supplied file, data/99-names-of-allah.json, copied unchanged (SHA-256 pinned in tests). Shown as cards: number, Arabic, English and Bangla pronunciation, English and Bangla meaning, favourites and a favourites-only filter. The old asma-ul-husna.json is removed.
- Hadith: new build script scripts/build-hadith.mjs pulls records from the HadeethEnc API (Arabic, English and Bangla under the same ID; only Arabic grade صحيح). It merges into data/hadith.json and never removes records. The shipped collection is still the 3 verified records: the API was not reachable from the build environment.
- Hadith detail shows the Arabic grade, Arabic attribution, full Arabic reference and explanation when the API provides them.
- Not included: Daily Dhikr data (Athkar API not reachable); new Beneficial Deeds (each needs a real Hadith behind it).

## 0.11.0
- Islamic Knowledge area (replaces the preview). Hadith reader, beneficial deeds, the 99 Names, and a Dhikr page that is honestly empty until verified.
- Content: 3 verified Sahih hadith (HadeethEnc, Arabic, English and Bangla, grade and source shown), 3 beneficial deeds, 99 names with sources. Full sources, gaps and scholarly notes: docs/ISLAMIC_CONTENT_SOURCES.md.
- Not included: Bangla meanings for the 99 Names (not verified); verse references; the Athkar API Dhikr (not reachable from the build).
- Data lives in data/*.json and is validated at load. Invalid entries are dropped, and hadith are accepted only with grade Authentic.
- User records (favourites, completed deeds) are stored under the existing settings store as 'knowledge'. No database migration.
- Backup: optional `knowledge` field in backup version 3. Older backups import unchanged and leave knowledge records alone.
- No other behaviour changed. Existing tests are unchanged; new tests were added.

## 0.10.3
- Tasbih button: press and release now use one pressed class that is removed on every path that ends a press (release, pointer cancel, lost capture, window blur, page hidden). Previously the pressed look relied on CSS `:active` and hover stuck on touch screens.
- Pressed state moves 4px with a short eased transition instead of an 8px jump. Hover styling applies only on devices that support hover.
- Counting stays on `click` only, so cancelled presses never count and a tap is never counted twice. Event listeners are added once.
- Cycle completion shows a brief halo ring that removes itself after about 0.9s. Reduced motion shows no animation; the text change still marks the completed cycle.
- Vibration base pulse 32ms to 50ms. One pulse per counted tap; cycle uses two pulses; target uses one longer pattern once.
- Corrected the five built-in English Dhikr meanings (see TASBIH notes in README). Bangla text and custom meanings unchanged. No data migration.
- Tests: built-in meaning regression tests, interaction tests in `tests/tasbih-browser.py`. Fixed the service-worker update smoke test, which searched for an old cache name and so never ran.
- Not verified on a physical Android phone.

## 0.10.2
- Tasbih: raised circular button with cycle ring, ripple on each saved count, selection and settings sheets.
- Vibration pulse 32ms (`PULSE` in js/services/tasbih.js). The web API sets duration only, not motor strength.

## 0.10.1
- Removed the mini-games. Rebuilt Tasbih with five built-in Dhikr, cycles, sessions and vibration setting.
- Backup version 3 includes Tasbih. Added empty Quran and Salah playlist sections.

## 0.10.0
- Added a first Tasbih (Dhikr area).

# 0.2.0

# 0.4.0
- Tabs stay in step, blocked-storage warning, manifest id and shortcut, more tests.

# 0.3.0
- New logo and icons, date-led Home, module registry, storage and offline status, appVersion in backups, full documentation.
- New design, mobile navigation, heading font, undo import.
- Fixes listed in TESTING.md.

# 0.1.0
- First foundation build.

## Phase 2 (0.6.0)
0.6.0: Salah tracker, Qada, calendar, streaks, backup format 2, shorter Home header.

## 0.6.1
Fixed: quick taps on settings were dropped; green flash before the saved theme; days without records were treated as missed; outstanding list cut at 20; backups accepted records without timestamps. Added: mark a day as missed, restore appearance, update banner, redesigned Home and Salah.

## 0.7.0
Added: Quran module with all 114 Surahs, search, Continue Listening, one-reciter player, saved position, per-Surah downloads (stored apart from the app cache and out of backups), offline playback of downloads, audio setup in one config block. Database migration 3 (stores `quran`, `audio`). Quran in main navigation.
Unchanged: Phase 2 tracker rules, backup format 2, themes, languages.

## 0.8.0
- Audio from the Islamic Network CDN full-Surah manifest (replaces AUDIO_BASE_URL); reciter selection, new player and mini-player, repeat, autoplay, Media Session.
- Downloads keyed by edition:surah. No schema change; older downloads are kept.

## 0.8.1
- Fixed the reciter list failing to load: added a same-origin fallback (vercel.json rewrites) for the manifest and for downloads when a direct browser fetch is refused.
- Separate network, server and data errors; 90 s timeout and one retry; tolerant JSON parsing.
- Only complete 114-Surah reciters are listed; an unavailable saved reciter falls back to the default.

## 0.8.2
- Proxy fallback now also runs on non-OK CDN responses, never after a cancel, uses root-relative /cdn/ URLs and logs which endpoint failed.
- Added scripts/check-live.mjs to verify a deployment. The live 404 is a deployment setting, not fixed by code alone.

## 0.9.0
- Searchable reciter sheet, forgiving Surah search with clear button, glass surfaces, page transitions, offline banner, storage estimate.
