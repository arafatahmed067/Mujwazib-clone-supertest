import test from 'node:test';
import assert from 'node:assert/strict';
import * as hifz from '../js/services/hifz.js';
import en from '../js/i18n/en.js';
import bn from '../js/i18n/bn.js';
import {
  collectUserData,
  restoreUserData,
  validateUserData,
} from '../js/services/user-data.js';

function memStore(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

test('0.22.1 Fix 1: confirm -> remove -> countedByDayMap and countedToday still count it', () => {
  let state = hifz.confirmMemorized(hifz.defaultHifz(), 112, 1, '2026-09-01').data;
  assert.equal(state.counted['112:1'], '2026-09-01');
  assert.equal(hifz.counts(state, '2026-09-01').countedToday, 1);

  const rem = hifz.remove(state, 112, 1);
  assert.equal(rem.removed, true);
  assert.equal(rem.data.items['112:1'], undefined);
  assert.equal(rem.data.counted['112:1'], '2026-09-01');
  assert.equal(hifz.countedByDayMap(rem.data).get('2026-09-01'), 1);
  assert.equal(hifz.counts(rem.data, '2026-09-01').countedToday, 1);
});

test('0.22.1 Fix 1: remove -> re-add -> confirm keeps original ledger date (no second count)', () => {
  let state = hifz.confirmMemorized(hifz.defaultHifz(), 1, 1, '2026-09-01').data;
  state = hifz.remove(state, 1, 1).data;
  state = hifz.add(state, 1, 1, '2026-09-10').data;
  state = hifz.confirmMemorized(state, 1, 1, '2026-09-11').data;

  assert.equal(state.counted['1:1'], '2026-09-01');
  assert.equal(state.items['1:1'].countedOn, '2026-09-01');
  assert.equal(hifz.countedByDayMap(state).get('2026-09-01'), 1);
  assert.equal(hifz.countedByDayMap(state).get('2026-09-11'), undefined);
});

test('0.22.1 Fix 1: backfill ledger from 0.22.0-shaped record without counted field', () => {
  const legacy = {
    v: 1,
    testMode: false,
    items: {
      '112:1': { surah: 112, ayah: 1, status: 'memorized', addedOn: '2026-08-01', memorizedOn: '2026-08-02', countedOn: '2026-08-02', stage: 1, nextDue: '2026-08-05', snoozedUntil: null, reviews: [] },
      '112:2': { surah: 112, ayah: 2, status: 'learning', addedOn: '2026-08-03', memorizedOn: null, countedOn: null, stage: 0, nextDue: null, snoozedUntil: null, reviews: [] },
    },
  };
  const clean = hifz.sanitizeHifz(legacy);
  assert.deepEqual(clean.counted, { '112:1': '2026-08-02' });
  assert.equal(hifz.countedByDayMap(clean).get('2026-08-02'), 1);

  // Removing after backfill still keeps the ledger entry
  const afterRem = hifz.remove(clean, 112, 1).data;
  assert.equal(afterRem.counted['112:1'], '2026-08-02');
});

test('0.22.1 Fix 1: sanitizer validates ledger bounds and dates', () => {
  const clean = hifz.sanitizeHifz({
    v: 1,
    testMode: false,
    items: {},
    counted: {
      '2:255': '2026-05-05',
      '2:999': '2026-05-05', // out of range
      '999:1': '2026-05-05', // bad surah
      '1:1': 'not-a-date',   // bad date
      'bad': '2026-05-05',   // bad key
    },
  });
  assert.deepEqual(clean.counted, { '2:255': '2026-05-05' });
});

test('0.22.1 Fix 1: backup round-trip keeps the counted ledger and accepts old backups without it', () => {
  let state = hifz.confirmMemorized(hifz.defaultHifz(), 112, 1, '2026-10-01').data;
  state = hifz.remove(state, 112, 1).data;

  const src = memStore({ [hifz.HIFZ_KEY]: JSON.stringify(state) });
  const collected = collectUserData(src);
  assert.equal(collected.hifz.counted['112:1'], '2026-10-01');

  const dst = memStore();
  assert.equal(restoreUserData(collected, dst).ok, true);
  assert.equal(JSON.parse(dst.getItem(hifz.HIFZ_KEY)).counted['112:1'], '2026-10-01');

  // Old backup without `counted` validates and backfills
  const oldClean = validateUserData({
    hifz: {
      v: 1,
      testMode: false,
      items: {
        '1:2': { surah: 1, ayah: 2, status: 'memorized', addedOn: '2026-01-01', memorizedOn: '2026-01-02', countedOn: '2026-01-02', stage: 0, nextDue: '2026-01-03', snoozedUntil: null, reviews: [] },
      },
    },
  });
  assert.equal(oldClean.hifz.counted['1:2'], '2026-01-02');
});

test('0.22.1 Fix 2: skipRound schedules nextDue by current stage interval without logging a review', () => {
  let state = hifz.confirmMemorized(hifz.defaultHifz(), 1, 1, '2026-05-01').data;
  // stage 0 -> INTERVALS[0] = 1 day
  let res = hifz.skipRound(state, 1, 1, '2026-05-02');
  assert.equal(res.ok, true);
  assert.equal(res.item.nextDue, '2026-05-03');
  assert.equal(res.item.stage, 0);
  assert.equal(res.item.status, 'memorized');
  assert.equal(res.item.reviews.length, 0);
  assert.equal(res.data.counted['1:1'], '2026-05-01');

  // Advance to stage 2 (interval = 7) and skip
  state = hifz.reviewResult(res.data, 1, 1, true, '2026-05-03').data; // stage 1
  state = hifz.reviewResult(state, 1, 1, true, '2026-05-06').data;    // stage 2
  const reviewsBefore = state.items['1:1'].reviews.length;
  res = hifz.skipRound(state, 1, 1, '2026-05-13');
  assert.equal(res.item.nextDue, '2026-05-20'); // +7 days
  assert.equal(res.item.stage, 2);
  assert.equal(res.item.reviews.length, reviewsBefore);
  assert.equal(res.item.snoozedUntil, null);

  // Stage 5 (> last index) -> 30 days
  let st = res.data;
  st = hifz.reviewResult(st, 1, 1, true, '2026-05-20').data; // 3
  st = hifz.reviewResult(st, 1, 1, true, '2026-06-03').data; // 4
  st = hifz.reviewResult(st, 1, 1, true, '2026-07-03').data; // 5
  const r5 = hifz.skipRound(st, 1, 1, '2026-08-01');
  assert.equal(r5.item.nextDue, '2026-08-31'); // +30 days
  assert.equal(r5.item.stage, 5);

  // Copy renamed in both EN and BN
  assert.equal(en.hf_dismiss, 'Skip this round');
  assert.ok(bn.hf_dismiss.includes('রাউন্ড'));
});
