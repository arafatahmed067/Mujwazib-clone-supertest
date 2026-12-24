/* ==========================================================================
   MUWAZIB 0.20.1 — Daily Dua Library (UmmahAPI, 127 Duas · 27 Categories)
   Intentionally separate from Digital Tasbih and Daily Dhikr.
   - Arabic, transliteration, English meaning, exact source & reference
   - Does NOT invent Bangla meanings (cross-links to Daily Dhikr for Bangla)
   - Bookmarks, search, copy, share & offline caching
   ========================================================================== */
import { getDuaCategories, getDuasByCategory } from '../services/ummah-api.js';
import { num } from './salah.js';
import { safeSetItem } from '../services/storage.js';

const BM_KEY = 'muwazib-dua-bm-v1';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const st = {
  categories: null,
  catStatus: 'idle',
  selectedCat: null,
  selectedMeta: null,
  duas: [],
  duaStatus: 'idle',
  query: '',
  tab: 'categories', // 'categories' | 'bookmarks'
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

const isBm = (id) => readBms().some((d) => d.id === id);

function toggleBm(dua) {
  const bms = readBms();
  const idx = bms.findIndex((d) => d.id === dua.id);
  if (idx >= 0) bms.splice(idx, 1);
  else bms.unshift({ ...dua, savedAt: Date.now() });
  writeBms(bms);
  return idx < 0;
}

function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  setTimeout(() => { if (el.textContent === msg) el.textContent = ''; }, 2800);
}

export function setDuaContext(ctx, onRepaint) {
  ctxRef = ctx;
  repaintCb = onRepaint;
}

export async function ensureDuaCategories() {
  if (st.categories || st.catStatus === 'loading') return;
  st.catStatus = 'loading';
  const res = await getDuaCategories();
  if (res.ok && Array.isArray(res.data?.categories)) {
    st.categories = res.data.categories;
    st.catStatus = 'ok';
    st.offline = !!res.offline;
  } else {
    st.catStatus = 'error';
    st.error = res.offline
      ? 'You are offline and Dua categories are not cached yet.'
      : 'Could not load Dua Library right now.';
  }
  repaintCb();
}

async function openCategory(catId) {
  st.selectedCat = catId;
  st.selectedMeta = st.categories?.find((c) => c.id === catId) || { id: catId, name: catId };
  st.duaStatus = 'loading';
  st.query = '';
  st.error = '';
  repaintCb();

  const res = await getDuasByCategory(catId);
  if (st.selectedCat !== catId) return;
  if (res.ok && Array.isArray(res.data?.duas)) {
    st.duas = res.data.duas;
    st.selectedMeta = res.data.category || st.selectedMeta;
    st.cached = !!res.cached;
    st.offline = !!res.offline;
    st.duaStatus = 'ok';
  } else {
    st.duas = [];
    st.duaStatus = 'error';
    st.error = res.offline
      ? 'You are offline and this category is not cached yet.'
      : 'Could not load these duas. Please try again.';
  }
  repaintCb();
}

function duaCard(d, isBn) {
  const saved = isBm(d.id);
  const refs = [d.source, d.reference].filter((x, i, arr) => x && arr.indexOf(x) === i).join(' · ');
  return `<article class="dl-card" id="dua-${esc(d.id)}">
    <div class="dl-card-head">
      <div>
        <h3>${esc(d.title || 'Supplication')}</h3>
        ${d.repeat && d.repeat > 1 ? `<small class="muted">${isBn ? 'পাঠ সংখ্যা' : 'Repeat'}: ${num(isBn ? 'bn' : 'en', d.repeat)}×</small>` : ''}
      </div>
      <div class="hl-acts">
        <button type="button" class="rd-mini-btn" data-dl="copy" data-id="${esc(d.id)}">${isBn ? 'কপি' : 'Copy'}</button>
        <button type="button" class="rd-mini-btn" data-dl="share" data-id="${esc(d.id)}">${isBn ? 'শেয়ার' : 'Share'}</button>
        <button type="button" class="rd-mini-btn rd-star${saved ? ' is-on' : ''}" data-dl="bm" data-id="${esc(d.id)}" aria-pressed="${saved}" aria-label="${isBn ? 'বুকমার্ক' : 'Bookmark'}">${saved ? '★' : '☆'}</button>
      </div>
    </div>
    ${d.arabic ? `<p class="kn-ar dl-ar" lang="ar" dir="rtl">${esc(d.arabic)}</p>` : ''}
    ${d.transliteration ? `<p class="dl-tr">${esc(d.transliteration)}</p>` : ''}
    ${d.translation ? `<p class="dl-en" lang="en">${esc(d.translation)}</p>` : ''}
    ${refs ? `<p class="dl-ref"><b>${isBn ? 'সূত্র' : 'Reference'}:</b> ${esc(refs)}</p>` : ''}
    ${d.authenticity_note ? `<p class="dl-note muted">${esc(d.authenticity_note)}</p>` : ''}
  </article>`;
}

export function duaLibraryView() {
  const lang = ctxRef?.lang || 'en';
  const isBn = lang === 'bn';
  const bms = readBms();

  const intro = `<p class="kn-intro">${isBn
    ? 'বিভিন্ন সময়ের দৈনন্দিন দোয়া ও মুনাজাত (UmmahAPI — ২৭টি বিভাগ, ১২৭টি দোয়া)। বাংলাসহ DeenOne যিকির সংকলনের জন্য '
    : 'Categorized daily supplications from UmmahAPI (27 categories, 127 duas) with Arabic, transliteration, English meaning, and source references. Kept separate from Digital Tasbih and '}<a href="#knowledge/dhikr" class="dl-link">${isBn ? 'দৈনিক যিকির লাইব্রেরি দেখুন' : 'Daily Dhikr Library'}</a>.</p>`;

  const tabs = `<div class="rd-subtabs hl-tabs" role="tablist">
    <button type="button" class="rd-tab${st.tab === 'categories' ? ' is-on' : ''}" data-dl="tab" data-tab="categories">${isBn ? 'বিভাগসমূহ' : 'Categories'}</button>
    <button type="button" class="rd-tab${st.tab === 'bookmarks' ? ' is-on' : ''}" data-dl="tab" data-tab="bookmarks">${isBn ? 'সংরক্ষিত দোয়া' : 'Saved Duas'}${bms.length ? ` (${num(lang, bms.length)})` : ''}</button>
  </div>`;

  if (st.tab === 'bookmarks') {
    const body = bms.length
      ? `<div class="hl-list">${bms.map((d) => duaCard(d, isBn)).join('')}</div>`
      : `<div class="rd-empty-box"><h3>${isBn ? 'কোনো দোয়া সংরক্ষিত নেই' : 'No saved duas yet'}</h3><p class="muted">${isBn ? 'যেকোনো দোয়ার পাশে ★ ট্যাপ করে সংরক্ষণ করুন।' : 'Tap the star icon on any dua to keep it here.'}</p></div>`;
    return `<div id="dl-root">${intro}${tabs}${body}</div>`;
  }

  if (!st.selectedCat) {
    ensureDuaCategories();
    if (st.catStatus === 'loading' && !st.categories) {
      return `<div id="dl-root">${intro}${tabs}<p class="rd-status" role="status">${isBn ? 'দোয়ার বিভাগ লোড হচ্ছে…' : 'Loading dua categories…'}</p></div>`;
    }
    if (st.catStatus === 'error' && !st.categories) {
      return `<div id="dl-root">${intro}${tabs}<div class="rd-error" role="alert"><p>${esc(st.error)}</p><button type="button" class="rd-btn" data-dl="retry-cats">${isBn ? 'আবার চেষ্টা করুন' : 'Retry'}</button></div></div>`;
    }
    const cats = st.categories || [];
    return `<div id="dl-root">${intro}${tabs}
      <div class="dl-cat-grid">
        ${cats.map((c) => `<button type="button" class="dl-cat-card" data-dl="cat" data-cat="${esc(c.id)}">
          <div class="dl-cat-top">
            <h3>${esc(c.name)}</h3>
            <span class="muted">${num(lang, c.count || 0)}</span>
          </div>
          <p class="muted">${esc(c.description || '')}</p>
        </button>`).join('')}
      </div>
      <p class="kn-muted hl-disclaimer">${isBn ? 'নোট: এই সংকলনে আরবি, উচ্চারণ ও ইংরেজি অর্থ রয়েছে। যাচাইকৃত বাংলা অনুবাদের অভাবে কৃত্রিম বাংলা অর্থ তৈরি করা হয়নি।' : 'Note: UmmahAPI supplies Arabic, transliteration, and English meaning for this library; references are displayed exactly as provided.'}</p>
    </div>`;
  }

  const q = st.query.trim().toLowerCase();
  const filtered = q
    ? st.duas.filter((d) => [d.title, d.arabic, d.transliteration, d.translation, d.source, d.reference].join(' ').toLowerCase().includes(q))
    : st.duas;

  let main = '';
  if (st.duaStatus === 'loading') main = `<p class="rd-status" role="status">${isBn ? 'দোয়া লোড হচ্ছে…' : 'Loading duas…'}</p>`;
  else if (st.duaStatus === 'error') main = `<div class="rd-error" role="alert"><p>${esc(st.error)}</p><button type="button" class="rd-btn" data-dl="cat" data-cat="${esc(st.selectedCat)}">${isBn ? 'আবার চেষ্টা করুন' : 'Retry'}</button></div>`;
  else if (!filtered.length) main = `<div class="rd-empty-box"><p class="muted">${isBn ? 'কোনো দোয়া পাওয়া যায়নি।' : 'No duas matched your search.'}</p></div>`;
  else main = `<div class="hl-list">${filtered.map((d) => duaCard(d, isBn)).join('')}</div>`;

  return `<div id="dl-root">${tabs}
    <div class="hl-toolbar">
      <button type="button" class="rd-btn" data-dl="back-cats">‹ ${isBn ? 'সব বিভাগ' : 'Categories'}</button>
      <div class="hl-search-row">
        <input id="dl-search" type="search" value="${esc(st.query)}" placeholder="${isBn ? 'এই বিভাগে খুঁজুন…' : 'Search within category…'}" aria-label="${isBn ? 'দোয়া খুঁজুন' : 'Search duas'}">
      </div>
    </div>
    <h2 class="dl-cat-heading">${esc(st.selectedMeta?.name || st.selectedCat)} <small class="muted">(${num(lang, st.duas.length)})</small></h2>
    ${main}
  </div>`;
}

function getDuaById(id) {
  return st.duas.find((d) => String(d.id) === String(id)) || readBms().find((d) => String(d.id) === String(id)) || null;
}

function formatDuaCopy(d) {
  const ref = [d.source, d.reference].filter(Boolean).join(' · ');
  return [d.title, d.arabic, d.transliteration, d.translation, ref ? `Reference: ${ref}` : ''].filter(Boolean).join('\n\n');
}

let bound = false;
export function bindDuaLibrary() {
  if (bound) return;
  bound = true;

  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-dl]');
    if (!b) return;
    const a = b.dataset.dl;
    const isBn = ctxRef?.lang === 'bn';

    if (a === 'tab') {
      st.tab = b.dataset.tab;
      repaintCb();
    } else if (a === 'retry-cats') {
      st.catStatus = 'idle';
      st.categories = null;
      ensureDuaCategories();
    } else if (a === 'cat') {
      openCategory(b.dataset.cat);
    } else if (a === 'back-cats') {
      st.selectedCat = null;
      st.query = '';
      repaintCb();
    } else if (a === 'bm') {
      const d = getDuaById(b.dataset.id);
      if (d) {
        const added = toggleBm(d);
        toast(added ? (isBn ? 'দোয়া সংরক্ষিত হয়েছে' : 'Dua saved') : (isBn ? 'বুকমার্ক সরানো হয়েছে' : 'Removed from saved duas'));
        repaintCb();
      }
    } else if (a === 'copy') {
      const d = getDuaById(b.dataset.id);
      if (d) navigator.clipboard?.writeText(formatDuaCopy(d)).then(
        () => toast(isBn ? 'দোয়া কপি হয়েছে' : 'Dua copied'),
        () => toast(isBn ? 'কপি করা যায়নি' : 'Copy failed')
      );
    } else if (a === 'share') {
      const d = getDuaById(b.dataset.id);
      if (!d) return;
      const txt = formatDuaCopy(d);
      if (navigator.share) navigator.share({ title: d.title || 'Daily Dua', text: txt }).catch(() => {});
      else navigator.clipboard?.writeText(txt).then(() => toast(isBn ? 'শেয়ারের জন্য কপি হয়েছে' : 'Copied to share'), () => {});
    }
  });

  document.addEventListener('input', (e) => {
    if (e.target?.id === 'dl-search') {
      st.query = e.target.value;
      const listEl = document.querySelector('#dl-root .hl-list');
      if (listEl) {
        const isBn = ctxRef?.lang === 'bn';
        const q = st.query.trim().toLowerCase();
        const filtered = q
          ? st.duas.filter((d) => [d.title, d.arabic, d.transliteration, d.translation, d.source, d.reference].join(' ').toLowerCase().includes(q))
          : st.duas;
        listEl.innerHTML = filtered.map((d) => duaCard(d, isBn)).join('');
      }
    }
  });
}
