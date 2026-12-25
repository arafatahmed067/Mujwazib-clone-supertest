import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { VERSION } from '../js/config.js';
import en from '../js/i18n/en.js';
import bn from '../js/i18n/bn.js';
import {
  salah,
  getOpenSalahSection,
  setOpenSalahSection,
  toggleSalahSection,
  resetSalahSections,
} from '../js/modules/salah.js';
import { getAmalChipState } from '../js/modules/after-salah.js';
import {
  defaultAfterSalahState,
  markItemComplete,
  confirmTasbihFatimah,
  incrementThreeQul,
  completeThreeQuls,
  setCachedAmalDataset,
} from '../js/services/after-salah.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const dataset = JSON.parse(fs.readFileSync(path.join(root, 'data/after-salah-amals.json'), 'utf8'));
setCachedAmalDataset(dataset);

const makeT = (lang = 'en') => (k) => ({ en, bn }[lang][k] ?? en[k] ?? k);
const makeCtx = (overrides = {}) => ({
  t: makeT(overrides.lang || 'en'),
  lang: overrides.lang || 'en',
  records: overrides.records || [],
  state: { theme: 'emerald', style: 'glass', palette: 'green', language: overrides.lang || 'en', calm: false },
  date: overrides.date,
  month: overrides.month,
});

test('Phase 2: screen order, all 4 accordions closed by default, and single-open rule', () => {
  resetSalahSections();
  assert.equal(getOpenSalahSection(), null);

  const html = salah(makeCtx());
  const dayPos = html.indexOf('class="daybar sl-daybar"');
  const sumPos = html.indexOf('class="sl-summary"');
  const prayersPos = html.indexOf('class="prayers sl-prayers"');
  const calPos = html.indexOf('data-salah-acc="calendar"');
  const statsPos = html.indexOf('data-salah-acc="stats"');
  const owedPos = html.indexOf('data-salah-acc="owed"');
  const ahPos = html.indexOf('data-salah-acc="amal-history"');

  assert.ok(dayPos > 0 && sumPos > dayPos && prayersPos > sumPos);
  assert.ok(calPos > prayersPos && statsPos > calPos && owedPos > statsPos && ahPos > owedPos);

  // All 4 closed by default
  for (const id of ['calendar', 'stats', 'owed', 'amal-history']) {
    assert.ok(html.includes(`data-salah-acc="${id}" aria-expanded="false"`), `${id} should start collapsed`);
    assert.ok(html.includes(`id="sl-acc-body-${id}"`) && html.includes(`aria-labelledby="sl-acc-btn-${id}" hidden`), `${id} body should be hidden`);
  }

  // No 5-card overview strip anymore
  assert.equal(html.includes('as-overview'), false);
  assert.equal(html.includes('as-prayer-pill'), false);

  // Single-open accordion toggling
  assert.equal(toggleSalahSection('calendar'), 'calendar');
  assert.equal(toggleSalahSection('stats'), 'stats');
  assert.equal(getOpenSalahSection(), 'stats');
  assert.equal(toggleSalahSection('stats'), null);

  // Re-rendering keeps open section open
  setOpenSalahSection('owed');
  const reHtml = salah(makeCtx());
  assert.ok(reHtml.includes('data-salah-acc="owed" aria-expanded="true"'));
  assert.ok(reHtml.includes('data-salah-acc="calendar" aria-expanded="false"'));

  // Leaving Salah closes all
  resetSalahSections();
  assert.equal(getOpenSalahSection(), null);
});

test('Phase 2: Amal chips show today only and reflect 0/5, 3/5, and ✓ accurately', () => {
  const now = new Date(2026, 11, 23, 12, 0, 0);
  let st = defaultAfterSalahState(now);

  // 0/5 initially
  let c0 = getAmalChipState(st, 'fajr', dataset, now);
  assert.equal(c0.done, 0);
  assert.equal(c0.total, 5);
  assert.equal(c0.showCheck, false);

  // 3/5 in progress
  st = markItemComplete(st, 'fajr', 'astaghfirullah', dataset, now).state;
  st = markItemComplete(st, 'fajr', 'allahumma_antas_salam', dataset, now).state;
  st = confirmTasbihFatimah(st, 'fajr', dataset, now).state;
  let c3 = getAmalChipState(st, 'fajr', dataset, now);
  assert.equal(c3.done, 3);
  assert.equal(c3.showCheck, false);

  // Complete full round -> Amal ✓ for rest of Amal day
  st = markItemComplete(st, 'fajr', 'ayat_al_kursi', dataset, now).state;
  for (const q of ['ikhlas', 'nas', 'falaq']) {
    for (let i = 0; i < 3; i++) st = incrementThreeQul(st, 'fajr', q, dataset, now).state;
  }
  st = completeThreeQuls(st, 'fajr', dataset, now).state;
  let cd = getAmalChipState(st, 'fajr', dataset, now);
  assert.equal(cd.done, 0);
  assert.equal(cd.isDoneToday, true);
  assert.equal(cd.showCheck, true);

  // Starting a repeat round shows active progress again
  st = markItemComplete(st, 'fajr', 'astaghfirullah', dataset, now).state;
  let cr = getAmalChipState(st, 'fajr', dataset, now);
  assert.equal(cr.done, 1);
  assert.equal(cr.showCheck, false);

  // Past day view must NOT render Amal chips
  const pastHtml = salah(makeCtx({ date: '2020-01-01' }));
  assert.equal(pastHtml.includes('id="as-chip-fajr"'), false);

  // Today view renders all 5 Amal chips
  const todayHtml = salah(makeCtx());
  for (const p of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
    assert.ok(todayHtml.includes(`id="as-chip-${p}"`), `missing Amal chip for ${p}`);
  }
});

test('Phase 2: Streaks & Report groups all existing metrics and shows current streak in header', () => {
  const html = salah(makeCtx({ records: [{ id: '2026-12-23:fajr', date: '2026-12-23', prayer: 'fajr', status: 'fulfilled', fulfillmentType: 'on_time' }] }));
  assert.ok(html.includes('Streaks & Report'));
  assert.ok(html.includes('class="sl-acc-meta"'));
  assert.ok(html.includes('>Streaks</h3>'));
  assert.ok(html.includes('>Days</h3>'));
  assert.ok(html.includes('>Prayers</h3>'));
  assert.ok(html.includes('Current streak'));
  assert.ok(html.includes('Longest streak'));
  assert.ok(html.includes('On-time streak'));
  assert.ok(html.includes('Full days'));
  assert.ok(html.includes('Partial days'));
  assert.ok(html.includes('Prayers fulfilled'));
  assert.ok(html.includes('On time / Qada'));
  assert.ok(html.includes('Completion'));
  assert.ok(html.includes('Unrecorded on past days'));
  assert.ok(html.includes('This tracks a habit, not faith.'));
});

test('Phase 2: version 0.30.0, scoped upgrade-27.css ordering, SW precache, and EN/BN parity', () => {
  assert.equal(VERSION, '0.30.0');
  assert.deepEqual(Object.keys(en).sort(), Object.keys(bn).sort());

  const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(indexHtml.indexOf('css/upgrade-26.css') < indexHtml.indexOf('css/upgrade-27.css'));

  const css = fs.readFileSync(path.join(root, 'css/upgrade-27.css'), 'utf8');
  assert.ok(css.includes('.salah-v2'));
  assert.ok(!/filter\s*:\s*url\(/i.test(css));
  assert.ok(!/backdrop-filter\s*:/i.test(css));

  const sw = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');
  assert.ok(sw.includes('muwazib-shell-0.30.0'));
  assert.ok(sw.includes("'css/upgrade-27.css'"));
});
