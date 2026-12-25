import { fridayHtml, prayerName } from './friday-amal.js';
import { PRAYERS, iso, toDate, addDays, summarize } from '../services/tracker.js';
import { PALETTES } from '../config.js';
import {
  afterSalahSection,
  afterSalahChipHtml,
  afterSalahHistoryHtml,
  afterSalahPromptHtml,
  afterSalahFocusView,
  parseFocusHash,
} from './after-salah.js';

const SALAH_SECTIONS = Object.freeze(['calendar', 'stats', 'owed', 'amal-history']);
let openSection = null; // Single-open accordion state; cleared on leaving #salah

export function getOpenSalahSection() {
  return openSection;
}

export function setOpenSalahSection(id) {
  openSection = SALAH_SECTIONS.includes(id) ? id : null;
  return openSection;
}

export function toggleSalahSection(id) {
  if (!SALAH_SECTIONS.includes(id)) return openSection;
  openSection = openSection === id ? null : id;
  return openSection;
}

export function resetSalahSections() {
  openSection = null;
}

const fmt = (lang, d, o) => new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', o).format(toDate(d));
export const num = (lang, n) => n.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB', { useGrouping: false });
export const strokes = (sum, d) => `<div class="strokes" aria-hidden="true">${PRAYERS.map((p) => { const r = sum.byId.get(d + ':' + p); return `<i class="${r?.status ?? ''}${r?.status === 'fulfilled' ? ' on' : ''}${r?.fulfillmentType === 'qada' ? ' qada' : ''}"></i>`; }).join('')}</div>`;
export const cell = (ctx, sum, d, today) => {
  const { t, lang } = ctx;
  const n = sum.level(d);
  const q = sum.qadaCount?.(d) ?? 0;
  const qual = sum.quality?.(d) ?? 0;
  const ot = sum.onTimeCount?.(d) ?? 0;
  const label = `${fmt(lang, d, { day: 'numeric', month: 'long' })}: ${num(lang, n)}/${num(lang, 5)} ${t('done')}${q ? ` (${num(lang, ot)} ${t('on_time')}, ${num(lang, q)} ${t('qada')})` : ''}`;
  return `<button id="d-${d}" class="cell l${n}${q ? ' has-qada' : ''}${d === today ? ' now' : ''}"${n ? ` style="--q:${(qual / 100).toFixed(2)}"` : ''} data-day="${d}" aria-label="${label}" title="${label}"${d === ctx.date ? ' aria-current="date"' : ''}${d > today ? ' disabled' : ''}><span>${num(lang, toDate(d).getDate())}</span><small aria-hidden="true">${n === 5 && !q ? '✓' : n ? num(lang, n) + (q ? '•' : '') : ''}</small></button>`;
};
export const five = (ctx, sum, d) => `<ol class="five">${PRAYERS.map((p) => { const s = sum.byId.get(d + ':' + p)?.status; return `<li class="${s === 'fulfilled' ? 'on' : s === 'missed' ? 'no' : ''}"><i aria-hidden="true">${s === 'fulfilled' ? '✓' : s === 'missed' ? '✕' : ''}</i><span>${prayerName(p, ctx.t, ctx.lang, toDate(d))}</span><span class="sr">${ctx.t(s === 'fulfilled' ? 'done' : s === 'missed' ? 'missed' : 'pending')}</span></li>`; }).join('')}</ol>`;
export const palettes = ({ t, state }) => `<div class="pals" role="group" aria-label="${t('colour')}"><span>${t('colour')}</span>${PALETTES.map((c) => `<button id="pal-${c}" data-palette="${c}" data-heat="${c}" aria-pressed="${state.palette === c}" aria-label="${t(c)}" title="${t(c)}"><i></i></button>`).join('')}</div>`;

/* Every missed record is listed, grouped by month. */
function owed({ t, lang }, list) {
  if (!list.length) return `<p class="muted sl-small">${t('none')}</p>`;
  const months = new Map();
  for (const o of list) {
    const m = o.date.slice(0, 7);
    months.set(m, [...(months.get(m) ?? []), o]);
  }
  return [...months].map(([m, items], i) => `<details id="m-${m}"${i ? '' : ' open'}><summary>${fmt(lang, m + '-01', { month: 'long', year: 'numeric' })} (${num(lang, items.length)})</summary><ul class="owed">${items.map((o) => `<li><button class="link" id="o-${o.date}-${o.prayer}" data-day="${o.date}">${t(o.prayer)}, ${fmt(lang, o.date, { day: 'numeric', month: 'short' })}</button><button id="q-${o.date}-${o.prayer}" data-date="${o.date}" data-prayer="${o.prayer}" data-act="qada">${t('madeUp')}</button></li>`).join('')}</ul></details>`).join('');
}

function accordionSection(id, title, meta, bodyHtml) {
  const isOpen = openSection === id;
  return `<section class="sl-acc${isOpen ? ' is-open' : ''}" data-sl-acc-wrap="${id}">
    <button type="button" class="sl-acc-head" id="sl-acc-btn-${id}" data-salah-acc="${id}" aria-expanded="${isOpen}" aria-controls="sl-acc-body-${id}">
      <span class="sl-acc-title">${title}</span>
      <span class="sl-acc-right">${meta ? `<span class="sl-acc-meta">${meta}</span>` : ''}<span class="sl-acc-chev" aria-hidden="true">▾</span></span>
    </button>
    <div class="sl-acc-body" id="sl-acc-body-${id}" role="region" aria-labelledby="sl-acc-btn-${id}"${isOpen ? '' : ' hidden'}>${bodyHtml}</div>
  </section>`;
}

export function applySalahAccordionDom(id) {
  const root = document.querySelector('.salah-v2');
  if (!root) return;
  for (const sec of SALAH_SECTIONS) {
    const isOpen = id === sec;
    const wrap = root.querySelector(`[data-sl-acc-wrap="${sec}"]`);
    const btn = document.getElementById(`sl-acc-btn-${sec}`);
    const body = document.getElementById(`sl-acc-body-${sec}`);
    if (wrap) wrap.classList.toggle('is-open', isOpen);
    if (btn) btn.setAttribute('aria-expanded', String(isOpen));
    if (body) body.hidden = !isOpen;
  }
}

export function salah(ctx) {
  const focusPrayer = typeof location !== 'undefined' ? parseFocusHash(location.hash) : null;
  if (focusPrayer) {
    return afterSalahFocusView(focusPrayer, ctx);
  }

  const { t, lang, records, state } = ctx;
  const today = iso(new Date());
  const d = ctx.date ?? today;
  const isToday = d === today;
  const sum = summarize(records, today);
  const n = sum.level(d);
  const past = d < today;

  // Render active After Salah section first so state/dataset are initialized for chips & history
  const activeAmalHtml = afterSalahSection(ctx);
  const promptHtml = isToday ? afterSalahPromptHtml(ctx) : '';

  const rows = PRAYERS.map((p) => {
    const r = sum.byId.get(d + ':' + p);
    const s = r?.status;
    const type = r?.fulfillmentType;
    const name = prayerName(p, t, ctx.lang, toDate(d));
    const label = type ? t(type) : s === 'missed' ? t('missed') : past ? t('unrecorded') : t('pending');
    const b = (a) => `<button id="${p}-${a}" data-prayer="${p}" data-act="${a}" aria-pressed="${a === type || (a === 'missed' && s === 'missed')}" aria-label="${name}: ${t(a)}">${t(a)}</button>`;
    const chipHtml = isToday ? afterSalahChipHtml(p, ctx) : '';
    return `<li class="${type ? 'ok' : s === 'missed' ? 'due' : ''}">
      <div class="sl-row-main">
        <span class="mk" aria-hidden="true">${type ? '✓' : s === 'missed' ? '✕' : ''}</span>
        <div class="nm"><b>${name}</b><small>${label}</small></div>
        ${chipHtml}
      </div>
      <div class="acts">${b('on_time')}${past || s === 'missed' || type === 'qada' ? b('qada') : ''}${b('missed')}</div>
    </li>`;
  }).join('');

  const m = ctx.month ?? d.slice(0, 7);
  const first = m + '-01';
  const lead = (toDate(first).getDay() + 1) % 7;
  let days = '';
  for (let x = first; x.startsWith(m); x = addDays(x, 1)) {
    days += cell({ ...ctx, date: d }, sum, x, today);
  }

  const calBody = `<div class="month">
      <button id="pm" data-month="${addDays(first, -1).slice(0, 7)}" aria-label="${t('prevMonth')}">‹</button>
      <h3>${fmt(lang, first, { month: 'long', year: 'numeric' })}</h3>
      <button id="nm" data-month="${addDays(first, 31).slice(0, 7)}" aria-label="${t('nextMonth')}"${m >= today.slice(0, 7) ? ' disabled' : ''}>›</button>
    </div>
    <div class="cal">${t('week').split(' ').map((w) => `<em>${w}</em>`).join('')}${'<i></i>'.repeat(lead)}${days}</div>
    <div class="legend" aria-hidden="true">${num(lang, 0)}${[0, 1, 2, 3, 4, 5].map((i) => `<i class="cell l${i}"></i>`).join('')}${num(lang, 5)}</div>
    ${palettes(ctx)}`;

  const statItem = (label, value, big = false) => `<div class="sl-stat${big ? ' is-big' : ''}"><dt>${label}</dt><dd>${value}</dd></div>`;
  const rateText = sum.percent === null ? '–' : num(lang, sum.percent) + '%';
  const statsBody = `<div class="sl-report">
    <div class="sl-rep-group">
      <h3 class="sl-rep-sub">${t('sl_secStreaks')}</h3>
      <dl class="sl-stats-grid sl-stats-3">
        ${statItem(t('streak'), num(lang, sum.current), true)}
        ${statItem(t('longest'), num(lang, sum.longest), true)}
        ${statItem(lang === 'bn' ? 'সময়মতো ধারা' : 'On-time streak', num(lang, sum.onTimeStreak ?? 0), true)}
      </dl>
    </div>
    <div class="sl-rep-group">
      <h3 class="sl-rep-sub">${t('sl_secDays')}</h3>
      <dl class="sl-stats-grid sl-stats-2">
        ${statItem(t('full'), num(lang, sum.full))}
        ${statItem(t('partial'), num(lang, sum.partial))}
      </dl>
    </div>
    <div class="sl-rep-group">
      <h3 class="sl-rep-sub">${t('sl_secPrayers')}</h3>
      <dl class="sl-stats-grid sl-stats-2">
        ${statItem(t('total'), num(lang, sum.total))}
        ${statItem(`${t('on_time')} / ${t('qada')}`, `${num(lang, sum.onTimeTotal ?? 0)} / ${num(lang, sum.qadaTotal ?? 0)}`)}
        ${statItem(t('rate'), rateText)}
        ${statItem(t('unknown2'), num(lang, sum.unrecorded))}
      </dl>
    </div>
    <p class="muted sl-rate-note">${t('rateNote')}</p>
  </div>`;

  const owedBody = `<div id="owed">${owed(ctx, sum.outstanding)}</div>`;
  const amalHistoryBody = afterSalahHistoryHtml(ctx);

  const restBtn = past && PRAYERS.some((p) => (sum.byId.get(d + ':' + p)?.status ?? 'pending') === 'pending')
    ? `<p class="sl-rest-wrap"><button id="rest">${t('markRest')}</button></p>`
    : '';

  return `<div class="salah-v2" data-heat="${state.palette}">
    <h1 class="sl-title">${t('salah')}</h1>
    <div class="daybar sl-daybar">
      <button id="prev" data-day="${addDays(d, -1)}" aria-label="${t('prevDay')}">‹</button>
      <input id="pick-day" type="date" value="${d}" max="${today}" aria-label="${t('date')}">
      <button id="next" data-day="${addDays(d, 1)}" aria-label="${t('nextDay')}"${d >= today ? ' disabled' : ''}>›</button>
      <button id="today" data-day="${today}">${t('today')}</button>
    </div>
    <div class="sl-summary" role="status" aria-live="polite">
      <span class="sl-sum-date">${fmt(lang, d, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
      <span class="sl-sum-right"><strong>${num(lang, n)}/${num(lang, 5)}</strong> ${strokes(sum, d)}</span>
    </div>
    <ul class="prayers sl-prayers">${rows}</ul>
    ${promptHtml}
    ${restBtn}
    ${activeAmalHtml}
    <div class="sl-accordions">
      ${accordionSection('calendar', t('sl_calendar'), '', calBody)}
      ${accordionSection('stats', t('sl_streaksReport'), num(lang, sum.current), statsBody)}
      ${accordionSection('owed', `${t('owed')} (${num(lang, sum.outstanding.length)})`, '', owedBody)}
      ${accordionSection('amal-history', t('sl_amalHistory'), '', amalHistoryBody)}
    </div>
    ${fridayHtml(ctx)}
  </div>`;
}
