import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCatalogue, normalizeManualPlaylists } from '../js/services/playlists.js';

const A = 'dQw4w9WgXcQ';
const B = 'M7lc1UVf-VE';

test('manual playlists validate IDs, keep order and sanitize metadata', () => {
  const { ok, invalid } = normalizeManualPlaylists([
    { id: 'quran-start', title: ' Quran Basics ', language: 'bn', items: [
      { id: A, title: ' First ', titleBn: 'প্রথম', duration: 120.9, channel: 'Channel' },
      { id: B, title: 'Second' }
    ] },
    { id: 'bad', items: [{ id: 'invalid', title: 'Broken' }] },
    { id: 'quran-start', items: [{ id: A, title: 'Duplicate playlist' }] },
    { id: 'empty', items: [] }
  ]);
  assert.equal(ok.length, 1);
  assert.equal(ok[0].title, 'Quran Basics');
  assert.equal(ok[0].language, 'bn');
  assert.deepEqual(ok[0].items.map(v => v.id), [A, B]);
  assert.equal(ok[0].items[0].duration, 120);
  assert.deepEqual(invalid.map(x => x.id), ['bad', 'quran-start', 'empty']);
});

test('buildCatalogue creates local playlist entries and preserves individual tutorial videos', () => {
  const catalogue = buildCatalogue({
    quran: [{ id: 'quran-start', title: 'Quran Basics', items: [{ id: A, title: 'Lesson' }] }],
    salah: [{ id: 'salah-start', title: 'Salah Basics', items: [{ id: B, title: 'Lesson 1' }] }],
    videos: { quran: [], salah: [] }
  });
  assert.equal(catalogue.quran.entries[0].kind, 'manual');
  assert.equal(catalogue.quran.entries[0].items[0].id, A);
  assert.equal(catalogue.salah.entries[0].key, 'salah-start');
});
