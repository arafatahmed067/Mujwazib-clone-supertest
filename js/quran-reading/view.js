/* ==========================================================================
   MUWAZIB 0.20.0 — Upgraded Quran Reading Experience (Turn 2)
   - Bangla pronunciation (উচ্চারণ) ON by default + optional English translit
   - Bangla & English Tafsir ONLY (no Arabic Tafsir) via verified Quran.com v4
   - Waqf/Wasl (রুমূযে আওকাফ) highlighting + collapsible guide + Sajdah cue
   - Ayah-by-Ayah & Continuous Reading Flow toggle for connected Ayahs
   - Direct Save Offline button inside every Surah header + Offline Manager
   - Clear labels (Settings, Word Meaning, Finish Surah, Last Read + guide)
   - Proper browser Back/Forward history navigation within Quran Reader
   - Zero alteration to verified Arabic or Muhiuddin Khan Bangla datasets
   ========================================================================== */
import { SURAHS, surah } from '../quran/surahs.js';
import { searchSurahs } from '../quran/logic.js';
import { num } from '../modules/salah.js';
import { loadSurah, saveSurahStrict } from './store.js';
import { SOURCE } from './source.js';
import { localIso } from '../services/tracker.js';
import {
  DUE_PAGE_SIZE,
  MAX_RANGE,
  ayahKey,
  loadHifz,
  saveHifz,
  add as hifzAdd,
  addRange as hifzAddRange,
  remove as hifzRemove,
  confirmMemorized as hifzConfirm,
  undoConfirm as hifzUndo,
  reviewResult as hifzReview,
  snooze as hifzSnooze,
  skipRound as hifzSkipRound,
  setTestMode as hifzSetTestMode,
  dueList as hifzDueList,
  counts as hifzCounts,
  perSurahProgress as hifzPerSurah,
} from '../services/hifz.js';
import { JUZ_LIST } from './juz.js';
import { readKey, putKey } from '../services/quran-store.js';
import { getQuranSurahExtras } from '../services/ummah-api.js';
import {
  getBanglaTransliteration,
  WAQF_GUIDE,
  formatArabicWithWaqf,
  detectWaqfNote,
} from './bn-translit.js';
import { TAFSIR_OPTIONS, loadTafsir } from './tafsir.js';
import {
  getLastRead,
  setLastRead,
  getHistory,
  clearHistory,
  getCompletedSurahs,
  toggleSurahCompleted,
  getBookmarks,
  isBookmarked,
  toggleBookmark,
  getReaderPrefs,
  setReaderPref,
  loadSurahWords,
  loadAyahWordsEn,
} from './progress.js';
import {
  loadAfterSalah,
  saveAfterSalah,
  loadAmalDataset,
  getCachedAmalDataset,
  markItemComplete,
  confirmAlreadyRecited,
  threeQulsStatus,
  setThreeQulsIndex,
  incrementThreeQul,
  decrementThreeQul,
  completeThreeQuls,
  THREE_QULS_ORDER,
} from '../services/after-salah.js';
import { triggerCycleCelebration, markAfterSalahReturn } from '../modules/after-salah.js';

const STEPS = {
  ar: ['1.45rem', '1.75rem', '2.05rem', '2.45rem', '2.9rem'],
  bn: ['.92rem', '1.05rem', '1.2rem', '1.38rem'],
};
const LINE_HEIGHTS = {
  normal: { ar: '2.15', bn: '1.7' },
  relaxed: { ar: '2.45', bn: '1.95' },
  spacious: { ar: '2.85', bn: '2.25' },
};

const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
const toArNum = (n) => String(n).replace(/\d/g, (d) => AR_DIGITS[Number(d)]);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const typeKey = (s) => (s.type === 'Makki' ? 'meccan' : 'medinan');
const initPrefs = getReaderPrefs();

const reader = {
  homeTab: 'surahs',        // 'surahs' | 'juz' | 'bookmarks' | 'history' | 'offline' | 'memorize'
  revFilter: 'all',         // 'all' | 'Makki' | 'Madani'
  surah: null,
  status: 'idle',           // 'idle' | 'loading' | 'ok' | 'error'
  verses: null,
  englishMap: null,         // Map(ayah -> string) optional verified Sahih International
  englishStatus: 'idle',
  wbw: null,                // Quran.com v4 compact array
  wbwStatus: 'idle',
  selectedWord: null,       // { ayah, index, arabic, translit, meaning, source }
  enWbwCache: new Map(),    // "surah:ayah" -> words[]
  enWbwLoading: null,
  tafsirOpen: null,         // { surah, ayah, key, status, data, error }
  settingsOpen: false,
  waqfGuideOpen: false,
  focusAyah: null,          // expanded ayah in continuous flow mode (closed by default)
  error: '',
  query: '',
  cachedSurahs: new Set(),
  downloadingSurah: null,
  batchDownloading: false,
  batchProgress: '',
  batchAbort: null,
  downloadError: '',
  ctrl: null,
  wbwCtrl: null,
  targetAyah: null,
  ...initPrefs,
};

let onChange = () => {};
let onListenSurah = null;
let lastCtx = null;
let obs = null;
let hfState = loadHifz();
let hfDueLimit = DUE_PAGE_SIZE;
let hfRevealed = new Set();
let hfConfirmTarget = null; // { surah, ayah }
let hfUndoBanner = null;    // { surah, ayah, msg }
let hfUndoTimer = null;
let hfRangeFrom = '';
let hfRangeTo = '';
let hfSavingSurah = null;
const hfTextCache = new Map(); // surahNum -> { status: 'loading'|'cached'|'missing', verses: Map|null, en: Map|null }

function refreshHifz() {
  hfState = loadHifz();
  return hfState;
}

function commitHifz(next) {
  hfState = next;
  saveHifz(next);
}

function setHfUndoBanner(surahNum, ayahNum, msg) {
  hfUndoBanner = { surah: surahNum, ayah: ayahNum, msg };
  if (hfUndoTimer) clearTimeout(hfUndoTimer);
  hfUndoTimer = setTimeout(() => {
    if (hfUndoBanner && hfUndoBanner.surah === surahNum && hfUndoBanner.ayah === ayahNum) {
      hfUndoBanner = null;
      repaint();
    }
  }, 7000);
}

function readCachedEnglishMap(surahNum) {
  try {
    const raw = localStorage.getItem(`muwazib-ummah-v1:qsurah:${surahNum}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const ayahs = parsed?.data?.ayahs;
    if (!Array.isArray(ayahs)) return null;
    const map = new Map();
    for (const a of ayahs) {
      if (Number.isInteger(a.numberInSurah) && typeof a.text === 'string') {
        map.set(a.numberInSurah, a.text);
      }
    }
    return map.size ? map : null;
  } catch {
    return null;
  }
}

function ensureHfTextCached(surahList) {
  const toLoad = [];
  for (const s of surahList) {
    const cur = hfTextCache.get(s);
    if (!cur || (cur.status === 'missing' && reader.cachedSurahs.has(s))) {
      hfTextCache.set(s, { status: 'loading', verses: null, en: readCachedEnglishMap(s) });
      toLoad.push(s);
    }
  }
  if (!toLoad.length) return;
  Promise.all(toLoad.map(async (s) => {
    try {
      const hit = await readKey(`read:surah:${s}`);
      if (hit && Array.isArray(hit.verses) && hit.verses.length) {
        const map = new Map();
        for (const v of hit.verses) {
          if (v && Number.isInteger(v.ayah)) map.set(v.ayah, v);
        }
        hfTextCache.set(s, { status: 'cached', verses: map, en: readCachedEnglishMap(s) });
        return;
      }
    } catch { /* ignore */ }
    hfTextCache.set(s, { status: 'missing', verses: null, en: readCachedEnglishMap(s) });
  })).then(() => {
    if (!reader.surah && reader.homeTab === 'memorize') repaint();
  });
}

export function setHifzListenHandler(cb) {
  onListenSurah = typeof cb === 'function' ? cb : null;
}

let afterSalahCtx = null; // { prayer, itemId, qidx }

export function openSurahPosition(surah, ayah = 1, asCtx = null) {
  const s = Math.max(1, Math.min(114, Number(surah) || 1));
  const a = Math.max(1, Math.min(286, Number(ayah) || 1));
  afterSalahCtx = asCtx && asCtx.prayer && asCtx.itemId ? { ...asCtx } : null;
  reader.homeTab = 'read';
  reader.settingsOpen = false;
  reader.waqfGuideOpen = false;
  closeTafsirDrawer(false);
  reader.selectedWord = null;
  openSurah(s, a, false);
}

export function openMemorizeTab(shouldRepaint = true) {
  refreshHifz();
  afterSalahCtx = null;
  reader.surah = null;
  reader.homeTab = 'memorize';
  reader.settingsOpen = false;
  reader.waqfGuideOpen = false;
  closeTafsirDrawer(false);
  reader.selectedWord = null;
  if (shouldRepaint) repaint();
}

const HF_HOW_SESSION_KEY = 'muwazib-hf-how-open';
let popBound = false;
let keyBound = false;
let tafsirPrevFocus = null;
let sheetResizeObs = null;

function isHfHowOpen() {
  try {
    const v = sessionStorage.getItem(HF_HOW_SESSION_KEY);
    return v === null ? true : v === '1';
  } catch {
    return true;
  }
}

function setHfHowOpen(open) {
  try { sessionStorage.setItem(HF_HOW_SESSION_KEY, open ? '1' : '0'); } catch { /* ignore */ }
}

function syncBodyScrollLock() {
  if (typeof document === 'undefined') return;
  const lock = !!reader.tafsirOpen;
  document.documentElement.classList.toggle('rd-drawer-open', lock);
  if (document.body) document.body.style.overflow = lock ? 'hidden' : '';
}

function closeTafsirDrawer(restoreFocus = true) {
  const wasOpen = !!reader.tafsirOpen;
  reader.tafsirOpen = null;
  syncBodyScrollLock();
  if (wasOpen && restoreFocus && tafsirPrevFocus && typeof tafsirPrevFocus.focus === 'function') {
    const el = tafsirPrevFocus;
    tafsirPrevFocus = null;
    requestAnimationFrame(() => { try { el.focus(); } catch { /* ignore */ } });
  } else if (!wasOpen) {
    tafsirPrevFocus = null;
  }
}

function syncSheetClearance() {
  if (typeof document === 'undefined') return;
  sheetResizeObs?.disconnect();
  sheetResizeObs = null;
  const sheet = document.querySelector('#rd-wrap .rd-flow-inspector, #rd-wrap .rd-wbw-sheet');
  const flowWrap = document.querySelector('#rd-wrap .rd-flow-wrap');
  const ayahsWrap = document.querySelector('#rd-wrap .rd-ayahs');
  const update = () => {
    const h = sheet ? Math.ceil(sheet.getBoundingClientRect().height) : 0;
    const clearance = h > 0 ? `${h + 96}px` : '';
    if (flowWrap) flowWrap.style.paddingBottom = clearance;
    if (ayahsWrap) ayahsWrap.style.paddingBottom = clearance;
  };
  update();
  if (sheet && typeof ResizeObserver === 'function') {
    sheetResizeObs = new ResizeObserver(update);
    sheetResizeObs.observe(sheet);
  }
}

function handleReaderKeyDown(e) {
  if (reader.tafsirOpen) {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeTafsirDrawer(true);
      repaint();
      return;
    }
    if (e.key === 'Tab') {
      const drawer = document.querySelector('.rd-drawer');
      if (!drawer) return;
      const focusables = [...drawer.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((el) => !el.disabled);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
      return;
    }
  }
  if (e.key === 'Escape') {
    if (reader.selectedWord) {
      e.preventDefault();
      reader.selectedWord = null;
      repaint();
      requestAnimationFrame(syncSheetClearance);
      return;
    }
    if (reader.focusAyah && reader.readingFlow === 'continuous') {
      e.preventDefault();
      reader.focusAyah = null;
      repaint();
      requestAnimationFrame(syncSheetClearance);
      return;
    }
  }
  if ((e.key === 'Enter' || e.key === ' ') && e.target?.matches?.('.rd-flow-v[data-rd="focus-ayah"]')) {
    e.preventDefault();
    e.target.click();
  }
}

function pushReaderHistory(stateObj) {
  try {
    if (typeof history !== 'undefined' && typeof history.pushState === 'function') {
      history.pushState({ muwazibReader: stateObj }, '', '#quran');
    }
  } catch { /* ignore */ }
}

function handlePopState(e) {
  if (location.hash !== '#quran') return;
  const st = e.state?.muwazibReader;
  if (!st || st.mode === 'mushaf') {
    // 0.25.0: legacy {mode: 'mushaf'} history entries degrade safely to the Surah list.
    if (reader.surah || st?.mode === 'mushaf') {
      reader.ctrl?.abort();
      reader.wbwCtrl?.abort();
      obs?.disconnect();
      reader.surah = null;
      reader.homeTab = 'surahs';
      reader.settingsOpen = false;
      closeTafsirDrawer(false);
      reader.selectedWord = null;
      reader.focusAyah = null;
      repaint();
      toTop();
    }
    return;
  }
  if (st.mode === 'surah' && st.surah) {
    openSurah(st.surah, st.ayah || null, false);
  } else {
    reader.surah = null;
    closeTafsirDrawer(false);
    repaint();
    toTop();
  }
}

export function initReading(cb) {
  onChange = cb;
  if (!popBound && typeof addEventListener === 'function') {
    addEventListener('popstate', handlePopState);
    popBound = true;
  }
  if (!keyBound && typeof document !== 'undefined') {
    document.addEventListener('keydown', handleReaderKeyDown);
    document.addEventListener('toggle', (ev) => {
      if (ev.target?.id === 'hf-how-details') setHfHowOpen(ev.target.open);
    }, true);
    keyBound = true;
  }
  scanOfflineSurahs();
}

const repaint = () => onChange();
const toTop = () => {
  try { scrollTo({ top: 0, behavior: 'instant' }); } catch { scrollTo(0, 0); }
};

async function scanOfflineSurahs() {
  const found = new Set();
  for (let i = 1; i <= 114; i++) {
    try {
      const hit = await readKey(`read:surah:${i}`);
      if (hit && Array.isArray(hit.verses) && hit.verses.length) found.add(i);
    } catch { /* ignore */ }
  }
  reader.cachedSurahs = found;
  if (!reader.surah && reader.homeTab === 'offline') repaint();
}

function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  setTimeout(() => { if (el.textContent === msg) el.textContent = ''; }, 2800);
}

function scrollToAyah(ayahNum) {
  const el = document.getElementById(`ayah-${ayahNum}`);
  if (!el) return;
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  el.classList.add('is-flash');
  setTimeout(() => el.classList.remove('is-flash'), 1600);
}

function watchReadingScroll(n) {
  obs?.disconnect();
  if (typeof IntersectionObserver !== 'function') return;
  if (reader.readingFlow === 'continuous') return; // preserve explicit user Last Read in continuous mode
  obs = new IntersectionObserver(
    (entries) => {
      let best = null;
      for (const e of entries) {
        if (e.isIntersecting && (!best || e.boundingClientRect.top < best.boundingClientRect.top)) {
          best = e;
        }
      }
      if (!best) return;
      const ay = Number(best.target.dataset.ayah);
      if (Number.isInteger(ay) && ay >= 1) setLastRead(n, ay);
    },
    { rootMargin: '-12% 0px -65% 0px', threshold: 0 }
  );
  document.querySelectorAll('#rd-wrap .rd-ayah[data-ayah]').forEach((el) => obs.observe(el));
}

function getSurahProgressPct() {
  const done = getCompletedSurahs().length;
  return Math.round((done / 114) * 100);
}

function formatTafsirParagraphs(text) {
  return String(text ?? '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/* ---------------- Quran Home ---------------- */
function surahRowsHtml(ctx) {
  const { t, lang } = ctx;
  const completed = new Set(getCompletedSurahs());
  let list = searchSurahs(SURAHS, reader.query);
  if (reader.revFilter !== 'all') {
    list = list.filter((s) => s.type === reader.revFilter);
  }
  const countLine = `<p class="muted qr-count" id="rd-count">${num(lang, list.length)} / ${num(lang, 114)} ${esc(t('surahs'))}</p>`;
  if (!list.length) return countLine + `<p class="qr-empty">${esc(t('noResults'))}</p>`;
  return (
    countLine +
    `<ul class="qr-list rd-surah-grid">` +
    list
      .map(
        (s) => `<li><button type="button" class="qr-item${completed.has(s.n) ? ' is-completed' : ''}" data-rd="open" data-surah="${s.n}">
          <span class="qr-no">${completed.has(s.n) ? '✓' : num(lang, s.n)}</span>
          <span class="qr-names"><b>${esc(s.tr)}</b><small>${esc(s.en)} · ${num(lang, s.ayahs)} ${esc(t('ayahs'))} · ${esc(t(typeKey(s)))}</small></span>
          <span class="qr-ar" lang="ar" dir="rtl">${s.ar}</span>
          ${reader.cachedSurahs.has(s.n) ? `<span class="rd-cached-dot" title="${esc(t('rd_cached'))}" aria-label="${esc(t('rd_cached'))}">↓</span>` : ''}
        </button></li>`
      )
      .join('') +
    `</ul>`
  );
}

function juzGridHtml(ctx) {
  const { lang } = ctx;
  const isBn = lang === 'bn';
  return (
    `<p class="muted">${isBn ? '৩০ পারার সূচি — যেকোনো পারায় ট্যাপ করে পড়া শুরু করুন।' : 'Standard 30 Juz index — tap any Juz to start reading.'}</p>` +
    `<div class="rd-juz-grid">` +
    JUZ_LIST.map((j) => {
      const s = surah(j.surah);
      return `<article class="rd-juz-card">
        <div class="rd-juz-top">
          <span class="rd-juz-num">${isBn ? 'পারা' : 'Juz'} ${num(lang, j.n)}</span>
          <span class="qr-ar" lang="ar" dir="rtl">${j.ar}</span>
        </div>
        <h3>${esc(j.en)}</h3>
        <p class="muted">${esc(s?.tr || '')} ${num(lang, j.surah)}:${num(lang, j.ayah)}</p>
        <div class="rd-juz-acts">
          <button type="button" class="rd-btn rd-btn-sm" data-rd="jump" data-surah="${j.surah}" data-ayah="${j.ayah}">${isBn ? 'পড়ুন' : 'Read'}</button>
        </div>
      </article>`;
    }).join('') +
    `</div>`
  );
}

function bookmarksTabHtml(ctx) {
  const { lang } = ctx;
  const isBn = lang === 'bn';
  const bms = getBookmarks();
  if (!bms.length) {
    return `<div class="rd-empty-box"><h3>${isBn ? 'কোনো বুকমার্ক নেই' : 'No bookmarks yet'}</h3><p class="muted">${isBn ? 'যেকোনো সূরা পড়ার সময় আয়াতের পাশে ★ বোতামে ট্যাপ করে সংরক্ষণ করুন।' : 'Tap the star icon beside any Ayah while reading to keep it here for quick return.'}</p></div>`;
  }
  return `<ul class="rd-bm-list">` +
    bms.map((b) => {
      const s = surah(b.surah);
      return `<li class="rd-bm-row">
        <button type="button" class="rd-bm-main" data-rd="jump" data-surah="${b.surah}" data-ayah="${b.ayah}">
          <b>${num(lang, b.surah)}. ${esc(s?.tr || '')} · ${isBn ? 'আয়াত' : 'Ayah'} ${num(lang, b.ayah)}</b>
          <span class="qr-ar" lang="ar" dir="rtl">${s?.ar || ''}</span>
        </button>
        <button type="button" class="rd-icon-btn" data-rd="bm-remove" data-surah="${b.surah}" data-ayah="${b.ayah}" aria-label="${isBn ? 'বুকমার্ক সরান' : 'Remove bookmark'}">✕</button>
      </li>`;
    }).join('') +
    `</ul>`;
}

function historyTabHtml(ctx) {
  const { lang } = ctx;
  const isBn = lang === 'bn';
  const hist = getHistory();
  if (!hist.length) {
    return `<div class="rd-empty-box"><h3>${isBn ? 'পড়ার কোনো ইতিহাস নেই' : 'No reading history yet'}</h3><p class="muted">${isBn ? 'আপনি যে সূরাগুলো খুলবেন তা এখানে দেখা যাবে।' : 'Surahs you open will appear here automatically so you can jump back easily.'}</p></div>`;
  }
  const fmt = new Intl.DateTimeFormat(isBn ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  return `<div class="rd-hist-head"><p class="muted">${isBn ? 'সাম্প্রতিক পড়া সূরাগুলো' : 'Recently visited Surahs'}</p><button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="clear-history">${isBn ? 'ইতিহাস মুছুন' : 'Clear history'}</button></div>` +
    `<ul class="rd-bm-list">` +
    hist.map((h) => {
      const s = surah(h.surah);
      const when = h.visitedAt ? fmt.format(new Date(h.visitedAt)) : '';
      return `<li class="rd-bm-row">
        <button type="button" class="rd-bm-main" data-rd="jump" data-surah="${h.surah}" data-ayah="${h.ayah}">
          <span><b>${num(lang, h.surah)}. ${esc(s?.tr || '')}</b><small class="muted"> · ${isBn ? 'আয়াত' : 'Ayah'} ${num(lang, h.ayah)}${when ? ` · ${esc(when)}` : ''}</small></span>
          <span class="qr-ar" lang="ar" dir="rtl">${s?.ar || ''}</span>
        </button>
      </li>`;
    }).join('') +
    `</ul>`;
}

function offlineTabHtml(ctx) {
  const { lang } = ctx;
  const isBn = lang === 'bn';
  const cachedList = [...reader.cachedSurahs].sort((a, b) => a - b);
  const quickPicks = [1, 18, 36, 55, 67, 112, 113, 114];
  return `<div class="rd-offline-box">
    <div class="rd-offline-head">
      <div>
        <h3>${isBn ? 'অফলাইন পঠন ব্যবস্থাপনা' : 'Offline Reading Library'}</h3>
        <p class="muted">${isBn ? `${num(lang, cachedList.length)} / ১১৪ টি সূরা এই ডিভাইসে সংরক্ষিত আছে। প্রতিটি সূরা আলাদাভাবে অথবা একসাথে অফলাইনে সংরক্ষণ করতে পারবেন।` : `${num(lang, cachedList.length)} / 114 Surahs saved on this device. Save individual Surahs anytime, or download essential Surahs for instant offline reading.`}</p>
      </div>
      <div class="rd-dl-acts">
        <button type="button" class="rd-btn rd-btn-sm" data-rd="dl-essential"${reader.batchDownloading ? ' disabled' : ''}>
          ${reader.batchDownloading ? esc(reader.batchProgress || (isBn ? 'ডাউনলোড হচ্ছে...' : 'Saving...')) : (isBn ? '↓ জনপ্রিয় সূরাগুলো সংরক্ষণ করুন' : '↓ Save Essential Pack')}
        </button>
        ${reader.batchDownloading
          ? `<button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="dl-cancel">${isBn ? 'বাতিল' : 'Cancel'}</button>`
          : `<button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="dl-all">${isBn ? '↓ সকল ১১৪ সূরা সংরক্ষণ (~৪.৫ MB)' : '↓ Save all 114 surahs (~4.5 MB)'}</button>`}
      </div>
    </div>
    ${reader.downloadError ? `<p class="qr-warn" role="alert">${esc(reader.downloadError)}</p>` : ''}
    <h4>${isBn ? 'দ্রুত ডাউনলোড' : 'Quick Download Essential Surahs'}</h4>
    <div class="rd-quick-dl">
      ${quickPicks.map((n) => {
        const s = surah(n);
        const saved = reader.cachedSurahs.has(n);
        const busy = reader.downloadingSurah === n;
        return `<button type="button" class="rd-dl-chip${saved ? ' is-saved' : ''}" data-rd="dl-surah" data-surah="${n}"${busy || reader.batchDownloading ? ' disabled' : ''}>
          <span>${num(lang, n)}. ${esc(s?.tr || '')}</span>
          <b>${busy ? '…' : saved ? '✓' : '↓'}</b>
        </button>`;
      }).join('')}
    </div>
    <h4>${isBn ? 'সকল ১১৪ সূরা (অফলাইন স্ট্যাটাস)' : 'All 114 Surahs (Offline Status)'}</h4>
    <div class="rd-all-dl">
      ${SURAHS.map((s) => {
        const saved = reader.cachedSurahs.has(s.n);
        const busy = reader.downloadingSurah === s.n;
        return `<button type="button" class="rd-dl-row${saved ? ' is-saved' : ''}" data-rd="${saved ? 'open' : 'dl-surah'}" data-surah="${s.n}"${busy ? ' disabled' : ''}>
          <span>${num(lang, s.n)}. ${esc(s.tr)}</span>
          <small>${busy ? (isBn ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : saved ? (isBn ? '✓ সংরক্ষিত' : '✓ Saved') : (isBn ? '↓ ডাউনলোড' : '↓ Save')}</small>
        </button>`;
      }).join('')}
    </div>
  </div>`;
}

function hifzAyahTextHtml(item, ctx, opts = {}) {
  const { t, lang } = ctx;
  const isBn = lang === 'bn';
  const key = ayahKey(item.surah, item.ayah);
  const meta = surah(item.surah);
  const name = meta ? meta.tr : `Surah ${item.surah}`;
  const entry = hfTextCache.get(item.surah);
  const v = entry?.verses?.get(item.ayah) || null;
  const enText = reader.showEnglish ? (entry?.en?.get(item.ayah) || '') : '';
  const hideArabic = !!opts.testMode && !hfRevealed.has(key);

  if (!v) {
    const isSavingThis = hfSavingSurah === item.surah;
    return `<div class="hf-ayah-missing">
      <p class="hf-missing-ref"><strong>${esc(name)} ${num(lang, item.surah)}:${num(lang, item.ayah)}</strong></p>
      <p class="muted hf-missing-hint">${esc(entry?.status === 'loading' ? t('hf_loadingCached') : t('hf_notCached'))}</p>
      ${entry?.status !== 'loading' ? `<div class="hf-missing-acts"><button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="hf-save-offline" data-surah="${item.surah}"${isSavingThis ? ' disabled' : ''}>${esc(isSavingThis ? t('hf_savingOffline') : t('hf_saveOffline'))}</button><button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="jump" data-surah="${item.surah}" data-ayah="${item.ayah}">${esc(t('hf_open'))}</button></div>` : ''}
    </div>`;
  }

  const arBlock = hideArabic
    ? `<div class="hf-test-hidden"><p class="muted">${esc(t('hf_hiddenNotice'))}</p><button type="button" class="rd-btn rd-btn-sm rd-btn-primary" data-rd="hf-reveal" data-key="${key}">${esc(t('hf_reveal'))}</button></div>`
    : `<p class="rd-arabic hf-arabic" lang="ar" dir="rtl">${esc(v.arabic)}</p>`;

  return `<div class="hf-ayah-text">
    ${arBlock}
    ${!hideArabic && v.bangla ? `<p class="rd-bn hf-bn" lang="bn">${esc(v.bangla)}</p>` : ''}
    ${!hideArabic && enText ? `<p class="rd-en hf-en" lang="en">${esc(enText)}</p>` : ''}
    ${!hideArabic && opts.testMode ? `<button type="button" class="rd-btn rd-btn-sm rd-btn-ghost hf-hide-btn" data-rd="hf-hide" data-key="${key}">${esc(t('hf_hide'))}</button>` : ''}
    ${!hideArabic ? `<p class="muted hf-attr">${esc(isBn ? `সূত্র: ${SOURCE.provider}@${SOURCE.version} (${SOURCE.translator}, ${SOURCE.licence})` : `Source: ${SOURCE.provider}@${SOURCE.version} (${SOURCE.translator}, ${SOURCE.licence})`)}</p>` : ''}
  </div>`;
}

function hifzConfirmSheetHtml(ctx) {
  if (!hfConfirmTarget) return '';
  const { t, lang } = ctx;
  const meta = surah(hfConfirmTarget.surah);
  const ref = `${meta ? meta.tr : ''} ${num(lang, hfConfirmTarget.surah)}:${num(lang, hfConfirmTarget.ayah)}`.trim();
  return `<div class="hf-sheet-backdrop" data-rd="hf-confirm-cancel" role="presentation">
    <div class="hf-sheet" role="dialog" aria-modal="true" aria-labelledby="hf-confirm-title">
      <h3 id="hf-confirm-title">${esc(t('hf_confirmTitle'))}</h3>
      <p class="hf-sheet-ref"><strong>${esc(ref)}</strong></p>
      <p class="muted">${esc(t('hf_confirmMsg'))}</p>
      <div class="hf-sheet-acts">
        <button type="button" class="rd-btn rd-btn-ghost" data-rd="hf-confirm-cancel">${esc(t('hf_cancel'))}</button>
        <button type="button" class="rd-btn rd-btn-primary" data-rd="hf-confirm-yes" data-surah="${hfConfirmTarget.surah}" data-ayah="${hfConfirmTarget.ayah}">${esc(t('hf_confirmBtn'))}</button>
      </div>
    </div>
  </div>`;
}

function memorizeTabHtml(ctx) {
  const { t, lang } = ctx;
  const today = localIso();
  const data = refreshHifz();
  const c = hifzCounts(data, today);
  const allDue = hifzDueList(data, today);
  const shownDue = allDue.slice(0, hfDueLimit);
  const moreDue = Math.max(0, allDue.length - shownDue.length);
  const allItems = Object.values(data.items);
  const learning = allItems.filter((x) => x.status !== 'memorized').sort((a, b) => (a.surah - b.surah) || (a.ayah - b.ayah));
  const memorized = allItems.filter((x) => x.status === 'memorized').sort((a, b) => (a.surah - b.surah) || (a.ayah - b.ayah));
  const surahProg = hifzPerSurah(data);

  // Read cached ayah text offline only (zero automatic network requests).
  const uniqueSurahs = [...new Set(allItems.map((x) => x.surah))];
  if (uniqueSurahs.length) ensureHfTextCached(uniqueSurahs);

  const undoBar = hfUndoBanner
    ? `<div class="hf-undo-bar" role="status" aria-live="polite"><span>${esc(hfUndoBanner.msg)}</span><button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="hf-undo" data-surah="${hfUndoBanner.surah}" data-ayah="${hfUndoBanner.ayah}">${esc(t('hf_undo'))}</button></div>`
    : '';

  const dueHtml = allDue.length
    ? `<div class="hf-list">${shownDue.map((it) => {
      const meta = surah(it.surah);
      const title = `${meta ? meta.tr : 'Surah'} ${num(lang, it.surah)}:${num(lang, it.ayah)}`;
      return `<article class="hf-card">
        <div class="hf-card-head">
          <strong>${esc(title)}</strong>
          <span class="hf-badge">${esc(t(it.status === 'memorized' ? 'hf_statusMemorized' : 'hf_statusLearning'))}</span>
        </div>
        ${hifzAyahTextHtml(it, ctx, { testMode: data.testMode })}
        <div class="hf-card-acts">
          <button type="button" class="rd-btn rd-btn-sm rd-btn-primary" data-rd="hf-review" data-surah="${it.surah}" data-ayah="${it.ayah}" data-recalled="1">${esc(t('hf_recalled'))}</button>
          <button type="button" class="rd-btn rd-btn-sm" data-rd="hf-review" data-surah="${it.surah}" data-ayah="${it.ayah}" data-recalled="0">${esc(t('hf_practice'))}</button>
          <button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="hf-snooze" data-surah="${it.surah}" data-ayah="${it.ayah}">${esc(t('hf_snooze'))}</button>
          <button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="hf-dismiss" data-surah="${it.surah}" data-ayah="${it.ayah}">${esc(t('hf_dismiss'))}</button>
          <button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="hf-listen" data-surah="${it.surah}">${esc(t('hf_listen'))}</button>
          <button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="jump" data-surah="${it.surah}" data-ayah="${it.ayah}">${esc(t('hf_open'))}</button>
          <button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="hf-remove" data-surah="${it.surah}" data-ayah="${it.ayah}">${esc(t('hf_remove'))}</button>
        </div>
      </article>`;
    }).join('')}</div>${moreDue > 0 ? `<div class="hf-more-wrap"><button type="button" class="rd-btn rd-btn-ghost" data-rd="hf-show-more">${esc(t('hf_showMore').replace('{n}', num(lang, moreDue)))}</button></div>` : ''}`
    : `<p class="muted hf-empty">${esc(t('hf_emptyDue'))}</p>`;

  const learnHtml = learning.length
    ? `<div class="hf-list">${learning.map((it) => {
      const meta = surah(it.surah);
      const title = `${meta ? meta.tr : 'Surah'} ${num(lang, it.surah)}:${num(lang, it.ayah)}`;
      return `<article class="hf-card">
        <div class="hf-card-head"><strong>${esc(title)}</strong><span class="hf-badge">${esc(t('hf_statusLearning'))}</span></div>
        ${hifzAyahTextHtml(it, ctx, { testMode: false })}
        <div class="hf-card-acts">
          <button type="button" class="rd-btn rd-btn-sm rd-btn-primary" data-rd="hf-confirm-open" data-surah="${it.surah}" data-ayah="${it.ayah}">${esc(t('hf_markMemorized'))}</button>
          <button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="hf-listen" data-surah="${it.surah}">${esc(t('hf_listen'))}</button>
          <button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="jump" data-surah="${it.surah}" data-ayah="${it.ayah}">${esc(t('hf_open'))}</button>
          <button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="hf-remove" data-surah="${it.surah}" data-ayah="${it.ayah}">${esc(t('hf_remove'))}</button>
        </div>
      </article>`;
    }).join('')}</div>`
    : `<p class="muted hf-empty">${esc(t('hf_emptyLearning'))}</p>`;

  const memHtml = memorized.length
    ? `<div class="hf-list">${memorized.map((it) => {
      const meta = surah(it.surah);
      const title = `${meta ? meta.tr : 'Surah'} ${num(lang, it.surah)}:${num(lang, it.ayah)}`;
      return `<article class="hf-card">
        <div class="hf-card-head"><strong>${esc(title)}</strong><span class="hf-badge is-mem">${esc(t('hf_statusMemorized'))}</span></div>
        ${it.nextDue ? `<p class="muted hf-next-due">${esc(t('hf_nextReview').replace('{date}', it.nextDue))}</p>` : ''}
        <div class="hf-card-acts">
          <button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="jump" data-surah="${it.surah}" data-ayah="${it.ayah}">${esc(t('hf_open'))}</button>
          <button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="hf-listen" data-surah="${it.surah}">${esc(t('hf_listen'))}</button>
          <button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="hf-undo" data-surah="${it.surah}" data-ayah="${it.ayah}">${esc(t('hf_undo'))}</button>
          <button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="hf-remove" data-surah="${it.surah}" data-ayah="${it.ayah}">${esc(t('hf_remove'))}</button>
        </div>
      </article>`;
    }).join('')}</div>`
    : `<p class="muted hf-empty">${esc(t('hf_emptyMemorized'))}</p>`;

  const surahHtml = surahProg.length
    ? `<div class="hf-surah-list">${surahProg.map((p) => {
      const pct = p.total ? Math.min(100, Math.round((p.memorized / p.total) * 100)) : 0;
      return `<div class="hf-surah-row">
        <div class="hf-surah-meta">
          <button type="button" class="rd-link-btn" data-rd="open" data-surah="${p.surah}"><strong>${num(lang, p.surah)}. ${esc(p.tr)}</strong></button>
          <span class="muted">${esc(t('hf_surahRatio').replace('{m}', num(lang, p.memorized)).replace('{t}', num(lang, p.total)))}</span>
        </div>
        <div class="hf-bar" role="progressbar" aria-valuenow="${p.memorized}" aria-valuemin="0" aria-valuemax="${p.total}"><i style="width:${pct}%"></i></div>
        ${p.allMarked ? `<p class="hf-all-marked">${esc(t('hf_allMarked'))}</p>` : ''}
      </div>`;
    }).join('')}</div>`
    : `<p class="muted hf-empty">${esc(t('hf_emptySurahs'))}</p>`;

  const emptyAll = learning.length === 0 && memorized.length === 0;
  const howCard = `<details class="hf-how-card" id="hf-how-details"${isHfHowOpen() ? ' open' : ''}>
    <summary>${esc(t('hf_howTitle'))}</summary>
    <ol class="hf-how-steps">
      <li>${esc(t('hf_how1'))}</li>
      <li>${esc(t('hf_how2'))}</li>
      <li>${esc(t('hf_how3'))}</li>
    </ol>
  </details>`;

  const emptyCta = emptyAll
    ? `<div class="hf-empty-cta">
        <p class="muted">${esc(t('hf_emptyLearning'))}</p>
        <button type="button" class="rd-btn rd-btn-primary" data-rd="tab" data-tab="surahs">${esc(t('hf_chooseSurah'))}</button>
      </div>`
    : '';

  return `<div class="hf-panel" id="hf-panel">
    <div class="hf-header">
      <div>
        <h2>${esc(t('hf_title'))}</h2>
        <p class="muted">${esc(t('hf_intro'))}</p>
      </div>
      <button type="button" class="rd-btn rd-btn-sm${data.testMode ? ' rd-btn-primary' : ' rd-btn-ghost'}" data-rd="hf-test-toggle" aria-pressed="${data.testMode}">${esc(t('hf_testMyself'))}: ${esc(t(data.testMode ? 'hf_on' : 'hf_off'))}</button>
    </div>
    ${howCard}
    <div class="hf-stats">
      <div class="hf-stat"><b>${num(lang, c.learning)}</b><span>${esc(t('hf_statLearning'))}</span></div>
      <div class="hf-stat"><b>${num(lang, c.due)}</b><span>${esc(t('hf_statDue'))}</span></div>
      <div class="hf-stat"><b>${num(lang, c.memorized)}</b><span>${esc(t('hf_statMemorized'))}</span></div>
    </div>
    ${undoBar}
    ${emptyCta}
    <section class="hf-section"><h3>${esc(t('hf_learningHeading'))} (${num(lang, c.learning)})</h3>${learnHtml}</section>
    <section class="hf-section"><h3>${esc(t('hf_dueHeading'))} (${num(lang, c.due)})</h3>${dueHtml}</section>
    <section class="hf-section"><h3>${esc(t('hf_memorizedHeading'))} (${num(lang, c.memorized)})</h3>${memHtml}</section>
    <section class="hf-section"><h3>${esc(t('hf_bySurahHeading'))}</h3>${surahHtml}</section>
    ${hifzConfirmSheetHtml(ctx)}
  </div>`;
}

function homeHtml(ctx) {
  const { t, lang } = ctx;
  const isBn = lang === 'bn';
  const last = getLastRead();
  const lastMeta = last ? surah(last.surah) : null;
  const completedCount = getCompletedSurahs().length;
  const pct = getSurahProgressPct();

  const continueCard = lastMeta
    ? `<div class="rd-continue">
        <div class="rd-continue-copy">
          <span class="rd-eyebrow">${isBn ? '★ শেষ পড়া থেকে চালিয়ে যান' : '★ Continue Reading (Last Read)'}</span>
          <h2>${num(lang, lastMeta.n)}. ${esc(lastMeta.tr)} <span class="qr-ar" lang="ar" dir="rtl">${lastMeta.ar}</span></h2>
          <p class="muted">${isBn ? `আয়াত ${num(lang, last.ayah)} · মোট সম্পন্ন ${num(lang, completedCount)} / ১১৪ সূরা (${num(lang, pct)}%)` : `Ayah ${num(lang, last.ayah)} · ${num(lang, completedCount)} / 114 Surahs finished (${num(lang, pct)}%)`}</p>
          <div class="rd-prog-bar" aria-hidden="true"><i style="width:${pct}%"></i></div>
        </div>
        <div class="rd-continue-acts">
          <button type="button" class="rd-btn rd-btn-primary" data-rd="jump" data-surah="${last.surah}" data-ayah="${last.ayah}">${isBn ? 'আবার শুরু করুন' : 'Resume'} →</button>
        </div>
      </div>`
    : `<div class="rd-continue rd-continue-start">
        <div class="rd-continue-copy">
          <span class="rd-eyebrow">${isBn ? 'আল-কুরআনুল কারীম' : 'Al-Qur’an Al-Kareem'}</span>
          <h2>${isBn ? 'বাংলা উচ্চারণ, অনুবাদ ও তাফসীরসহ পড়ুন' : 'Read with Bangla Pronunciation, Translation & Tafsir'}</h2>
          <p class="muted">${isBn ? 'পড়ার সময় যেকোনো আয়াতে ★ শেষ পড়া নির্বাচন করুন — আপনার অবস্থান সংরক্ষিত থাকবে।' : 'Use "Set Last Read" on any Ayah while reading to bookmark your exact place for next time.'}</p>
        </div>
        <div class="rd-continue-acts">
          <button type="button" class="rd-btn rd-btn-primary" data-rd="open" data-surah="1">${isBn ? 'আল-ফাতিহা পড়ুন' : 'Start Al-Fatihah'} →</button>
        </div>
      </div>`;

  const tabs = [
    ['surahs', isBn ? 'সূরাসমূহ' : 'Surahs'],
    ['juz', isBn ? 'পারা (৩০)' : 'Juz (30)'],
    ['bookmarks', `${isBn ? 'বুকমার্ক' : 'Bookmarks'} (${num(lang, getBookmarks().length)})`],
    ['history', isBn ? 'ইতিহাস' : 'History'],
    ['offline', `${isBn ? 'অফলাইন' : 'Offline'} (${num(lang, reader.cachedSurahs.size)})`],
    ['memorize', isBn ? 'মুখস্থ' : 'Memorize'],
  ];

  let panelHtml = '';
  if (reader.homeTab === 'surahs') {
    panelHtml = `<div class="rd-filter-bar">
      <input id="rd-q" type="search" value="${esc(reader.query)}" placeholder="${esc(t('searchHint'))}" aria-label="${esc(t('searchHint'))}">
      <div class="rd-chip-row" role="group" aria-label="Revelation filter">
        ${[['all', isBn ? 'সব' : 'All'], ['Makki', isBn ? 'মাক্কী' : 'Makki'], ['Madani', isBn ? 'মাদানী' : 'Madani']]
          .map(([val, label]) => `<button type="button" class="rd-chip${reader.revFilter === val ? ' is-on' : ''}" data-rd="rev" data-val="${val}">${label}</button>`)
          .join('')}
      </div>
    </div>
    <div id="rd-list">${surahRowsHtml(ctx)}</div>`;
  } else if (reader.homeTab === 'juz') {
    panelHtml = juzGridHtml(ctx);
  } else if (reader.homeTab === 'bookmarks') {
    panelHtml = bookmarksTabHtml(ctx);
  } else if (reader.homeTab === 'history') {
    panelHtml = historyTabHtml(ctx);
  } else if (reader.homeTab === 'offline') {
    panelHtml = offlineTabHtml(ctx);
  } else if (reader.homeTab === 'memorize') {
    panelHtml = memorizeTabHtml(ctx);
  }

  return `<section class="rd-home" id="rd-wrap">
    <div class="rd-subtabs rd-quran-tabs" role="tablist" aria-label="Quran sections">
      ${tabs.map(([id, label]) => `<button type="button" role="tab" aria-selected="${reader.homeTab === id}" class="rd-tab${reader.homeTab === id ? ' is-on' : ''}" data-rd="tab" data-tab="${id}">${label}</button>`).join('')}
    </div>
    ${continueCard}
    <div class="rd-panel">${panelHtml}</div>
    <p class="rd-source-note muted">${isBn ? 'আরবি: উসমানী মুসহাফ · বাংলা অনুবাদ: মুহিউদ্দীন খান · তাফসীর: কুরআন.কম (বাংলা ও ইংরেজি) · শব্দার্থ: কুরআন.কম / UmmahAPI' : 'Arabic: Uthmani script · Bangla translation: Muhiuddin Khan · Tafsir: Bangla & English (Quran.com v4) · Word-by-word: Quran.com / UmmahAPI'}</p>
  </section>`;
}

/* ---------------- Word Meaning Sheet ---------------- */
function wordPopoverHtml(isBn) {
  const sw = reader.selectedWord;
  if (!sw) return '';
  return `<div class="rd-wbw-sheet" role="dialog" aria-label="${isBn ? 'শব্দার্থ' : 'Word meaning'}">
    <div class="rd-wbw-sheet-inner">
      <div class="rd-wbw-ar" lang="ar" dir="rtl">${esc(sw.arabic)}</div>
      <div class="rd-wbw-info">
        ${sw.translit ? `<div class="rd-wbw-tr">${esc(sw.translit)}</div>` : ''}
        <div class="rd-wbw-mn">${esc(sw.meaning || (isBn ? 'অর্থ পাওয়া যায়নি' : 'Meaning unavailable'))}</div>
        <small class="muted">${sw.source === 'en' ? 'English · UmmahAPI' : (isBn ? 'বাংলা · কুরআন.কম' : 'Bangla · Quran.com')}</small>
      </div>
      <button type="button" class="rd-icon-btn" data-rd="close-word" aria-label="${isBn ? 'বন্ধ করুন' : 'Close'}">✕</button>
    </div>
  </div>`;
}

/* ---------------- Tafsir Drawer (Bangla + English ONLY) ---------------- */
function tafsirDrawerHtml(isBn) {
  const tf = reader.tafsirOpen;
  if (!tf) return '';
  const meta = surah(tf.surah);
  const bnOpts = TAFSIR_OPTIONS.filter((o) => o.lang === 'bn');
  const enOpts = TAFSIR_OPTIONS.filter((o) => o.lang === 'en');
  let bodyHtml = '';
  if (tf.status === 'loading') {
    bodyHtml = `<div class="rd-loading"><span class="rd-spinner" aria-hidden="true"></span>${isBn ? 'তাফসীর লোড হচ্ছে...' : 'Loading Tafsir...'}</div>`;
  } else if (tf.status === 'error') {
    bodyHtml = `<div class="rd-empty-box"><p>${esc(tf.error || (isBn ? 'এই আয়াতের তাফসীর এই মুহূর্তে পাওয়া যায়নি।' : 'Tafsir is unavailable for this Ayah right now.'))}</p><button type="button" class="rd-btn rd-btn-sm" data-rd="tafsir-retry">${isBn ? 'আবার চেষ্টা করুন' : 'Retry'}</button></div>`;
  } else if (tf.data?.text) {
    const src = tf.data.source;
    bodyHtml = `<div class="rd-tafsir-meta">
      <strong>${esc(isBn ? src.name : src.nameEn)}</strong>
      <small class="muted">${esc(src.author)} · ${src.lang === 'bn' ? (isBn ? 'বাংলা' : 'Bangla') : 'English'}${tf.data.cached ? (isBn ? ' · অফলাইন সংরক্ষিত' : ' · Saved offline') : ''}</small>
    </div>
    <div class="rd-tafsir-body" dir="ltr" lang="${src.lang === 'bn' ? 'bn' : 'en'}">${formatTafsirParagraphs(tf.data.text)}</div>`;
  }

  return `<div class="rd-drawer-backdrop" data-rd="close-tafsir">
    <aside class="rd-drawer" role="dialog" aria-modal="true" aria-label="Tafsir">
      <header class="rd-drawer-head">
        <div>
          <span class="rd-eyebrow">${isBn ? 'তাফসীর (বাংলা ও ইংরেজি)' : 'Tafsir (Bangla & English)'}</span>
          <h3>${esc(meta?.tr || '')} · ${isBn ? 'আয়াত' : 'Ayah'} ${num(isBn ? 'bn' : 'en', tf.ayah)}</h3>
        </div>
        <button type="button" class="rd-icon-btn" data-rd="close-tafsir" aria-label="${isBn ? 'বন্ধ করুন' : 'Close'}">✕</button>
      </header>
      <div class="rd-tafsir-tabs" role="tablist">
        <span class="rd-tf-group">${isBn ? 'বাংলা:' : 'Bangla:'}</span>
        ${bnOpts.map((s) => `<button type="button" role="tab" aria-selected="${tf.key === s.key}" class="rd-chip${tf.key === s.key ? ' is-on' : ''}" data-rd="tafsir-src" data-key="${s.key}">${esc(isBn ? s.name.replace('তাফসীর ', '') : s.nameEn.replace(' (Bangla)', ''))}</button>`).join('')}
        <span class="rd-tf-group">${isBn ? 'ইংরেজি:' : 'English:'}</span>
        ${enOpts.map((s) => `<button type="button" role="tab" aria-selected="${tf.key === s.key}" class="rd-chip${tf.key === s.key ? ' is-on' : ''}" data-rd="tafsir-src" data-key="${s.key}">${esc(s.name)}</button>`).join('')}
      </div>
      <div class="rd-drawer-body">${bodyHtml}</div>
    </aside>
  </div>`;
}

/* ---------------- Waqf Signs Collapsible Guide ---------------- */
function waqfGuideHtml(isBn) {
  if (!reader.waqfGuideOpen) return '';
  return `<div class="rd-waqf-guide" role="region" aria-label="${isBn ? 'রুমূযে আওকাফ নির্দেশিকা' : 'Waqf and stopping marks guide'}">
    <div class="rd-wg-head">
      <strong>${isBn ? 'রুমূযে আওকাফ (থামা ও মিলিয়ে পড়ার চিহ্ন)' : 'Quranic Waqf & Wasl Signs (Pause & Continue Guide)'}</strong>
      <button type="button" class="rd-icon-btn" data-rd="toggle-waqf-guide" aria-label="${isBn ? 'বন্ধ করুন' : 'Close'}">✕</button>
    </div>
    <p class="muted rd-wg-sub">${isBn ? 'যেসব আয়াতে "لا" (থামবেন না) বা "صلے" (মিলিয়ে পড়া উত্তম) চিহ্ন আছে সেগুলো রঙিনভাবে চিহ্নিত করা হয়। একটানা পড়ার জন্য উপরের "একটানা পাঠ" মোড চালু করুন।' : 'Ayahs containing stopping or connecting marks are highlighted in color inside the Arabic text. Switch to "Continuous Flow" mode when reading connected Ayahs seamlessly.'}</p>
    <ul class="rd-wg-list">
      ${WAQF_GUIDE.map((w) => `<li><span class="wq-chip ${w.cls}" lang="ar" dir="rtl">${esc(w.sym)}</span><span>${esc(isBn ? w.bn : w.en)}</span></li>`).join('')}
    </ul>
  </div>`;
}

/* ---------------- Reader Settings Drawer (clean, no clipping!) ---------------- */
function settingsDrawerHtml(isBn) {
  if (!reader.settingsOpen) return '';
  const toggles = [
    ['showArabic', isBn ? 'আরবি' : 'Arabic'],
    ['showBnTranslit', isBn ? 'বাংলা উচ্চারণ' : 'Bangla Pronunciation'],
    ['showBangla', isBn ? 'বাংলা অনুবাদ' : 'Bangla Translation'],
    ['showEnglish', isBn ? 'ইংরেজি অনুবাদ' : 'English Translation'],
    ['showEnTranslit', isBn ? 'ইংরেজি উচ্চারণ' : 'English Translit.'],
    ['showWords', isBn ? 'শব্দার্থ (WBW)' : 'Word Meaning'],
    ['showWaqf', isBn ? 'ওয়াকফ চিহ্ন হাইলাইট' : 'Highlight Waqf Signs'],
  ];
  return `<section class="rd-settings-drawer" aria-label="${isBn ? 'পাঠকের সেটিংস' : 'Reader settings'}">
    <div class="rd-sd-head">
      <strong>${isBn ? 'পাঠক সেটিংস' : 'Reader Settings'}</strong>
      <button type="button" class="rd-icon-btn" data-rd="toggle-settings" aria-label="${isBn ? 'বন্ধ করুন' : 'Close'}">✕</button>
    </div>

    <div class="rd-set-group">
      <span class="rd-set-label">${isBn ? 'যা দেখাবে' : 'Text Layers'}</span>
      <div class="rd-set-chips">
        ${toggles.map(([k, lbl]) => `<button type="button" class="rd-chip${reader[k] ? ' is-on' : ''}" data-rd="pref" data-key="${k}" aria-pressed="${!!reader[k]}">${lbl}</button>`).join('')}
      </div>
    </div>

    <div class="rd-set-grid">
      <div class="rd-set-cell">
        <span class="rd-set-label">${isBn ? 'পড়ার ধরন' : 'Reading Flow'}</span>
        <div class="rd-set-seg">
          <button type="button" class="rd-seg${reader.readingFlow === 'ayah' ? ' is-on' : ''}" data-rd="set-flow" data-val="ayah">${isBn ? 'আয়াত অনুযায়ী' : 'Ayah by Ayah'}</button>
          <button type="button" class="rd-seg${reader.readingFlow === 'continuous' ? ' is-on' : ''}" data-rd="set-flow" data-val="continuous">${isBn ? 'একটানা পাঠ' : 'Continuous'}</button>
        </div>
      </div>

      <div class="rd-set-cell">
        <span class="rd-set-label">${isBn ? 'শব্দার্থের ভাষা' : 'Word Meaning Language'}</span>
        <div class="rd-set-seg">
          <button type="button" class="rd-seg${reader.wbwSource === 'bn' ? ' is-on' : ''}" data-rd="wbw-src" data-val="bn">${isBn ? 'বাংলা' : 'Bangla'}</button>
          <button type="button" class="rd-seg${reader.wbwSource === 'en' ? ' is-on' : ''}" data-rd="wbw-src" data-val="en">English</button>
        </div>
      </div>

      <div class="rd-set-cell">
        <span class="rd-set-label">${isBn ? 'রিডিং থিম' : 'Reading Theme'}</span>
        <div class="rd-set-seg">
          <button type="button" class="rd-seg${reader.readerTheme === 'auto' ? ' is-on' : ''}" data-rd="rtheme" data-val="auto">${isBn ? 'অটো' : 'Auto'}</button>
          <button type="button" class="rd-seg${reader.readerTheme === 'light' ? ' is-on' : ''}" data-rd="rtheme" data-val="light">${isBn ? 'হালকা' : 'Light'}</button>
          <button type="button" class="rd-seg${reader.readerTheme === 'dark' ? ' is-on' : ''}" data-rd="rtheme" data-val="dark">${isBn ? 'গাঢ়' : 'Dark'}</button>
        </div>
      </div>

      <div class="rd-set-cell">
        <span class="rd-set-label">${isBn ? 'লাইনের দূরত্ব' : 'Line Spacing'}</span>
        <div class="rd-set-seg">
          <button type="button" class="rd-seg${reader.lineSpacing === 'normal' ? ' is-on' : ''}" data-rd="spacing" data-val="normal">${isBn ? 'স্বাভাবিক' : 'Normal'}</button>
          <button type="button" class="rd-seg${reader.lineSpacing === 'relaxed' ? ' is-on' : ''}" data-rd="spacing" data-val="relaxed">${isBn ? 'আরামদায়ক' : 'Relaxed'}</button>
          <button type="button" class="rd-seg${reader.lineSpacing === 'spacious' ? ' is-on' : ''}" data-rd="spacing" data-val="spacious">${isBn ? 'প্রশস্ত' : 'Spacious'}</button>
        </div>
      </div>
    </div>

    <div class="rd-set-sizes">
      <div class="rd-size-box">
        <span class="rd-set-label">${isBn ? 'আরবি ফন্ট সাইজ' : 'Arabic Font Size'}</span>
        <div class="rd-stepper">
          <button type="button" class="rd-step-btn" data-rd="step" data-key="arStep" data-d="-1" aria-label="Decrease Arabic font size">−</button>
          <span class="rd-step-val">${reader.arStep + 1} / 5</span>
          <button type="button" class="rd-step-btn" data-rd="step" data-key="arStep" data-d="1" aria-label="Increase Arabic font size">+</button>
        </div>
      </div>
      <div class="rd-size-box">
        <span class="rd-set-label">${isBn ? 'উচ্চারণ ও অনুবাদ সাইজ' : 'Translation Font Size'}</span>
        <div class="rd-stepper">
          <button type="button" class="rd-step-btn" data-rd="step" data-key="bnStep" data-d="-1" aria-label="Decrease translation font size">−</button>
          <span class="rd-step-val">${reader.bnStep + 1} / 4</span>
          <button type="button" class="rd-step-btn" data-rd="step" data-key="bnStep" data-d="1" aria-label="Increase translation font size">+</button>
        </div>
      </div>
    </div>
  </section>`;
}

/* ---------------- Surah Reader ---------------- */
function surahReaderHtml(ctx) {
  const { t, lang } = ctx;
  const isBn = lang === 'bn';
  const meta = surah(reader.surah);
  if (!meta) return '';
  const last = getLastRead();
  const isCompleted = getCompletedSurahs().includes(meta.n);
  const isSavedOffline = reader.cachedSurahs.has(meta.n);
  const isSaving = reader.downloadingSurah === meta.n;
  const prev = meta.n > 1 ? surah(meta.n - 1) : null;
  const next = meta.n < 114 ? surah(meta.n + 1) : null;
  const lh = LINE_HEIGHTS[reader.lineSpacing] || LINE_HEIGHTS.relaxed;

  const topBar = `<div class="rd-toolbar">
    <div class="rd-tb-row">
      <button type="button" class="rd-btn rd-btn-ghost rd-btn-sm" data-rd="back">‹ ${isBn ? 'সকল সূরা' : 'All Surahs'}</button>
      <div class="rd-tb-center">
        <b>${num(lang, meta.n)}. ${esc(meta.tr)}</b>
        <small class="muted">${esc(meta.en)} · ${num(lang, meta.ayahs)} ${isBn ? 'আয়াত' : 'ayahs'}</small>
      </div>
      <div class="rd-tb-nav">
        <button type="button" class="rd-icon-btn" data-rd="open" data-surah="${prev?.n || ''}"${prev ? '' : ' disabled'} title="${prev ? esc(prev.tr) : ''}" aria-label="${isBn ? 'আগের সূরা' : 'Previous Surah'}">‹</button>
        <button type="button" class="rd-icon-btn" data-rd="open" data-surah="${next?.n || ''}"${next ? '' : ' disabled'} title="${next ? esc(next.tr) : ''}" aria-label="${isBn ? 'পরের সূরা' : 'Next Surah'}">›</button>
      </div>
    </div>

    <div class="rd-tb-row rd-tb-controls">
      <div class="rd-jump-wrap">
        <select id="rd-surah-sel" aria-label="${isBn ? 'সূরা পরিবর্তন করুন' : 'Switch Surah'}">
          ${SURAHS.map((s) => `<option value="${s.n}"${s.n === meta.n ? ' selected' : ''}>${num(lang, s.n)}. ${esc(s.tr)}</option>`).join('')}
        </select>
        <input id="rd-ayah-jump" type="number" min="1" max="${meta.ayahs}" placeholder="${isBn ? 'আয়াত' : 'Ayah'}" aria-label="${isBn ? 'আয়াতে যান' : 'Jump to Ayah'}">
      </div>
      <div class="hf-range-row" role="group" aria-label="${esc(t('hf_addRangeLabel'))}">
        <input id="hf-range-from" type="number" min="1" max="${meta.ayahs}" value="${esc(hfRangeFrom)}" placeholder="${esc(t('hf_from'))}" aria-label="${esc(t('hf_from'))}">
        <span class="muted" aria-hidden="true">–</span>
        <input id="hf-range-to" type="number" min="1" max="${meta.ayahs}" value="${esc(hfRangeTo)}" placeholder="${esc(t('hf_to'))}" aria-label="${esc(t('hf_to'))}">
        <button type="button" class="rd-pill-btn" data-rd="hf-add-range" data-surah="${meta.n}">${esc(t('hf_addRange'))}</button>
      </div>
      <div class="rd-quick-toggles">
        <button type="button" class="rd-pill-btn${reader.readingFlow === 'continuous' ? ' is-on' : ''}" data-rd="toggle-flow" title="${isBn ? 'একটানা পাঠ ও আয়াত-ভিত্তিক পাঠ পরিবর্তন করুন' : 'Switch between Ayah-by-Ayah and Continuous reading'}">
          ${reader.readingFlow === 'continuous' ? (isBn ? 'একটানা পাঠ ✓' : 'Continuous ✓') : (isBn ? 'একটানা পাঠ' : 'Continuous')}
        </button>
        <button type="button" class="rd-pill-btn${reader.showWords ? ' is-on' : ''}" data-rd="toggle-wbw" title="${isBn ? 'শব্দে শব্দে অর্থ চালু/বন্ধ করুন' : 'Toggle Word-by-Word meaning'}">
          ${isBn ? 'শব্দার্থ' : 'Word Meaning'}
        </button>
        <button type="button" class="rd-pill-btn${isSavedOffline ? ' is-saved' : ''}" data-rd="dl-surah" data-surah="${meta.n}"${isSaving ? ' disabled' : ''}>
          ${isSaving ? '…' : isSavedOffline ? (isBn ? '✓ অফলাইন' : '✓ Offline') : (isBn ? '↓ সেভ' : '↓ Offline')}
        </button>
        <button type="button" class="rd-pill-btn${reader.settingsOpen ? ' is-on' : ''}" data-rd="toggle-settings">
          ⚙ ${isBn ? 'সেটিংস' : 'Settings'}
        </button>
        <button type="button" class="rd-pill-btn${isCompleted ? ' is-done' : ''}" data-rd="toggle-done">
          ${isCompleted ? (isBn ? '✓ সম্পন্ন' : '✓ Completed') : (isBn ? 'সূরা শেষ' : 'Finish Surah')}
        </button>
      </div>
    </div>
  </div>`;

  const directionBar = `<div class="rd-direction-bar">
    <span>${isBn
      ? '💡 দিকনির্দেশনা: যেকোনো আয়াতে <b>"শেষ পড়া"</b> বোতামে চাপলে আপনার অবস্থান সংরক্ষিত থাকবে। <b>"لا"</b> বা <b>"صلے"</b> চিহ্নিত আয়াতে থামবেন না।'
      : '💡 Guide: Tap <b>"Set Last Read"</b> on any Ayah to save your exact place. Watch colored <b>Waqf marks</b> (like لا / صلے) where Ayahs connect.'}</span>
    <button type="button" class="rd-link-btn" data-rd="toggle-waqf-guide">${reader.waqfGuideOpen ? (isBn ? 'চিহ্ন নির্দেশিকা লুকান' : 'Hide Waqf Guide') : (isBn ? 'ওয়াকফ চিহ্ন দেখুন' : 'Waqf Guide')}</button>
  </div>`;

  const banner = `<header class="rd-surah-head">
    <div class="rd-surah-ar" lang="ar" dir="rtl">${meta.ar}</div>
    <h1>${num(lang, meta.n)}. ${esc(meta.tr)}</h1>
    <p class="muted">${esc(meta.en)} · ${num(lang, meta.ayahs)} ${isBn ? 'আয়াত' : 'ayahs'} · ${isBn ? (meta.type === 'Makki' ? 'মাক্কী' : 'মাদানী') : meta.type}${isSavedOffline ? (isBn ? ' · অফলাইনে সংরক্ষিত' : ' · Saved offline') : ''}</p>
    ${meta.n !== 9 && meta.n !== 1 ? `<div class="rd-bismillah" lang="ar" dir="rtl">بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ</div>` : ''}
  </header>`;

  let body = '';
  if (reader.status === 'loading') {
    body = `<div class="rd-loading"><span class="rd-spinner" aria-hidden="true"></span>${isBn ? 'সূরা লোড হচ্ছে...' : 'Loading Surah...'}</div>`;
  } else if (reader.status === 'error') {
    body = `<div class="rd-empty-box"><h3>${isBn ? 'সূরা লোড করা যায়নি' : 'Could not load Surah'}</h3><p class="muted">${esc(reader.error)}</p><button type="button" class="rd-btn rd-btn-primary" data-rd="retry">${isBn ? 'আবার চেষ্টা করুন' : 'Retry'}</button></div>`;
  } else if (reader.status === 'ok' && Array.isArray(reader.verses)) {
    const wbwMap = new Map();
    if (Array.isArray(reader.wbw)) {
      for (const w of reader.wbw) wbwMap.set(w.ayah, w.words);
    }

    if (reader.readingFlow === 'continuous') {
      // Continuous connected reading flow (clean Arabic RTL — no inline Bangla transliteration)
      const inlineVerses = reader.verses.map((v) => {
        const isLastHere = last && last.surah === v.surah && last.ayah === v.ayah;
        const bm = isBookmarked(v.surah, v.ayah);
        const arHtml = formatArabicWithWaqf(v.arabic, reader.showWaqf, isBn);
        const isFocused = reader.focusAyah === v.ayah;
        return `<span class="rd-flow-v${isLastHere ? ' is-last' : ''}${bm ? ' is-bm' : ''}${isFocused ? ' is-focus' : ''}" id="ayah-${v.ayah}" data-rd="focus-ayah" data-ayah="${v.ayah}" role="button" tabindex="0" aria-expanded="${isFocused}">
          <span class="rd-flow-ar" lang="ar" dir="rtl">${arHtml}</span>
          <span class="rd-ayah-ornament${isLastHere ? ' is-last' : ''}" aria-label="${isBn ? 'আয়াত' : 'Ayah'} ${v.ayah}">﴿${toArNum(v.ayah)}﴾</span>
        </span>`;
      }).join(' ');

      const activeV = reader.focusAyah ? reader.verses.find((v) => v.ayah === reader.focusAyah) : null;
      let inspectorHtml = '';
      if (activeV) {
        const activeIsLast = last && last.surah === activeV.surah && last.ayah === activeV.ayah;
        const activeBm = isBookmarked(activeV.surah, activeV.ayah);
        const activeBnTr = getBanglaTransliteration(activeV.surah, activeV.ayah, activeV.arabic, wbwMap.get(activeV.ayah) || null);
        const activeEn = reader.englishMap?.get(activeV.ayah);
        inspectorHtml = `<aside class="rd-flow-inspector" role="dialog" aria-label="${isBn ? 'নির্বাচিত আয়াতের বিস্তারিত' : 'Selected Ayah details'}">
          <div class="rd-fi-head">
            <span class="rd-ayah-badge">${num(lang, activeV.surah)}:${num(lang, activeV.ayah)}</span>
            <div class="rd-ayah-acts">
              <button type="button" class="rd-act-btn" data-rd="tafsir" data-ayah="${activeV.ayah}">${isBn ? 'তাফসীর' : 'Tafsir'}</button>
              <button type="button" class="rd-act-btn" data-rd="copy" data-ayah="${activeV.ayah}">${isBn ? 'কপি' : 'Copy'}</button>
              <button type="button" class="rd-act-btn${activeIsLast ? ' is-last-on' : ''}" data-rd="set-last" data-ayah="${activeV.ayah}">${activeIsLast ? (isBn ? '★ শেষ পড়া' : '★ Last Read') : (isBn ? 'শেষ পড়া রাখুন' : 'Set Last Read')}</button>
              <button type="button" class="rd-act-btn hf-toggle-btn${hfState.items[ayahKey(activeV.surah, activeV.ayah)] ? ' is-on' : ''}" data-rd="hf-toggle" data-ayah="${activeV.ayah}" aria-pressed="${!!hfState.items[ayahKey(activeV.surah, activeV.ayah)]}" aria-label="${esc(t('hf_toggleLabel'))}">${esc(t(hfState.items[ayahKey(activeV.surah, activeV.ayah)] ? 'hf_addedShort' : 'hf_addShort'))}</button>
              <button type="button" class="rd-act-btn rd-act-star${activeBm ? ' is-bm' : ''}" data-rd="bm" data-ayah="${activeV.ayah}" aria-pressed="${activeBm}" aria-label="${isBn ? 'বুকমার্ক' : 'Bookmark'}">${activeBm ? '★' : '☆'}</button>
              <button type="button" class="rd-icon-btn rd-fi-close" data-rd="close-focus-ayah" aria-label="${isBn ? 'বন্ধ করুন' : 'Close'}">✕</button>
            </div>
          </div>
          ${activeBnTr.text ? `<p class="rd-bn-tr" lang="bn"><span class="rd-tr-tag">${isBn ? 'উচ্চারণ' : 'BN Pron.'}</span> ${esc(activeBnTr.text)}</p>` : ''}
          <p class="rd-bn" lang="bn">${esc(activeV.bangla)}</p>
          ${reader.showEnglish && activeEn ? `<p class="rd-en" lang="en">${esc(activeEn)}</p>` : ''}
        </aside>`;
      }

      body = `<div class="rd-flow-wrap${activeV ? ' has-sheet' : ''}">
        <p class="muted rd-fi-hint">${isBn ? 'উচ্চারণ, অনুবাদ বা তাফসীর দেখতে যেকোনো আয়াতে ট্যাপ করুন। বন্ধ করতে একই আয়াতে আবার ট্যাপ করুন।' : 'Tap any Ayah for pronunciation, translation, Tafsir, or memorize controls. Tap again to close.'}</p>
        <div class="rd-flow-canvas" lang="ar" dir="rtl">${inlineVerses}</div>
        ${inspectorHtml}
      </div>`;
    } else {
      // Enhanced Ayah-by-Ayah mode
      body = `<div class="rd-ayahs">` + reader.verses.map((v) => {
        const isLastHere = last && last.surah === v.surah && last.ayah === v.ayah;
        const bm = isBookmarked(v.surah, v.ayah);
        const arWords = wbwMap.get(v.ayah) || [];
        const enText = reader.englishMap?.get(v.ayah) || '';
        const bnTr = reader.showBnTranslit ? getBanglaTransliteration(v.surah, v.ayah, v.arabic, arWords.length ? arWords : null) : null;
        const enTr = reader.showEnTranslit ? arWords.map((w) => w[1]).filter(Boolean).join(' ') : '';
        const waqfCue = reader.showWaqf ? detectWaqfNote(v.arabic) : null;

        let arabicHtml = '';
        if (reader.showArabic) {
          if (reader.showWords) {
            if (reader.wbwSource === 'en') {
              const enKey = `${v.surah}:${v.ayah}`;
              const enData = reader.enWbwCache.get(enKey);
              if (enData?.words?.length) {
                arabicHtml = `<div class="rd-wbw-grid" lang="ar" dir="rtl">` +
                  enData.words.map((w, idx) => {
                    const sel = reader.selectedWord && reader.selectedWord.ayah === v.ayah && reader.selectedWord.index === idx;
                    return `<button type="button" class="rd-w-card${sel ? ' is-sel' : ''}" data-rd="word" data-ayah="${v.ayah}" data-idx="${idx}" data-src="en">
                      <span class="rd-w-ar">${esc(w.arabic)}</span>
                      <span class="rd-w-mn" dir="ltr" lang="en">${esc(w.english)}</span>
                    </button>`;
                  }).join('') +
                  `</div>`;
              } else {
                arabicHtml = `<div class="rd-arabic" lang="ar" dir="rtl">${formatArabicWithWaqf(v.arabic, reader.showWaqf, isBn)}</div>
                  <button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="load-en-wbw" data-ayah="${v.ayah}">${reader.enWbwLoading === enKey ? (isBn ? 'লোড হচ্ছে...' : 'Loading...') : (isBn ? 'ইংরেজি শব্দার্থ লোড করুন' : 'Load English Word Meaning')}</button>`;
              }
            } else if (arWords.length) {
              arabicHtml = `<div class="rd-wbw-grid" lang="ar" dir="rtl">` +
                arWords.map((w, idx) => {
                  const sel = reader.selectedWord && reader.selectedWord.ayah === v.ayah && reader.selectedWord.index === idx;
                  return `<button type="button" class="rd-w-card${sel ? ' is-sel' : ''}" data-rd="word" data-ayah="${v.ayah}" data-idx="${idx}" data-src="bn">
                    <span class="rd-w-ar">${esc(w[0])}</span>
                    <span class="rd-w-mn" dir="ltr" lang="bn">${esc(w[2] || w[1] || '')}</span>
                  </button>`;
                }).join('') +
                `</div>`;
            } else {
              arabicHtml = `<div class="rd-arabic" lang="ar" dir="rtl">${formatArabicWithWaqf(v.arabic, reader.showWaqf, isBn)}</div>
                <p class="muted rd-wbw-note">${reader.wbwStatus === 'loading' ? (isBn ? 'শব্দার্থ লোড হচ্ছে...' : 'Loading word meaning...') : (isBn ? 'শব্দার্থ এই মুহূর্তে অফলাইনে অনুপলব্ধ।' : 'Word meaning requires internet once per Surah.')}</p>`;
            }
          } else {
            arabicHtml = `<div class="rd-arabic" lang="ar" dir="rtl">${formatArabicWithWaqf(v.arabic, reader.showWaqf, isBn)} <span class="rd-ayah-ornament" aria-hidden="true">﴿${toArNum(v.ayah)}﴾</span></div>`;
          }
        }

        return `<article class="rd-ayah${isLastHere ? ' is-last' : ''}${bm ? ' is-bm' : ''}" id="ayah-${v.ayah}" data-ayah="${v.ayah}">
          <div class="rd-ayah-top">
            <div class="rd-ayah-id-group">
              <span class="rd-ayah-badge${isLastHere ? ' is-last' : ''}">${num(lang, v.surah)}:${num(lang, v.ayah)}</span>
              ${isLastHere ? `<span class="rd-last-pill">★ ${isBn ? 'শেষ পড়া' : 'Last Read'}</span>` : ''}
              ${waqfCue ? `<span class="rd-waqf-cue ${waqfCue.cls}">${esc(isBn ? waqfCue.bn.split('—')[0].trim() : waqfCue.en.split('—')[0].trim())}</span>` : ''}
            </div>
            <div class="rd-ayah-acts">
              <button type="button" class="rd-act-btn" data-rd="tafsir" data-ayah="${v.ayah}">${isBn ? 'তাফসীর' : 'Tafsir'}</button>
              <button type="button" class="rd-act-btn" data-rd="copy" data-ayah="${v.ayah}">${isBn ? 'কপি' : 'Copy'}</button>
              <button type="button" class="rd-act-btn" data-rd="share" data-ayah="${v.ayah}">${isBn ? 'শেয়ার' : 'Share'}</button>
              <button type="button" class="rd-act-btn${isLastHere ? ' is-last-on' : ''}" data-rd="set-last" data-ayah="${v.ayah}" title="${isBn ? 'এই আয়াতকে শেষ পড়া হিসেবে সংরক্ষণ করুন' : 'Mark this Ayah as your Last Read position'}">${isLastHere ? (isBn ? '★ শেষ পড়া' : '★ Last Read') : (isBn ? 'শেষ পড়া রাখুন' : 'Set Last Read')}</button>
              <button type="button" class="rd-act-btn hf-toggle-btn${hfState.items[ayahKey(v.surah, v.ayah)] ? ' is-on' : ''}" data-rd="hf-toggle" data-ayah="${v.ayah}" aria-pressed="${!!hfState.items[ayahKey(v.surah, v.ayah)]}" aria-label="${esc(t('hf_toggleLabel'))}">${esc(t(hfState.items[ayahKey(v.surah, v.ayah)] ? 'hf_addedShort' : 'hf_addShort'))}</button>
              <button type="button" class="rd-act-btn rd-act-star${bm ? ' is-bm' : ''}" data-rd="bm" data-ayah="${v.ayah}" aria-pressed="${bm}" aria-label="${isBn ? 'বুকমার্ক' : 'Bookmark'}">${bm ? '★' : '☆'}</button>
            </div>
          </div>
          ${arabicHtml}
          ${reader.showBnTranslit && bnTr?.text ? `<p class="rd-bn-tr" lang="bn"><span class="rd-tr-tag">${isBn ? 'উচ্চারণ' : 'BN Pron.'}</span> ${esc(bnTr.text)}</p>` : ''}
          ${reader.showEnTranslit && enTr ? `<p class="rd-tr" lang="en">${esc(enTr)}</p>` : ''}
          ${reader.showBangla ? `<p class="rd-bn" lang="bn">${esc(v.bangla)}</p>` : ''}
          ${reader.showEnglish ? (enText ? `<p class="rd-en" lang="en">${esc(enText)}</p>` : (reader.englishStatus === 'loading' ? `<p class="muted rd-en-note">${isBn ? 'ইংরেজি অনুবাদ লোড হচ্ছে...' : 'Loading English translation...'}</p>` : '')) : ''}
        </article>`;
      }).join('') + `</div>`;
    }
  }

  const footerNav = `<div class="rd-foot-nav">
    ${prev ? `<button type="button" class="rd-btn rd-btn-ghost" data-rd="open" data-surah="${prev.n}">‹ ${num(lang, prev.n)}. ${esc(prev.tr)}</button>` : '<span></span>'}
    <button type="button" class="rd-btn${isCompleted ? ' rd-btn-done' : ' rd-btn-primary'}" data-rd="toggle-done">${isCompleted ? (isBn ? '✓ সূরা সম্পন্ন হয়েছে' : '✓ Surah Completed') : (isBn ? 'সূরা শেষ চিহ্নিত করুন' : 'Mark Surah Finished')}</button>
    ${next ? `<button type="button" class="rd-btn rd-btn-ghost" data-rd="open" data-surah="${next.n}">${num(lang, next.n)}. ${esc(next.tr)} ›</button>` : '<span></span>'}
  </div>`;

  const asBarHtml = (() => {
    if (!afterSalahCtx) return '';
    const { prayer, itemId } = afterSalahCtx;
    const pName = t(prayer);
    if (itemId === 'ayat_al_kursi') {
      return `<section class="as-quran-bar" aria-label="${esc(t('as_ayatKursiBarTitle').replace('{prayer}', pName))}">
        <div class="as-qb-head">
          <b>${esc(t('as_ayatKursiBarTitle').replace('{prayer}', pName))}</b>
          <span class="muted">${num(lang, 2)}:${num(lang, 255)}</span>
        </div>
        <div class="as-qb-acts">
          <button type="button" class="as-btn as-btn-primary as-btn-sm" data-rd="as-complete-kursi">${esc(t('as_markRecitedReturn'))}</button>
          <a class="as-btn as-btn-ghost as-btn-sm" href="#salah/after/${prayer}" data-rd="as-back">‹ ${esc(t('as_backToAfterSalah'))}</a>
        </div>
      </section>`;
    }
    if (itemId === 'three_quls') {
      const ds = getCachedAmalDataset();
      const asState = loadAfterSalah();
      const qst = threeQulsStatus(asState.prayers[prayer].activeCycle.threeQuls, prayer, ds);
      const curIdx = THREE_QULS_ORDER.findIndex((x) => x.surah === meta.n);
      const activeIdx = curIdx >= 0 ? curIdx : qst.currentIndex;
      const curStep = qst.steps[activeIdx];
      const names = isBn
        ? { ikhlas: 'আল-ইখলাস', nas: 'আন-নাস', falaq: 'আল-ফালাক' }
        : { ikhlas: 'Al-Ikhlas', nas: 'An-Nas', falaq: 'Al-Falaq' };
      const stepsHtml = qst.steps.map((st, idx) => `<button type="button" class="as-qb-step${idx === activeIdx ? ' is-active' : ''}${st.done ? ' is-done' : ''}" data-rd="as-qul-nav" data-idx="${idx}">${num(lang, idx + 1)}. ${esc(names[st.id])} (${num(lang, st.count)}/${num(lang, st.target)})${st.done ? ' ✓' : ''}</button>`).join('');
      return `<section class="as-quran-bar" aria-label="${esc(t('as_qulBarTitle').replace('{prayer}', pName))}">
        <div class="as-qb-head">
          <b>${esc(t('as_qulBarTitle').replace('{prayer}', pName))}</b>
          <span class="muted">${esc(t('as_qulRule').replace('{n}', num(lang, qst.target)))}</span>
        </div>
        <div class="as-qb-steps" role="group" aria-label="${esc(t('as_qulOrderLabel'))}">${stepsHtml}</div>
        <div class="as-qb-acts">
          ${qst.allMet
            ? `<button type="button" class="as-btn as-btn-primary as-btn-sm" data-rd="as-qul-finish">${esc(t('as_completeThreeQuls'))}</button>`
            : `<button type="button" class="as-btn as-btn-primary as-btn-sm" data-rd="as-qul-inc" data-key="${curStep.id}"${curStep.done ? ' disabled' : ''}>${curStep.done ? `✓ ${esc(t('as_qulDoneCount'))}` : `${esc(t('as_qulRecitedPlus'))} (${num(lang, curStep.count)}/${num(lang, curStep.target)})`}</button>`}
          ${curStep.count > 0 ? `<button type="button" class="as-btn as-btn-ghost as-btn-sm" data-rd="as-qul-dec" data-key="${curStep.id}">−${num(lang, 1)}</button>` : ''}
          ${activeIdx > 0 ? `<button type="button" class="as-btn as-btn-ghost as-btn-sm" data-rd="as-qul-nav" data-idx="${activeIdx - 1}">‹ ${esc(t('as_prevSurah'))}</button>` : ''}
          ${activeIdx < 2 ? `<button type="button" class="as-btn as-btn-ghost as-btn-sm" data-rd="as-qul-nav" data-idx="${activeIdx + 1}">${esc(t('as_nextSurah'))} ›</button>` : ''}
          ${qst.allMet ? '' : `<button type="button" class="as-already-link" data-rd="as-qul-already">${esc(t('as_alreadyRecited'))}</button>`}
          <a class="as-btn as-btn-ghost as-btn-sm" href="#salah/after/${prayer}" data-rd="as-back">‹ ${esc(t('as_backToAfterSalah'))}</a>
        </div>
      </section>`;
    }
    return '';
  })();

  return `<section class="rd-reader rd-theme-${reader.readerTheme}" id="rd-wrap" style="--rd-ar-sz:${STEPS.ar[reader.arStep]};--rd-bn-sz:${STEPS.bn[reader.bnStep]};--rd-ar-lh:${lh.ar};--rd-bn-lh:${lh.bn}">
    ${asBarHtml}
    ${topBar}
    ${directionBar}
    ${waqfGuideHtml(isBn)}
    ${settingsDrawerHtml(isBn)}
    ${banner}
    ${body}
    ${footerNav}
    ${wordPopoverHtml(isBn)}
    ${tafsirDrawerHtml(isBn)}
  </section>`;
}

/* ---------------- Actions ---------------- */
async function openSurah(n, targetAyah = null, pushHist = true) {
  n = Math.max(1, Math.min(114, Number(n) || 1));
  reader.ctrl?.abort();
  reader.wbwCtrl?.abort();
  obs?.disconnect();

  reader.surah = n;
  reader.status = 'loading';
  reader.verses = null;
  reader.englishMap = null;
  reader.englishStatus = 'idle';
  reader.wbw = null;
  reader.wbwStatus = 'idle';
  reader.selectedWord = null;
  closeTafsirDrawer(false);
  reader.focusAyah = null;
  reader.error = '';
  reader.targetAyah = targetAyah;
  if (pushHist) pushReaderHistory({ mode: 'surah', surah: n, ayah: targetAyah || 1 });
  repaint();
  toTop();

  const ctrl = new AbortController();
  reader.ctrl = ctrl;

  try {
    const verses = await loadSurah(n, ctrl.signal);
    if (reader.ctrl !== ctrl) return;
    reader.verses = verses;
    reader.status = 'ok';
    reader.cachedSurahs.add(n);
    setLastRead(n, targetAyah || 1);
    repaint();
    requestAnimationFrame(() => {
      if (targetAyah) scrollToAyah(targetAyah);
      watchReadingScroll(n);
    });
    // Load word-by-word in background (enhances BOTH word meaning and Bangla pronunciation)
    ensureWbw(n);
    if (reader.showEnglish) ensureEnglish(n);
  } catch (err) {
    if (ctrl.signal.aborted) return;
    reader.status = 'error';
    reader.error = err?.message?.includes('network')
      ? (lastCtx?.lang === 'bn' ? 'ইন্টারনেট সংযোগ পরীক্ষা করুন। একবার সংরক্ষিত হলে অফলাইনে পড়া যাবে।' : 'Please check your connection. Once downloaded, Surahs open completely offline.')
      : String(err?.message || 'Unable to load Surah.');
    repaint();
  }
}

async function ensureEnglish(n) {
  if (reader.englishMap || reader.englishStatus === 'loading') return;
  reader.englishStatus = 'loading';
  const res = await getQuranSurahExtras(n, { edition: 'en.sahih' });
  if (reader.surah !== n) return;
  if (res.ok && Array.isArray(res.data?.ayahs)) {
    const map = new Map();
    for (const a of res.data.ayahs) {
      if (Number.isInteger(a.numberInSurah) && typeof a.text === 'string') {
        map.set(a.numberInSurah, a.text);
      }
    }
    reader.englishMap = map;
    reader.englishStatus = 'ok';
  } else {
    reader.englishStatus = 'error';
  }
  repaint();
}

async function ensureWbw(n) {
  if (reader.wbw || reader.wbwStatus === 'loading') return;
  reader.wbwStatus = 'loading';
  const ctrl = new AbortController();
  reader.wbwCtrl = ctrl;
  const data = await loadSurahWords(n, ctrl.signal);
  if (reader.wbwCtrl !== ctrl || reader.surah !== n) return;
  reader.wbw = data;
  reader.wbwStatus = data ? 'ok' : 'error';
  repaint();
}

async function openTafsir(surahNum, ayahNum, key) {
  if (!reader.tafsirOpen && typeof document !== 'undefined') {
    tafsirPrevFocus = document.activeElement;
  }
  const chosenKey = key || reader.tafsirKey || 'bn_ibn_kathir';
  reader.tafsirKey = chosenKey;
  setReaderPref('tafsirKey', chosenKey);
  reader.tafsirOpen = { surah: surahNum, ayah: ayahNum, key: chosenKey, status: 'loading', data: null, error: '' };
  syncBodyScrollLock();
  repaint();
  requestAnimationFrame(() => {
    const closeBtn = document.querySelector('.rd-drawer .rd-drawer-head [data-rd="close-tafsir"]');
    closeBtn?.focus?.();
  });
  const res = await loadTafsir(chosenKey, surahNum, ayahNum);
  if (!reader.tafsirOpen || reader.tafsirOpen.surah !== surahNum || reader.tafsirOpen.ayah !== ayahNum || reader.tafsirOpen.key !== chosenKey) return;
  if (res.ok) {
    reader.tafsirOpen.status = 'ok';
    reader.tafsirOpen.data = res;
  } else {
    reader.tafsirOpen.status = 'error';
    reader.tafsirOpen.error = res.offline
      ? (lastCtx?.lang === 'bn' ? 'অফলাইনে এই তাফসীর পাওয়া যায়নি।' : 'Offline: this Tafsir is not cached yet.')
      : (lastCtx?.lang === 'bn' ? 'এই তাফসীরটি এখন লোড করা যায়নি। অন্য তাফসীর নির্বাচন করে চেষ্টা করুন।' : 'Could not load this Tafsir right now. Try selecting another edition.');
  }
  repaint();
}

async function downloadSurahOffline(n) {
  reader.downloadingSurah = n;
  reader.downloadError = '';
  repaint();
  try {
    await loadSurah(n);
    reader.cachedSurahs.add(n);
    // Cache word-by-word silently if online so Bangla pronunciation is also rich offline
    loadSurahWords(n).catch(() => {});
    const isBn = lastCtx?.lang === 'bn';
    toast(isBn ? `সূরা ${n} অফলাইনে সংরক্ষিত হয়েছে` : `Surah ${n} saved offline`);
  } catch {
    reader.downloadError = lastCtx?.lang === 'bn'
      ? `সূরা ${n} সংরক্ষণ করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন।`
      : `Failed to save Surah ${n}. Check your connection.`;
  } finally {
    reader.downloadingSurah = null;
    repaint();
  }
}

async function downloadEssentialPack() {
  if (reader.batchDownloading) return;
  const picks = [1, 18, 36, 55, 67, 112, 113, 114];
  reader.batchDownloading = true;
  reader.downloadError = '';
  let okCount = 0;
  for (let i = 0; i < picks.length; i++) {
    const n = picks[i];
    reader.batchProgress = `${i + 1}/${picks.length}...`;
    repaint();
    try {
      await loadSurah(n);
      reader.cachedSurahs.add(n);
      okCount++;
    } catch { /* continue */ }
  }
  reader.batchDownloading = false;
  reader.batchProgress = '';
  const isBn = lastCtx?.lang === 'bn';
  toast(isBn ? `${okCount} টি সূরা অফলাইনে সংরক্ষিত হয়েছে` : `Saved ${okCount} Surahs offline`);
  repaint();
}


async function downloadAllSurahs() {
  if (reader.batchDownloading) return;
  const isBn = lastCtx?.lang === 'bn';
  const remaining = SURAHS.map((s) => s.n).filter((n) => !reader.cachedSurahs.has(n));
  if (!remaining.length) {
    toast(isBn ? 'সকল ১১৪টি সূরা ইতিমধ্যেই সংরক্ষিত আছে।' : 'All 114 Surahs are already saved offline.');
    return;
  }
  const msg = isBn
    ? `বাকি ${remaining.length}টি সূরার আরবি ও বাংলা পাঠ অফলাইনে সংরক্ষণ করা হবে (আনুমানিক মোট ~৪.৫ MB)। প্রতিটি সূরা যাচাই করে একে একে সংরক্ষণ করা হবে। চালিয়ে যেতে চান?`
    : `Save ${remaining.length} remaining Surah(s) of Arabic & Bangla text for offline reading (approx. ~4.5 MB total for all 114). Each Surah is validated before saving. Continue?`;
  if (typeof confirm === 'function' && !confirm(msg)) return;
  const ctrl = new AbortController();
  reader.batchAbort = ctrl;
  reader.batchDownloading = true;
  reader.downloadError = '';
  let okCount = 0;
  let failedCount = 0;
  let quotaHit = false;
  for (let i = 0; i < remaining.length; i++) {
    if (ctrl.signal.aborted) break;
    const n = remaining[i];
    reader.batchProgress = `${reader.cachedSurahs.size}/114 (${i + 1}/${remaining.length})`;
    repaint();
    try {
      await saveSurahStrict(n, ctrl.signal);
      reader.cachedSurahs.add(n);
      okCount++;
    } catch (err) {
      if (ctrl.signal.aborted) break;
      if (err?.name === 'QuotaExceededError' || /quota/i.test(err?.message || '')) {
        quotaHit = true;
        reader.downloadError = isBn
          ? 'স্টোরেজ পূর্ণ হওয়ায় ডাউনলোড থামানো হয়েছে। আগের সংরক্ষিত সূরাগুলো অক্ষত আছে।'
          : 'Storage is full, so downloading stopped. Previously saved Surahs are safe.';
        break;
      }
      failedCount++;
    }
    // Gentle delay between requests so the CDN is not overwhelmed
    if (i < remaining.length - 1 && !ctrl.signal.aborted) {
      await new Promise((r) => setTimeout(r, 150));
    }
  }
  const aborted = ctrl.signal.aborted;
  reader.batchDownloading = false;
  reader.batchAbort = null;
  reader.batchProgress = '';
  if (quotaHit) {
    toast(reader.downloadError);
  } else if (aborted) {
    toast(isBn ? `বাতিল করা হয়েছে। ${okCount}টি নতুন সূরা সংরক্ষিত হয়েছে (${reader.cachedSurahs.size}/১১৪)।` : `Cancelled. Saved ${okCount} new Surah(s) (${reader.cachedSurahs.size}/114).`);
  } else if (failedCount > 0) {
    reader.downloadError = isBn
      ? `${failedCount}টি সূরা লোড বা যাচাই করা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।`
      : `${failedCount} Surah(s) could not be downloaded or validated. Check your connection and retry.`;
    toast(isBn ? `${okCount}টি সংরক্ষিত হয়েছে, ${failedCount}টি ব্যর্থ।` : `Saved ${okCount}, ${failedCount} failed.`);
  } else {
    toast(isBn ? `সকল ১১৪টি সূরা অফলাইনে সংরক্ষিত হয়েছে!` : `All 114 Surahs saved offline!`);
  }
  repaint();
}

/* ---------------- Public API ---------------- */
export function readBody(ctx) {
  lastCtx = ctx;
  syncBodyScrollLock();
  if (reader.surah) {
    queueMicrotask(syncSheetClearance);
    return surahReaderHtml(ctx);
  }
  return homeHtml(ctx);
}

export function readClick(e) {
  const target = e.target.closest('[data-rd]');
  if (!target) return;
  const act = target.dataset.rd;
  const isBn = lastCtx?.lang === 'bn';

  if (act === 'tab') {
    reader.homeTab = target.dataset.tab;
    if (reader.homeTab === 'memorize') refreshHifz();
    else if (typeof location !== 'undefined' && location.hash === '#quran/memorize' && typeof history !== 'undefined') {
      try { history.replaceState(null, '', '#quran'); } catch { /* ignore */ }
    }
    repaint();
    return;
  }
  if (act === 'rev') {
    reader.revFilter = target.dataset.val;
    repaint();
    return;
  }
  if (act === 'open') {
    const n = Number(target.dataset.surah);
    if (n) openSurah(n, null, true);
    return;
  }
  if (act === 'jump') {
    const s = Number(target.dataset.surah);
    const a = Number(target.dataset.ayah) || 1;
    if (s) openSurah(s, a, true);
    return;
  }
  if (act === 'back') {
    reader.ctrl?.abort();
    reader.wbwCtrl?.abort();
    obs?.disconnect();
    afterSalahCtx = null;
    reader.surah = null;
    reader.settingsOpen = false;
    reader.waqfGuideOpen = false;
    closeTafsirDrawer(false);
    reader.selectedWord = null;
    reader.focusAyah = null;
    pushReaderHistory({ mode: 'home' });
    repaint();
    toTop();
    return;
  }
  if (act === 'retry') {
    if (reader.surah) openSurah(reader.surah, reader.targetAyah, false);
    return;
  }
  if (act === 'focus-ayah') {
    const ay = Number(target.dataset.ayah);
    if (ay) {
      reader.focusAyah = reader.focusAyah === ay ? null : ay;
      repaint();
      requestAnimationFrame(() => {
        syncSheetClearance();
        if (reader.focusAyah) {
          const el = document.getElementById(`ayah-${ay}`);
          el?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
        }
      });
    }
    return;
  }
  if (act === 'close-focus-ayah') {
    reader.focusAyah = null;
    repaint();
    requestAnimationFrame(syncSheetClearance);
    return;
  }
  if (act === 'toggle-settings') {
    reader.settingsOpen = !reader.settingsOpen;
    repaint();
    return;
  }
  if (act === 'toggle-waqf-guide') {
    reader.waqfGuideOpen = !reader.waqfGuideOpen;
    repaint();
    return;
  }
  if (act === 'toggle-flow') {
    reader.readingFlow = reader.readingFlow === 'continuous' ? 'ayah' : 'continuous';
    setReaderPref('readingFlow', reader.readingFlow);
    repaint();
    if (reader.readingFlow === 'ayah' && reader.surah) requestAnimationFrame(() => watchReadingScroll(reader.surah));
    return;
  }
  if (act === 'set-flow') {
    reader.readingFlow = target.dataset.val === 'continuous' ? 'continuous' : 'ayah';
    setReaderPref('readingFlow', reader.readingFlow);
    repaint();
    return;
  }
  if (act === 'toggle-wbw') {
    reader.showWords = !reader.showWords;
    setReaderPref('showWords', reader.showWords);
    if (reader.showWords && reader.surah) ensureWbw(reader.surah);
    repaint();
    return;
  }
  if (act === 'wbw-src') {
    reader.wbwSource = target.dataset.val === 'en' ? 'en' : 'bn';
    setReaderPref('wbwSource', reader.wbwSource);
    reader.selectedWord = null;
    repaint();
    return;
  }
  if (act === 'load-en-wbw') {
    const ay = Number(target.dataset.ayah);
    if (!reader.surah || !ay) return;
    const key = `${reader.surah}:${ay}`;
    reader.enWbwLoading = key;
    repaint();
    loadAyahWordsEn(reader.surah, ay).then((res) => {
      reader.enWbwLoading = null;
      if (res) reader.enWbwCache.set(key, res);
      else toast(isBn ? 'ইংরেজি শব্দার্থ লোড করা যায়নি' : 'Could not load English word meaning');
      repaint();
    });
    return;
  }
  if (act === 'word') {
    const ay = Number(target.dataset.ayah);
    const idx = Number(target.dataset.idx);
    const src = target.dataset.src;
    if (src === 'en') {
      const w = reader.enWbwCache.get(`${reader.surah}:${ay}`)?.words?.[idx];
      if (w) reader.selectedWord = { ayah: ay, index: idx, arabic: w.arabic, translit: w.translit, meaning: w.english, source: 'en' };
    } else {
      const row = reader.wbw?.find((r) => r.ayah === ay)?.words?.[idx];
      if (row) reader.selectedWord = { ayah: ay, index: idx, arabic: row[0], translit: row[1], meaning: row[2], source: 'bn' };
    }
    repaint();
    return;
  }
  if (act === 'close-word') {
    reader.selectedWord = null;
    repaint();
    return;
  }
  if (act === 'pref') {
    const k = target.dataset.key;
    reader[k] = !reader[k];
    setReaderPref(k, reader[k]);
    if (k === 'showEnglish' && reader[k] && reader.surah) ensureEnglish(reader.surah);
    if ((k === 'showWords' || k === 'showBnTranslit' || k === 'showEnTranslit') && reader[k] && reader.surah) ensureWbw(reader.surah);
    repaint();
    return;
  }
  if (act === 'rtheme') {
    reader.readerTheme = target.dataset.val;
    setReaderPref('readerTheme', reader.readerTheme);
    repaint();
    return;
  }
  if (act === 'spacing') {
    reader.lineSpacing = target.dataset.val;
    setReaderPref('lineSpacing', reader.lineSpacing);
    repaint();
    return;
  }
  if (act === 'step') {
    const k = target.dataset.key;
    const d = Number(target.dataset.d);
    const max = k === 'arStep' ? 4 : 3;
    reader[k] = Math.max(0, Math.min(max, reader[k] + d));
    setReaderPref(k, reader[k]);
    repaint();
    return;
  }
  if (act === 'toggle-done') {
    if (!reader.surah) return;
    const res = toggleSurahCompleted(reader.surah);
    toast(res.completed ? (isBn ? 'সূরা সম্পন্ন হিসেবে চিহ্নিত হয়েছে' : 'Surah marked as completed') : (isBn ? 'সম্পন্ন তালিকা থেকে সরানো হয়েছে' : 'Removed from completed'));
    repaint();
    return;
  }
  if (act === 'bm') {
    const ay = Number(target.dataset.ayah);
    if (!reader.surah || !ay) return;
    const res = toggleBookmark(reader.surah, ay);
    toast(res.added ? (isBn ? 'বুকমার্কে সংরক্ষিত হয়েছে' : 'Bookmark saved') : (isBn ? 'বুকমার্ক সরানো হয়েছে' : 'Bookmark removed'));
    repaint();
    return;
  }
  if (act === 'bm-remove') {
    toggleBookmark(Number(target.dataset.surah), Number(target.dataset.ayah));
    repaint();
    return;
  }
  if (act === 'clear-history') {
    clearHistory();
    repaint();
    return;
  }
  if (act === 'set-last') {
    const ay = Number(target.dataset.ayah);
    if (reader.surah && ay) {
      setLastRead(reader.surah, ay);
      toast(isBn ? `শেষ পড়া সংরক্ষিত: আয়াত ${ay}` : `Last Read saved: Ayah ${ay}`);
      repaint();
    }
    return;
  }
  if (act === 'copy' || act === 'share') {
    const ay = Number(target.dataset.ayah);
    const v = reader.verses?.find((x) => x.ayah === ay);
    const meta = surah(reader.surah);
    if (!v || !meta) return;
    const en = reader.englishMap?.get(ay);
    const text = `${v.arabic}\n${v.bangla}${en ? `\n${en}` : ''}\n— ${meta.tr} (${v.surah}:${v.ayah})`;
    if (act === 'share' && navigator.share) {
      navigator.share({ title: `${meta.tr} ${v.surah}:${v.ayah}`, text }).catch(() => {});
    } else {
      navigator.clipboard?.writeText(text).then(
        () => toast(isBn ? 'কপি করা হয়েছে' : 'Copied to clipboard'),
        () => toast(isBn ? 'কপি করা যায়নি' : 'Could not copy')
      );
    }
    return;
  }
  if (act === 'tafsir') {
    const ay = Number(target.dataset.ayah);
    if (reader.surah && ay) openTafsir(reader.surah, ay, reader.tafsirKey);
    return;
  }
  if (act === 'tafsir-src') {
    if (reader.tafsirOpen) openTafsir(reader.tafsirOpen.surah, reader.tafsirOpen.ayah, target.dataset.key);
    return;
  }
  if (act === 'tafsir-retry') {
    if (reader.tafsirOpen) openTafsir(reader.tafsirOpen.surah, reader.tafsirOpen.ayah, reader.tafsirOpen.key);
    return;
  }
  if (act === 'close-tafsir') {
    if (target.classList.contains('rd-drawer-backdrop') && e.target !== target) return;
    closeTafsirDrawer(true);
    repaint();
    return;
  }
  if (act === 'dl-surah') {
    const n = Number(target.dataset.surah);
    if (n) downloadSurahOffline(n);
    return;
  }
  if (act === 'dl-essential') {
    downloadEssentialPack();
    return;
  }
  if (act === 'dl-all') {
    downloadAllSurahs();
    return;
  }
  if (act === 'dl-cancel') {
    if (reader.batchAbort) reader.batchAbort.abort();
    return;
  }
  const T = (k) => lastCtx?.t ? lastCtx.t(k) : k;
  const lang = lastCtx?.lang || 'en';
  if (act === 'hf-toggle') {
    const ay = Number(target.dataset.ayah);
    if (!reader.surah || !ay) return;
    refreshHifz();
    const k = ayahKey(reader.surah, ay);
    if (hfState.items[k]) {
      if (!confirm(T('hf_confirmRemove'))) return;
      const res = hifzRemove(hfState, reader.surah, ay);
      commitHifz(res.data);
      toast(T('hf_removedToast'));
    } else {
      const res = hifzAdd(hfState, reader.surah, ay, localIso());
      if (res.added) {
        commitHifz(res.data);
        toast(T('hf_addedToast'));
      }
    }
    repaint();
    return;
  }
  if (act === 'hf-add-range') {
    const sNum = Number(target.dataset.surah) || reader.surah;
    const fromEl = document.getElementById('hf-range-from');
    const toEl = document.getElementById('hf-range-to');
    const from = Number(fromEl?.value || hfRangeFrom);
    const to = Number(toEl?.value || hfRangeTo);
    const meta = surah(sNum);
    if (!meta || !Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > meta.ayahs) {
      toast(T('hf_rangeInvalid'));
      return;
    }
    const span = to - from + 1;
    if (span > MAX_RANGE) {
      toast(T('hf_rangeTooLarge').replace('{max}', num(lang, MAX_RANGE)));
      return;
    }
    const msg = T('hf_rangeConfirm').replace('{count}', num(lang, span)).replace('{from}', num(lang, from)).replace('{to}', num(lang, to)).replace('{surah}', meta.tr);
    if (!confirm(msg)) return;
    refreshHifz();
    const res = hifzAddRange(hfState, sNum, from, to, localIso());
    if (res.error) {
      toast(T(res.error === 'range_too_large' ? 'hf_rangeTooLarge' : 'hf_rangeInvalid').replace('{max}', num(lang, MAX_RANGE)));
      return;
    }
    commitHifz(res.data);
    hfRangeFrom = '';
    hfRangeTo = '';
    toast(T('hf_rangeAdded').replace('{added}', num(lang, res.added)).replace('{skipped}', num(lang, res.skipped)));
    repaint();
    return;
  }
  if (act === 'hf-test-toggle') {
    refreshHifz();
    hfRevealed = new Set();
    commitHifz(hifzSetTestMode(hfState, !hfState.testMode));
    repaint();
    return;
  }
  if (act === 'hf-reveal') {
    const k = target.dataset.key;
    if (k) { hfRevealed.add(k); repaint(); }
    return;
  }
  if (act === 'hf-hide') {
    const k = target.dataset.key;
    if (k) { hfRevealed.delete(k); repaint(); }
    return;
  }
  if (act === 'hf-show-more') {
    hfDueLimit += DUE_PAGE_SIZE;
    repaint();
    return;
  }
  if (act === 'hf-confirm-open') {
    const sNum = Number(target.dataset.surah);
    const ay = Number(target.dataset.ayah);
    if (sNum && ay) { hfConfirmTarget = { surah: sNum, ayah: ay }; repaint(); }
    return;
  }
  if (act === 'hf-confirm-cancel') {
    if (target.classList.contains('hf-sheet-backdrop') && e.target !== target) return;
    hfConfirmTarget = null;
    repaint();
    return;
  }
  if (act === 'hf-confirm-yes') {
    const sNum = Number(target.dataset.surah);
    const ay = Number(target.dataset.ayah);
    hfConfirmTarget = null;
    if (sNum && ay) {
      refreshHifz();
      const res = hifzConfirm(hfState, sNum, ay, localIso());
      if (res.ok) {
        commitHifz(res.data);
        setHfUndoBanner(sNum, ay, T('hf_confirmedToast'));
        toast(T('hf_confirmedToast'));
      }
    }
    repaint();
    return;
  }
  if (act === 'hf-undo') {
    const sNum = Number(target.dataset.surah);
    const ay = Number(target.dataset.ayah);
    if (sNum && ay) {
      refreshHifz();
      const res = hifzUndo(hfState, sNum, ay);
      if (res.ok) {
        commitHifz(res.data);
        hfUndoBanner = null;
        toast(T('hf_undoneToast'));
      }
    }
    repaint();
    return;
  }
  if (act === 'hf-review') {
    const sNum = Number(target.dataset.surah);
    const ay = Number(target.dataset.ayah);
    const recalled = target.dataset.recalled === '1';
    if (sNum && ay) {
      refreshHifz();
      const res = hifzReview(hfState, sNum, ay, recalled, localIso());
      if (res.ok) {
        commitHifz(res.data);
        hfRevealed.delete(ayahKey(sNum, ay));
        toast(T(recalled ? 'hf_recalledToast' : 'hf_practiceToast'));
      }
    }
    repaint();
    return;
  }
  if (act === 'hf-snooze') {
    const sNum = Number(target.dataset.surah);
    const ay = Number(target.dataset.ayah);
    if (sNum && ay) {
      refreshHifz();
      const res = hifzSnooze(hfState, sNum, ay, 1, localIso());
      if (res.ok) {
        commitHifz(res.data);
        hfRevealed.delete(ayahKey(sNum, ay));
        toast(T('hf_snoozedToast'));
      }
    }
    repaint();
    return;
  }
  if (act === 'hf-dismiss') {
    const sNum = Number(target.dataset.surah);
    const ay = Number(target.dataset.ayah);
    if (sNum && ay) {
      refreshHifz();
      const res = hifzSkipRound(hfState, sNum, ay, localIso());
      if (res.ok) {
        commitHifz(res.data);
        hfRevealed.delete(ayahKey(sNum, ay));
        toast(T('hf_dismissedToast'));
      }
    }
    repaint();
    return;
  }
  if (act === 'hf-remove') {
    const sNum = Number(target.dataset.surah);
    const ay = Number(target.dataset.ayah);
    if (!sNum || !ay) return;
    if (!confirm(T('hf_confirmRemove'))) return;
    refreshHifz();
    const res = hifzRemove(hfState, sNum, ay);
    if (res.removed) {
      commitHifz(res.data);
      hfRevealed.delete(ayahKey(sNum, ay));
      toast(T('hf_removedToast'));
    }
    repaint();
    return;
  }
  if (act === 'hf-listen') {
    const sNum = Number(target.dataset.surah);
    if (sNum && onListenSurah) onListenSurah(sNum);
    return;
  }
  if (act === 'hf-save-offline') {
    const sNum = Number(target.dataset.surah);
    if (!sNum || hfSavingSurah) return;
    hfSavingSurah = sNum;
    repaint();
    saveSurahStrict(sNum).then((verses) => {
      reader.cachedSurahs.add(sNum);
      const map = new Map();
      for (const v of verses) map.set(v.ayah, v);
      hfTextCache.set(sNum, { status: 'cached', verses: map, en: readCachedEnglishMap(sNum) });
      toast(T('hf_savedOfflineToast'));
    }).catch(() => {
      toast(T('hf_saveOfflineFail'));
    }).finally(() => {
      hfSavingSurah = null;
      repaint();
    });
    return;
  }
  if (act === 'as-complete-kursi' && afterSalahCtx?.itemId === 'ayat_al_kursi') {
    const p = afterSalahCtx.prayer;
    const finish = (ds) => {
      const res = markItemComplete(loadAfterSalah(), p, 'ayat_al_kursi', ds);
      saveAfterSalah(res.state);
      if (res.cycleCompleted) {
        const c = res.state.prayers[p].completedCyclesCount;
        triggerCycleCelebration(p, c, res.undoSnapshot || null);
        toast(T('as_cycleDoneToast').replace('{prayer}', T(p)).replace('{count}', num(lang, c)));
      } else {
        toast(T('as_savedReturnToast'));
      }
      markAfterSalahReturn(p, 'ayat_al_kursi');
      afterSalahCtx = null;
      location.hash = `#salah/after/${p}`;
    };
    const cached = getCachedAmalDataset();
    if (cached) finish(cached);
    else loadAmalDataset().then(finish).catch(() => toast(T('fail')));
    return;
  }
  if (act === 'as-qul-nav' && afterSalahCtx?.itemId === 'three_quls') {
    const p = afterSalahCtx.prayer;
    const idx = Math.max(0, Math.min(2, Number(target.dataset.idx) || 0));
    const entry = THREE_QULS_ORDER[idx];
    const next = setThreeQulsIndex(loadAfterSalah(), p, idx);
    saveAfterSalah(next);
    afterSalahCtx = { ...afterSalahCtx, qidx: idx };
    openSurah(entry.surah, 1, false);
    if (typeof history !== 'undefined' && typeof history.replaceState === 'function') {
      try { history.replaceState(history.state, '', `#quran/read/${entry.surah}/1?as=${p}&item=three_quls&qidx=${idx}`); } catch { /* ignore */ }
    }
    return;
  }
  if (act === 'as-qul-inc' && afterSalahCtx?.itemId === 'three_quls') {
    const p = afterSalahCtx.prayer;
    const key = target.dataset.key;
    const ds = getCachedAmalDataset();
    const res = incrementThreeQul(loadAfterSalah(), p, key, ds);
    saveAfterSalah(res.state);
    repaint();
    return;
  }
  if (act === 'as-qul-dec' && afterSalahCtx?.itemId === 'three_quls') {
    const p = afterSalahCtx.prayer;
    const key = target.dataset.key;
    const next = decrementThreeQul(loadAfterSalah(), p, key);
    saveAfterSalah(next);
    repaint();
    return;
  }
  if (act === 'as-qul-finish' && afterSalahCtx?.itemId === 'three_quls') {
    const p = afterSalahCtx.prayer;
    const finish = (ds) => {
      const res = completeThreeQuls(loadAfterSalah(), p, ds);
      if (!res.ok) {
        toast(T('as_qulNotReady'));
        return;
      }
      saveAfterSalah(res.state);
      if (res.cycleCompleted) {
        const c = res.state.prayers[p].completedCyclesCount;
        triggerCycleCelebration(p, c, res.undoSnapshot || null);
        toast(T('as_cycleDoneToast').replace('{prayer}', T(p)).replace('{count}', num(lang, c)));
      } else {
        toast(T('as_savedReturnToast'));
      }
      markAfterSalahReturn(p, 'three_quls');
      afterSalahCtx = null;
      location.hash = `#salah/after/${p}`;
    };
    const cached = getCachedAmalDataset();
    if (cached) finish(cached);
    else loadAmalDataset().then(finish).catch(() => toast(T('fail')));
    return;
  }
  if (act === 'as-qul-already' && afterSalahCtx?.itemId === 'three_quls') {
    const p = afterSalahCtx.prayer;
    const msg = T('as_alreadyBody').replace('{item}', lang === 'bn' ? 'তিন কুল' : 'Three Quls');
    if (!confirm(msg)) return;
    const finish = (ds) => {
      const res = confirmAlreadyRecited(loadAfterSalah(), p, 'three_quls', ds);
      saveAfterSalah(res.state);
      if (res.cycleCompleted) {
        const c = res.state.prayers[p].completedCyclesCount;
        triggerCycleCelebration(p, c, res.undoSnapshot || null);
        toast(T('as_cycleDoneToast').replace('{prayer}', T(p)).replace('{count}', num(lang, c)));
      } else {
        toast(T('as_savedReturnToast'));
      }
      markAfterSalahReturn(p, 'three_quls');
      afterSalahCtx = null;
      location.hash = `#salah/after/${p}`;
    };
    const cached = getCachedAmalDataset();
    if (cached) finish(cached);
    else loadAmalDataset().then(finish).catch(() => toast(T('fail')));
    return;
  }
  if (act === 'as-back' && afterSalahCtx) {
    markAfterSalahReturn(afterSalahCtx.prayer, afterSalahCtx.itemId);
    afterSalahCtx = null;
    return;
  }
}

export function readInput(e) {
  const el = e.target;
  if (el.id === 'rd-q') {
    reader.query = el.value;
    const box = document.getElementById('rd-list');
    if (box && lastCtx) box.innerHTML = surahRowsHtml(lastCtx);
    return;
  }
  if (el.id === 'rd-surah-sel') {
    const n = Number(el.value);
    if (n && n !== reader.surah) openSurah(n, null, true);
    return;
  }
  if (el.id === 'rd-ayah-jump') {
    const ay = Number(el.value);
    if (ay >= 1) {
      reader.focusAyah = ay;
      scrollToAyah(ay);
    }
    return;
  }
  if (el.id === 'hf-range-from') {
    hfRangeFrom = el.value;
    return;
  }
  if (el.id === 'hf-range-to') {
    hfRangeTo = el.value;
    return;
  }
}
