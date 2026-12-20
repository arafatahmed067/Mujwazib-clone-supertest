import test from 'node:test';
import assert from 'node:assert';
import { createBackup, parseBackup } from '../js/services/backup.js';
import { apply } from '../js/services/tracker.js';
import { USER_DATA_KEYS } from '../js/services/user-data.js';

const s = { theme: 'olive', language: 'bn', palette: 'blue' };
const r = [apply(null, '2026-01-01', 'fajr', 'qada')];
const sampleUserData = {
  quranRead: { last: { surah: 2, ayah: 255, updatedAt: 1000 }, bookmarks: [{ surah: 1, ayah: 1, label: 'Fatihah', savedAt: 1000 }], history: [], completedSurahs: [1], showArabic: true, showBangla: true },
  hadithBookmarks: [{ id: 'bukhari:1', title: 'Intentions', savedAt: 1000 }],
  hadithLang: 'both',
  duaBookmarks: [{ id: 'dua-1', title: 'Morning', savedAt: 1000 }],
  learnedNames: [1, 2, 3],
  learnWatched: { 'quran/pl1': ['vid1'] },
  learnPlayer: { vol: 80, muted: false, rate: 1.25 },
  location: { id: 'dhaka', name: 'Dhaka, Bangladesh', nameBn: 'ঢাকা, বাংলাদেশ', lat: 23.8103, lng: 90.4125, method: 'Karachi', madhab: 'Hanafi', source: 'preset' },
  hijriAdjust: -1,
  autoUpdate: true,
};
const good = createBackup(s, r, undefined, undefined, sampleUserData);

test('round trip (v4 with userData)', () => {
  assert.equal(good.backupVersion, 4);
  assert.deepStrictEqual(parseBackup(JSON.stringify(good)), { settings: s, records: r, userData: sampleUserData });
});

test('0.5.0 backup (v1) keeps records', () => {
  assert.deepStrictEqual(
    parseBackup(JSON.stringify({ app: 'muwazib', backupVersion: 1, schemaVersion: 1, settings: { theme: 'ivory', language: 'en' }, records: [] })),
    { settings: { theme: 'ivory', language: 'en' }, records: null }
  );
});

test('legacy v3 backup without userData still imports cleanly', () => {
  const v3 = { app: 'muwazib', backupVersion: 3, schemaVersion: 2, settings: s, records: r };
  assert.deepStrictEqual(parseBackup(JSON.stringify(v3)), { settings: s, records: r });
});

test('rejects bad input and bad userData', () => {
  const x = (o) => JSON.stringify({ ...good, ...o });
  for (const [t, m] of [
    ['{', /badJson/],
    ['{}', /notOurs/],
    [x({ backupVersion: 9 }), /badVersion/],
    [x({ records: [r[0], r[0]] }), /badData/],
    [x({ records: [{ ...r[0], status: 'x' }] }), /badData/],
    [x({ userData: 'invalid' }), /badData/],
    [x({ userData: { hijriAdjust: 9 } }), /badData/],
    [x({ userData: { learnedNames: [0, 120] } }), /badData/],
    [x({ userData: { hadithLang: 'fr' } }), /badData/],
    [x({ userData: { location: { lat: 'nope', lng: 90 } } }), /badData/],
  ]) assert.throws(() => parseBackup(t), m);
});

test('USER_DATA_KEYS registry excludes all caches', () => {
  const vals = Object.values(USER_DATA_KEYS);
  for (const cachePrefix of ['muwazib-ummah-v1:', 'muwazib-tafsir-v2:', 'muwazib-quran-wbw-v1:', 'muwazib-hadith-bn-v1', 'muwazib-hijri-cache-v1']) {
    assert.ok(!vals.some((k) => k.startsWith(cachePrefix)), `Cache key leaked into USER_DATA_KEYS: ${cachePrefix}`);
  }
});
