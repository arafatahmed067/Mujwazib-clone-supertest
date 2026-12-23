import test from 'node:test';
import assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { VERSION } from '../js/config.js';
import { localIso } from '../js/services/tracker.js';
import { computeNextPrayer, formatCountdown } from '../js/services/location.js';
import { safeSetItem, clearAllCaches, isCacheKey, enforceCacheCap, CACHE_LIMITS, onStorageError } from '../js/services/storage.js';
import { collectUserData, restoreUserData, USER_DATA_KEYS } from '../js/services/user-data.js';
import { formatHijri } from '../js/services/hijri.js';
import { verifyArabicIntegrity } from '../js/quran-reading/store.js';
import { parseRamadanResponse } from '../js/modules/ramadan.js';
import en from '../js/i18n/en.js';
import bn from '../js/i18n/bn.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function makeFakeStorage({ maxBytes = Infinity } = {}) {
  const map = new Map();
  const usedBytes = () => {
    let total = 0;
    for (const [k, v] of map.entries()) total += (k.length + v.length) * 2;
    return total;
  };
  return {
    get length() { return map.size; },
    key(i) { return [...map.keys()][i] ?? null; },
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) {
      const str = String(v);
      const oldLen = map.has(k) ? (k.length + map.get(k).length) * 2 : 0;
      const newLen = (k.length + str.length) * 2;
      if (usedBytes() - oldLen + newLen > maxBytes) {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        err.code = 22;
        throw err;
      }
      map.set(k, str);
    },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
    _map: map,
  };
}

test('VERSION is 0.28.0', () => {
  assert.equal(VERSION, '0.28.0');
});

test('A1: localIso returns local calendar date across positive and negative timezones', () => {
  const trackerUrl = new URL('../js/services/tracker.js', import.meta.url).href;
  const dhaka = execFileSync(
    process.execPath,
    ['--input-type=module', '-e', `import { localIso } from ${JSON.stringify(trackerUrl)}; console.log(localIso(new Date('2026-12-20T20:30:00Z')));`],
    { env: { ...process.env, TZ: 'Asia/Dhaka' }, encoding: 'utf8' }
  ).trim();
  assert.equal(dhaka, '2026-12-21', '20:30Z in Asia/Dhaka (+6) must be 2026-12-21');

  const nyc = execFileSync(
    process.execPath,
    ['--input-type=module', '-e', `import { localIso } from ${JSON.stringify(trackerUrl)}; console.log(localIso(new Date('2026-12-21T03:00:00Z')));`],
    { env: { ...process.env, TZ: 'America/New_York' }, encoding: 'utf8' }
  ).trim();
  assert.equal(nyc, '2026-12-20', '03:00Z in America/New_York (-5) must be 2026-12-20');

  assert.match(localIso(), /^\d{4}-\d{2}-\d{2}$/);
});

test('A3: collectUserData and restoreUserData round-trip user keys and exclude caches', () => {
  const store = makeFakeStorage();
  // Seed caches (must be excluded)
  store.setItem('muwazib-ummah-v1:pt:23.81,90.41:Karachi:Hanafi:2026-12-20', JSON.stringify({ data: { x: 1 }, savedAt: 100 }));
  store.setItem('muwazib-tafsir-v2:bn_ibn_kathir:1:1', JSON.stringify({ text: 'tafsir', savedAt: 100 }));
  store.setItem('muwazib-quran-wbw-v1:1', JSON.stringify({ data: [], savedAt: 100 }));
  store.setItem('muwazib-hadith-bn-v1', JSON.stringify({ 'bukhari:1': 'bn' }));
  store.setItem('muwazib-hijri-cache-v1', JSON.stringify({ '2026-12': { savedAt: 100, days: {} } }));

  // Seed user data
  store.setItem(USER_DATA_KEYS.quranRead, JSON.stringify({ last: { surah: 2, ayah: 10, updatedAt: 123 }, bookmarks: [{ surah: 2, ayah: 255, label: 'Kursi', savedAt: 123 }], history: [], completedSurahs: [1, 112] }));
  store.setItem(USER_DATA_KEYS.hadithBookmarks, JSON.stringify([{ id: 'bukhari:1', title: 'Actions' }]));
  store.setItem(USER_DATA_KEYS.hadithLang, 'bn');
  store.setItem(USER_DATA_KEYS.duaBookmarks, JSON.stringify([{ id: 'dua:5', title: 'Travel' }]));
  store.setItem(USER_DATA_KEYS.learnedNames, JSON.stringify([3, 1, 2]));
  store.setItem(USER_DATA_KEYS.learnWatched, JSON.stringify({ 'salah/p1': ['v1', 'v2'] }));
  store.setItem(USER_DATA_KEYS.learnPlayer, JSON.stringify({ vol: 75, muted: true, rate: 1.5 }));
  store.setItem(USER_DATA_KEYS.location, JSON.stringify({ id: '_gps', name: 'GPS', nameBn: 'GPS', lat: 23.75, lng: 90.38, method: 'Karachi', madhab: 'Hanafi', source: 'gps' }));
  store.setItem(USER_DATA_KEYS.hijriAdjust, '-1');
  store.setItem(USER_DATA_KEYS.autoUpdate, 'false');

  const collected = collectUserData(store);
  assert.deepStrictEqual(collected.learnedNames, [1, 2, 3]);
  assert.equal(collected.hadithLang, 'bn');
  assert.equal(collected.hijriAdjust, -1);
  assert.equal(collected.autoUpdate, false);
  // Ensure no cache keys appear anywhere in serialized output
  const serialized = JSON.stringify(collected);
  assert.ok(!serialized.includes('tafsir'));
  assert.ok(!serialized.includes('muwazib-ummah-v1'));

  const target = makeFakeStorage();
  const res = restoreUserData(collected, target);
  assert.equal(res.ok, true);
  assert.equal(res.failed.length, 0);
  assert.deepStrictEqual(collectUserData(target), collected);
});

test('A4: safeSetItem prunes caches only on QuotaExceededError and protects user data', () => {
  const store = makeFakeStorage({ maxBytes: 1200 });
  // Put user data first
  assert.equal(safeSetItem(USER_DATA_KEYS.quranRead, JSON.stringify({ last: { surah: 1, ayah: 1 } }), { critical: true, store }), true);
  // Fill remaining space with old and new caches
  store.setItem('muwazib-tafsir-v2:old', JSON.stringify({ text: 'x'.repeat(180), savedAt: 100 }));
  store.setItem('muwazib-ummah-v1:newer', JSON.stringify({ data: 'y'.repeat(120), savedAt: 500 }));
  assert.equal(isCacheKey('muwazib-tafsir-v2:old'), true);
  assert.equal(isCacheKey(USER_DATA_KEYS.quranRead), false);

  // Critical user write that would exceed quota MUST prune cache and succeed, leaving user data intact
  const ok = safeSetItem(USER_DATA_KEYS.duaBookmarks, JSON.stringify([{ id: 'd1', text: 'z'.repeat(160) }]), { critical: true, store });
  assert.equal(ok, true);
  assert.ok(store.getItem(USER_DATA_KEYS.quranRead), 'Existing user data must NEVER be pruned');
  assert.equal(store.getItem('muwazib-tafsir-v2:old'), null, 'Oldest cache must be pruned first');

  // When storage is too small even after clearing all caches, critical write returns false and notifies listener
  let notified = false;
  const off = onStorageError(() => { notified = true; });
  const tinyStore = makeFakeStorage({ maxBytes: 20 });
  const failOk = safeSetItem(USER_DATA_KEYS.hadithBookmarks, 'x'.repeat(100), { critical: true, store: tinyStore });
  off();
  assert.equal(failOk, false);
  assert.equal(notified, true);
});

test('A4: enforceCacheCap evicts oldest entries beyond limit and clearAllCaches spares user data', () => {
  const store = makeFakeStorage();
  store.setItem(USER_DATA_KEYS.hijriAdjust, '1');
  for (let i = 0; i < 65; i++) {
    store.setItem(`muwazib-tafsir-v2:k${i}`, JSON.stringify({ text: 't', savedAt: i + 1 }));
  }
  enforceCacheCap('muwazib-tafsir-v2:', CACHE_LIMITS.tafsirMaxEntries, store);
  let count = 0;
  for (let i = 0; i < store.length; i++) {
    if (store.key(i).startsWith('muwazib-tafsir-v2:')) count++;
  }
  assert.equal(count, 60);
  assert.equal(store.getItem('muwazib-tafsir-v2:k0'), null, 'Oldest entry k0 must be evicted');
  assert.ok(store.getItem('muwazib-tafsir-v2:k64'), 'Newest entry k64 must remain');

  const cleared = clearAllCaches(store);
  assert.equal(cleared.removed, 60);
  assert.equal(store.getItem(USER_DATA_KEYS.hijriAdjust), '1', 'clearAllCaches must NEVER remove user data');
});

test('A5: service-worker.js does NOT skipWaiting in install and keeps JS shell consistent', () => {
  const sw = readFileSync(resolve(root, 'service-worker.js'), 'utf8');
  assert.match(sw, /muwazib-shell-0\.28\.0/);
  const installLine = sw.split('\n').find((l) => l.includes("addEventListener('install'"));
  assert.ok(installLine && !installLine.includes('skipWaiting'), 'install event must NOT call skipWaiting()');
  const messageLine = sw.split('\n').find((l) => l.includes("addEventListener('message'"));
  assert.ok(messageLine && messageLine.includes("skipWaiting"), 'message event must call skipWaiting() on skip');
  const nfLine = sw.split('\n').find((l) => l.includes('NETWORK_FIRST='));
  assert.ok(nfLine && !nfLine.includes('config.js') && !nfLine.includes('app.js'), 'config.js and app.js must not be network-first');
});

test('B2: computeNextPrayer excludes Sunrise and rolls over cleanly from Isha to tomorrow Fajr', () => {
  const mock = {
    prayer_times: { fajr: '05:14', sunrise: '06:35', dhuhr: '11:56', asr: '15:39', maghrib: '17:15', isha: '18:36' },
    prayer_datetimes: {
      fajr: '2026-12-19T05:14:00+06:00',
      sunrise: '2026-12-19T06:35:00+06:00',
      dhuhr: '2026-12-19T11:56:00+06:00',
      asr: '2026-12-19T15:39:00+06:00',
      maghrib: '2026-12-19T17:15:00+06:00',
      isha: '2026-12-19T18:36:00+06:00',
    },
  };
  // Between Fajr and Sunrise -> next must be Dhuhr (NOT Sunrise)
  const beforeSunrise = computeNextPrayer(mock, Date.parse('2026-12-19T05:45:00+06:00'));
  assert.equal(beforeSunrise.current.key, 'fajr');
  assert.equal(beforeSunrise.next.key, 'dhuhr');
  assert.equal(beforeSunrise.sunrise.time, '06:35');
  assert.equal(beforeSunrise.fajrEnded, false);

  // Between Sunrise and Dhuhr -> fajrEnded must be true, next is Dhuhr
  const afterSunrise = computeNextPrayer(mock, Date.parse('2026-12-19T07:00:00+06:00'));
  assert.equal(afterSunrise.next.key, 'dhuhr');
  assert.equal(afterSunrise.fajrEnded, true);

  // After Isha -> next must be tomorrow's Fajr
  const afterIsha = computeNextPrayer(mock, Date.parse('2026-12-19T22:00:00+06:00'));
  assert.equal(afterIsha.current.key, 'isha');
  assert.equal(afterIsha.next.key, 'fajr');
  assert.equal(afterIsha.next.tomorrow, true);
  assert.equal(formatCountdown(afterIsha.diffSec), '07:14:00');
});

test('B5: parseRamadanResponse parses defensively and rejects invalid shapes', () => {
  assert.deepStrictEqual(parseRamadanResponse(null), []);
  assert.deepStrictEqual(parseRamadanResponse({ bad: true }), []);
  const rows = parseRamadanResponse({
    days: [
      { day: 1, date: '2027-02-08', prayer_times: { fajr: '05:18', maghrib: '17:50' } },
      { day: 2, date: '2027-02-09' }, // incomplete -> skipped
    ],
  });
  assert.equal(rows.length, 1);
  assert.deepStrictEqual(rows[0], { day: 1, date: '2027-02-08', suhoor: '05:18', iftar: '17:50' });
});

test('B6: verifyArabicIntegrity passes matching SHA-256 and rejects tampered text', async () => {
  const verses = [{ arabic: 'بِسْمِ اللَّهِ' }, { arabic: 'الْحَمْدُ لِلَّهِ' }];
  const digest = createHash('sha256').update(verses.map((v) => v.arabic).join('\n'), 'utf8').digest('hex');
  const manifest = { hashes: { '1': digest } };
  assert.equal(await verifyArabicIntegrity(verses, 1, manifest), true);
  await assert.rejects(
    verifyArabicIntegrity([{ arabic: 'TAMPERED' }, verses[1]], 1, manifest),
    /integrity mismatch/
  );
  // Missing manifest skips cleanly without throwing
  assert.equal(await verifyArabicIntegrity(verses, 1, null), true);
});

test('C3: formatHijri displays unavailable state honestly instead of a fake date', () => {
  assert.equal(formatHijri({ unavailable: true }, 'en'), 'Hijri date unavailable');
  assert.equal(formatHijri({ unavailable: true }, 'bn'), 'হিজরি তারিখ পাওয়া যায়নি');
});

test('i18n EN and BN contain all new 0.20.1 keys and honest privacy wording', () => {
  const keys = Object.keys(en);
  assert.deepStrictEqual(keys.sort(), Object.keys(bn).sort());
  assert.ok(en.privacy.includes('ummahapi.com'));
  assert.ok(bn.privacy.includes('ummahapi.com'));
});
