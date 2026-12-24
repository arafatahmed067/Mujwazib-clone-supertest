/* ==========================================================================
   MUWAZIB 0.26.1 — After Salah Amal System (Pure State & Persistence Service)
   - ONE shared Amal dataset (data/after-salah-amals.json)
   - FIVE completely independent prayer trackers (fajr, dhuhr, asr, maghrib, isha)
   - Amal day boundary at 3:00 AM local time (late Isha is preserved)
   - Atomic & idempotent cycle completion with unique cycle IDs + undo snapshot
   - Unlimited cycle repetition
   - Manual reset clears ONLY active cycle progress; never alters counter/history
   - Active-cycle undo reopens an item without touching history or counters
   - Pure local-first persistence via localStorage (backed up under userData.afterSalah)
   ========================================================================== */
import { PRAYERS, iso, isDate } from './tracker.js';
import { safeSetItem } from './storage.js';

export const AFTER_SALAH_KEY = 'muwazib-after-salah-v1';
export const AFTER_SALAH_DATASET_URL = 'data/after-salah-amals.json';
export const TASBIH_FATIMAH_TARGETS = Object.freeze({ subhan: 33, hamd: 33, akbar: 34 });
export const TASBIH_FATIMAH_TOTAL = 100;
export const THREE_QULS_ORDER = Object.freeze([
  Object.freeze({ id: 'ikhlas', surah: 112, ayah: 1 }),
  Object.freeze({ id: 'nas', surah: 114, ayah: 1 }),
  Object.freeze({ id: 'falaq', surah: 113, ayah: 1 }),
]);

let seqCounter = 0;

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isNonNegInt = (v) => Number.isSafeInteger(v) && v >= 0;
const isValidStamp = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v));

export function isValidPrayer(prayer) {
  return PRAYERS.includes(prayer);
}

/**
 * Generates a unique cycle identifier for a prayer.
 */
export function makeCycleId(prayer, now = new Date()) {
  const ts = now instanceof Date ? now.getTime() : Date.now();
  seqCounter = (seqCounter + 1) % 1_000_000;
  const rand = Math.floor(Math.random() * 0x10000).toString(36).padStart(3, '0');
  return `${prayer}-c-${ts.toString(36)}-${seqCounter.toString(36)}-${rand}`;
}

const TASBIH_STEPS = Object.freeze(['subhan', 'hamd', 'akbar']);

/**
 * Returns the local "Amal day" key (YYYY-MM-DD).
 * An Amal day starts at 3:00 AM local time so late Isha after midnight
 * stays attached to the same Amal day and is not wiped.
 */
export function amalDayKey(date = new Date()) {
  const d = date instanceof Date ? new Date(date.getTime()) : new Date(date);
  if (Number.isNaN(d.getTime())) return iso(new Date());
  d.setHours(d.getHours() - 3);
  return iso(d);
}

/**
 * Checks whether an active cycle has any recorded progress or sub-step count.
 */
export function hasActiveCycleProgress(ac) {
  if (!isObj(ac)) return false;
  if (isObj(ac.completedItems) && Object.values(ac.completedItems).some((v) => v === true)) return true;
  if (isObj(ac.itemCounts) && Object.values(ac.itemCounts).some((v) => Number(v) > 0)) return true;
  if (isObj(ac.tasbih)) {
    if ((Number(ac.tasbih.subhan) || 0) > 0) return true;
    if ((Number(ac.tasbih.hamd) || 0) > 0) return true;
    if ((Number(ac.tasbih.akbar) || 0) > 0) return true;
    if (ac.tasbih.confirmed === true) return true;
  }
  if (isObj(ac.threeQuls)) {
    if ((Number(ac.threeQuls.ikhlas) || 0) > 0) return true;
    if ((Number(ac.threeQuls.nas) || 0) > 0) return true;
    if ((Number(ac.threeQuls.falaq) || 0) > 0) return true;
  }
  return false;
}

export function blankTasbihProgress() {
  return { subhan: 0, hamd: 0, akbar: 0, currentStep: 0, confirmed: false };
}

export function blankThreeQulsProgress() {
  return { ikhlas: 0, nas: 0, falaq: 0, currentIndex: 0 };
}

export function blankActiveCycle(prayer, now = new Date(), forcedId = null) {
  const dt = now instanceof Date ? now : new Date();
  const startedAt = dt.toISOString();
  return {
    id: forcedId || makeCycleId(prayer, dt),
    startedAt,
    amalDay: amalDayKey(dt),
    completedItems: {},
    itemCounts: {},
    tasbih: blankTasbihProgress(),
    threeQuls: blankThreeQulsProgress(),
  };
}

export function blankPrayerState(prayer, now = new Date()) {
  return {
    activeCycle: blankActiveCycle(prayer, now),
    completedCyclesCount: 0,
    completedCycleIds: [],
    history: [],
  };
}

export function defaultAfterSalahState(now = new Date()) {
  const prayers = {};
  for (const p of PRAYERS) prayers[p] = blankPrayerState(p, now);
  return {
    v: 1,
    datasetVersion: '1.0.0',
    prayers,
  };
}

function getStore(store) {
  if (store) return store;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/**
 * Returns the required repetition count for an Amal item for a specific prayer.
 */
export function requiredReps(item, prayer) {
  if (!item || !item.repetitions) return 1;
  const byPrayer = item.repetitions.by_prayer;
  if (isObj(byPrayer) && isNonNegInt(byPrayer[prayer]) && byPrayer[prayer] > 0) {
    return byPrayer[prayer];
  }
  const def = Number(item.repetitions.default);
  return Number.isInteger(def) && def > 0 ? def : 1;
}

/**
 * Returns the repetition target for each Surah of Three Quls for a prayer.
 * Fajr & Maghrib: 3 each; Dhuhr, Asr, Isha: 1 each.
 */
export function threeQulsTarget(prayer, dataset = null) {
  const item = dataset?.items?.find((x) => x.id === 'three_quls');
  if (item) return requiredReps(item, prayer);
  return prayer === 'fajr' || prayer === 'maghrib' ? 3 : 1;
}

/**
 * Returns ordered Amal items from a dataset.
 */
export function sortedItems(dataset) {
  const list = Array.isArray(dataset?.items) ? dataset.items : [];
  return [...list].sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
}

/**
 * Validates and normalizes an After Salah state record (for storage load & backup restore).
 * Returns null if fundamentally invalid; never throws on sanitize.
 */
export function sanitizeAfterSalah(raw, now = new Date()) {
  if (!isObj(raw)) return null;
  if (raw.v !== 1 || !isObj(raw.prayers)) return null;

  const out = {
    v: 1,
    datasetVersion: typeof raw.datasetVersion === 'string' && raw.datasetVersion.length <= 32 ? raw.datasetVersion : '1.0.0',
    prayers: {},
  };

  for (const p of PRAYERS) {
    const rp = raw.prayers[p];
    if (!isObj(rp)) {
      out.prayers[p] = blankPrayerState(p, now);
      continue;
    }

    // History records (deduplicated by cycleId)
    const seenIds = new Set();
    const history = [];
    if (Array.isArray(rp.history)) {
      for (const h of rp.history) {
        if (!isObj(h) || typeof h.cycleId !== 'string' || !h.cycleId || h.cycleId.length > 120) continue;
        if (seenIds.has(h.cycleId)) continue;
        if (!isValidStamp(h.completedAt)) continue;
        seenIds.add(h.cycleId);
        history.push({
          cycleId: h.cycleId,
          prayer: p,
          startedAt: isValidStamp(h.startedAt) ? h.startedAt : h.completedAt,
          completedAt: h.completedAt,
          totalItems: Number.isInteger(h.totalItems) && h.totalItems > 0 ? h.totalItems : 5,
        });
      }
    }

    // Completed cycle IDs (permanent idempotency set)
    const completedCycleIds = [];
    if (Array.isArray(rp.completedCycleIds)) {
      for (const cid of rp.completedCycleIds) {
        if (typeof cid === 'string' && cid && cid.length <= 120 && !completedCycleIds.includes(cid)) {
          completedCycleIds.push(cid);
        }
      }
    }
    for (const h of history) {
      if (!completedCycleIds.includes(h.cycleId)) completedCycleIds.push(h.cycleId);
    }

    // Keep counter accurate and safe (never negative, never less than unique recorded history)
    const rawCount = Number(rp.completedCyclesCount);
    const baseCount = Number.isSafeInteger(rawCount) && rawCount >= 0 ? rawCount : 0;
    const completedCyclesCount = Math.max(baseCount, history.length);

    const rac = rp.activeCycle;
    const activeCycle = sanitizeActiveCycle(rac, p, completedCycleIds, now);

    out.prayers[p] = {
      activeCycle,
      completedCyclesCount,
      completedCycleIds,
      history,
    };
  }

  return out;
}

function sanitizeSessionAdded(raw) {
  if (!isObj(raw)) return null;
  const subhan = isNonNegInt(raw.subhan) ? Math.min(raw.subhan, TASBIH_FATIMAH_TARGETS.subhan) : 0;
  const hamd = isNonNegInt(raw.hamd) ? Math.min(raw.hamd, TASBIH_FATIMAH_TARGETS.hamd) : 0;
  const akbar = isNonNegInt(raw.akbar) ? Math.min(raw.akbar, TASBIH_FATIMAH_TARGETS.akbar) : 0;
  return { subhan, hamd, akbar };
}

function sanitizeActiveCycle(rac, p, completedCycleIds = [], now = new Date()) {
  if (!isObj(rac) || typeof rac.id !== 'string' || !rac.id || rac.id.length > 120) {
    return blankActiveCycle(p, now);
  }
  if (completedCycleIds.includes(rac.id)) {
    // Guard against corrupt/interrupted state where a completed cycle stayed active.
    return blankActiveCycle(p, now);
  }
  const completedItems = {};
  if (isObj(rac.completedItems)) {
    for (const [k, v] of Object.entries(rac.completedItems)) {
      if (v === true && typeof k === 'string' && /^[\w-]+$/.test(k) && k.length <= 64) {
        completedItems[k] = true;
      }
    }
  }
  const itemCounts = {};
  if (isObj(rac.itemCounts)) {
    for (const [k, v] of Object.entries(rac.itemCounts)) {
      if (typeof k === 'string' && /^[\w-]+$/.test(k) && k.length <= 64 && isNonNegInt(v)) {
        itemCounts[k] = Math.min(v, 10000);
      }
    }
  }
  const rt = isObj(rac.tasbih) ? rac.tasbih : {};
  const sessionAdded = sanitizeSessionAdded(rt.sessionAdded);
  const tasbih = {
    subhan: isNonNegInt(rt.subhan) ? Math.min(rt.subhan, TASBIH_FATIMAH_TARGETS.subhan) : 0,
    hamd: isNonNegInt(rt.hamd) ? Math.min(rt.hamd, TASBIH_FATIMAH_TARGETS.hamd) : 0,
    akbar: isNonNegInt(rt.akbar) ? Math.min(rt.akbar, TASBIH_FATIMAH_TARGETS.akbar) : 0,
    currentStep: Number.isInteger(rt.currentStep) && rt.currentStep >= 0 && rt.currentStep <= 2 ? rt.currentStep : 0,
    confirmed: rt.confirmed === true,
    ...(sessionAdded ? { sessionAdded } : {}),
  };
  const rq = isObj(rac.threeQuls) ? rac.threeQuls : {};
  const threeQuls = {
    ikhlas: isNonNegInt(rq.ikhlas) ? Math.min(rq.ikhlas, 100) : 0,
    nas: isNonNegInt(rq.nas) ? Math.min(rq.nas, 100) : 0,
    falaq: isNonNegInt(rq.falaq) ? Math.min(rq.falaq, 100) : 0,
    currentIndex: Number.isInteger(rq.currentIndex) && rq.currentIndex >= 0 && rq.currentIndex <= 2 ? rq.currentIndex : 0,
  };
  const out = {
    id: rac.id,
    startedAt: isValidStamp(rac.startedAt) ? rac.startedAt : now.toISOString(),
    completedItems,
    itemCounts,
    tasbih,
    threeQuls,
  };
  if (isDate(rac.amalDay)) out.amalDay = rac.amalDay;
  return out;
}

/**
 * Replaces any active cycle that has unfinished progress from an earlier
 * Amal day (3:00 AM local boundary) with a fresh cycle.
 * Completed counts and history are NEVER touched.
 * Prayers in `protectPrayers` are skipped so an open session is never reset mid-flow.
 */
export function rolloverStaleCycles(state, now = new Date(), { protectPrayers = [] } = {}) {
  const clean = sanitizeAfterSalah(state, now) || defaultAfterSalahState(now);
  const next = cloneState(clean);
  const todayKey = amalDayKey(now);
  const protectedSet = new Set(Array.isArray(protectPrayers) ? protectPrayers : []);
  const resetPrayers = [];

  for (const p of PRAYERS) {
    if (protectedSet.has(p)) continue;
    const ps = next.prayers[p];
    const ac = ps.activeCycle;
    const cycleDay = isDate(ac.amalDay) ? ac.amalDay : amalDayKey(new Date(ac.startedAt));
    if (cycleDay < todayKey && hasActiveCycleProgress(ac)) {
      ps.activeCycle = blankActiveCycle(p, now);
      resetPrayers.push(p);
    }
  }

  return { state: next, changed: resetPrayers.length > 0, resetPrayers, amalDay: todayKey };
}

/**
 * Loads After Salah state from localStorage (never throws).
 */
export function loadAfterSalah(store = null) {
  const s = getStore(store);
  if (!s) return defaultAfterSalahState();
  try {
    const raw = s.getItem(AFTER_SALAH_KEY);
    if (!raw) return defaultAfterSalahState();
    const parsed = JSON.parse(raw);
    return sanitizeAfterSalah(parsed) || defaultAfterSalahState();
  } catch {
    return defaultAfterSalahState();
  }
}

/**
 * Loads After Salah state for display on the Salah screen and rolls over
 * any unfinished active cycle from an earlier Amal day (3:00 AM local boundary).
 * Persists only when a rollover occurred.
 */
export function loadAfterSalahForDisplay(store = null, now = new Date(), opts = {}) {
  const loaded = loadAfterSalah(store);
  const res = rolloverStaleCycles(loaded, now, opts);
  if (res.changed) {
    saveAfterSalah(res.state, store);
  }
  return res.state;
}

/**
 * Saves After Salah state to localStorage using MUWAZIB's safeSetItem wrapper.
 */
export function saveAfterSalah(state, store = null) {
  const clean = sanitizeAfterSalah(state);
  if (!clean) return { ok: false, error: 'invalid_state' };
  const s = getStore(store);
  if (!s) return { ok: false, error: 'no_storage' };
  const ok = safeSetItem(AFTER_SALAH_KEY, JSON.stringify(clean), { critical: true, store: s });
  return { ok, state: clean };
}

function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

/**
 * Ensures state has valid entry for `prayer`.
 */
function ensurePrayer(state, prayer, now = new Date()) {
  if (!isValidPrayer(prayer)) throw new Error('invalid_prayer');
  const next = sanitizeAfterSalah(state, now) || defaultAfterSalahState(now);
  return cloneState(next);
}

/**
 * Computes checklist completion summary for one prayer's active cycle.
 */
export function prayerProgress(state, prayer, dataset) {
  const items = sortedItems(dataset);
  const ps = state?.prayers?.[prayer];
  const completedMap = ps?.activeCycle?.completedItems || {};
  const completedItems = items.filter((it) => completedMap[it.id] === true);
  const pendingItems = items.filter((it) => completedMap[it.id] !== true);
  const total = items.length;
  const done = completedItems.length;
  return {
    prayer,
    total,
    done,
    pct: total ? Math.round((done / total) * 100) : 0,
    nextItem: pendingItems[0] || null,
    pendingItems,
    otherPendingItems: pendingItems.slice(1),
    completedItems,
    completedCyclesCount: ps?.completedCyclesCount ?? 0,
    history: Array.isArray(ps?.history) ? ps.history : [],
    activeCycle: ps?.activeCycle || blankActiveCycle(prayer),
  };
}

/**
 * Checks whether all items in `dataset` are marked complete in the prayer's active cycle.
 * If so, atomically and idempotently completes the cycle, increments the counter by 1,
 * records history, and starts a fresh empty active cycle.
 */
function tryFinalizeCycle(next, prayer, dataset, now = new Date()) {
  const items = sortedItems(dataset);
  if (!items.length) return { finalized: false, completedCycle: null };
  const ps = next.prayers[prayer];
  const ac = ps.activeCycle;

  // Idempotency guard: never count the same cycle ID twice.
  if (ps.completedCycleIds.includes(ac.id)) {
    ps.activeCycle = blankActiveCycle(prayer, now);
    return { finalized: false, completedCycle: null };
  }

  const allDone = items.every((it) => ac.completedItems[it.id] === true);
  if (!allDone) return { finalized: false, completedCycle: null };

  const completedAt = (now instanceof Date ? now : new Date()).toISOString();
  const record = {
    cycleId: ac.id,
    prayer,
    startedAt: ac.startedAt,
    completedAt,
    totalItems: items.length,
  };

  ps.completedCycleIds.push(ac.id);
  ps.history.unshift(record);
  ps.completedCyclesCount += 1;
  ps.activeCycle = blankActiveCycle(prayer, now);
  return { finalized: true, completedCycle: record };
}

function makeUndoSnapshot(prayer, completedCycle, previousActiveCycle) {
  if (!completedCycle || !previousActiveCycle) return null;
  return {
    prayer,
    cycleId: completedCycle.cycleId,
    previousActiveCycle,
  };
}

/**
 * Reverses a just-completed cycle using the snapshot captured right before
 * the final tap. Removes ONLY that single history entry and decrements the
 * completed-cycle count by exactly 1. Safe and idempotent.
 */
export function undoCycleCompletion(state, undoSnapshot, now = new Date()) {
  if (!isObj(undoSnapshot) || !isValidPrayer(undoSnapshot.prayer) || typeof undoSnapshot.cycleId !== 'string' || !undoSnapshot.cycleId) {
    return { state: sanitizeAfterSalah(state, now) || defaultAfterSalahState(now), undone: false };
  }
  const { prayer, cycleId, previousActiveCycle } = undoSnapshot;
  const next = ensurePrayer(state, prayer, now);
  const ps = next.prayers[prayer];

  const hasInIds = ps.completedCycleIds.includes(cycleId);
  const histIdx = ps.history.findIndex((h) => h.cycleId === cycleId);
  if (!hasInIds && histIdx === -1) {
    // Already undone or invalid snapshot — never double-decrement.
    return { state: next, undone: false };
  }

  ps.completedCycleIds = ps.completedCycleIds.filter((id) => id !== cycleId);
  if (histIdx !== -1) ps.history.splice(histIdx, 1);
  ps.completedCyclesCount = Math.max(ps.history.length, ps.completedCyclesCount - 1);
  ps.activeCycle = sanitizeActiveCycle(previousActiveCycle, prayer, ps.completedCycleIds, now);
  return { state: next, undone: true };
}

/**
 * Increments a simple dhikr item's repetition counter (e.g., Astaghfirullah 0->1->2->3).
 * Marks item complete automatically when target reps reached, and checks cycle completion.
 */
export function tapDhikrItem(state, prayer, itemId, dataset, now = new Date()) {
  const next = ensurePrayer(state, prayer, now);
  const items = sortedItems(dataset);
  const item = items.find((x) => x.id === itemId);
  if (!item) return { state: next, cycleCompleted: false, completedCycle: null, undoSnapshot: null };
  const ps = next.prayers[prayer];
  const ac = ps.activeCycle;
  if (ac.completedItems[itemId] === true) {
    return { state: next, cycleCompleted: false, completedCycle: null, undoSnapshot: null };
  }
  const beforeCycle = cloneState(ac);
  const target = requiredReps(item, prayer);
  const cur = ac.itemCounts[itemId] ?? 0;
  const updated = Math.min(target, cur + 1);
  ac.itemCounts[itemId] = updated;
  if (updated >= target) {
    ac.completedItems[itemId] = true;
  }
  const fin = tryFinalizeCycle(next, prayer, dataset, now);
  return {
    state: next,
    cycleCompleted: fin.finalized,
    completedCycle: fin.completedCycle,
    undoSnapshot: fin.finalized ? makeUndoSnapshot(prayer, fin.completedCycle, beforeCycle) : null,
  };
}

/**
 * Decrements a simple dhikr item's repetition counter within the active cycle.
 */
export function undoDhikrTap(state, prayer, itemId, now = new Date()) {
  const next = ensurePrayer(state, prayer, now);
  const ac = next.prayers[prayer].activeCycle;
  const cur = ac.itemCounts[itemId] ?? 0;
  if (cur > 0) {
    ac.itemCounts[itemId] = cur - 1;
    delete ac.completedItems[itemId];
  }
  return next;
}

/**
 * Marks a single Amal item complete within the prayer's active cycle.
 * Atomic & idempotent: calling repeatedly on the same item never double-counts.
 */
export function markItemComplete(state, prayer, itemId, dataset, now = new Date()) {
  const next = ensurePrayer(state, prayer, now);
  const items = sortedItems(dataset);
  const item = items.find((x) => x.id === itemId);
  if (!item) return { state: next, cycleCompleted: false, completedCycle: null, undoSnapshot: null };
  const ac = next.prayers[prayer].activeCycle;
  if (ac.completedItems[itemId] === true) {
    return { state: next, cycleCompleted: false, completedCycle: null, undoSnapshot: null };
  }
  const beforeCycle = cloneState(ac);
  if (item.type === 'dhikr') {
    ac.itemCounts[itemId] = requiredReps(item, prayer);
  }
  ac.completedItems[itemId] = true;
  const fin = tryFinalizeCycle(next, prayer, dataset, now);
  return {
    state: next,
    cycleCompleted: fin.finalized,
    completedCycle: fin.completedCycle,
    undoSnapshot: fin.finalized ? makeUndoSnapshot(prayer, fin.completedCycle, beforeCycle) : null,
  };
}

/**
 * Marks Tasbih Fatimah or Three Quls as done after the user explicitly confirms
 * "I already recited it" (without fabricating uncounted repetitions).
 */
export function confirmAlreadyRecited(state, prayer, itemId, dataset, now = new Date()) {
  const next = ensurePrayer(state, prayer, now);
  const ac = next.prayers[prayer].activeCycle;
  if (ac.completedItems[itemId] === true) {
    return { state: next, cycleCompleted: false, completedCycle: null, undoSnapshot: null };
  }
  const beforeCycle = cloneState(ac);
  if (itemId === 'tasbih_fatimah') {
    ac.tasbih.confirmed = true;
    ac.completedItems.tasbih_fatimah = true;
  } else if (itemId === 'three_quls') {
    ac.completedItems.three_quls = true;
  } else {
    return markItemComplete(state, prayer, itemId, dataset, now);
  }
  const fin = tryFinalizeCycle(next, prayer, dataset, now);
  return {
    state: next,
    cycleCompleted: fin.finalized,
    completedCycle: fin.completedCycle,
    undoSnapshot: fin.finalized ? makeUndoSnapshot(prayer, fin.completedCycle, beforeCycle) : null,
  };
}

/**
 * Reopens/undoes a completed item in the CURRENT active cycle.
 * NEVER modifies completedCyclesCount or historical records.
 */
export function reopenItem(state, prayer, itemId, now = new Date()) {
  const next = ensurePrayer(state, prayer, now);
  const ac = next.prayers[prayer].activeCycle;
  delete ac.completedItems[itemId];
  if (itemId === 'tasbih_fatimah') {
    ac.tasbih.confirmed = false;
  }
  return next;
}

/**
 * Returns Tasbih Fatimah completion info for the prayer's active cycle.
 */
export function tasbihFatimahStatus(tasbih) {
  const t = tasbih || blankTasbihProgress();
  const subhan = Math.min(TASBIH_FATIMAH_TARGETS.subhan, Math.max(0, t.subhan || 0));
  const hamd = Math.min(TASBIH_FATIMAH_TARGETS.hamd, Math.max(0, t.hamd || 0));
  const akbar = Math.min(TASBIH_FATIMAH_TARGETS.akbar, Math.max(0, t.akbar || 0));
  const total = subhan + hamd + akbar;
  const allCountsMet =
    subhan >= TASBIH_FATIMAH_TARGETS.subhan &&
    hamd >= TASBIH_FATIMAH_TARGETS.hamd &&
    akbar >= TASBIH_FATIMAH_TARGETS.akbar;
  return {
    subhan,
    hamd,
    akbar,
    total,
    targetTotal: TASBIH_FATIMAH_TOTAL,
    currentStep: Number.isInteger(t.currentStep) ? Math.max(0, Math.min(2, t.currentStep)) : 0,
    allCountsMet,
    confirmed: t.confirmed === true,
  };
}

/**
 * Sets active step (0=SubhanAllah, 1=Alhamdulillah, 2=Allahu Akbar) for Tasbih Fatimah.
 */
export function setTasbihStep(state, prayer, stepIdx, now = new Date()) {
  const next = ensurePrayer(state, prayer, now);
  const idx = Math.max(0, Math.min(2, Number(stepIdx) || 0));
  next.prayers[prayer].activeCycle.tasbih.currentStep = idx;
  return next;
}

/**
 * Increments current Tasbih Fatimah sub-step count (33 / 33 / 34).
 * Does NOT auto-complete the Amal item — user explicitly confirms after reading the final declaration.
 * Optionally tracks `sessionAdded` counts added by this guided session so Undo never damages normal Tasbih counts.
 */
export function incrementTasbihStep(state, prayer, stepKey, now = new Date(), { trackSession = false } = {}) {
  const next = ensurePrayer(state, prayer, now);
  if (!TASBIH_STEPS.includes(stepKey)) return next;
  const t = next.prayers[prayer].activeCycle.tasbih;
  const max = TASBIH_FATIMAH_TARGETS[stepKey];
  if (t[stepKey] < max) {
    t[stepKey] += 1;
    if (trackSession) {
      if (!isObj(t.sessionAdded)) t.sessionAdded = { subhan: 0, hamd: 0, akbar: 0 };
      t.sessionAdded[stepKey] = Math.min(max, (t.sessionAdded[stepKey] || 0) + 1);
    }
  }
  return next;
}

/**
 * Decrements a Tasbih Fatimah sub-step count by 1 (undo tap).
 */
export function decrementTasbihStep(state, prayer, stepKey, now = new Date()) {
  const next = ensurePrayer(state, prayer, now);
  if (!TASBIH_STEPS.includes(stepKey)) return next;
  const t = next.prayers[prayer].activeCycle.tasbih;
  if (t[stepKey] > 0) {
    t[stepKey] -= 1;
    t.confirmed = false;
    if (isObj(t.sessionAdded) && t.sessionAdded[stepKey] > 0) {
      t.sessionAdded[stepKey] -= 1;
    }
  }
  return next;
}

/**
 * Guided-session Undo for Tasbih Fatimah.
 * - If current step has count > 0, decrements it.
 * - If current step is at 0, steps back to the previous step with count > 0 and decrements its last count.
 * - If guided total is 0, does nothing (undone: false) so no normal Tasbih data is ever touched.
 * - `hadSessionCount` tells the caller whether this undone tap was added to the normal Tasbih store during this guided session.
 */
export function undoTasbihStep(state, prayer, now = new Date()) {
  const next = ensurePrayer(state, prayer, now);
  const t = next.prayers[prayer].activeCycle.tasbih;
  const curIdx = Number.isInteger(t.currentStep) ? Math.max(0, Math.min(2, t.currentStep)) : 0;

  let targetIdx = -1;
  for (let i = curIdx; i >= 0; i--) {
    if ((t[TASBIH_STEPS[i]] || 0) > 0) {
      targetIdx = i;
      break;
    }
  }
  if (targetIdx === -1) {
    return { state: next, undone: false, stepKey: null, stepIdx: curIdx, hadSessionCount: false };
  }

  const stepKey = TASBIH_STEPS[targetIdx];
  t.currentStep = targetIdx;
  t[stepKey] -= 1;
  t.confirmed = false;
  let hadSessionCount = false;
  if (isObj(t.sessionAdded) && (t.sessionAdded[stepKey] || 0) > 0) {
    t.sessionAdded[stepKey] -= 1;
    hadSessionCount = true;
  }
  return { state: next, undone: true, stepKey, stepIdx: targetIdx, hadSessionCount };
}

/**
 * Resets ONLY this prayer's active Tasbih Fatimah sub-step counts (never touches general Tasbih data).
 */
export function resetTasbihFatimah(state, prayer, now = new Date()) {
  const next = ensurePrayer(state, prayer, now);
  const ac = next.prayers[prayer].activeCycle;
  ac.tasbih = blankTasbihProgress();
  delete ac.completedItems.tasbih_fatimah;
  return next;
}

/**
 * Explicitly confirms completion of Tasbih Fatimah (marks complete only when user confirms).
 */
export function confirmTasbihFatimah(state, prayer, dataset, now = new Date()) {
  const next = ensurePrayer(state, prayer, now);
  const ac = next.prayers[prayer].activeCycle;
  if (ac.completedItems.tasbih_fatimah === true) {
    ac.tasbih.confirmed = true;
    return { state: next, cycleCompleted: false, completedCycle: null, undoSnapshot: null };
  }
  const beforeCycle = cloneState(ac);
  ac.tasbih.confirmed = true;
  ac.completedItems.tasbih_fatimah = true;
  const fin = tryFinalizeCycle(next, prayer, dataset, now);
  return {
    state: next,
    cycleCompleted: fin.finalized,
    completedCycle: fin.completedCycle,
    undoSnapshot: fin.finalized ? makeUndoSnapshot(prayer, fin.completedCycle, beforeCycle) : null,
  };
}

/**
 * Returns Three Quls progress summary for one prayer.
 */
export function threeQulsStatus(threeQuls, prayer, dataset = null) {
  const target = threeQulsTarget(prayer, dataset);
  const q = threeQuls || blankThreeQulsProgress();
  const steps = THREE_QULS_ORDER.map((s) => {
    const count = Math.max(0, Number(q[s.id]) || 0);
    return {
      ...s,
      count,
      target,
      done: count >= target,
    };
  });
  const allMet = steps.every((s) => s.done);
  const currentIndex = Number.isInteger(q.currentIndex) ? Math.max(0, Math.min(2, q.currentIndex)) : 0;
  return { steps, target, allMet, currentIndex };
}

/**
 * Sets active Surah index (0=Al-Ikhlas, 1=An-Nas, 2=Al-Falaq) for Three Quls.
 */
export function setThreeQulsIndex(state, prayer, index, now = new Date()) {
  const next = ensurePrayer(state, prayer, now);
  next.prayers[prayer].activeCycle.threeQuls.currentIndex = Math.max(0, Math.min(2, Number(index) || 0));
  return next;
}

/**
 * Increments a Surah's recitation count in Three Quls.
 * Never auto-completes the Amal just by opening a Surah.
 */
export function incrementThreeQul(state, prayer, surahKey, dataset = null, now = new Date()) {
  const next = ensurePrayer(state, prayer, now);
  if (!['ikhlas', 'nas', 'falaq'].includes(surahKey)) return { state: next, allMet: false };
  const target = threeQulsTarget(prayer, dataset);
  const q = next.prayers[prayer].activeCycle.threeQuls;
  if (q[surahKey] < target) {
    q[surahKey] += 1;
  }
  const st = threeQulsStatus(q, prayer, dataset);
  return { state: next, allMet: st.allMet };
}

/**
 * Decrements a Surah's recitation count in Three Quls (undo tap).
 */
export function decrementThreeQul(state, prayer, surahKey, now = new Date()) {
  const next = ensurePrayer(state, prayer, now);
  if (!['ikhlas', 'nas', 'falaq'].includes(surahKey)) return next;
  const ac = next.prayers[prayer].activeCycle;
  if (ac.threeQuls[surahKey] > 0) {
    ac.threeQuls[surahKey] -= 1;
    delete ac.completedItems.three_quls;
  }
  return next;
}

/**
 * Completes the Three Quls Amal ONLY when all 3 Surahs meet the prayer-specific target.
 */
export function completeThreeQuls(state, prayer, dataset, now = new Date()) {
  const next = ensurePrayer(state, prayer, now);
  const ac = next.prayers[prayer].activeCycle;
  const st = threeQulsStatus(ac.threeQuls, prayer, dataset);
  if (!st.allMet) {
    return { state: next, ok: false, cycleCompleted: false, completedCycle: null, undoSnapshot: null };
  }
  if (ac.completedItems.three_quls === true) {
    return { state: next, ok: true, cycleCompleted: false, completedCycle: null, undoSnapshot: null };
  }
  const beforeCycle = cloneState(ac);
  ac.completedItems.three_quls = true;
  const fin = tryFinalizeCycle(next, prayer, dataset, now);
  return {
    state: next,
    ok: true,
    cycleCompleted: fin.finalized,
    completedCycle: fin.completedCycle,
    undoSnapshot: fin.finalized ? makeUndoSnapshot(prayer, fin.completedCycle, beforeCycle) : null,
  };
}

/**
 * Manual Reset Tasks operation.
 * Clears ONLY the selected prayer's active cycle progress and incomplete sub-steps.
 * Preserves completedCyclesCount, completedCycleIds, and history 100%.
 * Never affects any other prayer.
 */
export function resetActiveCycle(state, prayer, now = new Date()) {
  const next = ensurePrayer(state, prayer, now);
  const ps = next.prayers[prayer];
  ps.activeCycle = blankActiveCycle(prayer, now);
  return next;
}

let cachedDataset = null;
let loadingDataset = null;

/**
 * Loads the shared After Salah Amal dataset JSON once and caches it in memory.
 */
export async function loadAmalDataset() {
  if (cachedDataset) return cachedDataset;
  if (loadingDataset) return loadingDataset;
  loadingDataset = fetch(AFTER_SALAH_DATASET_URL)
    .then((res) => {
      if (!res.ok) throw new Error('amal_dataset_load_failed');
      return res.json();
    })
    .then((json) => {
      if (!json || !Array.isArray(json.items)) throw new Error('amal_dataset_invalid');
      cachedDataset = json;
      return json;
    })
    .finally(() => {
      loadingDataset = null;
    });
  return loadingDataset;
}

export function getCachedAmalDataset() {
  return cachedDataset;
}

export function setCachedAmalDataset(ds) {
  cachedDataset = ds;
}

/**
 * Returns true if the prayer has at least one completed round on the current Amal day
 * (3:00 AM local boundary).
 */
export function isPrayerDoneToday(state, prayer, now = new Date()) {
  const todayKey = amalDayKey(now);
  const history = Array.isArray(state?.prayers?.[prayer]?.history) ? state.prayers[prayer].history : [];
  return history.some((h) => amalDayKey(new Date(h.completedAt)) === todayKey);
}

/**
 * Double-tap guard for focus mode step transitions.
 * Returns true when a tap arrives inside the brief cooldown window after a step change.
 */
export function shouldIgnoreDoubleTap(lastStepChangeAt, nowMs = Date.now(), guardMs = 420) {
  if (!Number.isFinite(lastStepChangeAt) || lastStepChangeAt <= 0) return false;
  if (!Number.isFinite(nowMs)) return false;
  return (nowMs - lastStepChangeAt) >= 0 && (nowMs - lastStepChangeAt) < guardMs;
}

/**
 * Groups all completed After Salah rounds across the five prayers by Amal day
 * (3:00 AM local boundary), returning Today first and earlier dates descending,
 * along with calm lifetime counts per prayer and overall.
 */
export function groupHistoryByDay(state, now = new Date()) {
  const todayKey = amalDayKey(now);
  const all = [];
  const lifetimeByPrayer = {};
  let totalLifetime = 0;

  for (const p of PRAYERS) {
    const ps = state?.prayers?.[p];
    const cnt = Number.isSafeInteger(ps?.completedCyclesCount) && ps.completedCyclesCount >= 0 ? ps.completedCyclesCount : 0;
    lifetimeByPrayer[p] = cnt;
    totalLifetime += cnt;
    const hist = Array.isArray(ps?.history) ? ps.history : [];
    for (const h of hist) {
      if (!h || !isValidStamp(h.completedAt)) continue;
      all.push({
        cycleId: h.cycleId,
        prayer: p,
        startedAt: h.startedAt || h.completedAt,
        completedAt: h.completedAt,
        totalItems: Number.isInteger(h.totalItems) && h.totalItems > 0 ? h.totalItems : 5,
        dayKey: amalDayKey(new Date(h.completedAt)),
      });
    }
  }

  all.sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt));

  const today = [];
  const earlierMap = new Map();
  for (const entry of all) {
    if (entry.dayKey === todayKey) {
      today.push(entry);
    } else {
      const bucket = earlierMap.get(entry.dayKey) || [];
      bucket.push(entry);
      earlierMap.set(entry.dayKey, bucket);
    }
  }

  const earlier = [...earlierMap.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0))
    .map(([dayKey, entries]) => ({ dayKey, entries }));

  return {
    todayKey,
    today,
    earlier,
    lifetimeByPrayer,
    totalLifetime,
  };
}

