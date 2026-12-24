import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { VERSION, AREAS } from '../js/config.js';
import en from '../js/i18n/en.js';
import bn from '../js/i18n/bn.js';
import * as hifz from '../js/services/hifz.js';
import * as akhirah from '../js/services/akhirah.js';
import { dhikrCountOnDay } from '../js/services/tasbih.js';
import {
  USER_DATA_KEYS,
  collectUserData,
  restoreUserData,
  validateUserData,
  findAbsentUserDataKeys,
  removeUserDataKeys,
} from '../js/services/user-data.js';
import { buildActivityIndex, setTasbihSnapshot } from '../js/services/activity.js';

const root = new URL('../', import.meta.url);

function memStore(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

test('0.25.0: version, AREAS, index.html link, and SW precache', () => {
  assert.equal(VERSION, '0.29.0');
  assert.ok(AREAS.some((a) => a.id === 'akhirah' && a.enabled));
  const html = readFileSync(new URL('index.html', root), 'utf8');
  assert.ok(html.indexOf('css/upgrade-23.css') > html.indexOf('css/upgrade-20.css'));
  const sw = readFileSync(new URL('service-worker.js', root), 'utf8');
  assert.ok(sw.includes('muwazib-shell-0.29.0'));
  for (const f of ['js/services/akhirah.js', 'js/modules/akhirah.js', 'css/upgrade-23.css']) {
    assert.ok(sw.includes(`'${f}'`), `${f} missing from SW precache`);
  }
});

test('0.24.0: no suggestion, recommendation, or auto-assign exports in hifz.js or akhirah.js', () => {
  const pat = /suggest|recommend|assign|preselect|autocomplete|automark/i;
  assert.deepEqual(Object.keys(hifz).filter((k) => pat.test(k)), []);
  assert.deepEqual(Object.keys(akhirah).filter((k) => pat.test(k)), []);
});

test('0.24.0: sanitizeAkhirah bounds every field and never throws', () => {
  assert.equal(akhirah.sanitizeAkhirah(null), null);
  assert.equal(akhirah.sanitizeAkhirah('x'), null);
  assert.equal(akhirah.sanitizeAkhirah([]), null);
  assert.equal(akhirah.sanitizeAkhirah({ v: 2, startedOn: '2026-01-01' }), null);
  assert.equal(akhirah.sanitizeAkhirah({ v: 1, startedOn: 'not-a-date' }), null);

  const clamped = akhirah.sanitizeAkhirah({
    v: 1,
    startedOn: '2026-01-01',
    dhikrId: 'bad id with spaces!',
    weeklyTarget: 99,
    targets: { ayahs: 0, hadith: 50, dhikr: 5000 },
  });
  // 0.25.0: legacy dhikrId ignored; no upper cap below sanityMax (100000); legacy weeklyTarget clamped 3..7
  assert.equal(clamped.dhikrId, undefined);
  assert.equal(clamped.weeklyTarget, 7);
  assert.equal(clamped.targets.ayahs, 1);
  assert.equal(clamped.targets.hadith, 50);
  assert.equal(clamped.targets.dhikr, 5000);

  const low = akhirah.sanitizeAkhirah({
    v: 1,
    startedOn: '2026-01-01',
    dhikrId: 'hamd',
    weeklyTarget: 1,
    targets: { ayahs: -5, hadith: 'abc', dhikr: 0 },
  });
  assert.equal(low.dhikrId, undefined);
  assert.equal(low.weeklyTarget, 3);
  assert.equal(low.targets.ayahs, 1);
  assert.equal(low.targets.hadith, 2);
  assert.equal(low.targets.dhikr, 1);
});

test('0.24.0: dhikrCountOnDay counts ONLY chosen dhikr across active events and history days', () => {
  const rec = {
    active: {
      subhan: { legacy: 5, events: [['2026-03-01', 10], ['2026-03-02', 5]] },
      hamd: { legacy: 0, events: [['2026-03-01', 99]] },
    },
    history: [
      { id: 'h1', dhikr: 'subhan', days: { '2026-03-01': 23, '2026-03-02': 7 } },
      { id: 'h2', dhikr: 'hamd', days: { '2026-03-01': 50 } },
    ],
  };
  assert.equal(dhikrCountOnDay(rec, 'subhan', '2026-03-01'), 33);
  assert.equal(dhikrCountOnDay(rec, 'subhan', '2026-03-02'), 12);
  assert.equal(dhikrCountOnDay(rec, 'hamd', '2026-03-01'), 149);
  assert.equal(dhikrCountOnDay(rec, 'akbar', '2026-03-01'), 0);
  assert.equal(dhikrCountOnDay(null, 'subhan', '2026-03-01'), 0);
});

test('0.24.0: evaluateDay derives from hifz ledger, knowledge first-reads, and chosen tasbih dhikr', () => {
  const cfg = {
    v: 1,
    startedOn: '2026-10-01',
    dhikrId: 'subhan',
    weeklyTarget: 5,
    targets: { ayahs: 2, hadith: 2, dhikr: 33 },
  };
  // Confirm 2 ayahs then remove 1 -> ledger still counts 2!
  let hf = hifz.confirmMemorized(hifz.defaultHifz(), 112, 1, '2026-10-03').data;
  hf = hifz.confirmMemorized(hf, 112, 2, '2026-10-03').data;
  hf = hifz.remove(hf, 112, 1).data;

  const kn = { hadithRead: { h1: '2026-10-03', h2: '2026-10-03' }, hadithCounted: { h1: '2026-10-03', h2: '2026-10-03' } };
  const ts = { active: { subhan: { events: [['2026-10-03', 33]] }, hamd: { events: [['2026-10-03', 100]] } }, history: [] };

  const ev = akhirah.evaluateDay(cfg, { hifz: hf, knowledge: kn, tasbih: ts, hadithIds: ['h1', 'h2', 'h3'] }, '2026-10-03');
  assert.equal(ev.parts.ayahs.count, 2);
  assert.equal(ev.parts.hadith.count, 2);
  // 0.25.0: sums ALL Tasbih dhikr automatically (33 subhan + 100 hamd = 133)
  assert.equal(ev.parts.dhikr.count, 133);
  assert.equal(ev.includedParts, 3);
  assert.equal(ev.completedParts, 3);
  assert.equal(ev.complete, true);

  // If no unread Hadith remain -> excluded (nothingLeft: true), NOT auto-completed
  // 0.23.1 Fix 2: cutoff day (2026-10-03) stays included; strictly later day (2026-10-04) excludes it
  const exhausted = akhirah.evaluateDay(cfg, { hifz: hf, knowledge: kn, tasbih: ts, hadithIds: ['h1', 'h2'] }, '2026-10-04');
  assert.equal(exhausted.parts.hadith.nothingLeft, true);
  assert.equal(exhausted.parts.hadith.included, false);
  assert.equal(exhausted.parts.hadith.done, false);
  assert.equal(exhausted.includedParts, 2);
  assert.equal(exhausted.completedParts, 0);
  assert.equal(exhausted.complete, false);
});

test('0.24.0: Saturday-Friday weeks across month and year boundaries + startedOn ignored + bestRun', () => {
  // 2025-12-27 is Saturday; 2026-01-02 is Friday
  assert.equal(akhirah.weekStartFor('2025-12-27'), '2025-12-27');
  assert.equal(akhirah.weekStartFor('2025-12-31'), '2025-12-27');
  assert.equal(akhirah.weekStartFor('2026-01-01'), '2025-12-27');
  assert.equal(akhirah.weekStartFor('2026-01-02'), '2025-12-27');
  assert.equal(akhirah.weekStartFor('2026-01-03'), '2026-01-03');

  const cfg = {
    v: 1,
    startedOn: '2025-12-27',
    dhikrId: 'subhan',
    weeklyTarget: 3,
    targets: { ayahs: 1, hadith: 1, dhikr: 1 },
  };
  let hf = hifz.defaultHifz();
  const kn = { hadithCounted: {}, hadithRead: {} };
  const ts = { active: { subhan: { events: [] } }, history: [] };
  const markDay = (d, s, a) => {
    hf = hifz.confirmMemorized(hf, s, a, d).data;
    kn.hadithCounted[`h-${d}`] = d;
    ts.active.subhan.events.push([d, 1]);
  };
  // Week 1 (2025-12-27..2026-01-02): 3 days -> successful
  markDay('2025-12-27', 1, 1);
  markDay('2025-12-31', 1, 2);
  markDay('2026-01-02', 1, 3);
  // Week 2 (2026-01-03..2026-01-09): 3 days -> successful
  markDay('2026-01-03', 1, 4);
  markDay('2026-01-04', 1, 5);
  markDay('2026-01-05', 1, 6);
  // Week 3 (2026-01-10..2026-01-16): 0 days -> open (not failed)
  // Week 4 (2026-01-17..2026-01-23): 1 day -> current (in_progress)
  markDay('2026-01-17', 1, 7);

  const summary = akhirah.evaluateSummary(cfg, { hifz: hf, knowledge: kn, tasbih: ts }, '2026-01-18', 12);
  assert.equal(summary.weeks.length, 12);
  // Weeks before startedOn are ignored
  assert.equal(summary.weeks[0].status, 'ignored');
  assert.equal(summary.thisWeek.status, 'in_progress');
  assert.equal(summary.totalSuccessfulWeeks, 2);
  assert.equal(summary.bestRun, 2);
  assert.equal(summary.currentRun, 0);
});

test('0.24.0: backup round-trip for muwazib-akhirah-v1 and old backups without it still import', () => {
  assert.equal(USER_DATA_KEYS.akhirah, akhirah.AKHIRAH_KEY);
  assert.deepEqual(validateUserData({}), {});

  const cfg = akhirah.defaultAkhirah('2026-11-01');
  cfg.targets.dhikr = 100;
  cfg.makeups = {};

  const src = memStore({ [akhirah.AKHIRAH_KEY]: JSON.stringify(cfg) });
  const collected = collectUserData(src);
  assert.equal(collected.akhirah.dailyFrom, '2026-11-01');
  assert.equal(collected.akhirah.targets.dhikr, 100);

  const dst = memStore();
  const absent = findAbsentUserDataKeys(collected, dst);
  assert.ok(absent.includes('akhirah'));
  assert.equal(restoreUserData(collected, dst).ok, true);
  assert.equal(JSON.parse(dst.getItem(akhirah.AKHIRAH_KEY)).dailyFrom, '2026-11-01');
  assert.ok(removeUserDataKeys(absent, dst).removed.includes('akhirah'));
});

test('0.24.0: activity.js emits read-only akhirahComplete without changing otherTotal', () => {
  const prevLS = globalThis.localStorage;
  const cfg = { v: 1, startedOn: '2026-11-01', dhikrId: 'subhan', weeklyTarget: 3, targets: { ayahs: 1, hadith: 1, dhikr: 1 } };
  const hf = hifz.confirmMemorized(hifz.defaultHifz(), 112, 1, '2026-11-01').data;
  globalThis.localStorage = memStore({
    [akhirah.AKHIRAH_KEY]: JSON.stringify(cfg),
    [hifz.HIFZ_KEY]: JSON.stringify(hf),
  });
  setTasbihSnapshot({ active: { subhan: { events: [['2026-11-01', 1]] } }, history: [] });
  try {
    const getAct = buildActivityIndex({ onTimeCount: () => 0, qadaCount: () => 0, missedCount: () => 0 });
    // Without hadith count on 2026-11-01 -> false
    assert.equal(getAct('2026-11-01').akhirahComplete, false);
    assert.equal(getAct('2026-11-01').otherTotal, 0);
  } finally {
    setTasbihSnapshot(null);
    globalThis.localStorage = prevLS;
  }
});

test('0.24.0: static self-review — zero <nav> under js/, no toISOString date keys in new files, EN/BN parity', () => {
  const walk = (d) => readdirSync(new URL(d + '/', root), { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]));
  const navHits = walk('js').filter((f) => f.endsWith('.js') && /<nav[\s>]/i.test(readFileSync(new URL(f, root), 'utf8')));
  assert.deepEqual(navHits, []);

  for (const f of ['js/services/hifz.js', 'js/services/akhirah.js', 'js/modules/akhirah.js']) {
    const src = readFileSync(new URL(f, root), 'utf8');
    assert.equal(/toISOString/.test(src), false, `${f} must not use toISOString`);
  }

  const akEn = Object.keys(en).filter((k) => k === 'akhirah' || k === 'd_akhirah' || k.startsWith('ak_'));
  const akBn = Object.keys(bn).filter((k) => k === 'akhirah' || k === 'd_akhirah' || k.startsWith('ak_'));
  assert.deepEqual(akBn.sort(), akEn.sort());
  for (const k of akEn) {
    assert.doesNotMatch(en[k], /\b(failed|failure|score|points|penalty|guilty|required)\b/i, `Tone issue ${k}: ${en[k]}`);
  }
});
