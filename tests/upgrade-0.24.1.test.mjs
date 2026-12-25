import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSION, FEEDBACK_URL } from '../js/config.js';
import { USER_DATA_KEYS, collectUserData, restoreUserData, validateUserData } from '../js/services/user-data.js';
import { createBackup, parseBackup } from '../js/services/backup.js';
import {
  LAST_OPEN_KEY,
  WELCOME_BACK_DAYS,
  daysBetweenLocal,
  recordAppOpen,
  shouldShowWelcomeBack,
  dismissWelcomeBack,
  loadLastOpen,
} from '../js/services/welcome-back.js';
import en from '../js/i18n/en.js';
import bn from '../js/i18n/bn.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function memStore(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    keys: () => [...map.keys()],
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
  };
}

test('0.24.1: home-prefs.js is deleted, never imported, and muwazib-home-v1 appears only in one-time cleanup', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'js/services/home-prefs.js')), false, 'home-prefs.js must not exist');
  const jsFiles = walk(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js'));
  for (const file of jsFiles) {
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    const src = fs.readFileSync(file, 'utf8');
    assert.equal(src.includes('home-prefs'), false, `${rel} must not reference home-prefs`);
    if (src.includes('muwazib-home-v1')) {
      assert.equal(rel, 'js/app.js', `muwazib-home-v1 may only appear in js/app.js cleanup, found in ${rel}`);
      const matches = src.match(/muwazib-home-v1/g) || [];
      assert.equal(matches.length, 1, 'muwazib-home-v1 must appear exactly once in js/app.js');
      assert.ok(src.includes("removeItem('muwazib-home-v1')"), 'js/app.js must remove muwazib-home-v1 inside try/catch');
    }
  }
});

test('0.24.1: no removed stage identifiers remain in js/ or css/', () => {
  const forbidden = ['welcome-dialog', 'home-more', 'home-quick-links', 'homeLevel', 'welcomeLevel', 'welcomeOpen', 'HOME_LEVELS', 'homeLayoutSection', 'hero-compact', 'progress-compact'];
  const files = [...walk(path.join(ROOT, 'js')), ...walk(path.join(ROOT, 'css'))].filter((f) => /\.(js|css)$/.test(f));
  for (const file of files) {
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    const src = fs.readFileSync(file, 'utf8');
    for (const token of forbidden) {
      assert.equal(src.includes(token), false, `${rel} must not contain "${token}"`);
    }
  }
});

test('0.24.1: old 0.24.0 backup with userData.home imports cleanly and never writes muwazib-home-v1', () => {
  assert.equal('home' in USER_DATA_KEYS, false);
  assert.equal(Object.values(USER_DATA_KEYS).includes('muwazib-home-v1'), false);

  const backup = createBackup(
    { theme: 'emerald', language: 'en', palette: 'green', style: 'glass', calm: false },
    [],
    undefined,
    undefined,
    { hijriAdjust: 1, home: { v: 1, level: 'restart', onboarded: true } }
  );
  assert.equal(backup.backupVersion, 4);
  const parsed = parseBackup(JSON.stringify(backup));
  assert.equal(parsed.userData.home, undefined, 'legacy home field must be silently ignored');
  assert.equal(parsed.userData.hijriAdjust, 1);

  const target = memStore();
  const rr = restoreUserData(parsed.userData, target);
  assert.equal(rr.ok, true);
  assert.equal(target.getItem('muwazib-home-v1'), null, 'must never write muwazib-home-v1');
  assert.equal(target.getItem('muwazib-hijri-adjust-v1'), '1');

  // Even a malformed home key from an old backup must not throw
  assert.doesNotThrow(() => validateUserData({ home: 'anything', hijriAdjust: 0 }));
  assert.equal(collectUserData(memStore({ 'muwazib-home-v1': '{"v":1,"level":"restart"}' })).home, undefined);
});

test('0.24.1: muwazib-lastopen-v1 stays device-only and NOT in USER_DATA_KEYS', () => {
  assert.equal(Object.values(USER_DATA_KEYS).includes(LAST_OPEN_KEY), false);
});

test('0.24.1: EN and BN have identical keys, updated welcome-back wording, and every t() key used in home.js & settings.js exists', () => {
  const enKeys = Object.keys(en).sort();
  const bnKeys = Object.keys(bn).sort();
  assert.deepEqual(enKeys, bnKeys);

  assert.equal(en.wb_body, "Welcome back. Take one small step whenever you're ready.");
  assert.ok(bn.wb_body.length > 0 && bn.wb_body !== en.wb_body);

  for (const removed of ['w_title', 'w_intro', 'w_skip', 'hl_homeLayout', 'hl_homeLayoutDesc', 'hl_level_restart', 'hl_level_build', 'hl_level_steady', 'hl_levelDesc_restart', 'hl_levelDesc_build', 'hl_levelDesc_steady', 'hl_showWelcome', 'home_more', 'ql_label', 'ql_hadith']) {
    assert.equal(removed in en, false, `en.js must not keep removed key ${removed}`);
    assert.equal(removed in bn, false, `bn.js must not keep removed key ${removed}`);
  }

  for (const rel of ['js/modules/home.js', 'js/modules/settings.js']) {
    const src = read(rel);
    const re = /\bt\('([a-zA-Z0-9_]+)'\)/g;
    let m;
    while ((m = re.exec(src))) {
      assert.ok(m[1] in en, `${rel} uses missing i18n key "${m[1]}"`);
      assert.ok(m[1] in bn, `${rel} uses missing BN i18n key "${m[1]}"`);
    }
  }
});

test('0.24.1: VERSION, FEEDBACK_URL, and every path in service-worker FILES exists on disk', () => {
  assert.equal(VERSION, '0.30.1');
  assert.equal(FEEDBACK_URL, '');
  const sw = read('service-worker.js');
  assert.ok(sw.includes("const CACHE='muwazib-shell-0.30.1'"));
  const m = sw.match(/FILES=\[([^\]]+)\]/);
  assert.ok(m, 'service-worker.js must define FILES array');
  const files = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  assert.ok(files.length > 50);
  assert.equal(files.includes('js/services/home-prefs.js'), false);
  for (const f of files) {
    if (f === './') continue;
    assert.ok(fs.existsSync(path.join(ROOT, f)), `SW precache file missing on disk: ${f}`);
  }
});

test('0.24.1: Home markup has single full layout order and no <details>', () => {
  const src = read('js/modules/home.js');
  assert.equal(/<details\b/i.test(src), false, 'home.js must not contain <details>');
  assert.equal(/<nav[\s>]/i.test(src), false, 'home.js must not contain <nav>');
  assert.equal(/toISOString/.test(src), false, 'home.js must not call toISOString');

  const returnIdx = src.indexOf('return `<header class="hero hero-float">');
  assert.ok(returnIdx > 0, 'home() must return the single full header');
  const body = src.slice(returnIdx);
  const order = [
    'id="hero-hadith-box"',
    '${five(ctx, sum, today)}',
    '${todayLine}',
    '${streakLine}',
    '${heat(ctx, sum, today)}',
    '${banners}',
    '${prayerCompactStrip(lang)}',
    'id="hijri-slot"',
    '${areaList(t)}',
  ];
  let prev = -1;
  for (const marker of order) {
    const idx = body.indexOf(marker);
    assert.ok(idx > prev, `Expected "${marker}" after previous Home section`);
    prev = idx;
  }
});

test('0.24.1: welcome-back keeps calm tone, no <nav>, no toISOString, no red/danger CSS', () => {
  const wbSrc = read('js/services/welcome-back.js');
  assert.equal(/<nav[\s>]/i.test(wbSrc), false);
  assert.equal(/toISOString/.test(wbSrc), false);
  assert.equal(/#(?:ff0000|f00|dc2626|ef4444|b91c1c|e11d48|c00|900)\b|\b(?:red|crimson|danger)\b/i.test(wbSrc), false);

  for (const k of ['wb_title', 'wb_body', 'wb_recordPrayer', 'wb_continueReading', 'hs_todayEmpty']) {
    const val = en[k].toLowerCase();
    for (const bad of ['missed', 'streak', 'behind', 'failed', 'overdue', 'must', 'required']) {
      assert.equal(val.includes(bad), false, `key ${k} must not contain guilt word "${bad}"`);
    }
  }

  const css = read('css/upgrade-24.css');
  assert.equal(/#(?:ff0000|f00|dc2626|ef4444|b91c1c|e11d48|c00|900)\b|\b(?:red|crimson|danger)\b/i.test(css), false);
});

test('0.24.1: welcome-back logic (2 vs 3 vs 10 days, first open, same-day dismiss, month/year rollover)', () => {
  assert.equal(WELCOME_BACK_DAYS, 3);
  assert.equal(daysBetweenLocal('2026-06-01', '2026-06-03'), 2);
  assert.equal(daysBetweenLocal('2026-06-01', '2026-06-04'), 3);
  assert.equal(daysBetweenLocal('2026-12-30', '2027-01-02'), 3);
  assert.equal(daysBetweenLocal('2028-02-27', '2028-03-01'), 3);

  const store = memStore();
  const first = recordAppOpen('2026-06-01', store);
  assert.equal(shouldShowWelcomeBack(first, '2026-06-01'), false);

  const two = recordAppOpen('2026-06-03', store);
  assert.equal(shouldShowWelcomeBack(two, '2026-06-03'), false);

  const three = recordAppOpen('2026-06-06', store);
  assert.equal(shouldShowWelcomeBack(three, '2026-06-06'), true);

  dismissWelcomeBack('2026-06-06', store);
  assert.equal(
    shouldShowWelcomeBack({ prevLastOpenOn: '2026-06-03', state: loadLastOpen(store), isFirstOpen: false }, '2026-06-06'),
    false
  );

  const ten = recordAppOpen('2026-06-16', store);
  assert.equal(shouldShowWelcomeBack(ten, '2026-06-16'), true);
});
