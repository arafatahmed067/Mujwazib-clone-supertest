/* ==========================================================================
   MUWAZIB 0.22.0 — Quran Memorization (Hifz) Pure Service
   - User-chosen ayahs ONLY; self-confirmed ONLY.
   - NO suggestion, recommendation, pre-selection, or auto-status logic.
   - Pure calendar-day arithmetic via localIso() / addDays() from tracker.js.
   - All data stays on-device in localStorage key `muwazib-hifz-v1`.
   - Zero IndexedDB schema change; zero network calls.
   ========================================================================== */
import { SURAHS, surah } from '../quran/surahs.js';
import { localIso, addDays, isDate } from './tracker.js';
import { safeSetItem } from './storage.js';

export const HIFZ_KEY = 'muwazib-hifz-v1';
export const INTERVALS = Object.freeze([1, 3, 7, 14, 30]);
export const MAX_ITEMS = 6236;
export const MAX_REVIEWS = 60;
export const MAX_RANGE = 50;
export const DUE_PAGE_SIZE = 10;

const MAX_STAGE = 5;

export function ayahKey(surahNum, ayahNum) {
  return `${Number(surahNum)}:${Number(ayahNum)}`;
}

export function isValidAyah(surahNum, ayahNum) {
  const s = Number(surahNum);
  const a = Number(ayahNum);
  if (!Number.isInteger(s) || !Number.isInteger(a)) return false;
  if (s < 1 || s > 114) return false;
  const meta = surah(s);
  return !!meta && a >= 1 && a <= meta.ayahs;
}

export function defaultHifz() {
  return { v: 1, testMode: false, items: {}, counted: {} };
}

function getStore(store) {
  if (store) return store;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function cloneItems(items) {
  const out = {};
  if (!items || typeof items !== 'object') return out;
  for (const [k, v] of Object.entries(items)) {
    out[k] = {
      ...v,
      reviews: Array.isArray(v.reviews) ? v.reviews.map((r) => ({ ...r })) : [],
    };
  }
  return out;
}

function cloneState(data) {
  const safe = sanitizeHifz(data) || defaultHifz();
  return { v: 1, testMode: !!safe.testMode, items: cloneItems(safe.items), counted: { ...safe.counted } };
}

function sanitizeReview(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  if (!isDate(r.day)) return null;
  if (typeof r.recalled !== 'boolean') return null;
  return { day: r.day, recalled: r.recalled };
}

function sanitizeItem(key, raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const s = Number(raw.surah);
  const a = Number(raw.ayah);
  if (!isValidAyah(s, a)) return null;
  const canonicalKey = ayahKey(s, a);
  if (key !== canonicalKey) return null;
  const status = raw.status === 'memorized' ? 'memorized' : raw.status === 'learning' ? 'learning' : null;
  if (!status) return null;
  const addedOn = isDate(raw.addedOn) ? raw.addedOn : null;
  if (!addedOn) return null;
  const memorizedOn = raw.memorizedOn === null || raw.memorizedOn === undefined
    ? null
    : (isDate(raw.memorizedOn) ? raw.memorizedOn : null);
  const countedOn = raw.countedOn === null || raw.countedOn === undefined
    ? null
    : (isDate(raw.countedOn) ? raw.countedOn : null);
  const stageNum = Number(raw.stage);
  const stage = Number.isInteger(stageNum) && stageNum >= 0 && stageNum <= MAX_STAGE ? stageNum : 0;
  const nextDue = raw.nextDue === null || raw.nextDue === undefined
    ? null
    : (isDate(raw.nextDue) ? raw.nextDue : null);
  const snoozedUntil = raw.snoozedUntil === null || raw.snoozedUntil === undefined
    ? null
    : (isDate(raw.snoozedUntil) ? raw.snoozedUntil : null);
  const reviews = Array.isArray(raw.reviews)
    ? raw.reviews.map(sanitizeReview).filter(Boolean).slice(-MAX_REVIEWS)
    : [];
  return {
    key: canonicalKey,
    value: {
      surah: s,
      ayah: a,
      status,
      addedOn,
      memorizedOn,
      countedOn,
      stage,
      nextDue,
      snoozedUntil,
      reviews,
    },
  };
}

/**
 * Validates and sanitizes a raw hifz object.
 * Drops invalid entries, clamps counts, enforces real Quran surah/ayah bounds.
 * Returns null if the root object is invalid. Never throws.
 */
export function sanitizeHifz(raw) {
  try {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (raw.v !== undefined && raw.v !== 1) return null;
    const rawItems = raw.items;
    if (!rawItems || typeof rawItems !== 'object' || Array.isArray(rawItems)) return null;
    const items = {};
    let count = 0;
    for (const [k, v] of Object.entries(rawItems)) {
      if (count >= MAX_ITEMS) break;
      const clean = sanitizeItem(k, v);
      if (clean && !(clean.key in items)) {
        items[clean.key] = clean.value;
        count++;
      }
    }
    // 0.22.1 Fix 1: permanent first-time memorization ledger (never deleted on remove/undo/reset)
    const counted = {};
    let countedCount = 0;
    if (raw.counted && typeof raw.counted === 'object' && !Array.isArray(raw.counted)) {
      for (const [k, d] of Object.entries(raw.counted)) {
        if (countedCount >= MAX_ITEMS) break;
        const m = /^(\d{1,3}):(\d{1,3})$/.exec(k);
        if (!m || !isDate(d)) continue;
        const sn = Number(m[1]);
        const an = Number(m[2]);
        if (!isValidAyah(sn, an)) continue;
        const ck = ayahKey(sn, an);
        if (!(ck in counted)) {
          counted[ck] = d;
          countedCount++;
        }
      }
    }
    // Backfill ledger from 0.22.0 items that already have countedOn but no ledger entry
    for (const [k, item] of Object.entries(items)) {
      if (countedCount >= MAX_ITEMS) break;
      if (item.countedOn && isDate(item.countedOn) && !(k in counted)) {
        counted[k] = item.countedOn;
        countedCount++;
      }
    }
    return {
      v: 1,
      testMode: !!raw.testMode,
      items,
      counted,
    };
  } catch {
    return null;
  }
}

export function loadHifz(store = null) {
  const s = getStore(store);
  if (!s) return defaultHifz();
  try {
    const raw = s.getItem(HIFZ_KEY);
    if (!raw) return defaultHifz();
    const parsed = JSON.parse(raw);
    return sanitizeHifz(parsed) || defaultHifz();
  } catch {
    return defaultHifz();
  }
}

export function saveHifz(data, store = null) {
  const clean = sanitizeHifz(data) || defaultHifz();
  safeSetItem(HIFZ_KEY, JSON.stringify(clean), { critical: true, store });
  return clean;
}

/**
 * Adds a single user-chosen ayah as "learning". Idempotent if already tracked.
 */
export function add(data, surahNum, ayahNum, today = localIso()) {
  const next = cloneState(data);
  if (!isValidAyah(surahNum, ayahNum)) return { data: next, added: false, error: 'invalid_ayah' };
  const day = isDate(today) ? today : localIso();
  const k = ayahKey(surahNum, ayahNum);
  if (next.items[k]) return { data: next, added: false, error: null };
  if (Object.keys(next.items).length >= MAX_ITEMS) return { data: next, added: false, error: 'limit_reached' };
  next.items[k] = {
    surah: Number(surahNum),
    ayah: Number(ayahNum),
    status: 'learning',
    addedOn: day,
    memorizedOn: null,
    countedOn: null,
    stage: 0,
    nextDue: null,
    snoozedUntil: null,
    reviews: [],
  };
  return { data: next, added: true, error: null };
}

/**
 * Adds a user-specified ayah range N..M within one surah (capped at 50 per action).
 */
export function addRange(data, surahNum, fromAyah, toAyah, today = localIso()) {
  const next = cloneState(data);
  const s = Number(surahNum);
  const from = Number(fromAyah);
  const to = Number(toAyah);
  const meta = Number.isInteger(s) && s >= 1 && s <= 114 ? surah(s) : null;
  if (!meta) return { data: next, added: 0, skipped: 0, error: 'invalid_surah' };
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > meta.ayahs) {
    return { data: next, added: 0, skipped: 0, error: 'invalid_range' };
  }
  const span = to - from + 1;
  if (span > MAX_RANGE) {
    return { data: next, added: 0, skipped: 0, error: 'range_too_large' };
  }
  const day = isDate(today) ? today : localIso();
  let added = 0;
  let skipped = 0;
  for (let a = from; a <= to; a++) {
    const k = ayahKey(s, a);
    if (next.items[k]) {
      skipped++;
      continue;
    }
    if (Object.keys(next.items).length >= MAX_ITEMS) break;
    next.items[k] = {
      surah: s,
      ayah: a,
      status: 'learning',
      addedOn: day,
      memorizedOn: null,
      countedOn: null,
      stage: 0,
      nextDue: null,
      snoozedUntil: null,
      reviews: [],
    };
    added++;
  }
  return { data: next, added, skipped, error: null };
}

/**
 * Removes an ayah entry from the active list. Returns `removedItem` (with its
 * original `countedOn` intact) so callers/tests can inspect it.
 */
export function remove(data, surahNum, ayahNum) {
  const next = cloneState(data);
  const k = ayahKey(surahNum, ayahNum);
  const existing = next.items[k] || null;
  if (!existing) return { data: next, removed: false, removedItem: null };
  delete next.items[k];
  return { data: next, removed: true, removedItem: { ...existing } };
}

/**
 * User's own confirmation that an ayah is memorized.
 * `countedOn` is set ONLY the first time an ayah is ever confirmed memorized.
 */
export function confirmMemorized(data, surahNum, ayahNum, today = localIso()) {
  const next = cloneState(data);
  if (!isValidAyah(surahNum, ayahNum)) return { data: next, ok: false, error: 'invalid_ayah' };
  const day = isDate(today) ? today : localIso();
  const k = ayahKey(surahNum, ayahNum);
  const cur = next.items[k] || {
    surah: Number(surahNum),
    ayah: Number(ayahNum),
    status: 'learning',
    addedOn: day,
    memorizedOn: null,
    countedOn: null,
    stage: 0,
    nextDue: null,
    snoozedUntil: null,
    reviews: [],
  };
  const firstDay = next.counted[k] || cur.countedOn || day;
  next.counted[k] = firstDay;
  next.items[k] = {
    ...cur,
    status: 'memorized',
    memorizedOn: day,
    countedOn: firstDay,
    stage: 0,
    nextDue: addDays(day, INTERVALS[0]),
    snoozedUntil: null,
  };
  return { data: next, ok: true, item: { ...next.items[k] } };
}

/**
 * Undoes a memorized confirmation back to "learning".
 * `countedOn` is NEVER cleared so re-confirming cannot double-count.
 */
export function undoConfirm(data, surahNum, ayahNum) {
  const next = cloneState(data);
  const k = ayahKey(surahNum, ayahNum);
  const cur = next.items[k];
  if (!cur) return { data: next, ok: false };
  next.items[k] = {
    ...cur,
    status: 'learning',
    memorizedOn: null,
    stage: 0,
    nextDue: null,
    snoozedUntil: null,
  };
  return { data: next, ok: true, item: { ...next.items[k] } };
}

/**
 * Records the user's own revision result.
 * - recalled=true: advances stage (INTERVALS = [1,3,7,14,30]; stage 5 repeats every 30 days).
 * - recalled=false ("I need more practice"): status="learning", stage=0, nextDue=tomorrow;
 *   keeps `countedOn` intact.
 */
export function reviewResult(data, surahNum, ayahNum, recalled, today = localIso()) {
  const next = cloneState(data);
  const k = ayahKey(surahNum, ayahNum);
  const cur = next.items[k];
  if (!cur) return { data: next, ok: false };
  const day = isDate(today) ? today : localIso();
  const isRecalled = !!recalled;
  const reviews = [...(cur.reviews || []), { day, recalled: isRecalled }].slice(-MAX_REVIEWS);

  if (isRecalled) {
    const nextStage = Math.min(MAX_STAGE, (cur.stage || 0) + 1);
    const interval = nextStage < INTERVALS.length ? INTERVALS[nextStage] : INTERVALS[INTERVALS.length - 1];
    next.items[k] = {
      ...cur,
      status: 'memorized',
      stage: nextStage,
      nextDue: addDays(day, interval),
      snoozedUntil: null,
      reviews,
    };
  } else {
    next.items[k] = {
      ...cur,
      status: 'learning',
      stage: 0,
      nextDue: addDays(day, 1),
      snoozedUntil: null,
      reviews,
    };
  }
  return { data: next, ok: true, item: { ...next.items[k] } };
}

/**
 * Snoozes an item's revision appearance without altering status or `countedOn`.
 */
export function snooze(data, surahNum, ayahNum, days = 1, today = localIso()) {
  const next = cloneState(data);
  const k = ayahKey(surahNum, ayahNum);
  const cur = next.items[k];
  if (!cur) return { data: next, ok: false };
  const day = isDate(today) ? today : localIso();
  const n = Math.max(1, Math.min(30, Number(days) || 1));
  next.items[k] = {
    ...cur,
    snoozedUntil: addDays(day, n),
  };
  return { data: next, ok: true, item: { ...next.items[k] } };
}

/**
 * 0.22.1 Fix 2: Skips this revision round without recording a review.
 * Schedules nextDue = today + INTERVALS[stage] (or 30 days after the last stage).
 * Does NOT alter status, stage, reviews, countedOn, or the permanent counted ledger.
 */
export function skipRound(data, surahNum, ayahNum, today = localIso()) {
  const next = cloneState(data);
  const k = ayahKey(surahNum, ayahNum);
  const cur = next.items[k];
  if (!cur) return { data: next, ok: false };
  const day = isDate(today) ? today : localIso();
  const interval = cur.stage < INTERVALS.length ? INTERVALS[cur.stage] : INTERVALS[INTERVALS.length - 1];
  next.items[k] = {
    ...cur,
    nextDue: addDays(day, interval),
    snoozedUntil: null,
  };
  return { data: next, ok: true, item: { ...next.items[k] } };
}

export function setTestMode(data, enabled) {
  const next = cloneState(data);
  next.testMode = !!enabled;
  return next;
}

/**
 * Returns items ready to revise on `today`, sorted oldest-due first.
 * Snoozed items are hidden until `snoozedUntil <= today`.
 */
export function dueList(data, today = localIso(), limit = null) {
  const safe = sanitizeHifz(data) || defaultHifz();
  const day = isDate(today) ? today : localIso();
  const list = Object.values(safe.items).filter((item) => {
    if (!item.nextDue || item.nextDue > day) return false;
    if (item.snoozedUntil && item.snoozedUntil > day) return false;
    return true;
  });
  list.sort((a, b) => {
    if (a.nextDue !== b.nextDue) return a.nextDue < b.nextDue ? -1 : 1;
    if (a.surah !== b.surah) return a.surah - b.surah;
    return a.ayah - b.ayah;
  });
  if (Number.isInteger(limit) && limit >= 0) return list.slice(0, limit);
  return list;
}

export function counts(data, today = localIso()) {
  const safe = sanitizeHifz(data) || defaultHifz();
  const day = isDate(today) ? today : localIso();
  const all = Object.values(safe.items);
  let learning = 0;
  let memorized = 0;
  for (const item of all) {
    if (item.status === 'memorized') memorized++;
    else learning++;
  }
  // 0.22.1 Fix 1: countedToday reads strictly from the permanent ledger
  let countedToday = 0;
  for (const d of Object.values(safe.counted)) {
    if (d === day) countedToday++;
  }
  const due = dueList(safe, day).length;
  return { total: all.length, learning, memorized, due, countedToday };
}

/**
 * Returns per-surah memorization progress computed strictly from per-ayah records.
 */
export function perSurahProgress(data) {
  const safe = sanitizeHifz(data) || defaultHifz();
  const buckets = new Map();
  for (const item of Object.values(safe.items)) {
    let b = buckets.get(item.surah);
    if (!b) {
      const meta = surah(item.surah) || SURAHS.find((s) => s.n === item.surah);
      if (!meta) continue;
      b = {
        surah: meta.n,
        tr: meta.tr,
        en: meta.en,
        ar: meta.ar,
        total: meta.ayahs,
        memorized: 0,
        learning: 0,
        allMarked: false,
      };
      buckets.set(item.surah, b);
    }
    if (item.status === 'memorized') b.memorized++;
    else b.learning++;
  }
  const out = Array.from(buckets.values()).map((b) => ({
    ...b,
    allMarked: b.memorized >= b.total && b.total > 0,
  }));
  out.sort((a, b) => a.surah - b.surah);
  return out;
}

/**
 * Read-only aggregation of first-time memorized ayahs per local YYYY-MM-DD day.
 */
export function countedByDayMap(data) {
  const safe = sanitizeHifz(data) || defaultHifz();
  const out = new Map();
  for (const d of Object.values(safe.counted)) {
    if (isDate(d)) {
      out.set(d, (out.get(d) ?? 0) + 1);
    }
  }
  return out;
}
