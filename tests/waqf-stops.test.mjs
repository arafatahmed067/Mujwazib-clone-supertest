import test from 'node:test';
import assert from 'node:assert/strict';
import { listWaqfStops } from '../js/quran-reading/waqf.js';
const cls = (t) => listWaqfStops(t).map((s) => s.info.cls);
test('saktah is only a pause at the end of a word', () => {
  assert.deepEqual(cls('مَنۡ\u06DC رَاقٖ'), ['wq-sakta']);
  assert.deepEqual(cls('وَيَبۡصُ\u06DCطُ'), []);
});
test('every sign is listed in reading order', () => {
  assert.deepEqual(cls('a\u06DA b \u06D8 c\u06DC\u06D7'), ['wq-jaiz', 'wq-lazim', 'wq-sakta', 'wq-waqf']);
});
