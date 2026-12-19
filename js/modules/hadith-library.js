/* ==========================================================================
   MUWAZIB 0.20.0 — Global Hadith Collections Browser (UmmahAPI)
   Secondary expansion alongside MUWAZIB's primary HadeethEnc JSON dataset.
   - Arabic + English ONLY (never manufactures Bangla translations)
   - Authenticity grade shown ONLY when returned by the API
   - Collection-specific numbering kept explicit (never mixed silently)
   - Local bookmarks stored separately (never mutates primary dataset)
   ========================================================================== */
import { getHadithCollections, getHadithPage } from '../services/ummah-api.js';
import { num } from './salah.js';

const BM_KEY = 'muwazib-ummah-hadith-bm-v1';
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

const st = {
  collections: null,
  colStatus: 'idle',
  selected: null,
  page: 1,
  limit: 12,
  search: '',
  tab: 'browse', // 'browse' | 'bookmarks'
  hadiths: [],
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
  try { localStorage.setItem(BM_KEY, JSON.stringify(arr.slice(0, 200))); } catch { /* ignore */ }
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
    st.hadiths = Array.isArray(res.data.hadiths) ? res.data.hadiths : [];
    st.total = res.data.total || st.hadiths.length;
    st.totalPages = res.data.total_pages || 1;
    st.cached = !!res.cached;
    st.offline = !!res.offline;
    st.listStatus = 'ok';
  } else {
    st.hadiths = [];
    st.listStatus = 'error';
    st.error = res.offline
      ? 'You are offline and this page has not been cached yet.'
      : 'Could not load Hadith collection right now. Please retry.';
  }
  repaintCb();
}

function hadithCard(h, isBn) {
  const saved = isBm(h.id);
  const colName = h.collection_name || h.collection || '';
  const ref = `${colName} #${h.hadithnumber}`;
  return `<article class="hl-card" id="hl-${esc(h.id)}">
    <div class="hl-card-head">
      <div>
        <strong>${esc(ref)}</strong>
        ${h.grade ? `<span class="hl-grade">${esc(h.grade)}</span>` : `<span class="hl-grade is-none">${isBn ? 'গ্রেড উল্লেখ নেই' : 'Grade not supplied'}</span>`}
      </div>
      <div class="hl-acts">
        <button type="button" class="rd-mini-btn" data-hl="copy" data-id="${esc(h.id)}">${isBn ? 'কপি' : 'Copy'}</button>
        <button type="button" class="rd-mini-btn" data-hl="share" data-id="${esc(h.id)}">${isBn ? 'শেয়ার' : 'Share'}</button>
        <button type="button" class="rd-mini-btn rd-star${saved ? ' is-on' : ''}" data-hl="bm" data-id="${esc(h.id)}" aria-pressed="${saved}" aria-label="Bookmark">${saved ? '★' : '☆'}</button>
      </div>
    </div>
    ${h.arabic ? `<p class="kn-ar hl-ar" lang="ar" dir="rtl">${esc(h.arabic)}</p>` : ''}
    ${h.english ? `<p class="hl-en" lang="en">${esc(h.english)}</p>` : ''}
    <p class="hl-src">${isBn ? 'সূত্র: UmmahAPI · শুধুমাত্র আরবি ও ইংরেজি (যাচাইহীন বাংলা অনুবাদ যোগ করা হয়নি)।' : 'Source: UmmahAPI · Arabic & English text · Collection numbering preserved as supplied.'}</p>
  </article>`;
}

export function hadithLibraryView() {
  const lang = ctxRef?.lang || 'en';
  const isBn = lang === 'bn';
  const list = st.collections || FALLBACK_COLLECTIONS;
  const bms = readBms();

  const headerNote = `<p class="kn-intro">${isBn
    ? 'প্রাথমিক HadeethEnc সংকলন (বাংলাসহ ৩০০+ হাদিস) অপরিবর্তিত রেখে UmmahAPI থেকে ১০টি আন্তর্জাতিক হাদিস গ্রন্থ এখানে যুক্ত করা হয়েছে। এগুলো শুধুমাত্র আরবি ও ইংরেজিতে প্রদর্শিত।'
    : 'Browse 10 classical Hadith collections via UmmahAPI alongside MUWAZIB’s primary verified HadeethEnc dataset. Texts appear in Arabic and English with collection-specific numbering.'}</p>`;

  const tabBar = `<div class="rd-subtabs hl-tabs" role="tablist">
    <button type="button" class="rd-tab${st.tab === 'browse' ? ' is-on' : ''}" data-hl="tab" data-tab="browse">${isBn ? 'সংকলনসমূহ (১০)' : 'Collections (10)'}</button>
    <button type="button" class="rd-tab${st.tab === 'bookmarks' ? ' is-on' : ''}" data-hl="tab" data-tab="bookmarks">${isBn ? 'সংরক্ষিত' : 'Bookmarks'}${bms.length ? ` (${num(lang, bms.length)})` : ''}</button>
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
        ${list.map((c) => `<button type="button" class="hl-col-card" data-hl="open" data-col="${esc(c.key)}">
          <div class="hl-col-top">
            <span class="hl-col-ar qr-ar" lang="ar" dir="rtl">${esc(c.arabic_name || '')}</span>
            <small class="muted">${num(lang, c.total_hadiths || 0)} ${isBn ? 'হাদিস' : 'narrations'}</small>
          </div>
          <h3>${esc(c.name)}</h3>
          <p class="muted">${esc(c.author || '')}${c.reliability ? ` · ${esc(c.reliability)}` : ''}</p>
        </button>`).join('')}
      </div>
      <p class="kn-muted hl-disclaimer">${isBn
        ? 'সতর্কতা: প্রতিটি হাদিসের সহিহ/হাসান/যঈফ গ্রেড আলাদা হতে পারে। API থেকে সরাসরি প্রাপ্ত গ্রেড ছাড়া কোনো গ্রেড অনুমান করে দেখানো হয় না।'
        : 'Note: Individual narrations within a collection may vary in grading. Authenticity grades are shown only when explicitly returned by the API.'}</p>
    </div>`;
  }

  const colMeta = list.find((c) => c.key === st.selected) || { key: st.selected, name: st.selected };
  let main = '';
  if (st.listStatus === 'loading') main = `<p class="rd-status" role="status">${isBn ? 'হাদিস লোড হচ্ছে…' : 'Loading narrations…'}</p>`;
  else if (st.listStatus === 'error') main = `<div class="rd-error" role="alert"><p>${esc(st.error)}</p><button type="button" class="rd-btn" data-hl="reload">${isBn ? 'আবার চেষ্টা করুন' : 'Retry'}</button></div>`;
  else if (!st.hadiths.length) main = `<div class="rd-empty-box"><p class="muted">${isBn ? 'কোনো হাদিস পাওয়া যায়নি।' : 'No narrations matched your search.'}</p></div>`;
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
        <input id="hl-search" type="search" value="${esc(st.search)}" placeholder="${isBn ? 'ইংরেজিতে খুঁজুন (যেমন prayer, mercy)…' : 'Search narrations (e.g. prayer, mercy)…'}" aria-label="Search Hadith">
        <button type="button" class="rd-btn rd-btn-sm" data-hl="search">${isBn ? 'খুঁজুন' : 'Search'}</button>
      </div>
    </div>
    ${main}
  </div>`;
}

function getItemById(id) {
  return st.hadiths.find((h) => h.id === id) || readBms().find((h) => h.id === id) || null;
}

function formatHadithCopy(h) {
  return [
    h.arabic || '',
    h.english || '',
    `— ${h.collection_name || h.collection} #${h.hadithnumber}${h.grade ? ` (${h.grade})` : ''} · UmmahAPI`,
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
    } else if (a === 'open') {
      loadPage(b.dataset.col, 1, '');
    } else if (a === 'back-cols') {
      st.selected = null;
      st.search = '';
      repaintCb();
    } else if (a === 'page') {
      loadPage(st.selected, Number(b.dataset.p), st.search);
      try { scrollTo({ top: 0, behavior: 'smooth' }); } catch { scrollTo(0, 0); }
    } else if (a === 'reload') {
      loadPage(st.selected, st.page, st.search);
    } else if (a === 'search') {
      const val = document.getElementById('hl-search')?.value || '';
      loadPage(st.selected, 1, val);
    } else if (a === 'bm') {
      const h = getItemById(b.dataset.id);
      if (h) {
        const added = toggleBm(h);
        toast(added ? (isBn ? 'সংরক্ষিত হয়েছে' : 'Saved to bookmarks') : (isBn ? 'বুকমার্ক সরানো হয়েছে' : 'Removed from bookmarks'));
        repaintCb();
      }
    } else if (a === 'copy') {
      const h = getItemById(b.dataset.id);
      if (h) navigator.clipboard?.writeText(formatHadithCopy(h)).then(
        () => toast(isBn ? 'কপি হয়েছে' : 'Hadith copied'),
        () => toast(isBn ? 'কপি হয়নি' : 'Copy failed')
      );
    } else if (a === 'share') {
      const h = getItemById(b.dataset.id);
      if (!h) return;
      const txt = formatHadithCopy(h);
      if (navigator.share) navigator.share({ title: `${h.collection_name} #${h.hadithnumber}`, text: txt }).catch(() => {});
      else navigator.clipboard?.writeText(txt).then(() => toast(isBn ? 'শেয়ারের জন্য কপি হয়েছে' : 'Copied to share'), () => {});
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target?.id === 'hl-search') {
      e.preventDefault();
      loadPage(st.selected, 1, e.target.value || '');
    }
  });
}
