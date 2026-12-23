/* ==========================================================================
   MUWAZIB 0.21.0 — User Data Registry (Backup & Restore)
   Single source of truth for user-data keys stored in localStorage.
   All keys below were verified via grep against the codebase.
   Caches (ummah API, tafsir, word-by-word, Bangla hadith, Hijri AlAdhan)
   are NEVER included here and NEVER exported in backups.
   ========================================================================== */
import { safeSetItem } from './storage.js';
import { sanitizeReminderPrefs } from './reminders.js';
import { sanitizeHifz, HIFZ_KEY } from './hifz.js';
import { sanitizeAkhirah, AKHIRAH_KEY } from './akhirah.js';
import { sanitizeAfterSalah, AFTER_SALAH_KEY } from './after-salah.js';

export const USER_DATA_KEYS = Object.freeze({
  quranRead: 'muwazib-quran-read-v1',
  hadithBookmarks: 'muwazib-ummah-hadith-bm-v1',
  hadithLang: 'muwazib-hadith-lang-v1',
  duaBookmarks: 'muwazib-dua-bm-v1',
  learnedNames: 'muwazib-names-learned-v1',
  learnWatched: 'muwazib-learn-watched-v1',
  learnPlayer: 'muwazib-player',
  location: 'muwazib-location-v1',
  hijriAdjust: 'muwazib-hijri-adjust-v1',
  autoUpdate: 'muwazib-auto-update-v1',
  lastBackupAt: 'muwazib-last-backup-v1',
  reminders: 'muwazib-reminders-v1',
  hifz: HIFZ_KEY,
  akhirah: AKHIRAH_KEY,
  afterSalah: AFTER_SALAH_KEY,
});

const MAX_BOOKMARKS = 200;
const MAX_HISTORY = 50;
const MAX_LEARNED = 99;
const MAX_WATCHED_KEYS = 200;
const MAX_WATCHED_IDS = 500;
const VALID_TAFSIRS = new Set(['bn_ibn_kathir', 'bn_ahsanul', 'bn_zakaria', 'en_ibn_kathir', 'en_maarif']);
const VALID_RATES = new Set([0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]);
const VALID_HADITH_LANGS = new Set(['bn', 'en', 'both']);

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isIntIn = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const safeStr = (v, max = 300) => (typeof v === 'string' ? v.slice(0, max) : '');

function getStore(store) {
  if (store) return store;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function parseJson(raw) {
  if (raw === null || raw === undefined) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function sanitizeQuranRead(val) {
  if (!isObj(val)) return null;
  const out = {};
  if (val.last === null) {
    out.last = null;
  } else if (isObj(val.last) && isIntIn(val.last.surah, 1, 114) && isIntIn(val.last.ayah, 1, 286)) {
    out.last = {
      surah: val.last.surah,
      ayah: val.last.ayah,
      ...(Number.isFinite(val.last.updatedAt) ? { updatedAt: val.last.updatedAt } : {}),
    };
  } else {
    out.last = null;
  }
  out.bookmarks = Array.isArray(val.bookmarks)
    ? val.bookmarks
        .filter((b) => isObj(b) && isIntIn(b.surah, 1, 114) && isIntIn(b.ayah, 1, 286))
        .slice(0, MAX_BOOKMARKS)
        .map((b) => ({
          surah: b.surah,
          ayah: b.ayah,
          label: safeStr(b.label, 120),
          ...(Number.isFinite(b.savedAt) ? { savedAt: b.savedAt } : {}),
        }))
    : [];
  out.history = Array.isArray(val.history)
    ? val.history
        .filter((h) => isObj(h) && isIntIn(h.surah, 1, 114) && isIntIn(h.ayah, 1, 286))
        .slice(0, MAX_HISTORY)
        .map((h) => ({
          surah: h.surah,
          ayah: h.ayah,
          ...(Number.isFinite(h.visitedAt) ? { visitedAt: h.visitedAt } : {}),
        }))
    : [];
  out.completedSurahs = Array.isArray(val.completedSurahs)
    ? [...new Set(val.completedSurahs.filter((n) => isIntIn(n, 1, 114)))].sort((a, b) => a - b)
    : [];
  for (const k of ['showArabic', 'showBangla', 'showEnglish', 'showBnTranslit', 'showEnTranslit', 'showWaqf', 'showWords']) {
    if (typeof val[k] === 'boolean') out[k] = val[k];
  }
  if (val.readingFlow === 'ayah' || val.readingFlow === 'continuous') out.readingFlow = val.readingFlow;
  if (val.wbwSource === 'bn' || val.wbwSource === 'en') out.wbwSource = val.wbwSource;
  if (VALID_TAFSIRS.has(val.tafsirKey)) out.tafsirKey = val.tafsirKey;
  if (val.readerTheme === 'auto' || val.readerTheme === 'light' || val.readerTheme === 'dark') out.readerTheme = val.readerTheme;
  if (val.lineSpacing === 'normal' || val.lineSpacing === 'relaxed' || val.lineSpacing === 'spacious') out.lineSpacing = val.lineSpacing;
  if (Number.isInteger(val.arStep)) out.arStep = clamp(val.arStep, 0, 4);
  if (Number.isInteger(val.bnStep)) out.bnStep = clamp(val.bnStep, 0, 3);
  return out;
}

function sanitizeBookmarkArray(val) {
  if (!Array.isArray(val)) return null;
  const out = [];
  for (const item of val) {
    if (!isObj(item)) return null;
    if (item.id === undefined || (typeof item.id !== 'string' && typeof item.id !== 'number')) continue;
    const copy = {};
    for (const [k, v] of Object.entries(item)) {
      if (typeof v === 'string') copy[k] = v.slice(0, 4000);
      else if (typeof v === 'number' && Number.isFinite(v)) copy[k] = v;
      else if (typeof v === 'boolean' || v === null) copy[k] = v;
    }
    out.push(copy);
    if (out.length >= MAX_BOOKMARKS) break;
  }
  return out;
}

function sanitizeLearnedNames(val) {
  if (!Array.isArray(val)) return null;
  const nums = [...new Set(val.filter((n) => isIntIn(n, 1, MAX_LEARNED)))].sort((a, b) => a - b);
  return nums;
}

function sanitizeLearnWatched(val) {
  if (!isObj(val)) return null;
  const out = {};
  let count = 0;
  for (const [k, v] of Object.entries(val)) {
    if (count >= MAX_WATCHED_KEYS) break;
    if (typeof k !== 'string' || k.length > 160 || !Array.isArray(v)) continue;
    out[k] = [...new Set(v.filter((id) => typeof id === 'string' && id.length <= 64))].slice(0, MAX_WATCHED_IDS);
    count++;
  }
  return out;
}

function sanitizeLearnPlayer(val) {
  if (!isObj(val)) return null;
  return {
    vol: Number.isFinite(val.vol) ? clamp(val.vol, 0, 100) : 100,
    muted: !!val.muted,
    rate: VALID_RATES.has(val.rate) ? val.rate : 1,
  };
}

function sanitizeLocation(val) {
  if (!isObj(val)) return null;
  if (!Number.isFinite(val.lat) || !Number.isFinite(val.lng)) return null;
  const out = {
    id: safeStr(val.id, 64) || 'dhaka',
    name: safeStr(val.name, 120),
    nameBn: safeStr(val.nameBn, 120),
    lat: clamp(Number(val.lat), -90, 90),
    lng: clamp(Number(val.lng), -180, 180),
    method: safeStr(val.method, 64) || 'Karachi',
    madhab: val.madhab === 'Shafi' ? 'Shafi' : 'Hanafi',
    source: val.source === 'gps' ? 'gps' : 'preset',
  };
  return out;
}

/**
 * Validates and normalizes a userData object from a backup or undo snapshot.
 * Throws Error('badData') if top-level shape or any present field is invalid.
 */
export function validateUserData(obj) {
  if (!isObj(obj)) throw new Error('badData');
  const out = {};

  if (obj.quranRead !== undefined) {
    const clean = sanitizeQuranRead(obj.quranRead);
    if (!clean) throw new Error('badData');
    out.quranRead = clean;
  }
  if (obj.hadithBookmarks !== undefined) {
    const clean = sanitizeBookmarkArray(obj.hadithBookmarks);
    if (!clean) throw new Error('badData');
    out.hadithBookmarks = clean;
  }
  if (obj.hadithLang !== undefined) {
    if (!VALID_HADITH_LANGS.has(obj.hadithLang)) throw new Error('badData');
    out.hadithLang = obj.hadithLang;
  }
  if (obj.duaBookmarks !== undefined) {
    const clean = sanitizeBookmarkArray(obj.duaBookmarks);
    if (!clean) throw new Error('badData');
    out.duaBookmarks = clean;
  }
  if (obj.learnedNames !== undefined) {
    if (!Array.isArray(obj.learnedNames) || !obj.learnedNames.every((n) => isIntIn(n, 1, MAX_LEARNED))) {
      throw new Error('badData');
    }
    out.learnedNames = sanitizeLearnedNames(obj.learnedNames);
  }
  if (obj.learnWatched !== undefined) {
    const clean = sanitizeLearnWatched(obj.learnWatched);
    if (!clean) throw new Error('badData');
    out.learnWatched = clean;
  }
  if (obj.learnPlayer !== undefined) {
    const clean = sanitizeLearnPlayer(obj.learnPlayer);
    if (!clean) throw new Error('badData');
    out.learnPlayer = clean;
  }
  if (obj.location !== undefined) {
    const clean = sanitizeLocation(obj.location);
    if (!clean) throw new Error('badData');
    out.location = clean;
  }
  if (obj.hijriAdjust !== undefined) {
    const v = Number(obj.hijriAdjust);
    if (!Number.isInteger(v) || v < -2 || v > 2) throw new Error('badData');
    out.hijriAdjust = v;
  }
  if (obj.autoUpdate !== undefined) {
    if (typeof obj.autoUpdate !== 'boolean') throw new Error('badData');
    out.autoUpdate = obj.autoUpdate;
  }
  if (obj.lastBackupAt !== undefined) {
    if (typeof obj.lastBackupAt !== 'string' || Number.isNaN(Date.parse(obj.lastBackupAt))) throw new Error('badData');
    out.lastBackupAt = obj.lastBackupAt;
  }
  if (obj.reminders !== undefined) {
    const cleanRem = sanitizeReminderPrefs(obj.reminders);
    if (!cleanRem) throw new Error('badData');
    out.reminders = cleanRem;
  }
  if (obj.hifz !== undefined) {
    const cleanHifz = sanitizeHifz(obj.hifz);
    if (!cleanHifz) throw new Error('badData');
    out.hifz = cleanHifz;
  }
  if (obj.akhirah !== undefined) {
    const cleanAkh = sanitizeAkhirah(obj.akhirah);
    if (!cleanAkh) throw new Error('badData');
    out.akhirah = cleanAkh;
  }
  if (obj.afterSalah !== undefined) {
    const cleanAs = sanitizeAfterSalah(obj.afterSalah);
    if (!cleanAs) throw new Error('badData');
    out.afterSalah = cleanAs;
  }

  return out;
}

/**
 * Collects all present user-data entries from localStorage (never caches).
 */
export function collectUserData(store = null) {
  const s = getStore(store);
  const out = {};
  if (!s) return out;

  const readJson = (key) => parseJson(s.getItem(key));

  const qr = readJson(USER_DATA_KEYS.quranRead);
  if (isObj(qr)) {
    const clean = sanitizeQuranRead(qr);
    if (clean) out.quranRead = clean;
  }

  const hbm = readJson(USER_DATA_KEYS.hadithBookmarks);
  if (Array.isArray(hbm)) {
    const clean = sanitizeBookmarkArray(hbm);
    if (clean) out.hadithBookmarks = clean;
  }

  const hl = s.getItem(USER_DATA_KEYS.hadithLang);
  if (hl && VALID_HADITH_LANGS.has(hl)) out.hadithLang = hl;

  const dbm = readJson(USER_DATA_KEYS.duaBookmarks);
  if (Array.isArray(dbm)) {
    const clean = sanitizeBookmarkArray(dbm);
    if (clean) out.duaBookmarks = clean;
  }

  const ln = readJson(USER_DATA_KEYS.learnedNames);
  if (Array.isArray(ln)) {
    const clean = sanitizeLearnedNames(ln);
    if (clean) out.learnedNames = clean;
  }

  const lw = readJson(USER_DATA_KEYS.learnWatched);
  if (isObj(lw)) {
    const clean = sanitizeLearnWatched(lw);
    if (clean) out.learnWatched = clean;
  }

  const lp = readJson(USER_DATA_KEYS.learnPlayer);
  if (isObj(lp)) {
    const clean = sanitizeLearnPlayer(lp);
    if (clean) out.learnPlayer = clean;
  }

  const loc = readJson(USER_DATA_KEYS.location);
  if (isObj(loc)) {
    const clean = sanitizeLocation(loc);
    if (clean) out.location = clean;
  }

  const adjRaw = s.getItem(USER_DATA_KEYS.hijriAdjust);
  if (adjRaw !== null && adjRaw !== '') {
    const adj = Number(adjRaw);
    if (Number.isInteger(adj) && adj >= -2 && adj <= 2) out.hijriAdjust = adj;
  }

  const auRaw = s.getItem(USER_DATA_KEYS.autoUpdate);
  if (auRaw === 'true' || auRaw === 'false') out.autoUpdate = auRaw === 'true';

  const lbRaw = s.getItem(USER_DATA_KEYS.lastBackupAt);
  if (lbRaw && !Number.isNaN(Date.parse(lbRaw))) out.lastBackupAt = lbRaw;

  const remRaw = readJson(USER_DATA_KEYS.reminders);
  if (isObj(remRaw)) {
    const cleanRem = sanitizeReminderPrefs(remRaw);
    if (cleanRem) out.reminders = cleanRem;
  }
  const hifzRaw = readJson(USER_DATA_KEYS.hifz);
  if (isObj(hifzRaw)) {
    const cleanHifz = sanitizeHifz(hifzRaw);
    if (cleanHifz) out.hifz = cleanHifz;
  }
  const akhRaw = readJson(USER_DATA_KEYS.akhirah);
  if (isObj(akhRaw)) {
    const cleanAkh = sanitizeAkhirah(akhRaw);
    if (cleanAkh) out.akhirah = cleanAkh;
  }
  const asRaw = readJson(USER_DATA_KEYS.afterSalah);
  if (isObj(asRaw)) {
    const cleanAs = sanitizeAfterSalah(asRaw);
    if (cleanAs) out.afterSalah = cleanAs;
  }

  return out;
}

/**
 * Restores a validated userData object back to localStorage.
 * Returns { ok: boolean, failed: string[], restored: string[] }.
 * Throws Error('badData') if obj fails validation.
 */
export function restoreUserData(obj, store = null) {
  const clean = validateUserData(obj);
  const s = getStore(store);
  if (!s) return { ok: false, failed: Object.keys(clean), restored: [] };

  const failed = [];
  const restored = [];

  const write = (field, key, rawValue) => {
    const ok = safeSetItem(key, rawValue, { critical: true, store: s });
    if (ok) restored.push(field);
    else failed.push(field);
  };

  if (clean.quranRead !== undefined) write('quranRead', USER_DATA_KEYS.quranRead, JSON.stringify(clean.quranRead));
  if (clean.hadithBookmarks !== undefined) write('hadithBookmarks', USER_DATA_KEYS.hadithBookmarks, JSON.stringify(clean.hadithBookmarks));
  if (clean.hadithLang !== undefined) write('hadithLang', USER_DATA_KEYS.hadithLang, clean.hadithLang);
  if (clean.duaBookmarks !== undefined) write('duaBookmarks', USER_DATA_KEYS.duaBookmarks, JSON.stringify(clean.duaBookmarks));
  if (clean.learnedNames !== undefined) write('learnedNames', USER_DATA_KEYS.learnedNames, JSON.stringify(clean.learnedNames));
  if (clean.learnWatched !== undefined) write('learnWatched', USER_DATA_KEYS.learnWatched, JSON.stringify(clean.learnWatched));
  if (clean.learnPlayer !== undefined) write('learnPlayer', USER_DATA_KEYS.learnPlayer, JSON.stringify(clean.learnPlayer));
  if (clean.location !== undefined) write('location', USER_DATA_KEYS.location, JSON.stringify(clean.location));
  if (clean.hijriAdjust !== undefined) write('hijriAdjust', USER_DATA_KEYS.hijriAdjust, String(clean.hijriAdjust));
  if (clean.autoUpdate !== undefined) write('autoUpdate', USER_DATA_KEYS.autoUpdate, clean.autoUpdate ? 'true' : 'false');
  if (clean.lastBackupAt !== undefined) write('lastBackupAt', USER_DATA_KEYS.lastBackupAt, clean.lastBackupAt);
  if (clean.reminders !== undefined) write('reminders', USER_DATA_KEYS.reminders, JSON.stringify(clean.reminders));
  if (clean.hifz !== undefined) write('hifz', USER_DATA_KEYS.hifz, JSON.stringify(clean.hifz));
  if (clean.akhirah !== undefined) write('akhirah', USER_DATA_KEYS.akhirah, JSON.stringify(clean.akhirah));
  if (clean.afterSalah !== undefined) write('afterSalah', USER_DATA_KEYS.afterSalah, JSON.stringify(clean.afterSalah));

  return { ok: failed.length === 0, failed, restored };
}

/**
 * Returns registry field names present in incomingObj that are currently absent
 * from localStorage (so Undo after import can remove them completely).
 */
export function findAbsentUserDataKeys(incomingObj, store = null) {
  if (!isObj(incomingObj)) return [];
  const s = getStore(store);
  if (!s) return [];
  const absent = [];
  for (const [field, storageKey] of Object.entries(USER_DATA_KEYS)) {
    if (incomingObj[field] !== undefined && s.getItem(storageKey) === null) {
      absent.push(field);
    }
  }
  return absent;
}

/**
 * Removes ONLY registered user-data keys matching the given field names.
 * Never removes caches or unknown localStorage keys.
 * Returns { removed: string[], failed: string[] }.
 */
export function removeUserDataKeys(fields, store = null) {
  if (!Array.isArray(fields) || !fields.length) return { removed: [], failed: [] };
  const s = getStore(store);
  if (!s) return { removed: [], failed: [] };
  const removed = [];
  const failed = [];
  for (const field of fields) {
    const key = USER_DATA_KEYS[field];
    if (!key) continue; // Ignore anything outside the verified registry
    try {
      s.removeItem(key);
      removed.push(field);
    } catch {
      failed.push(field);
    }
  }
  return { removed, failed };
}
