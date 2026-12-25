/* ==========================================================================
   MUWAZIB 0.20.2 — Safe localStorage Helper & Cache Pruning
   - Never prunes user data keys.
   - On QuotaExceededError, prunes ONLY cache entries (oldest first) and
     retries the write once.
   - Fires registered listeners when a critical user-data write still fails
     so the UI can show a clear EN/BN warning instead of losing data silently.
   - Caps tafsir cache (60 entries) and word-by-word cache (40 surahs).
   ========================================================================== */

export const CACHE_PREFIXES = [
  'muwazib-ummah-v1:',
  'muwazib-tafsir-v2:',
  'muwazib-quran-wbw-v1:',
];

export const CACHE_EXACT_KEYS = [
  'muwazib-hadith-bn-v1',
  'muwazib-hijri-cache-v1',
];

export const CACHE_LIMITS = {
  tafsirMaxEntries: 60,
  wbwMaxEntries: 40,
};

export const isCacheKey = (key) => {
  if (typeof key !== 'string') return false;
  if (CACHE_EXACT_KEYS.includes(key)) return true;
  return CACHE_PREFIXES.some((p) => key.startsWith(p));
};

const listeners = new Set();
let lastCriticalError = null;
const clearListeners = new Set();

export function hasCriticalSaveError() {
  return lastCriticalError !== null;
}

export function getLastCriticalError() {
  return lastCriticalError;
}

export function onStorageRecovered(fn) {
  if (typeof fn !== 'function') return () => {};
  clearListeners.add(fn);
  return () => clearListeners.delete(fn);
}

function clearCriticalError() {
  if (lastCriticalError !== null) {
    lastCriticalError = null;
    for (const fn of clearListeners) {
      try { fn(); } catch { /* ignore */ }
    }
  }
}

export function onStorageError(fn) {
  if (typeof fn !== 'function') return () => {};
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notifyError(info) {
  lastCriticalError = { key: info.key, reason: info.reason, at: Date.now() };
  for (const fn of listeners) {
    try { fn(info); } catch { /* ignore listener errors */ }
  }
}

export function isQuotaError(err) {
  if (!err) return false;
  return (
    err.name === 'QuotaExceededError' ||
    err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    err.code === 22 ||
    err.code === 1014
  );
}

function getStore(store) {
  if (store) return store;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function entryTimestamp(raw) {
  try {
    const parsed = JSON.parse(raw || '{}');
    if (parsed && typeof parsed === 'object') {
      if (Number.isFinite(parsed.savedAt)) return parsed.savedAt;
      // Hijri cache is a map of { 'YYYY-MM': { savedAt, days } }
      const times = Object.values(parsed)
        .map((v) => (v && typeof v === 'object' && Number.isFinite(v.savedAt) ? v.savedAt : 0))
        .filter((n) => n > 0);
      if (times.length) return Math.min(...times);
    }
  } catch { /* ignore malformed cache entry */ }
  return 0;
}

function listCacheEntries(store) {
  const s = getStore(store);
  if (!s) return [];
  const entries = [];
  for (let i = 0; i < s.length; i++) {
    const key = s.key(i);
    if (!key || !isCacheKey(key)) continue;
    const raw = s.getItem(key) || '';
    entries.push({
      key,
      bytes: (key.length + raw.length) * 2,
      savedAt: entryTimestamp(raw),
    });
  }
  entries.sort((a, b) => a.savedAt - b.savedAt);
  return entries;
}

/**
 * Remove oldest cache entries across all cache prefixes/keys.
 * Never touches user-data keys.
 * Returns { removed, freedBytes }.
 */
export function pruneCaches({ maxRemove = 12, targetBytes = 0, prefix = null, maxKeep = null, store = null } = {}) {
  const s = getStore(store);
  if (!s) return { removed: 0, freedBytes: 0 };

  let entries = listCacheEntries(s);
  if (prefix) entries = entries.filter((e) => e.key.startsWith(prefix));

  let toDelete = [];
  if (maxKeep !== null && Number.isInteger(maxKeep) && maxKeep >= 0) {
    const excess = entries.length - maxKeep;
    if (excess > 0) toDelete = entries.slice(0, excess);
  } else {
    let freed = 0;
    for (const e of entries) {
      if (toDelete.length >= maxRemove && (targetBytes <= 0 || freed >= targetBytes)) break;
      toDelete.push(e);
      freed += e.bytes;
      if (targetBytes > 0 && freed >= targetBytes) break;
    }
  }

  let freedBytes = 0;
  let removed = 0;
  for (const e of toDelete) {
    try {
      s.removeItem(e.key);
      freedBytes += e.bytes;
      removed++;
    } catch { /* ignore */ }
  }
  return { removed, freedBytes };
}

/**
 * Clear ALL cache entries (ummah API, tafsir, word-by-word, Bangla hadith, Hijri sync).
 * Never removes any user-data key.
 * Returns { removed, freedBytes }.
 */
export function clearAllCaches(store = null) {
  const s = getStore(store);
  if (!s) return { removed: 0, freedBytes: 0 };
  const entries = listCacheEntries(s);
  let removed = 0;
  let freedBytes = 0;
  for (const e of entries) {
    try {
      s.removeItem(e.key);
      removed++;
      freedBytes += e.bytes;
    } catch { /* ignore */ }
  }
  clearCriticalError();
  return { removed, freedBytes };
}

/**
 * Enforce entry count cap for a specific cache prefix (oldest-first).
 */
export function enforceCacheCap(prefix, maxEntries, store = null) {
  if (!CACHE_PREFIXES.includes(prefix)) return { removed: 0, freedBytes: 0 };
  return pruneCaches({ prefix, maxKeep: maxEntries, store });
}

/**
 * Approximate localStorage usage split into user data vs caches.
 */
export function getStorageStats(store = null) {
  const s = getStore(store);
  if (!s) return { totalBytes: 0, cacheBytes: 0, userBytes: 0, cacheCount: 0, userCount: 0 };
  let totalBytes = 0;
  let cacheBytes = 0;
  let userBytes = 0;
  let cacheCount = 0;
  let userCount = 0;
  for (let i = 0; i < s.length; i++) {
    const key = s.key(i);
    if (!key) continue;
    const raw = s.getItem(key) || '';
    const bytes = (key.length + raw.length) * 2;
    totalBytes += bytes;
    if (isCacheKey(key)) {
      cacheBytes += bytes;
      cacheCount++;
    } else {
      userBytes += bytes;
      userCount++;
    }
  }
  return { totalBytes, cacheBytes, userBytes, cacheCount, userCount };
}

export function formatBytes(bytes) {
  const b = Math.max(0, Number(bytes) || 0);
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Safe wrapper around localStorage.setItem.
 * - On quota error, prunes oldest cache entries ONLY, then retries once.
 * - For { critical: true } writes (user data), notifies registered error listeners
 *   if the write still fails after pruning.
 * Returns true on success, false on failure.
 */
export function safeSetItem(key, value, { critical = false, store = null } = {}) {
  const s = getStore(store);
  if (!s) {
    if (critical) notifyError({ key, reason: 'unavailable' });
    return false;
  }
  const str = typeof value === 'string' ? value : String(value);
  try {
    s.setItem(key, str);
    if (critical) clearCriticalError();
    return true;
  } catch (err) {
    const quota = isQuotaError(err);
    if (quota) {
      // First prune a modest batch of oldest cache entries (at least 2x needed size)
      const needed = Math.max(128 * 1024, (key.length + str.length) * 4);
      const pruned = pruneCaches({ maxRemove: 20, targetBytes: needed, store: s });
      if (pruned.removed > 0) {
        try {
          s.setItem(key, str);
          if (critical) clearCriticalError();
          return true;
        } catch { /* try one more full cache clear only for critical user data */ }
      }
      if (critical) {
        const cleared = clearAllCaches(s);
        if (cleared.removed > 0) {
          try {
            s.setItem(key, str);
            clearCriticalError();
            return true;
          } catch { /* still full */ }
        }
      }
    }
    if (critical) notifyError({ key, reason: quota ? 'quota' : 'error', err });
    return false;
  }
}

export function _resetStorageErrorForTest() {
  lastCriticalError = null;
}
