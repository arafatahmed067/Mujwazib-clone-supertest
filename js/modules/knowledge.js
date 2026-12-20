/* Islamic Knowledge Center (MUWAZIB 0.20.0):
   - Primary Hadith reader (HadeethEnc 300+ verified trilingual JSON, 5/day streak)
   - Global Hadith Collections browser (UmmahAPI: 10 collections, Arabic + English)
   - Daily Dua Library (UmmahAPI: 127 categorized duas, separate from Tasbih/Dhikr)
   - Daily Dhikr library (DeenOne Bangla + English JSON)
   - 99 Names of Allah (primary user JSON + optional UmmahAPI detail & learning tracker)
   - Beneficial Deeds (20 verified deeds tied to hadithId with progress bar)
   Verified text from data/*.json is never altered or replaced. */
import { num } from './salah.js';
import { iso, toDate } from '../services/tracker.js';
import {
  datasets,
  knowledgeLoad,
  knowledgeChange,
  knowledgeState,
  toggleFavorite,
  toggleDeed,
  isFavorite,
  matches,
  setHadithRead,
  isHadithRead,
} from '../services/knowledge.js';
import {
  progress,
  streaks,
  recent,
  dailyCount,
  nextUnread,
  splitByRead,
  DAILY_GOAL,
} from '../services/hadith-progress.js';
import { pulse } from '../services/motion.js';
import {
  setDhikrContext,
  dhikrEnsure,
  dhikrPage as dhikrView,
  dhikrAfterPaint,
  bindDhikr,
  dhikrCount,
} from './dhikr-library.js';
import {
  setHadithLibContext,
  hadithLibraryView,
  bindHadithLibrary,
} from './hadith-library.js';
import {
  setDuaContext,
  duaLibraryView,
  bindDuaLibrary,
} from './dua-library.js';
import { getAsmaUlHusna } from '../services/ummah-api.js';
import { safeSetItem } from '../services/storage.js';

const LEARNED_NAMES_KEY = 'muwazib-names-learned-v1';

let ctx = null;
let data = null;
let loading = false;
let loadError = false;
let route = { page: 'home' };
let query = { hadith: '', read: '', deeds: '', names: '' };
let category = 'all';
let reader = null;
let favOnly = false;
let deedTab = 'all';
let selectedNameNo = null;
let asmaExtras = null;
let asmaLoading = false;

const t = (k) => ctx.t(k);
const isBn = () => ctx?.lang === 'bn';
const N = (x) => num(ctx.lang, x);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ar = (s) => `<p class="kn-ar" dir="rtl" lang="ar">${esc(s)}</p>`;
const STAR = '<svg class="star" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1L3.2 9.6l6.1-.8z"/></svg>';

function readLearnedNames() {
  try {
    const arr = JSON.parse(localStorage.getItem(LEARNED_NAMES_KEY) || '[]');
    return Array.isArray(arr) ? arr.filter((n) => Number.isInteger(n)) : [];
  } catch {
    return [];
  }
}

function toggleLearnedName(no) {
  const set = new Set(readLearnedNames());
  if (set.has(no)) set.delete(no);
  else set.add(no);
  try { safeSetItem(LEARNED_NAMES_KEY, JSON.stringify([...set].sort((a, b) => a - b)), { critical: true }); } catch { /* ignore */ }
  return set.has(no);
}

const fav = (g, id) => {
  const on = isFavorite(knowledgeState(), g, id);
  return `<button type="button" class="kn-fav fav-btn" data-kn="fav" data-g="${g}" data-id="${esc(id)}" aria-pressed="${on}" aria-label="${t(on ? 'kn_unfav' : 'kn_fav')}" title="${t(on ? 'kn_unfav' : 'kn_fav')}">${STAR}</button>`;
};

const hadithById = (id) => data.hadith.entries.find((h) => h.id === id);
const hadithIds = () => data.hadith.entries.map((h) => h.id);

/* Routing — preserves every existing 0.19.0 route and adds 'library' and 'duas'. */
const PAGES = ['hadith', 'read', 'library', 'duas', 'deeds', 'names', 'dhikr'];
const WITH_ID = ['hadith', 'deeds', 'dhikr'];
const SEG = /^[\w-]{1,80}$/;

export function parseKnowledgeHash(h = '') {
  const [b, p, id] = String(h).replace(/^#/, '').split('/');
  if (b !== 'knowledge' || !PAGES.includes(p)) return { page: 'home' };
  return WITH_ID.includes(p) && id && SEG.test(id) ? { page: p, id } : { page: p };
}

export const knowledgeHash = (r) =>
  '#knowledge' + (r.page && r.page !== 'home' ? '/' + r.page + (r.id ? '/' + r.id : '') : '');

const baseOf = () => location.hash.slice(1).split('/')[0] || 'home';
let at = null;
const memo = new Map();

function sync() {
  route = parseKnowledgeHash(location.hash);
  const c = knowledgeHash(route);
  if (baseOf() === 'knowledge' && c !== location.hash && !(c === '#knowledge' && location.hash === '#knowledge/')) {
    history.replaceState(history.state, '', c);
  }
  at = location.hash;
}

const refOf = (h) => h?.reference || h?.attribution || '';
const hadithLabel = (h) => (isBn() ? `${h.topicBn} · ${refOf(h)}` : `${h.topic} · ${refOf(h)}`);
const tabs = (group, value, options, action) =>
  `<div class="kn-tabs" role="group" aria-label="${t('kn_filter')}">${options.map(([v, label]) => `<button data-kn="${action}" data-v="${v}" aria-pressed="${value === v}">${label}</button>`).join('')}</div>`;

/* ---------------- Redesigned Knowledge Center Home ---------------- */
function home() {
  const names = data.names.entries.length;
  const learnedCount = readLearnedNames().length;
  const deeds = data.deeds.entries.length;
  const deedDone = data.deeds.entries.filter((d) => knowledgeState().deedsDone[d.id]).length;
  const hadith = data.hadith.entries.length;
  const hp = progress(knowledgeState(), iso(new Date()), hadithIds());
  const feat = hadithById('hdt-4560') ?? data.hadith.entries[0];

  return `<p class="kn-intro">${t('kn_intro')}</p>

  <section class="kn-hub-section" aria-labelledby="kn-sec-quran">
    <div class="kn-hub-head"><h2 id="kn-sec-quran">${isBn() ? 'কুরআন শিক্ষা' : 'Quran Learning'}</h2></div>
    <div class="kn-hub-grid kn-hub-quran">
      <a class="kn-hub-card kn-hub-accent" href="#quran">
        <b>${isBn() ? 'আল-কুরআন পঠন ও শ্রবণ' : 'Quran Reader & Audio'}</b>
        <small>${isBn() ? 'উসমানি আরবি, মুহিউদ্দিন খানের বাংলা অনুবাদ, ৩০ পারা ও ৬০৪ পৃষ্ঠার মুসহাফ লেআউট।' : 'Uthmani Arabic, verified Muhiuddin Khan Bangla translation, 30 Juz & 604-page Mushaf layout.'}</small>
        <em>${isBn() ? '১১৪ সূরা · শব্দার্থ · তাফসির' : '114 Surahs · WBW · Tafsir'}</em>
      </a>
    </div>
  </section>

  <section class="kn-hub-section" aria-labelledby="kn-sec-core">
    <div class="kn-hub-head"><h2 id="kn-sec-core">${isBn() ? 'হাদিস ও দোয়া লাইব্রেরি' : 'Hadith & Supplications'}</h2></div>
    <ul class="kn-cards kn-hub-cards">
      <li><button data-kn="go" data-p="hadith"><b>${t('kn_hadith')}</b><small>${t('kn_hadithDesc')}</small><em>${N(hadith)} ${t('kn_verifiedCount')} · ${N(hp.todayCount)}/${N(DAILY_GOAL)} ${isBn() ? 'আজ' : 'today'}</em></button></li>
      <li><button data-kn="go" data-p="library"><b>${isBn() ? 'আন্তর্জাতিক হাদিস গ্রন্থ' : 'Global Hadith Collections'}</b><small>${isBn() ? 'বুখারি, মুসলিম, আবু দাউদ, তিরমিযি ও আরও ৬টি গ্রন্থ (আরবি ও ইংরেজি)।' : 'Bukhari, Muslim, Abu Dawud, Tirmidhi & 6 more via UmmahAPI (AR/EN).'}</small><em>${isBn() ? '১০টি সংকলন' : '10 collections'}</em></button></li>
      <li><button data-kn="go" data-p="duas"><b>${isBn() ? 'দৈনিক দোয়া লাইব্রেরি' : 'Daily Dua Library'}</b><small>${isBn() ? 'সকাল-সন্ধ্যা, ঘুম, ভ্রমণ ও প্রয়োজনীয় ২৭টি বিভাগের ১২৭টি দোয়া।' : 'Morning, evening, sleep, travel & more — 27 categories with references.'}</small><em>${isBn() ? '১২৭টি দোয়া' : '127 duas'}</em></button></li>
      <li><button data-kn="go" data-p="read"><b>${t('kn_readTitle')}</b><small>${t('kn_readIntro')}</small><em>${N(hp.read)} ${t('kn_readStat').toLowerCase()}</em></button></li>
    </ul>
  </section>

  <section class="kn-hub-section" aria-labelledby="kn-sec-ref">
    <div class="kn-hub-head"><h2 id="kn-sec-ref">${isBn() ? 'যিকির, আসমা ও আমল' : 'Remembrance & Essentials'}</h2></div>
    <ul class="kn-cards kn-hub-cards">
      <li><button data-kn="go" data-p="names"><b>${t('kn_names')}</b><small>${t('kn_namesDesc')}</small><em>${N(names)} ${t('kn_namesCount')} · ${N(learnedCount)} ${isBn() ? 'শেখা হয়েছে' : 'learned'}</em></button></li>
      <li><button data-kn="go" data-p="deeds"><b>${t('kn_deeds')}</b><small>${t('kn_deedsDesc')}</small><em>${N(deedDone)}/${N(deeds)} ${isBn() ? 'সম্পন্ন' : 'completed'}</em></button></li>
      <li><button data-kn="go" data-p="dhikr"><b>${t('kn_dhikr')}</b><small>${t('kn_dhikrDesc')}</small><em>${dhikrCount() === null ? t('dk_fromSource') : `${N(dhikrCount())} ${t('dk_entries')}`}</em></button></li>
    </ul>
  </section>

  ${feat ? `<section class="kn-feature">
    <h2>${t('kn_featured')}</h2>
    <p>${esc(hadithLabel(feat))}</p>
    <div class="kn-feat-acts">
      <button data-kn="go" data-p="hadith" data-id="${feat.id}">${t('kn_read')}</button>
      <button data-kn="random">${isBn() ? 'এলোমেলো হাদিস' : 'Random Hadith'}</button>
    </div>
  </section>` : ''}`;
}

/* Daily goal, totals and the last seven days. */
function streakCard() {
  const k = knowledgeState();
  const today = iso(new Date());
  const p = progress(k, today, hadithIds());
  const s = streaks(k, today);
  const week = recent(k, today, 7);
  const fmt = new Intl.DateTimeFormat(isBn() ? 'bn-BD' : 'en-GB', { weekday: 'short' });
  const pct = Math.min(1, p.todayCount / DAILY_GOAL);
  return `<section class="kn-streak" aria-labelledby="kn-streak-h"><div class="kn-streak-top"><h2 id="kn-streak-h">${t('kn_dailyTitle')}</h2><p class="kn-goal"><b>${N(p.todayCount)} / ${N(DAILY_GOAL)}</b> ${t('kn_hadithToday')}</p></div><div class="kn-bar" role="progressbar" aria-label="${t('kn_dailyTitle')}" aria-valuemin="0" aria-valuemax="${DAILY_GOAL}" aria-valuenow="${Math.min(p.todayCount, DAILY_GOAL)}"><i style="--p:${pct}"></i></div><p class="kn-msg" role="status">${p.doneToday ? `${t('kn_goalDone')} ${t('kn_goalBlessing')}` : t('kn_moreToGoal').replace('{n}', N(p.left))}</p><dl class="kn-stats"><div><dt>${t('kn_current')}</dt><dd>${N(s.current)}</dd></div><div><dt>${t('kn_longest')}</dt><dd>${N(s.longest)}</dd></div><div><dt>${t('kn_readStat')}</dt><dd>${N(p.read)} / ${N(p.total)}</dd></div><div><dt>${t('kn_unreadStat')}</dt><dd>${N(p.unread)}</dd></div><div><dt>${t('kn_donePct')}</dt><dd>${N(p.percent)}%</dd></div></dl><ol class="kn-week" aria-label="${t('kn_weekTitle')}">${week.map((w) => `<li class="${w.count >= DAILY_GOAL ? 'ok' : ''}"><i style="--p:${Math.min(1, w.count / DAILY_GOAL)}" aria-hidden="true"></i><span>${esc(fmt.format(toDate(w.day)))}</span><small><span class="sr">${N(w.count)} / ${N(DAILY_GOAL)}</span>${N(w.count)}</small></li>`).join('')}</ol></section>`;
}

const fmtN = (key, n) => t(key).replace('{n}', N(n));

function hadithTools() {
  const k = knowledgeState();
  const ids = hadithIds();
  const nxt = nextUnread(k, ids);
  const p = progress(k, iso(new Date()), ids);
  return `${streakCard()}<div class="kn-tools"><input id="kn-q" type="search" value="${esc(query.hadith)}" placeholder="${t('kn_search')}" aria-label="${t('kn_search')}">${nxt ? `<button data-kn="next" data-id="${nxt}">${t('kn_nextUnread')}</button>` : ''}<button data-kn="random">${isBn() ? 'এলোমেলো' : 'Random'}</button></div><div class="kn-sections" role="group" aria-label="${t('kn_hadith')}"><span class="kn-sec on" aria-current="true">${fmtN('kn_listCount', p.unread)}</span><button class="kn-sec" data-kn="go" data-p="read">${t('kn_readSection')} <b>${N(p.read)}</b></button><button class="kn-sec" data-kn="go" data-p="library">${isBn() ? '১০টি গ্রন্থ (API)' : 'Global Library (10)'}</button></div>`;
}

const hadithRow = (h, k, done) =>
  `<li class="kn-row"><button class="kn-main" data-kn="go" data-p="hadith" data-id="${h.id}"><span>${esc(isBn() ? h.topicBn : h.topic)}</span><small>${esc(refOf(h))} · ${esc(h.gradeArabic ?? '')}</small></button>${done ? `<b class="kn-done" title="${t('kn_read')}"><span aria-hidden="true">✓</span><span class="sr">${t('kn_read')}</span></b>` : ''}${fav('hadith', h.id)}</li>`;

const searchFields = (h) => [h.ar, h.en, h.bn, h.reference, h.attribution, h.referenceAr, h.topic, h.topicBn];

function hadithItems() {
  const k = knowledgeState();
  const { unread } = splitByRead(k, data.hadith.entries);
  const items = unread.filter((h) => matches(query.hadith, ...searchFields(h)));
  if (!unread.length) return `<p class="kn-muted kn-empty">${t('kn_noneUnread')}</p><p><button data-kn="go" data-p="read">${t('kn_openReadList')}</button></p>`;
  return items.length ? `<ul class="kn-list">${items.map((h) => hadithRow(h, k, false)).join('')}</ul>` : `<p class="kn-muted">${t('kn_noResults')}</p>`;
}

function readItems() {
  const k = knowledgeState();
  const { read } = splitByRead(k, data.hadith.entries);
  const items = read.filter((h) => matches(query.read, ...searchFields(h)));
  if (!read.length) return `<p class="kn-muted kn-empty">${t('kn_noneRead')}</p>`;
  return items.length ? `<ul class="kn-list">${items.map((h) => hadithRow(h, k, true)).join('')}</ul>` : `<p class="kn-muted">${t('kn_noResults')}</p>`;
}

function readPage() {
  const k = knowledgeState();
  const n = splitByRead(k, data.hadith.entries).read.length;
  return `<p class="kn-intro">${t('kn_readIntro')}</p><p class="kn-muted">${fmtN('kn_readCount', n)}</p><div class="kn-tools"><input id="kn-q" type="search" value="${esc(query.read)}" placeholder="${t('kn_searchRead')}" aria-label="${t('kn_searchRead')}"></div><div id="kn-list">${readItems()}</div>`;
}

function hadithList() {
  return `${hadithTools()}<div id="kn-list">${hadithItems()}</div>`;
}

function hadithDetail(id) {
  const h = hadithById(id);
  if (!h) return `<p class="kn-muted">${t('kn_noResults')}</p>`;
  const lang = reader ?? ctx.lang;
  const k = knowledgeState();
  const read = isHadithRead(k, h.id);
  const body = lang === 'bn' ? h.bn : h.en;
  const grade = lang === 'bn' ? h.gradeBn : h.grade;
  const expl = lang === 'bn' ? h.explanationBn : h.explanation;
  const nxt = nextUnread(k, hadithIds(), h.id);
  return `<article class="kn-detail"><h2>${esc(isBn() ? h.topicBn : h.topic)}</h2>${ar(h.ar)}<div class="kn-seg" role="group" aria-label="${t('kn_translation')}"><button data-kn="lang" data-v="en" aria-pressed="${lang === 'en'}">English</button><button data-kn="lang" data-v="bn" aria-pressed="${lang === 'bn'}">বাংলা</button></div><blockquote class="kn-text" lang="${lang}">${esc(body)}</blockquote>${expl ? `<h3>${t('kn_explanation')}</h3><p class="kn-text" lang="${lang}">${esc(expl)}</p>` : ''}<dl class="kn-meta"><dt>${t('kn_grade')}</dt><dd><span class="kn-grade">${esc(grade)}</span> <small>${t('kn_gradeNote')}</small></dd>${h.gradeArabic ? `<dt>${t('kn_gradeAr')}</dt><dd dir="rtl" lang="ar">${esc(h.gradeArabic)}</dd>` : ''}${h.attribution ? `<dt>${t('kn_attribution')}</dt><dd dir="rtl" lang="ar">${esc(h.attribution)}</dd>` : ''}${h.reference ? `<dt>${t('kn_reference')}</dt><dd>${esc(h.reference)}</dd>` : ''}${h.collection ? `<dt>${t('kn_collection')}</dt><dd>${esc(h.collection)}</dd>` : ''}${h.takhrij ? `<dt>${t('kn_takhrij')}</dt><dd>${esc(h.takhrij)}</dd>` : ''}</dl>${h.referenceAr ? `<details class="kn-note"><summary>${t('kn_refAr')}</summary><p class="kn-ar kn-refar" dir="rtl" lang="ar">${esc(h.referenceAr)}</p></details>` : ''}<p class="kn-source">${t('kn_publisher')}: <a href="${esc(h.sourceUrl)}" target="_blank" rel="noopener">HadeethEnc.com</a>. ${t('kn_unchanged')} ${t('kn_versionNote')} ${t('kn_accessed')}: ${esc(data.hadith.dataset.lastVerified)}.</p><div class="kn-acts">${fav('hadith', h.id)}<button data-kn="read" data-id="${h.id}" aria-pressed="${read}" class="kn-read">${t(read ? 'kn_markUnread' : 'kn_markRead')}</button>${nxt && nxt !== h.id ? `<button data-kn="go" data-p="hadith" data-id="${nxt}">${t('kn_nextUnread')}</button>` : ''}<button data-kn="copy" data-id="${h.id}">${t('kn_copy')}</button><button data-kn="share" data-id="${h.id}">${isBn() ? 'শেয়ার' : 'Share'}</button></div></article>`;
}

function dhikrPage() {
  return dhikrView(route);
}

function deedFilters() {
  const cats = [...new Set(data.deeds.entries.map((d) => (isBn() ? d.categoryBn : d.category)))];
  return `${tabs('deed', deedTab, [['all', t('kn_tabAll')], ['pending', t('kn_tabPending')], ['done', t('kn_tabDone')], ['fav', t('kn_favOnly')]], 'dtab')}<div class="kn-chips" role="group" aria-label="${t('kn_category')}">${['all', ...cats].map((c) => `<button data-kn="cat" data-v="${esc(c)}" aria-pressed="${category === c}">${c === 'all' ? t('kn_all') : esc(c)}</button>`).join('')}</div>`;
}

function deedList() {
  const k = knowledgeState();
  const items = data.deeds.entries.filter(
    (d) =>
      (category === 'all' || category === (isBn() ? d.categoryBn : d.category)) &&
      (deedTab === 'all' ||
        (deedTab === 'done') === !!k.deedsDone[d.id] ||
        (deedTab === 'pending' && !k.deedsDone[d.id]) ||
        (deedTab === 'fav' && isFavorite(k, 'deeds', d.id)))
  );
  const doneCount = data.deeds.entries.filter((d) => k.deedsDone[d.id]).length;
  const pct = data.deeds.entries.length ? Math.round((doneCount / data.deeds.entries.length) * 100) : 0;
  return `<div class="kn-deed-progress"><p class="kn-muted">${N(doneCount)} / ${N(data.deeds.entries.length)} ${t('kn_deedsDoneOf')} (${N(pct)}%)</p><div class="kn-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${data.deeds.entries.length}" aria-valuenow="${doneCount}"><i style="--p:${pct / 100}"></i></div></div>${deedFilters()}<ul class="kn-list">${items.map((d) => `<li class="kn-row"><button class="kn-main" data-kn="go" data-p="deeds" data-id="${d.id}"><span>${esc(isBn() ? d.titleBn : d.title)}</span><small>${esc(isBn() ? d.categoryBn : d.category)} · ${esc(refOf(hadithById(d.hadithId)))}</small></button>${k.deedsDone[d.id] ? `<b class="kn-done" title="${t('kn_done')}"><span aria-hidden="true">✓</span><span class="sr">${t('kn_done')}</span></b>` : ''}${fav('deeds', d.id)}</li>`).join('')}</ul>${items.length ? '' : `<p class="kn-muted">${t('kn_noResults')}</p>`}`;
}

function deedDetail(id) {
  const d = data.deeds.entries.find((x) => x.id === id);
  if (!d) return `<p class="kn-muted">${t('kn_noResults')}</p>`;
  const h = hadithById(d.hadithId);
  const done = !!knowledgeState().deedsDone[d.id];
  const source = h
    ? `<section class="kn-src" aria-labelledby="kn-src-h"><h3 id="kn-src-h">${t('kn_deedHadith')}</h3><p><b>${esc(refOf(h))}</b> · ${esc(isBn() ? h.gradeBn : h.grade)}</p><button class="kn-seesrc" data-kn="go" data-p="hadith" data-id="${h.id}">${t('kn_seeSource')}</button></section>`
    : `<p class="kn-warn" role="alert">${t('kn_sourceMissing')}</p>`;
  return `<article class="kn-detail"><h2>${esc(isBn() ? d.titleBn : d.title)}</h2><section aria-labelledby="kn-ex-h"><h3 id="kn-ex-h">${t('kn_deedExplain')}</h3><p class="kn-text">${esc(isBn() ? d.explanationBn : d.explanation)}</p><p class="kn-muted">${t('kn_editorial')}</p></section>${source}<p class="kn-muted">${t('kn_deedNote')}</p><div class="kn-acts"><button data-kn="done" data-id="${d.id}" aria-pressed="${done}">${t(done ? 'kn_undone' : 'kn_done')}</button>${fav('deeds', d.id)}</div></article>`;
}

/* ---------------- Enhanced 99 Names (primary JSON preserved!) ---------------- */
async function ensureAsmaExtras() {
  if (asmaExtras || asmaLoading) return;
  asmaLoading = true;
  const res = await getAsmaUlHusna();
  asmaLoading = false;
  if (res.ok && Array.isArray(res.data?.names)) {
    asmaExtras = new Map(res.data.names.map((n) => [Number(n.number), n]));
    if (route.page === 'names' && selectedNameNo) paint();
  }
}

function nameDetailPanel() {
  if (!selectedNameNo) return '';
  const n = data.names.entries.find((x) => Number(x.no) === Number(selectedNameNo));
  if (!n) return '';
  const learned = readLearnedNames().includes(Number(n.no));
  const extra = asmaExtras?.get(Number(n.no));
  if (!asmaExtras) ensureAsmaExtras();

  return `<section class="kn-name-modal" role="dialog" aria-label="${esc(n.en)}">
    <div class="kn-name-modal-head">
      <span class="kn-no">${N(n.no)} / 99</span>
      <button type="button" class="rd-icon-btn" data-kn="name-close" aria-label="Close">✕</button>
    </div>
    <p class="kn-ar kn-name-big-ar" dir="rtl" lang="ar">${esc(n.arabic)}</p>
    <h2>${esc(n.en)}</h2>
    <p class="kn-bn" lang="bn">${esc(n.bn)}</p>
    <dl class="kn-meta">
      <dt>${isBn() ? 'বাংলা অর্থ (মূল ডেটাসেট)' : 'Bangla Meaning (Primary JSON)'}</dt>
      <dd lang="bn">${esc(n.meaningBn)}</dd>
      <dt>${isBn() ? 'ইংরেজি অর্থ (মূল ডেটাসেট)' : 'English Meaning (Primary JSON)'}</dt>
      <dd lang="en">${esc(n.meaningEn)}</dd>
      ${extra?.meaning ? `<dt>${isBn() ? 'অতিরিক্ত ব্যাখ্যা (UmmahAPI · EN)' : 'Supplementary Explanation (UmmahAPI)'}</dt><dd lang="en">${esc(extra.meaning)}</dd>` : ''}
    </dl>
    <div class="kn-acts">
      ${fav('names', n.id)}
      <button type="button" data-kn="name-learned" data-no="${n.no}" aria-pressed="${learned}">${learned ? (isBn() ? '✓ মুখস্থ/শেখা হয়েছে' : '✓ Learned') : (isBn() ? 'শেখা হিসেবে চিহ্নিত করুন' : 'Mark as Learned')}</button>
      <button type="button" data-kn="name-copy" data-no="${n.no}">${isBn() ? 'কপি' : 'Copy'}</button>
    </div>
  </section>`;
}

const nameCard = (n) => {
  const learned = readLearnedNames().includes(Number(n.no));
  return `<li class="kn-name${learned ? ' is-learned' : ''}">
    <div class="kn-namehead">
      <span class="kn-no" aria-label="${t('kn_nameNo')} ${esc(n.no)}">${learned ? '✓ ' : ''}${N(n.no)}</span>
      ${fav('names', n.id)}
    </div>
    <button type="button" class="kn-name-tap" data-kn="name-open" data-no="${n.no}">
      <p class="kn-ar" dir="rtl" lang="ar">${esc(n.arabic)}</p>
      <b lang="en">${esc(n.en)}</b>
      <small class="kn-bn" lang="bn">${esc(n.bn)}</small>
      <span class="kn-mean" lang="en">${esc(n.meaningEn)}</span>
      <span class="kn-mean kn-bn" lang="bn">${esc(n.meaningBn)}</span>
    </button>
  </li>`;
};

function nameItems() {
  const q = query.names;
  const items = data.names.entries.filter(
    (n) => (!favOnly || isFavorite(knowledgeState(), 'names', n.id)) && matches(q, n.arabic, n.en, n.bn, n.meaningEn, n.meaningBn, String(n.no))
  );
  return items.length
    ? `<ul class="kn-names">${items.map(nameCard).join('')}</ul>`
    : `<p class="kn-muted">${favOnly ? t('kn_noFavNames') : t('kn_noResults')}</p>`;
}

function nameList() {
  const m = data.names;
  const learned = readLearnedNames().length;
  return `${nameDetailPanel()}
  <div class="kn-deed-progress">
    <p class="kn-muted">${isBn() ? `শেখার অগ্রগতি: ${N(learned)} / ৯৯ নাম` : `Learning progress: ${N(learned)} / 99 names`}</p>
    <div class="kn-bar" role="progressbar" aria-valuemin="0" aria-valuemax="99" aria-valuenow="${learned}"><i style="--p:${learned / 99}"></i></div>
  </div>
  <div class="kn-tools"><input id="kn-q" type="search" value="${esc(query.names)}" placeholder="${t('kn_searchNames')}" aria-label="${t('kn_searchNames')}"></div>
  <div class="kn-chips" role="group"><button data-kn="favonly" aria-pressed="${favOnly}">${t('kn_favOnly')}</button></div>
  <p class="kn-muted">${t('kn_namesIntro')}</p>
  <div id="kn-list">${nameItems()}</div>
  <details class="kn-note"><summary>${t('kn_method')}</summary><p>${esc(m.title)}</p><p>${esc(m.note)}</p><ul>${(m.sources ?? []).map((s) => `<li><a href="${esc(s)}" target="_blank" rel="noopener">${esc(s)}</a></li>`).join('')}</ul><p class="kn-muted">${t('kn_namesSourceNote')}</p></details>`;
}

function pageTitleText() {
  if (route.page === 'library') return isBn() ? 'আন্তর্জাতিক হাদিস গ্রন্থ' : 'Global Hadith Collections';
  if (route.page === 'duas') return isBn() ? 'দৈনিক দোয়া লাইব্রেরি' : 'Daily Dua Library';
  return t(
    route.page === 'home' ? 'knowledge'
    : route.page === 'hadith' ? 'kn_hadith'
    : route.page === 'read' ? 'kn_readTitle'
    : route.page === 'deeds' ? 'kn_deeds'
    : route.page === 'names' ? 'kn_names'
    : 'kn_dhikr'
  );
}

function page() {
  if (route.page === 'dhikr') return dhikrPage();
  if (route.page === 'library') return hadithLibraryView();
  if (route.page === 'duas') return duaLibraryView();
  if (loadError) return `<p class="kn-warn">${t('kn_dataError')}</p>`;
  if (!data) return `<p class="kn-muted">${t('kn_loading')}</p>`;
  const p = route.page;
  if (p === 'hadith') return route.id ? hadithDetail(route.id) : hadithList();
  if (p === 'read') return readPage();
  if (p === 'deeds') return route.id ? deedDetail(route.id) : deedList();
  if (p === 'names') return nameList();
  return home();
}

const head = () =>
  route.page === 'home' && !route.id
    ? `<h1 tabindex="-1">${t('knowledge')}</h1>`
    : `<div class="kn-head"><button class="back" data-kn="back">${t('kn_back')}</button><h1 tabindex="-1">${pageTitleText()}</h1></div>`;

const shell = () => `<div id="kn">${head()}<div id="kn-body">${page()}</div></div>`;

const paint = (swap) => {
  const el = document.querySelector('#kn');
  if (!el) return;
  el.outerHTML = shell();
  if (route.page === 'dhikr') dhikrAfterPaint();
  if (baseOf() === 'knowledge' && ctx) document.title = `${pageTitleText()} | MUWAZIB`;
  if (swap === true) document.querySelector('#kn-body')?.classList.add('kn-swap');
};

function open(r) {
  const h = knowledgeHash(r);
  if (h === location.hash) return;
  memo.set(location.hash, scrollY);
  history.pushState({ kn: (history.state?.kn || 0) + 1 }, '', h);
  sync();
  paint(true);
  scrollTo(0, 0);
  focusHead();
}

function back() {
  if ((history.state?.kn || 0) > 0) {
    history.back();
    return;
  }
  const up = route.id ? { page: route.page } : { page: 'home' };
  history.replaceState(history.state, '', knowledgeHash(up));
  sync();
  paint(true);
  scrollTo(0, 0);
  focusHead();
}

const focusHead = () => document.querySelector('#kn h1')?.focus({ preventScroll: true });

function traverse() {
  if (baseOf() !== 'knowledge') { at = null; return; }
  if (at === location.hash) return;
  const y = memo.get(location.hash) ?? 0;
  sync();
  paint(true);
  scrollTo(0, y);
  focusHead();
}

function notify(k) {
  const el = document.querySelector('#toast');
  if (!el) return;
  const msg = typeof k === 'string' && ctx?.t(k) !== k ? t(k) : k;
  el.textContent = msg;
  setTimeout(() => { if (el.textContent === msg) el.textContent = ''; }, 3000);
}

async function ensure() {
  if (data || loading) return;
  loading = true;
  try {
    data = await datasets();
  } catch (e) {
    console.warn(e);
    loadError = true;
  }
  loading = false;
  paint();
}

function markRead(id) {
  const day = iso(new Date());
  const before = dailyCount(knowledgeState(), day);
  knowledgeChange((k) => setHadithRead(k, id, day)).then(
    (k) => {
      const after = dailyCount(k, day);
      paint();
      notify(after >= DAILY_GOAL && before < DAILY_GOAL ? 'kn_goalDone' : isHadithRead(k, id) ? 'kn_marked' : 'kn_unmarked');
    },
    () => notify('kn_saveFail')
  );
}

function click(e) {
  const el = e.target.closest?.('#kn [data-kn]');
  if (!el) return;
  const a = el.dataset.kn;
  if (a === 'back') { back(); return; }
  if (!data && a !== 'go') return;
  if (a === 'go') { open({ page: el.dataset.p, id: el.dataset.id }); return; }
  if (a === 'next') { open({ page: 'hadith', id: el.dataset.id }); return; }
  if (a === 'random') {
    const entries = data.hadith.entries;
    if (entries.length) open({ page: 'hadith', id: entries[Math.floor(Math.random() * entries.length)].id });
    return;
  }
  if (a === 'lang') { reader = el.dataset.v; paint(); return; }
  if (a === 'cat') { category = el.dataset.v; paint(); return; }
  if (a === 'dtab') { deedTab = el.dataset.v; paint(); return; }
  if (a === 'favonly') { favOnly = !favOnly; paint(); return; }
  if (a === 'read') { markRead(el.dataset.id); return; }
  if (a === 'name-open') {
    selectedNameNo = Number(el.dataset.no);
    paint();
    document.querySelector('.kn-name-modal')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    return;
  }
  if (a === 'name-close') { selectedNameNo = null; paint(); return; }
  if (a === 'name-learned') {
    const added = toggleLearnedName(Number(el.dataset.no));
    notify(added ? (isBn() ? 'শেখা হিসেবে সংরক্ষিত' : 'Marked as learned') : (isBn() ? 'শেখা তালিকা থেকে সরানো হয়েছে' : 'Unmarked'));
    paint();
    return;
  }
  if (a === 'name-copy') {
    const n = data.names.entries.find((x) => Number(x.no) === Number(el.dataset.no));
    if (n) navigator.clipboard?.writeText(`${n.no}. ${n.arabic}\n${n.en} (${n.bn})\n${n.meaningEn} — ${n.meaningBn}`).then(() => notify('kn_copied'), () => notify('kn_copyFail'));
    return;
  }
  if (a === 'fav') {
    const { g, id } = el.dataset;
    knowledgeChange((k) => toggleFavorite(k, g, id)).then(
      (k) => {
        const on = isFavorite(k, g, id);
        for (const b of document.querySelectorAll(`#kn .kn-fav[data-g="${g}"]`)) {
          if (b.dataset.id === id) {
            b.setAttribute('aria-pressed', String(on));
            const l = t(on ? 'kn_unfav' : 'kn_fav');
            b.setAttribute('aria-label', l);
            b.title = l;
            if (b === el) pulse(b);
          }
        }
        if (g === 'names' && favOnly) paint();
      },
      () => notify('kn_saveFail')
    );
    return;
  }
  if (a === 'done') {
    knowledgeChange((k) => toggleDeed(k, el.dataset.id, iso(new Date()))).then(paint, () => notify('kn_saveFail'));
    return;
  }
  if (a === 'copy' || a === 'share') {
    const h = hadithById(el.dataset.id);
    const text = `${h.ar}\n\n${(reader ?? ctx.lang) === 'bn' ? h.bn : h.en}\n\n${refOf(h)} (${h.gradeArabic ?? h.grade}). ${t('kn_publisher')}: HadeethEnc.com`;
    if (a === 'share' && navigator.share) {
      navigator.share({ title: refOf(h) || 'Hadith', text }).catch(() => {});
    } else {
      navigator.clipboard?.writeText(text).then(() => notify('kn_copied'), () => notify('kn_copyFail'));
    }
  }
}

function input(e) {
  if (e.target.id !== 'kn-q') return;
  const p = route.page;
  query[p] = e.target.value;
  const list = document.querySelector('#kn-list');
  if (!list) return;
  list.innerHTML = p === 'hadith' ? hadithItems() : p === 'read' ? readItems() : nameItems();
}

export const knowledgeView = (c) => {
  ctx = { ...c };
  setDhikrContext(ctx);
  setHadithLibContext(ctx, () => { if (baseOf() === 'knowledge' && route.page === 'library') paint(); });
  setDuaContext(ctx, () => { if (baseOf() === 'knowledge' && route.page === 'duas') paint(); });
  sync();
  ensure();
  dhikrEnsure(() => { if (baseOf() === 'knowledge' && (route.page === 'home' || route.page === 'dhikr')) paint(); });
  return `<div id="kn-root">${shell()}</div>`;
};

let bound = false;
export async function knowledgeInit() {
  if (!bound) {
    bound = true;
    bindDhikr();
    bindHadithLibrary();
    bindDuaLibrary();
    document.addEventListener('click', click);
    document.addEventListener('input', input);
    addEventListener('hashchange', traverse);
    try { history.scrollRestoration = 'manual'; } catch {}
    addEventListener('scroll', () => { if (at) memo.set(at, scrollY); }, { passive: true });
  }
  await knowledgeLoad().catch((e) => console.warn(e));
}
