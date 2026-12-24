/* ==========================================================================
   MUWAZIB 0.21.0 — Read-Only App Health & Privacy-Safe Diagnostics
   Reports runtime health WITHOUT any personal data:
   NO coordinates, NO city, NO bookmarks, NO prayer records, NO reminder times.
   ========================================================================== */
import { VERSION } from '../config.js';
import { getStorageStats, formatBytes, hasCriticalSaveError } from './storage.js';
import { readAll } from './database.js';import { getPermissionState, getReminderSettings, getLastDeliveredAt } from './reminders.js';

const apiErrors = new Map();

export function recordApiError(service, code) {
  if (!service) return;
  const safeCode = String(code || 'error').slice(0, 64);
  apiErrors.set(String(service), { code: safeCode, at: new Date().toISOString() });
}

export function clearApiError(service) {
  if (!service) return;
  apiErrors.delete(String(service));
}

export function getApiErrors() {
  const out = {};
  for (const [k, v] of apiErrors.entries()) out[k] = { ...v };
  return out;
}

export function getSwState() {
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return 'unsupported';
    if (navigator.serviceWorker.controller) return 'controlling';
    return 'none';
  } catch {
    return 'none';
  }
}

export async function checkShellCachePresent(expectedPrefix = 'muwazib-shell-') {
  try {
    if (typeof caches === 'undefined') return false;
    const keys = await caches.keys();
    return keys.some((k) => k.startsWith(expectedPrefix));
  } catch {
    return false;
  }
}

export async function checkIntegrityManifestStatus() {
  try {
    if (typeof fetch !== 'function') return 'unavailable';
    const r = await fetch('data/quran-integrity.json', { cache: 'default' });
    if (!r.ok) return 'missing';
    const j = await r.json();
    if (!j || typeof j !== 'object') return 'invalid';
    if (j._status === 'placeholder' || !j.hashes || Object.keys(j.hashes).length === 0) return 'placeholder';
    return 'active';
  } catch {
    return 'unavailable';
  }
}

export async function collectHealthReport({ pwa = null, cacheName = `muwazib-shell-${VERSION}` } = {}) {
  let swState = getSwState();
  if (pwa?.waiting) swState = 'waiting';
  const shellCachePresent = await checkShellCachePresent(cacheName);
  let idbOk = false;
  try {
    await readAll();
    idbOk = true;
  } catch {
    idbOk = false;
  }
  const storage = getStorageStats();
  const integrityStatus = await checkIntegrityManifestStatus();
  const lastApiErrors = getApiErrors();const notificationPermission = getPermissionState();const remindersEnabled = !!getReminderSettings().enabled;const lastReminderDeliveredAt = getLastDeliveredAt();
  return {
    appVersion: VERSION,
    swState,
    shellCachePresent,
    idbOk,
    localStorageUserBytes: storage.userBytes,
    localStorageCacheBytes: storage.cacheBytes,
    criticalSaveError: hasCriticalSaveError(),
    integrityStatus,
    lastApiErrors,
    notificationPermission,
    remindersEnabled,
    lastReminderDeliveredAt,
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Formats a plain-text report guaranteed to contain NO personal data
 * (no coordinates, no city name, no bookmarks, no prayer history, no times).
 */
export function formatHealthText(report) {
  const errEntries = Object.entries(report.lastApiErrors || {});
  const errLine = errEntries.length
    ? errEntries.map(([svc, info]) => `${svc}=${info.code}`).join(', ')
    : 'none';
  return [
    `MUWAZIB Health Report`,
    `Version: ${report.appVersion}`,
    `Service Worker: ${report.swState}`,
    `Shell Cache Present: ${report.shellCachePresent ? 'yes' : 'no'}`,
    `IndexedDB: ${report.idbOk ? 'ok' : 'error'}`,
    `localStorage (user): ${formatBytes(report.localStorageUserBytes)}`,
    `localStorage (cache): ${formatBytes(report.localStorageCacheBytes)}`,
    `Critical Save Error: ${report.criticalSaveError ? 'yes' : 'no'}`,
    `Quran Integrity Manifest: ${report.integrityStatus}`,`Notification Permission: ${report.notificationPermission || 'unsupported'}`,`Reminders: ${report.remindersEnabled ? 'enabled' : 'disabled'}`,
    `Last API Errors: ${errLine}`,
    `Generated: ${report.generatedAt}`,
  ].join('\n');
}
