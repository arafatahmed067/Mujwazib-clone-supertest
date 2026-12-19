/* ==========================================================================
   MUWAZIB 0.20.0 — UmmahAPI Client (https://ummahapi.com/api)
   Local-first, offline-safe, CORS-verified JSON provider with TTL caching.
   All endpoints below were live-tested against https://ummahapi.com/api.
   Does NOT replace existing MUWAZIB verified JSON datasets or Quran text.
   ========================================================================== */

export const UMMAH_BASE = 'https://ummahapi.com/api';
const CACHE_PREFIX = 'muwazib-ummah-v1:';
const TIMEOUT_MS = 8500;

export const TTL = {
  prayerDay: 6 * 3600_000,       // 6h (re-validates by date key)
  prayerMonth: 7 * 86400_000,    // 7 days
  qibla: 30 * 86400_000,         // 30 days per rounded coordinate
  hijri: 6 * 3600_000,           // 6h
  events: 7 * 86400_000,         // 7 days
  ramadan: 7 * 86400_000,        // 7 days
  staticData: 30 * 86400_000,    // 30 days (words, tafsir, duas, hadith, mushaf pages, asma)
};

function readCache(key) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeCache(key, data) {
  try {
    const entry = JSON.stringify({ data, savedAt: Date.now() });
    if (entry.length > 900_000) return; // keep localStorage healthy
    localStorage.setItem(CACHE_PREFIX + key, entry);
  } catch {
    // Quota exceeded or private mode — prune oldest ummah cache entries once and retry
    try {
      const entries = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(CACHE_PREFIX)) {
          try {
            const parsed = JSON.parse(localStorage.getItem(k) || '{}');
            entries.push({ k, savedAt: parsed.savedAt || 0 });
          } catch {
            entries.push({ k, savedAt: 0 });
          }
        }
      }
      entries.sort((a, b) => a.savedAt - b.savedAt);
      for (let i = 0; i < Math.min(10, entries.length); i++) {
        localStorage.removeItem(entries[i].k);
      }
      localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ data, savedAt: Date.now() }));
    } catch { /* ignore */ }
  }
}

export function getCacheStats() {
  let count = 0;
  let bytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) {
        count++;
        bytes += (localStorage.getItem(k) || '').length * 2;
      }
    }
  } catch { /* ignore */ }
  return { count, bytes };
}

export function clearUmmahCache() {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch { /* ignore */ }
}

async function request(path, cacheKey, ttlMs, { signal, force = false } = {}) {
  const cached = cacheKey ? readCache(cacheKey) : null;
  if (!force && cached && Date.now() - cached.savedAt < ttlMs) {
    return { ok: true, data: cached.data, cached: true, offline: false, savedAt: cached.savedAt };
  }

  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (isOffline) {
    if (cached) {
      return { ok: true, data: cached.data, cached: true, offline: true, savedAt: cached.savedAt };
    }
    return { ok: false, data: null, error: 'offline', cached: false, offline: true };
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  const onAbort = () => ctrl.abort();
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timer);
      return { ok: false, data: null, error: 'aborted', cached: false, offline: false };
    }
    signal.addEventListener('abort', onAbort, { once: true });
  }

  try {
    const res = await fetch(UMMAH_BASE + path, { signal: ctrl.signal });
    if (!res.ok) {
      if (cached) return { ok: true, data: cached.data, cached: true, offline: false, stale: true, savedAt: cached.savedAt };
      return { ok: false, data: null, error: `http_${res.status}`, cached: false, offline: false };
    }
    const json = await res.json();
    if (!json || json.success === false || json.data === undefined) {
      if (cached) return { ok: true, data: cached.data, cached: true, offline: false, stale: true, savedAt: cached.savedAt };
      return { ok: false, data: null, error: json?.error || 'invalid_response', cached: false, offline: false };
    }
    if (cacheKey) writeCache(cacheKey, json.data);
    return { ok: true, data: json.data, cached: false, offline: false, savedAt: Date.now() };
  } catch (err) {
    if (err?.name === 'AbortError' && signal?.aborted) {
      return { ok: false, data: null, error: 'aborted', cached: false, offline: false };
    }
    if (cached) {
      return { ok: true, data: cached.data, cached: true, offline: true, stale: true, savedAt: cached.savedAt };
    }
    return { ok: false, data: null, error: err?.name === 'AbortError' ? 'timeout' : 'network', cached: false, offline: false };
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
}

const r2 = (n) => Number(n).toFixed(2);

/* --- Prayer Times --- */
export const PRAYER_METHODS = [
  { key: 'Karachi', name: 'Karachi (Bangladesh / South Asia)', nameBn: 'করাচি (বাংলাদেশ ও দক্ষিণ এশিয়া)', fajr: '18°', isha: '18°' },
  { key: 'MuslimWorldLeague', name: 'Muslim World League (MWL)', nameBn: 'মুসলিম ওয়ার্ল্ড লিগ (MWL)', fajr: '18°', isha: '17°' },
  { key: 'UmmAlQura', name: 'Umm al-Qura University, Makkah', nameBn: 'উম্মুল কুরা (মক্কা)', fajr: '18.5°', isha: '90 min' },
  { key: 'Egyptian', name: 'Egyptian General Authority', nameBn: 'মিশরীয় জেনারেল অথরিটি', fajr: '19.5°', isha: '17.5°' },
  { key: 'NorthAmerica', name: 'ISNA (North America)', nameBn: 'ইসনা (উত্তর আমেরিকা)', fajr: '15°', isha: '15°' },
  { key: 'MoonsightingCommittee', name: 'Moonsighting Committee Worldwide', nameBn: 'মুনসাইটিং কমিটি ওয়ার্ল্ডওয়াইড', fajr: '18°', isha: '18°' },
  { key: 'Singapore', name: 'Singapore / MUIS', nameBn: 'সিঙ্গাপুর (MUIS)', fajr: '20°', isha: '18°' },
  { key: 'Turkey', name: 'Diyanet (Turkey)', nameBn: 'দিয়ানাত (তুরস্ক)', fajr: '18°', isha: '17°' },
  { key: 'Dubai', name: 'Dubai', nameBn: 'দুবাই', fajr: '18.2°', isha: '18.2°' },
  { key: 'Qatar', name: 'Qatar', nameBn: 'কাতার', fajr: '18°', isha: '90 min' },
  { key: 'Kuwait', name: 'Kuwait', nameBn: 'কুয়েত', fajr: '18°', isha: '17.5°' },
];

export function getPrayerTimes({ lat, lng, method = 'Karachi', madhab = 'Hanafi', date }, opts) {
  const d = date || new Date().toISOString().slice(0, 10);
  const q = new URLSearchParams({ lat: String(lat), lng: String(lng), method, madhab, date: d });
  return request(`/prayer-times?${q}`, `pt:${r2(lat)},${r2(lng)}:${method}:${madhab}:${d}`, TTL.prayerDay, opts);
}

export function getMonthlyPrayerTimes({ lat, lng, year, month, method = 'Karachi', madhab = 'Hanafi' }, opts) {
  const q = new URLSearchParams({ lat: String(lat), lng: String(lng), year: String(year), month: String(month), method, madhab });
  return request(`/prayer-times/month?${q}`, `ptm:${r2(lat)},${r2(lng)}:${method}:${madhab}:${year}-${month}`, TTL.prayerMonth, opts);
}

/* --- Qibla --- */
export function getQibla({ lat, lng }, opts) {
  const q = new URLSearchParams({ lat: String(lat), lng: String(lng) });
  return request(`/qibla?${q}`, `qibla:${r2(lat)},${r2(lng)}`, TTL.qibla, opts);
}

/* --- Hijri & Islamic Events --- */
export function getHijriDate(opts) {
  const d = new Date().toISOString().slice(0, 10);
  return request('/hijri-date', `hijri:${d}`, TTL.hijri, opts);
}

export function getIslamicEvents(opts) {
  return request('/islamic-events', 'islamic-events', TTL.events, opts);
}

/* --- Ramadan Timetable --- */
export function getRamadanTimetable({ lat, lng, year, method = 'Karachi', madhab = 'Hanafi' }, opts) {
  const q = new URLSearchParams({ lat: String(lat), lng: String(lng), year: String(year), method, madhab });
  return request(`/ramadan?${q}`, `ramadan:${r2(lat)},${r2(lng)}:${method}:${madhab}:${year}`, TTL.ramadan, opts);
}

/* --- Quran Word-by-Word (English transliteration + English meaning only) --- */
export function getQuranWordsEn(surah, ayah, opts) {
  return request(`/quran/words/${surah}/${ayah}`, `qword:${surah}:${ayah}`, TTL.staticData, opts);
}

/* --- Quran 604-Page Mushaf Layout (text-based, not scanned page images) --- */
export function getQuranPage(page, opts) {
  const p = Math.max(1, Math.min(604, Number(page) || 1));
  return request(`/quran/page/${p}`, `qpage:${p}`, TTL.staticData, opts);
}

/* --- Quran Juz (verified Arabic, transliteration & multi-language translations) --- */
export function getQuranJuz(juz, opts) {
  const j = Math.max(1, Math.min(30, Number(juz) || 1));
  return request(`/quran/juz/${j}`, `qjuz:${j}`, TTL.staticData, opts);
}

/* --- Quran Surah (used optionally for verified English translation toggle) --- */
export function getQuranSurahExtras(surah, opts) {
  const s = Math.max(1, Math.min(114, Number(surah) || 1));
  return request(`/quran/surah/${s}`, `qsurah:${s}`, TTL.staticData, opts);
}

/* --- Tafsir (4 verified scholarly sources; separate from translation) --- */
export const TAFSIR_SOURCES = [
  { key: 'ibn_kathir', name: 'Ibn Kathir (Abridged)', author: 'Hafiz Ibn Kathir', language: 'english' },
  { key: 'maarif', name: "Ma'arif al-Qur'an", author: 'Mufti Muhammad Shafi', language: 'english' },
  { key: 'muyassar', name: 'Tafsir Muyassar', author: 'Ministry of Islamic Affairs, Saudi Arabia', language: 'arabic' },
  { key: 'ibn_kathir_ar', name: 'Tafsir Ibn Kathir', author: 'Hafiz Ibn Kathir', language: 'arabic' },
];

export function getTafsir(key, surah, ayah, opts) {
  const safeKey = TAFSIR_SOURCES.some((s) => s.key === key) ? key : 'ibn_kathir';
  return request(`/tafsir/${safeKey}/surah/${surah}/ayah/${ayah}`, `tafsir:${safeKey}:${surah}:${ayah}`, TTL.staticData, opts);
}

/* --- Hadith Collections (10 global collections, Arabic + English) --- */
export function getHadithCollections(opts) {
  return request('/hadith/collections', 'hadith:collections', TTL.staticData, opts);
}

export function getHadithPage(collection, page = 1, limit = 15, search = '', opts) {
  const q = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (search && search.trim()) q.set('search', search.trim());
  const key = search && search.trim() ? null : `hadith:${collection}:${page}:${limit}`;
  return request(`/hadith/${encodeURIComponent(collection)}?${q}`, key, TTL.staticData, opts);
}

export function getHadithSingle(collection, number, opts) {
  return request(`/hadith/${encodeURIComponent(collection)}/${encodeURIComponent(String(number))}`, `hadith:${collection}:#${number}`, TTL.staticData, opts);
}

/* --- Duas (127 categorized duas, Arabic + transliteration + English) --- */
export function getDuaCategories(opts) {
  return request('/duas', 'duas:meta', TTL.staticData, opts);
}

export function getDuasByCategory(categoryId, opts) {
  return request(`/duas/category/${encodeURIComponent(categoryId)}`, `duas:cat:${categoryId}`, TTL.staticData, opts);
}

/* --- 99 Names of Allah (supplementary English explanations only) --- */
export function getAsmaUlHusna(opts) {
  return request('/asma-ul-husna', 'asma-ul-husna', TTL.staticData, opts);
}
