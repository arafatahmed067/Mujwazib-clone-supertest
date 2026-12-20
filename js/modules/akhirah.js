/* ==========================================================================
   MUWAZIB 0.23.0 — "30 Minutes for the Akhirah" Module (#akhirah)
   Calm personal daily/weekly task view derived from existing trackers:
   - Memorize ayahs -> #quran/memorize
   - Read Hadith -> #knowledge/hadith
   - One chosen Dhikr -> #dhikr (via existing Tasbih counter)
   No timers, no punishment, no red/failed states, no suggestions, no semantic nav wrappers.
   ========================================================================== */
import { localIso, toDate } from '../services/tracker.js';
import { loadHifz } from '../services/hifz.js';
import { knowledgeLoad, knowledgeState, datasets } from '../services/knowledge.js';
import { BUILTIN } from '../services/tasbih.js';
import { tasbihLoad, tasbihSnapshot, tasbihSelect } from './tasbih.js';
import { setTasbihSnapshot, setHadithIdsSnapshot, getHadithIdsSnapshot } from '../services/activity.js';
import {
  LIMITS,
  defaultAkhirah,
  loadAkhirah,
  saveAkhirah,
  evaluateSummary,
} from '../services/akhirah.js';
import { num } from './salah.js';

let lastCtx = null;
let editing = false;
let bound = false;
let saveError = false;
let hadithIds = getHadithIdsSnapshot();
let tasbihData = tasbihSnapshot();

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  setTimeout(() => { if (el.textContent === msg) el.textContent = ''; }, 3200);
}

function dhikrOptions(lang) {
  const builtins = BUILTIN.map(([id, en, bn]) => ({
    id,
    name: lang === 'bn' ? bn : en,
    group: 'builtin',
  }));
  const custom = Array.isArray(tasbihData?.custom)
    ? tasbihData.custom.map((c) => ({ id: c.id, name: c.name || c.id, group: 'custom' }))
    : [];
  return [...builtins, ...custom];
}

function dhikrLabel(id, lang) {
  const hit = dhikrOptions(lang).find((o) => o.id === id);
  return hit ? hit.name : (lang === 'bn' ? 'সুবহানাল্লাহ' : 'SubhanAllah');
}

function shortDate(day, lang) {
  try {
    return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
      day: 'numeric',
      month: 'short',
    }).format(toDate(day));
  } catch {
    return day;
  }
}

function dayAbbr(day, lang) {
  try {
    return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
      weekday: 'short',
    }).format(toDate(day));
  } catch {
    return day.slice(8);
  }
}

function repaint() {
  const root = document.getElementById('ak-root');
  if (!root || !lastCtx) return;
  root.innerHTML = renderInner(lastCtx);
}

function formMarkup(ctx, existing) {
  const { t, lang } = ctx;
  const base = existing || defaultAkhirah(localIso());
  const opts = dhikrOptions(lang);
  const selectedId = opts.some((o) => o.id === base.dhikrId) ? base.dhikrId : 'subhan';
  const isSetup = !existing;

  return `<section class="ak-card ak-form-card" aria-labelledby="ak-form-h">
    <h2 id="ak-form-h">${esc(t(isSetup ? 'ak_setupTitle' : 'ak_editTitle'))}</h2>
    <p class="muted">${esc(t(isSetup ? 'ak_setupIntro' : 'ak_editIntro'))}</p>
    ${saveError ? `<p class="ak-notice" role="alert">${esc(t('userSaveFailed'))}</p>` : ''}
    <form id="ak-form" class="ak-form">
      <label class="ak-field">
        <span>${esc(t('ak_pickDhikr'))}</span>
        <select id="ak-dhikr" name="dhikrId">
          ${opts.map((o) => `<option value="${esc(o.id)}"${o.id === selectedId ? ' selected' : ''}>${esc(o.name)}</option>`).join('')}
        </select>
      </label>
      <div class="ak-grid-3">
        <label class="ak-field">
          <span>${esc(t('ak_targetAyahs'))}</span>
          <input id="ak-ayahs" name="ayahs" type="number" min="${LIMITS.ayahMin}" max="${LIMITS.ayahMax}" value="${base.targets.ayahs}" required>
          <small class="muted">${num(lang, LIMITS.ayahMin)}–${num(lang, LIMITS.ayahMax)}</small>
        </label>
        <label class="ak-field">
          <span>${esc(t('ak_targetHadith'))}</span>
          <input id="ak-hadith" name="hadith" type="number" min="${LIMITS.hadithMin}" max="${LIMITS.hadithMax}" value="${base.targets.hadith}" required>
          <small class="muted">${num(lang, LIMITS.hadithMin)}–${num(lang, LIMITS.hadithMax)}</small>
        </label>
        <label class="ak-field">
          <span>${esc(t('ak_targetDhikr'))}</span>
          <input id="ak-dhikr-n" name="dhikr" type="number" min="${LIMITS.dhikrMin}" max="${LIMITS.dhikrMax}" value="${base.targets.dhikr}" required>
          <small class="muted">${num(lang, LIMITS.dhikrMin)}–${num(lang, LIMITS.dhikrMax)}</small>
        </label>
      </div>
      <label class="ak-field">
        <span>${esc(t('ak_weeklyTarget'))}</span>
        <input id="ak-weekly" name="weeklyTarget" type="number" min="${LIMITS.weeklyMin}" max="${LIMITS.weeklyMax}" value="${base.weeklyTarget}" required>
        <small class="muted">${esc(t('ak_weeklyHint'))}</small>
      </label>
      <div class="ak-acts">
        <button type="submit" class="rd-btn rd-btn-primary">${esc(t(isSetup ? 'ak_startBtn' : 'ak_saveBtn'))}</button>
        ${!isSetup ? `<button type="button" class="rd-btn rd-btn-ghost" data-ak="cancel-edit">${esc(t('ak_cancel'))}</button>` : ''}
      </div>
    </form>
  </section>`;
}

function partCard({ title, detail, count, target, pct, done, badge, actionHtml, lang }) {
  return `<div class="ak-part${done ? ' is-done' : ''}">
    <div class="ak-part-top">
      <div>
        <h3>${esc(title)}</h3>
        <p class="muted">${esc(detail)}</p>
      </div>
      <span class="ak-badge${done ? ' is-done' : ''}">${esc(badge)}</span>
    </div>
    ${target !== null ? `<div class="ak-progress-row">
      <div class="ak-bar" role="progressbar" aria-valuenow="${count}" aria-valuemin="0" aria-valuemax="${target}">
        <i style="width:${pct}%"></i>
      </div>
      <span class="ak-ratio"><b>${num(lang, count)}</b> / ${num(lang, target)}</span>
    </div>` : ''}
    <div class="ak-part-act">${actionHtml}</div>
  </div>`;
}

function renderInner(ctx) {
  const { t, lang } = ctx;
  const cfg = loadAkhirah();
  const header = `<header class="ak-head">
    <div>
      <h1>${esc(t('akhirah'))}</h1>
      <p class="muted">${esc(t('d_akhirah'))}</p>
    </div>
    ${cfg && !editing ? `<button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-ak="edit">${esc(t('ak_settings'))}</button>` : ''}
  </header>`;

  if (!cfg || editing) {
    return `${header}${formMarkup(ctx, cfg)}`;
  }

  const today = localIso();
  const sources = {
    hifz: loadHifz(),
    knowledge: knowledgeState(),
    tasbih: tasbihData,
    hadithIds,
  };
  const s = evaluateSummary(cfg, sources, today, 12);
  if (!s) return `${header}${formMarkup(ctx, null)}`;

  const chosenName = dhikrLabel(cfg.dhikrId, lang);
  const pAy = s.today.parts.ayahs;
  const pHa = s.today.parts.hadith;
  const pDh = s.today.parts.dhikr;

  const ayPct = Math.min(100, Math.round((pAy.count / Math.max(1, pAy.target)) * 100));
  const haPct = Math.min(100, Math.round((pHa.count / Math.max(1, pHa.target)) * 100));
  const dhPct = Math.min(100, Math.round((pDh.count / Math.max(1, pDh.target)) * 100));

  const todaySummary = s.today.complete
    ? t('ak_dayComplete')
    : t('ak_partsProgress')
        .replace('{done}', num(lang, s.today.completedParts))
        .replace('{total}', num(lang, s.today.includedParts));

  const weekStatusText = s.thisWeek.successful
    ? t('ak_weekSuccess')
    : s.thisWeek.status === 'starting'
      ? t('ak_weekStarting')
      : t('ak_weekInProgress');

  const todayCard = `<section class="ak-card" aria-labelledby="ak-today-h">
    <div class="ak-section-head">
      <h2 id="ak-today-h">${esc(t('ak_todayTitle'))}</h2>
      <span class="ak-badge${s.today.complete ? ' is-done' : ''}">${esc(todaySummary)}</span>
    </div>
    ${saveError ? `<p class="ak-notice" role="alert">${esc(t('userSaveFailed'))}</p>` : ''}
    <div class="ak-parts">
      ${partCard({
        title: t('ak_partAyahs'),
        detail: t('ak_partAyahsDesc'),
        count: pAy.count,
        target: pAy.target,
        pct: ayPct,
        done: pAy.done,
        badge: pAy.done ? t('ak_done') : t('ak_openPart'),
        actionHtml: `<a class="rd-btn rd-btn-sm rd-btn-primary" href="#quran/memorize">${esc(t('ak_goMemorize'))}</a>`,
        lang,
      })}
      ${partCard({
        title: t('ak_partHadith'),
        detail: pHa.nothingLeft ? t('ak_nothingLeftHadith') : t('ak_partHadithDesc'),
        count: pHa.count,
        target: pHa.nothingLeft ? null : pHa.target,
        pct: haPct,
        done: false,
        badge: pHa.nothingLeft ? t('ak_excluded') : (pHa.done ? t('ak_done') : t('ak_openPart')),
        actionHtml: `<a class="rd-btn rd-btn-sm rd-btn-primary" href="#knowledge/hadith">${esc(t('ak_goHadith'))}</a>`,
        lang,
      }).replace('class="ak-badge"', `class="ak-badge${pHa.done ? ' is-done' : ''}"`)}
      ${partCard({
        title: t('ak_partDhikr'),
        detail: t('ak_partDhikrDesc').replace('{name}', chosenName),
        count: pDh.count,
        target: pDh.target,
        pct: dhPct,
        done: pDh.done,
        badge: pDh.done ? t('ak_done') : t('ak_openPart'),
        actionHtml: `<button type="button" class="rd-btn rd-btn-sm rd-btn-primary" data-ak="go-dhikr" data-id="${esc(cfg.dhikrId)}" data-target="${pDh.target}">${esc(t('ak_goDhikr'))}</button>`,
        lang,
      })}
    </div>
  </section>`;

  const weekCard = `<section class="ak-card" aria-labelledby="ak-week-h">
    <div class="ak-section-head">
      <div>
        <h2 id="ak-week-h">${esc(t('ak_weekTitle'))}</h2>
        <p class="muted">${esc(shortDate(s.thisWeek.startDay, lang))} – ${esc(shortDate(s.thisWeek.endDay, lang))}</p>
      </div>
      <span class="ak-badge${s.thisWeek.successful ? ' is-done' : ''}">${esc(weekStatusText)}</span>
    </div>
    <p class="ak-week-summary">
      <b>${num(lang, s.thisWeek.daysDone)}</b> / ${num(lang, s.thisWeek.target)} ${esc(t('ak_daysTarget'))}
    </p>
    <div class="ak-dots" role="list" aria-label="${esc(t('ak_weekTitle'))}">
      ${s.thisWeek.days.map((d) => {
        const cls = d.beforeStart ? 'is-before' : d.complete ? 'is-done' : d.future ? 'is-future' : 'is-open';
        const stateLbl = d.beforeStart ? t('ak_beforeStart') : d.complete ? t('ak_dayComplete') : d.future ? t('ak_upcoming') : `${d.completedParts}/${d.includedParts}`;
        return `<div class="ak-dot ${cls}${d.isToday ? ' is-today' : ''}" role="listitem" title="${esc(`${d.day}: ${stateLbl}`)}">
          <span class="ak-dot-circle" aria-hidden="true">${d.complete ? '✓' : d.beforeStart ? '·' : ''}</span>
          <small>${esc(dayAbbr(d.day, lang))}</small>
        </div>`;
      }).join('')}
    </div>
  </section>`;

  const historyRows = s.weeks.map((w) => {
    const label = `${shortDate(w.startDay, lang)} – ${shortDate(w.endDay, lang)}`;
    const statusLbl = w.status === 'ignored'
      ? t('ak_beforeStart')
      : w.status === 'successful'
        ? t('ak_weekSuccess')
        : w.status === 'starting'
          ? t('ak_weekStarting')
          : w.status === 'in_progress'
            ? t('ak_weekInProgress')
            : t('ak_weekRecorded');
    return `<li class="ak-hist-row is-${w.status}">
      <span>${esc(label)}</span>
      <span class="ak-hist-right">
        ${w.beforeStart ? '' : `<b>${num(lang, w.daysDone)}/${num(lang, w.target)}</b>`}
        <small class="muted">${esc(statusLbl)}</small>
      </span>
    </li>`;
  }).join('');

  const historyCard = `<section class="ak-card" aria-labelledby="ak-hist-h">
    <h2 id="ak-hist-h">${esc(t('ak_historyTitle'))}</h2>
    <div class="ak-stats">
      <div class="ak-stat"><b>${num(lang, s.totalSuccessfulWeeks)}</b><span>${esc(t('ak_totalSuccess'))}</span></div>
      <div class="ak-stat"><b>${num(lang, s.bestRun)}</b><span>${esc(t('ak_bestRun'))}</span></div>
      ${s.currentRun > 0 ? `<div class="ak-stat"><b>${num(lang, s.currentRun)}</b><span>${esc(t('ak_currentRun'))}</span></div>` : ''}
    </div>
    <ul class="ak-hist-list">${historyRows}</ul>
  </section>`;

  const howCard = `<section class="ak-card ak-how" aria-labelledby="ak-how-h">
    <h2 id="ak-how-h">${esc(t('ak_howTitle'))}</h2>
    <p class="muted">${esc(t('ak_howBody'))}</p>
  </section>`;

  return `${header}${todayCard}${weekCard}${historyCard}${howCard}`;
}

export function akhirahView(ctx) {
  lastCtx = ctx;
  return `<div id="ak-root" class="ak-root">${renderInner(ctx)}</div>`;
}

function onClick(e) {
  const btn = e.target.closest('[data-ak]');
  if (!btn) return;
  const act = btn.dataset.ak;
  if (act === 'edit') {
    editing = true;
    saveError = false;
    repaint();
    return;
  }
  if (act === 'cancel-edit') {
    editing = false;
    saveError = false;
    repaint();
    return;
  }
  if (act === 'go-dhikr') {
    const id = btn.dataset.id || 'subhan';
    const target = Number(btn.dataset.target) || 0;
    tasbihSelect({ id, target }).then(
      () => { location.hash = '#dhikr'; },
      () => { location.hash = '#dhikr'; }
    );
  }
}

function onSubmit(e) {
  const form = e.target;
  if (!form || form.id !== 'ak-form') return;
  e.preventDefault();
  const existing = loadAkhirah();
  const startedOn = existing?.startedOn || localIso();
  const payload = {
    v: 1,
    startedOn,
    dhikrId: form.dhikrId?.value || 'subhan',
    weeklyTarget: Number(form.weeklyTarget?.value),
    targets: {
      ayahs: Number(form.ayahs?.value),
      hadith: Number(form.hadith?.value),
      dhikr: Number(form.dhikr?.value),
    },
  };
  const res = saveAkhirah(payload);
  if (!res.ok) {
    saveError = true;
    toast(lastCtx?.t ? lastCtx.t('userSaveFailed') : 'Could not save');
    repaint();
    return;
  }
  saveError = false;
  editing = false;
  toast(lastCtx?.t ? lastCtx.t('saved') : 'Saved');
  repaint();
}

export async function akhirahInit() {
  if (!bound) {
    bound = true;
    document.addEventListener('click', onClick);
    document.addEventListener('submit', onSubmit);
  }
  try {
    const [td] = await Promise.all([tasbihLoad(), knowledgeLoad()]);
    if (td) {
      tasbihData = td;
      setTasbihSnapshot(td);
    }
    const ds = await datasets().catch(() => null);
    if (ds?.hadith?.entries?.length) {
      hadithIds = ds.hadith.entries.map((h) => h.id);
      setHadithIdsSnapshot(hadithIds);
    }
  } catch { /* keep offline fallback */ }
  repaint();
}
