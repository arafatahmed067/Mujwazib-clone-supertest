import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PRAYERS } from '../js/services/tracker.js';
import { VERSION } from '../js/config.js';
import en from '../js/i18n/en.js';
import bn from '../js/i18n/bn.js';
import { createBackup, parseBackup } from '../js/services/backup.js';
import { collectUserData, restoreUserData, USER_DATA_KEYS } from '../js/services/user-data.js';
import {
  AFTER_SALAH_KEY,
  TASBIH_FATIMAH_TARGETS,
  TASBIH_FATIMAH_TOTAL,
  THREE_QULS_ORDER,
  amalDayKey,
  defaultAfterSalahState,
  sanitizeAfterSalah,
  rolloverStaleCycles,
  loadAfterSalahForDisplay,
  requiredReps,
  threeQulsTarget,
  prayerProgress,
  tapDhikrItem,
  undoDhikrTap,
  markItemComplete,
  confirmAlreadyRecited,
  reopenItem,
  undoCycleCompletion,
  tasbihFatimahStatus,
  setTasbihStep,
  incrementTasbihStep,
  decrementTasbihStep,
  undoTasbihStep,
  resetTasbihFatimah,
  confirmTasbihFatimah,
  threeQulsStatus,
  setThreeQulsIndex,
  incrementThreeQul,
  decrementThreeQul,
  completeThreeQuls,
  resetActiveCycle,
} from '../js/services/after-salah.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const dataset = JSON.parse(fs.readFileSync(path.join(root, 'data/after-salah-amals.json'), 'utf8'));

function makeMemoryStore() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
}

test('shared Amal dataset preserves exact religious content with no separate source field', () => {
  assert.equal(dataset.items.length, 5);
  const ids = dataset.items.map((x) => x.id);
  assert.deepEqual(ids, ['astaghfirullah', 'allahumma_antas_salam', 'tasbih_fatimah', 'ayat_al_kursi', 'three_quls']);

  // No separate source or reference field anywhere in the dataset
  for (const item of dataset.items) {
    assert.equal('source' in item, false, `item ${item.id} must not have a source field`);
    assert.equal('reference' in item, false, `item ${item.id} must not have a reference field`);
    assert.equal('references' in item, false, `item ${item.id} must not have a references field`);
  }

  // Exact Arabic text checks
  const astagh = dataset.items[0];
  assert.equal(astagh.arabic, 'أَسْتَغْفِرُ اللهَ');
  assert.equal(astagh.pronunciation_bn, 'আস্তাগফিরুল্লাহ');
  assert.equal(astagh.meaning_bn, 'আমি আল্লাহর কাছে ক্ষমা প্রার্থনা করছি');
  assert.equal(astagh.repetitions.default, 3);

  const salam = dataset.items[1];
  assert.equal(salam.arabic, 'اللَّهُمَّ أَنْتَ السَّلَامُ، وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ');
  assert.ok(salam.virtues_bn.includes('(সহিহ মুসলিম, হাদিস ৫৯১)'));

  // Tasbih Fatimah definitive sequence: 33 + 33 + 34 = 100
  const tb = dataset.items[2];
  assert.deepEqual(
    tb.sub_steps.map((s) => [s.id, s.target]),
    [['subhan', 33], ['hamd', 33], ['akbar', 34]]
  );
  assert.equal(TASBIH_FATIMAH_TARGETS.subhan + TASBIH_FATIMAH_TARGETS.hamd + TASBIH_FATIMAH_TARGETS.akbar, TASBIH_FATIMAH_TOTAL);
  assert.equal(TASBIH_FATIMAH_TOTAL, 100);
  assert.ok(tb.virtues_bn.includes('আল্লাহু আকবার — ৩৪ বার'));
  assert.ok(tb.virtues_bn.includes('রেফারেন্স: সহিহ বুখারি ৫৩৬১, সহিহ মুসলিম ২৭২৭।'));

  // Ayat al-Kursi points directly to 2:255
  const kursi = dataset.items[3];
  assert.equal(kursi.navigation_target.surah, 2);
  assert.equal(kursi.navigation_target.ayah, 255);
  assert.equal(kursi.arabic, null);
  assert.ok(kursi.virtues_bn.includes('সুনান আন-নাসাঈ ৯৮৪৮'));

  // Three Quls exact order: Al-Ikhlas (112) -> An-Nas (114) -> Al-Falaq (113)
  const quls = dataset.items[4];
  assert.deepEqual(THREE_QULS_ORDER.map((x) => x.surah), [112, 114, 113]);
  assert.deepEqual(quls.sub_steps.map((x) => x.surah), [112, 114, 113]);
  assert.equal(threeQulsTarget('fajr', dataset), 3);
  assert.equal(threeQulsTarget('maghrib', dataset), 3);
  assert.equal(threeQulsTarget('dhuhr', dataset), 1);
  assert.equal(threeQulsTarget('asr', dataset), 1);
  assert.equal(threeQulsTarget('isha', dataset), 1);
  assert.ok(quls.virtues_bn.includes('সুনান আবু দাউদ ১৫২৩'));
  assert.ok(quls.virtues_bn.includes('সুনান আন-নাসাঈ ১৩৩৬'));
});

test('all five prayers maintain completely independent trackers and counters', () => {
  let st = defaultAfterSalahState(new Date('2026-12-23T06:00:00Z'));

  // Progress Fajr only
  st = tapDhikrItem(st, 'fajr', 'astaghfirullah', dataset).state;
  st = tapDhikrItem(st, 'fajr', 'astaghfirullah', dataset).state;
  st = tapDhikrItem(st, 'fajr', 'astaghfirullah', dataset).state;
  assert.equal(prayerProgress(st, 'fajr', dataset).done, 1);

  for (const other of ['dhuhr', 'asr', 'maghrib', 'isha']) {
    assert.equal(prayerProgress(st, other, dataset).done, 0);
    assert.equal(st.prayers[other].completedCyclesCount, 0);
  }
});

test('automatic cycle completion is atomic, idempotent, and supports unlimited cycles', () => {
  let st = defaultAfterSalahState(new Date('2026-12-23T06:00:00Z'));

  const completeAllFor = (prayer, dayOffset) => {
    const now = new Date(Date.UTC(2026, 11, 23, 6, dayOffset, 0));
    st = markItemComplete(st, prayer, 'astaghfirullah', dataset, now).state;
    st = markItemComplete(st, prayer, 'allahumma_antas_salam', dataset, now).state;
    st = confirmTasbihFatimah(st, prayer, dataset, now).state;
    st = markItemComplete(st, prayer, 'ayat_al_kursi', dataset, now).state;
    const target = threeQulsTarget(prayer, dataset);
    for (const q of ['ikhlas', 'nas', 'falaq']) {
      for (let i = 0; i < target; i++) st = incrementThreeQul(st, prayer, q, dataset, now).state;
    }
    return completeThreeQuls(st, prayer, dataset, now);
  };

  // Run 6 consecutive Fajr cycles
  for (let c = 1; c <= 6; c++) {
    const res = completeAllFor('fajr', c);
    assert.equal(res.cycleCompleted, true);
    st = res.state;
    assert.equal(st.prayers.fajr.completedCyclesCount, c);
    assert.equal(st.prayers.fajr.history.length, c);
    assert.equal(prayerProgress(st, 'fajr', dataset).done, 0);
  }

  // Repeated completion on same item cannot double-count
  const dup = completeThreeQuls(st, 'fajr', dataset);
  assert.equal(dup.ok, false);
  assert.equal(dup.cycleCompleted, false);
  assert.equal(st.prayers.fajr.completedCyclesCount, 6);

  // Other prayers remain 0
  for (const other of ['dhuhr', 'asr', 'maghrib', 'isha']) {
    assert.equal(st.prayers[other].completedCyclesCount, 0);
    assert.equal(st.prayers[other].history.length, 0);
  }

  // Sanitizer guards against corrupt state reusing a completed cycle ID
  const corrupt = JSON.parse(JSON.stringify(st));
  const oldId = corrupt.prayers.fajr.history[0].cycleId;
  corrupt.prayers.fajr.activeCycle.id = oldId;
  const fixed = sanitizeAfterSalah(corrupt);
  assert.notEqual(fixed.prayers.fajr.activeCycle.id, oldId);
  assert.equal(fixed.prayers.fajr.completedCyclesCount, 6);
});

test('manual reset clears ONLY active cycle progress and never alters counter or history', () => {
  let st = defaultAfterSalahState(new Date('2026-12-23T06:00:00Z'));

  // Complete 1 full Dhuhr cycle first
  st = markItemComplete(st, 'dhuhr', 'astaghfirullah', dataset).state;
  st = markItemComplete(st, 'dhuhr', 'allahumma_antas_salam', dataset).state;
  st = confirmTasbihFatimah(st, 'dhuhr', dataset).state;
  st = markItemComplete(st, 'dhuhr', 'ayat_al_kursi', dataset).state;
  for (const q of ['ikhlas', 'nas', 'falaq']) st = incrementThreeQul(st, 'dhuhr', q, dataset).state;
  st = completeThreeQuls(st, 'dhuhr', dataset).state;
  assert.equal(st.prayers.dhuhr.completedCyclesCount, 1);

  // Do partial progress in cycle #2 (and partial Asr progress)
  st = markItemComplete(st, 'dhuhr', 'astaghfirullah', dataset).state;
  st = incrementTasbihStep(st, 'dhuhr', 'subhan');
  st = incrementThreeQul(st, 'dhuhr', 'ikhlas', dataset).state;
  st = markItemComplete(st, 'asr', 'astaghfirullah', dataset).state;

  // Manual reset on Dhuhr
  st = resetActiveCycle(st, 'dhuhr');
  assert.equal(prayerProgress(st, 'dhuhr', dataset).done, 0);
  assert.equal(st.prayers.dhuhr.activeCycle.tasbih.subhan, 0);
  assert.equal(st.prayers.dhuhr.activeCycle.threeQuls.ikhlas, 0);
  assert.equal(st.prayers.dhuhr.completedCyclesCount, 1);
  assert.equal(st.prayers.dhuhr.history.length, 1);

  // Asr must be completely unaffected
  assert.equal(prayerProgress(st, 'asr', dataset).done, 1);
});

test('undo within active cycle reopens item without altering cycle count or history', () => {
  let st = defaultAfterSalahState();
  st = tapDhikrItem(st, 'maghrib', 'astaghfirullah', dataset).state;
  assert.equal(st.prayers.maghrib.activeCycle.itemCounts.astaghfirullah, 1);
  st = undoDhikrTap(st, 'maghrib', 'astaghfirullah');
  assert.equal(st.prayers.maghrib.activeCycle.itemCounts.astaghfirullah, 0);

  st = markItemComplete(st, 'maghrib', 'allahumma_antas_salam', dataset).state;
  assert.equal(prayerProgress(st, 'maghrib', dataset).done, 1);
  st = reopenItem(st, 'maghrib', 'allahumma_antas_salam');
  assert.equal(prayerProgress(st, 'maghrib', dataset).done, 0);
  assert.equal(st.prayers.maghrib.completedCyclesCount, 0);
});

test('Tasbih Fatimah uses 33+33+34 sequence, preserves partial progress, and requires explicit confirm', () => {
  let st = defaultAfterSalahState();
  for (let i = 0; i < 33; i++) st = incrementTasbihStep(st, 'fajr', 'subhan');
  st = setTasbihStep(st, 'fajr', 1);
  for (let i = 0; i < 33; i++) st = incrementTasbihStep(st, 'fajr', 'hamd');
  st = setTasbihStep(st, 'fajr', 2);
  for (let i = 0; i < 33; i++) st = incrementTasbihStep(st, 'fajr', 'akbar');

  // 99/100 is not complete yet
  let ts = tasbihFatimahStatus(st.prayers.fajr.activeCycle.tasbih);
  assert.equal(ts.total, 99);
  assert.equal(ts.allCountsMet, false);
  assert.equal(st.prayers.fajr.activeCycle.completedItems.tasbih_fatimah, undefined);

  // 34th Allahu Akbar completes counts (100/100) but STILL does not auto-complete Amal
  st = incrementTasbihStep(st, 'fajr', 'akbar');
  st = incrementTasbihStep(st, 'fajr', 'akbar'); // clamped at 34
  ts = tasbihFatimahStatus(st.prayers.fajr.activeCycle.tasbih);
  assert.equal(ts.akbar, 34);
  assert.equal(ts.total, 100);
  assert.equal(ts.allCountsMet, true);
  assert.equal(st.prayers.fajr.activeCycle.completedItems.tasbih_fatimah, undefined);

  // Undo decrements by 1 and clears confirmed
  st = decrementTasbihStep(st, 'fajr', 'akbar');
  assert.equal(tasbihFatimahStatus(st.prayers.fajr.activeCycle.tasbih).total, 99);
  st = incrementTasbihStep(st, 'fajr', 'akbar');

  // Explicit confirmation marks complete
  const res = confirmTasbihFatimah(st, 'fajr', dataset);
  assert.equal(res.state.prayers.fajr.activeCycle.completedItems.tasbih_fatimah, true);

  // Reset Tasbih Fatimah resets only Tasbih sub-steps
  st = resetTasbihFatimah(res.state, 'fajr');
  assert.equal(tasbihFatimahStatus(st.prayers.fajr.activeCycle.tasbih).total, 0);
  assert.equal(st.prayers.fajr.activeCycle.completedItems.tasbih_fatimah, undefined);
});

test('Three Quls enforces prayer-specific counts, order, and backtracking', () => {
  let st = defaultAfterSalahState();
  assert.equal(threeQulsTarget('fajr', dataset), 3);
  assert.equal(threeQulsTarget('dhuhr', dataset), 1);

  // Partially complete Fajr: Ikhlas 2/3, jump to An-Nas 1/3, backtrack to Ikhlas
  st = incrementThreeQul(st, 'fajr', 'ikhlas', dataset).state;
  st = incrementThreeQul(st, 'fajr', 'ikhlas', dataset).state;
  st = setThreeQulsIndex(st, 'fajr', 1);
  st = incrementThreeQul(st, 'fajr', 'nas', dataset).state;
  st = setThreeQulsIndex(st, 'fajr', 0);

  let qst = threeQulsStatus(st.prayers.fajr.activeCycle.threeQuls, 'fajr', dataset);
  assert.equal(qst.steps[0].count, 2);
  assert.equal(qst.steps[1].count, 1);
  assert.equal(qst.allMet, false);
  assert.equal(completeThreeQuls(st, 'fajr', dataset).ok, false);

  // Finish remaining counts
  st = incrementThreeQul(st, 'fajr', 'ikhlas', dataset).state;
  st = incrementThreeQul(st, 'fajr', 'nas', dataset).state;
  st = incrementThreeQul(st, 'fajr', 'nas', dataset).state;
  st = incrementThreeQul(st, 'fajr', 'falaq', dataset).state;
  st = incrementThreeQul(st, 'fajr', 'falaq', dataset).state;
  st = incrementThreeQul(st, 'fajr', 'falaq', dataset).state;

  const done = completeThreeQuls(st, 'fajr', dataset);
  assert.equal(done.ok, true);
  assert.equal(done.state.prayers.fajr.activeCycle.completedItems.three_quls, true);
  assert.equal(decrementThreeQul(done.state, 'fajr', 'falaq').prayers.fajr.activeCycle.completedItems.three_quls, undefined);
});

test('backup & restore roundtrips afterSalah cleanly and accepts older backups without it', () => {
  const store = makeMemoryStore();
  let st = defaultAfterSalahState();
  st = markItemComplete(st, 'isha', 'astaghfirullah', dataset).state;
  st = markItemComplete(st, 'isha', 'allahumma_antas_salam', dataset).state;
  store.setItem(AFTER_SALAH_KEY, JSON.stringify(st));
  assert.equal(USER_DATA_KEYS.afterSalah, AFTER_SALAH_KEY);

  const collected = collectUserData(store);
  assert.ok(collected.afterSalah);
  const backup = createBackup({ theme: 'emerald', language: 'bn', palette: 'green' }, [], undefined, undefined, collected);
  const parsed = parseBackup(JSON.stringify(backup));
  assert.equal(parsed.userData.afterSalah.prayers.isha.activeCycle.completedItems.astaghfirullah, true);

  const targetStore = makeMemoryStore();
  const res = restoreUserData(parsed.userData, targetStore);
  assert.equal(res.ok, true);
  const restored = JSON.parse(targetStore.getItem(AFTER_SALAH_KEY));
  assert.equal(restored.prayers.isha.activeCycle.completedItems.allahumma_antas_salam, true);

  // Legacy backup without userData.afterSalah restores cleanly
  const legacy = {
    app: 'muwazib',
    backupVersion: 4,
    schemaVersion: 2,
    settings: { theme: 'ivory', language: 'en', palette: 'green' },
    records: [],
    userData: {},
  };
  const parsedLegacy = parseBackup(JSON.stringify(legacy));
  assert.equal(parsedLegacy.userData.afterSalah, undefined);
});

test('Phase 1.2: guided Tasbih Undo removes only session-added counts and steps back cleanly', () => {
  let st = defaultAfterSalahState();

  // At guided total 0, undo is a complete no-op
  const empty = undoTasbihStep(st, 'fajr');
  assert.equal(empty.undone, false);
  assert.equal(empty.hadSessionCount, false);
  assert.equal(tasbihFatimahStatus(empty.state.prayers.fajr.activeCycle.tasbih).total, 0);

  // Fill SubhanAllah to 33 using trackSession: true, then advance to Alhamdulillah (0)
  for (let i = 0; i < 33; i++) {
    st = incrementTasbihStep(st, 'fajr', 'subhan', undefined, { trackSession: true });
  }
  st = setTasbihStep(st, 'fajr', 1);
  assert.equal(st.prayers.fajr.activeCycle.tasbih.subhan, 33);
  assert.equal(st.prayers.fajr.activeCycle.tasbih.hamd, 0);
  assert.equal(st.prayers.fajr.activeCycle.tasbih.currentStep, 1);
  assert.equal(st.prayers.fajr.activeCycle.tasbih.sessionAdded.subhan, 33);

  // Undo at hamd=0 steps back to subhan=32 and signals hadSessionCount=true
  const back = undoTasbihStep(st, 'fajr');
  assert.equal(back.undone, true);
  assert.equal(back.stepKey, 'subhan');
  assert.equal(back.stepIdx, 0);
  assert.equal(back.hadSessionCount, true);
  assert.equal(back.state.prayers.fajr.activeCycle.tasbih.subhan, 32);
  assert.equal(back.state.prayers.fajr.activeCycle.tasbih.currentStep, 0);
  assert.equal(back.state.prayers.fajr.activeCycle.tasbih.sessionAdded.subhan, 32);

  // Legacy/untracked guided counts (no sessionAdded) MUST NOT touch normal Tasbih
  let legacy = defaultAfterSalahState();
  legacy = incrementTasbihStep(legacy, 'asr', 'subhan');
  legacy = incrementTasbihStep(legacy, 'asr', 'subhan');
  const legacyUndo = undoTasbihStep(legacy, 'asr');
  assert.equal(legacyUndo.undone, true);
  assert.equal(legacyUndo.hadSessionCount, false);
  assert.equal(legacyUndo.state.prayers.asr.activeCycle.tasbih.subhan, 1);

  // Resetting Tasbih Fatimah clears sessionAdded as well
  const reset = resetTasbihFatimah(back.state, 'fajr');
  assert.equal(reset.prayers.fajr.activeCycle.tasbih.sessionAdded, undefined);
  assert.equal(tasbihFatimahStatus(reset.prayers.fajr.activeCycle.tasbih).total, 0);
});

test('Phase 1.3: Amal day rolls over at 3:00 AM local time without wiping history or open sessions', () => {
  // Local timestamps: 2026-12-23 23:30 vs 2026-12-24 00:30 vs 02:59 vs 03:00
  const lateNight = new Date(2026, 11, 23, 23, 30, 0);
  const afterMidnight = new Date(2026, 11, 24, 0, 30, 0);
  const beforeReset = new Date(2026, 11, 24, 2, 59, 0);
  const atReset = new Date(2026, 11, 24, 3, 0, 0);

  assert.equal(amalDayKey(lateNight), '2026-12-23');
  assert.equal(amalDayKey(afterMidnight), '2026-12-23');
  assert.equal(amalDayKey(beforeReset), '2026-12-23');
  assert.equal(amalDayKey(atReset), '2026-12-24');

  // Complete 1 Isha cycle + start partial progress on Isha & Fajr at 23:30
  let st = defaultAfterSalahState(lateNight);
  st = markItemComplete(st, 'isha', 'astaghfirullah', dataset, lateNight).state;
  st = markItemComplete(st, 'isha', 'allahumma_antas_salam', dataset, lateNight).state;
  st = confirmTasbihFatimah(st, 'isha', dataset, lateNight).state;
  st = markItemComplete(st, 'isha', 'ayat_al_kursi', dataset, lateNight).state;
  for (const q of ['ikhlas', 'nas', 'falaq']) st = incrementThreeQul(st, 'isha', q, dataset, lateNight).state;
  st = completeThreeQuls(st, 'isha', dataset, lateNight).state;
  assert.equal(st.prayers.isha.completedCyclesCount, 1);

  // Add unfinished progress to Isha and Fajr
  st = markItemComplete(st, 'isha', 'astaghfirullah', dataset, lateNight).state;
  st = markItemComplete(st, 'fajr', 'astaghfirullah', dataset, lateNight).state;

  // At 00:30 AM (still same Amal day), nothing resets
  const stay = rolloverStaleCycles(st, afterMidnight);
  assert.equal(stay.changed, false);
  assert.equal(prayerProgress(stay.state, 'isha', dataset).done, 1);
  assert.equal(prayerProgress(stay.state, 'fajr', dataset).done, 1);

  // At 03:00 AM with Isha actively open (protected), only Fajr resets; Isha stays safe
  const partial = rolloverStaleCycles(st, atReset, { protectPrayers: ['isha'] });
  assert.equal(partial.changed, true);
  assert.deepEqual(partial.resetPrayers, ['fajr']);
  assert.equal(prayerProgress(partial.state, 'fajr', dataset).done, 0);
  assert.equal(prayerProgress(partial.state, 'isha', dataset).done, 1);

  // Without protection, Isha unfinished progress resets while completed count & history remain untouched
  const store = makeMemoryStore();
  store.setItem(AFTER_SALAH_KEY, JSON.stringify(partial.state));
  const displayed = loadAfterSalahForDisplay(store, atReset);
  assert.equal(prayerProgress(displayed, 'isha', dataset).done, 0);
  assert.equal(displayed.prayers.isha.completedCyclesCount, 1);
  assert.equal(displayed.prayers.isha.history.length, 1);

  // Legacy activeCycle without amalDay derives its day from startedAt
  const legacy = JSON.parse(JSON.stringify(st));
  delete legacy.prayers.isha.activeCycle.amalDay;
  legacy.prayers.isha.activeCycle.startedAt = lateNight.toISOString();
  const legacyRolled = rolloverStaleCycles(legacy, atReset);
  assert.equal(legacyRolled.changed, true);
  assert.equal(prayerProgress(legacyRolled.state, 'isha', dataset).done, 0);
  assert.equal(legacyRolled.state.prayers.isha.completedCyclesCount, 1);
});

test('Phase 1.4: Undo last step restores exact cycle state and removes only the one new history entry', () => {
  const t1 = new Date('2026-12-23T06:00:00Z');
  const t2 = new Date('2026-12-23T07:00:00Z');
  let st = defaultAfterSalahState(t1);

  // Complete cycle #1 first
  st = markItemComplete(st, 'dhuhr', 'astaghfirullah', dataset, t1).state;
  st = markItemComplete(st, 'dhuhr', 'allahumma_antas_salam', dataset, t1).state;
  st = confirmTasbihFatimah(st, 'dhuhr', dataset, t1).state;
  st = markItemComplete(st, 'dhuhr', 'ayat_al_kursi', dataset, t1).state;
  for (const q of ['ikhlas', 'nas', 'falaq']) st = incrementThreeQul(st, 'dhuhr', q, dataset, t1).state;
  st = completeThreeQuls(st, 'dhuhr', dataset, t1).state;
  assert.equal(st.prayers.dhuhr.completedCyclesCount, 1);
  const firstCycleId = st.prayers.dhuhr.history[0].cycleId;

  // Cycle #2: leave Astaghfirullah as the final tap (at 2/3)
  st = markItemComplete(st, 'dhuhr', 'allahumma_antas_salam', dataset, t2).state;
  st = confirmTasbihFatimah(st, 'dhuhr', dataset, t2).state;
  st = markItemComplete(st, 'dhuhr', 'ayat_al_kursi', dataset, t2).state;
  for (const q of ['ikhlas', 'nas', 'falaq']) st = incrementThreeQul(st, 'dhuhr', q, dataset, t2).state;
  st = completeThreeQuls(st, 'dhuhr', dataset, t2).state;
  st = tapDhikrItem(st, 'dhuhr', 'astaghfirullah', dataset, t2).state;
  st = tapDhikrItem(st, 'dhuhr', 'astaghfirullah', dataset, t2).state;
  assert.equal(st.prayers.dhuhr.activeCycle.itemCounts.astaghfirullah, 2);

  // Final tap auto-completes cycle #2 and returns an undoSnapshot
  const fin = tapDhikrItem(st, 'dhuhr', 'astaghfirullah', dataset, t2);
  assert.equal(fin.cycleCompleted, true);
  assert.ok(fin.undoSnapshot);
  assert.equal(fin.state.prayers.dhuhr.completedCyclesCount, 2);
  assert.equal(fin.state.prayers.dhuhr.history.length, 2);

  // Undo last step restores exact state right before tap #3
  const undone = undoCycleCompletion(fin.state, fin.undoSnapshot, t2);
  assert.equal(undone.undone, true);
  assert.equal(undone.state.prayers.dhuhr.completedCyclesCount, 1);
  assert.equal(undone.state.prayers.dhuhr.history.length, 1);
  assert.equal(undone.state.prayers.dhuhr.history[0].cycleId, firstCycleId);
  assert.equal(undone.state.prayers.dhuhr.activeCycle.itemCounts.astaghfirullah, 2);
  assert.equal(undone.state.prayers.dhuhr.activeCycle.completedItems.astaghfirullah, undefined);
  assert.equal(prayerProgress(undone.state, 'dhuhr', dataset).done, 4);

  // Calling Undo a second time is idempotent and never double-decrements
  const twice = undoCycleCompletion(undone.state, fin.undoSnapshot, t2);
  assert.equal(twice.undone, false);
  assert.equal(twice.state.prayers.dhuhr.completedCyclesCount, 1);
  assert.equal(twice.state.prayers.dhuhr.history.length, 1);
});

test('Phase 1.5: confirmAlreadyRecited marks Tasbih Fatimah and Three Quls done without fabricating counts', () => {
  let st = defaultAfterSalahState();
  const tb = confirmAlreadyRecited(st, 'fajr', 'tasbih_fatimah', dataset);
  assert.equal(tb.state.prayers.fajr.activeCycle.completedItems.tasbih_fatimah, true);
  assert.equal(tb.state.prayers.fajr.activeCycle.tasbih.confirmed, true);
  assert.equal(tb.state.prayers.fajr.activeCycle.tasbih.subhan, 0);
  assert.equal(tb.state.prayers.fajr.activeCycle.tasbih.hamd, 0);
  assert.equal(tb.state.prayers.fajr.activeCycle.tasbih.akbar, 0);

  const quls = confirmAlreadyRecited(tb.state, 'fajr', 'three_quls', dataset);
  assert.equal(quls.state.prayers.fajr.activeCycle.completedItems.three_quls, true);
  assert.equal(quls.state.prayers.fajr.activeCycle.threeQuls.ikhlas, 0);
  assert.equal(quls.state.prayers.fajr.activeCycle.threeQuls.nas, 0);
  assert.equal(quls.state.prayers.fajr.activeCycle.threeQuls.falaq, 0);

  // Complete remaining items via confirmAlreadyRecited as final step -> returns undoSnapshot
  st = markItemComplete(quls.state, 'fajr', 'astaghfirullah', dataset).state;
  st = markItemComplete(st, 'fajr', 'allahumma_antas_salam', dataset).state;
  const last = markItemComplete(st, 'fajr', 'ayat_al_kursi', dataset);
  assert.equal(last.cycleCompleted, true);
  assert.ok(last.undoSnapshot);
  assert.equal(last.state.prayers.fajr.completedCyclesCount, 1);
});

test('EN/BN key parity, version 0.30.1, upgrade-26.css ordering, and SW precache', () => {
  assert.equal(VERSION, '0.30.1');
  const enKeys = Object.keys(en).sort();
  const bnKeys = Object.keys(bn).sort();
  assert.deepEqual(enKeys, bnKeys);

  const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(indexHtml.indexOf('css/upgrade-25.css') < indexHtml.indexOf('css/upgrade-26.css'));

  const sw = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');
  assert.ok(sw.includes("muwazib-shell-0.30.1"));
  for (const rel of ['data/after-salah-amals.json', 'js/services/after-salah.js', 'js/modules/after-salah.js', 'css/upgrade-26.css']) {
    assert.ok(sw.includes(`'${rel}'`), `SW missing ${rel}`);
    assert.ok(fs.existsSync(path.join(root, rel)), `Disk missing ${rel}`);
  }
});
