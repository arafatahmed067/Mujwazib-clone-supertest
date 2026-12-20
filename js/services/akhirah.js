/* ==========================================================================
   MUWAZIB 0.23.0 — "30 Minutes for the Akhirah" (Personal Daily/Weekly Task)
   Pure derivation service over existing trackers. Stores ONLY user settings.
   - Part 1 (ayahs): from hifz permanent counted ledger (countedByDayMap)
   - Part 2 (hadith): from knowledge first-read count (dailyCount)
   - Part 3 (dhikr): from tasbih chosen dhikr only (dhikrCountOnDay)
   Zero suggestions, zero recommendations, zero auto-completion, zero timers.
   All dates are local YYYY-MM-DD via tracker.js (local calendar dates only).
   ========================================================================== */
import { localIso, addDays, toDate } from './tracker.js';
import { safeSetItem } from './storage.js';
import { countedByDayMap } from './hifz.js';
import { dailyCount, nextUnread } from './hadith-progress.js';
import { dhikrCountOnDay } from './tasbih.js';

export const AKHIRAH_KEY = 'muwazib-akhirah-v1';
export const WEEK_START = 6; // 6 = Saturday (week runs Saturday through Friday)
export const HISTORY_WEEKS = 12;

export const LIMITS = Object.freeze({
  weeklyMin: 3,
  weeklyMax: 7,
  ayahMin: 1,
  ayahMax: 10,
  hadithMin: 1,
  hadithMax: 10,
  dhikrMin: 1,
  dhikrMax: 1000,
});

const isDate = (s) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s);
const isId = (s) => typeof s === 'string' && /^[\w-]+$/.test(s) && s.length <= 80;
const clampInt = (v, min, max, fallback) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
};

function getStore(store) {
  if (store) return store;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function defaultAkhirah(today = localIso()) {
  const start = isDate(today) ? today : localIso();
  return {
    v: 1,
    startedOn: start,
    dhikrId: 'subhan',
    weeklyTarget: 5,
    targets: {
      ayahs: 2,
      hadith: 2,
      dhikr: 33,
    },
  };
}

/**
 * Validates and bounds every setting field. Returns null if root is invalid.
 * Never throws.
 */
export function sanitizeAkhirah(raw) {
  try {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (raw.v !== undefined && raw.v !== 1) return null;
    const startedOn = isDate(raw.startedOn) ? raw.startedOn : null;
    if (!startedOn) return null;
    const dhikrId = isId(raw.dhikrId) ? raw.dhikrId : 'subhan';
    const weeklyTarget = clampInt(raw.weeklyTarget, LIMITS.weeklyMin, LIMITS.weeklyMax, 5);
    const rt = raw.targets && typeof raw.targets === 'object' && !Array.isArray(raw.targets) ? raw.targets : {};
    return {
      v: 1,
      startedOn,
      dhikrId,
      weeklyTarget,
      targets: {
        ayahs: clampInt(rt.ayahs, LIMITS.ayahMin, LIMITS.ayahMax, 2),
        hadith: clampInt(rt.hadith, LIMITS.hadithMin, LIMITS.hadithMax, 2),
        dhikr: clampInt(rt.dhikr, LIMITS.dhikrMin, LIMITS.dhikrMax, 33),
      },
    };
  } catch {
    return null;
  }
}

/**
 * Loads user settings from localStorage. Returns null if the user has not set up yet.
 */
export function loadAkhirah(store = null) {
  const s = getStore(store);
  if (!s) return null;
  try {
    const raw = s.getItem(AKHIRAH_KEY);
    if (!raw) return null;
    return sanitizeAkhirah(JSON.parse(raw));
  } catch {
    return null;
  }
}

/**
 * Saves validated user settings via safeSetItem. Returns { ok, data }.
 */
export function saveAkhirah(data, store = null) {
  const clean = sanitizeAkhirah(data);
  if (!clean) return { ok: false, data: null };
  const ok = safeSetItem(AKHIRAH_KEY, JSON.stringify(clean), { critical: true, store });
  return { ok, data: clean };
}

/**
 * Local YYYY-MM-DD start of the week containing `day`, using WEEK_START (Saturday=6).
 */
export function weekStartFor(day, weekStart = WEEK_START) {
  const safeDay = isDate(day) ? day : localIso();
  const dow = toDate(safeDay).getDay();
  const offset = (dow - weekStart + 7) % 7;
  return addDays(safeDay, -offset);
}

/**
 * Returns the 7 local YYYY-MM-DD strings starting from `startDay`.
 */
export function weekDays(startDay) {
  const safeStart = isDate(startDay) ? startDay : weekStartFor(localIso());
  return Array.from({ length: 7 }, (_, i) => addDays(safeStart, i));
}

/**
 * 0.23.1 Fix 2: Date-stable cutoff day when every Hadith in hadithIds has been read.
 * Derives the latest YYYY-MM-DD value in knowledge.hadithCounted (never retroactively flips earlier days).
 */
export function lastHadithReadDay(knowledge, hadithIds) {
  if (!Array.isArray(hadithIds) || hadithIds.length === 0) return null;
  if (nextUnread(knowledge, hadithIds) !== null) return null;
  const counted = knowledge?.hadithCounted;
  let latest = null;
  if (counted && typeof counted === 'object') {
    for (const d of Object.values(counted)) {
      if (isDate(d) && (!latest || d > latest)) latest = d;
    }
  }
  if (latest) return latest;
  const read = knowledge?.hadithRead;
  if (read && typeof read === 'object') {
    for (const d of Object.values(read)) {
      if (isDate(d) && (!latest || d > latest)) latest = d;
    }
  }
  return latest;
}

function resolveNoUnreadHadith(knowledge, hadithIds, explicitFlag, day) {
  if (explicitFlag === true) return true;
  const cutoff = lastHadithReadDay(knowledge, hadithIds);
  if (!cutoff) return false;
  return isDate(day) && day > cutoff;
}

/**
 * Evaluates a single local day strictly from the three existing trackers.
 * Note: `ayahMap` can be precomputed for speed when scanning many weeks.
 */
export function evaluateDay(settings, sources = {}, day = localIso(), ayahMap = null) {
  const safe = sanitizeAkhirah(settings);
  if (!safe) return null;
  const d = isDate(day) ? day : localIso();
  const hMap = ayahMap || countedByDayMap(sources.hifz);

  const ayahsCount = hMap.get(d) ?? 0;
  const ayahsTarget = safe.targets.ayahs;
  const ayahsPart = {
    count: ayahsCount,
    target: ayahsTarget,
    included: true,
    done: ayahsCount >= ayahsTarget,
  };

  const hadithCount = dailyCount(sources.knowledge, d);
  const hadithTarget = safe.targets.hadith;
  const nothingLeft = resolveNoUnreadHadith(sources.knowledge, sources.hadithIds, sources.allHadithRead, d);
  const hadithPart = {
    count: hadithCount,
    target: hadithTarget,
    nothingLeft,
    included: !nothingLeft,
    done: !nothingLeft && hadithCount >= hadithTarget,
  };

  const dhikrCount = dhikrCountOnDay(sources.tasbih, safe.dhikrId, d);
  const dhikrTarget = safe.targets.dhikr;
  const dhikrPart = {
    count: dhikrCount,
    target: dhikrTarget,
    included: true,
    done: dhikrCount >= dhikrTarget,
  };

  const parts = [ayahsPart, hadithPart, dhikrPart];
  const includedParts = parts.filter((p) => p.included).length;
  const completedParts = parts.filter((p) => p.included && p.done).length;
  const complete = includedParts > 0 && completedParts === includedParts;

  return {
    day: d,
    parts: {
      ayahs: ayahsPart,
      hadith: hadithPart,
      dhikr: dhikrPart,
    },
    includedParts,
    completedParts,
    complete,
  };
}

/**
 * Evaluates a single Saturday-to-Friday week.
 * Weeks ending before `settings.startedOn` are marked `ignored` (never missed).
 * The current week is `in_progress` until completed (never `failed`).
 */
export function evaluateWeek(settings, sources = {}, startDay, today = localIso(), ayahMap = null) {
  const safe = sanitizeAkhirah(settings);
  if (!safe) return null;
  const safeToday = isDate(today) ? today : localIso();
  const sDay = isDate(startDay) ? startDay : weekStartFor(safeToday);
  const daysList = weekDays(sDay);
  const endDay = daysList[6];
  const hMap = ayahMap || countedByDayMap(sources.hifz);

  const beforeStart = endDay < safe.startedOn;
  const isStartingWeek = !beforeStart && sDay <= safe.startedOn && endDay >= safe.startedOn;
  const current = safeToday >= sDay && safeToday <= endDay;

  let daysDone = 0;
  const days = daysList.map((d) => {
    const dayBeforeStart = d < safe.startedOn;
    const future = d > safeToday;
    const ev = dayBeforeStart || future ? null : evaluateDay(safe, sources, d, hMap);
    const complete = !!ev?.complete;
    if (complete) daysDone++;
    return {
      day: d,
      beforeStart: dayBeforeStart,
      future,
      isToday: d === safeToday,
      complete,
      completedParts: ev?.completedParts ?? 0,
      includedParts: ev?.includedParts ?? (resolveNoUnreadHadith(sources.knowledge, sources.hadithIds, sources.allHadithRead, d) ? 2 : 3),
    };
  });

  const successful = !beforeStart && daysDone >= safe.weeklyTarget;
  const status = beforeStart ? 'ignored' : successful ? 'successful' : isStartingWeek ? 'starting' : current ? 'in_progress' : 'open';

  return {
    startDay: sDay,
    endDay,
    target: safe.weeklyTarget,
    daysDone,
    days,
    beforeStart,
    isStartingWeek,
    current,
    successful,
    status,
  };
}

/**
 * Computes Today, This Week, last 12 weeks, total successful weeks, best run,
 * and current run (shown in UI only when > 0).
 */
export function evaluateSummary(settings, sources = {}, today = localIso(), historyCount = HISTORY_WEEKS) {
  const safe = sanitizeAkhirah(settings);
  if (!safe) return null;
  const safeToday = isDate(today) ? today : localIso();
  const hMap = countedByDayMap(sources.hifz);

  const todayStatus = evaluateDay(safe, sources, safeToday, hMap);
  const curWeekStart = weekStartFor(safeToday);
  const startWeekStart = weekStartFor(safe.startedOn);

  // Scan all weeks from startWeekStart through curWeekStart for lifetime totals & best run
  const allWeeks = [];
  if (startWeekStart <= curWeekStart) {
    let cursor = startWeekStart;
    let guard = 0;
    while (cursor <= curWeekStart && guard < 1040) {
      allWeeks.push(evaluateWeek(safe, sources, cursor, safeToday, hMap));
      cursor = addDays(cursor, 7);
      guard++;
    }
  }

  let totalSuccessfulWeeks = 0;
  let bestRun = 0;
  let run = 0;
  for (const w of allWeeks) {
    if (w.beforeStart) continue;
    if (w.successful) {
      totalSuccessfulWeeks++;
      run++;
      if (run > bestRun) bestRun = run;
    } else if (w.isStartingWeek || w.current) {
      // 0.23.1 Fix 3: starting/current weeks are excluded unless actually successful
      continue;
    } else {
      run = 0;
    }
  }

  // Current calm run: includes current/starting week if successful; skips them otherwise
  let currentRun = 0;
  for (let i = allWeeks.length - 1; i >= 0; i--) {
    const w = allWeeks[i];
    if (w.beforeStart) break;
    if ((w.current || w.isStartingWeek) && !w.successful) continue;
    if (w.successful) currentRun++;
    else break;
  }

  // Last `historyCount` weeks (oldest first, ending with current week)
  const n = Math.max(1, Math.min(52, Number(historyCount) || HISTORY_WEEKS));
  const weeks = [];
  for (let i = n - 1; i >= 0; i--) {
    weeks.push(evaluateWeek(safe, sources, addDays(curWeekStart, -7 * i), safeToday, hMap));
  }

  const thisWeek = weeks[weeks.length - 1];
  return {
    today: todayStatus,
    thisWeek,
    weeks,
    totalSuccessfulWeeks,
    bestRun,
    currentRun,
  };
}
