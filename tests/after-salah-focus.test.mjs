import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { VERSION } from '../js/config.js';
import en from '../js/i18n/en.js';
import bn from '../js/i18n/bn.js';
import {
  defaultAfterSalahState,
  markItemComplete,
  confirmTasbihFatimah,
  incrementThreeQul,
  completeThreeQuls,
  setCachedAmalDataset,
  isPrayerDoneToday,
  shouldIgnoreDoubleTap,
  groupHistoryByDay,
} from '../js/services/after-salah.js';
import {
  parseFocusHash,
  afterSalahFocusView,
  setAfterSalahPrompt,
  dismissAfterSalahPrompt,
  getAfterSalahPrompt,
  afterSalahPromptHtml,
  onLeaveSalahScreen,
  renderAmalHistoryBody,
  triggerCycleCelebration,
  clearCycleCelebration,
} from '../js/modules/after-salah.js';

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
});

function completeRound(st, prayer, now) {
  let s = markItemComplete(st, prayer, 'astaghfirullah', dataset, now).state;
  s = markItemComplete(s, prayer, 'allahumma_antas_salam', dataset, now).state;
  s = confirmTasbihFatimah(s, prayer, dataset, now).state;
  s = markItemComplete(s, prayer, 'ayat_al_kursi', dataset, now).state;
  const target = prayer === 'fajr' || prayer === 'maghrib' ? 3 : 1;
  for (const q of ['ikhlas', 'nas', 'falaq']) {
    for (let i = 0; i < target; i++) s = incrementThreeQul(s, prayer, q, dataset, now).state;
  }
  return completeThreeQuls(s, prayer, dataset, now);
}

test('Phase 3: parseFocusHash accepts only valid prayer routes under #salah/after/', () => {
  for (const p of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
    assert.equal(parseFocusHash(`#salah/after/${p}`), p);
  }
  assert.equal(parseFocusHash('#salah'), null);
  assert.equal(parseFocusHash('#salah/after/'), null);
  assert.equal(parseFocusHash('#salah/after/tahajjud'), null);
  assert.equal(parseFocusHash('#home'), null);
  assert.equal(parseFocusHash(''), null);
});

test('Phase 3: shouldIgnoreDoubleTap blocks rapid taps inside guard window and allows after', () => {
  const t0 = 10_000;
  assert.equal(shouldIgnoreDoubleTap(0, t0), false);
  assert.equal(shouldIgnoreDoubleTap(t0, t0), true);
  assert.equal(shouldIgnoreDoubleTap(t0, t0 + 250), true);
  assert.equal(shouldIgnoreDoubleTap(t0, t0 + 419), true);
  assert.equal(shouldIgnoreDoubleTap(t0, t0 + 420), false);
  assert.equal(shouldIgnoreDoubleTap(t0, t0 + 900), false);
});

test('Phase 3: groupHistoryByDay puts today first, groups earlier dates descending, and respects 3 AM boundary', () => {
  // Current time: 2026-12-23 12:00 local
  const now = new Date(2026, 11, 23, 12, 0, 0);
  const lateNightSameAmalDay = new Date(2026, 11, 23, 1, 30, 0); // 1:30 AM belongs to 2026-12-22 Amal day
  const yesterday = new Date(2026, 11, 22, 15, 0, 0);
  const twoDaysAgo = new Date(2026, 11, 21, 9, 0, 0);

  let st = defaultAfterSalahState(twoDaysAgo);
  st = completeRound(st, 'fajr', twoDaysAgo).state;
  st = completeRound(st, 'dhuhr', yesterday).state;
  st = completeRound(st, 'isha', lateNightSameAmalDay).state;
  st = completeRound(st, 'fajr', now).state;

  const grouped = groupHistoryByDay(st, now);
  assert.equal(grouped.todayKey, '2026-12-23');
  assert.equal(grouped.today.length, 1);
  assert.equal(grouped.today[0].prayer, 'fajr');

  // Earlier has 2026-12-22 (with late Isha + Dhuhr) then 2026-12-21 (with Fajr)
  assert.equal(grouped.earlier.length, 2);
  assert.equal(grouped.earlier[0].dayKey, '2026-12-22');
  assert.equal(grouped.earlier[0].entries.length, 2);
  assert.equal(grouped.earlier[0].entries[0].prayer, 'isha');
  assert.equal(grouped.earlier[0].entries[1].prayer, 'dhuhr');
  assert.equal(grouped.earlier[1].dayKey, '2026-12-21');
  assert.equal(grouped.earlier[1].entries.length, 1);

  assert.equal(grouped.totalLifetime, 4);
  assert.equal(grouped.lifetimeByPrayer.fajr, 2);
  assert.equal(grouped.lifetimeByPrayer.dhuhr, 1);
  assert.equal(grouped.lifetimeByPrayer.isha, 1);
  assert.equal(isPrayerDoneToday(st, 'fajr', now), true);
  assert.equal(isPrayerDoneToday(st, 'asr', now), false);
});

test('Phase 3: post-mark prompt is dismissible and non-forced', () => {
  dismissAfterSalahPrompt();
  assert.equal(getAfterSalahPrompt(), null);
  assert.equal(afterSalahPromptHtml(makeCtx()), '');

  setAfterSalahPrompt('fajr');
  const html = afterSalahPromptHtml(makeCtx());
  assert.ok(html.includes('Start After-Fajr Amal?'));
  assert.ok(html.includes('data-as="prompt-start"'));
  assert.ok(html.includes('data-as="prompt-dismiss"'));

  const bnHtml = afterSalahPromptHtml(makeCtx({ lang: 'bn' }));
  assert.ok(bnHtml.includes('ফজর-পরবর্তী আমল শুরু করবেন?'));

  dismissAfterSalahPrompt();
  assert.equal(afterSalahPromptHtml(makeCtx()), '');
});

test('Phase 3: focus view renders one step at a time, dots, closed Virtues, Reset in menu, and Finish state', () => {
  onLeaveSalahScreen('#home');
  clearCycleCelebration();
  const html = afterSalahFocusView('fajr', makeCtx());
  assert.ok(html.includes('id="as-focus"'));
  assert.ok(html.includes('1 of 5'));
  assert.ok(html.includes('class="as-focus-dots"'));
  // 5 clickable dots
  const dotMatches = html.match(/class="as-fdot/g) || [];
  assert.equal(dotMatches.length, 5);
  // Virtues closed by default
  assert.ok(html.includes('id="as-focus-virtues-btn"') && html.includes('aria-expanded="false"'));
  assert.equal(html.includes('id="as-focus-virtues-body"'), false);
  // Reset Tasks lives inside closed menu button
  assert.ok(html.includes('id="as-focus-more-btn"') && html.includes('aria-expanded="false"'));
  assert.equal(html.includes('class="as-focus-menu"'), false);
  // Single main counter button
  assert.ok(html.includes('id="as-focus-main-btn"'));

  // Finish state ("Done today ✓") with Undo last step, Back to Salah, Repeat
  const snap = { prayer: 'fajr', cycleId: 'fake', previousActiveCycle: defaultAfterSalahState().prayers.fajr.activeCycle };
  triggerCycleCelebration('fajr', 1, snap);
  const doneHtml = afterSalahFocusView('fajr', makeCtx());
  assert.ok(doneHtml.includes('Done today ✓'));
  assert.ok(doneHtml.includes('Undo last step'));
  assert.ok(doneHtml.includes('Back to Salah'));
  assert.ok(doneHtml.includes('Repeat'));
  clearCycleCelebration();
  onLeaveSalahScreen('#home');
});

test('Phase 3: plain everyday language in EN/BN, version 0.28.0, upgrade-28.css scoping, and SW precache', () => {
  assert.equal(VERSION, '0.28.0');
  assert.deepEqual(Object.keys(en).sort(), Object.keys(bn).sort());

  // No developer jargon in EN/BN copy
  assert.ok(!/independent trackers|unlimited cycles|active checklist/i.test(en.as_subtitle));
  assert.ok(!/স্বাধীন ট্র্যাকার|সীমাহীন চক্র/i.test(bn.as_subtitle));
  for (const [k, v] of Object.entries(en)) {
    if (k.startsWith('as_') || k.startsWith('sl_amal')) {
      assert.ok(!/independent tracker|unlimited cycle/i.test(v), `jargon found in en.${k}: ${v}`);
    }
  }
  for (const [k, v] of Object.entries(bn)) {
    if (k.startsWith('as_') || k.startsWith('sl_amal')) {
      assert.ok(!/স্বাধীন ট্র্যাকার|সীমাহীন চক্র/i.test(v), `jargon found in bn.${k}: ${v}`);
    }
  }

  const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(indexHtml.indexOf('css/upgrade-27.css') < indexHtml.indexOf('css/upgrade-28.css'));

  const css = fs.readFileSync(path.join(root, 'css/upgrade-28.css'), 'utf8');
  assert.ok(css.includes('.as-focus'));
  assert.ok(css.includes('prefers-reduced-motion'));
  assert.ok(!/filter\s*:\s*url\(/i.test(css));
  assert.ok(!/backdrop-filter\s*:/i.test(css));

  const sw = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');
  assert.ok(sw.includes('muwazib-shell-0.28.0'));
  assert.ok(sw.includes("'css/upgrade-28.css'"));

  // History renders calm lifetime section even when empty
  const emptyHist = renderAmalHistoryBody(makeCtx());
  assert.ok(emptyHist.includes('Lifetime completed'));
});
