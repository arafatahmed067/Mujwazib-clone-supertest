import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { VERSION } from '../js/config.js';
import en from '../js/i18n/en.js';
import bn from '../js/i18n/bn.js';
import * as hifz from '../js/services/hifz.js';
import {
  USER_DATA_KEYS,
  validateUserData,
  collectUserData,
  restoreUserData,
  findAbsentUserDataKeys,
  removeUserDataKeys,
} from '../js/services/user-data.js';
import { buildActivityIndex } from '../js/services/activity.js';

const root = new URL('../', import.meta.url);

function memStore(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    keys: () => [...map.keys()],
  };
}

test('0.22.0: version and SW cache bumped and hifz.js precached', () => {
  assert.equal(VERSION, '0.24.0');
  const sw = readFileSync(new URL('service-worker.js', root), 'utf8');
  assert.ok(sw.includes('muwazib-shell-0.24.0'));
  assert.ok(sw.includes("'js/services/hifz.js'"));
});

test('0.22.0: defaultHifz starts empty with testMode OFF', () => {
  const d = hifz.defaultHifz();
  assert.equal(d.v, 1);
  assert.equal(d.testMode, false);
  assert.deepEqual(d.items, {});
});

test('0.22.0: hifz.js exports no suggestion, recommendation, or auto-assign helpers', () => {
  const bad = Object.keys(hifz).filter((k) => /suggest|recommend|assign|preselect|autocomplete|automark/i.test(k));
  assert.deepEqual(bad, []);
});

test('0.22.0: isValidAyah checks real Surah boundaries', () => {
  assert.equal(hifz.isValidAyah(1, 1), true);
  assert.equal(hifz.isValidAyah(1, 7), true);
  assert.equal(hifz.isValidAyah(1, 8), false);
  assert.equal(hifz.isValidAyah(2, 286), true);
  assert.equal(hifz.isValidAyah(2, 287), false);
  assert.equal(hifz.isValidAyah(114, 6), true);
  assert.equal(hifz.isValidAyah(115, 1), false);
  assert.equal(hifz.isValidAyah(0, 1), false);
  assert.equal(hifz.isValidAyah(1, 0), false);
});

test('0.22.0: sanitizeHifz rejects malformed shapes and cleans bad items', () => {
  assert.equal(hifz.sanitizeHifz(null), null);
  assert.equal(hifz.sanitizeHifz('bad'), null);
  assert.equal(hifz.sanitizeHifz([]), null);

  const manyReviews = Array.from({ length: 80 }, (_, i) => ({ day: '2026-01-01', recalled: i % 2 === 0 }));
  const clean = hifz.sanitizeHifz({
    v: 1,
    testMode: true,
    items: {
      '1:1': { surah: 1, ayah: 1, status: 'memorized', addedOn: '2026-01-01', memorizedOn: '2026-01-02', countedOn: '2026-01-02', stage: 99, nextDue: '2026-02-01', snoozedUntil: 'not-a-date', reviews: manyReviews },
      '1:99': { surah: 1, ayah: 99, status: 'learning' }, // out of range
      'bad-key': { surah: 2, ayah: 1, status: 'learning' }, // key mismatch
      '999:1': { surah: 999, ayah: 1, status: 'learning' }, // invalid surah
    },
  });
  assert.ok(clean);
  assert.equal(clean.testMode, true);
  assert.deepEqual(Object.keys(clean.items), ['1:1']);
  assert.equal(clean.items['1:1'].stage, 0);
  assert.equal(clean.items['1:1'].snoozedUntil, null);
  assert.equal(clean.items['1:1'].reviews.length, 60);
});

test('0.22.0: addRange enforces bounds, 50-ayah cap, and skips duplicates', () => {
  let state = hifz.defaultHifz();
  const bad1 = hifz.addRange(state, 2, 10, 5, '2026-05-01');
  assert.equal(bad1.error, 'invalid_range');
  assert.equal(bad1.added, 0);

  const bad2 = hifz.addRange(state, 1, 1, 8, '2026-05-01');
  assert.equal(bad2.error, 'invalid_range');

  const tooBig = hifz.addRange(state, 2, 1, 51, '2026-05-01');
  assert.equal(tooBig.error, 'range_too_large');
  assert.equal(tooBig.added, 0);

  const ok50 = hifz.addRange(state, 2, 1, 50, '2026-05-01');
  assert.equal(ok50.error, null);
  assert.equal(ok50.added, 50);
  assert.equal(ok50.skipped, 0);
  state = ok50.data;

  const overlap = hifz.addRange(state, 2, 48, 52, '2026-05-02');
  assert.equal(overlap.error, null);
  assert.equal(overlap.added, 2);
  assert.equal(overlap.skipped, 3);
});

test('0.22.0: review schedule advances through [1,3,7,14,30] across month/year/leap boundaries', () => {
  let state = hifz.defaultHifz();
  // Confirm on Dec 31 -> due Jan 1 next year
  state = hifz.confirmMemorized(state, 1, 1, '2025-12-31').data;
  assert.equal(state.items['1:1'].stage, 0);
  assert.equal(state.items['1:1'].nextDue, '2026-01-01');

  // Stage 0 -> 1 (+3 days)
  state = hifz.reviewResult(state, 1, 1, true, '2026-01-01').data;
  assert.equal(state.items['1:1'].stage, 1);
  assert.equal(state.items['1:1'].nextDue, '2026-01-04');

  // Stage 1 -> 2 (+7 days)
  state = hifz.reviewResult(state, 1, 1, true, '2026-01-04').data;
  assert.equal(state.items['1:1'].stage, 2);
  assert.equal(state.items['1:1'].nextDue, '2026-01-11');

  // Stage 2 -> 3 (+14 days)
  state = hifz.reviewResult(state, 1, 1, true, '2026-01-11').data;
  assert.equal(state.items['1:1'].stage, 3);
  assert.equal(state.items['1:1'].nextDue, '2026-01-25');

  // Stage 3 -> 4 (+30 days, crosses Jan -> Feb)
  state = hifz.reviewResult(state, 1, 1, true, '2026-01-25').data;
  assert.equal(state.items['1:1'].stage, 4);
  assert.equal(state.items['1:1'].nextDue, '2026-02-24');

  // Stage 4 -> 5 (+30 days, crosses Feb non-leap -> Mar)
  state = hifz.reviewResult(state, 1, 1, true, '2026-02-24').data;
  assert.equal(state.items['1:1'].stage, 5);
  assert.equal(state.items['1:1'].nextDue, '2026-03-26');

  // Stage 5 repeats +30 days
  state = hifz.reviewResult(state, 1, 1, true, '2026-03-26').data;
  assert.equal(state.items['1:1'].stage, 5);
  assert.equal(state.items['1:1'].nextDue, '2026-04-25');

  // Leap year Feb 28 + 1 -> Feb 29
  const leap = hifz.confirmMemorized(hifz.defaultHifz(), 112, 1, '2024-02-28').data;
  assert.equal(leap.items['112:1'].nextDue, '2024-02-29');
});

test('0.22.0: countedOn never double-counts across undo, re-confirm, reset, snooze, and remove', () => {
  let state = hifz.defaultHifz();
  state = hifz.add(state, 112, 1, '2026-06-01').data;
  assert.equal(state.items['112:1'].countedOn, null);

  state = hifz.confirmMemorized(state, 112, 1, '2026-06-02').data;
  assert.equal(state.items['112:1'].countedOn, '2026-06-02');
  assert.equal(hifz.countedByDayMap(state).get('2026-06-02'), 1);

  // Undo keeps countedOn
  state = hifz.undoConfirm(state, 112, 1).data;
  assert.equal(state.items['112:1'].status, 'learning');
  assert.equal(state.items['112:1'].countedOn, '2026-06-02');

  // Re-confirm on later date keeps original countedOn
  state = hifz.confirmMemorized(state, 112, 1, '2026-06-10').data;
  assert.equal(state.items['112:1'].countedOn, '2026-06-02');
  assert.equal(hifz.countedByDayMap(state).get('2026-06-02'), 1);
  assert.equal(hifz.countedByDayMap(state).get('2026-06-10'), undefined);

  // "I need more practice" resets to learning + stage 0 + tomorrow, keeps countedOn
  state = hifz.reviewResult(state, 112, 1, false, '2026-06-11').data;
  assert.equal(state.items['112:1'].status, 'learning');
  assert.equal(state.items['112:1'].stage, 0);
  assert.equal(state.items['112:1'].nextDue, '2026-06-12');
  assert.equal(state.items['112:1'].countedOn, '2026-06-02');

  // Snooze keeps status and countedOn
  state = hifz.snooze(state, 112, 1, 1, '2026-06-12').data;
  assert.equal(state.items['112:1'].snoozedUntil, '2026-06-13');
  assert.equal(state.items['112:1'].countedOn, '2026-06-02');

  // Remove deletes active entry and returns removedItem preserving countedOn
  const rem = hifz.remove(state, 112, 1);
  assert.equal(rem.removed, true);
  assert.equal(rem.data.items['112:1'], undefined);
  assert.equal(rem.removedItem.countedOn, '2026-06-02');
});

test('0.22.0: dueList orders oldest-due first, respects limit and snooze', () => {
  let state = hifz.defaultHifz();
  for (let a = 1; a <= 12; a++) {
    const day = `2026-03-${String(a).padStart(2, '0')}`;
    state = hifz.confirmMemorized(state, 2, a, day).data;
  }
  // Snooze the oldest (2:1, due 2026-03-02) until 2026-03-25
  state = hifz.snooze(state, 2, 1, 5, '2026-03-20').data;

  const due10 = hifz.dueList(state, '2026-03-20', 10);
  assert.equal(due10.length, 10);
  assert.equal(`${due10[0].surah}:${due10[0].ayah}`, '2:2');
  assert.equal(due10[0].nextDue, '2026-03-03');

  const allDue = hifz.dueList(state, '2026-03-20');
  assert.equal(allDue.length, 11);
  assert.equal(hifz.counts(state, '2026-03-20').due, 11);

  // After snooze expires on 2026-03-25, 2:1 appears first again
  const after = hifz.dueList(state, '2026-03-25');
  assert.equal(`${after[0].surah}:${after[0].ayah}`, '2:1');
});

test('0.22.0: perSurahProgress calculates ratio and allMarked accurately', () => {
  let state = hifz.defaultHifz();
  // Surah 112 has 4 ayahs
  for (let a = 1; a <= 3; a++) state = hifz.confirmMemorized(state, 112, a, '2026-04-01').data;
  let prog = hifz.perSurahProgress(state);
  assert.equal(prog.length, 1);
  assert.equal(prog[0].surah, 112);
  assert.equal(prog[0].memorized, 3);
  assert.equal(prog[0].total, 4);
  assert.equal(prog[0].allMarked, false);

  state = hifz.confirmMemorized(state, 112, 4, '2026-04-02').data;
  prog = hifz.perSurahProgress(state);
  assert.equal(prog[0].memorized, 4);
  assert.equal(prog[0].allMarked, true);
});

test('0.22.0: backup round-trip includes hifz and legacy payloads without hifz still validate', () => {
  assert.equal(USER_DATA_KEYS.hifz, hifz.HIFZ_KEY);

  // Legacy backup (v1–v4) without hifz field still passes validation
  assert.deepEqual(validateUserData({}), {});
  assert.deepEqual(validateUserData({ hadithLang: 'bn' }), { hadithLang: 'bn' });

  let state = hifz.defaultHifz();
  state = hifz.setTestMode(state, true);
  state = hifz.confirmMemorized(state, 1, 1, '2026-07-01').data;

  const srcStore = memStore({ [hifz.HIFZ_KEY]: JSON.stringify(state) });
  const collected = collectUserData(srcStore);
  assert.ok(collected.hifz);
  assert.equal(collected.hifz.testMode, true);
  assert.equal(collected.hifz.items['1:1'].countedOn, '2026-07-01');

  const dstStore = memStore();
  const absent = findAbsentUserDataKeys(collected, dstStore);
  assert.ok(absent.includes('hifz'));

  const res = restoreUserData(collected, dstStore);
  assert.equal(res.ok, true);
  assert.ok(res.restored.includes('hifz'));
  assert.equal(JSON.parse(dstStore.getItem(hifz.HIFZ_KEY)).items['1:1'].countedOn, '2026-07-01');

  const undo = removeUserDataKeys(absent, dstStore);
  assert.ok(undo.removed.includes('hifz'));
  assert.equal(dstStore.getItem(hifz.HIFZ_KEY), null);
});

test('0.22.0: activity.js exposes hifz count without mutating otherTotal', () => {
  const prevLS = globalThis.localStorage;
  let state = hifz.confirmMemorized(hifz.defaultHifz(), 1, 1, '2026-08-01').data;
  state = hifz.confirmMemorized(state, 1, 2, '2026-08-01').data;
  globalThis.localStorage = memStore({ [hifz.HIFZ_KEY]: JSON.stringify(state) });
  try {
    const getAct = buildActivityIndex({ onTimeCount: () => 5, qadaCount: () => 0, missedCount: () => 0 });
    const day = getAct('2026-08-01');
    assert.equal(day.hifz, 2);
    assert.equal(day.otherTotal, 0);
    assert.equal(getAct('2026-08-02').hifz, 0);
  } finally {
    globalThis.localStorage = prevLS;
  }
});

test('0.22.0: static UI safety — zero <nav> under js/, offline-only text lookup, calm copy', () => {
  const walk = (d) => readdirSync(new URL(d + '/', root), { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]));
  const navHits = walk('js').filter((f) => f.endsWith('.js') && /<nav[\s>]/i.test(readFileSync(new URL(f, root), 'utf8')));
  assert.deepEqual(navHits, []);

  const view = readFileSync(new URL('js/quran-reading/view.js', root), 'utf8');
  assert.ok(view.includes('rd-subtabs rd-quran-tabs'));
  assert.ok(view.includes('readKey(`read:surah:${s}`)'));
  assert.ok(view.includes('data-rd="hf-toggle"'));
  assert.ok(view.includes('data-rd="hf-add-range"'));

  const hfEnKeys = Object.keys(en).filter((k) => k.startsWith('hf_'));
  const hfBnKeys = Object.keys(bn).filter((k) => k.startsWith('hf_'));
  assert.deepEqual(hfBnKeys.sort(), hfEnKeys.sort());
  for (const k of hfEnKeys) {
    assert.doesNotMatch(en[k], /\b(failed|failure|score|points|penalty|guilty|required)\b/i, `Tone check failed for ${k}: ${en[k]}`);
  }
});
