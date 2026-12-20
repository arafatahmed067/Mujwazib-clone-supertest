import test from 'node:test';
import assert from 'node:assert';
import { readFileSync as read } from 'node:fs';
import { DUR, EASE, reduced, enter, stagger, reveal, pulse } from '../js/services/motion.js';
const css = read(new URL('../css/app.css', import.meta.url), 'utf8');

test('the JavaScript and CSS motion tokens are the same numbers', () => {
  const tok = (n) => css.match(new RegExp(`--${n}:(\\d+)ms`))?.[1];
  assert.strictEqual(Number(tok('dur-1')), DUR.fast);
  assert.strictEqual(Number(tok('dur-2')), DUR.base);
  assert.strictEqual(Number(tok('dur-3')), DUR.slow);
  assert.ok(css.includes(`--ease-out:${EASE.out}`));
  assert.ok(css.includes(`--ease-in-out:${EASE.inOut}`));
});

test('no motion longer than 400ms and no animation of layout properties in the 0.14.0 block', () => {
  assert.ok(DUR.slow <= 400);
  const block = css.slice(css.indexOf('===== 0.14.0'));
  assert.ok(!/transition:[^;}]*\b(width|height|top|left|margin)\b/.test(block), 'transition on a layout property');
  assert.ok(!/@keyframes[^{]*\{[^}]*\b(width|height|top|left)\s*:/.test(block));
});

test('reduced motion: CSS removes looping animation and movement, and JavaScript helpers do nothing', () => {
  assert.match(css, /prefers-reduced-motion:reduce\)\{\s*\*,\*::before,\*::after\{animation-duration:\.01ms!important;animation-iteration-count:1!important/);
  assert.match(css, /transition-duration:\.01ms!important/);
  const prev = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: true });
  let animated = 0;
  const el = { animate: () => animated++, scrollIntoView: (o) => (el.opts = o), classList: { add() {}, remove() {} }, offsetWidth: 0 };
  assert.strictEqual(reduced(), true);
  assert.strictEqual(enter(el), null);
  reveal(el);
  assert.strictEqual(el.opts.behavior, 'auto');
  pulse(el);
  assert.strictEqual(animated, 0);
  globalThis.matchMedia = () => ({ matches: false });
  assert.strictEqual(reduced(), false);
  enter(el);
  assert.strictEqual(animated, 1);
  reveal(el);
  assert.strictEqual(el.opts.behavior, 'smooth');
  globalThis.matchMedia = prev;
});

test('stagger numbers at most ten children', () => {
  const kids = Array.from({ length: 15 }, () => ({ style: { set: {}, setProperty(k, v) { this.set[k] = v; } } }));
  stagger({ querySelectorAll: () => kids });
  assert.strictEqual(kids.filter((k) => k.style.set['--i'] !== undefined).length, 10);
  assert.strictEqual(kids[9].style.set['--i'], '9');
});
