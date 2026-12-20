/* ==========================================================================
   MUWAZIB 0.20.2 — Authentic Bangla & English Tafsir Loader
   NO Arabic Tafsir (per user request: Bangla & English only).
   Primary source: Quran.com v4 API (CORS-verified, live tested):
     - 164: Tafseer Ibn Kathir (Bangla, Tawheed Publication)
     - 165: Tafsir Ahsanul Bayaan (Bangla, Bayaan Foundation)
     - 166: Tafsir Abu Bakr Zakaria (Bangla, King Fahd Complex)
     - 169: Ibn Kathir Abridged (English)
     - 168: Ma'arif al-Qur'an (English)
   Fallback for English: UmmahAPI /api/tafsir/:key/surah/:s/ayah/:a
   All HTML from API is strictly sanitized to safe plain-text paragraphs.
   ========================================================================== */
import { getTafsir as getUmmahTafsir } from '../services/ummah-api.js';
import { safeSetItem, enforceCacheCap, CACHE_LIMITS } from '../services/storage.js';
import { recordApiError, clearApiError } from '../services/health.js';

const CACHE_PREFIX = 'muwazib-tafsir-v2:';

export const TAFSIR_OPTIONS = [
  { key: 'bn_ibn_kathir', qcomId: 164, lang: 'bn', name: 'তাফসীর ইবনে কাসীর', nameEn: 'Tafseer Ibn Kathir (Bangla)', author: 'তাওহীদ পাবলিকেশন' },
  { key: 'bn_ahsanul', qcomId: 165, lang: 'bn', name: 'তাফসীর আহসানুল বয়ান', nameEn: 'Tafsir Ahsanul Bayaan (Bangla)', author: 'বায়ান ফাউন্ডেশন' },
  { key: 'bn_zakaria', qcomId: 166, lang: 'bn', name: 'তাফসীর আবু বকর যাকারিয়া', nameEn: 'Tafsir Abu Bakr Zakaria (Bangla)', author: 'কিং ফাহদ কুরআন কমপ্লেক্স' },
  { key: 'en_ibn_kathir', qcomId: 169, ummahKey: 'ibn_kathir', lang: 'en', name: 'Ibn Kathir (Abridged)', nameEn: 'Ibn Kathir (Abridged)', author: 'Hafiz Ibn Kathir' },
  { key: 'en_maarif', qcomId: 168, ummahKey: 'maarif', lang: 'en', name: "Ma'arif al-Qur'an", nameEn: "Ma'arif al-Qur'an", author: 'Mufti Muhammad Shafi' },
];

function readCache(key) {
  try {
    return JSON.parse(localStorage.getItem(CACHE_PREFIX + key) || 'null');
  } catch { return null; }
}

function writeCache(key, data) {
  try {
    const entry = { ...data, savedAt: Number.isFinite(data?.savedAt) ? data.savedAt : Date.now() };
    const s = JSON.stringify(entry);
    if (s.length < 400_000) {
      safeSetItem(CACHE_PREFIX + key, s, { critical: false });
      enforceCacheCap(CACHE_PREFIX, CACHE_LIMITS.tafsirMaxEntries);
    }
  } catch { /* quota safe */ }
}

/* Safe HTML -> clean multi-paragraph plain text (never injects raw HTML) */
function stripHtmlToText(html) {
  return String(html ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<\/?(p|div|br|h[1-6]|li|blockquote)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function loadTafsir(sourceKey, surah, ayah) {
  const src = TAFSIR_OPTIONS.find((x) => x.key === sourceKey) || TAFSIR_OPTIONS[0];
  const cKey = `${src.key}:${surah}:${ayah}`;
  const cached = readCache(cKey);
  if (cached?.text) return { ok: true, text: cached.text, source: src, cached: true };

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, offline: true, error: 'offline', source: src };
  }

  // Primary: Quran.com v4 (supports all 3 Bangla + 2 English Tafsirs)
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    const res = await fetch(`https://api.quran.com/api/v4/tafsirs/${src.qcomId}/by_ayah/${surah}:${ayah}`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (res.ok) {
      const json = await res.json();
      const text = stripHtmlToText(json?.tafsir?.text || '');
      if (text) {
        writeCache(cKey, { text, savedAt: Date.now() });
        clearApiError('quran.com');
        return { ok: true, text, source: src, cached: false };
      }
    }
  } catch { recordApiError('quran.com', 'network'); /* try fallback for English */ }

  // Fallback for English sources via UmmahAPI
  if (src.ummahKey) {
    const um = await getUmmahTafsir(src.ummahKey, surah, ayah);
    if (um.ok && um.data?.tafsir?.text) {
      const text = stripHtmlToText(um.data.tafsir.text);
      if (text) {
        writeCache(cKey, { text, savedAt: Date.now() });
        return { ok: true, text, source: src, cached: !!um.cached };
      }
    }
  }

  return { ok: false, error: 'unavailable', source: src };
}
