/* ==========================================================================
   0.20.2 Live Islamic (Hijri) Calendar service.
   Primary offline-first source: browser Intl Umm al-Qura calendar (zero latency,
   works fully offline). Supports configurable moon-sighting day adjustment
   (-2 to +2 days, Bangladesh-friendly). Live verification via UmmahAPI /api/hijri-date
   & /api/islamic-events with AlAdhan monthly grid sync cached in localStorage.
   ========================================================================== */
import { getIslamicEvents } from './ummah-api.js';
import { safeSetItem } from './storage.js';
import { recordApiError, clearApiError } from './health.js';

const CACHE_KEY = 'muwazib-hijri-cache-v1';
const ADJ_KEY = 'muwazib-hijri-adjust-v1';

const MONTHS_BN = [
  'মুহাররম', 'সফর', 'রবিউল আউয়াল', 'রবিউস সানি',
  'জুমাদাল উলা', 'জুমাদাস সানি', 'রজব', 'শাবান',
  'রমজান', 'শাওয়াল', 'জিলকদ', 'জিলহজ',
];
const MONTHS_EN = [
  'Muharram', 'Safar', "Rabi' al-Awwal", "Rabi' al-Thani",
  'Jumada al-Ula', 'Jumada al-Thani', 'Rajab', "Sha'ban",
  'Ramadan', 'Shawwal', "Dhu al-Qi'dah", 'Dhu al-Hijjah',
];
const MONTHS_AR = [
  'مُحَرَّم', 'صَفَر', 'رَبِيع الأَوَّل', 'رَبِيع الثَّانِي',
  'جُمَادَىٰ الأُولَىٰ', 'جُمَادَىٰ الآخِرَة', 'رَجَب', 'شَعْبَان',
  'رَمَضَان', 'شَوَّال', 'ذُو القَعْدَة', 'ذُو الحِجَّة',
];

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function writeCache(map) {
  try {
    safeSetItem(CACHE_KEY, JSON.stringify(map), { critical: false });
  } catch { /* quota/private mode */ }
}

export function getHijriAdjustment() {
  try {
    const v = Number(localStorage.getItem(ADJ_KEY));
    if (Number.isInteger(v) && v >= -2 && v <= 2) return v;
  } catch { /* ignore */ }
  return 0;
}

export function setHijriAdjustment(days) {
  const v = Math.max(-2, Math.min(2, Math.round(Number(days) || 0)));
  try {
    safeSetItem(ADJ_KEY, String(v), { critical: true });
  } catch { /* ignore */ }
  return v;
}

function shiftDateStr(dateStr, deltaDays) {
  if (!deltaDays) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays, 12, 0, 0);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function hijriLocal(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  try {
    const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    });
    const resolved = fmt.resolvedOptions?.().calendar || '';
    if (resolved && !resolved.includes('islamic')) {
      return { day: null, month: null, year: null, en: '', bn: '', ar: '', unavailable: true, source: 'unavailable' };
    }
    const parts = fmt.formatToParts(dt);
    const day = Number(parts.find((p) => p.type === 'day')?.value);
    const month = Number(parts.find((p) => p.type === 'month')?.value);
    const year = Number(parts.find((p) => p.type === 'year')?.value);
    if (!Number.isInteger(day) || !Number.isInteger(month) || !Number.isInteger(year) || month < 1 || month > 12) {
      return { day: null, month: null, year: null, en: '', bn: '', ar: '', unavailable: true, source: 'unavailable' };
    }
    const idx = month - 1;
    return {
      day,
      month,
      year,
      en: MONTHS_EN[idx],
      bn: MONTHS_BN[idx],
      ar: MONTHS_AR[idx],
      unavailable: false,
      source: 'intl-umalqura',
    };
  } catch {
    return { day: null, month: null, year: null, en: '', bn: '', ar: '', unavailable: true, source: 'unavailable' };
  }
}

export function hijriFor(dateStr, adjustOverride = null) {
  const adj = adjustOverride !== null ? adjustOverride : getHijriAdjustment();
  const lookup = shiftDateStr(dateStr, adj);
  const cache = readCache();
  const ym = lookup.slice(0, 7);
  const hit = cache[ym]?.days?.[lookup];
  if (hit && hit.day && hit.month && hit.year) {
    const idx = Math.max(0, Math.min(11, hit.month - 1));
    return {
      day: hit.day,
      month: hit.month,
      year: hit.year,
      en: hit.en || MONTHS_EN[idx],
      bn: MONTHS_BN[idx],
      ar: hit.ar || MONTHS_AR[idx],
      adjusted: adj,
      source: 'aladhan',
    };
  }
  return { ...hijriLocal(lookup), adjusted: adj };
}

export function formatHijri(h, lang = 'en') {
  if (!h || h.unavailable || !Number.isInteger(h.day) || !Number.isInteger(h.year)) {
    return lang === 'bn' ? 'হিজরি তারিখ পাওয়া যায়নি' : 'Hijri date unavailable';
  }
  const loc = lang === 'bn' ? 'bn-BD' : 'en-GB';
  const n = (v) => Number(v).toLocaleString(loc, { useGrouping: false });
  if (lang === 'bn') return `${n(h.day)} ${h.bn} ${n(h.year)} হিজরি`;
  return `${n(h.day)} ${h.en} ${n(h.year)} AH`;
}

export async function syncHijriMonth(year, month) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  const ym = `${year}-${String(month).padStart(2, '0')}`;
  const cache = readCache();
  if (cache[ym] && Date.now() - cache[ym].savedAt < 86400_000 * 7) return false;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(`https://api.aladhan.com/v1/gToHCalendar/${month}/${year}`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) { recordApiError('aladhan', `http_${res.status}`); return false; }
    const json = await res.json();
    if (!Array.isArray(json?.data)) return false;
    const days = {};
    for (const row of json.data) {
      const g = row?.gregorian?.date; // DD-MM-YYYY
      const h = row?.hijri;
      if (!g || !h) continue;
      const [dd, mm, yyyy] = g.split('-');
      days[`${yyyy}-${mm}-${dd}`] = {
        day: Number(h.day),
        month: Number(h.month?.number),
        year: Number(h.year),
        en: h.month?.en,
        ar: h.month?.ar,
      };
    }
    cache[ym] = { savedAt: Date.now(), days };
    writeCache(cache);
    clearApiError('aladhan');
    return true;
  } catch {
    recordApiError('aladhan', 'network');
    return false;
  }
}

export async function loadIslamicEvents() {
  const res = await getIslamicEvents();
  if (!res.ok || !res.data) return { ok: false, events: [], next: null, offline: res.offline };
  return {
    ok: true,
    events: Array.isArray(res.data.events) ? res.data.events : [],
    next: res.data.next_event || null,
    note: res.data.current_hijri_date?.islamic_info?.note || '',
    cached: res.cached,
    offline: res.offline,
  };
}

export function hijriMonthGrid(year, month) {
  const daysInMonth = new Date(year, month, 0).getDate();
  const out = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    out.push({ gDate: ds, gDay: d, h: hijriFor(ds) });
  }
  return out;
}
