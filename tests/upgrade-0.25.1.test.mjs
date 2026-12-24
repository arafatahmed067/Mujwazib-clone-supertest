import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { VERSION } from '../js/config.js';
import en from '../js/i18n/en.js';
import bn from '../js/i18n/bn.js';
import { scanBanglaData, scanBanglaUiJs } from '../scripts/check-bangla-text.mjs';

const ROOT = path.resolve(new URL('../', import.meta.url).pathname);
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('0.29.0: VERSION, SW cache, css/upgrade-25.css ordering, and waqf.js precached', () => {
  assert.equal(VERSION, '0.29.0');
  const html = read('index.html');
  assert.ok(html.indexOf('css/upgrade-25.css') > html.indexOf('css/upgrade-24.css'));
  const sw = read('service-worker.js');
  assert.ok(sw.includes("CACHE='muwazib-shell-0.29.0'"));
  assert.ok(sw.includes("'css/upgrade-25.css'"));
  assert.ok(sw.includes("'js/quran-reading/waqf.js'"));
  assert.equal(sw.includes("'js/quran-reading/bn-translit.js'"), false);
  const m = sw.match(/FILES=\[([^\]]+)\]/);
  const files = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  for (const f of files) {
    if (f === './') continue;
    assert.ok(fs.existsSync(path.join(ROOT, f)), `SW file missing: ${f}`);
  }
});

test('0.29.0: continuous mode has no inline rd-flow-sub and Bangla CSS rules are enforced', () => {
  const view = read('js/quran-reading/view.js');
  assert.equal(view.includes('rd-flow-sub'), false);
  assert.equal(/<nav[\s>]/i.test(view), false);
  const css25 = read('css/upgrade-25.css');
  for (const needle of [
    '.rd-bn',
    '.rd-bn-tr',
    '.rd-tr-tag',
    "font-family: HS, 'Noto Sans Bengali', 'Hind Siliguri', sans-serif;",
    'line-height: 1.8;',
    'letter-spacing: normal;',
    'text-transform: none;',
    'text-align: start;',
    'overflow-wrap: anywhere;',
  ]) {
    assert.ok(css25.includes(needle), `css/upgrade-25.css missing: ${needle}`);
  }
});

test('0.29.0: BANGLA_TEXT_REPORT.md exists and scanner finds the 4 known hadith.json entries; UI JS has 0 broken issues', () => {
  const reportPath = path.join(ROOT, 'docs', 'BANGLA_TEXT_REPORT.md');
  assert.ok(fs.existsSync(reportPath), 'docs/BANGLA_TEXT_REPORT.md must exist');
  const report = fs.readFileSync(reportPath, 'utf8');
  const { findings } = scanBanglaData(ROOT);
  const hadithPaths = new Set(findings.filter((f) => f.file === 'data/hadith.json').map((f) => f.path));
  for (const expected of ['entries[67].bn', 'entries[250].bn', 'entries[293].bn', 'entries[326].bn']) {
    assert.ok(hadithPaths.has(expected), `scan must find data/hadith.json ${expected}`);
    assert.ok(report.includes(expected), `report must mention ${expected}`);
  }
  assert.equal(scanBanglaUiJs(ROOT).length, 0, 'UI JS must have 0 broken Bangla issues');
  assert.deepEqual(Object.keys(bn).sort(), Object.keys(en).sort());
});
