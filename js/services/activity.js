/* ==========================================================================
   0.19.0 Universal daily activity aggregator (read-only view helper).
   Combines Salah, Hadith read, Daily Dhikr completed, Beneficial Deeds done,
   and Tasbih counts for any YYYY-MM-DD date so the Home calendar and hover
   preview show the whole picture of a day.
   ========================================================================== */
import { knowledgeState } from './knowledge.js';

let cachedTasbih = null;

export function setTasbihSnapshot(data) {
  cachedTasbih = data || null;
}

function countByDate(mapObj) {
  const out = new Map();
  if (!mapObj || typeof mapObj !== 'object') return out;
  for (const val of Object.values(mapObj)) {
    const d = typeof val === 'string' ? val.slice(0, 10) : typeof val?.date === 'string' ? val.date.slice(0, 10) : null;
    if (d && /^\d{4}-\d\d-\d\d$/.test(d)) out.set(d, (out.get(d) ?? 0) + 1);
  }
  return out;
}

function dhikrDaysMap(dhikrLog) {
  const out = new Map();
  if (!dhikrLog || typeof dhikrLog !== 'object') return out;
  for (const [day, entry] of Object.entries(dhikrLog)) {
    if (!/^\d{4}-\d\d-\d\d$/.test(day)) continue;
    if (Array.isArray(entry)) out.set(day, entry.length);
    else if (entry && typeof entry === 'object') out.set(day, Object.keys(entry).length);
    else if (typeof entry === 'number') out.set(day, entry);
  }
  return out;
}

function tasbihDaysMap(data) {
  const out = new Map();
  if (!data || typeof data !== 'object') return out;
  const sessions = Array.isArray(data.sessions) ? data.sessions : [];
  for (const s of sessions) {
    const d = String(s.endedAt || s.date || '').slice(0, 10);
    if (/^\d{4}-\d\d-\d\d$/.test(d)) out.set(d, (out.get(d) ?? 0) + Number(s.count || 0));
  }
  if (data.active?.count && data.active?.startedAt) {
    const d = String(data.active.startedAt).slice(0, 10);
    if (/^\d{4}-\d\d-\d\d$/.test(d)) out.set(d, (out.get(d) ?? 0) + Number(data.active.count || 0));
  }
  return out;
}

export function buildActivityIndex(salahSum) {
  const k = knowledgeState?.() || {};
  const hadithByDay = countByDate(k.hadithRead);
  const deedsByDay = countByDate(k.deedsDone);
  const dhikrByDay = dhikrDaysMap(k.dhikr?.days || k.dhikrLog || {});
  const tasbihByDay = tasbihDaysMap(cachedTasbih);

  return (d) => {
    const onTime = salahSum.onTimeCount?.(d) ?? 0;
    const qada = salahSum.qadaCount?.(d) ?? 0;
    const missed = salahSum.missedCount?.(d) ?? 0;
    const hadith = hadithByDay.get(d) ?? 0;
    const deeds = deedsByDay.get(d) ?? 0;
    const dhikr = dhikrByDay.get(d) ?? 0;
    const tasbih = tasbihByDay.get(d) ?? 0;
    const otherTotal = hadith + deeds + dhikr + (tasbih > 0 ? 1 : 0);
    const totalSignals = onTime + qada + otherTotal;
    return { d, onTime, qada, missed, hadith, deeds, dhikr, tasbih, otherTotal, totalSignals };
  };
}
