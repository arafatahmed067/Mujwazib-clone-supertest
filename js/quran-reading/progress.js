/* ==========================================================================
   0.19.0 Quran reading progress & bookmarks (localStorage, zero schema break).
   Stores exact last-read Surah + Ayah, saved bookmarks list, and reader
   display toggles (phonetic transliteration & word-by-word Bangla meaning).
   ========================================================================== */

const KEY = 'muwazib-quran-read-v1';

function read() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
    return {
      last: d.last && Number.isInteger(d.last.surah) && Number.isInteger(d.last.ayah) ? d.last : null,
      bookmarks: Array.isArray(d.bookmarks) ? d.bookmarks.filter((b) => b && Number.isInteger(b.surah) && Number.isInteger(b.ayah)) : [],
      showTranslit: d.showTranslit !== undefined ? !!d.showTranslit : true,
      showWords: !!d.showWords,
    };
  } catch {
    return { last: null, bookmarks: [], showTranslit: true, showWords: false };
  }
}

function write(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch { /* private mode / quota */ }
}

export function getLastRead() {
  return read().last;
}

export function setLastRead(surah, ayah) {
  if (!Number.isInteger(surah) || !Number.isInteger(ayah) || surah < 1 || surah > 114 || ayah < 1) return;
  const d = read();
  d.last = { surah, ayah, updatedAt: Date.now() };
  write(d);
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
  return { showTranslit: d.showTranslit, showWords: d.showWords };
}

export function setReaderPref(k, v) {
  const d = read();
  if (k === 'showTranslit' || k === 'showWords') d[k] = !!v;
  write(d);
}

/* Fetches optional word-by-word transliteration + Bangla meaning from Quran.com v4 API.
   Results are cached locally per Surah so repeat reads work offline instantly. */
const W_PREFIX = 'muwazib-quran-wbw-v1:';
export async function loadSurahWords(surahNum, signal) {
  try {
    const cached = JSON.parse(localStorage.getItem(W_PREFIX + surahNum) || 'null');
    if (cached && Array.isArray(cached) && cached.length) return cached;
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
      localStorage.setItem(W_PREFIX + surahNum, JSON.stringify(compact));
    } catch { /* quota safe */ }
    return compact;
  } catch {
    return null;
  }
}
