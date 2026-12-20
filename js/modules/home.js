import{prayerCompactStrip}from'./prayer-times.js';import{getHijriAdjustment,setHijriAdjustment,loadIslamicEvents}from'../services/hijri.js';import { planned, VERSION } from '../config.js';
import { iso, addDays, toDate, summarize, PRAYERS } from '../services/tracker.js';
import { five, num } from './salah.js';
import { icon, mark } from './icons.js';
import { hijriFor, formatHijri, syncHijriMonth, hijriMonthGrid } from '../services/hijri.js';
import { buildActivityIndex, getTasbihSnapshot, getHadithIdsSnapshot } from '../services/activity.js';
import { loadHeroHadithPool, currentHeroHadith, stepHeroHadith, ROTATE_MS } from '../services/hero-hadith.js';
import { shouldShowBackupReminder, getLastBackupAt, getBackupSnoozeUntil, getBackupDaysSince, snoozeBackupReminder } from '../services/backup-reminder.js';
import { loadHifz, counts as hifzCounts } from '../services/hifz.js';
import { loadAkhirah, evaluateSummary } from '../services/akhirah.js';
import { knowledgeState } from '../services/knowledge.js';
import { getLastRead } from '../quran-reading/progress.js';

export const areaList = (t) =>
  `<ul class="areas">${planned()
    .filter((p) => p !== 'salah')
    .map(
      (p) =>
        `<li><a href="#${p}"><i>${icon(p)}</i><b>${t(p)}</b><small>${t('d_' + p)}</small><em>${t(
          ['salah', 'worship', 'quran', 'dhikr', 'knowledge', 'activities', 'akhirah'].includes(p) ? 'open' : 'planned'
        )}</em></a></li>`
    )
    .join('')}</ul>`;

export const HEAT_WEEKS = 6;
let rotateTimer = null;
let hijriCalOpen = false;
let hijriViewOffset = 0;

export let lastT = (k) => k;

function heatDays(today, weeks = HEAT_WEEKS) {
  const lead = (toDate(today).getDay() + 1) % 7;
  const start = addDays(today, -lead - (weeks - 1) * 7);
  return Array.from({ length: weeks * 7 }, (_, i) => {
    const d = addDays(start, i);
    return { d, future: d > today };
  });
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function activitySummaryText(act, lang, t) {
  const N = (v) => num(lang, v);
  const parts = [];
  if (act.onTime > 0) parts.push(lang === 'bn' ? `${N(act.onTime)} ওয়াক্ত সময়মতো` : `${N(act.onTime)} on time`);
  if (act.qada > 0) parts.push(lang === 'bn' ? `${N(act.qada)} কাজা` : `${N(act.qada)} qadha`);
  if (act.missed > 0) parts.push(lang === 'bn' ? `${N(act.missed)} বাদ` : `${N(act.missed)} missed`);
  if (act.hadith > 0) parts.push(lang === 'bn' ? `${N(act.hadith)} হাদিস` : `${N(act.hadith)} hadith`);
  if (act.dhikr > 0) parts.push(lang === 'bn' ? `${N(act.dhikr)} যিকির` : `${N(act.dhikr)} dhikr`);
  if (act.deeds > 0) parts.push(lang === 'bn' ? `${N(act.deeds)} আমল` : `${N(act.deeds)} deeds`);
  if (act.tasbih > 0) parts.push(lang === 'bn' ? `${N(act.tasbih)} তাসবিহ` : `${N(act.tasbih)} tasbih`);
  if (act.hifz > 0) parts.push(lang === 'bn' ? `${N(act.hifz)} আয়াত মুখস্থ` : `${N(act.hifz)} ayahs memorized`);
  if (act.akhirahComplete) parts.push(lang === 'bn' ? 'আখিরাহ সম্পন্ন' : 'Akhirah complete');
  return parts.length ? parts.join(' · ') : lang === 'bn' ? 'কোনো রেকর্ড নেই' : 'No activity recorded';
}

function heat(ctx, sum, today) {
  const { t, lang } = ctx;
  const days = heatDays(today);
  const getAct = buildActivityIndex(sum);
  const loc = lang === 'bn' ? 'bn-BD' : 'en-GB';
  const f = (d, o) => new Intl.DateTimeFormat(loc, o).format(toDate(d));

  const cells = days
    .map(({ d, future }, i) => {
      const n = sum.level(d);
      const q = sum.qadaCount?.(d) ?? 0;
      const qual = sum.quality?.(d) ?? 0;
      const act = getAct(d);
      const first = i === 0 || d.endsWith('-01');
      const day = toDate(d).getDate();
      const dateLbl = f(d, { weekday: 'long', day: 'numeric', month: 'long' });
      const actTxt = activitySummaryText(act, lang, t);
      const hij = hijriFor(d);
      const hijShort = hij.unavailable ? (lang === 'bn' ? 'হিজরি তারিখ পাওয়া যায়নি' : 'Hijri date unavailable') : `${num(lang, hij.day)} ${lang === 'bn' ? hij.bn : hij.en}`;
      const label = `${dateLbl} (${hijShort}): ${actTxt}`;
      const qCls = q > 0 ? ' has-qada' : '';
      const dotCls = act.otherTotal > 0 ? ' has-other' : '';
      const styleAttr = n > 0 ? ` style="--q:${(qual / 100).toFixed(2)}"` : '';
      return `<button class="hc l${n}${qCls}${dotCls}${d === today ? ' now' : ''}${future ? ' fut' : ''}" data-day="${d}" data-summary="${esc(actTxt)}" data-date-lbl="${esc(dateLbl)}" data-hijri="${esc(hijShort)}"${styleAttr} aria-label="${esc(label)}" title="${esc(label)}"${future ? ' disabled' : ''}${d === today ? ' aria-current="date"' : ''}>${first ? `<small class="hm" aria-hidden="true">${f(d, { month: 'short' })}</small>` : ''}<span aria-hidden="true">${num(lang, day)}</span>${n === PRAYERS.length && q === 0 ? '<i aria-hidden="true">✓</i>' : q > 0 ? '<i class="q-mark" aria-hidden="true">●</i>' : act.otherTotal > 0 ? '<i class="act-dot" aria-hidden="true"></i>' : ''}</button>`;
    })
    .join('');

  return `<figure class="heat" aria-label="${t('recent')}"><figcaption><b>${t('recent')}</b><span>${f(days[0].d, { day: 'numeric', month: 'short' })} – ${f(today, { day: 'numeric', month: 'short' })}</span></figcaption><div class="heat-days" aria-hidden="true">${t('week').split(' ').map((w) => `<em>${w}</em>`).join('')}</div><div class="heat-grid">${cells}</div><div class="heat-hover-tip" id="heat-tip" aria-live="polite"><span class="ht-muted">${lang === 'bn' ? 'যেকোনো তারিখে কার্সার রাখুন বা ট্যাপ করুন' : 'Hover any date to preview daily activity'}</span></div><div class="heat-legend" aria-hidden="true"><span>${t('heatLess')}</span>${[0, 1, 2, 3, 4, 5].map((i) => `<i class="hc l${i}"></i>`).join('')}<span>${t('heatMore')}</span><span class="leg-sep"></span><i class="hc l5 has-qada leg-q" title="Qadha"></i><small>${lang === 'bn' ? 'কাজা' : 'Qadha'}</small></div><p class="heat-hint">${t('heatHint')}</p></figure>`;
}

function hijriCalendarCard(lang, today) {
  const now = toDate(today);
  const viewDate = new Date(now.getFullYear(), now.getMonth() + hijriViewOffset, 1);
  const y = viewDate.getFullYear();
  const m = viewDate.getMonth() + 1;
  const grid = hijriMonthGrid(y, m);
  const firstHij = grid[0]?.h;
  const lastHij = grid[grid.length - 1]?.h;
  const loc = lang === 'bn' ? 'bn-BD' : 'en-GB';
  const gTitle = new Intl.DateTimeFormat(loc, { month: 'long', year: 'numeric' }).format(viewDate);
  const hTitle =
    firstHij && lastHij && !firstHij.unavailable && !lastHij.unavailable
      ? firstHij.month === lastHij.month
        ? `${lang === 'bn' ? firstHij.bn : firstHij.en} ${num(lang, firstHij.year)}`
        : `${lang === 'bn' ? firstHij.bn : firstHij.en} – ${lang === 'bn' ? lastHij.bn : lastHij.en} ${num(lang, lastHij.year)}`
      : '';
  const lead = (viewDate.getDay() + 1) % 7;
  const todayHij = hijriFor(today);
  const wk = lang === 'bn' ? ['শনি', 'রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র'] : ['Sa', 'Su', 'Mo', 'Tu', 'We', 'Th', 'Fr'];
  const srcTag = todayHij.unavailable ? (lang === 'bn' ? 'হিজরি তারিখ পাওয়া যায়নি' : 'Hijri date unavailable') : todayHij.source === 'aladhan' ? (lang === 'bn' ? 'AlAdhan API' : 'AlAdhan live') : lang === 'bn' ? 'উম্মুল কুরা (অফলাইন)' : 'Umm al-Qura';

  const cells = grid
    .map(
      ({ gDate, gDay, h }) =>
        `<div class="hij-cell${gDate === today ? ' is-today' : ''}" title="${esc(formatHijri(h, lang))} · ${gDate}"><b class="hij-d">${h.unavailable ? '—' : num(lang, h.day)}</b><small class="hij-g">${num(lang, gDay)}</small></div>`
    )
    .join('');

  return `<section class="hijri-card" aria-label="${lang === 'bn' ? 'ইসলামিক হিজরি ক্যালেন্ডার' : 'Islamic Hijri Calendar'}">
    <div class="hijri-head">
      <div>
        <h2>${lang === 'bn' ? 'ইসলামিক হিজরি ক্যালেন্ডার' : 'Islamic Calendar'}</h2>
        <p class="hijri-today"><b>${esc(formatHijri(todayHij, lang))}</b>${todayHij.ar ? ` · <span class="hij-ar" lang="ar" dir="rtl">${esc(todayHij.ar)}</span>` : ''}</p>
      </div>
      <div class="hijri-nav">
        <button type="button" class="hijri-btn" data-hij-step="-1" aria-label="${lang === 'bn' ? 'আগের মাস' : 'Previous month'}">‹</button>
        <span class="hijri-meta"><b>${esc(hTitle)}</b><small>${esc(gTitle)}</small></span>
        <button type="button" class="hijri-btn" data-hij-step="1" aria-label="${lang === 'bn' ? 'পরের মাস' : 'Next month'}">›</button>
        <button type="button" class="hijri-toggle" data-hij-toggle aria-expanded="${hijriCalOpen}">${hijriCalOpen ? (lang === 'bn' ? 'সংক্ষিপ্ত' : 'Hide grid') : (lang === 'bn' ? 'মাস দেখুন' : 'View month')}</button>
      </div>
    </div>
    ${hijriCalOpen ? `<div class="hij-week" aria-hidden="true">${wk.map((w) => `<em>${w}</em>`).join('')}</div><div class="hij-grid">${'<i class="hij-empty"></i>'.repeat(lead)}${cells}</div>` : ''}
    <p class="hijri-note">${lang === 'bn' ? 'উৎস:' : 'Source:'} ${srcTag}</p>
  <div class="hijri-controls">
        <div class="hijri-adjust" role="group" aria-label="${lang==='bn'?'হিজরি তারিখ সমন্বয়':'Hijri date adjustment'}">
          <small class="muted">${lang==='bn'?'চাঁদ দেখা সমন্বয়':'Moon-sighting adjust'}:</small>
          ${[-2,-1,0,1,2].map(d=>`<button type="button" class="hijri-adj-btn${getHijriAdjustment()===d?' is-on':''}" data-hij-adj="${d}">${d>0?'+'+d:d}</button>`).join('')}
        </div>
        <div id="hijri-events-slot" class="hijri-events"></div>
      </div>
      <p class="hijri-note muted">${lang==='bn'?'চাঁদ দেখার উপর ভিত্তি করে হিজরি তারিখ ১–২ দিন পরিবর্তন হতে পারে।':'Calculated Hijri dates may vary by 1–2 days according to local moon sighting.'}</p>
    </section>`;
}

function backupReminderCard(ctx, sum) {
  const { t, lang } = ctx;
  const lastBackupAt = getLastBackupAt();
  const snoozedUntil = getBackupSnoozeUntil();
  if (!shouldShowBackupReminder({ lastBackupAt, snoozedUntil, firstDataDate: sum?.start })) return '';
  const days = getBackupDaysSince(lastBackupAt);
  const msg = days === null ? t('br_never') : t('br_since').replace('{days}', num(lang, days));
  return `<section class="br-card" id="backup-reminder" aria-label="${esc(t('br_title'))}">
    <div>
      <strong>${esc(t('br_title'))}</strong>
      <p class="muted">${esc(msg)}</p>
    </div>
    <div class="row">
      <button type="button" class="rd-btn rd-btn-sm rd-btn-primary" id="export">${esc(t('br_exportNow'))}</button>
      <button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" id="br-dismiss-btn">${esc(t('br_dismiss'))}</button>
    </div>
  </section>`;
}

function heroHadithMarkup(lang, t) {
  const h = currentHeroHadith();
  if (!h) {
    return `<h2>${t('reminder')}</h2><p class="hr-text">${t('r')[new Date().getDate() % 3]}</p>`;
  }
  const text = lang === 'bn' && h.bn ? h.bn : h.en;
  const ref = h.collection || h.reference ? `${h.collection ? h.collection + ' · ' : ''}${String(h.reference || '').split('\n')[0].slice(0, 64)}` : '';
  return `<div class="hr-head"><h2>${lang === 'bn' ? 'সহিহ হাদিস' : 'Sahih Hadith'}</h2><button type="button" class="hr-next" id="hero-hadith-next" aria-label="${lang === 'bn' ? 'পরের হাদিস' : 'Next hadith'}">↻</button></div><p class="hr-text">${esc(text)}</p>${ref ? `<small class="hr-ref">${esc(ref)} · <a href="#knowledge/hadith/${encodeURIComponent(h.id)}">${lang === 'bn' ? 'সম্পূর্ণ পড়ুন' : 'Read full'}</a></small>` : ''}`;
}

const HOME_MORE_SESSION_KEY = 'muwazib-home-more-open';
function isHomeMoreOpen() {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(HOME_MORE_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}
function setHomeMoreOpen(open) {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(HOME_MORE_SESSION_KEY, open ? '1' : '0');
    }
  } catch {
    /* ignore sessionStorage restriction */
  }
}

function bindHomeInteractions(lang) {
  const moreEl = document.getElementById('home-more');
  if (moreEl && !moreEl.dataset.bound) {
    moreEl.dataset.bound = '1';
    moreEl.addEventListener('toggle', () => setHomeMoreOpen(!!moreEl.open));
  }
  const tip = document.getElementById('heat-tip');
  const grid = document.querySelector('.heat-grid');
  if (tip && grid && !grid.dataset.bound) {
    grid.dataset.bound = '1';
    const show = (e) => {
      const btn = e.target.closest?.('.hc');
      if (!btn || !btn.dataset.summary) return;
      tip.innerHTML = `<b>${esc(btn.dataset.dateLbl)}</b> <span class="ht-hij">(${esc(btn.dataset.hijri)})</span><br><span>${esc(btn.dataset.summary)}</span>`;
    };
    grid.addEventListener('mouseover', show);
    grid.addEventListener('focusin', show);
  }

  const nextBtn = document.getElementById('hero-hadith-next');
  if (nextBtn && !nextBtn.dataset.bound) {
    nextBtn.dataset.bound = '1';
    nextBtn.addEventListener('click', () => {
      stepHeroHadith();
      const box = document.getElementById('hero-hadith-box');
      if (box) {
        box.classList.remove('is-swap');
        void box.offsetWidth;
        box.classList.add('is-swap');
        box.innerHTML = heroHadithMarkup(lang, lastT);
        bindHomeInteractions(lang);
      }
    });
  }

  document.querySelectorAll('[data-hij-step], [data-hij-toggle]').forEach((b) => {
    if (b.dataset.bound) return;
    b.dataset.bound = '1';
    b.addEventListener('click', () => {
      if (b.hasAttribute('data-hij-toggle')) hijriCalOpen = !hijriCalOpen;
      else {
        hijriViewOffset += Number(b.dataset.hijStep || 0);
        hijriCalOpen = true;
      }
      const root = document.getElementById('hijri-slot');
      if (root) {
        root.innerHTML = hijriCalendarCard(lang, iso(new Date()));
        bindHomeInteractions(lang);
      }
      const now = new Date();
      const vd = new Date(now.getFullYear(), now.getMonth() + hijriViewOffset, 1);
      syncHijriMonth(vd.getFullYear(), vd.getMonth() + 1).then((updated) => {
        if (updated) {
          const s = document.getElementById('hijri-slot');
          if (s) {
            s.innerHTML = hijriCalendarCard(lang, iso(new Date()));
            bindHomeInteractions(lang);
          }
        }
      });
    });
  });
}

function hydrateHomeAsync(ctx) {
  const { lang, t } = ctx;
  const now = new Date();
  // Load verified short hadith pool once & rotate every 15 min
  loadHeroHadithPool().then(() => {
    const box = document.getElementById('hero-hadith-box');
    if (box) {
      box.innerHTML = heroHadithMarkup(lang, t);
      bindHomeInteractions(lang);
    }
  });
  // Sync Hijri month from AlAdhan API (cached 7 days)
  syncHijriMonth(now.getFullYear(), now.getMonth() + 1).then((updated) => {
    if (updated) {
      const slot = document.getElementById('hijri-slot');
      if (slot) {
        slot.innerHTML = hijriCalendarCard(lang, iso(new Date()));
        bindHomeInteractions(lang);
      }
    }
  });
  loadIslamicEvents().then((ev) => {
    const el = document.getElementById('hijri-events-slot');
    if (el && ev.ok && ev.next) {
      el.innerHTML = `<small>${lang==='bn'?'পরবর্তী ইসলামিক দিবস':'Next occasion'}: <b>${esc(ev.next.name)}</b> · ${esc(ev.next.hijri_date)}</small>`;
    }
  });
  // Auto-rotate hero hadith every 15 minutes
  if (!rotateTimer) {
    rotateTimer = setInterval(() => {
      const box = document.getElementById('hero-hadith-box');
      if (!box) return;
      box.classList.remove('is-swap');
      void box.offsetWidth;
      box.classList.add('is-swap');
      box.innerHTML = heroHadithMarkup(document.documentElement.lang || lang, t);
      bindHomeInteractions(document.documentElement.lang || lang);
    }, ROTATE_MS);
  }
}

function akhirahHomeCardMarkup(ctx) {
  const cfg = loadAkhirah();
  if (!cfg) return '';
  const { t, lang } = ctx;
  const today = iso(new Date());
  const summary = evaluateSummary(cfg, {
    hifz: loadHifz(),
    knowledge: knowledgeState(),
    tasbih: getTasbihSnapshot(),
    hadithIds: getHadithIdsSnapshot(),
  }, today);
  if (!summary) return '';
  const partsLabel = t('ak_homeParts')
    .replace('{done}', num(lang, summary.today.completedParts))
    .replace('{total}', num(lang, summary.today.includedParts));
  const weekLabel = t('ak_homeWeek')
    .replace('{done}', num(lang, summary.thisWeek.daysDone))
    .replace('{target}', num(lang, summary.thisWeek.target));
  return `<section class="ak-home-card" aria-label="${esc(t('akhirah'))}">
    <div class="ak-home-body">
      <strong>${esc(t('akhirah'))}</strong>
      <span class="muted">${esc(partsLabel)} · ${esc(weekLabel)}</span>
    </div>
    <a class="rd-btn rd-btn-sm rd-btn-ghost" href="#akhirah">${esc(t('ak_open'))}</a>
  </section>`;
}
function hifzHomeLinkMarkup(ctx) {
  const { t, lang } = ctx;
  const today = iso(new Date());
  const due = hifzCounts(loadHifz(), today).due;
  if (due <= 0) return '';
  const label = t('hf_homeDue').replace('{n}', num(lang, due));
  return `<p class="hf-home-link"><a href="#quran/memorize">${esc(label)}</a></p>`;
}
function reminderBannerMarkup(ctx){const{t,reminderBanner}=ctx;if(!reminderBanner)return '';return `<section class="rem-banner" id="reminder-banner" role="status" aria-live="polite"><div><strong>${esc(reminderBanner.title)}</strong><p class="muted">${esc(reminderBanner.body)}</p></div><div class="row"><button type="button" class="rd-btn rd-btn-sm" id="rem-banner-dismiss">${esc(t('rem_bannerDismiss'))}</button></div></section>`;}function catchUpBannerMarkup(ctx){const{t,lang,catchUp}=ctx;if(!catchUp)return '';const pName=t('rem_'+catchUp.prayer);const msg=t('cu_msg').replace('{prayer}',pName).replace('{m}',num(lang,catchUp.minutesAgo));return `<section class="catchup-banner" id="catchup-banner" aria-label="${esc(t('cu_title'))}"><div><strong>${esc(t('cu_title'))}</strong><p class="muted">${esc(msg)}</p></div><div class="row"><a class="rd-btn rd-btn-sm rd-btn-primary" href="#salah">${esc(t('cu_mark'))}</a><button type="button" class="rd-btn rd-btn-sm" id="cu-dismiss-btn" data-cu-key="${esc(catchUp.key)}">${esc(t('cu_dismiss'))}</button></div></section>`;}function todaySoFarMarkup(sum, today, lang, t) {
  const act = buildActivityIndex(sum)(today);
  const raw = activitySummaryText(act, lang, t);
  const emptyMarker = lang === 'bn' ? 'কোনো রেকর্ড নেই' : 'No activity recorded';
  const text = raw === emptyMarker ? t('hs_todayEmpty') : t('hs_todayLabel').replace('{summary}', raw);
  return `<p class="home-today-sofar" id="home-today-sofar">${esc(text)}</p>`;
}

function welcomeBackCardMarkup(ctx) {
  const { t, welcomeBackActive } = ctx;
  if (!welcomeBackActive) return '';
  const last = getLastRead();
  const hasLast = !!(last && Number.isInteger(last.surah) && last.surah >= 1 && last.surah <= 114 && Number.isInteger(last.ayah) && last.ayah >= 1);
  const continueBtn = hasLast
    ? `<a class="rd-btn rd-btn-sm rd-btn-ghost" href="#quran/read/${last.surah}/${last.ayah}">${esc(t('wb_continueReading'))}</a>`
    : '';
  return `<section class="wb-card" id="welcome-back-card" role="status" aria-label="${esc(t('wb_title'))}">
    <div class="wb-body">
      <strong>${esc(t('wb_title'))}</strong>
      <p class="muted">${esc(t('wb_body'))}</p>
    </div>
    <div class="wb-actions">
      <a class="rd-btn rd-btn-sm rd-btn-primary" href="#salah">${esc(t('wb_recordPrayer'))}</a>
      ${continueBtn}
      <button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" id="wb-dismiss-btn">${esc(t('wb_dismiss'))}</button>
    </div>
  </section>`;
}

function quickLinksMarkup(t) {
  const links = [
    { href: '#quran', iconKey: 'quran', label: t('quran') },
    { href: '#dhikr', iconKey: 'dhikr', label: t('dhikr') },
    { href: '#knowledge/hadith', iconKey: 'knowledge', label: t('ql_hadith') },
    { href: '#knowledge', iconKey: 'knowledge', label: t('knowledge') },
  ];
  return `<div class="home-quick-links" role="group" aria-label="${esc(t('ql_label'))}">
    ${links.map((item) => `<a class="home-quick-link" href="${item.href}"><i>${icon(item.iconKey)}</i><span>${esc(item.label)}</span></a>`).join('')}
  </div>`;
}

export const home = (ctx) => {
  const { t, lang, records, state } = ctx;
  const level = ctx.homeLevel === 'restart' || ctx.homeLevel === 'build' ? ctx.homeLevel : 'steady';
  const today = iso(new Date());
  const sum = summarize(records, today);
  const now = new Date();
  const date = new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);
  const todayHij = hijriFor(today);
  const moreOpen = isHomeMoreOpen();
  const todayLine = todaySoFarMarkup(sum, today, lang, t);
  const streakLine = `<p class="streak"><b>${num(lang, sum.current)}</b> ${t('streak')}${sum.qadaTotal > 0 ? ` <small class="q-streak-note">(${num(lang, sum.onTimeStreak)} ${lang === 'bn' ? 'সময়মতো' : 'on-time'})</small>` : ''}</p>`;
  const banners = `${reminderBannerMarkup(ctx)}${catchUpBannerMarkup(ctx)}${welcomeBackCardMarkup(ctx)}`;
  const footerHtml = `<footer>${mark}<span>MUWAZIB ${VERSION}. ${t('privacy')}</span></footer>`;

  lastT = t;
  queueMicrotask(() => {
    bindHomeInteractions(lang);
    hydrateHomeAsync(ctx);
  });

  if (level === 'restart') {
    return `<header class="hero hero-float hero-compact">
    <div class="intro">
      <p class="date">${date} · <span class="date-hijri">${esc(formatHijri(todayHij, lang))}</span></p>
      <h1>${t('welcome')}</h1>
      <p>${t('support')}</p>
      <span class="crescent" aria-hidden="true"></span>
    </div>
  </header>
  <section class="progress progress-compact" data-heat="${state.palette}">
    <div>
      <h2>${t('todayTitle')} <strong>${num(lang, sum.level(today))}/${num(lang, 5)}</strong></h2>
      ${five(ctx, sum, today)}
      ${todayLine}
      <a class="back primary" href="#salah">${t('record')}</a>
    </div>
  </section>
  ${prayerCompactStrip(lang)}${banners}${hifzHomeLinkMarkup(ctx)}${akhirahHomeCardMarkup(ctx)}${backupReminderCard(ctx, sum)}${quickLinksMarkup(t)}
  <details class="home-more" id="home-more"${moreOpen ? ' open' : ''}>
    <summary>${esc(t('home_more'))}</summary>
    <div class="home-more-body">
      <aside class="reminder" id="hero-hadith-box" aria-live="polite">${heroHadithMarkup(lang, t)}</aside>
      <div class="home-more-heat" data-heat="${state.palette}">
        ${streakLine}
        ${heat(ctx, sum, today)}
      </div>
      <div id="hijri-slot">${hijriCalendarCard(lang, today)}</div>
      <section><h2>${t('areas')}</h2>${areaList(t)}</section>
    </div>
  </details>
  ${footerHtml}`;
  }

  if (level === 'build') {
    return `<header class="hero hero-float">
    <div class="intro">
      <p class="date">${date} · <span class="date-hijri">${esc(formatHijri(todayHij, lang))}</span></p>
      <h1>${t('welcome')}</h1>
      <p>${t('support')}</p>
      <span class="crescent" aria-hidden="true"></span>
    </div>
    <aside class="reminder" id="hero-hadith-box" aria-live="polite">${heroHadithMarkup(lang, t)}</aside>
  </header>
  <section class="progress progress-compact" data-heat="${state.palette}">
    <div>
      <h2>${t('todayTitle')} <strong>${num(lang, sum.level(today))}/${num(lang, 5)}</strong></h2>
      ${five(ctx, sum, today)}
      ${todayLine}
      ${streakLine}
      <a class="back primary" href="#salah">${t('record')}</a>
    </div>
  </section>
  ${banners}${hifzHomeLinkMarkup(ctx)}${akhirahHomeCardMarkup(ctx)}${backupReminderCard(ctx, sum)}${prayerCompactStrip(lang)}<div id="hijri-slot">${hijriCalendarCard(lang, today)}</div>
  <details class="home-more" id="home-more"${moreOpen ? ' open' : ''}>
    <summary>${esc(t('home_more'))}</summary>
    <div class="home-more-body">
      <div class="home-more-heat" data-heat="${state.palette}">
        ${heat(ctx, sum, today)}
      </div>
      <section><h2>${t('areas')}</h2>${areaList(t)}</section>
    </div>
  </details>
  ${footerHtml}`;
  }

  return `<header class="hero hero-float">
    <div class="intro">
      <p class="date">${date} · <span class="date-hijri">${esc(formatHijri(todayHij, lang))}</span></p>
      <h1>${t('welcome')}</h1>
      <p>${t('support')}</p>
      <span class="crescent" aria-hidden="true"></span>
    </div>
    <aside class="reminder" id="hero-hadith-box" aria-live="polite">${heroHadithMarkup(lang, t)}</aside>
  </header>
  <section class="progress" data-heat="${state.palette}">
    <div>
      <h2>${t('todayTitle')} <strong>${num(lang, sum.level(today))}/${num(lang, 5)}</strong></h2>
      ${five(ctx, sum, today)}
      ${todayLine}
      ${streakLine}
      <a class="back primary" href="#salah">${t('record')}</a>
    </div>
    ${heat(ctx, sum, today)}
  </section>
  ${banners}${hifzHomeLinkMarkup(ctx)}${akhirahHomeCardMarkup(ctx)}${backupReminderCard(ctx, sum)}${prayerCompactStrip(lang)}<div id="hijri-slot">${hijriCalendarCard(lang, today)}</div>
  <section><h2>${t('areas')}</h2>${areaList(t)}</section>
  ${footerHtml}`;
};
