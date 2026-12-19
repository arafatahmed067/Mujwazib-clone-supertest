import test from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSION } from '../js/config.js';
import { safeSetItem, hasCriticalSaveError, _resetStorageErrorForTest, clearAllCaches } from '../js/services/storage.js';
import { USER_DATA_KEYS, collectUserData, restoreUserData, findAbsentUserDataKeys, removeUserDataKeys } from '../js/services/user-data.js';
import { findRamadanForYear, findRamadansInYear } from '../js/modules/ramadan.js';
import { shouldShowBackupReminder, recordBackupExport, snoozeBackupReminder, getLastBackupAt, getBackupSnoozeUntil } from '../js/services/backup-reminder.js';
import { recordApiError, clearApiError, getApiErrors, formatHealthText } from '../js/services/health.js';
import en from '../js/i18n/en.js';
import bn from '../js/i18n/bn.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function makeFakeStorage({ alwaysThrow = false } = {}) {
  const map = new Map();
  return {
    get length() { return map.size; },
    key(i) { return [...map.keys()][i] ?? null; },
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) {
      if (alwaysThrow) {
        const e = new Error('Quota exceeded');
        e.name = 'QuotaExceededError';
        e.code = 22;
        throw e;
      }
      map.set(k, String(v));
    },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
  };
}

test('VERSION is 0.21.0', () => {
  assert.equal(VERSION, '0.21.0');
});

test('A1: storageFull keeps original Quran audio wording and userSaveFailed is separate', () => {
  assert.equal(en.storageFull, 'Not enough storage. Existing downloads are safe.');
  assert.equal(bn.storageFull, 'যথেষ্ট জায়গা নেই। আগের ডাউনলোড অক্ষত আছে।');
  assert.ok(en.userSaveFailed.includes('Clear cached data'));
  assert.ok(bn.userSaveFailed.includes('ক্যাশ করা তথ্য মুছুন'));

  const appJs = readFileSync(resolve(root, 'js/app.js'), 'utf8');
  assert.ok(appJs.includes("toast('userSaveFailed')"), 'app.js must use userSaveFailed');
  assert.ok(appJs.includes('10000'), 'app.js must throttle storage error toast to 10s');

  _resetStorageErrorForTest();
  assert.equal(hasCriticalSaveError(), false);
  const fullStore = makeFakeStorage({ alwaysThrow: true });
  assert.equal(safeSetItem(USER_DATA_KEYS.duaBookmarks, '[]', { critical: true, store: fullStore }), false);
  assert.equal(hasCriticalSaveError(), true);

  // Clearing caches clears the critical save warning flag
  clearAllCaches(makeFakeStorage());
  assert.equal(hasCriticalSaveError(), false);
});

test('A2: findAbsentUserDataKeys + removeUserDataKeys fully revert import on Undo without touching caches or old snapshots', () => {
  const store = makeFakeStorage();
  // Seed a cache and one existing user key
  store.setItem('muwazib-ummah-v1:keepme', '{"x":1}');
  store.setItem(USER_DATA_KEYS.hadithLang, 'en');

  const incoming = {
    hadithLang: 'bn',
    duaBookmarks: [{ id: 'd1', title: 'Morning' }],
    learnedNames: [1, 2],
  };
  const prev = collectUserData(store);
  const absent = findAbsentUserDataKeys(incoming, store);
  assert.deepStrictEqual(absent.sort(), ['duaBookmarks', 'learnedNames']);

  // Perform import
  restoreUserData(incoming, store);
  assert.ok(store.getItem(USER_DATA_KEYS.duaBookmarks));
  assert.ok(store.getItem(USER_DATA_KEYS.learnedNames));

  // Perform Undo: restore prev + remove absent (plus try sneaking in cache/unknown keys — must be ignored)
  restoreUserData(prev, store);
  const rr = removeUserDataKeys([...absent, 'notRegistered', 'muwazib-ummah-v1:keepme'], store);
  assert.deepStrictEqual(rr.removed.sort(), ['duaBookmarks', 'learnedNames']);
  assert.equal(store.getItem(USER_DATA_KEYS.duaBookmarks), null);
  assert.equal(store.getItem(USER_DATA_KEYS.learnedNames), null);
  assert.equal(store.getItem(USER_DATA_KEYS.hadithLang), 'en');
  assert.equal(store.getItem('muwazib-ummah-v1:keepme'), '{"x":1}', 'Cache key must NEVER be removed');

  // Old snapshot without userDataAbsent removes nothing
  assert.deepStrictEqual(removeUserDataKeys(undefined, store), { removed: [], failed: [] });
  assert.deepStrictEqual(removeUserDataKeys([], store), { removed: [], failed: [] });
});

test('A3: findRamadanForYear matches Intl islamic-umalqura for 2027, 2028, 2030 and handles double Ramadan / missing safely', () => {
  for (const year of [2027, 2028, 2030]) {
    const r = findRamadanForYear(year, `${year}-01-01`);
    assert.ok(r, `Ramadan must be found for ${year}`);
    const [sy, sm, sd] = r.startDate.split('-').map(Number);
    const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'numeric', year: 'numeric' });
    const parts = fmt.formatToParts(new Date(sy, sm - 1, sd, 12, 0, 0));
    const m = Number(parts.find((p) => p.type === 'month').value);
    const hy = Number(parts.find((p) => p.type === 'year').value);
    assert.equal(m, 9, `Start date ${r.startDate} must be Hijri month 9`);
    assert.equal(hy, r.hijriYear, `Hijri year for ${year} must match Intl`);
  }
  // 2030 contains two Ramadans (Jan 2030 & Dec 2030)
  const r2030List = findRamadansInYear(2030);
  assert.equal(r2030List.length, 2, '2030 must detect both Ramadan occurrences');
  assert.equal(findRamadanForYear(2030, '2030-06-01').hijriYear, r2030List[1].hijriYear);
  // Out-of-range year returns null safely without crashing
  assert.equal(findRamadanForYear(1800), null);
});

test('A4: index.html external font host matches documented privacy list', () => {
  const html = readFileSync(resolve(root, 'index.html'), 'utf8');
  const css = readFileSync(resolve(root, 'css/upgrade-20.css'), 'utf8');
  const sec = readFileSync(resolve(root, 'SECURITY_PRIVACY.md'), 'utf8');
  const hasGoogleFonts = html.includes('fonts.googleapis.com');
  assert.equal(hasGoogleFonts, true, 'Google Fonts link kept honestly because local font misses U+08D3-08E3 & U+08FF');
  assert.ok(sec.includes('fonts.googleapis.com'), 'Privacy doc must list Google Fonts while link exists');
  assert.ok(css.includes('AmiriQuran-Regular.woff2'), 'Ready-to-enable @font-face rules must be documented');
});

test('B1: backup reminder date logic (never, 29d, 31d, snoozed)', () => {
  const DAY = 86_400_000;
  const now = Date.parse('2026-12-20T12:00:00Z');
  // Never exported, only 5 days of data -> false
  assert.equal(shouldShowBackupReminder({ lastBackupAt: null, firstDataDate: new Date(now - 5 * DAY).toISOString(), nowMs: now }), false);
  // Never exported, 7 days of data -> true
  assert.equal(shouldShowBackupReminder({ lastBackupAt: null, firstDataDate: new Date(now - 7 * DAY).toISOString(), nowMs: now }), true);
  // Exported 29 days ago -> false
  assert.equal(shouldShowBackupReminder({ lastBackupAt: new Date(now - 29 * DAY).toISOString(), nowMs: now }), false);
  // Exported 31 days ago -> true
  assert.equal(shouldShowBackupReminder({ lastBackupAt: new Date(now - 31 * DAY).toISOString(), nowMs: now }), true);
  // Exported 31 days ago, snoozed until tomorrow -> false
  assert.equal(shouldShowBackupReminder({ lastBackupAt: new Date(now - 31 * DAY).toISOString(), snoozedUntil: new Date(now + DAY).toISOString(), nowMs: now }), false);
  // Exported 31 days ago, snooze expired -> true
  assert.equal(shouldShowBackupReminder({ lastBackupAt: new Date(now - 31 * DAY).toISOString(), snoozedUntil: new Date(now - DAY).toISOString(), nowMs: now }), true);

  const store = makeFakeStorage();
  recordBackupExport(now, store);
  assert.equal(getLastBackupAt(store), new Date(now).toISOString());
  snoozeBackupReminder(now, store);
  assert.equal(getBackupSnoozeUntil(store), new Date(now + 14 * DAY).toISOString());
});

test('B2: Quran view exposes Save all 114 surahs and Cancel wired to saveSurahStrict', () => {
  const viewJs = readFileSync(resolve(root, 'js/quran-reading/view.js'), 'utf8');
  assert.ok(viewJs.includes('data-rd="dl-all"'));
  assert.ok(viewJs.includes('data-rd="dl-cancel"'));
  assert.ok(viewJs.includes('saveSurahStrict'));
});

test('B3: formatHealthText contains diagnostics and NO personal data', () => {
  recordApiError('ummahapi', 'http_503');
  assert.equal(getApiErrors().ummahapi.code, 'http_503');
  const txt = formatHealthText({
    appVersion: '0.21.0',
    swState: 'controlling',
    shellCachePresent: true,
    idbOk: true,
    localStorageUserBytes: 2048,
    localStorageCacheBytes: 4096,
    criticalSaveError: false,
    integrityStatus: 'placeholder',
    lastApiErrors: getApiErrors(),
    generatedAt: '2026-12-20T00:00:00.000Z',
  });
  assert.ok(txt.includes('Version: 0.21.0'));
  assert.ok(txt.includes('ummahapi=http_503'));
  assert.ok(!/23\.81|90\.41|Dhaka|bookmark/i.test(txt));
  clearApiError('ummahapi');
  assert.equal(getApiErrors().ummahapi, undefined);
});

test('i18n EN and BN stay in exact key parity', () => {
  assert.deepStrictEqual(Object.keys(en).sort(), Object.keys(bn).sort());
});
