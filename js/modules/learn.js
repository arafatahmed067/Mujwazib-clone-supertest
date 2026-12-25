import { safeSetItem } from '../services/storage.js';
/* Activities: the one place for learning playlists (Quran learning and Salah learning).

   Routes (the location hash is the single source of truth, like Knowledge):
     #activities                         all playlists
     #activities/<set>/<playlist>        one playlist, resumes the last video watched
     #activities/<set>/<playlist>/<id>   one playlist at a given video
   Choosing a video rewrites the last segment with replaceState, so Back always returns to the playlist list
   instead of stepping through every video.

   Data: js/playlists/*.js (manually maintained local video catalogue)
   Playback: modules/learn-player.js on top of services/youtube-player.js (official IFrame Player). */
import quranList from '../playlists/quran-playlists.js';
import salahList from '../playlists/salah-playlists.js';
import videoConfig from '../playlists/tutorial-videos.js';
import { buildCatalogue, lastVideo, rememberVideo, SETS } from '../services/playlists.js';
import { thumbUrl, videoUrl, isVideoId } from '../services/youtube-url.js';
import { formatTime, localDigits, totalMinutes, hoursMinutes } from '../services/media-format.js';
import { enter, reduced } from '../services/motion.js';
import { num } from './salah.js';
import { stageHtml, mountStage, icons } from './learn-player.js';

const catalogue = buildCatalogue({ quran: quranList, salah: salahList, videos: videoConfig });
const SEG = /^[\w-]{1,60}$/;
/* #activities, #activities/<set>/<id>, #activities/<set>/<id>/<videoId>. Anything malformed falls back to the list. */
export function parseActivitiesHash(h = '') {
  const [b, set, id, vid] = String(h).replace(/^#/, '').split('/');
  if (b !== 'activities' || !SETS.includes(set) || !SEG.test(id ?? '')) return { page: 'list' };
  return { page: 'playlist', set, id, vid: isVideoId(vid) ? vid : null };
}
export const activitiesHash = (r) => '#activities' + (r.page === 'playlist' ? `/${r.set}/${r.id}${r.vid ? '/' + r.vid : ''}` : '');
const keyOf = (r) => (r.page === 'playlist' ? `${r.set}/${r.id}` : 'list');
const baseOf = () => location.hash.slice(1).split('/')[0] || 'home';

let ctx = null;
let route = { page: 'list' };
let painted = null; /* the route key currently on screen */
let token = 0; /* bumps on every repaint so late async results are ignored */
let pl = null; /* the open playlist: { set, entry, data, items, index, stage, observer } */
let bound = false;

const t = (k) => ctx.t(k);
const N = (x) => num(ctx.lang, x);
const D = (s) => localDigits(ctx.lang, s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const isBn = () => ctx?.lang === 'bn';
const root = () => document.querySelector('#learn');
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');

const WATCH_KEY = 'muwazib-learn-watched-v1';
const loadWatched = () => { try { return JSON.parse(localStorage.getItem(WATCH_KEY) || '{}') || {}; } catch { return {}; } };
const saveWatched = (m) => { try { safeSetItem(WATCH_KEY, JSON.stringify(m), { critical: true }); } catch {} };
const plWatchKey = () => pl ? `${pl.set}/${pl.entry.key}` : '';
const isWatched = (id) => { const w = loadWatched(); return Array.isArray(w[plWatchKey()]) && w[plWatchKey()].includes(id); };
const toggleWatched = (id, force = null) => {
  const k = plWatchKey(); if (!k || !id) return false;
  const w = loadWatched(); const list = new Set(Array.isArray(w[k]) ? w[k] : []);
  const next = force === null ? !list.has(id) : !!force;
  if (next) list.add(id); else list.delete(id);
  w[k] = [...list]; saveWatched(w); return next;
};
const setFocusMode = (on) => {
  document.documentElement.classList.toggle('lp-focus', !!on);
  const btn = document.querySelector('[data-lp-focus]');
  if (btn) {
    btn.setAttribute('aria-pressed', String(!!on));
    btn.textContent = on ? (isBn() ? 'সাধারণ ভিউ' : 'Exit Focus') : (isBn() ? 'ফোকাস মোড' : 'Focus mode');
  }
};
function paintProgress() {
  if (!pl) return;
  const done = pl.items.filter(it => isWatched(it.id)).length;
  const total = pl.items.length || 1;
  const pct = Math.round((done / total) * 100);
  const bar = document.querySelector('#learn .lp-prog-bar i');
  const txt = document.querySelector('#learn .lp-prog-txt');
  if (bar) bar.style.transform = `scaleX(${done / total})`;
  if (txt) txt.textContent = isBn() ? `${N(done)} / ${N(pl.items.length)} সম্পন্ন (${N(pct)}%)` : `${N(done)} / ${N(pl.items.length)} watched (${N(pct)}%)`;
  const cur = pl.items[pl.index];
  const wb = document.querySelector('[data-lp-watch]');
  if (wb && cur) {
    const on = isWatched(cur.id);
    wb.setAttribute('aria-pressed', String(on));
    wb.textContent = on ? (isBn() ? '✓ দেখা হয়েছে' : '✓ Watched') : (isBn() ? 'সম্পন্ন চিহ্নিত করুন' : 'Mark watched');
  }
  document.querySelectorAll('#learn .lp-item').forEach((b) => {
    const it = pl.items[Number(b.dataset.i)];
    b.classList.toggle('is-watched', !!(it && isWatched(it.id)));
  });
}

const notify = (msg) => {
  const el = document.querySelector('#toast');
  if (!el) return;
  el.textContent = msg;
  setTimeout(() => {
    if (el.textContent === msg) el.textContent = '';
  }, 4000);
};

const itemTitle = (it) => (isBn() && it.titleBn ? it.titleBn : it.title) || t('lp_untitledVideo');
const countLabel = (n) => `${N(n)} ${t(n === 1 ? 'lp_video' : 'lp_videos')}`;
function lengthLabel(items) {
  const min = totalMinutes(items);
  if (!min) return '';
  const { h, m } = hoursMinutes(min);
  return [h ? `${N(h)} ${t('lp_h')}` : '', m || !h ? `${N(m)} ${t('lp_min')}` : ''].filter(Boolean).join(' ');
}
const entryOf = (set, id) => catalogue[set]?.entries.find((e) => e.key === id) ?? null;
const itemsOf = (entry, data) => (entry.kind === 'videos' || entry.kind === 'manual' ? entry.items : data?.items ?? []);
const cover = (items) => (items[0] ? thumbUrl(items[0].id) : null);
const LANG_NAME = { en: 'English', bn: 'বাংলা', ar: 'العربية', ur: 'اردو', hi: 'हिन्दी' };

/* ---------- list page ---------- */
function metaLine(entry) {
  if (entry.kind === 'videos') return `<span>${countLabel(entry.items.length)}</span>`;
  if (entry.kind === 'manual') return `<span>${countLabel(entry.items.length)}</span>${lengthLabel(entry.items) ? `<span>${lengthLabel(entry.items)}</span>` : ''}`;
  return `<span>${countLabel(entry.items?.length ?? 0)}</span>`;
}
function cardInner(entry) {
  const s = null;
  const items = itemsOf(entry, s?.data);
  const img = cover(items);
  const title = entry.kind === 'videos' ? t('lp_individual') : entry.title || s?.data?.title || t('lp_untitled');
  const desc = entry.kind === 'videos' ? t('lp_individualDesc') : entry.description || ''; 
  const loading = entry.kind === 'playlist' && (!s || s.state === 'loading');
  return `<a class="lp-card" href="#activities/${entry.set}/${esc(entry.key)}">
  <span class="lp-cardthumb${img ? '' : ' lp-noimg'}" aria-hidden="true">${img ? `<img src="${esc(img)}" alt="" loading="lazy" decoding="async" width="320" height="180" referrerpolicy="no-referrer">` : ''}<span class="lp-cardplay">${icons.svg('play')}</span></span>
  <span class="lp-cardbody">
    <b lang="${esc(entry.language)}">${loading && !entry.title ? `<span class="sk sk-title" aria-hidden="true"></span><span class="sr">${t('lp_loadingList')}</span>` : esc(title)}</b>
    ${desc ? `<small class="lp-carddesc">${esc(desc)}</small>` : ''}
    <span class="lp-cardmeta">${metaLine(entry)}</span>
    ${entry.category || entry.language ? `<span class="lp-chips">${entry.category ? `<em>${esc(entry.category)}</em>` : ''}<em>${esc(LANG_NAME[entry.language] ?? entry.language)}</em></span>` : ''}
  </span></a>`;
}
const cardId = (e) => `lp-card-${e.set}-${e.key}`;
function listPage() {
  const notices = [];
  if (navigator.onLine === false) notices.push(`<p class="lp-note" role="status">${t('lp_offlineNote')}</p>`);
  const sections = SETS.map((set) => {
    const { entries, invalid } = catalogue[set];
    const bad = invalid.map((i) => `<li class="lp-note">${esc(fill(t('lp_badLink'), { id: i.id }))}</li>`).join('');
    return `<section class="lp-section" aria-labelledby="lp-h-${set}"><h2 id="lp-h-${set}">${t('pl_' + set)}</h2>
${entries.length ? `<ul class="lp-cards rise">${entries.map((e) => `<li id="${cardId(e)}">${cardInner(e)}</li>`).join('')}</ul>` : `<p class="box">${t('plEmpty')}</p>`}
${bad ? `<ul class="lp-badlinks">${bad}</ul>` : ''}</section>`;
  }).join('');
  return `<h1>${t('activities')}</h1><p class="lp-intro">${t('lp_intro')}</p>${notices.join('')}${sections}`;
}


/* ---------- playlist page ---------- */

const skeleton = () => `<div class="lp-layout lp-skel" aria-busy="true"><section class="lp-main"><div class="lp-stage"><div class="lp-frame"><span class="sk sk-fill"></span></div><div class="lp-controls"><span class="sk sk-line"></span></div></div><div class="lp-info"><span class="sk sk-title"></span><span class="sk sk-line"></span></div></section>
<aside class="lp-panel"><ol class="lp-list">${'<li><span class="lp-item"><span class="lp-thumb"><span class="sk sk-fill"></span></span><span class="lp-meta"><span class="sk sk-line"></span><span class="sk sk-line short"></span></span></span></li>'.repeat(6)}</ol></aside></div><p class="sr" role="status">${t('lp_loadingList')}</p>`;

const top = (refresh) => `<div class="lp-top"><a class="back" href="#activities">‹ ${t('lp_all')}</a>${refresh ? `<button class="lp-refresh" data-lp-nav="refresh" aria-label="${t('lp_refresh')}"><svg class="lp-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M17.6 6.4A8 8 0 1 0 20 12h-2a6 6 0 1 1-1.8-4.2L13 11h7V4z"/></svg><span>${t('lp_refresh')}</span></button>` : ''}</div>`;

function itemRow(it, i) {
  const dur = it.duration ? D(formatTime(it.duration)) : '';
  return `<li><button class="lp-item" data-i="${i}" aria-current="false" lang="${esc(pl.entry.language)}">
<span class="lp-thumb"><img src="${esc(thumbUrl(it.id))}" alt="" loading="lazy" decoding="async" width="160" height="90" referrerpolicy="no-referrer">${dur ? `<span class="lp-dur">${dur}</span>` : ''}<span class="lp-eq" aria-hidden="true"><i></i><i></i><i></i></span></span>
<span class="lp-meta"><b>${esc(itemTitle(it))}</b><small>${N(i + 1)}${it.channel ? ' · ' + esc(it.channel) : ''}</small></span><span class="sr lp-nowsr"></span></button></li>`;
}

function readyHtml() {
  const { entry, data, items } = pl;
  const title = entry.kind === 'videos' ? t('lp_individual') : entry.title || data?.title || t('lp_untitled');
  const len = lengthLabel(items);
  return `${top(false)}
<div class="lp-focusbar">
  <div class="lp-focus-acts">
    <button type="button" class="lp-pill-btn" data-lp-focus aria-pressed="false">${isBn() ? 'ফোকাস মোড' : 'Focus mode'}</button>
    <button type="button" class="lp-pill-btn" data-lp-watch aria-pressed="false">${isBn() ? 'সম্পন্ন চিহ্নিত করুন' : 'Mark watched'}</button>
  </div>
  <p class="lp-keys" aria-hidden="true"><span><kbd>Space</kbd> ${isBn() ? 'চালান' : 'Play'}</span><span><kbd>T</kbd> ${isBn() ? 'ফোকাস' : 'Focus'}</span><span><kbd>F</kbd> ${isBn() ? 'ফুলস্ক্রিন' : 'Full'}</span><span><kbd>M</kbd> ${isBn() ? 'মিউট' : 'Mute'}</span></p>
</div>
<div class="lp-banner" role="status" hidden></div>
<div class="lp-layout"><section class="lp-main">${stageHtml(t)}<div class="lp-info"><p class="lp-count"></p><h2 class="lp-vtitle" tabindex="-1" lang="${esc(entry.language)}"></h2><p class="lp-sub"></p><p class="lp-yt"><a class="lp-ytlink" target="_blank" rel="noopener"></a><span>${t('lp_poweredYt')}</span></p></div></section>
<aside class="lp-panel" aria-label="${t('lp_playlist')}"><header class="lp-panelhead"><h2 lang="${esc(entry.language)}">${esc(title)}</h2><p>${countLabel(items.length)}${len ? ' · ' + len : ''}</p><div class="lp-prog-wrap"><span class="lp-prog-txt"></span><span class="lp-prog-bar"><i></i></span></div></header>${items.length ? `<ol class="lp-list">${items.map(itemRow).join('')}</ol>` : `<p class="lp-empty">${t('lp_noPlayable')}</p>`}</aside></div>`;
}

function banner(text) {
  const b = document.querySelector('#learn .lp-banner');
  if (!b) return;
  b.hidden = !text;
  b.textContent = text || '';
}


/* Shows video i: highlight, info, address, remember, and hand it to the player. */
function show(i, { autoplay = false, start = 0, scroll = false } = {}) {
  if (!pl || !pl.items[i]) return;
  const it = pl.items[i];
  pl.index = i;
  const r = root();
  r.querySelectorAll('.lp-item').forEach((b) => {
    const on = Number(b.dataset.i) === i;
    b.setAttribute('aria-current', String(on));
    const sr = b.querySelector('.lp-nowsr');
    if (sr) sr.textContent = on ? t('lp_nowPlaying') : '';
  });
  const cur = r.querySelector(`.lp-item[data-i="${i}"]`);
  const list = r.querySelector('.lp-list');
  if (cur && list && list.scrollHeight > list.clientHeight) {
    /* Scroll only the list, never the page, so choosing a video does not make the page jump. */
    const y = cur.offsetTop - list.offsetTop - (list.clientHeight - cur.offsetHeight) / 2;
    list.scrollTo({ top: Math.max(0, y), behavior: reduced() ? 'auto' : 'smooth' });
  }
  r.querySelector('.lp-count').textContent = fill(t('lp_videoOf'), { n: N(i + 1), total: N(pl.items.length) });
  r.querySelector('.lp-vtitle').textContent = itemTitle(it);
  r.querySelector('.lp-sub').textContent = [it.channel, it.duration ? D(formatTime(it.duration)) : ''].filter(Boolean).join(' · ');
  const a = r.querySelector('.lp-ytlink');
  a.href = videoUrl(it.id, pl.entry.playlistId) ?? '#';
  a.textContent = t('lp_watchYt');
  document.title = `${itemTitle(it)} | MUWAZIB`;
  const h = activitiesHash({ page: 'playlist', set: pl.set, id: pl.entry.key, vid: it.id });
  if (location.hash !== h) history.replaceState(history.state, '', h);
  route = { ...route, vid: it.id };
  rememberVideo(`${pl.set}-${pl.entry.key}`, it.id);
  pl.stage.open(it, { autoplay, start, index: i, total: pl.items.length }); paintProgress();
  if (scroll && matchMedia('(max-width:959px)').matches) r.querySelector('.lp-stage')?.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' });
}

async function mountPlaylist(my, resume) {
  const { set, id } = route;
  const entry = entryOf(set, id);
  const r = root();
  if (!r) return;
  if (!entry) {
    r.innerHTML = `${top(false)}<section class="lp-error" role="alert"><h2>${t('lp_gone')}</h2><div class="lp-acts"><a class="lp-act" href="#activities">${t('lp_all')}</a></div></section>`;
    return;
  }
  document.title = `${entry.title || t('activities')} | MUWAZIB`;
  let data = null;
  pl = { set, entry, data, items: itemsOf(entry, data), index: 0, stage: null, observer: null };
  r.innerHTML = readyHtml();
  enter(r.querySelector('.lp-layout'), 'rise');
  pl.stage = mountStage(r.querySelector('.lp-stage'), {
    t,
    lang: ctx.lang,
    onEnded: () => { const cur = pl?.items[pl.index]; if (cur) { toggleWatched(cur.id, true); paintProgress(); } step(1, true); },
    onStep: (d, auto) => step(d, auto)
  });
  pl.stage.setOffline(navigator.onLine === false);
  /* keep the playlist panel as tall as the player column on wide screens */
  const main = r.querySelector('.lp-main');
  const layout = r.querySelector('.lp-layout');
  if (window.ResizeObserver) {
    pl.observer = new ResizeObserver(() => layout.style.setProperty('--lp-h', main.offsetHeight + 'px'));
    pl.observer.observe(main);
  }
  if (!pl.items.length) return;
  let at = pl.items.findIndex((v) => v.id === route.vid);
  let start = 0;
  let auto = false;
  if (at < 0 && resume) {
    at = pl.items.findIndex((v) => v.id === resume.id);
    if (at >= 0) {
      start = resume.time;
      auto = resume.playing;
    }
  }
  if (at < 0) {
    const last = await lastVideo(`${set}-${entry.key}`);
    if (my !== token) return;
    at = Math.max(0, pl.items.findIndex((v) => v.id === last));
  }
  show(at, { autoplay: auto, start });
}

function step(d, autoplay) {
  if (!pl) return;
  const to = d === 'first' ? 0 : pl.index + d;
  if (to < 0 || to >= pl.items.length) return;
  show(to, { autoplay: !!autoplay });
}


/* ---------- lifecycle ---------- */
function teardown() {
  token++;
  if (pl) {
    pl.observer?.disconnect();
    pl.stage?.destroy();
  }
  pl = null;
}

let resumeSnap = null;
function boot(my) {
  if (my !== token || !root()) return;
  const snap = resumeSnap;
  resumeSnap = null;
  if (route.page === 'playlist') mountPlaylist(my, snap);
  else return;
}

/* Called by the shell for every render of this area. */
export const learnView = (c) => {
  ctx = c;
  const snap = pl?.stage?.snapshot();
  const prev = pl && `${pl.set}/${pl.entry.key}`;
  teardown();
  route = parseActivitiesHash(location.hash);
  painted = keyOf(route);
  resumeSnap = snap && prev === painted ? snap : null;
  const my = token;
  Promise.resolve().then(() => boot(my));
  return `<div id="learn">${route.page === 'playlist' ? `${top(false)}${skeleton()}` : listPage()}</div>`;
};

function repaintList() {
  const el = root();
  if (el && route.page === 'list') el.innerHTML = listPage();
}

function onHash() {
  if (baseOf() !== 'activities') {
    if (pl) teardown();
    painted = null;
    return;
  }
  if (!ctx || !root()) return;
  const r = parseActivitiesHash(location.hash);
  if (keyOf(r) === painted) {
    /* Same screen: only the video can differ, for example after Back or Forward. */
    if (r.vid && pl) {
      const i = pl.items.findIndex((v) => v.id === r.vid);
      if (i >= 0 && i !== pl.index) show(i, { autoplay: false });
    }
    return;
  }
  const forward = keyOf(r) !== 'list';
  teardown();
  route = r;
  painted = keyOf(r);
  const my = token;
  const el = root();
  el.innerHTML = r.page === 'playlist' ? `${top(false)}${skeleton()}` : listPage();
  enter(el, forward ? 'forward' : 'back');
  scrollTo(0, 0);
  boot(my);
}

export function learnInit() {
  if (bound) return;
  bound = true;
  addEventListener('hashchange', onHash);
  document.addEventListener('click', (e) => {
    const nav = e.target.closest?.('#learn [data-lp-nav]');
    if (nav) {
      if (nav.dataset.lpNav === 'refresh') refresh();
      else if (nav.dataset.lpNav === 'retry' && route.page === 'playlist') {
        teardown();
        const my = token;
        mountPlaylist(my, null);
      }
      return;
    }
    const item = e.target.closest?.('#learn .lp-item[data-i]');
    if (item && pl) show(Number(item.dataset.i), { autoplay: true, scroll: true });
  });
  /* A thumbnail that fails to load becomes a plain tile instead of a broken image icon. */
  document.addEventListener(
    'error',
    (e) => {
      const img = e.target;
      if (img?.tagName === 'IMG' && img.closest?.('#learn')) {
        img.closest('.lp-thumb,.lp-cardthumb')?.classList.add('lp-noimg');
        img.remove();
      }
    },
    true
  );
  addEventListener('offline', () => {
    if (baseOf() !== 'activities' || !root()) return;
    if (pl) {
      pl.stage?.setOffline(true);
    } else repaintList();
  });
  addEventListener('online', () => {
    if (baseOf() !== 'activities' || !root()) return;
    if (pl) {
      banner('');
      pl.stage?.setOffline(false);
      if (!pl.stage?.hasPlayer() && pl.items[pl.index]) pl.stage.open(pl.items[pl.index], { autoplay: false, index: pl.index, total: pl.items.length });
    } else if (route.page === 'list') {
      repaintList();
    }
  });
}

if (typeof document !== 'undefined' && !window.__muwazibLearnFocusBound) {
  window.__muwazibLearnFocusBound = true;
  document.addEventListener('click', (e) => {
    if (e.target.closest?.('[data-lp-focus]')) setFocusMode(!document.documentElement.classList.contains('lp-focus'));
    else if (e.target.closest?.('[data-lp-watch]')) {
      const cur = pl?.items?.[pl.index];
      if (cur) { toggleWatched(cur.id); paintProgress(); }
    }
  });
  document.addEventListener('keydown', (e) => {
    if (!pl || e.target.closest?.('input, textarea, select')) return;
    if (e.key === 't' || e.key === 'T') setFocusMode(!document.documentElement.classList.contains('lp-focus'));
    else if (e.key === 'Escape' && document.documentElement.classList.contains('lp-focus')) setFocusMode(false);
  });
  addEventListener('hashchange', () => { if (baseOf() !== 'activities') setFocusMode(false); });
}
