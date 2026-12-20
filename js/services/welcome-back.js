/* ==========================================================================
   MUWAZIB 0.24.0 — Device-Only Welcome Back Helper
   Tracks only local YYYY-MM-DD open and dismiss dates on this device.
   Intentionally excluded from USER_DATA_KEYS and backups.
   Calm tone only: never counts missed days, streaks, or overdue items.
   ========================================================================== */

import { safeSetItem } from './storage.js';
import { iso } from './tracker.js';

export const LAST_OPEN_KEY = 'muwazib-lastopen-v1';
export const WELCOME_BACK_DAYS = 3;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isValidLocalDate(s) {
  if (typeof s !== 'string') return false;
  const m = DATE_RE.exec(s);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
}

function getStore(store) {
  if (store) return store;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function daysBetweenLocal(earlier, later) {
  if (!isValidLocalDate(earlier) || !isValidLocalDate(later)) return 0;
  const em = DATE_RE.exec(earlier);
  const lm = DATE_RE.exec(later);
  const aUtc = Date.UTC(Number(em[1]), Number(em[2]) - 1, Number(em[3]));
  const bUtc = Date.UTC(Number(lm[1]), Number(lm[2]) - 1, Number(lm[3]));
  return Math.round((bUtc - aUtc) / 86400000);
}

export function defaultLastOpen(today = iso(new Date())) {
  const safeToday = isValidLocalDate(today) ? today : iso(new Date());
  return {
    v: 1,
    lastOpenOn: safeToday,
    dismissedOn: null,
    firstOpenedOn: safeToday,
  };
}

export function sanitizeLastOpen(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (!isValidLocalDate(raw.lastOpenOn)) return null;
  return {
    v: 1,
    lastOpenOn: raw.lastOpenOn,
    dismissedOn: isValidLocalDate(raw.dismissedOn) ? raw.dismissedOn : null,
    firstOpenedOn: isValidLocalDate(raw.firstOpenedOn) ? raw.firstOpenedOn : raw.lastOpenOn,
  };
}

export function loadLastOpen(store = null) {
  const s = getStore(store);
  if (!s) return null;
  try {
    const raw = s.getItem(LAST_OPEN_KEY);
    if (!raw) return null;
    return sanitizeLastOpen(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveLastOpen(data, store = null) {
  const clean = sanitizeLastOpen(data);
  if (!clean) return false;
  const s = getStore(store);
  if (!s) return false;
  return safeSetItem(LAST_OPEN_KEY, JSON.stringify(clean), { critical: false, store: s });
}

export function recordAppOpen(today = iso(new Date()), store = null) {
  const safeToday = isValidLocalDate(today) ? today : iso(new Date());
  const prev = loadLastOpen(store);
  if (!prev) {
    const next = defaultLastOpen(safeToday);
    saveLastOpen(next, store);
    return { prevLastOpenOn: null, state: next, isFirstOpen: true };
  }
  const prevLastOpenOn = prev.lastOpenOn;
  if (prev.lastOpenOn === safeToday) {
    return { prevLastOpenOn, state: prev, isFirstOpen: false };
  }
  const next = {
    v: 1,
    lastOpenOn: safeToday > prev.lastOpenOn ? safeToday : prev.lastOpenOn,
    dismissedOn: prev.dismissedOn,
    firstOpenedOn: prev.firstOpenedOn || prev.lastOpenOn,
  };
  saveLastOpen(next, store);
  return { prevLastOpenOn, state: next, isFirstOpen: false };
}

export function shouldShowWelcomeBack(stateOrPrev, today = iso(new Date())) {
  if (!stateOrPrev || typeof stateOrPrev !== 'object') return false;
  const safeToday = isValidLocalDate(today) ? today : iso(new Date());
  if (stateOrPrev.isFirstOpen) return false;
  const refDay = isValidLocalDate(stateOrPrev.prevLastOpenOn)
    ? stateOrPrev.prevLastOpenOn
    : isValidLocalDate(stateOrPrev.lastOpenOn)
      ? stateOrPrev.lastOpenOn
      : null;
  if (!refDay) return false;
  const dismissedOn = stateOrPrev.state?.dismissedOn ?? stateOrPrev.dismissedOn ?? null;
  if (dismissedOn === safeToday) return false;
  return daysBetweenLocal(refDay, safeToday) >= WELCOME_BACK_DAYS;
}

export function dismissWelcomeBack(today = iso(new Date()), store = null) {
  const safeToday = isValidLocalDate(today) ? today : iso(new Date());
  const cur = loadLastOpen(store) || defaultLastOpen(safeToday);
  const next = {
    v: 1,
    lastOpenOn: cur.lastOpenOn,
    dismissedOn: safeToday,
    firstOpenedOn: cur.firstOpenedOn || cur.lastOpenOn,
  };
  saveLastOpen(next, store);
  return next;
}
