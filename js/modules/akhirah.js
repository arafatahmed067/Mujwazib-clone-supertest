/* ==========================================================================
   MUWAZIB 0.25.0 — "30 Minutes for the Akhirah" Module (#akhirah)
   Calm personal daily practice view derived from existing trackers:
   - Ayahs memorized today -> #quran/memorize
   - Read Hadith -> #knowledge/hadith
   - All Tasbih repetitions -> #dhikr (simple link, never mutates Tasbih target)
   No dhikr picker, no weeklyTarget selector, no upper target cap, no timers,
   no punishment, no red/failed states, no suggestions, no nav element wrappers.
   ========================================================================== */
import { localIso, toDate } from '../services/tracker.js';
import { loadHifz } from '../services/hifz.js';
import { knowledgeLoad, knowledgeState, datasets } from '../services/knowledge.js';
import { tasbihLoad, tasbihSnapshot } from './tasbih.js';
import { setTasbihSnapshot, setHadithIdsSnapshot, getHadithIdsSnapshot } from '../services/activity.js';
import {
  LIMITS,
  defaultAkhirah,
  loadAkhirah,
  saveAkhirah,
  evaluateSummary,
  applyMakeup,
  undoMakeup,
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

function stepperField({ id, name, label, value, step = 1, lang, hint = '' }) {
  return `<div class="ak-field">
    <label for="${esc(id)}"><span>${esc(label)}</span></label>
    <div class="ak-stepper">
      <button type="button" class="rd-btn rd-btn-sm ak-step-btn" data-ak-step="${esc(id)}" data-delta="-${step}" aria-label="${esc(label)} −${num(lang, step)}">−</button>
      <input id="${esc(id)}" name="${esc(name)}" type="number" inputmode="numeric" min="1" step="1" value="${value}" required>
      <button type="button" class="rd-btn rd-btn-sm ak-step-btn" data-ak-step="${esc(id)}" data-delta="${step}" aria-label="${esc(label)} +${num(lang, step)}">+</button>
    </div>
    ${hint ? `<small class="muted">${esc(hint)}</small>` : ''}
  </div>`;
}

function formMarkup(ctx, existing) {
  const { t, lang } = ctx;
  const base = existing || defaultAkhirah(localIso());
  const isSetup = !existing;

  return `<section class="ak-card ak-form-card" aria-labelledby="ak-form-h">
    <h2 id="ak-form-h">${esc(t(isSetup ? 'ak_setupTitle' : 'ak_editTitle'))}</h2>
    <p class="muted">${esc(t(isSetup ? 'ak_setupIntro' : 'ak_editIntro'))}</p>
    ${saveError ? `<p class="ak-notice" role="alert">${esc(t('userSaveFailed'))}</p>` : ''}
    <form id="ak-form" class="ak-form">
      <div class="ak-grid-3">
        ${stepperField({ id: 'ak-ayahs', name: 'ayahs', label: t('ak_targetAyahs'), value: base.targets.ayahs, step: 1, lang, hint: t('ak_minOne') })}
        ${stepperField({ id: 'ak-hadith', name: 'hadith', label: t('ak_targetHadith'), value: base.targets.hadith, step: 1, lang, hint: t('ak_minOne') })}
        ${stepperField({ id: 'ak-dhikr-n', name: 'dhikr', label: t('ak_targetDhikr'), value: base.targets.dhikr, step: 1, lang, hint: t('ak_dhikrAutoHint') })}
      </div>
      <p class="muted ak-fixed-note">${esc(t('ak_fixedWeekNote'))}</p>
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

function makeupCardMarkup(ctx, makeups) {
  const { t, lang } = ctx;
  const pairs = makeups?.activePairs || [];
  const openDays = makeups?.openDays || [];
  const extraDays = makeups?.extraDays || [];
  const canApply = openDays.length > 0 && extraDays.length > 0;
  if (!pairs.length && !canApply) return '';

  const applyRows = canApply
    ? `<div class="ak-makeup-apply">
        <p class="muted">${esc(t('ak_makeupOffer')
          .replace('{extra}', shortDate(extraDays[0], lang))
          .replace('{open}', shortDate(openDays[0], lang)))}</p>
        <div class="ak-acts">
          <button type="button" class="rd-btn rd-btn-sm rd-btn-primary" data-ak="apply-makeup" data-covered="${esc(openDays[0])}" data-extra="${esc(extraDays[0])}">${esc(t('ak_makeupBtn'))}</button>
        </div>
      </div>`
    : '';

  const activeRows = pairs.length
    ? `<ul class="ak-makeup-list">${pairs.map((p) => `<li class="ak-makeup-row">
        <span>${esc(t('ak_makeupActive')
          .replace('{open}', shortDate(p.coveredDay, lang))
          .replace('{extra}', shortDate(p.extraDay, lang)))}</span>
        <button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-ak="undo-makeup" data-covered="${esc(p.coveredDay)}">${esc(t('ak_undo'))}</button>
      </li>`).join('')}</ul>`
    : '';

  return `<section class="ak-card ak-makeup-card" aria-labelledby="ak-makeup-h">
    <h2 id="ak-makeup-h">${esc(t('ak_makeupTitle'))}</h2>
    ${applyRows}
    ${activeRows}
  </section>`;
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
    ${s.today.isExtraDay ? `<p class="ak-extra-note">${esc(t('ak_extraEarned'))}</p>` : ''}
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
        done: pHa.done,
        badge: pHa.nothingLeft ? t('ak_excluded') : (pHa.done ? t('ak_done') : t('ak_openPart')),
        actionHtml: `<a class="rd-btn rd-btn-sm rd-btn-primary" href="#knowledge/hadith">${esc(t('ak_goHadith'))}</a>`,
        lang,
      })}
      ${partCard({
        title: t('ak_partDhikr'),
        detail: t('ak_partDhikrDesc'),
        count: pDh.count,
        target: pDh.target,
        pct: dhPct,
        done: pDh.done,
        badge: pDh.done ? t('ak_done') : t('ak_openPart'),
        actionHtml: `<a class="rd-btn rd-btn-sm rd-btn-primary" href="#dhikr">${esc(t('ak_goDhikr'))}</a>`,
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
        const cls = d.beforeStart ? 'is-before' : d.madeUp ? 'is-done is-madeup' : d.complete ? 'is-done' : d.future ? 'is-future' : 'is-open';
        const stateLbl = d.beforeStart
          ? t('ak_beforeStart')
          : d.madeUp
            ? t('ak_madeUp')
            : d.complete
              ? t('ak_dayComplete')
              : d.future
                ? t('ak_upcoming')
                : `${t('ak_dayOpen')} · ${d.completedParts}/${d.includedParts}`;
        return `<div class="ak-dot ${cls}${d.isToday ? ' is-today' : ''}" role="listitem" title="${esc(`${d.day}: ${stateLbl}`)}">
          <span class="ak-dot-circle" aria-hidden="true">${d.complete ? '✓' : d.beforeStart ? '·' : ''}</span>
          <small>${esc(dayAbbr(d.day, lang))}</small>
          ${d.madeUp ? `<em class="ak-dot-tag">${esc(t('ak_madeUp'))}</em>` : (!d.beforeStart && !d.complete && !d.future && !d.isToday ? `<em class="ak-dot-tag is-open">${esc(t('ak_dayOpen'))}</em>` : '')}
        </div>`;
      }).join('')}
    </div>
  </section>`;

  const makeupCard = makeupCardMarkup(ctx, s.makeups);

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
      ${s.currentStreak > 0 ? `<div class="ak-stat"><b>${num(lang, s.currentStreak)}</b><span>${esc(t('ak_dailyStreak'))}</span></div>` : ''}
      <div class="ak-stat"><b>${num(lang, s.bestStreak)}</b><span>${esc(t('ak_bestDailyStreak'))}</span></div>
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

  return `${header}${todayCard}${weekCard}${makeupCard}${historyCard}${howCard}`;
}

export function akhirahView(ctx) {
  lastCtx = ctx;
  return `<div id="ak-root" class="ak-root">${renderInner(ctx)}</div>`;
}

function onClick(e) {
  const stepBtn = e.target.closest('[data-ak-step]');
  if (stepBtn) {
    const input = document.getElementById(stepBtn.dataset.akStep);
    if (input) {
      const cur = Math.round(Number(input.value) || 1);
      const delta = Number(stepBtn.dataset.delta) || 0;
      const next = Math.max(1, Math.min(LIMITS.sanityMax, cur + delta));
      input.value = String(next);
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return;
  }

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
  if (act === 'apply-makeup') {
    const covered = btn.dataset.covered;
    const extra = btn.dataset.extra;
    const cfg = loadAkhirah();
    if (!cfg || !covered || !extra) return;
    const sources = { hifz: loadHifz(), knowledge: knowledgeState(), tasbih: tasbihData, hadithIds };
    const next = applyMakeup(cfg, covered, extra, sources, localIso());
    const res = saveAkhirah(next);
    if (res.ok) {
      toast(lastCtx?.t ? lastCtx.t('ak_makeupSaved') : 'Saved');
    } else {
      saveError = true;
      toast(lastCtx?.t ? lastCtx.t('userSaveFailed') : 'Could not save');
    }
    repaint();
    return;
  }
  if (act === 'undo-makeup') {
    const covered = btn.dataset.covered;
    const cfg = loadAkhirah();
    if (!cfg || !covered) return;
    const next = undoMakeup(cfg, covered);
    const res = saveAkhirah(next);
    if (res.ok) {
      toast(lastCtx?.t ? lastCtx.t('ak_makeupUndone') : 'Undone');
    } else {
      saveError = true;
      toast(lastCtx?.t ? lastCtx.t('userSaveFailed') : 'Could not save');
    }
    repaint();
    return;
  }
}

function onSubmit(e) {
  const form = e.target;
  if (!form || form.id !== 'ak-form') return;
  e.preventDefault();
  const existing = loadAkhirah();
  const today = localIso();
  const payload = {
    v: 1,
    startedOn: existing?.startedOn || today,
    dailyFrom: existing?.dailyFrom || today,
    makeups: existing?.makeups || {},
    ...(existing?.weeklyTarget !== undefined ? { weeklyTarget: existing.weeklyTarget } : {}),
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
