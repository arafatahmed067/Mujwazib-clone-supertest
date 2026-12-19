import { SURAHS, surah } from '../quran/surahs.js';
import { searchSurahs } from '../quran/logic.js';
import { loadSurah } from './store.js';
import {
  getLastRead,
  setLastRead,
  getBookmarks,
  isBookmarked,
  toggleBookmark,
  getReaderPrefs,
  setReaderPref,
  loadSurahWords,
} from './progress.js';

/* Reader state only. Audio state lives in js/quran/ and is never touched from here. */
const STEPS = {
  ar: ['1.3rem', '1.6rem', '1.95rem', '2.3rem', '2.7rem'],
  bn: ['0.95rem', '1.05rem', '1.15rem', '1.3rem', '1.45rem'],
};
const initPrefs = getReaderPrefs();
const reader = {
  query: '',
  surah: null,
  status: 'idle',
  error: '',
  verses: null,
  wbw: null,
  wbwStatus: 'idle',
  ar: 2,
  bn: 1,
  showTranslit: initPrefs.showTranslit,
  showWords: initPrefs.showWords,
  targetAyah: null,
  ctrl: null,
  wbwCtrl: null,
};
let repaint = () => {}, lastCtx = null, obs = null;

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (lang, n) => Number(n).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB', { useGrouping: false });
const typeKey = (s) => (s.type === 'Makki' ? 'makki' : 'madani');

export function initReading(paint) {
  repaint = paint;
}

function toTop() {
  document.getElementById('rd-wrap')?.scrollIntoView({ block: 'start' });
}

function scrollToAyah(ayah) {
  if (!ayah) return;
  requestAnimationFrame(() => {
    const el = document.getElementById(`ayah-${ayah}`);
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el.classList.add('is-flash');
      setTimeout(() => el.classList.remove('is-flash'), 1600);
    }
  });
}

function watchReadingScroll(n) {
  obs?.disconnect();
  if (typeof IntersectionObserver !== 'function') return;
  const list = document.querySelectorAll('.rd-ayah[data-ayah]');
  if (!list.length) return;
  let timer = 0;
  obs = new IntersectionObserver(
    (entries) => {
      const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (!visible) return;
      const ay = Number(visible.target.dataset.ayah);
      if (!ay) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (reader.surah === n) {
          setLastRead(n, ay);
          document.querySelectorAll('.rd-ayah.is-last').forEach((el) => el.classList.remove('is-last'));
          visible.target.classList.add('is-last');
        }
      }, 650);
    },
    { rootMargin: '-25% 0px -55% 0px', threshold: 0.1 }
  );
  list.forEach((el) => obs.observe(el));
}

function resumeAndBookmarksHtml({ lang }) {
  const isBn = lang === 'bn';
  const last = getLastRead();
  const bms = getBookmarks();
  let html = '';

  if (last) {
    const s = surah(last.surah);
    if (s) {
      html += `<div class="rd-resume-card">
        <div>
          <small>${isBn ? 'যেখানে শেষ করেছিলেন' : 'Continue reading'}</small>
          <b>${num(lang, s.n)}. ${esc(s.tr)} · ${isBn ? 'আয়াত' : 'Ayah'} ${num(lang, last.ayah)}</b>
        </div>
        <button type="button" class="rd-btn primary" data-rd="jump" data-surah="${s.n}" data-ayah="${last.ayah}">${isBn ? 'চালিয়ে যান →' : 'Resume →'}</button>
      </div>`;
    }
  }

  if (bms.length) {
    html += `<details class="rd-bm-box"${bms.length <= 5 ? ' open' : ''}>
      <summary>${isBn ? 'বুকমার্ক' : 'Bookmarks'} (${num(lang, bms.length)})</summary>
      <ul class="rd-bm-list">${bms
        .map((b) => {
          const s = surah(b.surah);
          if (!s) return '';
          return `<li>
            <button type="button" class="rd-bm-jump" data-rd="jump" data-surah="${b.surah}" data-ayah="${b.ayah}">
              <b>${num(lang, s.n)}. ${esc(s.tr)}</b> · ${isBn ? 'আয়াত' : 'Ayah'} ${num(lang, b.ayah)}
            </button>
            <button type="button" class="rd-bm-del" data-rd="bm" data-surah="${b.surah}" data-ayah="${b.ayah}" aria-label="${isBn ? 'বুকমার্ক মুছুন' : 'Remove bookmark'}">✕</button>
          </li>`;
        })
        .join('')}</ul>
    </details>`;
  }
  return html;
}

function resultsHtml({ t, lang }) {
  const list = searchSurahs(SURAHS, reader.query);
  return (
    `<p class="muted rd-count">${num(lang, list.length)} / ${num(lang, 114)} ${esc(t('surahs'))}</p>` +
    (list.length
      ? `<ul class="qr-list">${list
          .map(
            (s) =>
              `<li><button class="qr-item" data-rd="open" data-surah="${s.n}"><span class="qr-no">${num(lang, s.n)}</span><span class="qr-names"><b>${esc(s.tr)}</b><small>${esc(s.en)} · ${num(lang, s.ayahs)} ${esc(t('ayahs'))} · ${esc(t(typeKey(s)))}</small></span><span class="qr-ar" lang="ar" dir="rtl">${s.ar}</span></button></li>`
          )
          .join('')}</ul>`
      : `<p class="qr-empty">${esc(t('noResults'))}</p>`)
  );
}

function indexBody(ctx) {
  lastCtx = ctx;
  const { t } = ctx;
  return (
    `<div class="rd" id="rd-wrap">` +
    resumeAndBookmarksHtml(ctx) +
    `<div class="qr-search"><input id="rd-search" type="search" value="${esc(reader.query)}" aria-label="${esc(t('search'))}" placeholder="${esc(t('searchHint'))}" autocomplete="off" enterkeyhint="search"></div>` +
    `<div id="rd-results">${resultsHtml(ctx)}</div>` +
    `<p class="muted rd-hint">${esc(t('readHint'))}</p></div>`
  );
}

const sizeControl = (t, kind, label) => {
  const i = reader[kind], max = STEPS[kind].length - 1;
  return (
    `<div class="rd-size" role="group" aria-label="${esc(t(label))}"><span>${esc(t(label))}</span>` +
    `<button id="rd-f-${kind}-dn" data-rd="font" data-kind="${kind}" data-step="-1" aria-label="${esc(t('readSmaller'))}: ${esc(t(label))}"${i === 0 ? ' disabled' : ''}>A−</button>` +
    `<button id="rd-f-${kind}-up" data-rd="font" data-kind="${kind}" data-step="1" aria-label="${esc(t('readLarger'))}: ${esc(t(label))}"${i === max ? ' disabled' : ''}>A+</button></div>`
  );
};

function header(ctx, n, s) {
  const { t, lang } = ctx;
  const isBn = lang === 'bn';
  return (
    `<header class="rd-bar">` +
    `<div class="rd-bar-row"><button id="rd-back" class="rd-btn" data-rd="index" aria-label="${esc(t('readBack'))}">←<span class="rd-back-text"> ${esc(t('readBack'))}</span></button>` +
    `<h2 class="rd-bar-title">${num(lang, n)}. ${esc(s.tr)}</h2>` +
    `<div class="rd-pn" role="group" aria-label="${esc(t('readPrev'))}"><button id="rd-prev" class="rd-btn" data-rd="go" data-step="-1"${n <= 1 ? ' disabled' : ''} aria-label="${esc(t('readPrev'))}">‹</button>` +
    `<button id="rd-next" class="rd-btn" data-rd="go" data-step="1"${n >= 114 ? ' disabled' : ''} aria-label="${esc(t('readNext'))}">›</button></div></div>` +
    `<div class="rd-tools-row">` +
    `<div class="rd-sizes">${sizeControl(t, 'ar', 'readArabic')}${sizeControl(t, 'bn', 'readBangla')}</div>` +
    `<div class="rd-toggles">` +
    `<button type="button" class="rd-chip" data-rd="toggle-tr" aria-pressed="${reader.showTranslit}">${isBn ? 'উচ্চারণ (EN)' : 'Translit'}</button>` +
    `<button type="button" class="rd-chip" data-rd="toggle-wbw" aria-pressed="${reader.showWords}">${isBn ? 'শব্দে শব্দে' : 'Word-by-word'}</button>` +
    `</div></div></header>` +
    `<div class="rd-intro"><p class="qr-ar rd-title-ar" lang="ar" dir="rtl">${s.ar}</p>` +
    `<p class="muted">${esc(s.en)} · ${num(lang, s.ayahs)} ${esc(t('ayahs'))} · ${esc(t(typeKey(s)))}</p>` +
    `<p class="rd-accuracy-note">${isBn ? 'নোট: সম্পূর্ণ ৬,২৩৬ আয়াতের স্কলার-যাচাইকৃত বাংলা লিপ্যন্তর উচ্চারণের কোনো নির্ভুল ফ্রি API নেই; ভুল উচ্চারণ এড়াতে Quran.com v4-এর প্রামাণ্য উসমানি আরবি, ফোনেটিক ট্রান্সলিটারেশন, শব্দে শব্দে বাংলা অর্থ ও যাচাইকৃত বাংলা অনুবাদ দেখানো হচ্ছে।' : 'Accuracy note: No free public API currently carries scholar-verified Bengali-script phonetic pronunciation for all 6,236 ayahs. To avoid Tajweed errors, MUWAZIB displays verified Uthmani Arabic, Quran.com v4 phonetic transliteration, word-by-word Bangla meaning, and verified Bangla translation.'}</p>` +
    `</div>`
  );
}

function surahBody(ctx) {
  const { t, lang } = ctx, n = reader.surah, s = surah(n), isBn = lang === 'bn';
  const last = getLastRead();
  const wMap = new Map((reader.wbw || []).map((x) => [x.ayah, x.words]));
  let main = '';

  if (reader.status === 'loading') main = `<p class="rd-status" role="status">${esc(t('readLoading'))}</p>`;
  else if (reader.status === 'error') main = `<div class="rd-error" role="alert"><p>${esc(t(reader.error))}</p><button id="rd-retry" class="rd-btn" data-rd="retry">${esc(t('retry'))}</button></div>`;
  else if (reader.status === 'ok') {
    main =
      `<ol class="rd-ayahs" style="--ar:${STEPS.ar[reader.ar]};--bn:${STEPS.bn[reader.bn]}">` +
      reader.verses
        .map((v) => {
          const bm = isBookmarked(n, v.ayah);
          const isLast = last && last.surah === n && last.ayah === v.ayah;
          const words = wMap.get(v.ayah) || [];
          const trLine = reader.showTranslit && words.length ? words.map((w) => w[1]).filter(Boolean).join(' ') : '';
          const wbwHtml =
            reader.showWords && words.length
              ? `<div class="rd-wbw">${words
                  .map(
                    ([ar, tr, bn]) =>
                      `<span class="rd-w"><b lang="ar" dir="rtl">${esc(ar)}</b>${tr ? `<em class="rd-w-tr">${esc(tr)}</em>` : ''}${bn ? `<small lang="bn">${esc(bn)}</small>` : ''}</span>`
                  )
                  .join('')}</div>`
              : '';
          return `<li class="rd-ayah${isLast ? ' is-last' : ''}${bm ? ' is-bm' : ''}" id="ayah-${v.ayah}" data-ayah="${v.ayah}">
            <div class="rd-ayah-head">
              <span class="rd-no">${num(lang, v.ayah)}</span>
              <div class="rd-ayah-acts">
                <button type="button" class="rd-mini-btn${isLast ? ' is-on' : ''}" data-rd="mark-last" data-surah="${n}" data-ayah="${v.ayah}" title="${isBn ? 'এখানে পড়া শেষ করেছি' : 'Mark last read'}" aria-label="${isBn ? 'শেষ পড়া আয়াত চিহ্নিত করুন' : 'Mark as last read'}">${isLast ? (isBn ? 'সর্বশেষ পড়া' : 'Last read') : (isBn ? 'চিহ্নিত করুন' : 'Mark read')}</button>
                <button type="button" class="rd-mini-btn rd-star${bm ? ' is-on' : ''}" data-rd="bm" data-surah="${n}" data-ayah="${v.ayah}" aria-pressed="${bm}" aria-label="${isBn ? 'বুকমার্ক' : 'Bookmark'}">${bm ? '★' : '☆'}</button>
              </div>
            </div>
            <p class="rd-ar qr-ar" lang="ar" dir="rtl">${esc(v.arabic)}</p>
            ${trLine ? `<p class="rd-tr">${esc(trLine)}</p>` : ''}
            ${wbwHtml}
            <p class="rd-bn" lang="bn">${esc(v.bangla)}</p>
          </li>`;
        })
        .join('') +
      `</ol>` +
      `<div role="group" class="rd-pn rd-end" aria-label="${esc(t('readPrev'))}"><button class="rd-btn" data-rd="go" data-step="-1"${n <= 1 ? ' disabled' : ''}>‹ ${esc(t('readPrev'))}</button><button class="rd-btn" data-rd="go" data-step="1"${n >= 114 ? ' disabled' : ''}>${esc(t('readNext'))} ›</button></div>` +
      `<p class="rd-credit">${esc(t('readCredit'))} · Word-by-word & transliteration: Quran.com v4 API</p>`;
    queueMicrotask(() => {
      watchReadingScroll(n);
      if (reader.targetAyah) {
        const ay = reader.targetAyah;
        reader.targetAyah = null;
        scrollToAyah(ay);
      }
    });
  }
  return `<div class="rd" id="rd-wrap">${header(ctx, n, s)}${main}</div>`;
}

export function readBody(ctx) {
  lastCtx = ctx;
  return reader.surah ? surahBody(ctx) : indexBody(ctx);
}

function errorKey(err) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'readOffline';
  return String(err?.message || '').startsWith('invalid:') ? 'readInvalid' : 'readNetwork';
}

async function ensureWords(n) {
  if (!reader.showTranslit && !reader.showWords) return;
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

async function openSurah(n, ayah = null) {
  if (!Number.isInteger(n) || n < 1 || n > 114) return;
  obs?.disconnect();
  reader.ctrl?.abort();
  reader.wbwCtrl?.abort();
  const c = new AbortController();
  reader.ctrl = c;
  Object.assign(reader, { surah: n, status: 'loading', error: '', verses: null, wbw: null, targetAyah: ayah });
  repaint();
  if (!ayah) toTop();
  try {
    const verses = await loadSurah(n, c.signal);
    if (reader.surah !== n || c.signal.aborted) return;
    Object.assign(reader, { verses, status: 'ok' });
    setLastRead(n, ayah || getLastRead()?.surah === n ? ayah || getLastRead().ayah : 1);
    repaint();
    ensureWords(n);
  } catch (err) {
    if (c.signal.aborted || reader.surah !== n) return;
    Object.assign(reader, { status: 'error', error: errorKey(err) });
    repaint();
  }
}

export function readClick(e) {
  const b = e.target.closest('[data-rd]');
  if (!b || b.disabled) return;
  const a = b.dataset.rd;
  if (a === 'open') openSurah(Number(b.dataset.surah));
  else if (a === 'jump') openSurah(Number(b.dataset.surah), Number(b.dataset.ayah));
  else if (a === 'go' && reader.surah) openSurah(reader.surah + Number(b.dataset.step));
  else if (a === 'retry' && reader.surah) openSurah(reader.surah);
  else if (a === 'index') {
    obs?.disconnect();
    reader.ctrl?.abort();
    reader.wbwCtrl?.abort();
    Object.assign(reader, { surah: null, status: 'idle', verses: null, wbw: null, error: '' });
    repaint();
    toTop();
  } else if (a === 'font') {
    const k = b.dataset.kind, max = STEPS[k].length - 1;
    reader[k] = Math.min(max, Math.max(0, reader[k] + Number(b.dataset.step)));
    repaint();
  } else if (a === 'bm') {
    toggleBookmark(Number(b.dataset.surah), Number(b.dataset.ayah));
    repaint();
  } else if (a === 'mark-last') {
    setLastRead(Number(b.dataset.surah), Number(b.dataset.ayah));
    repaint();
  } else if (a === 'toggle-tr') {
    reader.showTranslit = !reader.showTranslit;
    setReaderPref('showTranslit', reader.showTranslit);
    repaint();
    if (reader.showTranslit && reader.surah && !reader.wbw) ensureWords(reader.surah);
  } else if (a === 'toggle-wbw') {
    reader.showWords = !reader.showWords;
    setReaderPref('showWords', reader.showWords);
    repaint();
    if (reader.showWords && reader.surah && !reader.wbw) ensureWords(reader.surah);
  }
}

export function readInput(e) {
  if (e.target.id !== 'rd-search') return;
  reader.query = e.target.value;
  const box = document.getElementById('rd-results');
  if (box && lastCtx) box.innerHTML = resultsHtml(lastCtx);
}
