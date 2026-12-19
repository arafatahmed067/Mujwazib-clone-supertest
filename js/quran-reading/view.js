/* ==========================================================================
   MUWAZIB 0.20.0 — Redesigned Quran Reading Experience
   - Clean Quran Home: Continue Reading, Surah browser, Juz (30), Mushaf (604),
     Bookmarks, History, On-Demand Offline manager
   - Distraction-free Reader: Light/Dark/Auto reading canvas, font size & line
     spacing, Arabic / Bangla (Muhiuddin Khan) / optional English / Translit /
     interactive Word-by-Word (tap any word!), separate Tafsir panel
   - Zero alteration to verified Arabic or Muhiuddin Khan Bangla datasets
   ========================================================================== */
import { SURAHS, surah } from '../quran/surahs.js';
import { searchSurahs } from '../quran/logic.js';
import { num } from '../modules/salah.js';
import { loadSurah } from './store.js';
import { JUZ_LIST } from './juz.js';
import { readKey, putKey } from '../services/quran-store.js';
import {
  getQuranPage,
  getQuranSurahExtras,
  getTafsir,
  TAFSIR_SOURCES,
} from '../services/ummah-api.js';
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

const STEPS = {
  ar: ['1.35rem', '1.65rem', '1.95rem', '2.3rem', '2.7rem'],
  bn: ['.92rem', '1.05rem', '1.2rem', '1.38rem'],
};
const LINE_HEIGHTS = {
  normal: { ar: '2.05', bn: '1.7' },
  relaxed: { ar: '2.35', bn: '1.95' },
  spacious: { ar: '2.7', bn: '2.2' },
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const typeKey = (s) => (s.type === 'Makki' ? 'meccan' : 'medinan');

const initPrefs = getReaderPrefs();

const reader = {
  homeTab: 'surahs',        // 'surahs' | 'juz' | 'bookmarks' | 'history' | 'offline'
  revFilter: 'all',         // 'all' | 'Makki' | 'Madani'
  viewMode: 'reader',       // 'reader' | 'mushaf'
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
  mushafPage: 1,
  mushafStatus: 'idle',
  mushafData: null,
  mushafError: '',
  settingsOpen: false,
  error: '',
  query: '',
  cachedSurahs: new Set(),
  downloadingSurah: null,
  downloadError: '',
  ctrl: null,
  wbwCtrl: null,
  targetAyah: null,
  ...initPrefs,
};

let onChange = () => {};
let lastCtx = null;
let obs = null;

export function initReading(cb) {
  onChange = cb;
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
    `<p class="muted">${isBn ? '৩০ পারার সূচি — যেকোনো পারায় ট্যাপ করে শুরু করুন অথবা মুসহাফ পৃষ্ঠা খুলুন।' : 'Standard 30 Juz index — open any Juz directly or jump to its Madani Mushaf page.'}</p>` +
    `<div class="rd-juz-grid">` +
    JUZ_LIST.map((j) => {
      const s = surah(j.surah);
      return `<article class="rd-juz-card">
        <div class="rd-juz-top">
          <span class="rd-juz-num">${isBn ? 'পারা' : 'Juz'} ${num(lang, j.n)}</span>
          <span class="qr-ar" lang="ar" dir="rtl">${j.ar}</span>
        </div>
        <h3>${esc(j.en)}</h3>
        <p class="muted">${esc(s?.tr || '')} ${num(lang, j.surah)}:${num(lang, j.ayah)} · ${isBn ? 'পৃষ্ঠা' : 'Page'} ${num(lang, j.page)}</p>
        <div class="rd-juz-acts">
          <button type="button" class="rd-btn rd-btn-sm" data-rd="jump" data-surah="${j.surah}" data-ayah="${j.ayah}">${isBn ? 'পড়ুন' : 'Read'}</button>
          <button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="mushaf-page" data-page="${j.page}">${isBn ? 'মুসহাফ' : 'Mushaf'}</button>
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
    return `<div class="rd-empty-box"><h3>${isBn ? 'কোনো বুকমার্ক নেই' : 'No bookmarks yet'}</h3><p class="muted">${isBn ? 'যেকোনো সূরা পড়ার সময় আয়াতের পাশে ★ বোতামে ট্যাপ করে সংরক্ষণ করুন।' : 'Tap the star icon beside any Ayah while reading to keep it here for quick return.'}</p></div>`;
  }
  return `<ul class="rd-bm-list">` +
    bms.map((b) => {
      const s = surah(b.surah);
      return `<li class="rd-bm-row">
        <button type="button" class="rd-bm-main" data-rd="jump" data-surah="${b.surah}" data-ayah="${b.ayah}">
          <b>${num(lang, b.surah)}. ${esc(s?.tr || '')} · ${isBn ? 'আয়াত' : 'Ayah'} ${num(lang, b.ayah)}</b>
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
    return `<div class="rd-empty-box"><h3>${isBn ? 'পড়ার কোনো ইতিহাস নেই' : 'No reading history yet'}</h3><p class="muted">${isBn ? 'আপনি যে সূরাগুলো খুলবেন তা এখানে দেখা যাবে।' : 'Surahs you open will appear here automatically so you can jump back easily.'}</p></div>`;
  }
  const fmt = new Intl.DateTimeFormat(isBn ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  return `<div class="rd-hist-head"><p class="muted">${isBn ? 'সাম্প্রতিক পড়া সূরাগুলো' : 'Recently visited Surahs'}</p><button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="clear-history">${isBn ? 'ইতিহাস মুছুন' : 'Clear history'}</button></div>` +
    `<ul class="rd-bm-list">` +
    hist.map((h) => {
      const s = surah(h.surah);
      const when = h.visitedAt ? fmt.format(new Date(h.visitedAt)) : '';
      return `<li class="rd-bm-row">
        <button type="button" class="rd-bm-main" data-rd="jump" data-surah="${h.surah}" data-ayah="${h.ayah}">
          <span><b>${num(lang, h.surah)}. ${esc(s?.tr || '')}</b><small class="muted"> · ${isBn ? 'আয়াত' : 'Ayah'} ${num(lang, h.ayah)}${when ? ` · ${esc(when)}` : ''}</small></span>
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
        <p class="muted">${isBn ? `${num(lang, cachedList.length)} / ১১৪ টি সূরা এই ডিভাইসে সংরক্ষিত আছে। বড় ডেটাসেট স্বয়ংক্রিয়ভাবে ডাউনলোড হয় না — প্রয়োজনমতো ডাউনলোড করুন।` : `${num(lang, cachedList.length)} / 114 Surahs saved on this device. Downloads happen on-demand to preserve storage.`}</p>
      </div>
    </div>
    ${reader.downloadError ? `<p class="qr-warn" role="alert">${esc(reader.downloadError)}</p>` : ''}
    <h4>${isBn ? 'জনপ্রিয় সূরা দ্রুত ডাউনলোড করুন' : 'Quick Download Essential Surahs'}</h4>
    <div class="rd-quick-dl">
      ${quickPicks.map((n) => {
        const s = surah(n);
        const done = reader.cachedSurahs.has(n);
        const busy = reader.downloadingSurah === n;
        return `<button type="button" class="rd-btn rd-btn-sm${done ? ' rd-btn-done' : ''}" data-rd="${done ? 'open' : 'dl-surah'}" data-surah="${n}"${busy ? ' disabled' : ''}>
          ${done ? '✓ ' : busy ? '… ' : '↓ '}${esc(s.tr)}
        </button>`;
      }).join('')}
    </div>
    <h4>${isBn ? 'সংরক্ষিত সূরা সমূহ' : 'Saved on Device'} (${num(lang, cachedList.length)})</h4>
    ${cachedList.length
      ? `<ul class="rd-bm-list">${cachedList.map((n) => {
          const s = surah(n);
          return `<li class="rd-bm-row">
            <button type="button" class="rd-bm-main" data-rd="open" data-surah="${n}">
              <b>${num(lang, n)}. ${esc(s.tr)}</b>
              <span class="muted">${num(lang, s.ayahs)} ${isBn ? 'আয়াত' : 'ayahs'}</span>
            </button>
            <button type="button" class="rd-icon-btn" data-rd="rm-surah" data-surah="${n}" aria-label="${isBn ? 'মুছে ফেলুন' : 'Remove cached Surah'}">✕</button>
          </li>`;
        }).join('')}</ul>`
      : `<p class="muted">${isBn ? 'এখনো কোনো সূরা সংরক্ষিত হয়নি। যেকোনো সূরা খুললেই তা স্বয়ংক্রিয়ভাবে সংরক্ষিত হবে।' : 'No Surahs cached yet. Opening any Surah automatically saves it for offline reading.'}</p>`}
  </div>`;
}

function indexBody(ctx) {
  const { t, lang } = ctx;
  const isBn = lang === 'bn';
  const last = getLastRead();
  const lastSurah = last ? surah(last.surah) : null;
  const completedCount = getCompletedSurahs().length;
  const progressPct = getSurahProgressPct();
  const bmCount = getBookmarks().length;

  const continueCard = lastSurah
    ? `<section class="rd-hero-resume">
        <div class="rd-resume-copy">
          <span class="rd-kicker">${isBn ? 'যেখানে শেষ করেছিলেন' : 'Continue Reading'}</span>
          <h2>${num(lang, last.surah)}. ${esc(lastSurah.tr)} <span class="qr-ar" lang="ar" dir="rtl">${lastSurah.ar}</span></h2>
          <p class="muted">${isBn ? `আয়াত ${num(lang, last.ayah)} / ${num(lang, lastSurah.ayahs)} · সম্পন্ন সূরা: ${num(lang, completedCount)} / ১১৪` : `Ayah ${num(lang, last.ayah)} of ${num(lang, lastSurah.ayahs)} · ${num(lang, completedCount)} / 114 Surahs completed`}</p>
          <div class="rd-progress-track" aria-label="${isBn ? 'কুরআন পঠন অগ্রগতি' : 'Reading progress'}"><i style="width:${progressPct}%"></i></div>
        </div>
        <div class="rd-resume-acts">
          <button type="button" class="rd-btn rd-btn-primary" data-rd="jump" data-surah="${last.surah}" data-ayah="${last.ayah}">${isBn ? 'পড়া চালিয়ে যান' : 'Resume'}</button>
          <button type="button" class="rd-btn rd-btn-ghost" data-rd="mushaf-page" data-page="${reader.mushafPage || 1}">${isBn ? 'মুসহাফ (৬০৪)' : 'Mushaf (604)'}</button>
        </div>
      </section>`
    : `<section class="rd-hero-resume">
        <div class="rd-resume-copy">
          <span class="rd-kicker">${isBn ? 'কুরআন পঠন' : 'Start Reading'}</span>
          <h2>${isBn ? 'সূরা আল-ফাতিহা দিয়ে শুরু করুন' : 'Begin with Al-Fatihah'}</h2>
          <p class="muted">${isBn ? 'উসমানি আরবি, মুহিউদ্দিন খানের বাংলা অনুবাদ, শব্দে শব্দে অর্থ ও তাফসিরসহ।' : 'Uthmani Arabic with verified Muhiuddin Khan Bangla translation, word-by-word learning, and Tafsir.'}</p>
        </div>
        <div class="rd-resume-acts">
          <button type="button" class="rd-btn rd-btn-primary" data-rd="open" data-surah="1">${isBn ? 'পড়া শুরু করুন' : 'Open Al-Fatihah'}</button>
          <button type="button" class="rd-btn rd-btn-ghost" data-rd="mushaf-page" data-page="1">${isBn ? 'মুসহাফ (৬০৪)' : 'Mushaf (604)'}</button>
        </div>
      </section>`;

  const tabBtn = (id, label) =>
    `<button type="button" class="rd-tab${reader.homeTab === id ? ' is-on' : ''}" data-rd="tab" data-tab="${id}" aria-pressed="${reader.homeTab === id}">${label}</button>`;

  let content = '';
  if (reader.homeTab === 'surahs') {
    content = `<div class="rd-search-bar">
      <div class="qr-search"><input id="rd-search" type="search" value="${esc(reader.query)}" aria-label="${esc(t('search'))}" placeholder="${esc(t('searchHint'))}" autocomplete="off" enterkeyhint="search"></div>
      <div class="rd-filter-row" role="group" aria-label="${isBn ? 'অবতীর্ণ হওয়ার স্থান' : 'Revelation place'}">
        <button type="button" class="rd-chip${reader.revFilter === 'all' ? ' is-on' : ''}" data-rd="rev" data-v="all">${isBn ? 'সব' : 'All'}</button>
        <button type="button" class="rd-chip${reader.revFilter === 'Makki' ? ' is-on' : ''}" data-rd="rev" data-v="Makki">${esc(t('meccan'))}</button>
        <button type="button" class="rd-chip${reader.revFilter === 'Madani' ? ' is-on' : ''}" data-rd="rev" data-v="Madani">${esc(t('medinan'))}</button>
      </div>
    </div><div id="rd-results">${surahRowsHtml(ctx)}</div>`;
  } else if (reader.homeTab === 'juz') content = juzGridHtml(ctx);
  else if (reader.homeTab === 'bookmarks') content = bookmarksTabHtml(ctx);
  else if (reader.homeTab === 'history') content = historyTabHtml(ctx);
  else if (reader.homeTab === 'offline') content = offlineTabHtml(ctx);

  return `<div class="rd rd-home" id="rd-wrap">
    ${continueCard}
    <div class="rd-subtabs" role="tablist" aria-label="${isBn ? 'কুরআন বিভাগ' : 'Quran sections'}">
      ${tabBtn('surahs', isBn ? 'সূরা (১১৪)' : 'Surahs (114)')}
      ${tabBtn('juz', isBn ? 'পারা (৩০)' : 'Juz (30)')}
      ${tabBtn('bookmarks', `${isBn ? 'বুকমার্ক' : 'Bookmarks'}${bmCount ? ` (${num(lang, bmCount)})` : ''}`)}
      ${tabBtn('history', isBn ? 'ইতিহাস' : 'History')}
      ${tabBtn('offline', `${isBn ? 'অফলাইন' : 'Offline'} (${num(lang, reader.cachedSurahs.size)})`)}
    </div>
    ${content}
    <p class="rd-hint">${esc(t('readHint'))}</p>
    <p class="rd-credit">${esc(t('readCredit'))} · ${isBn ? 'তাফসির, মুসহাফ লেআউট ও ইংরেজি শব্দার্থ: UmmahAPI · বাংলা শব্দার্থ: Quran.com v4' : 'Tafsir, 604-page layout & English WBW: UmmahAPI · Bangla WBW: Quran.com v4'}</p>
  </div>`;
}

/* ---------------- Mushaf 604-Page Layout Mode ---------------- */
function mushafBody(ctx) {
  const { lang } = ctx;
  const isBn = lang === 'bn';
  const p = reader.mushafPage;
  const themeCls = reader.readerTheme === 'light' ? ' rd-theme-light' : reader.readerTheme === 'dark' ? ' rd-theme-dark' : '';

  let body = '';
  if (reader.mushafStatus === 'loading') {
    body = `<p class="rd-status" role="status">${isBn ? 'মুসহাফ পৃষ্ঠা লোড হচ্ছে…' : 'Loading Mushaf page…'}</p>`;
  } else if (reader.mushafStatus === 'error') {
    body = `<div class="rd-error" role="alert"><p>${esc(reader.mushafError)}</p><button type="button" class="rd-btn" data-rd="mushaf-page" data-page="${p}">${isBn ? 'পুনরায় চেষ্টা করুন' : 'Retry'}</button></div>`;
  } else if (reader.mushafData && Array.isArray(reader.mushafData.words)) {
    // Group words strictly by API line_number (1–15)
    const lines = new Map();
    const surahsOnPage = new Set();
    for (const w of reader.mushafData.words) {
      const ln = w.line_number || 1;
      if (!lines.has(ln)) lines.set(ln, []);
      lines.get(ln).push(w);
      if (w.surah_number) surahsOnPage.add(w.surah_number);
    }
    const sortedLines = [...lines.entries()].sort((a, b) => a[0] - b[0]);
    const surahNames = [...surahsOnPage].map((n) => surah(n)?.tr).filter(Boolean).join(' · ');

    body = `<div class="rd-mushaf-frame">
      <div class="rd-mushaf-meta"><span>${esc(surahNames)}</span><span>${isBn ? `পৃষ্ঠা ${num(lang, p)} / ৬০৪` : `Page ${num(lang, p)} of 604`}</span></div>
      <div class="rd-mushaf-lines" lang="ar" dir="rtl" style="--ar:${STEPS.ar[reader.arStep]}">
        ${sortedLines
          .map(
            ([, words]) =>
              `<p class="rd-mushaf-line">${words
                .map((w) =>
                  w.char_type_name === 'end'
                    ? `<span class="rd-mushaf-end">${esc(w.text_uthmani)}</span>`
                    : `<span class="rd-mushaf-word">${esc(w.text_uthmani)}</span>`
                )
                .join(' ')}</p>`
          )
          .join('')}
      </div>
      <div class="rd-mushaf-foot">
        <span>${isBn ? '১৫ লাইনের টেক্সট-ভিত্তিক উসমানি মুসহাফ লেআউট (স্ক্যানকৃত ছবি নয়)।' : '15-line text-based Uthmani Mushaf layout (not scanned page images).'}</span>
        ${surahsOnPage.size ? `<button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="open" data-surah="${[...surahsOnPage][0]}">${isBn ? 'অনুবাদসহ পড়ুন' : 'Open with Translation'}</button>` : ''}
      </div>
    </div>`;
  }

  return `<div class="rd rd-reader${themeCls}" id="rd-wrap">
    <header class="rd-bar">
      <div class="rd-bar-row">
        <button type="button" class="rd-btn" data-rd="index">‹ <span class="rd-back-text">${isBn ? 'কুরআন' : 'Quran'}</span></button>
        <h2 class="rd-bar-title">${isBn ? `মুসহাফ পৃষ্ঠা ${num(lang, p)}` : `Mushaf Page ${num(lang, p)}`}</h2>
        <div role="group" class="rd-pn">
          <button type="button" class="rd-btn" data-rd="mushaf-page" data-page="${Math.max(1, p - 1)}"${p <= 1 ? ' disabled' : ''}>‹</button>
          <button type="button" class="rd-btn" data-rd="mushaf-page" data-page="${Math.min(604, p + 1)}"${p >= 604 ? ' disabled' : ''}>›</button>
        </div>
      </div>
      <div class="rd-mushaf-slider-row">
        <input id="rd-page-range" type="range" min="1" max="604" value="${p}" aria-label="${isBn ? 'মুসহাফ পৃষ্ঠা নির্বাচন' : 'Select Mushaf page'}">
        <input id="rd-page-num" type="number" min="1" max="604" value="${p}" class="rd-page-input" aria-label="${isBn ? 'পৃষ্ঠা নম্বর' : 'Page number'}">
        <button type="button" class="rd-chip" data-rd="theme-cycle">${isBn ? 'থিম' : 'Theme'}: ${reader.readerTheme}</button>
      </div>
    </header>
    ${body}
    <p class="rd-credit">${isBn ? 'সূত্র: UmmahAPI 604-পৃষ্ঠা উসমানি লেআউট ডেটা।' : 'Source: UmmahAPI 604-page Uthmani text layout.'}</p>
  </div>`;
}

/* ---------------- Ayah Reading Interface ---------------- */
function readerSettingsPanel(ctx) {
  if (!reader.settingsOpen) return '';
  const { lang } = ctx;
  const isBn = lang === 'bn';
  const tog = (k, label, val) =>
    `<button type="button" class="rd-chip${val ? ' is-on' : ''}" data-rd="pref" data-k="${k}" data-v="${!val}" aria-pressed="${val}">${label}</button>`;
  return `<div class="rd-settings-drawer" role="region" aria-label="${isBn ? 'পড়ার সেটিংস' : 'Reading settings'}">
    <div class="rd-set-group">
      <span class="rd-set-label">${isBn ? 'প্রদর্শন' : 'Display'}</span>
      <div class="rd-toggles">
        ${tog('showArabic', isBn ? 'আরবি' : 'Arabic', reader.showArabic)}
        ${tog('showBangla', isBn ? 'বাংলা (মুহিউদ্দিন খান)' : 'Bangla (Muhiuddin Khan)', reader.showBangla)}
        ${tog('showEnglish', isBn ? 'ইংরেজি (Sahih Int.)' : 'English (Sahih Int.)', reader.showEnglish)}
        ${tog('showTranslit', isBn ? 'উচ্চারণ (EN)' : 'Transliteration', reader.showTranslit)}
        ${tog('showWords', isBn ? 'শব্দে শব্দে' : 'Word-by-Word', reader.showWords)}
      </div>
    </div>
    <div class="rd-set-row">
      <div class="rd-set-group">
        <span class="rd-set-label">${isBn ? 'শব্দার্থের উৎস' : 'Word-by-Word Source'}</span>
        <div class="rd-toggles">
          <button type="button" class="rd-chip${reader.wbwSource === 'bn' ? ' is-on' : ''}" data-rd="wbw-src" data-v="bn">${isBn ? 'বাংলা (Quran.com)' : 'Bangla (Quran.com)'}</button>
          <button type="button" class="rd-chip${reader.wbwSource === 'en' ? ' is-on' : ''}" data-rd="wbw-src" data-v="en">${isBn ? 'ইংরেজি (UmmahAPI)' : 'English (UmmahAPI)'}</button>
        </div>
      </div>
      <div class="rd-set-group">
        <span class="rd-set-label">${isBn ? 'পড়ার থিম' : 'Reading Theme'}</span>
        <div class="rd-toggles">
          ${['auto', 'light', 'dark'].map((th) => `<button type="button" class="rd-chip${reader.readerTheme === th ? ' is-on' : ''}" data-rd="rtheme" data-v="${th}">${th === 'auto' ? (isBn ? 'অটো' : 'Auto') : th === 'light' ? (isBn ? 'লাইট' : 'Light') : (isBn ? 'ডার্ক' : 'Dark')}</button>`).join('')}
        </div>
      </div>
    </div>
    <div class="rd-set-row">
      <div class="rd-set-group">
        <span class="rd-set-label">${isBn ? 'লাইনের দূরত্ব' : 'Line Spacing'}</span>
        <div class="rd-toggles">
          ${['normal', 'relaxed', 'spacious'].map((ls) => `<button type="button" class="rd-chip${reader.lineSpacing === ls ? ' is-on' : ''}" data-rd="lspace" data-v="${ls}">${ls === 'normal' ? (isBn ? 'স্বাভাবিক' : 'Normal') : ls === 'relaxed' ? (isBn ? 'আরামদায়ক' : 'Relaxed') : (isBn ? 'প্রশস্ত' : 'Spacious')}</button>`).join('')}
        </div>
      </div>
      <div class="rd-set-group">
        <span class="rd-set-label">${isBn ? 'ফন্টের আকার' : 'Font Size'}</span>
        <div class="rd-sizes">
          <div class="rd-size" role="group" aria-label="${isBn ? 'আরবি' : 'Arabic'}"><span>${isBn ? 'আরবি' : 'AR'}</span><button type="button" class="rd-btn rd-btn-sm" data-rd="font" data-kind="ar" data-step="-1"${reader.arStep <= 0 ? ' disabled' : ''}>−</button><button type="button" class="rd-btn rd-btn-sm" data-rd="font" data-kind="ar" data-step="1"${reader.arStep >= STEPS.ar.length - 1 ? ' disabled' : ''}>+</button></div>
          <div class="rd-size" role="group" aria-label="${isBn ? 'অনুবাদ' : 'Translation'}"><span>${isBn ? 'অনুবাদ' : 'TR'}</span><button type="button" class="rd-btn rd-btn-sm" data-rd="font" data-kind="bn" data-step="-1"${reader.bnStep <= 0 ? ' disabled' : ''}>−</button><button type="button" class="rd-btn rd-btn-sm" data-rd="font" data-kind="bn" data-step="1"${reader.bnStep >= STEPS.bn.length - 1 ? ' disabled' : ''}>+</button></div>
        </div>
      </div>
    </div>
  </div>`;
}

function tafsirPanelHtml(ctx, n, ayah) {
  const tf = reader.tafsirOpen;
  if (!tf || tf.surah !== n || tf.ayah !== ayah) return '';
  const { lang } = ctx;
  const isBn = lang === 'bn';
  const curSrc = TAFSIR_SOURCES.find((s) => s.key === tf.key) || TAFSIR_SOURCES[0];

  let inner = '';
  if (tf.status === 'loading') inner = `<p class="muted" role="status">${isBn ? 'তাফসির লোড হচ্ছে…' : 'Loading Tafsir…'}</p>`;
  else if (tf.status === 'error') inner = `<p class="qr-warn" role="alert">${isBn ? 'তাফসির লোড করা যায়নি (ইন্টারনেট সংযোগ পরীক্ষা করুন)।' : 'Could not load Tafsir right now. Check your connection or try another source.'}</p>`;
  else if (tf.data?.tafsir?.text) {
    const isAr = tf.data.tafsir.language === 'arabic';
    inner = `<div class="rd-tafsir-text${isAr ? ' is-ar' : ''}"${isAr ? ' lang="ar" dir="rtl"' : ' lang="en"'}>${esc(tf.data.tafsir.text).replace(/\n/g, '<br>')}</div>`;
  }

  return `<aside class="rd-tafsir-panel" aria-label="Tafsir ${n}:${ayah}">
    <div class="rd-tafsir-head">
      <div>
        <strong>${isBn ? 'তাফসির' : 'Tafsir'} · ${num(lang, n)}:${num(lang, ayah)}</strong>
        <p class="muted">${esc(curSrc.name)} — ${esc(curSrc.author)} (${curSrc.language === 'arabic' ? 'Arabic' : 'English'})</p>
      </div>
      <button type="button" class="rd-icon-btn" data-rd="tafsir-close" aria-label="${isBn ? 'তাফসির বন্ধ করুন' : 'Close Tafsir'}">✕</button>
    </div>
    <div class="rd-toggles rd-tafsir-src">
      ${TAFSIR_SOURCES.map((s) => `<button type="button" class="rd-chip${tf.key === s.key ? ' is-on' : ''}" data-rd="tafsir-src" data-key="${s.key}" data-surah="${n}" data-ayah="${ayah}">${esc(s.name)} (${s.language === 'arabic' ? 'AR' : 'EN'})</button>`).join('')}
    </div>
    ${inner}
    <p class="rd-tafsir-note">${isBn ? 'নোট: তাফসির অনুবাদ থেকে পৃথকভাবে প্রদর্শিত হয়েছে। এটি শুধুমাত্র শিক্ষামূলক রেফারেন্স; বিস্তারিত ধর্মীয় বিষয়ের জন্য বিজ্ঞ আলেমদের পরামর্শ নিন।' : 'Tafsir is displayed separately from Quran translation for educational reference. Consult qualified scholars for religious guidance.'}</p>
  </aside>`;
}

function surahHeader(ctx, n, s) {
  const { t, lang } = ctx;
  const isBn = lang === 'bn';
  const done = getCompletedSurahs().includes(n);
  return `<header class="rd-bar">
    <div class="rd-bar-row">
      <button type="button" class="rd-btn" data-rd="index">‹ <span class="rd-back-text">${esc(t('readBack'))}</span></button>
      <h2 class="rd-bar-title">${num(lang, n)}. ${esc(s.tr)}</h2>
      <div role="group" class="rd-pn">
        <button type="button" class="rd-btn" data-rd="go" data-step="-1"${n <= 1 ? ' disabled' : ''} aria-label="${esc(t('readPrev'))}">‹</button>
        <button type="button" class="rd-btn" data-rd="go" data-step="1"${n >= 114 ? ' disabled' : ''} aria-label="${esc(t('readNext'))}">›</button>
      </div>
    </div>
    <div class="rd-bar-tools">
      <div class="rd-quick-jump">
        <select id="rd-surah-jump" aria-label="${isBn ? 'সূরা পরিবর্তন' : 'Jump to Surah'}">
          ${SURAHS.map((item) => `<option value="${item.n}"${item.n === n ? ' selected' : ''}>${item.n}. ${esc(item.tr)}</option>`).join('')}
        </select>
        <input id="rd-ayah-jump" type="number" min="1" max="${s.ayahs}" placeholder="${isBn ? 'আয়াত' : 'Ayah'}" aria-label="${isBn ? 'আয়াতে যান' : 'Jump to Ayah'}">
      </div>
      <div class="rd-bar-chips">
        <button type="button" class="rd-chip${reader.showWords ? ' is-on' : ''}" data-rd="toggle-wbw" aria-pressed="${reader.showWords}">${isBn ? 'শব্দে শব্দে' : 'WBW'}</button>
        <button type="button" class="rd-chip${reader.settingsOpen ? ' is-on' : ''}" data-rd="settings" aria-expanded="${reader.settingsOpen}">${isBn ? 'সেটিংস' : 'Display'}</button>
        <button type="button" class="rd-chip${done ? ' is-on' : ''}" data-rd="complete" data-surah="${n}">${done ? '✓ ' : ''}${isBn ? 'সম্পন্ন' : 'Done'}</button>
      </div>
    </div>
    ${readerSettingsPanel(ctx)}
  </header>
  <div class="rd-intro">
    <p class="qr-ar rd-title-ar" lang="ar" dir="rtl">${s.ar}</p>
    <p class="muted">${esc(s.en)} · ${num(lang, s.ayahs)} ${esc(t('ayahs'))} · ${esc(t(typeKey(s)))}</p>
    ${n !== 1 && n !== 9 ? `<p class="rd-bismillah qr-ar" lang="ar" dir="rtl">بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ</p>` : ''}
  </div>`;
}

function surahBody(ctx) {
  const { t, lang } = ctx;
  const n = reader.surah;
  const s = surah(n);
  const isBn = lang === 'bn';
  const last = getLastRead();
  const wMapBn = new Map((reader.wbw || []).map((x) => [x.ayah, x.words]));
  const lh = LINE_HEIGHTS[reader.lineSpacing] || LINE_HEIGHTS.normal;
  const themeCls = reader.readerTheme === 'light' ? ' rd-theme-light' : reader.readerTheme === 'dark' ? ' rd-theme-dark' : '';

  let main = '';
  if (reader.status === 'loading') main = `<p class="rd-status" role="status">${esc(t('readLoading'))}</p>`;
  else if (reader.status === 'error') {
    main = `<div class="rd-error" role="alert"><p>${esc(t(reader.error))}</p><button id="rd-retry" class="rd-btn" data-rd="retry">${esc(t('retry'))}</button></div>`;
  } else if (reader.status === 'ok') {
    main =
      `<ol class="rd-ayahs" style="--ar:${STEPS.ar[reader.arStep]};--bn:${STEPS.bn[reader.bnStep]};--ar-lh:${lh.ar};--bn-lh:${lh.bn}">` +
      reader.verses
        .map((v) => {
          const bm = isBookmarked(n, v.ayah);
          const isLast = last && last.surah === n && last.ayah === v.ayah;
          const wordsBn = wMapBn.get(v.ayah) || [];
          const wordsEn = reader.enWbwCache.get(`${n}:${v.ayah}`) || null;
          const showEnWbw = reader.showWords && reader.wbwSource === 'en';
          const trLine = reader.showTranslit && wordsBn.length ? wordsBn.map((w) => w[1]).filter(Boolean).join(' ') : '';
          const enLine = reader.showEnglish && reader.englishMap?.get(v.ayah);

          let wbwHtml = '';
          if (reader.showWords) {
            if (showEnWbw) {
              if (reader.enWbwLoading === `${n}:${v.ayah}`) {
                wbwHtml = `<p class="muted rd-wbw-note">${isBn ? 'ইংরেজি শব্দার্থ লোড হচ্ছে…' : 'Loading English word-by-word…'}</p>`;
              } else if (wordsEn && wordsEn.length) {
                wbwHtml = `<div class="rd-wbw">${wordsEn
                  .map(
                    (w, idx) => `<button type="button" class="rd-w${reader.selectedWord?.ayah === v.ayah && reader.selectedWord?.index === idx ? ' is-sel' : ''}" data-rd="word" data-ayah="${v.ayah}" data-idx="${idx}" data-ar="${esc(w.arabic)}" data-tr="${esc(w.translit)}" data-mean="${esc(w.english)}" data-src="UmmahAPI (English)">
                      <b lang="ar" dir="rtl">${esc(w.arabic)}</b>
                      ${w.translit ? `<em class="rd-w-tr">${esc(w.translit)}</em>` : ''}
                      ${w.english ? `<small>${esc(w.english)}</small>` : ''}
                    </button>`
                  )
                  .join('')}</div>`;
              } else {
                wbwHtml = `<button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rd="load-en-wbw" data-surah="${n}" data-ayah="${v.ayah}">${isBn ? 'UmmahAPI থেকে ইংরেজি শব্দার্থ দেখুন' : 'Load English word-by-word (UmmahAPI)'}</button>`;
              }
            } else if (wordsBn.length) {
              wbwHtml = `<div class="rd-wbw">${wordsBn
                .map(
                  ([ar, tr, bn], idx) => `<button type="button" class="rd-w${reader.selectedWord?.ayah === v.ayah && reader.selectedWord?.index === idx ? ' is-sel' : ''}" data-rd="word" data-ayah="${v.ayah}" data-idx="${idx}" data-ar="${esc(ar)}" data-tr="${esc(tr)}" data-mean="${esc(bn)}" data-src="Quran.com v4 (Bangla)">
                    <b lang="ar" dir="rtl">${esc(ar)}</b>
                    ${tr ? `<em class="rd-w-tr">${esc(tr)}</em>` : ''}
                    ${bn ? `<small lang="bn">${esc(bn)}</small>` : ''}
                  </button>`
                )
                .join('')}</div>`;
            }
          }

          const wordPop =
            reader.selectedWord && reader.selectedWord.ayah === v.ayah
              ? `<div class="rd-word-detail" role="status">
                  <span class="qr-ar" lang="ar" dir="rtl">${esc(reader.selectedWord.arabic)}</span>
                  <div class="rd-word-meta">
                    ${reader.selectedWord.translit ? `<b>${esc(reader.selectedWord.translit)}</b>` : ''}
                    <span>${esc(reader.selectedWord.meaning || '—')}</span>
                    <small class="muted">${esc(reader.selectedWord.source)}</small>
                  </div>
                  <button type="button" class="rd-icon-btn" data-rd="word-close" aria-label="Close">✕</button>
                </div>`
              : '';

          const tafsirActive = reader.tafsirOpen && reader.tafsirOpen.surah === n && reader.tafsirOpen.ayah === v.ayah;

          return `<li class="rd-ayah${isLast ? ' is-last' : ''}${bm ? ' is-bm' : ''}" id="ayah-${v.ayah}" data-ayah="${v.ayah}">
            <div class="rd-ayah-head">
              <span class="rd-no">${num(lang, n)}:${num(lang, v.ayah)}</span>
              <div class="rd-ayah-acts">
                <button type="button" class="rd-mini-btn${tafsirActive ? ' is-on' : ''}" data-rd="tafsir" data-surah="${n}" data-ayah="${v.ayah}">${isBn ? 'তাফসির' : 'Tafsir'}</button>
                <button type="button" class="rd-mini-btn" data-rd="copy-ayah" data-surah="${n}" data-ayah="${v.ayah}">${isBn ? 'কপি' : 'Copy'}</button>
                <button type="button" class="rd-mini-btn" data-rd="share-ayah" data-surah="${n}" data-ayah="${v.ayah}">${isBn ? 'শেয়ার' : 'Share'}</button>
                <button type="button" class="rd-mini-btn${isLast ? ' is-on' : ''}" data-rd="mark-last" data-surah="${n}" data-ayah="${v.ayah}">${isLast ? (isBn ? 'শেষ পড়া' : 'Last') : (isBn ? 'চিহ্নিত' : 'Mark')}</button>
                <button type="button" class="rd-mini-btn rd-star${bm ? ' is-on' : ''}" data-rd="bm" data-surah="${n}" data-ayah="${v.ayah}" aria-pressed="${bm}" aria-label="${isBn ? 'বুকমার্ক' : 'Bookmark'}">${bm ? '★' : '☆'}</button>
              </div>
            </div>
            ${reader.showArabic ? `<p class="rd-ar qr-ar" lang="ar" dir="rtl">${esc(v.arabic)}</p>` : ''}
            ${trLine ? `<p class="rd-tr">${esc(trLine)}</p>` : ''}
            ${wbwHtml}
            ${wordPop}
            ${reader.showBangla ? `<p class="rd-bn" lang="bn">${esc(v.bangla)}</p>` : ''}
            ${enLine ? `<p class="rd-en" lang="en">${esc(enLine)} <small class="muted">— Sahih International</small></p>` : ''}
            ${reader.showEnglish && !enLine && reader.englishStatus === 'loading' ? `<p class="muted rd-en-loading">${isBn ? 'ইংরেজি অনুবাদ লোড হচ্ছে…' : 'Loading English translation…'}</p>` : ''}
            ${tafsirPanelHtml(ctx, n, v.ayah)}
          </li>`;
        })
        .join('') +
      `</ol>` +
      `<div role="group" class="rd-pn rd-end" aria-label="${esc(t('readPrev'))}">
        <button type="button" class="rd-btn" data-rd="go" data-step="-1"${n <= 1 ? ' disabled' : ''}>‹ ${esc(t('readPrev'))}</button>
        <button type="button" class="rd-btn" data-rd="complete" data-surah="${n}">${getCompletedSurahs().includes(n) ? (isBn ? '✓ সম্পন্ন চিহ্নিত' : '✓ Completed') : (isBn ? 'সূরা সম্পন্ন চিহ্নিত করুন' : 'Mark Surah Completed')}</button>
        <button type="button" class="rd-btn" data-rd="go" data-step="1"${n >= 114 ? ' disabled' : ''}>${esc(t('readNext'))} ›</button>
      </div>` +
      `<p class="rd-credit">${esc(t('readCredit'))} · ${isBn ? 'বাংলা শব্দার্থ ও উচ্চারণ: Quran.com v4 · ইংরেজি অনুবাদ, ইংরেজি শব্দার্থ ও তাফসির: UmmahAPI' : 'Bangla WBW & transliteration: Quran.com v4 · English translation, English WBW & Tafsir: UmmahAPI'}</p>`;

    queueMicrotask(() => {
      watchReadingScroll(n);
      if (reader.targetAyah) {
        const ay = reader.targetAyah;
        reader.targetAyah = null;
        scrollToAyah(ay);
      }
    });
  }

  return `<div class="rd rd-reader${themeCls}" id="rd-wrap">${surahHeader(ctx, n, s)}${main}</div>`;
}

export function readBody(ctx) {
  lastCtx = ctx;
  if (reader.viewMode === 'mushaf') return mushafBody(ctx);
  return reader.surah ? surahBody(ctx) : indexBody(ctx);
}

function errorKey(err) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'readOffline';
  return String(err?.message || '').startsWith('invalid:') ? 'readInvalid' : 'readNetwork';
}

async function ensureWords(n) {
  if (!reader.showTranslit && (!reader.showWords || reader.wbwSource !== 'bn')) return;
  reader.wbwCtrl?.abort();
  const wc = new AbortController();
  reader.wbwCtrl = wc;
  reader.wbwStatus = 'loading';
  const data = await loadSurahWords(n, wc.signal);
  if (wc.signal.aborted || reader.surah !== n) return;
  reader.wbw = data;
  reader.wbwStatus = data ? 'ok' : 'error';
  repaint();
}

async function ensureEnglish(n) {
  if (!reader.showEnglish) return;
  reader.englishStatus = 'loading';
  const res = await getQuranSurahExtras(n);
  if (reader.surah !== n) return;
  if (res.ok && Array.isArray(res.data?.verses)) {
    const map = new Map();
    for (const v of res.data.verses) {
      if (v.translations?.sahih_international) map.set(v.ayah, v.translations.sahih_international);
    }
    reader.englishMap = map;
    reader.englishStatus = 'ok';
  } else {
    reader.englishStatus = 'error';
  }
  repaint();
}

async function openSurah(n, ayah = null) {
  if (!Number.isInteger(n) || n < 1 || n > 114) return;
  obs?.disconnect();
  reader.ctrl?.abort();
  reader.wbwCtrl?.abort();
  const c = new AbortController();
  reader.ctrl = c;
  Object.assign(reader, {
    viewMode: 'reader',
    surah: n,
    status: 'loading',
    error: '',
    verses: null,
    wbw: null,
    englishMap: null,
    selectedWord: null,
    tafsirOpen: null,
    targetAyah: ayah,
  });
  repaint();
  if (!ayah) toTop();
  try {
    const verses = await loadSurah(n, c.signal);
    if (reader.surah !== n || c.signal.aborted) return;
    reader.cachedSurahs.add(n);
    Object.assign(reader, { verses, status: 'ok' });
    setLastRead(n, ayah || (getLastRead()?.surah === n ? getLastRead().ayah : 1));
    repaint();
    ensureWords(n);
    ensureEnglish(n);
  } catch (err) {
    if (c.signal.aborted || reader.surah !== n) return;
    Object.assign(reader, { status: 'error', error: errorKey(err) });
    repaint();
  }
}

async function openMushafPage(page) {
  const p = Math.max(1, Math.min(604, Number(page) || 1));
  obs?.disconnect();
  Object.assign(reader, {
    viewMode: 'mushaf',
    mushafPage: p,
    mushafStatus: 'loading',
    mushafError: '',
    mushafData: null,
  });
  repaint();
  toTop();
  const res = await getQuranPage(p);
  if (reader.viewMode !== 'mushaf' || reader.mushafPage !== p) return;
  if (res.ok && res.data) {
    reader.mushafData = res.data;
    reader.mushafStatus = 'ok';
  } else {
    reader.mushafStatus = 'error';
    reader.mushafError = res.offline
      ? 'You are offline and this page is not cached yet.'
      : 'Could not load Mushaf page. Please check your connection.';
  }
  repaint();
}

async function openTafsir(surahNum, ayahNum, key = 'ibn_kathir') {
  if (reader.tafsirOpen && reader.tafsirOpen.surah === surahNum && reader.tafsirOpen.ayah === ayahNum && reader.tafsirOpen.key === key && reader.tafsirOpen.status === 'ok') {
    reader.tafsirOpen = null;
    repaint();
    return;
  }
  reader.tafsirOpen = { surah: surahNum, ayah: ayahNum, key, status: 'loading', data: null };
  repaint();
  const res = await getTafsir(key, surahNum, ayahNum);
  if (!reader.tafsirOpen || reader.tafsirOpen.surah !== surahNum || reader.tafsirOpen.ayah !== ayahNum || reader.tafsirOpen.key !== key) return;
  if (res.ok && res.data) {
    reader.tafsirOpen = { ...reader.tafsirOpen, status: 'ok', data: res.data };
  } else {
    reader.tafsirOpen = { ...reader.tafsirOpen, status: 'error', error: res.error };
  }
  repaint();
}

function getAyahCopyText(surahNum, ayahNum) {
  const s = surah(surahNum);
  const v = reader.verses?.find((x) => x.ayah === ayahNum);
  if (!v) return '';
  const parts = [v.arabic, v.bangla];
  const en = reader.showEnglish && reader.englishMap?.get(ayahNum);
  if (en) parts.push(en);
  parts.push(`— ${s?.tr || ''} (${surahNum}:${ayahNum}) · Muhiuddin Khan`);
  return parts.join('\n\n');
}

export function readClick(e) {
  const b = e.target.closest('[data-rd]');
  if (!b || b.disabled) return;
  const a = b.dataset.rd;
  const isBn = lastCtx?.lang === 'bn';

  if (a === 'open') openSurah(Number(b.dataset.surah));
  else if (a === 'jump') openSurah(Number(b.dataset.surah), Number(b.dataset.ayah));
  else if (a === 'go' && reader.surah) openSurah(reader.surah + Number(b.dataset.step));
  else if (a === 'retry' && reader.surah) openSurah(reader.surah);
  else if (a === 'tab') {
    reader.homeTab = b.dataset.tab;
    if (reader.homeTab === 'offline') scanOfflineSurahs();
    repaint();
  } else if (a === 'rev') {
    reader.revFilter = b.dataset.v;
    repaint();
  } else if (a === 'mushaf-page') openMushafPage(Number(b.dataset.page));
  else if (a === 'index') {
    obs?.disconnect();
    reader.ctrl?.abort();
    reader.wbwCtrl?.abort();
    Object.assign(reader, { viewMode: 'reader', surah: null, status: 'idle', verses: null, wbw: null, error: '', selectedWord: null, tafsirOpen: null });
    scanOfflineSurahs();
    repaint();
    toTop();
  } else if (a === 'settings') {
    reader.settingsOpen = !reader.settingsOpen;
    repaint();
  } else if (a === 'pref') {
    const k = b.dataset.k;
    const v = b.dataset.v === 'true';
    reader[k] = v;
    setReaderPref(k, v);
    repaint();
    if (reader.surah && (k === 'showTranslit' || k === 'showWords') && v && !reader.wbw) ensureWords(reader.surah);
    if (reader.surah && k === 'showEnglish' && v && !reader.englishMap) ensureEnglish(reader.surah);
  } else if (a === 'wbw-src') {
    reader.wbwSource = b.dataset.v;
    setReaderPref('wbwSource', reader.wbwSource);
    repaint();
    if (reader.wbwSource === 'bn' && reader.surah && !reader.wbw) ensureWords(reader.surah);
  } else if (a === 'rtheme') {
    reader.readerTheme = b.dataset.v;
    setReaderPref('readerTheme', reader.readerTheme);
    repaint();
  } else if (a === 'theme-cycle') {
    const next = reader.readerTheme === 'auto' ? 'light' : reader.readerTheme === 'light' ? 'dark' : 'auto';
    reader.readerTheme = next;
    setReaderPref('readerTheme', next);
    repaint();
  } else if (a === 'lspace') {
    reader.lineSpacing = b.dataset.v;
    setReaderPref('lineSpacing', reader.lineSpacing);
    repaint();
  } else if (a === 'font') {
    const k = b.dataset.kind;
    const max = STEPS[k].length - 1;
    const sk = k === 'ar' ? 'arStep' : 'bnStep';
    reader[sk] = Math.min(max, Math.max(0, reader[sk] + Number(b.dataset.step)));
    setReaderPref(sk, reader[sk]);
    repaint();
  } else if (a === 'bm') {
    const { added } = toggleBookmark(Number(b.dataset.surah), Number(b.dataset.ayah));
    toast(added ? (isBn ? 'বুকমার্কে সংরক্ষিত' : 'Bookmarked') : (isBn ? 'বুকমার্ক সরানো হয়েছে' : 'Bookmark removed'));
    repaint();
  } else if (a === 'bm-remove') {
    toggleBookmark(Number(b.dataset.surah), Number(b.dataset.ayah));
    repaint();
  } else if (a === 'clear-history') {
    clearHistory();
    repaint();
  } else if (a === 'mark-last') {
    setLastRead(Number(b.dataset.surah), Number(b.dataset.ayah));
    toast(isBn ? 'সর্বশেষ পড়া আয়াত সংরক্ষিত' : 'Saved as last read');
    repaint();
  } else if (a === 'complete') {
    const { completed } = toggleSurahCompleted(Number(b.dataset.surah));
    toast(completed ? (isBn ? 'সূরা সম্পন্ন হিসেবে চিহ্নিত' : 'Surah marked completed') : (isBn ? 'সম্পন্ন চিহ্ন সরানো হয়েছে' : 'Completion unmarked'));
    repaint();
  } else if (a === 'toggle-wbw') {
    reader.showWords = !reader.showWords;
    setReaderPref('showWords', reader.showWords);
    repaint();
    if (reader.showWords && reader.wbwSource === 'bn' && reader.surah && !reader.wbw) ensureWords(reader.surah);
  } else if (a === 'load-en-wbw') {
    const s = Number(b.dataset.surah);
    const ay = Number(b.dataset.ayah);
    const key = `${s}:${ay}`;
    reader.enWbwLoading = key;
    repaint();
    loadAyahWordsEn(s, ay).then((res) => {
      reader.enWbwLoading = null;
      if (res && res.words) reader.enWbwCache.set(key, res.words);
      else toast(isBn ? 'শব্দার্থ লোড করা যায়নি' : 'Could not load word-by-word data');
      repaint();
    });
  } else if (a === 'word') {
    reader.selectedWord = {
      ayah: Number(b.dataset.ayah),
      index: Number(b.dataset.idx),
      arabic: b.dataset.ar,
      translit: b.dataset.tr,
      meaning: b.dataset.mean,
      source: b.dataset.src,
    };
    repaint();
  } else if (a === 'word-close') {
    reader.selectedWord = null;
    repaint();
  } else if (a === 'tafsir') {
    openTafsir(Number(b.dataset.surah), Number(b.dataset.ayah), reader.tafsirOpen?.key || 'ibn_kathir');
  } else if (a === 'tafsir-src') {
    openTafsir(Number(b.dataset.surah), Number(b.dataset.ayah), b.dataset.key);
  } else if (a === 'tafsir-close') {
    reader.tafsirOpen = null;
    repaint();
  } else if (a === 'copy-ayah') {
    const txt = getAyahCopyText(Number(b.dataset.surah), Number(b.dataset.ayah));
    if (txt) navigator.clipboard?.writeText(txt).then(
      () => toast(isBn ? 'আয়াত কপি হয়েছে' : 'Ayah copied'),
      () => toast(isBn ? 'কপি করা যায়নি' : 'Copy failed')
    );
  } else if (a === 'share-ayah') {
    const s = Number(b.dataset.surah);
    const ay = Number(b.dataset.ayah);
    const txt = getAyahCopyText(s, ay);
    if (navigator.share) {
      navigator.share({ title: `Quran ${s}:${ay}`, text: txt }).catch(() => {});
    } else if (txt) {
      navigator.clipboard?.writeText(txt).then(
        () => toast(isBn ? 'শেয়ারের জন্য কপি হয়েছে' : 'Copied to share'),
        () => {}
      );
    }
  } else if (a === 'dl-surah') {
    const n = Number(b.dataset.surah);
    reader.downloadingSurah = n;
    reader.downloadError = '';
    repaint();
    loadSurah(n)
      .then(() => {
        reader.cachedSurahs.add(n);
        reader.downloadingSurah = null;
        toast(isBn ? 'অফলাইনে সংরক্ষিত হয়েছে' : 'Saved for offline reading');
        repaint();
      })
      .catch(() => {
        reader.downloadingSurah = null;
        reader.downloadError = isBn ? 'ডাউনলোড ব্যর্থ হয়েছে। ইন্টারনেট সংযোগ পরীক্ষা করুন।' : 'Download failed. Please check your connection.';
        repaint();
      });
  } else if (a === 'rm-surah') {
    const n = Number(b.dataset.surah);
    putKey(`read:surah:${n}`, null).catch(() => {});
    reader.cachedSurahs.delete(n);
    repaint();
  }
}

export function readInput(e) {
  const el = e.target;
  if (el.id === 'rd-search') {
    reader.query = el.value;
    const box = document.getElementById('rd-results');
    if (box && lastCtx) box.innerHTML = surahRowsHtml(lastCtx);
  } else if (el.id === 'rd-page-range') {
    reader.mushafPage = Number(el.value);
    const numIn = document.getElementById('rd-page-num');
    if (numIn) numIn.value = el.value;
  } else if (el.id === 'rd-surah-jump') {
    openSurah(Number(el.value));
  } else if (el.id === 'rd-ayah-jump') {
    const ay = Number(el.value);
    if (reader.surah && ay >= 1 && ay <= surah(reader.surah).ayahs) {
      scrollToAyah(ay);
    }
  } else if (el.id === 'rd-page-num') {
    const p = Number(el.value);
    if (p >= 1 && p <= 604) openMushafPage(p);
  }
}

document.addEventListener('change', (e) => {
  if (e.target?.id === 'rd-page-range') openMushafPage(Number(e.target.value));
  else if (e.target?.id === 'rd-surah-jump') openSurah(Number(e.target.value));
});
