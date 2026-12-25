/* ==========================================================================
   MUWAZIB 0.21.0 — RFC 5545 Calendar Export (.ics) for Offline Reminders
   - Pure client-side Blob download (zero backend, zero external service).
   - Converts real prayer times with timezone offset OR IANA timezone to UTC
     (DTSTART/DTEND ending in Z) so alarms ring at the right instant on any
     device. NEVER guesses when timezone info is missing.
   - CRLF endings, proper RFC 5545 text escaping, UTF-8 octet-aware folding
     at 75 octets (never splits a multi-byte Bangla character).
   - Stable UID (`muwazib-YYYYMMDD-prayer@muwazib`) so re-importing updates
     existing events instead of creating duplicates.
   - NEVER includes latitude/longitude in the exported .ics file.
   ========================================================================== */
import { getMonthlyPrayerTimes } from './ummah-api.js';
import { readCachedPrayerDay, FARD_PRAYERS } from './reminders.js';
import { localIso } from './tracker.js';

const PRAYER_NAMES = {
  fajr: { en: 'Fajr', bn: 'ফজর' },
  dhuhr: { en: 'Dhuhr', bn: 'যোহর' },
  asr: { en: 'Asr', bn: 'আসর' },
  maghrib: { en: 'Maghrib', bn: 'মাগরিব' },
  isha: { en: 'Isha', bn: 'ইশা' },
};

const utf8Enc = new TextEncoder();

export function escapeIcsText(str) {
  return String(str ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * Folds an RFC 5545 content line at 75 UTF-8 octets.
 * Never splits a multi-byte Unicode character (safe for Bangla / Arabic).
 * Continuation lines begin with a single SPACE octet.
 */
export function foldIcsLine(line) {
  const s = String(line ?? '');
  if (utf8Enc.encode(s).length <= 75) return s;
  const out = [];
  let current = '';
  let currentBytes = 0;
  for (const ch of s) {
    const chBytes = utf8Enc.encode(ch).length;
    if (currentBytes + chBytes > 75 && current.length > 0) {
      out.push(current);
      current = ' ' + ch;
      currentBytes = 1 + chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current) out.push(current);
  return out.join('\r\n');
}
export function formatUtcIcs(ms) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return (
    `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}` +
    `T${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`
  );
}

/**
 * Computes UTC epoch ms for a local wall-clock time in an explicit IANA timezone.
 */
function zonedTimeToUtcMs(dateIso, hh, mm, timeZone) {
  try {
    const [y, mo, d] = dateIso.split('-').map(Number);
    const utcGuess = Date.UTC(y, mo - 1, d, hh, mm, 0);
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      hour12: false,
    });
    const toOffsetMs = (ms) => {
      const parts = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
      const hVal = Number(parts.hour) % 24;
      const asUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), hVal, Number(parts.minute), Number(parts.second));
      return asUtc - ms;
    };
    const first = utcGuess - toOffsetMs(utcGuess);
    const second = utcGuess - toOffsetMs(first);
    return second;
  } catch {
    return null;
  }
}

/**
 * Converts a prayer entry to UTC epoch ms ONLY when real timezone information
 * is present (ISO offset string in `prayer_datetimes`, OR valid IANA `timezone`).
 * Returns null if timezone info is missing — NEVER guesses.
 */
export function parseDayTimeToUtcMs(dayData, dateIso, prayerKey) {
  const pdt = dayData?.prayer_datetimes?.[prayerKey];
  if (typeof pdt === 'string' && /(?:Z|[+-]\d{2}:?\d{2})$/i.test(pdt.trim())) {
    const ms = Date.parse(pdt.trim());
    if (Number.isFinite(ms)) return ms;
  }
  const timeStr = dayData?.prayer_times?.[prayerKey];
  const tz = dayData?.timezone;
  if (typeof timeStr === 'string' && typeof tz === 'string' && tz.includes('/')) {
    const m = timeStr.trim().match(/^(\d{1,2}):(\d{2})/);
    if (m) return zonedTimeToUtcMs(dateIso, Number(m[1]), Number(m[2]), tz);
  }
  return null;
}

/**
 * Builds an RFC 5545 `.ics` string from verified day records.
 * Never invents times; skips days without real prayer data or timezone info.
 * Never includes latitude/longitude.
 */
export function buildPrayerIcs({
  days = [],
  loc = {},
  lang = 'en',
  leadMinutes = 10,
  prayers = { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true },
  nowMs = Date.now(),
} = {}) {
  const isBn = lang === 'bn';
  const lead = [0, 5, 10, 15].includes(Number(leadMinutes)) ? Number(leadMinutes) : 10;
  const cityRaw = isBn ? (loc.nameBn || loc.name || '') : (loc.name || '');
  // Never leak GPS coordinates into exported calendar file if loc.source === 'gps'
  const safeCity = loc.source === 'gps' && /^-?\d/.test(cityRaw.replace(/^GPS\s*\(/i, ''))
    ? (isBn ? 'আমার অবস্থান' : 'My location')
    : cityRaw;

  const dtStamp = formatUtcIcs(nowMs);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MUWAZIB//Prayer Reminders 0.21.0//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(isBn ? 'মুওয়াযিব — নামাজের সময়' : 'MUWAZIB — Prayer Times')}`,
  ];

  const events = [];
  const exportedDates = [];
  let skippedDays = 0;

  for (const entry of days) {
    const dateIso = String(entry?.date || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso) || !entry?.prayer_times) {
      skippedDays++;
      continue;
    }
    let dayHasEvent = false;
    for (const p of FARD_PRAYERS) {
      if (!prayers?.[p]) continue;
      const startMs = parseDayTimeToUtcMs(entry, dateIso, p);
      if (startMs === null) continue;
      dayHasEvent = true;
      const endMs = startMs + 10 * 60_000;
      const compactDate = dateIso.replace(/-/g, '');
      const uid = `muwazib-${compactDate}-${p}@muwazib`;
      const pName = PRAYER_NAMES[p]?.[isBn ? 'bn' : 'en'] || p;
      const summary = safeCity ? `${pName} (${safeCity})` : pName;
      const desc = isBn
        ? `${pName} নামাজের সময়${safeCity ? ` — ${safeCity}` : ''}। উৎস: MUWAZIB (স্থানীয়ভাবে এক্সপোর্ট করা)।`
        : `${pName} prayer time${safeCity ? ` — ${safeCity}` : ''}. Exported locally from MUWAZIB.`;
      const alarmDesc = lead === 0
        ? (isBn ? `${pName} এর সময় হয়েছে` : `${pName} time`)
        : (isBn ? `${lead} মিনিট পর ${pName}` : `${pName} in ${lead} minutes`);

      events.push(
        'BEGIN:VEVENT',
        `UID:${uid}`,
        `DTSTAMP:${dtStamp}`,
        `DTSTART:${formatUtcIcs(startMs)}`,
        `DTEND:${formatUtcIcs(endMs)}`,
        `SUMMARY:${escapeIcsText(summary)}`,
        `DESCRIPTION:${escapeIcsText(desc)}`,
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `TRIGGER:-PT${lead}M`,
        `DESCRIPTION:${escapeIcsText(alarmDesc)}`,
        'END:VALARM',
        'END:VEVENT'
      );
    }
    if (dayHasEvent) exportedDates.push(dateIso);
    else skippedDays++;
  }

  if (!exportedDates.length) {
    return {
      ok: false,
      error: 'no_timezone_data',
      ics: '',
      count: 0,
      startDate: null,
      endDate: null,
      skippedDays,
    };
  }

  lines.push(...events, 'END:VCALENDAR');
  const folded = lines.map(foldIcsLine).join('\r\n') + '\r\n';
  exportedDates.sort();
  return {
    ok: true,
    error: null,
    ics: folded,
    count: events.filter((l) => l === 'BEGIN:VEVENT').length,
    startDate: exportedDates[0],
    endDate: exportedDates[exportedDates.length - 1],
    skippedDays,
  };
}

/**
 * Fetches/reads real cached prayer days for the next `rangeDays` (7, 14, or 30),
 * builds the `.ics` file, and triggers a client-side Blob download.
 */
export async function exportPrayerIcs({ rangeDays = 7, loc, lang = 'en', leadMinutes = 10, prayers }) {
  const count = [7, 14, 30].includes(Number(rangeDays)) ? Number(rangeDays) : 7;
  const start = new Date();
  const targetDates = [];
  const monthsNeeded = new Set();
  for (let i = 0; i < count; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    targetDates.push(localIso(d));
    monthsNeeded.add(`${d.getFullYear()}-${d.getMonth() + 1}`);
  }

  const dayMap = new Map();
  // 1. Read already-cached days first (works offline)
  for (const ds of targetDates) {
    const cached = readCachedPrayerDay(ds, loc);
    if (cached) dayMap.set(ds, { ...cached, date: ds });
  }

  // 2. If any dates are missing, try existing monthly API (needs internet)
  if (dayMap.size < targetDates.length) {
    for (const ym of monthsNeeded) {
      const [y, m] = ym.split('-').map(Number);
      const res = await getMonthlyPrayerTimes({
        lat: loc.lat,
        lng: loc.lng,
        year: y,
        month: m,
        method: loc.method,
        madhab: loc.madhab,
      });
      if (res.ok && Array.isArray(res.data?.days)) {
        for (const row of res.data.days) {
          const ds = String(row.date || '').slice(0, 10);
          if (targetDates.includes(ds) && !dayMap.has(ds)) {
            dayMap.set(ds, { ...row, date: ds, timezone: row.timezone || res.data.timezone });
          }
        }
      }
    }
  }

  const days = targetDates.map((ds) => dayMap.get(ds)).filter(Boolean);
  if (!days.length) return { ok: false, error: 'no_data' };

  const built = buildPrayerIcs({ days, loc, lang, leadMinutes, prayers });
  if (!built.ok) return built;

  const filename = `muwazib-prayers-${targetDates[0]}.ics`;
  const blob = new Blob([built.ics], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  return { ...built, filename };
}
