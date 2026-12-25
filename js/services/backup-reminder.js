/* ==========================================================================
   MUWAZIB 0.20.2 — Calm Local Backup Reminder
   All user data stays on this device, so remind gently after 30 days without
   an export (or if never exported once the user has at least 7 days of data).
   Dismissing snoozes the reminder for 14 days. No popups, sounds, or tracking.
   ========================================================================== */
import { safeSetItem } from './storage.js';
import { USER_DATA_KEYS } from './user-data.js';

export const SNOOZE_KEY = 'muwazib-backup-snooze-v1';
export const REMIND_AFTER_DAYS = 30;
export const MIN_DATA_DAYS = 7;
export const SNOOZE_DAYS = 14;
const DAY_MS = 86_400_000;

function getStore(store) {
  if (store) return store;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function getLastBackupAt(store = null) {
  const s = getStore(store);
  if (!s) return null;
  try {
    const raw = s.getItem(USER_DATA_KEYS.lastBackupAt);
    return raw && !Number.isNaN(Date.parse(raw)) ? raw : null;
  } catch {
    return null;
  }
}

export function recordBackupExport(nowMs = Date.now(), store = null) {
  const iso = new Date(nowMs).toISOString();
  safeSetItem(USER_DATA_KEYS.lastBackupAt, iso, { critical: false, store });
  return iso;
}

export function getBackupSnoozeUntil(store = null) {
  const s = getStore(store);
  if (!s) return null;
  try {
    const raw = s.getItem(SNOOZE_KEY);
    return raw && !Number.isNaN(Date.parse(raw)) ? raw : null;
  } catch {
    return null;
  }
}

export function snoozeBackupReminder(nowMs = Date.now(), store = null) {
  const until = new Date(nowMs + SNOOZE_DAYS * DAY_MS).toISOString();
  safeSetItem(SNOOZE_KEY, until, { critical: false, store });
  return until;
}

/**
 * Pure date-logic check deciding whether to show the calm Home backup reminder.
 * - Never shows if currently snoozed (`nowMs < Date.parse(snoozedUntil)`).
 * - If exported before: shows when `nowMs - Date.parse(lastBackupAt) >= 30 days`.
 * - If never exported: shows once user has at least 7 days of data (`firstDataMs`).
 */
export function shouldShowBackupReminder({ lastBackupAt = null, snoozedUntil = null, firstDataDate = null, nowMs = Date.now() } = {}) {
  if (snoozedUntil) {
    const untilMs = Date.parse(snoozedUntil);
    if (Number.isFinite(untilMs) && nowMs < untilMs) return false;
  }
  if (lastBackupAt) {
    const lastMs = Date.parse(lastBackupAt);
    if (Number.isFinite(lastMs)) {
      return (nowMs - lastMs) >= REMIND_AFTER_DAYS * DAY_MS;
    }
  }
  if (firstDataDate) {
    const firstMs = Date.parse(firstDataDate);
    if (Number.isFinite(firstMs)) {
      return (nowMs - firstMs) >= MIN_DATA_DAYS * DAY_MS;
    }
  }
  return false;
}

export function getBackupDaysSince(lastBackupAt, nowMs = Date.now()) {
  if (!lastBackupAt) return null;
  const ms = Date.parse(lastBackupAt);
  if (!Number.isFinite(ms)) return null;
  return Math.max(0, Math.floor((nowMs - ms) / DAY_MS));
}
