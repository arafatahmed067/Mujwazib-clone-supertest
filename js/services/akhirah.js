/* ==========================================================================
   MUWAZIB 0.25.0 — "30 Minutes for the Akhirah" (Personal Daily Practice)
   Pure derivation service over existing trackers. Stores ONLY user settings.
   - Part 1 (ayahs): from hifz permanent counted ledger (countedByDayMap)
   - Part 2 (hadith): from knowledge first-read count (dailyCount)
   - Part 3 (dhikr): from ALL tasbih repetitions on that day (tasbihTotalOnDay)
   0.25.0 changes:
   - Automatic total Tasbih counting (no dhikr picker; legacy dhikrId ignored)
   - No upper target caps (min 1, sanity guard 100000, defaults 2 / 2 / 33)
   - Fixed 7-day weekly target from dailyFrom onward (legacy weeklyTarget kept read-only for weeks ending before dailyFrom)
   - dailyFrom migration on load (saved once) + same-week extra-day make-ups (2x every included part, max 60, one-tap undo)
   - Calm daily streak & best streak (incomplete today never breaks yesterday)
   Zero suggestions, zero recommendations, zero auto-completion, zero timers.
   All dates are local YYYY-MM-DD via tracker.js (local calendar dates only).
   ========================================================================== */
import { localIso, addDays, toDate } from './tracker.js';
import { safeSetItem } from './storage.js';
import { countedByDayMap } from './hifz.js';
import { dailyCount, nextUnread } from './hadith-progress.js';
import { tasbihTotalOnDay } from './tasbih.js';

export const AKHIRAH_KEY = 'muwazib-akhirah-v1';
export const WEEK_START = 6; // 6 = Saturday (week runs Saturday through Friday)
export const HISTORY_WEEKS = 12;
export const MAX_MAKEUPS = 60;

export const LIMITS = Object.freeze({
  ayahMin: 1,
  hadithMin: 1,
  dhikrMin: 1,
  sanityMax: 100000,
  weeklyTarget: 7,
  legacyWeeklyMin: 3,
  legacyWeeklyMax: 7,
});

const isDate = (s) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s);
const sanitizeTarget = (v, fallback) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  const r = Math.round(n);
  if (r < 1) return 1;
  if (r > LIMITS.sanityMax) return LIMITS.sanityMax;
  return r;
};
const clampLegacyWeekly = (v, fallback = 5) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(LIMITS.legacyWeeklyMin, Math.min(LIMITS.legacyWeeklyMax, Math.round(n)));
};

function getStore(store) {
  if (store) return store;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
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

function sanitizeMakeups(rawMakeups, dailyFrom) {
  if (!rawMakeups || typeof rawMakeups !== 'object' || Array.isArray(rawMakeups)) return {};
  const entries = [];
  const seenExtra = new Set();
  for (const [covered, extra] of Object.entries(rawMakeups)) {
    if (!isDate(covered) || !isDate(extra)) continue;
    if (covered >= extra) continue;
    if (weekStartFor(covered) !== weekStartFor(extra)) continue;
    if (dailyFrom && (covered < dailyFrom || extra < dailyFrom)) continue;
    if (seenExtra.has(extra)) continue;
    seenExtra.add(extra);
    entries.push([covered, extra]);
  }
  entries.sort((a, b) => (a[1] < b[1] ? 1 : a[1] > b[1] ? -1 : (a[0] < b[0] ? 1 : -1)));
  const trimmed = entries.slice(0, MAX_MAKEUPS);
  const out = {};
  for (const [covered, extra] of trimmed) {
    out[covered] = extra;
  }
  return out;
}

export function defaultAkhirah(today = localIso()) {
  const start = isDate(today) ? today : localIso();
  return {
    v: 1,
    startedOn: start,
    dailyFrom: start,
    targets: {
      ayahs: 2,
      hadith: 2,
      dhikr: 33,
    },
    makeups: {},
  };
}

/**
 * Validates every setting field. Accepts legacy `dhikrId` (ignored) and `weeklyTarget`
 * (retained only for read-only evaluation of weeks ending before `dailyFrom`).
 * Never throws.
 */
export function sanitizeAkhirah(raw) {
  try {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (raw.v !== undefined && raw.v !== 1) return null;
    const startedOn = isDate(raw.startedOn) ? raw.startedOn : null;
    if (!startedOn) return null;
    const dailyFrom = isDate(raw.dailyFrom) ? raw.dailyFrom : null;
    const rt = raw.targets && typeof raw.targets === 'object' && !Array.isArray(raw.targets) ? raw.targets : {};
    const out = {
      v: 1,
      startedOn,
      dailyFrom,
      targets: {
        ayahs: sanitizeTarget(rt.ayahs, 2),
        hadith: sanitizeTarget(rt.hadith, 2),
        dhikr: sanitizeTarget(rt.dhikr, 33),
      },
      makeups: sanitizeMakeups(raw.makeups, dailyFrom),
    };
    if (raw.weeklyTarget !== undefined && Number.isFinite(Number(raw.weeklyTarget))) {
      out.weeklyTarget = clampLegacyWeekly(raw.weeklyTarget, 5);
    }
    return out;
  } catch {
    return null;
  }
}

/**
 * Loads user settings from localStorage. Returns null if the user has not set up yet.
 * Legacy migration: if `dailyFrom` is missing, sets `dailyFrom = today` and saves once.
 */
export function loadAkhirah(store = null, today = localIso()) {
  const s = getStore(store);
  if (!s) return null;
  try {
    const rawStr = s.getItem(AKHIRAH_KEY);
    if (!rawStr) return null;
    const parsed = JSON.parse(rawStr);
    const clean = sanitizeAkhirah(parsed);
    if (!clean) return null;
    if (!clean.dailyFrom) {
      clean.dailyFrom = isDate(today) ? today : localIso();
      clean.makeups = sanitizeMakeups(parsed?.makeups, clean.dailyFrom);
      safeSetItem(AKHIRAH_KEY, JSON.stringify(clean), { critical: true, store: s });
    }
    return clean;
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
 * Dhikr counts ALL repetitions across every dhikr via tasbihTotalOnDay.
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

  const dhikrCount = tasbihTotalOnDay(sources.tasbih, d);
  const dhikrTarget = safe.targets.dhikr;
  const dhikrPart = {
    count: dhikrCount,
    target: dhikrTarget,
    included: true,
    done: dhikrCount >= dhikrTarget,
  };

  const parts = [ayahsPart, hadithPart, dhikrPart];
  const includedPartsList = parts.filter((p) => p.included);
  const includedParts = includedPartsList.length;
  const completedParts = includedPartsList.filter((p) => p.done).length;
  const complete = includedParts > 0 && completedParts === includedParts;
  const isExtraDay = includedParts > 0 && includedPartsList.every((p) => p.count >= 2 * p.target);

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
    isExtraDay,
  };
}

function buildValidMakeups(safe, sources, safeToday, hMap) {
  const coveredToExtra = new Map();
  const usedExtraDays = new Set();
  if (!safe.makeups || !safe.dailyFrom) return { coveredToExtra, usedExtraDays };

  for (const [covered, extra] of Object.entries(safe.makeups)) {
    if (!isDate(covered) || !isDate(extra)) continue;
    if (covered >= extra) continue;
    if (covered > safeToday || extra > safeToday) continue;
    if (covered < safe.dailyFrom || extra < safe.dailyFrom) continue;
    if (weekStartFor(covered) !== weekStartFor(extra)) continue;
    if (usedExtraDays.has(extra)) continue;

    const covEv = evaluateDay(safe, sources, covered, hMap);
    const extEv = evaluateDay(safe, sources, extra, hMap);
    if (!covEv || covEv.complete) continue;
    if (!extEv || !extEv.isExtraDay) continue;

    coveredToExtra.set(covered, extra);
    usedExtraDays.add(extra);
  }
  return { coveredToExtra, usedExtraDays };
}

/**
 * Evaluates a single Saturday-to-Friday week.
 * - Weeks ending before `settings.startedOn` are marked `ignored` (never missed).
 * - Weeks ending before `settings.dailyFrom` (or when `dailyFrom` is unset) use legacy `weeklyTarget`.
 * - Weeks ending on/after `settings.dailyFrom` use the fixed 7-day weekly target.
 * - The week containing `dailyFrom` (or `startedOn` if legacy) is `starting` when incomplete.
 */
export function evaluateWeek(settings, sources = {}, startDay, today = localIso(), ayahMap = null, makeupInfo = null) {
  const safe = sanitizeAkhirah(settings);
  if (!safe) return null;
  const safeToday = isDate(today) ? today : localIso();
  const sDay = isDate(startDay) ? startDay : weekStartFor(safeToday);
  const daysList = weekDays(sDay);
  const endDay = daysList[6];
  const hMap = ayahMap || countedByDayMap(sources.hifz);
  const mInfo = makeupInfo || buildValidMakeups(safe, sources, safeToday, hMap);

  const isLegacyWeek = !safe.dailyFrom || endDay < safe.dailyFrom;
  const weekTarget = isLegacyWeek ? (safe.weeklyTarget ?? 5) : LIMITS.weeklyTarget;
  const beforeStart = endDay < safe.startedOn;
  const anchorStart = safe.dailyFrom && !isLegacyWeek ? safe.dailyFrom : safe.startedOn;
  const isStartingWeek = !beforeStart && sDay <= anchorStart && endDay >= anchorStart;
  const current = safeToday >= sDay && safeToday <= endDay;

  let daysDone = 0;
  const days = daysList.map((d) => {
    const dayBeforeStart = d < safe.startedOn;
    const future = d > safeToday;
    const ev = dayBeforeStart || future ? null : evaluateDay(safe, sources, d, hMap);
    const naturalComplete = !!ev?.complete;
    const madeUpBy = !naturalComplete && !dayBeforeStart && !future ? (mInfo.coveredToExtra.get(d) || null) : null;
    const madeUp = !!madeUpBy;
    const complete = naturalComplete || madeUp;
    const isExtraDay = !!ev?.isExtraDay;
    const extraUsed = isExtraDay && mInfo.usedExtraDays.has(d);
    if (complete) daysDone++;
    return {
      day: d,
      beforeStart: dayBeforeStart,
      future,
      isToday: d === safeToday,
      complete,
      naturalComplete,
      madeUp,
      madeUpBy,
      isExtraDay,
      extraUsed,
      completedParts: ev?.completedParts ?? 0,
      includedParts: ev?.includedParts ?? (resolveNoUnreadHadith(sources.knowledge, sources.hadithIds, sources.allHadithRead, d) ? 2 : 3),
    };
  });

  const successful = !beforeStart && daysDone >= weekTarget;
  const status = beforeStart ? 'ignored' : successful ? 'successful' : isStartingWeek ? 'starting' : current ? 'in_progress' : 'open';

  return {
    startDay: sDay,
    endDay,
    target: weekTarget,
    isLegacyWeek,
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
 * Returns valid open earlier days and unused extra days in the current Sat-Fri week
 * after `dailyFrom`, so the UI can offer a calm optional make-up action.
 */
export function availableMakeups(settings, sources = {}, today = localIso(), ayahMap = null) {
  const safe = sanitizeAkhirah(settings);
  if (!safe || !safe.dailyFrom) return { openDays: [], extraDays: [], activePairs: [] };
  const safeToday = isDate(today) ? today : localIso();
  const hMap = ayahMap || countedByDayMap(sources.hifz);
  const mInfo = buildValidMakeups(safe, sources, safeToday, hMap);
  const curStart = weekStartFor(safeToday);
  const daysList = weekDays(curStart);

  const openDays = [];
  const extraDays = [];
  const activePairs = [];

  for (const d of daysList) {
    if (d < safe.dailyFrom || d > safeToday) continue;
    const ev = evaluateDay(safe, sources, d, hMap);
    if (!ev) continue;
    if (mInfo.coveredToExtra.has(d)) {
      activePairs.push({ coveredDay: d, extraDay: mInfo.coveredToExtra.get(d) });
      continue;
    }
    if (!ev.complete && d < safeToday) {
      openDays.push(d);
    }
    if (ev.isExtraDay && !mInfo.usedExtraDays.has(d)) {
      extraDays.push(d);
    }
  }

  return { openDays, extraDays, activePairs };
}

/**
 * Assigns an extra day to cover an earlier open day in the same Sat-Fri week after dailyFrom.
 * Returns a new sanitized settings object without mutating the input.
 */
export function applyMakeup(settings, coveredDay, extraDay, sources = null, today = localIso()) {
  const safe = sanitizeAkhirah(settings);
  if (!safe || !safe.dailyFrom) return safe;
  const safeToday = isDate(today) ? today : localIso();
  if (!isDate(coveredDay) || !isDate(extraDay)) return safe;
  if (coveredDay >= extraDay) return safe;
  if (coveredDay > safeToday || extraDay > safeToday) return safe;
  if (coveredDay < safe.dailyFrom || extraDay < safe.dailyFrom) return safe;
  if (weekStartFor(coveredDay) !== weekStartFor(extraDay)) return safe;
  if (Object.values(safe.makeups).includes(extraDay)) return safe;

  if (sources) {
    const hMap = countedByDayMap(sources.hifz);
    const covEv = evaluateDay(safe, sources, coveredDay, hMap);
    const extEv = evaluateDay(safe, sources, extraDay, hMap);
    if (!covEv || covEv.complete || !extEv || !extEv.isExtraDay) return safe;
  }

  return sanitizeAkhirah({
    ...safe,
    makeups: { ...safe.makeups, [coveredDay]: extraDay },
  });
}

/**
 * Removes a makeup assignment for `coveredDay`. One-tap undo helper.
 */
export function undoMakeup(settings, coveredDay) {
  const safe = sanitizeAkhirah(settings);
  if (!safe) return safe;
  const nextMakeups = { ...safe.makeups };
  delete nextMakeups[coveredDay];
  return sanitizeAkhirah({
    ...safe,
    makeups: nextMakeups,
  });
}

function computeDailyStreaks(safe, sources, safeToday, hMap, mInfo) {
  const startDay = safe.dailyFrom || safe.startedOn;
  if (!isDate(startDay) || startDay > safeToday) {
    return { currentStreak: 0, bestStreak: 0 };
  }

  // Compute day-by-day completion from startDay through safeToday (capped for safety at 3650 days)
  const dayComplete = (d) => {
    const ev = evaluateDay(safe, sources, d, hMap);
    return !!(ev?.complete || mInfo.coveredToExtra.has(d));
  };

  let bestStreak = 0;
  let running = 0;
  let cursor = startDay;
  let guard = 0;
  while (cursor <= safeToday && guard < 3650) {
    if (dayComplete(cursor)) {
      running++;
      if (running > bestStreak) bestStreak = running;
    } else if (cursor < safeToday) {
      running = 0;
    }
    cursor = addDays(cursor, 1);
    guard++;
  }

  // Current streak: if today is complete, count back including today;
  // otherwise today is in progress, so count back from yesterday without breaking it.
  const todayDone = dayComplete(safeToday);
  let check = todayDone ? safeToday : addDays(safeToday, -1);
  let currentStreak = 0;
  guard = 0;
  while (check >= startDay && guard < 3650) {
    if (dayComplete(check)) {
      currentStreak++;
      check = addDays(check, -1);
      guard++;
    } else {
      break;
    }
  }

  return { currentStreak, bestStreak };
}

/**
 * Computes Today, This Week, last 12 weeks, total successful weeks, best run,
 * current run, daily currentStreak / bestStreak, and current-week makeup availability.
 */
export function evaluateSummary(settings, sources = {}, today = localIso(), historyCount = HISTORY_WEEKS) {
  const safe = sanitizeAkhirah(settings);
  if (!safe) return null;
  const safeToday = isDate(today) ? today : localIso();
  const hMap = countedByDayMap(sources.hifz);
  const mInfo = buildValidMakeups(safe, sources, safeToday, hMap);

  const todayStatus = evaluateDay(safe, sources, safeToday, hMap);
  const todayMadeUp = mInfo.coveredToExtra.has(safeToday);
  const curWeekStart = weekStartFor(safeToday);
  const startWeekStart = weekStartFor(safe.startedOn);

  // Scan all weeks from startWeekStart through curWeekStart for lifetime totals & best run
  const allWeeks = [];
  if (startWeekStart <= curWeekStart) {
    let cursor = startWeekStart;
    let guard = 0;
    while (cursor <= curWeekStart && guard < 1040) {
      allWeeks.push(evaluateWeek(safe, sources, cursor, safeToday, hMap, mInfo));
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
    weeks.push(evaluateWeek(safe, sources, addDays(curWeekStart, -7 * i), safeToday, hMap, mInfo));
  }

  const thisWeek = weeks[weeks.length - 1];
  const { currentStreak, bestStreak } = computeDailyStreaks(safe, sources, safeToday, hMap, mInfo);
  const makeups = availableMakeups(safe, sources, safeToday, hMap);

  return {
    today: { ...todayStatus, madeUp: todayMadeUp },
    thisWeek,
    weeks,
    totalSuccessfulWeeks,
    bestRun,
    currentRun,
    currentStreak,
    bestStreak,
    makeups,
  };
}
