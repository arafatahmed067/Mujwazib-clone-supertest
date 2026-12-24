import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { VERSION } from '../js/config.js';
import en from '../js/i18n/en.js';
import bn from '../js/i18n/bn.js';
import { tasbihTotalOnDay } from '../js/services/tasbih.js';
import * as akhirah from '../js/services/akhirah.js';
import * as hifz from '../js/services/hifz.js';
import { USER_DATA_KEYS, restoreUserData } from '../js/services/user-data.js';

const ROOT = path.resolve(new URL('../', import.meta.url).pathname);
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function memStore(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    keys: () => [...map.keys()],
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    _writes: 0,
  };
}

function countingStore(initial = {}) {
  const map = new Map(Object.entries(initial));
  let writes = 0;
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { writes++; map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    get writes() { return writes; },
  };
}

test('0.25.0: VERSION, SW cache, css/upgrade-25.css ordering, and every SW file exists', () => {
  assert.equal(VERSION, '0.29.1');
  const html = read('index.html');
  const i24 = html.indexOf('css/upgrade-24.css');
  const i25 = html.indexOf('css/upgrade-25.css');
  assert.ok(i24 > 0 && i25 > i24, 'css/upgrade-25.css must be linked after css/upgrade-24.css');

  const sw = read('service-worker.js');
  assert.ok(sw.includes("CACHE='muwazib-shell-0.29.1'"));
  const m = sw.match(/FILES=\[([^\]]+)\]/);
  assert.ok(m, 'FILES array missing in service-worker.js');
  const files = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  assert.ok(files.includes('css/upgrade-25.css'));
  for (const f of files) {
    if (f === './') continue;
    assert.ok(fs.existsSync(path.join(ROOT, f)), `Missing SW precache file: ${f}`);
  }
});

test('0.25.0 Part 1: tasbihTotalOnDay sums base, history, and active events across ALL dhikr', () => {
  assert.equal(tasbihTotalOnDay(null, '2026-05-01'), 0);
  assert.equal(tasbihTotalOnDay({}, 'bad-date'), 0);
  const rec = {
    base: { days: { '2026-05-01': 11, '2026-05-02': -5 } },
    history: [
      { id: 'h1', dhikr: 'subhan', days: { '2026-05-01': 20, '2026-05-03': 7 } },
      { id: 'h2', dhikr: 'hamd', days: { '2026-05-01': 33 } },
      { id: 'h3', dhikr: 'bad', days: { '2026-05-01': -99 } },
    ],
    active: {
      subhan: { events: [['2026-05-01', 10], ['2026-05-02', 15]] },
      istighfar: { events: [['2026-05-01', 100], ['2026-05-01', -10]] },
    },
  };
  assert.equal(tasbihTotalOnDay(rec, '2026-05-01'), 11 + 20 + 33 + 10 + 100);
  assert.equal(tasbihTotalOnDay(rec, '2026-05-02'), 15);
  assert.equal(tasbihTotalOnDay(rec, '2026-05-03'), 7);
  assert.equal(tasbihTotalOnDay(rec, '2026-05-04'), 0);
});

test('0.25.0 Part 1: Akhirah removes dhikr picker and tasbihSelect call; tasbih.js refreshes snapshot', () => {
  const akMod = read('js/modules/akhirah.js');
  assert.equal(akMod.includes('tasbihSelect'), false, 'akhirah.js must never call tasbihSelect');
  assert.equal(akMod.includes('id="ak-dhikr-select"'), false, 'akhirah.js must not render a dhikr picker');
  assert.equal(akMod.includes('href="#dhikr"'), true, 'akhirah.js should link to #dhikr');

  const tsMod = read('js/modules/tasbih.js');
  assert.equal(tsMod.includes('setTasbihSnapshot'), true, 'tasbih.js must refresh Tasbih snapshot');

  const homeMod = read('js/modules/home.js');
  assert.equal(homeMod.includes('tasbihLoad'), true, 'home.js must refresh Tasbih snapshot on hydration');
  assert.equal(homeMod.includes('setTasbihSnapshot'), true, 'home.js must update Tasbih snapshot');
});

test('0.25.0 Part 3: no upper caps (min 1, sanityMax 100000), dailyFrom migration saves once, legacy weeklyTarget read-only', () => {
  assert.equal(akhirah.LIMITS.sanityMax, 100000);
  assert.equal(akhirah.LIMITS.weeklyTarget, 7);

  const big = akhirah.sanitizeAkhirah({
    v: 1,
    startedOn: '2026-04-01',
    targets: { ayahs: 20, hadith: 50, dhikr: 2000 },
  });
  assert.equal(big.targets.ayahs, 20);
  assert.equal(big.targets.hadith, 50);
  assert.equal(big.targets.dhikr, 2000);

  const huge = akhirah.sanitizeAkhirah({
    v: 1,
    startedOn: '2026-04-01',
    targets: { ayahs: 999999, hadith: 0, dhikr: -5 },
  });
  assert.equal(huge.targets.ayahs, 100000);
  assert.equal(huge.targets.hadith, 1);
  assert.equal(huge.targets.dhikr, 1);

  // Legacy 0.24.x record without dailyFrom migrates on load and saves once
  const legacy = JSON.stringify({
    v: 1,
    startedOn: '2026-04-04',
    dhikrId: 'subhan',
    weeklyTarget: 4,
    targets: { ayahs: 2, hadith: 2, dhikr: 33 },
  });
  const store = countingStore({ [akhirah.AKHIRAH_KEY]: legacy });
  const first = akhirah.loadAkhirah(store, '2026-04-18');
  assert.equal(first.dailyFrom, '2026-04-18');
  assert.equal(first.weeklyTarget, 4);
  assert.equal(first.dhikrId, undefined);
  assert.equal(store.writes, 1);

  const second = akhirah.loadAkhirah(store, '2026-04-19');
  assert.equal(second.dailyFrom, '2026-04-18');
  assert.equal(store.writes, 1, 'second load must not re-save');

  // Legacy week ending before dailyFrom uses legacy weeklyTarget (4); week ending on/after dailyFrom uses 7
  const emptyDeps = { hifz: hifz.defaultHifz(), knowledge: {}, tasbih: {}, hadithIds: ['h1', 'h2'] };
  const oldWk = akhirah.evaluateWeek(first, emptyDeps, '2026-04-04', '2026-04-20'); // ends 2026-04-10 < 2026-04-18
  assert.equal(oldWk.target, 4);
  assert.equal(oldWk.isLegacyWeek, true);
  const newWk = akhirah.evaluateWeek(first, emptyDeps, '2026-04-18', '2026-04-20'); // ends 2026-04-24 >= 2026-04-18
  assert.equal(newWk.target, 7);
  assert.equal(newWk.isLegacyWeek, false);
});

test('0.25.0 Part 3: extra-day make-ups (2x every included part, same week, unique extra, undo) and daily streaks', () => {
  // Week: Sat 2026-05-02 .. Fri 2026-05-08
  const cfg = {
    v: 1,
    startedOn: '2026-05-02',
    dailyFrom: '2026-05-02',
    targets: { ayahs: 1, hadith: 1, dhikr: 10 },
    makeups: {},
  };
  let hf = hifz.defaultHifz();
  const kn = { hadithCounted: {}, hadithRead: {} };
  const ts = { active: { subhan: { events: [] } }, history: [] };
  const addNormal = (d, s, a) => {
    hf = hifz.confirmMemorized(hf, s, a, d).data;
    kn.hadithCounted[`h-${d}`] = d;
    ts.active.subhan.events.push([d, 10]);
  };
  const addDouble = (d, s, a1, a2) => {
    hf = hifz.confirmMemorized(hf, s, a1, d).data;
    hf = hifz.confirmMemorized(hf, s, a2, d).data;
    kn.hadithCounted[`h-${d}-1`] = d;
    kn.hadithCounted[`h-${d}-2`] = d;
    ts.active.subhan.events.push([d, 20]);
  };

  addNormal('2026-05-02', 1, 1);
  // 2026-05-03 left open
  addDouble('2026-05-04', 1, 2, 3);
  addNormal('2026-05-05', 1, 4);
  const deps = { hifz: hf, knowledge: kn, tasbih: ts, hadithIds: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] };

  const offer = akhirah.availableMakeups(cfg, deps, '2026-05-05');
  assert.deepEqual(offer.openDays, ['2026-05-03']);
  assert.deepEqual(offer.extraDays, ['2026-05-04']);

  // Reject cross-week or invalid make-up
  assert.deepEqual(akhirah.applyMakeup(cfg, '2026-05-03', '2026-05-02', deps, '2026-05-05').makeups, {}); // extra < covered
  assert.deepEqual(akhirah.applyMakeup(cfg, '2026-05-03', '2026-05-05', deps, '2026-05-05').makeups, {}); // not 2x

  const applied = akhirah.applyMakeup(cfg, '2026-05-03', '2026-05-04', deps, '2026-05-05');
  assert.equal(applied.makeups['2026-05-03'], '2026-05-04');

  // Cannot reuse same extra day twice
  assert.equal(akhirah.availableMakeups(applied, deps, '2026-05-05').extraDays.length, 0);

  // Daily streak: 2026-05-02, 2026-05-03 (made up), 2026-05-04, 2026-05-05 => 4; incomplete today (2026-05-06) does NOT break yesterday
  const summary = akhirah.evaluateSummary(applied, deps, '2026-05-06', 4);
  assert.equal(summary.currentStreak, 4);
  assert.equal(summary.bestStreak, 4);
  assert.equal(summary.thisWeek.days[1].madeUp, true);

  // Undo restores open day cleanly
  const undone = akhirah.undoMakeup(applied, '2026-05-03');
  assert.equal(undone.makeups['2026-05-03'], undefined);
  const afterUndo = akhirah.evaluateSummary(undone, deps, '2026-05-06', 4);
  assert.equal(afterUndo.currentStreak, 2);
  assert.equal(afterUndo.bestStreak, 2);

  // Old 0.24.x backup imports cleanly via user-data.js
  const dst = memStore();
  const res = restoreUserData({
    akhirah: { v: 1, startedOn: '2026-04-01', dhikrId: 'hamd', weeklyTarget: 5, targets: { ayahs: 2, hadith: 2, dhikr: 50 } },
  }, dst);
  assert.equal(res.ok, true);
  const saved = JSON.parse(dst.getItem(USER_DATA_KEYS.akhirah));
  assert.equal(saved.dhikrId, undefined);
  assert.equal(saved.targets.dhikr, 50);
});

test('0.25.0 Part 2, 4, 5, 6, 8: Hifz labels, Qibla readout, continuous reader, Tafsir drawer, Settings groups, Mushaf removed', () => {
  // Part 2: Hifz copy & order
  assert.equal(en.hf_addShort, 'Add to memorize');
  assert.equal(en.hf_addedShort, 'In my list ✓');
  assert.equal(en.hf_markMemorized, "I've memorized it");
  assert.equal(en.ak_partAyahs, 'Ayahs memorized today');
  assert.ok(en.hf_howTitle && en.hf_chooseSurah);

  const view = read('js/quran-reading/view.js');
  assert.ok(view.includes('id="hf-how-details"'));
  assert.ok(view.includes('muwazib-hf-how-open'));
  assert.ok(view.includes('close-focus-ayah'));
  assert.equal(view.includes('rd-flow-sub'), false, 'continuous Arabic canvas must not inline Bangla translit');
  assert.ok(view.includes('focusAyah: null'), 'focusAyah must default to null (closed)');

  // Part 8: Mushaf removed from view/knowledge/upgrade-20.css, getQuranPage kept in ummah-api.js
  assert.equal(/mushaf-page|Mushaf View|openMushafPage|mushafHtml/i.test(view), false);
  assert.ok(view.includes("st.mode === 'mushaf'"), 'legacy mushaf history state must degrade safely');
  const knowledge = read('js/modules/knowledge.js');
  assert.equal(/604-page Mushaf|৬০৪ পৃষ্ঠার মুসহাফ/.test(knowledge), false);
  const css20 = read('css/upgrade-20.css');
  assert.equal(/\.rd-mushaf/.test(css20), false);
  const ummah = read('js/services/ummah-api.js');
  assert.ok(ummah.includes('export function getQuranPage('));

  // Part 4: Qibla readout & edge marker
  const pt = read('js/modules/prayer-times.js');
  assert.ok(pt.includes('qb-edge-marker'));
  assert.ok(pt.includes('qb-readout-you'));

  // Part 6: Settings 6 collapsible groups + jump row, no <nav>, key IDs preserved
  const setJs = read('js/modules/settings.js');
  const groups = [...setJs.matchAll(/\+collapsible\('(set-grp-[^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(groups, [
    'set-grp-look',
    'set-grp-reminders',
    'set-grp-updates',
    'set-grp-data',
    'set-grp-health',
    'set-grp-about',
  ]);
  assert.ok(setJs.includes("'set-grp-look':true"));
  assert.ok(setJs.includes("'set-grp-updates':true"));
  assert.ok(setJs.includes("'set-grp-reminders':false"));
  assert.ok(setJs.includes("'set-grp-data':false"));
  assert.ok(setJs.includes("'set-grp-health':false"));
  assert.ok(setJs.includes("'set-grp-about':false"));
  assert.equal(/<nav[\s>]/i.test(setJs), false);
  assert.ok(setJs.includes('set-jump'));
  for (const id of ['export', 'pick', 'import', 'defaults', 'check-update-btn', 'repair-cache-btn', 'health-copy-btn', 'health-refresh-btn', 'clear-cache-btn', 'ics-export-btn']) {
    assert.ok(setJs.includes(`id="${id}"`), `Settings must preserve id="${id}"`);
  }

  // Part 5 & 7: CSS rules in upgrade-25.css
  const css25 = read('css/upgrade-25.css');
  assert.ok(css25.includes('.rd-flow-inspector'));
  assert.ok(css25.includes('.rd-drawer'));
  assert.ok(css25.includes('prefers-reduced-motion'));
  assert.ok(css25.includes('.set-jump'));
  assert.ok(css25.includes('.qb-edge-marker'));

  // EN/BN exact key parity
  assert.deepEqual(Object.keys(bn).sort(), Object.keys(en).sort());
});
