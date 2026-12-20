import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { VERSION, FEEDBACK_URL } from '../js/config.js';
import {
  HOME_PREFS_KEY,
  HOME_LEVELS,
  defaultHomePrefs,
  sanitizeHomePrefs,
  loadHomePrefs,
  saveHomePrefs,
  getHomeLevel,
  isExistingUser,
  shouldShowWelcome,
} from '../js/services/home-prefs.js';
import {
  LAST_OPEN_KEY,
  WELCOME_BACK_DAYS,
  daysBetweenLocal,
  sanitizeLastOpen,
  loadLastOpen,
  saveLastOpen,
  recordAppOpen,
  shouldShowWelcomeBack,
  dismissWelcomeBack,
} from '../js/services/welcome-back.js';
import { USER_DATA_KEYS, collectUserData, restoreUserData, validateUserData } from '../js/services/user-data.js';
import { createBackup, parseBackup } from '../js/services/backup.js';
import { isSafeFeedbackUrl } from '../js/modules/settings.js';
import en from '../js/i18n/en.js';
import bn from '../js/i18n/bn.js';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

function memStore(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    keys: () => [...map.keys()],
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
  };
}

test('0.24.0: version, FEEDBACK_URL default, index.html stylesheet link, and SW precache', () => {
  assert.equal(VERSION, '0.24.0');
  assert.equal(FEEDBACK_URL, '');
  const html = read('../index.html');
  assert.ok(html.includes('css/upgrade-24.css'));
  const sw = read('../service-worker.js');
  assert.ok(sw.includes('muwazib-shell-0.24.0'));
  for (const f of ['js/services/home-prefs.js', 'js/services/welcome-back.js', 'css/upgrade-24.css']) {
    assert.ok(sw.includes("'" + f + "'"), 'SW must precache ' + f);
  }
});

test('0.24.0 B1: home-prefs sanitizer, whitelist, persistence, and existing-user detection', () => {
  assert.deepEqual(HOME_LEVELS, ['restart', 'build', 'steady']);
  assert.deepEqual(defaultHomePrefs(), { v: 1, level: 'steady', onboarded: true });
  assert.equal(sanitizeHomePrefs(null), null);
  assert.equal(sanitizeHomePrefs('bad'), null);
  assert.equal(sanitizeHomePrefs([]), null);
  assert.deepEqual(sanitizeHomePrefs({ level: 'restart', onboarded: false }), { v: 1, level: 'restart', onboarded: false });
  assert.deepEqual(sanitizeHomePrefs({ level: 'unknown-level', onboarded: 'yes' }), { v: 1, level: 'steady', onboarded: true });

  // Fresh install shows welcome
  const fresh = memStore();
  assert.equal(isExistingUser({ records: [], store: fresh }), false);
  assert.equal(shouldShowWelcome({ records: [], store: fresh }), true);

  // Existing user via records never sees welcome
  assert.equal(isExistingUser({ records: [{ id: '2026-06-01:fajr' }], store: fresh }), true);
  assert.equal(shouldShowWelcome({ records: [{ id: '2026-06-01:fajr' }], store: fresh }), false);

  // Existing user via any non-home key never sees welcome
  const withData = memStore({ 'muwazib-quran-read-v1': '{"last":null}' });
  assert.equal(isExistingUser({ records: [], store: withData }), true);
  assert.equal(shouldShowWelcome({ records: [], store: withData }), false);

  // Saved prefs suppress welcome and return chosen level
  assert.equal(saveHomePrefs({ v: 1, level: 'build', onboarded: true }, fresh), true);
  assert.equal(loadHomePrefs(fresh).level, 'build');
  assert.equal(getHomeLevel(fresh), 'build');
  assert.equal(shouldShowWelcome({ records: [], store: fresh }), false);

  // EXISTING_USER_KEYS covers every non-home key in USER_DATA_KEYS
  const nonHome = Object.entries(USER_DATA_KEYS).filter(([k]) => k !== 'home').map(([, v]) => v);
  for (const k of nonHome) {
    const s = memStore({ [k]: 'x' });
    assert.equal(isExistingUser({ records: [], store: s }), true, 'must detect existing key ' + k);
  }
});

test('0.24.0 B1: backup round-trip for muwazib-home-v1 and old backups stay valid', () => {
  assert.equal(USER_DATA_KEYS.home, HOME_PREFS_KEY);
  const store = memStore();
  saveHomePrefs({ v: 1, level: 'restart', onboarded: true }, store);
  const collected = collectUserData(store);
  assert.deepEqual(collected.home, { v: 1, level: 'restart', onboarded: true });

  const backup = createBackup(
    { theme: 'emerald', language: 'en', palette: 'green', style: 'glass', calm: false },
    [],
    undefined,
    undefined,
    collected
  );
  assert.equal(backup.backupVersion, 4);
  const parsed = parseBackup(JSON.stringify(backup));
  assert.deepEqual(parsed.userData.home, { v: 1, level: 'restart', onboarded: true });

  const target = memStore();
  const rr = restoreUserData(parsed.userData, target);
  assert.equal(rr.ok, true);
  assert.deepEqual(loadHomePrefs(target), { v: 1, level: 'restart', onboarded: true });

  // Invalid home field is rejected safely
  assert.throws(() => validateUserData({ home: 'not-an-object' }));

  // Older v4 backup without home still parses cleanly
  const oldBackup = createBackup(
    { theme: 'emerald', language: 'en', palette: 'green', style: 'glass', calm: false },
    [],
    undefined,
    undefined,
    { hijriAdjust: 0 }
  );
  const parsedOld = parseBackup(JSON.stringify(oldBackup));
  assert.equal(parsedOld.userData.home, undefined);
});

test('0.24.0 B3: welcome-back gap logic, first-open safety, dismiss persistence, month/year rollovers, and device-only isolation', () => {
  assert.equal(WELCOME_BACK_DAYS, 3);
  assert.equal(Object.values(USER_DATA_KEYS).includes(LAST_OPEN_KEY), false, 'muwazib-lastopen-v1 MUST NOT be in USER_DATA_KEYS');
  assert.equal(daysBetweenLocal('2026-06-01', '2026-06-03'), 2);
  assert.equal(daysBetweenLocal('2026-06-01', '2026-06-04'), 3);
  assert.equal(daysBetweenLocal('2026-12-30', '2027-01-02'), 3);
  assert.equal(daysBetweenLocal('2028-02-27', '2028-03-01'), 3); // leap year

  const store = memStore();
  // First-ever open never shows Welcome Back
  const first = recordAppOpen('2026-06-01', store);
  assert.equal(first.isFirstOpen, true);
  assert.equal(shouldShowWelcomeBack(first, '2026-06-01'), false);

  // 2-day gap does NOT trigger
  const twoDays = recordAppOpen('2026-06-03', store);
  assert.equal(twoDays.isFirstOpen, false);
  assert.equal(shouldShowWelcomeBack(twoDays, '2026-06-03'), false);

  // 3-day gap DOES trigger
  const threeDays = recordAppOpen('2026-06-06', store);
  assert.equal(threeDays.prevLastOpenOn, '2026-06-03');
  assert.equal(shouldShowWelcomeBack(threeDays, '2026-06-06'), true);

  // Dismissed same day suppresses card for rest of that day
  dismissWelcomeBack('2026-06-06', store);
  const afterDismiss = loadLastOpen(store);
  assert.equal(shouldShowWelcomeBack({ prevLastOpenOn: '2026-06-03', state: afterDismiss, isFirstOpen: false }, '2026-06-06'), false);

  // 10-day gap after that triggers again on the new day
  const tenDays = recordAppOpen('2026-06-16', store);
  assert.equal(tenDays.prevLastOpenOn, '2026-06-06');
  assert.equal(shouldShowWelcomeBack(tenDays, '2026-06-16'), true);

  // Sanitizer rejects invalid dates safely
  assert.equal(sanitizeLastOpen({ lastOpenOn: 'bad-date' }), null);
  assert.equal(saveLastOpen({ v: 1, lastOpenOn: '2026-06-16', dismissedOn: null, firstOpenedOn: '2026-06-01' }, store), true);
  assert.equal(collectUserData(store)[LAST_OPEN_KEY], undefined);
});

test('0.24.0 B6: FEEDBACK_URL validation allows only non-empty https:// URLs', () => {
  assert.equal(isSafeFeedbackUrl(''), false);
  assert.equal(isSafeFeedbackUrl('   '), false);
  assert.equal(isSafeFeedbackUrl('http://example.com/feedback'), false);
  assert.equal(isSafeFeedbackUrl('javascript:alert(1)'), false);
  assert.equal(isSafeFeedbackUrl('https://example.com/feedback'), true);
});

test('0.24.0: EN/BN key parity, calm wording in welcome-back, zero forbidden patterns in new JS files', () => {
  const enKeys = Object.keys(en).sort();
  const bnKeys = Object.keys(bn).sort();
  assert.deepEqual(enKeys, bnKeys, 'EN and BN key sets must match exactly');

  // Calm tone check on welcome-back & today-empty strings
  for (const k of ['wb_title', 'wb_body', 'wb_recordPrayer', 'wb_continueReading', 'hs_todayEmpty']) {
    const val = en[k].toLowerCase();
    for (const bad of ['missed', 'streak', 'behind', 'failed', 'overdue', 'must', 'required']) {
      assert.equal(val.includes(bad), false, 'key ' + k + ' must not contain guilt word: ' + bad);
    }
  }

  // Static checks on new JS files
  for (const f of ['js/services/home-prefs.js', 'js/services/welcome-back.js']) {
    const src = read('../' + f);
    assert.equal(/<nav[\s>]/i.test(src), false, f + ' must not contain semantic nav markup');
    assert.equal(/toISOString/.test(src), false, f + ' must not call toISOString');
  }

  // Check upgrade-24.css contains no red/danger hex or names
  const css = read('../css/upgrade-24.css');
  assert.equal(/#(?:ff0000|f00|dc2626|ef4444|b91c1c|e11d48|c00|900)\b|\b(?:red|crimson|danger)\b/i.test(css), false, 'upgrade-24.css must avoid red/danger tones');
});
