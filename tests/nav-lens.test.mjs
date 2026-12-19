import test from 'node:test';
import assert from 'node:assert';
import { readFileSync as read } from 'node:fs';

const root = new URL('../', import.meta.url);
const css = read(new URL('css/nav-motion.css', root), 'utf8');
const html = read(new URL('index.html', root), 'utf8');
const sw = read(new URL('service-worker.js', root), 'utf8');
const js = read(new URL('js/services/lens.js', root), 'utf8');

test('nav-motion.css and lens.js are wired and precached for offline', () => {
  assert.ok(html.includes('css/nav-motion.css'), 'index.html must load css/nav-motion.css');
  assert.ok(sw.includes("'css/nav-motion.css'"), 'SW must precache css/nav-motion.css');
  assert.ok(sw.includes("'js/services/lens.js'"), 'SW must precache js/services/lens.js');
  assert.ok(sw.includes('muwazib-shell-0.18.0'), 'SW cache must be bumped to 0.18.0');
  assert.ok(js.includes('reduced()'), 'lens.js must respect reduced motion');
});

test('nav-motion.css obeys GPU-only, lightweight, and reduced-motion rules', () => {
  assert.ok(!/filter\s*:\s*url\(/i.test(css), 'no SVG filters allowed');
  assert.ok(!/backdrop-filter\s*:/i.test(css), 'no extra backdrop-filter allowed');
  assert.ok(!/transition\s*:[^;]*box-shadow/i.test(css), 'must not animate box-shadow');
  assert.ok(!/transition\s*:[^;]*\b(width|height|top|left|margin)\b/i.test(css), 'must not animate layout properties');
  assert.ok(css.includes('prefers-reduced-motion: reduce'), 'must respect prefers-reduced-motion');
});
