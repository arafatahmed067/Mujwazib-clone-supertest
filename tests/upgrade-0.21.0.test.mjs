import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { VERSION } from "../js/config.js";
import en from "../js/i18n/en.js";
import bn from "../js/i18n/bn.js";
import {
  REMINDERS_KEY,
  FARD_PRAYERS,
  VALID_LEADS,
  DEFAULT_REMINDERS,
  sanitizeReminderPrefs,
  getReminderSettings,
  saveReminderSettings,
  readCachedPrayerDay,
  hasCachedPrayerData,
  ensureTodayPrayerData,
  resolvePrayerTimestampMs,
  pruneSentMap,
  getDueReminders,
  getCatchUpReminder,
  dismissCatchUp,
  getCatchUpDismissed,
  clearInAppReminderState,
} from "../js/services/reminders.js";
import {
  escapeIcsText,
  foldIcsLine,
  formatUtcIcs,
  parseDayTimeToUtcMs,
  buildPrayerIcs,
} from "../js/services/ics.js";
import { formatHealthText } from "../js/services/health.js";
import { USER_DATA_KEYS } from "../js/services/user-data.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

function makeFakeStore(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    key: (i) => Array.from(map.keys())[i] ?? null,
    get length() { return map.size; },
    _raw: map,
  };
}

const SAMPLE_DAY_DHAKA = {
  date: "2026-04-15",
  timezone: "Asia/Dhaka",
  prayer_times: {
    fajr: "04:20",
    sunrise: "05:38",
    dhuhr: "11:58",
    asr: "16:20",
    maghrib: "18:20",
    isha: "19:38",
  },
  prayer_datetimes: {
    fajr: "2026-04-15T04:20:00+06:00",
    sunrise: "2026-04-15T05:38:00+06:00",
    dhuhr: "2026-04-15T11:58:00+06:00",
    asr: "2026-04-15T16:20:00+06:00",
    maghrib: "2026-04-15T18:20:00+06:00",
    isha: "2026-04-15T19:38:00+06:00",
  },
};

test("0.21.0 release version and service-worker cache + notificationclick", () => {
  assert.equal(VERSION, "0.30.0");
  const sw = fs.readFileSync(path.join(root, "service-worker.js"), "utf8");
  assert.ok(sw.includes("muwazib-shell-0.30.0"), "SW cache must be muwazib-shell-0.30.0");
  assert.ok(sw.includes("js/services/reminders.js"), "SW must precache reminders.js");
  assert.ok(sw.includes("js/services/ics.js"), "SW must precache ics.js");
  assert.ok(sw.includes("notificationclick"), "SW must handle notificationclick");
});

test("0.21.0 EN/BN i18n parity and honest wording (no alarm/adhan/exact claims)", () => {
  const enKeys = Object.keys(en).sort();
  const bnKeys = Object.keys(bn).sort();
  assert.deepEqual(enKeys, bnKeys, "en.js and bn.js must have identical keys");
  assert.equal(USER_DATA_KEYS.reminders, REMINDERS_KEY);
  assert.ok(!/\badhan\b/i.test(en.rem_note), "rem_note must not claim adhan");
  assert.ok(!/\balarm\b/i.test(en.rem_note), "rem_note must not call reminders alarms");
  assert.ok(/battery saver/i.test(en.rem_note));
  assert.ok(/calendar/i.test(en.rem_note));
  assert.ok(/zero data leaves your device/i.test(en.rem_privacyNote));
});

test("sanitizeReminderPrefs clamps invalid leads, times, and preserves defaults", () => {
  assert.equal(sanitizeReminderPrefs(null), null);
  assert.equal(sanitizeReminderPrefs([]), null);
  const cleaned = sanitizeReminderPrefs({
    enabled: 1,
    leadMinutes: 7, // invalid -> fallback 10
    prayers: { fajr: false, asr: "yes" }, // invalid bool -> true
    sunriseReminder: true,
    dailyReminder: { enabled: true, time: "25:99" }, // invalid -> 20:00
  });
  assert.equal(cleaned.enabled, true);
  assert.equal(cleaned.leadMinutes, 10);
  assert.equal(cleaned.prayers.fajr, false);
  assert.equal(cleaned.prayers.asr, true);
  assert.equal(cleaned.sunriseReminder, true);
  assert.equal(cleaned.dailyReminder.time, "20:00");
  assert.deepEqual(VALID_LEADS, [0, 5, 10, 15]);
});

test("saveReminderSettings persists and reads cleanly via fake store", () => {
  const store = makeFakeStore();
  assert.equal(getReminderSettings(store).enabled, false);
  saveReminderSettings({ enabled: true, leadMinutes: 15, prayers: { dhuhr: false } }, store);
  const loaded = getReminderSettings(store);
  assert.equal(loaded.enabled, true);
  assert.equal(loaded.leadMinutes, 15);
  assert.equal(loaded.prayers.dhuhr, false);
  assert.equal(loaded.prayers.fajr, true);
});

test("getDueReminders fires at exact leadMinutes for 0, 5, 10, 15 and respects disabled prayers", () => {
  const asrMs = Date.parse("2026-04-15T16:20:00+06:00");
  for (const lead of [0, 5, 10, 15]) {
    const triggerMs = asrMs - lead * 60_000;
    const settings = {
      ...DEFAULT_REMINDERS,
      enabled: true,
      leadMinutes: lead,
      prayers: { fajr: false, dhuhr: false, asr: true, maghrib: false, isha: false },
    };
    // 1 minute before trigger -> nothing
    const before = getDueReminders({ dayData: SAMPLE_DAY_DHAKA, dateIso: "2026-04-15", settings, sentMap: {}, nowMs: triggerMs - 60_000, lang: "en" });
    assert.equal(before.length, 0);
    // At trigger -> fires Asr
    const due = getDueReminders({ dayData: SAMPLE_DAY_DHAKA, dateIso: "2026-04-15", settings, sentMap: {}, nowMs: triggerMs, lang: "en" });
    assert.equal(due.length, 1);
    assert.equal(due[0].prayer, "asr");
    assert.equal(due[0].key, `2026-04-15|asr|${lead}`);
    // Deduplicated across reloads using sentMap
    const deduped = getDueReminders({ dayData: SAMPLE_DAY_DHAKA, dateIso: "2026-04-15", settings, sentMap: { [due[0].key]: triggerMs }, nowMs: triggerMs + 10_000, lang: "en" });
    assert.equal(deduped.length, 0);
  }
});

test("getDueReminders handles midnight rollover, no cached data, and sunrise toggle", () => {
  const settings = {
    ...DEFAULT_REMINDERS,
    enabled: true,
    leadMinutes: 0,
    sunriseReminder: true,
    prayers: { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true },
  };
  // No cached prayer data -> zero prayer reminders (never invents times)
  const none = getDueReminders({ dayData: null, dateIso: "2026-04-15", settings, sentMap: {}, nowMs: Date.parse("2026-04-15T16:20:00+06:00"), lang: "en" });
  assert.equal(none.length, 0);

  // Sunrise toggle fires at sunrise
  const srMs = Date.parse("2026-04-15T05:38:00+06:00");
  const srDue = getDueReminders({ dayData: SAMPLE_DAY_DHAKA, dateIso: "2026-04-15", settings, sentMap: {}, nowMs: srMs, lang: "bn" });
  assert.equal(srDue.length, 1);
  assert.equal(srDue[0].type, "sunrise");
  assert.ok(srDue[0].title.includes("সূর্যোদয়"));

  // Next day key differs cleanly (midnight rollover)
  const nextDayData = { ...SAMPLE_DAY_DHAKA, date: "2026-04-16", prayer_datetimes: { fajr: "2026-04-16T04:19:00+06:00" } };
  const nextDue = getDueReminders({ dayData: nextDayData, dateIso: "2026-04-16", settings, sentMap: { "2026-04-15|fajr|0": 1 }, nowMs: Date.parse("2026-04-16T04:19:00+06:00"), lang: "en" });
  assert.equal(nextDue.length, 1);
  assert.equal(nextDue[0].key, "2026-04-16|fajr|0");
});

test("pruneSentMap removes entries older than 7 days", () => {
  const now = Date.parse("2026-04-15T12:00:00Z");
  const pruned = pruneSentMap({
    old: now - 8 * 86_400_000,
    keep: now - 2 * 86_400_000,
  }, now);
  assert.equal("old" in pruned, false);
  assert.equal("keep" in pruned, true);
});

test("getCatchUpReminder respects 90-min window, fulfilled status, and dismiss once", () => {
  const settings = { ...DEFAULT_REMINDERS, enabled: true };
  const asrMs = Date.parse("2026-04-15T16:20:00+06:00");
  // 25 min after Asr, not prayed -> shows catch-up
  const cu = getCatchUpReminder({ dayData: SAMPLE_DAY_DHAKA, dateIso: "2026-04-15", settings, records: [], dismissedMap: {}, nowMs: asrMs + 25 * 60_000 });
  assert.ok(cu);
  assert.equal(cu.prayer, "asr");
  assert.equal(cu.minutesAgo, 25);
  // Marked fulfilled -> null
  const cuFulfilled = getCatchUpReminder({
    dayData: SAMPLE_DAY_DHAKA,
    dateIso: "2026-04-15",
    settings,
    records: [{ date: "2026-04-15", prayer: "asr", status: "fulfilled" }],
    dismissedMap: {},
    nowMs: asrMs + 25 * 60_000,
  });
  assert.equal(cuFulfilled, null);
  // Dismissed once -> null
  const store = makeFakeStore();
  dismissCatchUp(cu.key, asrMs + 25 * 60_000, store);
  const cuDismissed = getCatchUpReminder({ dayData: SAMPLE_DAY_DHAKA, dateIso: "2026-04-15", settings, records: [], dismissedMap: getCatchUpDismissed(store), nowMs: asrMs + 30 * 60_000 });
  assert.equal(cuDismissed, null);
  clearInAppReminderState(store);
  assert.equal(Object.keys(getCatchUpDismissed(store)).length, 0);
  // After 90 minutes -> never shown
  const cuLate = getCatchUpReminder({ dayData: SAMPLE_DAY_DHAKA, dateIso: "2026-04-15", settings, records: [], dismissedMap: {}, nowMs: asrMs + 95 * 60_000 });
  assert.equal(cuLate, null);
});

test("readCachedPrayerDay reads pt: and ptm: cache keys without inventing data", () => {
  const loc = { lat: 23.81, lng: 90.41, method: 1, madhab: 1 };
  const store = makeFakeStore({
    "muwazib-ummah-v1:pt:23.81,90.41:1:1:2026-04-15": JSON.stringify({ data: SAMPLE_DAY_DHAKA, savedAt: Date.now() }),
  });
  const day = readCachedPrayerDay("2026-04-15", loc, store);
  assert.ok(day);
  assert.equal(day.prayer_times.asr, "16:20");
  assert.equal(readCachedPrayerDay("2026-04-16", loc, store), null);
});

test("resolvePrayerTimestampMs handles explicit offset without depending on host TZ", () => {
  const ms = resolvePrayerTimestampMs(SAMPLE_DAY_DHAKA, "2026-04-15", "fajr");
  assert.equal(new Date(ms).toISOString(), "2026-04-14T22:20:00.000Z");
});

test("ics.js: escaping, UTF-8 octet-aware 75-octet folding (Bangla safe), and UTC conversion", () => {
  assert.equal(escapeIcsText("a,b;c\\d\ne"), "a\\,b\\;c\\\\d\\ne");

  // Long Bangla string must fold at <= 75 UTF-8 octets per line and preserve exact round-trip text
  const bnText = "SUMMARY:মুওয়াযিব — আসর নামাজের সময় (ঢাকা, বাংলাদেশ — অফলাইনে সংরক্ষিত ক্যালেন্ডার রিমাইন্ডার)";
  const folded = foldIcsLine(bnText);
  const physicalLines = folded.split("\r\n");
  assert.ok(physicalLines.length >= 2, "Long Bangla line must fold");
  const enc = new TextEncoder();
  for (let i = 0; i < physicalLines.length; i++) {
    assert.ok(enc.encode(physicalLines[i]).length <= 75, `Line ${i} exceeded 75 octets`);
    if (i > 0) assert.ok(physicalLines[i].startsWith(" "), "Continuation line must start with SPACE");
  }
  const unfolded = folded.replace(/\r\n /g, "");
  assert.equal(unfolded, bnText, "Unfolding must reproduce exact Bangla characters without splitting");

  // +06:00 offset -> exact UTC Z instant
  assert.equal(formatUtcIcs(parseDayTimeToUtcMs(SAMPLE_DAY_DHAKA, "2026-04-15", "fajr")), "20260414T222000Z");
  // Missing timezone info -> returns null (never guesses)
  assert.equal(parseDayTimeToUtcMs({ prayer_times: { fajr: "04:20" } }, "2026-04-15", "fajr"), null);
});

test("ics.js: buildPrayerIcs emits valid RFC 5545 CRLF, stable UID, VALARM, and zero lat/lng", () => {
  const res = buildPrayerIcs({
    days: [SAMPLE_DAY_DHAKA],
    loc: { name: "Dhaka, Bangladesh", nameBn: "ঢাকা", source: "city", lat: 23.8103, lng: 90.4125 },
    lang: "en",
    leadMinutes: 15,
    prayers: { fajr: true, dhuhr: false, asr: true, maghrib: false, isha: false },
    nowMs: Date.parse("2026-04-15T00:00:00Z"),
  });
  assert.equal(res.ok, true);
  assert.equal(res.count, 2);
  assert.equal(res.startDate, "2026-04-15");
  assert.equal(res.endDate, "2026-04-15");
  assert.ok(res.ics.includes("\r\n"), "Must use CRLF line endings");
  assert.ok(!res.ics.replace(/\r\n/g, "").includes("\n"), "No bare LF allowed");
  assert.ok(res.ics.includes("UID:muwazib-20260415-fajr@muwazib"));
  assert.ok(res.ics.includes("UID:muwazib-20260415-asr@muwazib"));
  assert.ok(res.ics.includes("TRIGGER:-PT15M"));
  assert.ok(res.ics.includes("DTSTART:20260414T222000Z"));
  assert.ok(!res.ics.includes("23.8103"), "Must never leak latitude");
  assert.ok(!res.ics.includes("90.4125"), "Must never leak longitude");

  // GPS source with coordinate label must NOT leak coordinates
  const gpsRes = buildPrayerIcs({
    days: [SAMPLE_DAY_DHAKA],
    loc: { name: "GPS (23.8103, 90.4125)", source: "gps", lat: 23.8103, lng: 90.4125 },
    lang: "en",
    leadMinutes: 10,
    prayers: { fajr: true, dhuhr: false, asr: false, maghrib: false, isha: false },
  });
  assert.equal(gpsRes.ok, true);
  assert.ok(!gpsRes.ics.includes("23.8103"));
  assert.ok(!gpsRes.ics.includes("90.4125"));

  // Missing timezone refuses export
  const noTz = buildPrayerIcs({
    days: [{ date: "2026-04-15", prayer_times: { fajr: "04:20" } }],
    loc: { name: "Dhaka" },
    lang: "en",
  });
  assert.equal(noTz.ok, false);
  assert.equal(noTz.error, "no_timezone_data");
});

test("formatHealthText includes notification permission & reminders state, NO times or places", () => {
  const txt = formatHealthText({
    appVersion: "0.21.0",
    swState: "controlling",
    shellCachePresent: true,
    idbOk: true,
    localStorageUserBytes: 512,
    localStorageCacheBytes: 1024,
    criticalSaveError: false,
    integrityStatus: "placeholder",
    lastApiErrors: {},
    notificationPermission: "granted",
    remindersEnabled: true,
    lastReminderDeliveredAt: Date.parse("2026-04-15T10:10:00Z"),
    generatedAt: "2026-04-15T12:00:00.000Z",
  });
  assert.ok(txt.includes("Notification Permission: granted"));
  assert.ok(txt.includes("Reminders: enabled"));
  assert.ok(!txt.includes("10:10"), "Copy Health Report must not include reminder delivery times");
  assert.ok(!txt.includes("Dhaka"), "Copy Health Report must not include places");
  assert.ok(!txt.includes("23.81"), "Copy Health Report must not include coordinates");
});

// --- 0.21.1 Bug-Fix Release Tests ---

test("0.21.1 Fix 4: getCatchUpReminder skips prayers already marked missed", () => {
  const settings = { ...DEFAULT_REMINDERS, enabled: true };
  const asrMs = Date.parse("2026-04-15T16:20:00+06:00");
  const cuMissed = getCatchUpReminder({
    dayData: SAMPLE_DAY_DHAKA,
    dateIso: "2026-04-15",
    settings,
    records: [{ date: "2026-04-15", prayer: "asr", status: "missed" }],
    dismissedMap: {},
    nowMs: asrMs + 25 * 60_000,
  });
  assert.equal(cuMissed, null);

  // Pending record should still show catch-up within 90 minutes
  const cuPending = getCatchUpReminder({
    dayData: SAMPLE_DAY_DHAKA,
    dateIso: "2026-04-15",
    settings,
    records: [{ date: "2026-04-15", prayer: "asr", status: "pending" }],
    dismissedMap: {},
    nowMs: asrMs + 25 * 60_000,
  });
  assert.ok(cuPending);
  assert.equal(cuPending.prayer, "asr");
});

test("0.21.1 Fix 3: hasCachedPrayerData returns true when cached and false when missing", () => {
  const loc = { lat: 23.81, lng: 90.41, method: 1, madhab: 1 };
  const store = makeFakeStore({
    "muwazib-ummah-v1:pt:23.81,90.41:1:1:2026-04-15": JSON.stringify({ data: SAMPLE_DAY_DHAKA, savedAt: Date.now() }),
  });
  assert.equal(hasCachedPrayerData("2026-04-15", loc, store), true);
  assert.equal(hasCachedPrayerData("2026-04-16", loc, store), false);
});

test("0.21.1 Fix 1: ensureTodayPrayerData does nothing when offline and does not throw", async () => {
  const origNav = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const origLS = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const origFetch = globalThis.fetch;
  let fetchCalled = false;
  try {
    const fakeStore = makeFakeStore({
      [REMINDERS_KEY]: JSON.stringify({ ...DEFAULT_REMINDERS, enabled: true }),
    });
    Object.defineProperty(globalThis, "localStorage", { value: fakeStore, configurable: true });
    Object.defineProperty(globalThis, "navigator", { value: { onLine: false }, configurable: true });
    globalThis.fetch = async () => { fetchCalled = true; throw new Error("should not fetch offline"); };

    const res = await ensureTodayPrayerData();
    assert.equal(fetchCalled, false, "must not call fetch while offline");
    assert.equal(res.ok, false);
    assert.equal(res.fetched, false);
    assert.equal(res.reason, "offline");
  } finally {
    globalThis.fetch = origFetch;
    if (origNav) Object.defineProperty(globalThis, "navigator", origNav);
    else delete globalThis.navigator;
    if (origLS) Object.defineProperty(globalThis, "localStorage", origLS);
    else delete globalThis.localStorage;
  }
});

// --- 0.21.2 Bug-Fix Release Tests ---

test("0.21.2 Fix 2: changing leadMinutes after send does not duplicate that prayer; other prayers still fire", () => {
  const asrMs = Date.parse("2026-04-15T16:20:00+06:00");
  const maghribMs = Date.parse("2026-04-15T18:20:00+06:00");
  // Already sent Asr with lead=10
  const sentMap = { "2026-04-15|asr|10": asrMs - 10 * 60_000 };
  const settingsLead5 = {
    ...DEFAULT_REMINDERS,
    enabled: true,
    leadMinutes: 5,
    prayers: { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true },
  };
  // At Asr - 5 min, Asr must NOT fire a second time
  const asrAgain = getDueReminders({
    dayData: SAMPLE_DAY_DHAKA,
    dateIso: "2026-04-15",
    settings: settingsLead5,
    sentMap,
    nowMs: asrMs - 5 * 60_000,
    lang: "en",
  });
  assert.equal(asrAgain.length, 0, "Changing lead from 10 to 5 must not duplicate Asr");

  // Maghrib on the same day MUST still fire at Maghrib - 5 min
  const maghribDue = getDueReminders({
    dayData: SAMPLE_DAY_DHAKA,
    dateIso: "2026-04-15",
    settings: settingsLead5,
    sentMap,
    nowMs: maghribMs - 5 * 60_000,
    lang: "en",
  });
  assert.equal(maghribDue.length, 1);
  assert.equal(maghribDue[0].prayer, "maghrib");
});

test("0.21.2 Fix 1: failed fetch throttles for 5 min and { force: true } bypasses throttle without throwing offline", async () => {
  const origNav = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const origLS = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const origFetch = globalThis.fetch;
  let calls = 0;
  try {
    const fakeStore = makeFakeStore({
      [REMINDERS_KEY]: JSON.stringify({ ...DEFAULT_REMINDERS, enabled: true }),
    });
    Object.defineProperty(globalThis, "localStorage", { value: fakeStore, configurable: true });
    Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true });
    globalThis.fetch = async () => { calls++; return { ok: false, status: 503, json: async () => ({}) }; };

    // First online attempt fails and arms the 5-minute throttle
    const first = await ensureTodayPrayerData({ force: true });
    assert.equal(first.ok, false);
    assert.ok(calls >= 1, "Initial forced fetch should attempt network");
    const callsAfterFirst = calls;

    // Immediate non-forced retry must be throttled
    const throttled = await ensureTodayPrayerData();
    assert.equal(throttled.ok, false);
    assert.equal(throttled.fetched, false);
    assert.equal(throttled.reason, "throttled");
    assert.equal(calls, callsAfterFirst, "Throttled call must not hit fetch");

    // Forced call bypasses throttle
    const forced = await ensureTodayPrayerData({ force: true });
    assert.ok(calls > callsAfterFirst, "force:true must bypass throttle");
    assert.equal(forced.ok, false);

    // Offline forced call must not throw or fetch
    const callsBeforeOffline = calls;
    Object.defineProperty(globalThis, "navigator", { value: { onLine: false }, configurable: true });
    const offlineForced = await ensureTodayPrayerData({ force: true });
    assert.equal(offlineForced.ok, false);
    assert.equal(offlineForced.reason, "offline");
    assert.equal(calls, callsBeforeOffline, "Offline force:true must not call fetch");
  } finally {
    globalThis.fetch = origFetch;
    if (origNav) Object.defineProperty(globalThis, "navigator", origNav);
    else delete globalThis.navigator;
    if (origLS) Object.defineProperty(globalThis, "localStorage", origLS);
    else delete globalThis.localStorage;
  }
});

test("0.21.2 Fix 3 static: view.js uses rd-subtabs rd-quran-tabs and NO js/ file contains <nav", () => {
  const view = fs.readFileSync(path.join(root, "js/quran-reading/view.js"), "utf8");
  assert.ok(!view.includes("<nav"), "view.js must not contain <nav");
  assert.ok(view.includes("rd-subtabs rd-quran-tabs"), "view.js must use rd-subtabs rd-quran-tabs");

  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full) : (e.name.endsWith(".js") ? [full] : []);
  });
  const bad = walk(path.join(root, "js")).filter((f) => fs.readFileSync(f, "utf8").includes("<nav"));
  assert.deepEqual(bad, [], `Found unexpected <nav in js/: ${bad.join(", ")}`);
});

test("0.21.2 Fix 3 & 4 static: css/upgrade-20.css defines .rd-quran-tabs and .rd-filter-bar", () => {
  const css = fs.readFileSync(path.join(root, "css/upgrade-20.css"), "utf8");
  assert.ok(css.includes(".rd-quran-tabs"), "css/upgrade-20.css must define .rd-quran-tabs");
  assert.ok(css.includes(".rd-filter-bar"), "css/upgrade-20.css must define .rd-filter-bar");
});

test("0.21.2 Fix 3 static: Quran home template renders tabs BEFORE continueCard", () => {
  const view = fs.readFileSync(path.join(root, "js/quran-reading/view.js"), "utf8");
  const start = view.indexOf("<section class=\"rd-home\" id=\"rd-wrap\">");
  assert.ok(start !== -1, "rd-home section must exist");
  const block = view.slice(start, start + 600);
  const tabsIdx = block.indexOf("rd-quran-tabs");
  const contIdx = block.indexOf("${continueCard}");
  assert.ok(tabsIdx !== -1 && contIdx !== -1 && tabsIdx < contIdx, "Tabs must render BEFORE continueCard");
});
