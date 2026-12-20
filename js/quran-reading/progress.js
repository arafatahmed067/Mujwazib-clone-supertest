/* ==========================================================================
   0.20.1 Quran reading progress, bookmarks, history & reader preferences.
   Fully backward-compatible with muwazib-quran-read-v1 (zero data loss).
   Supports Bangla pronunciation (default ON), optional English transliteration,
   Waqf/Wasl highlighting, Ayah-by-Ayah vs Continuous reading flow, and
   Bangla/English Tafsir selection (no Arabic Tafsir).
   ========================================================================== */
import { getQuranWordsEn } from '../services/ummah-api.js';
import { safeSetItem, enforceCacheCap, CACHE_LIMITS } from '../services/storage.js';

const KEY = 'muwazib-quran-read-v1';
const W_PREFIX = 'muwazib-quran-wbw-v1:';
const VALID_TAFSIRS = ['bn_ibn_kathir', 'bn_ahsanul', 'bn_zakaria', 'en_ibn_kathir', 'en_maarif'];

const DEFAULT_PREFS = {
  showArabic: true,
  showBangla: true,
  showEnglish: false,
  showBnTranslit: true,
  showEnTranslit: false,
  showWaqf: true,
  showWords: false,
  readingFlow: 'ayah',     // 'ayah' | 'continuous'
  wbwSource: 'bn',         // 'bn' (Quran.com v4) | 'en' (UmmahAPI)
  tafsirKey: 'bn_ibn_kathir',
  readerTheme: 'auto',     // 'auto' | 'light' | 'dark'
  lineSpacing: 'relaxed',  // 'normal' | 'relaxed' | 'spacious'
  arStep: 2,
  bnStep: 1,
};

function read() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
    const legacyTranslit = d.showTranslit !== undefined ? !!d.showTranslit : undefined;
    return {
      last: d.last && Number.isInteger(d.last.surah) && Number.isInteger(d.last.ayah) ? d.last : null,
      bookmarks: Array.isArray(d.bookmarks) ? d.bookmarks : [],
      history: Array.isArray(d.history) ? d.history : [],
      completedSurahs: Array.isArray(d.completedSurahs) ? d.completedSurahs : [],
      showArabic: d.showArabic !== undefined ? !!d.showArabic : DEFAULT_PREFS.showArabic,
      showBangla: d.showBangla !== undefined ? !!d.showBangla : DEFAULT_PREFS.showBangla,
      showEnglish: !!d.showEnglish,
      showBnTranslit: d.showBnTranslit !== undefined ? !!d.showBnTranslit : (legacyTranslit !== undefined ? legacyTranslit : DEFAULT_PREFS.showBnTranslit),
      showEnTranslit: d.showEnTranslit !== undefined ? !!d.showEnTranslit : DEFAULT_PREFS.showEnTranslit,
      showWaqf: d.showWaqf !== undefined ? !!d.showWaqf : DEFAULT_PREFS.showWaqf,
      showWords: !!d.showWords,
      readingFlow: d.readingFlow === 'continuous' ? 'continuous' : 'ayah',
      wbwSource: d.wbwSource === 'en' ? 'en' : 'bn',
      tafsirKey: VALID_TAFSIRS.includes(d.tafsirKey) ? d.tafsirKey : DEFAULT_PREFS.tafsirKey,
      readerTheme: ['light', 'dark', 'auto'].includes(d.readerTheme) ? d.readerTheme : 'auto',
      lineSpacing: ['normal', 'relaxed', 'spacious'].includes(d.lineSpacing) ? d.lineSpacing : DEFAULT_PREFS.lineSpacing,
      arStep: Number.isInteger(d.arStep) ? Math.max(0, Math.min(4, d.arStep)) : DEFAULT_PREFS.arStep,
      bnStep: Number.isInteger(d.bnStep) ? Math.max(0, Math.min(3, d.bnStep)) : DEFAULT_PREFS.bnStep,
    };
  } catch {
    return { last: null, bookmarks: [], history: [], completedSurahs: [], ...DEFAULT_PREFS };
  }
}

function write(data) {
  try {
    return safeSetItem(KEY, JSON.stringify(data), { critical: true });
  } catch {
    return false;
  }
}

export function getLastRead() {
  return read().last;
}

export function setLastRead(surah, ayah) {
  if (!Number.isInteger(surah) || !Number.isInteger(ayah) || surah < 1 || surah > 114 || ayah < 1) return;
  const d = read();
  const now = Date.now();
  d.last = { surah, ayah, updatedAt: now };
  d.history = [{ surah, ayah, visitedAt: now }, ...d.history.filter((h) => h.surah !== surah)].slice(0, 15);
  write(d);
}

export function getHistory() {
  return read().history;
}

export function clearHistory() {
  const d = read();
  d.history = [];
  write(d);
}

export function getCompletedSurahs() {
  return read().completedSurahs;
}

export function toggleSurahCompleted(surah) {
  const d = read();
  const set = new Set(d.completedSurahs);
  let completed = false;
  if (set.has(surah)) set.delete(surah);
  else { set.add(surah); completed = true; }
  d.completedSurahs = [...set].sort((a, b) => a - b);
  write(d);
  return { completed, list: d.completedSurahs };
}

export function getBookmarks() {
  return read().bookmarks;
}

export function isBookmarked(surah, ayah) {
  return read().bookmarks.some((b) => b.surah === surah && b.ayah === ayah);
}

export function toggleBookmark(surah, ayah, label = '') {
  const d = read();
  const idx = d.bookmarks.findIndex((b) => b.surah === surah && b.ayah === ayah);
  let added = false;
  if (idx >= 0) {
    d.bookmarks.splice(idx, 1);
  } else {
    d.bookmarks.unshift({ surah, ayah, label, savedAt: Date.now() });
    added = true;
  }
  write(d);
  return { added, bookmarks: d.bookmarks };
}

export function getReaderPrefs() {
  const d = read();
  return {
    showArabic: d.showArabic,
    showBangla: d.showBangla,
    showEnglish: d.showEnglish,
    showBnTranslit: d.showBnTranslit,
    showEnTranslit: d.showEnTranslit,
    showWaqf: d.showWaqf,
    showWords: d.showWords,
    readingFlow: d.readingFlow,
    wbwSource: d.wbwSource,
    tafsirKey: d.tafsirKey,
    readerTheme: d.readerTheme,
    lineSpacing: d.lineSpacing,
    arStep: d.arStep,
    bnStep: d.bnStep,
  };
}

export function setReaderPref(k, v) {
  const d = read();
  if (['showArabic', 'showBangla', 'showEnglish', 'showBnTranslit', 'showEnTranslit', 'showWaqf', 'showWords'].includes(k)) {
    d[k] = !!v;
  } else if (k === 'readingFlow' && (v === 'ayah' || v === 'continuous')) {
    d[k] = v;
  } else if (k === 'wbwSource' && (v === 'bn' || v === 'en')) {
    d[k] = v;
  } else if (k === 'tafsirKey' && VALID_TAFSIRS.includes(v)) {
    d[k] = v;
  } else if (k === 'readerTheme' && ['auto', 'light', 'dark'].includes(v)) {
    d[k] = v;
  } else if (k === 'lineSpacing' && ['normal', 'relaxed', 'spacious'].includes(v)) {
    d[k] = v;
  } else if (k === 'arStep') {
    d.arStep = Math.max(0, Math.min(4, Number(v) || 0));
  } else if (k === 'bnStep') {
    d.bnStep = Math.max(0, Math.min(3, Number(v) || 0));
  }
  write(d);
}

/* Primary Bangla word-by-word + transliteration from Quran.com v4 API.
   Results are cached locally per Surah so repeat reads work offline instantly. */
export async function loadSurahWords(surahNum, signal) {
  try {
    const cached = JSON.parse(localStorage.getItem(W_PREFIX + surahNum) || 'null');
    if (Array.isArray(cached) && cached.length) return cached;
    if (cached && Array.isArray(cached.data) && cached.data.length) return cached.data;
  } catch { /* ignore */ }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  try {
    const res = await fetch(
      `https://api.quran.com/api/v4/verses/by_chapter/${surahNum}?language=bn&words=true&word_fields=text_uthmani,transliteration&per_page=300`,
      { signal }
    );
    if (!res.ok) return null;
    const json = await res.json();
    if (!Array.isArray(json?.verses)) return null;
    const compact = json.verses.map((v) => ({
      ayah: v.verse_number,
      words: (v.words || [])
        .filter((w) => w.char_type_name !== 'end')
        .map((w) => [w.text_uthmani || '', w.transliteration?.text || '', w.translation?.text || '']),
    }));
    try {
      const payload = JSON.stringify({ data: compact, savedAt: Date.now() });
      safeSetItem(W_PREFIX + surahNum, payload, { critical: false });
      enforceCacheCap(W_PREFIX, CACHE_LIMITS.wbwMaxEntries);
    } catch { /* quota safe */ }
    return compact;
  } catch {
    return null;
  }
}

/* Optional single-ayah English word-by-word from verified UmmahAPI endpoint.
   Never manufactures Bangla translations. */
export async function loadAyahWordsEn(surahNum, ayahNum, signal) {
  const res = await getQuranWordsEn(surahNum, ayahNum, { signal });
  if (!res.ok || !Array.isArray(res.data?.words)) return null;
  return {
    cached: res.cached,
    offline: res.offline,
    words: res.data.words
      .filter((w) => w.type === 'word')
      .map((w) => ({
        position: w.position,
        arabic: w.arabic || '',
        translit: w.transliteration?.text || '',
        english: w.translation || '',
      })),
  };
}
