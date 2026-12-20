import test from 'node:test';
import assert from 'node:assert';
import { readFileSync as read } from 'node:fs';
import { STYLES, DEFAULTS, VERSION } from '../js/config.js';
import { createBackup, parseBackup } from '../js/services/backup.js';
import { apply } from '../js/services/tracker.js';

const root = new URL('../', import.meta.url);
const clay = read(new URL('css/clay.css', root), 'utf8');
const html = read(new URL('index.html', root), 'utf8');
const sw = read(new URL('service-worker.js', root), 'utf8');
const boot = read(new URL('js/theme-boot.js', root), 'utf8');

test('style axis defaults to glass and includes clay alongside unchanged themes', () => {
  assert.deepStrictEqual(STYLES, ['glass', 'clay']);
  assert.strictEqual(DEFAULTS.style, 'glass');
  assert.strictEqual(DEFAULTS.calm, false);
  assert.strictEqual(VERSION, '0.21.2');
});

test('backup round-trips style and calm, validates bad style, and accepts old backups', () => {
  const r = [apply(null, '2026-12-18', 'fajr', 'on_time')];
  const sClay = { theme: 'emerald', style: 'clay', language: 'bn', palette: 'gold', calm: true };
  const b = createBackup(sClay, r);
  assert.strictEqual(b.settings.style, 'clay');
  assert.strictEqual(b.settings.calm, true);
  assert.deepStrictEqual(parseBackup(JSON.stringify(b)).settings, sClay);

  const sGlass = { theme: 'ivory', style: 'glass', language: 'en', palette: 'green', calm: false };
  assert.deepStrictEqual(parseBackup(JSON.stringify(createBackup(sGlass, r))).settings, sGlass);

  // Invalid style or calm is rejected
  const badStyle = structuredClone(b); badStyle.settings.style = 'neumorphic';
  assert.throws(() => parseBackup(JSON.stringify(badStyle)), /badData/);
  const badCalm = structuredClone(b); badCalm.settings.calm = 'yes';
  assert.throws(() => parseBackup(JSON.stringify(badCalm)), /badData/);

  // Old backup with no style/calm restores cleanly
  const old = structuredClone(b); delete old.settings.style; delete old.settings.calm;
  const parsedOld = parseBackup(JSON.stringify(old));
  assert.strictEqual(parsedOld.settings.style, undefined);
  assert.strictEqual(parsedOld.settings.calm, undefined);
});

test('clay.css is lazy-loaded only when active, precached for offline, and absent from index.html', () => {
  assert.ok(!html.includes('clay.css'), 'index.html must not statically fetch clay.css');
  assert.ok(sw.includes("'css/clay.css'"), 'service-worker.js must precache css/clay.css');
  assert.ok(sw.includes('muwazib-shell-0.21.2'), 'service-worker.js cache name must be bumped');
  assert.ok(boot.includes("muwazib-style") && boot.includes("css/clay.css"), 'theme-boot.js must load clay.css only for stored clay style');
});

test('clay.css obeys scoping, performance, and reduced-motion hard rules', () => {
  assert.ok(!/filter\s*:\s*url\(/i.test(clay), 'no SVG filters allowed');
  assert.ok(!/backdrop-filter\s*:/i.test(clay), 'no extra backdrop-filter allowed in clay.css');
  assert.ok(!/transition\s*:[^;]*box-shadow/i.test(clay), 'must not animate box-shadow');
  assert.ok(!/transition\s*:[^;]*\b(width|height|top|left|margin)\b/i.test(clay), 'must not animate layout properties');
  assert.ok(clay.includes('prefers-reduced-motion: reduce'), 'must respect prefers-reduced-motion');
  assert.ok(clay.includes('--c-dark') && clay.includes('--c-light') && clay.includes('--c-edge'), 'must define Clay tokens');
  assert.ok(clay.includes('[data-style=clay][data-theme=ivory]') && clay.includes('[data-style=clay][data-theme=olive]'), 'must define per-theme Clay tokens');
});
