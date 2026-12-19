/* ==========================================================================
   0.19.0 Live Islamic (Hijri) Calendar service.
   Primary offline-first source: browser Intl Umm al-Qura calendar (zero latency,
   works fully offline). Optional live verification via free AlAdhan API
   (https://api.aladhan.com/v1/gToHCalendar/{month}/{year}) cached in localStorage.
   ========================================================================== */

const CACHE_KEY = 'muwazib-hijri-cache-v1';

const MONTHS_BN = [
  'মুহাররম', 'সফর', 'রবিউল আউয়াল', 'রবিউস সানি',
  'জুমাদাল উলা', 'জুমাদাস সানি', 'রজব', 'শাবান',
  'রমজান', 'শাওয়াল', 'জিলকদ', 'জিলহজ'
];

const MONTHS_EN = [
  'Muharram', 'Safar', "Rabi' al-Awwal", "Rabi' al-Thani",
  'Jumada al-Ula', 'Jumada al-Thani', 'Rajab', "Sha'ban",
  'Ramadan', 'Shawwal', "Dhu al-Qi'dah", 'Dhu al-Hijjah'
];

const MONTHS_AR = [
  'مُحَرَّم', 'صَفَر', 'رَبِيع الأَوَّل', 'رَبِيع الثَّانِي',
  'جُمَادَىٰ الأُولَىٰ', 'جُمَادَىٰ الآخِرَة', 'رَجَب', 'شَعْبَان',
  'رَمَضَان', 'شَوَّال', 'ذُو القَعْدَة', 'ذُو الحِجَّة'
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
    localStorage.setItem(CACHE_KEY, JSON.stringify(map));
  } catch { /* quota/private mode */ }
}

export function hijriLocal(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    }).formatToParts(dt);
    const day = Number(parts.find((p) => p.type === 'day')?.value || 1);
    const month = Number(parts.find((p) => p.type === 'month')?.value || 1);
    const year = Number(parts.find((p) => p.type === 'year')?.value || 1447);
    const idx = Math.max(0, Math.min(11, month - 1));
    return {
      day,
      month,
      year,
      en: MONTHS_EN[idx],
      bn: MONTHS_BN[idx],
      ar: MONTHS_AR[idx],
      source: 'intl-umalqura',
    };
  } catch {
    return { day: 1, month: 1, year: 1448, en: 'Muharram', bn: MONTHS_BN[0], ar: MONTHS_AR[0], source: 'fallback' };
  }
}

export function hijriFor(dateStr) {
  const cache = readCache();
  const ym = dateStr.slice(0, 7);
  const hit = cache[ym]?.days?.[dateStr];
  if (hit && hit.day && hit.month && hit.year) {
    const idx = Math.max(0, Math.min(11, hit.month - 1));
    return {
      day: hit.day,
      month: hit.month,
      year: hit.year,
      en: hit.en || MONTHS_EN[idx],
      bn: MONTHS_BN[idx],
      ar: hit.ar || MONTHS_AR[idx],
      source: 'aladhan',
    };
  }
  return hijriLocal(dateStr);
}

export function formatHijri(h, lang = 'en') {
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
    if (!res.ok) return false;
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
    return true;
  } catch {
    return false;
  }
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
