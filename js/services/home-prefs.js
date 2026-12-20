/* ==========================================================================
   MUWAZIB 0.24.0 — Home Layout Preferences & First-Run Welcome State
   Stores only the user's chosen Home layout level and whether onboarding
   has been seen. Never changes religious content or user records.
   ========================================================================== */

import { safeSetItem } from './storage.js';

export const HOME_PREFS_KEY = 'muwazib-home-v1';
export const HOME_LEVELS = Object.freeze(['restart', 'build', 'steady']);

const VALID_LEVELS = new Set(HOME_LEVELS);
const EXISTING_USER_KEYS = Object.freeze([
  'muwazib-quran-read-v1',
  'muwazib-ummah-hadith-bm-v1',
  'muwazib-hadith-lang-v1',
  'muwazib-dua-bm-v1',
  'muwazib-names-learned-v1',
  'muwazib-learn-watched-v1',
  'muwazib-player',
  'muwazib-location-v1',
  'muwazib-hijri-adjust-v1',
  'muwazib-auto-update-v1',
  'muwazib-last-backup-v1',
  'muwazib-reminders-v1',
  'muwazib-hifz-v1',
  'muwazib-akhirah-v1',
]);

function getStore(store) {
  if (store) return store;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function defaultHomePrefs() {
  return { v: 1, level: 'steady', onboarded: true };
}

export function sanitizeHomePrefs(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const level = VALID_LEVELS.has(raw.level) ? raw.level : 'steady';
  const onboarded = typeof raw.onboarded === 'boolean' ? raw.onboarded : true;
  return { v: 1, level, onboarded };
}

export function loadHomePrefs(store = null) {
  const s = getStore(store);
  if (!s) return null;
  try {
    const raw = s.getItem(HOME_PREFS_KEY);
    if (raw === null || raw === undefined || raw === '') return null;
    const parsed = JSON.parse(raw);
    return sanitizeHomePrefs(parsed);
  } catch {
    return null;
  }
}

export function saveHomePrefs(data, store = null) {
  const clean = sanitizeHomePrefs(data);
  if (!clean) return false;
  const s = getStore(store);
  if (!s) return false;
  return safeSetItem(HOME_PREFS_KEY, JSON.stringify(clean), { critical: true, store: s });
}

export function getHomeLevel(store = null) {
  const prefs = loadHomePrefs(store);
  return prefs ? prefs.level : 'steady';
}

export function isExistingUser({ records = [], store = null, userKeys = null } = {}) {
  if (Array.isArray(records) && records.length > 0) return true;
  const s = getStore(store);
  if (!s) return false;
  const keys = Array.isArray(userKeys) && userKeys.length ? userKeys : EXISTING_USER_KEYS;
  for (const key of keys) {
    if (key === HOME_PREFS_KEY) continue;
    try {
      const val = s.getItem(key);
      if (val !== null && val !== undefined && val !== '') return true;
    } catch {
      /* ignore inaccessible storage key */
    }
  }
  return false;
}

export function shouldShowWelcome({ records = [], store = null, userKeys = null } = {}) {
  const existing = loadHomePrefs(store);
  if (existing !== null) return false;
  return !isExistingUser({ records, store, userKeys });
}
