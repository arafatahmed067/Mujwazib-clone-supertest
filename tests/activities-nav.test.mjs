import test from 'node:test';
import assert from 'node:assert';
import { readFileSync as read, readdirSync as ls, existsSync } from 'node:fs';
import { parseActivitiesHash as parse, activitiesHash as make } from '../js/modules/learn.js';
import { AREAS } from '../js/config.js';
const root = new URL('../', import.meta.url);
const src = (f) => read(new URL(f, root), 'utf8');

test('activities addresses', () => {
  assert.deepStrictEqual(parse('#activities'), { page: 'list' });
  assert.deepStrictEqual(parse('#activities/quran/quran-learning'), { page: 'playlist', set: 'quran', id: 'quran-learning', vid: null });
  assert.deepStrictEqual(parse('#activities/salah/s1/dQw4w9WgXcQ'), { page: 'playlist', set: 'salah', id: 's1', vid: 'dQw4w9WgXcQ' });
  assert.deepStrictEqual(parse('#activities/salah/s1/short'), { page: 'playlist', set: 'salah', id: 's1', vid: null });
});
test('unknown sets, bad ids and other areas fall back to the list', () => {
  for (const h of ['#activities/other/x', '#activities/quran', '#activities/quran/<x>', '#activities/quran/' + 'a'.repeat(80), '#home', undefined, '']) assert.deepStrictEqual(parse(h), { page: 'list' }, String(h));
});
test('make and parse round-trip', () => {
  for (const r of [{ page: 'list' }, { page: 'playlist', set: 'quran', id: 'a_b', vid: null }, { page: 'playlist', set: 'salah', id: 'x', vid: 'dQw4w9WgXcQ' }]) assert.deepStrictEqual(parse(make(r)), r);
});

test('Activities is the single learning destination: no Video Tutorial area, module, route link or text remains', () => {
  assert.ok(!AREAS.some((a) => a.id === 'tutorials'));
  assert.ok(AREAS.some((a) => a.id === 'activities' && a.enabled));
  assert.ok(!existsSync(new URL('js/modules/tutorials.js', root)));
  for (const f of ['js/modules/index.js', 'js/modules/home.js', 'js/modules/icons.js', 'js/config.js']) assert.ok(!/tutorials/.test(src(f)), f);
  assert.ok(!/href="#tutorials/.test(ls(new URL('js/modules', root)).map((f) => src('js/modules/' + f)).join('\n')));
});
test('old #tutorials links are redirected to Activities by the shell', () => {
  assert.match(src('js/app.js'), /LEGACY=\{tutorials:'activities'\}/);
});
test('the earlier single-video file still feeds Activities', () => {
  assert.match(src('js/modules/learn.js'), /tutorial-videos\.js/);
  assert.match(src('js/services/playlists.js'), /sectionVideos/);
});
