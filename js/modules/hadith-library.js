/* ==========================================================================
   MUWAZIB 0.20.1 — Global Hadith Collections Browser (UmmahAPI + Bangla)
   - Arabic & English via UmmahAPI (10 classical collections)
   - Verified Bangla translations via fawazahmed0/hadith-api@1 CDN for:
     bukhari, muslim, abudawud, tirmidhi, ibnmajah, nasai, malik
   - Strictly validates Bengali Unicode (/[\u0980-\u09FF]/) before displaying;
     NEVER displays Arabic or fabricated text pretending to be Bangla.
   - Local bookmarks & Bangla translation cache stored separately.
   ========================================================================== */
import { getHadithCollections, getHadithPage } from '../services/ummah-api.js';
import { num } from './salah.js';
import { safeSetItem } from '../services/storage.js';

const BM_KEY = 'muwazib-ummah-hadith-bm-v1';
const BN_CACHE_KEY = 'muwazib-hadith-bn-v1';
const LANG_PREF_KEY = 'muwazib-hadith-lang-v1';
const BENGALI_RX = /[\u0980-\u09FF]/;

const BN_SUPPORTED = new Set(['bukhari', 'muslim', 'abudawud', 'tirmidhi', 'ibnmajah', 'nasai', 'malik']);

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const FALLBACK_COLLECTIONS = [
  { key: 'bukhari', name: 'Sahih al-Bukhari', arabic_name: 'صحيح البخاري', author: 'Imam Bukhari', total_hadiths: 7580 },
  { key: 'muslim', name: 'Sahih Muslim', arabic_name: 'صحيح مسلم', author: 'Imam Muslim', total_hadiths: 7360 },
  { key: 'abudawud', name: 'Sunan Abu Dawud', arabic_name: 'سنن أبي داود', author: 'Abu Dawud', total_hadiths: 5272 },
  { key: 'tirmidhi', name: 'Jami at-Tirmidhi', arabic_name: 'جامع الترمذي', author: 'Imam Tirmidhi', total_hadiths: 3926 },
  { key: 'ibnmajah', name: 'Sunan Ibn Majah', arabic_name: 'سنن ابن ماجه', author: 'Ibn Majah', total_hadiths: 4340 },
  { key: 'nasai', name: "Sunan an-Nasa'i", arabic_name: 'سنن النسائي', author: "Imam an-Nasa'i", total_hadiths: 5679 },
  { key: 'malik', name: 'Muwatta Malik', arabic_name: 'موطأ مالك', author: 'Imam Malik', total_hadiths: 1829 },
  { key: 'nawawi', name: "Nawawi's 40 Hadith", arabic_name: 'الأربعون النووية', author: 'Imam an-Nawawi', total_hadiths: 42 },
  { key: 'qudsi', name: '40 Hadith Qudsi', arabic_name: 'الأحاديث القدسية', author: 'Various', total_hadiths: 40 },
  { key: 'dehlawi', name: "Shah Waliullah's 40 Hadith", arabic_name: 'الأربعون لولي الله الدهلوي', author: 'Shah Waliullah Dehlawi', total_hadiths: 40 },
];

function readLangPref() {
  try {
    const v = localStorage.getItem(LANG_PREF_KEY);
    if (v === 'bn' || v === 'en' || v === 'both') return v;
  } catch { /* ignore */ }
  return 'both';
}

function writeLangPref(v) {
  safeSetItem(LANG_PREF_KEY, v, { critical: true });
}

function readBnCache() {
  try {
    const obj = JSON.parse(localStorage.getItem(BN_CACHE_KEY) || '{}');
    return obj && typeof obj === 'object' ? obj : {};
  } catch {
    return {};
  }
}

let bnCache = readBnCache();
let bnSaveTimer = null;
function saveBnCache(key, value) {
  bnCache[key] = value;
  const keys = Object.keys(bnCache);
  if (keys.length > 600) {
    for (const k of keys.slice(0, keys.length - 500)) delete bnCache[k];
  }
  clearTimeout(bnSaveTimer);
  bnSaveTimer = setTimeout(() => {
    try { safeSetItem(BN_CACHE_KEY, JSON.stringify(bnCache), { critical: false }); } catch { /* quota safe */ }
  }, 250);
}

const st = {
  collections: null,
  colStatus: 'idle',
  selected: null,
  page: 1,
  limit: 12,
  search: '',
  tab: 'browse', // 'browse' | 'bookmarks'
  langMode: readLangPref(), // 'bn' | 'en' | 'both'
  hadiths: [],
  bnInFlight: new Set(),
  total: 0,
  totalPages: 1,
  listStatus: 'idle',
  error: '',
  cached: false,
  offline: false,
};

let repaintCb = () => {};
let ctxRef = null;

function readBms() {
  try {
    const arr = JSON.parse(localStorage.getItem(BM_KEY) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function writeBms(arr) {
  try { safeSetItem(BM_KEY, JSON.stringify(arr.slice(0, 200)), { critical: true }); } catch { /* ignore */ }
}

function isBm(id) {
  return readBms().some((b) => b.id === id);
}

function toggleBm(item) {
  const bms = readBms();
  const idx = bms.findIndex((b) => b.id === item.id);
  if (idx >= 0) bms.splice(idx, 1);
  else bms.unshift({ ...item, savedAt: Date.now() });
  writeBms(bms);
  return idx < 0;
}

function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  setTimeout(() => { if (el.textContent === msg) el.textContent = ''; }, 2800);
}

function bnKeyFor(h) {
  return `${h.collection}:${h.hadithnumber}`;
}

async function fetchSingleBangla(col, numStr) {
  const key = `${col}:${numStr}`;
  if (!BN_SUPPORTED.has(col)) return;
  if (Object.prototype.hasOwnProperty.call(bnCache, key) && bnCache[key] !== 'error') return;
  if (st.bnInFlight.has(key)) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  const cleanNum = String(numStr || '').trim();
  if (!/^\d+$/.test(cleanNum)) {
    saveBnCache(key, { unavailable: true });
    return;
  }

  st.bnInFlight.add(key);
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const url = `https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/ben-${col}/${cleanNum}.json`;
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) {
      saveBnCache(key, { unavailable: true });
      return;
    }
    const json = await res.json();
    const entry = Array.isArray(json?.hadiths) ? json.hadiths[0] : null;
    const text = String(entry?.text || '').trim();
    // Strict authenticity rule: ONLY show text if it genuinely contains Bengali Unicode
    if (text && BENGALI_RX.test(text)) {
      const grade = Array.isArray(entry?.grades) && entry.grades[0]?.grade ? String(entry.grades[0].grade) : '';
      saveBnCache(key, { text, grade, unavailable: false });
    } else {
      saveBnCache(key, { unavailable: true });
    }
  } catch {
    // Do not permanently poison cache on transient network error
  } finally {
    st.bnInFlight.delete(key);
  }
}

async function prefetchBanglaForList(list) {
  if (!Array.isArray(list) || !list.length) return;
  if (st.langMode === 'en') return;
  const targets = list.filter((h) => BN_SUPPORTED.has(h.collection) && !Object.prototype.hasOwnProperty.call(bnCache, bnKeyFor(h)));
  if (!targets.length) return;

  // Fetch in small polite batches of 4 so mobile connections stay smooth
  for (let i = 0; i < targets.length; i += 4) {
    const batch = targets.slice(i, i + 4);
    await Promise.all(batch.map((h) => fetchSingleBangla(h.collection, h.hadithnumber)));
    if (st.selected) repaintCb();
  }
}

export function setHadithLibContext(ctx, onRepaint) {
  ctxRef = ctx;
  repaintCb = onRepaint;
}

export async function ensureCollections() {
  if (st.collections || st.colStatus === 'loading') return;
  st.colStatus = 'loading';
  const res = await getHadithCollections();
  if (res.ok && Array.isArray(res.data?.collections) && res.data.collections.length) {
    st.collections = res.data.collections;
    st.colStatus = 'ok';
  } else {
    st.collections = FALLBACK_COLLECTIONS;
    st.colStatus = 'fallback';
  }
  repaintCb();
}

async function loadPage(col, page = 1, search = '') {
  st.selected = col;
  st.page = Math.max(1, page);
  st.search = search;
  st.listStatus = 'loading';
  st.error = '';
  repaintCb();

  const res = await getHadithPage(col, st.page, st.limit, search);
  if (st.selected !== col) return;

  if (res.ok && res.data) {
    const items = Array.isArray(res.data.hadiths) ? res.data.hadiths : [];
    st.hadiths = items;
    st.total = Number(res.data.pagination?.total || items.length);
    st.totalPages = Math.max(1, Number(res.data.pagination?.total_pages || Math.ceil(st.total / st.limit) || 1));
    st.cached = !!res.cached;
    st.offline = !!res.offline;
    st.listStatus = 'ok';
    repaintCb();
    prefetchBanglaForList(items);
  } else {
    st.listStatus = 'error';
    st.error = res.offline
      ? (ctxRef?.lang === 'bn' ? 'অফলাইনে এই সংকলনটি এখনও ক্যাশ করা হয়নি।' : 'Offline: this collection page is not cached yet.')
      : (ctxRef?.lang === 'bn' ? 'হাদিস সংকলন লোড করা যায়নি। আবার চেষ্টা করুন।' : 'Could not load Hadith collection. Please retry.');
    repaintCb();
  }
}

function hadithCard(h, isBn) {
  const bm = isBm(h.id);
  const colName = h.collection_name || h.collection;
  const bnSupported = BN_SUPPORTED.has(h.collection);
  const key = bnKeyFor(h);
  const bnEntry = bnCache[key];
  const bnLoading = st.bnInFlight.has(key);
  const showBn = st.langMode === 'bn' || st.langMode === 'both';
  const showEn = st.langMode === 'en' || st.langMode === 'both';

  let bnHtml = '';
  if (showBn) {
    if (!bnSupported) {
      bnHtml = `<p class="hl-bn-note muted">${isBn ? 'এই সংকলনের যাচাইকৃত বাংলা অনুবাদ অনলাইন API-তে এখনও উপলব্ধ নয়। নিচে ইংরেজি অনুবাদ দেখুন।' : 'Verified Bangla translation is not yet available for this collection. See English below.'}</p>`;
    } else if (bnEntry && !bnEntry.unavailable && bnEntry.text) {
      bnHtml = `<div class="hl-bn-block" lang="bn">
        <span class="hl-lang-tag">${isBn ? 'বাংলা অনুবাদ' : 'Bangla'}</span>
        <p class="hl-bn">${esc(bnEntry.text)}</p>
      </div>`;
    } else if (bnLoading) {
      bnHtml = `<p class="hl-bn-note muted">${isBn ? 'বাংলা অনুবাদ লোড হচ্ছে…' : 'Loading Bangla translation…'}</p>`;
    } else if (bnEntry?.unavailable) {
      bnHtml = `<p class="hl-bn-note muted">${isBn ? 'এই হাদিস নম্বরের যাচাইকৃত বাংলা অনুবাদ পাওয়া যায়নি (কোনো ভুয়া বা আরবি অনুবাদ দেখানো হয়নি)।' : 'Verified Bangla translation unavailable for this narration number.'}</p>`;
    } else if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      bnHtml = `<p class="hl-bn-note muted">${isBn ? 'অফলাইন: বাংলা অনুবাদ লোড করতে ইন্টারনেট সংযোগ প্রয়োজন।' : 'Offline: connect once to cache Bangla translation.'}</p>`;
    }
  }

  const enShouldShow = showEn || (showBn && (!bnSupported || bnEntry?.unavailable));

  return `<article class="hl-card" data-hl-id="${esc(h.id)}">
    <div class="hl-card-head">
      <div class="hl-ref">
        <strong>${esc(colName)} #${esc(h.hadithnumber)}</strong>
        ${h.grade ? `<span class="hl-grade">${esc(h.grade)}</span>` : ''}
        ${bnEntry?.grade && !h.grade ? `<span class="hl-grade">${esc(bnEntry.grade)}</span>` : ''}
      </div>
      <div class="hl-acts">
        <button type="button" class="rd-act-btn" data-hl="copy" data-id="${esc(h.id)}">${isBn ? 'কপি' : 'Copy'}</button>
        <button type="button" class="rd-act-btn" data-hl="share" data-id="${esc(h.id)}">${isBn ? 'শেয়ার' : 'Share'}</button>
        <button type="button" class="rd-act-btn rd-act-star${bm ? ' is-bm' : ''}" data-hl="bm" data-id="${esc(h.id)}" aria-label="${isBn ? 'সংরক্ষণ' : 'Bookmark'}">${bm ? '★' : '☆'}</button>
      </div>
    </div>
    ${h.arabic ? `<p class="hl-ar" lang="ar" dir="rtl">${esc(h.arabic)}</p>` : ''}
    ${bnHtml}
    ${enShouldShow && h.english ? `<div class="hl-en-block" lang="en">
      ${st.langMode === 'both' ? '<span class="hl-lang-tag">English</span>' : ''}
      <p class="hl-en">${esc(h.english)}</p>
    </div>` : ''}
    <p class="hl-src muted">${isBn
      ? 'উৎস: আরবি ও ইংরেজি (UmmahAPI) · বাংলা অনুবাদ (fawazahmed0/hadith-api, যাচাইকৃত ইউনিকোড)।'
      : 'Source: Arabic & English (UmmahAPI) · Bangla translation (fawazahmed0/hadith-api, verified Bengali script).'}</p>
  </article>`;
}

export function hadithLibraryView() {
  const lang = ctxRef?.lang || 'en';
  const isBn = lang === 'bn';
  const list = st.collections || FALLBACK_COLLECTIONS;
  const bms = readBms();

  const headerNote = `<p class="kn-intro">${isBn
    ? 'UmmahAPI ও fawazahmed0/hadith-api থেকে ১০টি আন্তর্জাতিক হাদিস গ্রন্থ — বুখারী, মুসলিম, আবু দাউদ, তিরমিযী, ইবনে মাজাহ, নাসাঈ ও মুয়াত্তা মালিকের যাচাইকৃত বাংলা অনুবাদসহ।'
    : 'Browse 10 classical Hadith collections with verified Bangla translations (for Bukhari, Muslim, Abu Dawud, Tirmidhi, Ibn Majah, Nasai & Muwatta Malik) alongside Arabic and English.'}</p>`;

  const tabBar = `<div class="hl-top-bar">
    <div class="rd-subtabs hl-tabs" role="tablist">
      <button type="button" class="rd-tab${st.tab === 'browse' ? ' is-on' : ''}" data-hl="tab" data-tab="browse">${isBn ? 'সংকলনসমূহ (১০)' : 'Collections (10)'}</button>
      <button type="button" class="rd-tab${st.tab === 'bookmarks' ? ' is-on' : ''}" data-hl="tab" data-tab="bookmarks">${isBn ? 'সংরক্ষিত' : 'Bookmarks'}${bms.length ? ` (${num(lang, bms.length)})` : ''}</button>
    </div>
    <div class="hl-lang-seg" role="group" aria-label="${isBn ? 'অনুবাদের ভাষা' : 'Translation language'}">
      <button type="button" class="rd-seg${st.langMode === 'bn' ? ' is-on' : ''}" data-hl="lang" data-val="bn">বাংলা</button>
      <button type="button" class="rd-seg${st.langMode === 'both' ? ' is-on' : ''}" data-hl="lang" data-val="both">${isBn ? 'উভয়' : 'Both'}</button>
      <button type="button" class="rd-seg${st.langMode === 'en' ? ' is-on' : ''}" data-hl="lang" data-val="en">EN</button>
    </div>
  </div>`;

  if (st.tab === 'bookmarks') {
    const body = bms.length
      ? `<div class="hl-list">${bms.map((h) => hadithCard(h, isBn)).join('')}</div>`
      : `<div class="rd-empty-box"><h3>${isBn ? 'কোনো বুকমার্ক নেই' : 'No saved Hadith yet'}</h3><p class="muted">${isBn ? 'যেকোনো হাদিসে ★ ট্যাপ করে সংরক্ষণ করুন।' : 'Tap the star icon on any narration to save it locally.'}</p></div>`;
    return `<div id="hl-root">${headerNote}${tabBar}${body}</div>`;
  }

  if (!st.selected) {
    ensureCollections();
    return `<div id="hl-root">${headerNote}${tabBar}
      <div class="hl-col-grid">
        ${list.map((c) => {
          const hasBn = BN_SUPPORTED.has(c.key);
          return `<button type="button" class="hl-col-card" data-hl="open" data-col="${esc(c.key)}">
            <div class="hl-col-top">
              <span class="hl-col-ar qr-ar" lang="ar" dir="rtl">${esc(c.arabic_name || '')}</span>
              <span class="hl-bn-badge${hasBn ? ' is-yes' : ''}">${hasBn ? (isBn ? 'বাংলা উপলব্ধ' : 'Bangla ✓') : (isBn ? 'AR / EN' : 'AR / EN')}</span>
            </div>
            <h3>${esc(c.name)}</h3>
            <p class="muted">${num(lang, c.total_hadiths || 0)} ${isBn ? 'হাদিস' : 'narrations'}${c.author ? ` · ${esc(c.author)}` : ''}</p>
          </button>`;
        }).join('')}
      </div>
      <p class="kn-muted hl-disclaimer">${isBn
        ? 'সতর্কতা: প্রতিটি হাদিসের সহিহ/হাসান/যঈফ গ্রেড আলাদা হতে পারে। কোনো বাংলা অনুবাদ অনুপলব্ধ থাকলে আরবিকে বাংলা হিসেবে দেখানো হয় না।'
        : 'Note: Authenticity grades are shown only when explicitly supplied by the source API. Entries without verified Bengali Unicode text are never misrepresented as Bangla.'}</p>
    </div>`;
  }

  const colMeta = list.find((c) => c.key === st.selected) || { key: st.selected, name: st.selected };
  let main = '';
  if (st.listStatus === 'loading') main = `<p class="rd-status" role="status">${isBn ? 'হাদিস লোড হচ্ছে…' : 'Loading narrations…'}</p>`;
  else if (st.listStatus === 'error') main = `<div class="rd-error" role="alert"><p>${esc(st.error)}</p><button type="button" class="rd-btn" data-hl="reload">${isBn ? 'আবার চেষ্টা করুন' : 'Retry'}</button></div>`;
  else if (!st.hadiths.length) main = `<div class="rd-empty-box"><p class="muted">${isBn ? 'কোনো হাদিস পাওয়া যায়নি।' : 'No narrations matched your search.'}</p></div>`;
  else {
    main = `<div class="hl-meta-bar"><span>${esc(colMeta.name)} · ${num(lang, st.total)} ${isBn ? 'হাদিস' : 'entries'} · ${isBn ? 'পৃষ্ঠা' : 'Page'} ${num(lang, st.page)} / ${num(lang, st.totalPages)}</span>${st.offline ? `<span>${isBn ? 'অফলাইন ক্যাশ' : 'Offline cache'}</span>` : st.cached ? `<span>${isBn ? 'ক্যাশ থেকে' : 'Cached'}</span>` : ''}</div>
      <div class="hl-list">${st.hadiths.map((h) => hadithCard(h, isBn)).join('')}</div>
      <div class="hl-pager">
        <button type="button" class="rd-btn" data-hl="page" data-p="${st.page - 1}"${st.page <= 1 ? ' disabled' : ''}>‹ ${isBn ? 'পূর্ববর্তী' : 'Prev'}</button>
        <span>${num(lang, st.page)} / ${num(lang, st.totalPages)}</span>
        <button type="button" class="rd-btn" data-hl="page" data-p="${st.page + 1}"${st.page >= st.totalPages ? ' disabled' : ''}>${isBn ? 'পরবর্তী' : 'Next'} ›</button>
      </div>`;
  }

  return `<div id="hl-root">
    ${tabBar}
    <div class="hl-toolbar">
      <button type="button" class="rd-btn" data-hl="back-cols">‹ ${isBn ? 'সব গ্রন্থ' : 'Collections'}</button>
      <div class="hl-search-row">
        <input id="hl-search" type="search" value="${esc(st.search)}" placeholder="${isBn ? 'খুঁজুন (যেমন prayer, mercy)…' : 'Search narrations (e.g. prayer, mercy)…'}" aria-label="${isBn ? 'হাদিস খুঁজুন' : 'Search Hadith'}">
        <button type="button" class="rd-btn rd-btn-sm" data-hl="search">${isBn ? 'খুঁজুন' : 'Search'}</button>
      </div>
      <button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-hl="random" title="${isBn ? 'এলোমেলো পৃষ্ঠা খুলুন' : 'Jump to a random page'}">🎲 ${isBn ? 'র‍্যান্ডম' : 'Random'}</button>
    </div>
    ${main}
  </div>`;
}

function getItemById(id) {
  return st.hadiths.find((h) => h.id === id) || readBms().find((h) => h.id === id) || null;
}

function formatHadithCopy(h) {
  const bnEntry = bnCache[bnKeyFor(h)];
  const bnText = bnEntry && !bnEntry.unavailable ? bnEntry.text : '';
  return [
    h.arabic || '',
    bnText || '',
    h.english || '',
    `— ${h.collection_name || h.collection} #${h.hadithnumber}${h.grade ? ` (${h.grade})` : ''}`,
  ].filter(Boolean).join('\n\n');
}

let bound = false;
export function bindHadithLibrary() {
  if (bound) return;
  bound = true;
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-hl]');
    if (!b || b.disabled) return;
    const a = b.dataset.hl;
    const isBn = ctxRef?.lang === 'bn';
    if (a === 'tab') {
      st.tab = b.dataset.tab;
      repaintCb();
      if (st.tab === 'bookmarks') prefetchBanglaForList(readBms());
    } else if (a === 'lang') {
      st.langMode = b.dataset.val;
      writeLangPref(st.langMode);
      repaintCb();
      if (st.tab === 'bookmarks') prefetchBanglaForList(readBms());
      else if (st.hadiths.length) prefetchBanglaForList(st.hadiths);
    } else if (a === 'open') {
      loadPage(b.dataset.col, 1, '');
    } else if (a === 'back-cols') {
      st.selected = null;
      st.search = '';
      repaintCb();
    } else if (a === 'page') {
      loadPage(st.selected, Number(b.dataset.p), st.search);
      try { scrollTo({ top: 0, behavior: 'smooth' }); } catch { scrollTo(0, 0); }
    } else if (a === 'random') {
      if (!st.selected) return;
      const randPage = Math.max(1, Math.min(st.totalPages, 1 + Math.floor(Math.random() * Math.min(st.totalPages, 250))));
      loadPage(st.selected, randPage, '');
    } else if (a === 'reload') {
      loadPage(st.selected, st.page, st.search);
    } else if (a === 'search') {
      const val = document.getElementById('hl-search')?.value || '';
      loadPage(st.selected, 1, val);
    } else if (a === 'bm') {
      const h = getItemById(b.dataset.id);
      if (h) {
        const added = toggleBm(h);
        toast(added ? (isBn ? 'সংরক্ষিত হয়েছে' : 'Saved to bookmarks') : (isBn ? 'বুকমার্ক সরানো হয়েছে' : 'Removed from bookmarks'));
        repaintCb();
      }
    } else if (a === 'copy') {
      const h = getItemById(b.dataset.id);
      if (h) navigator.clipboard?.writeText(formatHadithCopy(h)).then(
        () => toast(isBn ? 'কপি হয়েছে' : 'Hadith copied'),
        () => toast(isBn ? 'কপি হয়নি' : 'Copy failed')
      );
    } else if (a === 'share') {
      const h = getItemById(b.dataset.id);
      if (!h) return;
      const txt = formatHadithCopy(h);
      if (navigator.share) navigator.share({ title: `${h.collection_name} #${h.hadithnumber}`, text: txt }).catch(() => {});
      else navigator.clipboard?.writeText(txt).then(() => toast(isBn ? 'শেয়ারের জন্য কপি হয়েছে' : 'Copied to share'), () => {});
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target?.id === 'hl-search') {
      e.preventDefault();
      loadPage(st.selected, 1, e.target.value || '');
    }
  });
}
