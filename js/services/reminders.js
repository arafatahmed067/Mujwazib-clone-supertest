/* ==========================================================================
   MUWAZIB 0.21.0 — Local Browser Prayer Reminders Engine (No Backend)
   - Zero server, zero push, zero external requests.
   - Reads only prayer times already cached in localStorage (pt: / ptm:).
     NEVER invents or estimates times.
   - Checks every 30s while open, plus visibilitychange, focus, and online.
   - Deduplicates with a 7-day pruned localStorage map (`date|prayer|lead`).
   - Delivers via ServiceWorkerRegistration.showNotification when permitted,
     with graceful in-app banner fallback.
   - Calm catch-up banner on Home for prayers passed within last 90 min
     that are not marked fulfilled in the Salah tracker (never a system notif).
   ========================================================================== */
import { safeSetItem } from './storage.js';
import { localIso } from './tracker.js';
import { getLocationPrefs } from './location.js';
import { getPrayerTimes } from './ummah-api.js';

export const REMINDERS_KEY = 'muwazib-reminders-v1';
export const SENT_KEY = 'muwazib-reminders-sent-v1';
export const CATCHUP_KEY = 'muwazib-reminders-catchup-v1';
export const LAST_DELIVERED_KEY = 'muwazib-reminders-last-v1';

export const FARD_PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
export const VALID_LEADS = [0, 5, 10, 15];
const CACHE_PREFIX = 'muwazib-ummah-v1:';
const SENT_RETENTION_MS = 7 * 86_400_000;
const TRIGGER_GRACE_MS = 10 * 60_000;
const CATCHUP_WINDOW_MS = 90 * 60_000;
const CHECK_INTERVAL_MS = 30_000;

export const DEFAULT_REMINDERS = Object.freeze({
  enabled: false,
  prayers: { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true },
  leadMinutes: 10,
  sunriseReminder: false,
  dailyReminder: { enabled: false, time: '20:00' },
});

const PRAYER_NAMES = {
  fajr: { en: 'Fajr', bn: 'ফজর' },
  sunrise: { en: 'Sunrise (Fajr ends)', bn: 'সূর্যোদয় (ফজর শেষ)' },
  dhuhr: { en: 'Dhuhr', bn: 'যোহর' },
  asr: { en: 'Asr', bn: 'আসর' },
  maghrib: { en: 'Maghrib', bn: 'মাগরিব' },
  isha: { en: 'Isha', bn: 'ইশা' },
};

function getStore(store) {
  if (store) return store;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function isValidHHMM(str) {
  return typeof str === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(str);
}

export function sanitizeReminderPrefs(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const prayers = {};
  for (const p of FARD_PRAYERS) {
    prayers[p] = raw.prayers && typeof raw.prayers[p] === 'boolean' ? raw.prayers[p] : true;
  }
  const leadNum = Number(raw.leadMinutes);
  const leadMinutes = VALID_LEADS.includes(leadNum) ? leadNum : 10;
  const drRaw = raw.dailyReminder && typeof raw.dailyReminder === 'object' ? raw.dailyReminder : {};
  const time = isValidHHMM(drRaw.time) ? drRaw.time : '20:00';
  return {
    enabled: !!raw.enabled,
    prayers,
    leadMinutes,
    sunriseReminder: !!raw.sunriseReminder,
    dailyReminder: { enabled: !!drRaw.enabled, time },
  };
}

export function cloneDefaults() {
  return {
    enabled: false,
    prayers: { ...DEFAULT_REMINDERS.prayers },
    leadMinutes: DEFAULT_REMINDERS.leadMinutes,
    sunriseReminder: false,
    dailyReminder: { ...DEFAULT_REMINDERS.dailyReminder },
  };
}

export function getReminderSettings(store = null) {
  const s = getStore(store);
  if (!s) return cloneDefaults();
  try {
    const raw = JSON.parse(s.getItem(REMINDERS_KEY) || 'null');
    return sanitizeReminderPrefs(raw) || cloneDefaults();
  } catch {
    return cloneDefaults();
  }
}

export function saveReminderSettings(patch, store = null) {
  const current = getReminderSettings(store);
  const merged = {
    ...current,
    ...patch,
    prayers: { ...current.prayers, ...(patch?.prayers || {}) },
    dailyReminder: { ...current.dailyReminder, ...(patch?.dailyReminder || {}) },
  };
  const clean = sanitizeReminderPrefs(merged) || cloneDefaults();
  safeSetItem(REMINDERS_KEY, JSON.stringify(clean), { critical: true, store });
  return clean;
}

export function getPermissionState() {
  try {
    if (typeof Notification === 'undefined') return 'unsupported';
    const p = Notification.permission;
    if (p === 'granted' || p === 'denied' || p === 'default') return p;
    return 'unsupported';
  } catch {
    return 'unsupported';
  }
}

export function isIosDevice() {
  try {
    if (typeof navigator === 'undefined') return false;
    return /iPad|iPhone|iPod/.test(navigator.userAgent || '') && !window.MSStream;
  } catch {
    return false;
  }
}

export function isStandaloneMode() {
  try {
    if (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches) return true;
    if (typeof navigator !== 'undefined' && navigator.standalone === true) return true;
    return false;
  } catch {
    return false;
  }
}

const r2 = (n) => Number(n).toFixed(2);

/**
 * Reads cached prayer data for a specific local YYYY-MM-DD from UmmahAPI's
 * existing localStorage cache (`pt:` first, then `ptm:`). Never invents times.
 */
export function readCachedPrayerDay(dateIso, loc = null, store = null) {
  const s = getStore(store);
  if (!s || !dateIso) return null;
  const l = loc || getLocationPrefs();
  const base = `${r2(l.lat)},${r2(l.lng)}:${l.method}:${l.madhab}`;
  try {
    const rawDay = s.getItem(`${CACHE_PREFIX}pt:${base}:${dateIso}`);
    if (rawDay) {
      const parsed = JSON.parse(rawDay);
      if (parsed?.data?.prayer_times) return parsed.data;
    }
  } catch { /* ignore */ }
  const [y, m] = dateIso.split('-').map(Number);
  try {
    const rawMonth = s.getItem(`${CACHE_PREFIX}ptm:${base}:${y}-${m}`);
    if (rawMonth) {
      const parsed = JSON.parse(rawMonth);
      const hit = Array.isArray(parsed?.data?.days)
        ? parsed.data.days.find((d) => String(d.date || '').slice(0, 10) === dateIso)
        : null;
      if (hit?.prayer_times) {
        return { ...hit, timezone: hit.timezone || parsed.data.timezone };
      }
    }
  } catch { /* ignore */ }
  return null;
}

export function hasCachedPrayerData(dateIso, loc = null, store = null) {
  return !!readCachedPrayerDay(dateIso, loc, store);
}

/**
 * Resolves a prayer's exact epoch ms. Prefers timezone-aware ISO datetime
 * (`prayer_datetimes[key]`), falling back to `dateIso` + `HH:MM` in local time.
 * Returns null if the time is missing or invalid.
 */
export function resolvePrayerTimestampMs(dayData, dateIso, key) {
  const pt = dayData?.prayer_times;
  const pdt = dayData?.prayer_datetimes;
  if (pdt?.[key]) {
    const parsed = Date.parse(pdt[key]);
    if (Number.isFinite(parsed)) return parsed;
  }
  const timeStr = pt?.[key];
  if (!timeStr || typeof timeStr !== 'string') return null;
  const m = timeStr.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const [y, mo, d] = dateIso.split('-').map(Number);
  const dt = new Date(y, mo - 1, d, Number(m[1]), Number(m[2]), 0, 0);
  const ms = dt.getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function getSentMap(store = null) {
  const s = getStore(store);
  if (!s) return {};
  try {
    const raw = JSON.parse(s.getItem(SENT_KEY) || '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

export function pruneSentMap(map, nowMs = Date.now()) {
  const out = {};
  if (!map || typeof map !== 'object') return out;
  for (const [k, v] of Object.entries(map)) {
    const ts = Number(v);
    if (Number.isFinite(ts) && nowMs - ts <= SENT_RETENTION_MS) out[k] = ts;
  }
  return out;
}

export function saveSentMap(map, nowMs = Date.now(), store = null) {
  const pruned = pruneSentMap(map, nowMs);
  safeSetItem(SENT_KEY, JSON.stringify(pruned), { critical: false, store });
  return pruned;
}

export function getLastDeliveredAt(store = null) {
  const s = getStore(store);
  if (!s) return null;
  try {
    const raw = s.getItem(LAST_DELIVERED_KEY);
    return raw && !Number.isNaN(Date.parse(raw)) ? raw : null;
  } catch {
    return null;
  }
}

export function recordDelivered(nowMs = Date.now(), store = null) {
  const iso = new Date(nowMs).toISOString();
  safeSetItem(LAST_DELIVERED_KEY, iso, { critical: false, store });
  return iso;
}

export function getCatchUpDismissed(store = null) {
  const s = getStore(store);
  if (!s) return {};
  try {
    const raw = JSON.parse(s.getItem(CATCHUP_KEY) || '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

export function dismissCatchUp(key, nowMs = Date.now(), store = null) {
  const map = pruneSentMap(getCatchUpDismissed(store), nowMs);
  map[key] = nowMs;
  safeSetItem(CATCHUP_KEY, JSON.stringify(map), { critical: false, store });
  return map;
}

export function clearInAppReminderState(store = null) {
  const s = getStore(store);
  if (!s) return;
  try {
    s.removeItem(SENT_KEY);
    s.removeItem(CATCHUP_KEY);
  } catch { /* ignore */ }
}

/**
 * Pure engine check: returns reminders due RIGHT NOW (triggerMs <= nowMs < triggerMs + 10min)
 * that have not already been sent in `sentMap`.
 */
function hasSentForDayItem(sentMap, dateIso, itemKey) {
  if (!sentMap || !dateIso || !itemKey) return false;
  const prefix = `${dateIso}|${itemKey}|`;
  return Object.keys(sentMap).some((k) => k.startsWith(prefix) && sentMap[k]);
}

export function getDueReminders({ dayData, dateIso, settings, sentMap = {}, nowMs = Date.now(), lang = 'en' }) {
  if (!settings?.enabled) return [];
  const due = [];
  const lead = VALID_LEADS.includes(Number(settings.leadMinutes)) ? Number(settings.leadMinutes) : 10;

  // 1. Fard prayers (only if real cached dayData exists)
  if (dayData?.prayer_times && dateIso) {
    for (const p of FARD_PRAYERS) {
      if (!settings.prayers?.[p]) continue;
      const prayerMs = resolvePrayerTimestampMs(dayData, dateIso, p);
      if (prayerMs === null) continue;
      const triggerMs = prayerMs - lead * 60_000;
      const key = `${dateIso}|${p}|${lead}`;
      if (hasSentForDayItem(sentMap, dateIso, p)) continue;
      if (nowMs >= triggerMs && nowMs < triggerMs + TRIGGER_GRACE_MS) {
        const label = PRAYER_NAMES[p]?.[lang === 'bn' ? 'bn' : 'en'] || p;
        const timeText = String(dayData.prayer_times[p] || '').trim();
        const title = lang === 'bn'
          ? `${label} — ${timeText}`
          : `${label} — ${timeText}`;
        const body = lead === 0
          ? (lang === 'bn' ? `${label} এর সময় হয়েছে (${timeText})।` : `${label} time has started (${timeText}).`)
          : (lang === 'bn' ? `${lead} মিনিট পর ${label} (${timeText})।` : `${label} is in ${lead} minutes (${timeText}).`);
        due.push({ key, type: 'prayer', prayer: p, title, body, tag: `muwazib-${dateIso}-${p}`, triggerMs, prayerMs });
      }
    }

    // 2. Optional "Fajr ends at sunrise" reminder
    if (settings.sunriseReminder) {
      const sunriseMs = resolvePrayerTimestampMs(dayData, dateIso, 'sunrise');
      if (sunriseMs !== null) {
        const triggerMs = sunriseMs - lead * 60_000;
        const key = `${dateIso}|sunrise|${lead}`;
        if (!hasSentForDayItem(sentMap, dateIso, 'sunrise') && nowMs >= triggerMs && nowMs < triggerMs + TRIGGER_GRACE_MS) {
          const timeText = String(dayData.prayer_times.sunrise || '').trim();
          const title = lang === 'bn' ? `ফজর শেষ — সূর্যোদয় ${timeText}` : `Fajr ends at sunrise — ${timeText}`;
          const body = lead === 0
            ? (lang === 'bn' ? `সূর্যোদয়ের সময় হয়েছে (${timeText})।` : `Sunrise time (${timeText}). Fajr time has ended.`)
            : (lang === 'bn' ? `${lead} মিনিট পর সূর্যোদয় (${timeText})।` : `Sunrise is in ${lead} minutes (${timeText}).`);
          due.push({ key, type: 'sunrise', prayer: 'sunrise', title, body, tag: `muwazib-${dateIso}-sunrise`, triggerMs, prayerMs: sunriseMs });
        }
      }
    }
  }

  // 3. Optional daily Quran / Dhikr reminder (local clock time)
  if (settings.dailyReminder?.enabled && isValidHHMM(settings.dailyReminder.time) && dateIso) {
    const [hh, mm] = settings.dailyReminder.time.split(':').map(Number);
    const [y, mo, d] = dateIso.split('-').map(Number);
    const triggerMs = new Date(y, mo - 1, d, hh, mm, 0, 0).getTime();
    const key = `${dateIso}|daily|0`;
    if (!hasSentForDayItem(sentMap, dateIso, 'daily') && nowMs >= triggerMs && nowMs < triggerMs + TRIGGER_GRACE_MS) {
      const title = lang === 'bn' ? 'কুরআন ও যিকিরের সময়' : 'Daily Quran & Dhikr reminder';
      const body = lang === 'bn'
        ? 'আজকের কুরআন তিলাওয়াত বা যিকিরের জন্য একটু সময় নিন।'
        : 'Take a quiet moment for your daily Quran reading or Dhikr.';
      due.push({ key, type: 'daily', prayer: 'daily', title, body, tag: `muwazib-${dateIso}-daily`, triggerMs, prayerMs: triggerMs });
    }
  }

  return due;
}

/**
 * Calm catch-up banner for Home:
 * Returns at most ONE prayer that passed within the last 90 minutes,
 * is NOT marked fulfilled in `records`, and has NOT been dismissed yet.
 * Never produces a system notification.
 */
export function getCatchUpReminder({ dayData, dateIso, settings, records = [], dismissedMap = {}, nowMs = Date.now() }) {
  if (!settings?.enabled || !dayData?.prayer_times || !dateIso) return null;
  const fulfilledIds = new Set(
    (Array.isArray(records) ? records : [])
      .filter((r) => r && r.date === dateIso && (r.status === 'fulfilled' || r.status === 'missed'))
      .map((r) => r.prayer)
  );
  const candidates = [];
  for (const p of FARD_PRAYERS) {
    if (!settings.prayers?.[p]) continue;
    if (fulfilledIds.has(p)) continue;
    const key = `${dateIso}|${p}`;
    if (dismissedMap[key]) continue;
    const prayerMs = resolvePrayerTimestampMs(dayData, dateIso, p);
    if (prayerMs === null) continue;
    const agoMs = nowMs - prayerMs;
    if (agoMs > 0 && agoMs <= CATCHUP_WINDOW_MS) {
      candidates.push({
        key,
        prayer: p,
        minutesAgo: Math.max(1, Math.floor(agoMs / 60_000)),
        prayerMs,
        time: String(dayData.prayer_times[p] || '').trim(),
      });
    }
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.prayerMs - a.prayerMs);
  return candidates[0];
}

async function deliverNotification(item) {
  if (getPermissionState() === 'granted' && typeof navigator !== 'undefined' && navigator.serviceWorker?.ready) {
    try {
      const reg = await navigator.serviceWorker.ready;
      if (typeof reg.showNotification === 'function') {
        await reg.showNotification(item.title, {
          body: item.body,
          tag: item.tag,
          icon: 'assets/icons/192.png',
          badge: 'assets/icons/192.png',
          data: { url: './#worship' },
        });
        return 'system';
      }
    } catch { /* fall back to in-app banner */ }
  }
  return 'banner';
}

export async function sendTestReminder(lang = 'en') {
  const isBn = lang === 'bn';
  const item = {
    title: isBn ? 'মুওয়াযিব — পরীক্ষামূলক রিমাইন্ডার' : 'MUWAZIB — Test Reminder',
    body: isBn
      ? 'আপনার ব্রাউজার রিমাইন্ডার সঠিকভাবে কাজ করছে।'
      : 'Your prayer reminders are working while MUWAZIB is open.',
    tag: 'muwazib-test-reminder',
  };
  const via = await deliverNotification(item);
  if (via === 'system') recordDelivered();
  return { ok: true, via, item };
}

const ENSURE_RETRY_MS = 5 * 60_000;
let lastEnsuredDate = null;
let lastEnsureAttemptMs = 0;
let ensureInFlight = null;

/**
 * Ensures today's and tomorrow's prayer times are cached when reminders are enabled.
 * Uses existing getPrayerTimes() cache/TTL, skips when offline, never throws.
 */
export async function ensureTodayPrayerData({ force = false } = {}) {
  if (ensureInFlight) return ensureInFlight;
  if (!force && lastEnsureAttemptMs > 0 && Date.now() - lastEnsureAttemptMs < ENSURE_RETRY_MS) {
    return { ok: false, fetched: false, reason: 'throttled' };
  }
  const run = (async () => {
    try {
      const settings = getReminderSettings();
      if (!settings.enabled) return { ok: false, fetched: false, reason: 'disabled' };
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return { ok: false, fetched: false, reason: 'offline' };
      }
      const now = new Date();
      const todayIso = localIso(now);
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const tomorrowIso = localIso(tomorrow);
      const loc = getLocationPrefs();
      let fetched = false;
      let ok = true;
      if (!readCachedPrayerDay(todayIso, loc)) {
        const res = await getPrayerTimes({ lat: loc.lat, lng: loc.lng, method: loc.method, madhab: loc.madhab, date: todayIso });
        fetched = true;
        if (!res?.ok) ok = false;
      }
      if (!readCachedPrayerDay(tomorrowIso, loc)) {
        const res2 = await getPrayerTimes({ lat: loc.lat, lng: loc.lng, method: loc.method, madhab: loc.madhab, date: tomorrowIso });
        fetched = true;
        if (!res2?.ok) ok = false;
      }
      if (ok || readCachedPrayerDay(todayIso, loc)) {
        lastEnsuredDate = todayIso;
      }
      if (ok) {
        lastEnsureAttemptMs = 0;
      } else if (fetched) {
        lastEnsureAttemptMs = Date.now();
      }
      return { ok, fetched, reason: fetched ? (ok ? 'fetched' : 'partial') : 'cached' };
    } catch {
      lastEnsureAttemptMs = Date.now();
      return { ok: false, fetched: false, reason: 'error' };
    }
  })();
  ensureInFlight = run;
  try {
    return await run;
  } finally {
    if (ensureInFlight === run) ensureInFlight = null;
  }
}

let engineTimer = null;
let engineBound = false;
let engineOpts = null;

export async function checkRemindersNow() {
  if (!engineOpts) return;
  const settings = getReminderSettings();
  if (!settings.enabled) {
    stopReminderEngine();
    return;
  }
  const nowMs = Date.now();
  const dateIso = localIso(new Date(nowMs));
  const loc = getLocationPrefs();
  if (dateIso !== lastEnsuredDate) {
    ensureTodayPrayerData().catch(() => {});
  }
  const dayData = readCachedPrayerDay(dateIso, loc);
  const lang = engineOpts.getLang ? engineOpts.getLang() : 'en';
  const sentMap = pruneSentMap(getSentMap(), nowMs);
  const due = getDueReminders({ dayData, dateIso, settings, sentMap, nowMs, lang });

  if (due.length) {
    for (const item of due) {
      const via = await deliverNotification(item);
      sentMap[item.key] = nowMs;
      recordDelivered(nowMs);
      if (via === 'banner' && typeof engineOpts.onBanner === 'function') {
        engineOpts.onBanner(item);
      }
    }
    saveSentMap(sentMap, nowMs);
  }

  if (typeof engineOpts.onCatchUp === 'function') {
    const records = engineOpts.getRecords ? engineOpts.getRecords() : [];
    const cu = getCatchUpReminder({ dayData, dateIso, settings, records, dismissedMap: getCatchUpDismissed(), nowMs });
    engineOpts.onCatchUp(cu);
  }
}

export function stopReminderEngine() {
  if (engineTimer) {
    clearInterval(engineTimer);
    engineTimer = null;
  }
}

export function startReminderEngine(opts = {}) {
  engineOpts = opts;
  const settings = getReminderSettings();
  if (!settings.enabled) {
    stopReminderEngine();
    return;
  }
  if (!engineBound && typeof document !== 'undefined' && typeof addEventListener === 'function') {
    engineBound = true;
    document.addEventListener('visibilitychange', () => { if (!document.hidden) checkRemindersNow(); });
    addEventListener('focus', () => checkRemindersNow());
    addEventListener('online', () => checkRemindersNow());
  }
  if (!engineTimer) {
    engineTimer = setInterval(() => checkRemindersNow(), CHECK_INTERVAL_MS);
  }
  ensureTodayPrayerData().then(() => checkRemindersNow());
}
