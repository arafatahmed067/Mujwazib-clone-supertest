import { prayerName } from './friday-amal.js';
/* ==========================================================================
   MUWAZIB 0.26.1 — After Salah Amal UI Module
   Embedded inside #salah below the existing Salah tracker.
   - Compact 5-prayer overview strip with cycle counts & progress bars
   - Expandable/collapsible guided checklist (one active prayer focused)
   - Next unfinished Amal prominent; other pending compact; completed collapsible
   - Reuses existing Tasbih module (#dhikr/after-salah/{prayer})
   - Reuses existing Quran reader (#quran/read/2/255 & #quran/read/{112,114,113}/1)
   - Preserves return position when coming back from Tasbih or Quran
   - Rolls over stale active cycles at 3:00 AM local Amal-day boundary
   - Keeps Undo last step on completion state until leaving screen or next round
   - Mandatory confirmation dialog for Manual Reset Tasks & Already Recited
   - Preserves exact Arabic & Bangla religious content from after-salah-amals.json
   ========================================================================== */
import { PRAYERS } from '../services/tracker.js';
import {
  amalDayKey,
  loadAfterSalah,
  loadAfterSalahForDisplay,
  saveAfterSalah,
  loadAmalDataset,
  getCachedAmalDataset,
  sortedItems,
  prayerProgress,
  requiredReps,
  tapDhikrItem,
  undoDhikrTap,
  markItemComplete,
  confirmAlreadyRecited,
  reopenItem,
  resetActiveCycle,
  undoCycleCompletion,
  tasbihFatimahStatus,
  threeQulsStatus,
  threeQulsTarget,
  THREE_QULS_ORDER,
  confirmTasbihFatimah,
  incrementThreeQul,
  decrementThreeQul,
  completeThreeQuls,
  isValidPrayer,
  isPrayerDoneToday,
  shouldIgnoreDoubleTap,
  groupHistoryByDay,
} from '../services/after-salah.js';
import { loadSurah } from '../quran-reading/store.js';

const EXPANDED_SESSION_KEY = 'muwazib-after-salah-open';
const RETURN_SESSION_KEY = 'muwazib-after-salah-return';
const FOCUS_STEP_GUARD_MS = 420;

let state = null;
let dataset = null;
let loading = false;
let loadError = false;
let bound = false;
let expandedPrayer = null;
let sessionOpenPrayer = null; // In-memory only: protects actively open session across 3 AM
let historyOpen = {};
let lastCtx = null;
let celebrated = null; // { prayer, count, undoSnapshot }
let resetTarget = null;
let alreadyTarget = null; // { prayer, itemId }
let lastFocusedBeforeDialog = null;

// Phase 3 focus mode & post-mark prompt state
let promptPrayer = null;
let focusPrayer = null;
let focusStepIdx = 0;
let focusVirtuesOpen = false;
let focusMenuOpen = false;
let focusQulIdx = 0;
let focusDone = false;
let focusForceStartPrayer = null;
let focusLastStepAt = 0;
let focusAdvanceTimer = null;
let focusAdvancing = false;
let focusEnterAnim = false;
const focusQuranCache = new Map(); // surahNum -> { status: 'loading'|'ok'|'error', verses: Map }

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (lang, n) => Number(n).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB', { useGrouping: false });
const formatText = (txt) => esc(txt).replace(/\n{2,}/g, '</p><p>').replace(/\n/g, '<br>');
const isReducedMotion = () => {
  try { return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

function getSavedExpanded() {
  try {
    const v = sessionStorage.getItem(EXPANDED_SESSION_KEY);
    return isValidPrayer(v) ? v : null;
  } catch {
    return null;
  }
}

function setSavedExpanded(prayer) {
  expandedPrayer = prayer;
  sessionOpenPrayer = isValidPrayer(prayer) ? prayer : null;
  try {
    if (prayer && isValidPrayer(prayer)) sessionStorage.setItem(EXPANDED_SESSION_KEY, prayer);
    else sessionStorage.removeItem(EXPANDED_SESSION_KEY);
  } catch { /* ignore */ }
}

/**
 * Parses a guided Tasbih or Quran hash and returns { prayer, itemId } if applicable.
 */
export function parseAfterSalahHash(hash) {
  const h = String(hash || '');
  const tb = /^#dhikr\/after-salah\/(fajr|dhuhr|asr|maghrib|isha)$/.exec(h);
  if (tb) return { prayer: tb[1], itemId: 'tasbih_fatimah' };
  const qr = /^#quran\/read\/\d{1,3}\/\d{1,3}\?(.*)$/.exec(h);
  if (qr) {
    const params = new URLSearchParams(qr[1]);
    const pr = params.get('as');
    const itemId = params.get('item');
    if (isValidPrayer(pr) && (itemId === 'ayat_al_kursi' || itemId === 'three_quls')) {
      return { prayer: pr, itemId };
    }
  }
  return null;
}

/**
 * Marks that returning to #salah should restore and scroll to this prayer and Amal item.
 */
export function markAfterSalahReturn(prayer, itemId = null) {
  if (!isValidPrayer(prayer)) return;
  const payload = { prayer, itemId: itemId || null, at: Date.now() };
  setSavedExpanded(prayer);
  try {
    sessionStorage.setItem(RETURN_SESSION_KEY, JSON.stringify(payload));
  } catch { /* ignore */ }
}

export function peekAfterSalahReturn() {
  try {
    const raw = sessionStorage.getItem(RETURN_SESSION_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (!p || !isValidPrayer(p.prayer)) return null;
    // Expire stale markers older than 2 minutes
    if (typeof p.at === 'number' && Date.now() - p.at > 120_000) {
      sessionStorage.removeItem(RETURN_SESSION_KEY);
      return null;
    }
    return p;
  } catch {
    return null;
  }
}

export function consumeAfterSalahReturn() {
  const p = peekAfterSalahReturn();
  try {
    sessionStorage.removeItem(RETURN_SESSION_KEY);
  } catch { /* ignore */ }
  return p;
}

export function clearAfterSalahReturn() {
  try {
    sessionStorage.removeItem(RETURN_SESSION_KEY);
  } catch { /* ignore */ }
}

/**
 * Parses a focus-mode hash route under Salah (#salah/after/{prayer}).
 */
export function parseFocusHash(hash) {
  const m = /^#salah\/after\/(fajr|dhuhr|asr|maghrib|isha)$/.exec(String(hash || ''));
  return m ? m[1] : null;
}

export function setAfterSalahPrompt(prayer) {
  promptPrayer = isValidPrayer(prayer) ? prayer : null;
}

export function dismissAfterSalahPrompt() {
  promptPrayer = null;
}

export function getAfterSalahPrompt() {
  return promptPrayer;
}

export function afterSalahPromptHtml(ctx) {
  if (!promptPrayer || !isValidPrayer(promptPrayer)) return '';
  const { t } = ctx;
  const pName = t(promptPrayer);
  return `<div class="sl-prompt" id="sl-amal-prompt" role="status" aria-live="polite">
    <span class="sl-prompt-text">${esc(t('as_focusPromptTitle').replace('{prayer}', pName))}</span>
    <div class="sl-prompt-acts">
      <button type="button" class="as-btn as-btn-primary as-btn-sm" id="sl-prompt-start" data-as="prompt-start" data-prayer="${promptPrayer}">${esc(t('as_focusPromptStart'))}</button>
      <button type="button" class="as-btn as-btn-ghost as-btn-sm" id="sl-prompt-dismiss" data-as="prompt-dismiss" aria-label="${esc(t('as_focusPromptDismiss'))}">✕</button>
    </div>
  </div>`;
}

export function clearCycleCelebration() {
  celebrated = null;
  focusDone = false;
}

function clearAdvanceTimer() {
  if (focusAdvanceTimer) {
    clearTimeout(focusAdvanceTimer);
    focusAdvanceTimer = null;
  }
  focusAdvancing = false;
}

/**
 * Scrolls the returning prayer and Amal item into view after returning from Tasbih or Quran.
 * Returns true if a return marker was consumed and handled.
 */
export function applyAfterSalahReturnScroll() {
  const ret = consumeAfterSalahReturn();
  if (!ret) return false;
  setSavedExpanded(ret.prayer);
  const doScroll = () => {
    const targets = [];
    if (ret.itemId) {
      targets.push(`as-item-${ret.prayer}-${ret.itemId}`);
      targets.push(`as-pend-${ret.prayer}-${ret.itemId}`);
    }
    targets.push(`as-panel-${ret.prayer}`);
    targets.push('after-salah');
    for (const id of targets) {
      const el = document.getElementById(id);
      if (el) {
        if (el.tagName === 'DETAILS') el.open = true;
        el.scrollIntoView({ behavior: 'auto', block: 'start' });
        return true;
      }
    }
    return false;
  };
  requestAnimationFrame(() => {
    if (!doScroll()) {
      setTimeout(doScroll, 150);
    }
  });
  return true;
}

/**
 * Called by app.js when leaving #salah to another screen.
 * Preserves session when leaving to guided Tasbih or Quran reader.
 */
export function onLeaveSalahScreen(nextHash = '') {
  const leavingForAmal = !!parseAfterSalahHash(nextHash);
  const stayingInFocus = !!parseFocusHash(nextHash);
  clearAdvanceTimer();
  focusMenuOpen = false;
  focusVirtuesOpen = false;
  if (!leavingForAmal && !stayingInFocus) {
    celebrated = null;
    focusDone = false;
    focusPrayer = null;
    focusForceStartPrayer = null;
    promptPrayer = null;
    sessionOpenPrayer = null;
    setSavedExpanded('');
  }
}

function toast(msg) {
  const el = document.getElementById('toast');
  if (!el || !msg) return;
  el.textContent = msg;
  setTimeout(() => { if (el.textContent === msg) el.textContent = ''; }, 4200);
}

function protectedSessionPrayers() {
  const list = [];
  if (sessionOpenPrayer && isValidPrayer(sessionOpenPrayer)) list.push(sessionOpenPrayer);
  const ret = peekAfterSalahReturn();
  if (ret && isValidPrayer(ret.prayer) && !list.includes(ret.prayer)) list.push(ret.prayer);
  return list;
}

function ensureState() {
  if (!state) state = loadAfterSalahForDisplay(null, new Date(), { protectPrayers: protectedSessionPrayers() });
  if (!dataset) dataset = getCachedAmalDataset();
  return state;
}

export function refreshAfterSalahState() {
  state = loadAfterSalah();
  return state;
}

export function commitAfterSalahState(next) {
  const res = saveAfterSalah(next);
  if (res.ok && res.state) {
    state = res.state;
  } else {
    toast(lastCtx?.t ? lastCtx.t('userSaveFailed') : 'Could not save');
  }
  return res;
}

export function getAfterSalahState() {
  return refreshAfterSalahState();
}

export function getAfterSalahDataset() {
  return dataset || getCachedAmalDataset();
}

/**
 * Records a completed cycle banner with an Undo last step snapshot.
 * Stays visible until the user leaves the Salah screen or starts another round.
 */
export function triggerCycleCelebration(prayer, count, undoSnapshot = null) {
  celebrated = { prayer, count, undoSnapshot: undoSnapshot || null };
  focusDone = true;
  focusVirtuesOpen = false;
  focusMenuOpen = false;
}

function repaint() {
  if (typeof document === 'undefined') return;
  if (!lastCtx) return;
  syncAfterSalahChips();
  const histEl = document.getElementById('as-history-body');
  if (histEl) histEl.innerHTML = renderAmalHistoryBody(lastCtx);

  const focusRoot = document.getElementById('as-focus-root');
  if (focusRoot && focusPrayer && isValidPrayer(focusPrayer)) {
    const activeId = document.activeElement?.id;
    focusRoot.innerHTML = renderFocusInner(focusPrayer, lastCtx);
    focusEnterAnim = false;
    if (resetTarget) {
      const dlg = document.getElementById('as-reset-dialog');
      if (dlg && typeof dlg.showModal === 'function' && !dlg.open) dlg.showModal();
    }
    if (alreadyTarget) {
      const dlg = document.getElementById('as-already-dialog');
      if (dlg && typeof dlg.showModal === 'function' && !dlg.open) dlg.showModal();
    }
    if (activeId && !resetTarget && !alreadyTarget) {
      const el = document.getElementById(activeId);
      if (el) el.focus({ preventScroll: true });
    }
    return;
  }

  const root = document.getElementById('as-root');
  if (!root) return;
  const openDetails = [...root.querySelectorAll('details[id]')].map((d) => [d.id, d.open]);
  const activeId = document.activeElement?.id;
  root.innerHTML = renderInner(lastCtx);
  const host = document.getElementById('after-salah');
  if (host) host.hidden = !expandedPrayer;
  for (const [id, isOpen] of openDetails) {
    const el = document.getElementById(id);
    if (el) el.open = isOpen;
  }
  if (resetTarget) {
    const dlg = document.getElementById('as-reset-dialog');
    if (dlg && typeof dlg.showModal === 'function' && !dlg.open) dlg.showModal();
  }
  if (alreadyTarget) {
    const dlg = document.getElementById('as-already-dialog');
    if (dlg && typeof dlg.showModal === 'function' && !dlg.open) dlg.showModal();
  }
  if (activeId && !resetTarget && !alreadyTarget) {
    const el = document.getElementById(activeId);
    if (el) el.focus({ preventScroll: true });
  }
}

function virtuesBlock(item, t) {
  if (!item.virtues_bn) return '';
  return `<div class="as-virtues">
    <span class="as-label">${esc(t('as_virtues'))}</span>
    <div class="as-virtues-body" lang="bn"><p>${formatText(item.virtues_bn)}</p></div>
  </div>`;
}

function contentBlock(item, lang, t) {
  const parts = [];
  if (item.arabic) {
    parts.push(`<p class="as-arabic" lang="ar" dir="rtl">${esc(item.arabic)}</p>`);
  }
  if (item.pronunciation_bn) {
    parts.push(`<p class="as-pron" lang="bn"><span class="as-inline-lbl">${esc(t('as_pronunciation'))}</span> ${esc(item.pronunciation_bn)}</p>`);
  }
  if (item.meaning_bn) {
    parts.push(`<p class="as-mean" lang="bn"><span class="as-inline-lbl">${esc(t('as_meaning'))}</span> ${esc(item.meaning_bn)}</p>`);
  }
  return parts.join('');
}

function formatDateTime(isoStr, lang) {
  try {
    return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(isoStr));
  } catch {
    return isoStr;
  }
}

function typeLabel(type, t) {
  if (type === 'dhikr') return t('as_typeDhikr');
  if (type === 'tasbih') return t('as_typeTasbih');
  if (type === 'quran_ayah' || type === 'quran_surah_sequence') return t('as_typeQuran');
  return type;
}

function itemActionHtml(item, prayer, prog, ctx, isDone) {
  const { t, lang } = ctx;
  const isBn = lang === 'bn';
  const N = (v) => num(lang, v);
  const title = isBn ? item.title.bn : item.title.en;

  if (isDone) {
    return `<div class="as-card-acts">
      <button type="button" class="as-btn as-btn-ghost" data-as="undo-item" data-prayer="${prayer}" data-item="${esc(item.id)}" aria-label="${esc(t('as_undoItem'))}: ${esc(title)}">${esc(t('as_undoItem'))}</button>
    </div>`;
  }

  if (item.type === 'dhikr') {
    const target = requiredReps(item, prayer);
    const cur = Math.min(target, prog.activeCycle.itemCounts?.[item.id] ?? 0);
    if (target > 1) {
      return `<div class="as-dhikr-progress">
        <span class="as-rep-count" aria-live="polite">${N(cur)} / ${N(target)}</span>
        <div class="as-rep-bar" aria-hidden="true"><i style="width:${Math.round((cur / target) * 100)}%"></i></div>
      </div>
      <div class="as-card-acts">
        <button type="button" class="as-btn as-btn-primary" data-as="tap-dhikr" data-prayer="${prayer}" data-item="${esc(item.id)}">${esc(t('as_countTap'))} (${N(cur)}/${N(target)})</button>
        ${cur > 0 ? `<button type="button" class="as-btn as-btn-ghost" data-as="undo-dhikr-tap" data-prayer="${prayer}" data-item="${esc(item.id)}" aria-label="${esc(t('as_undoTap'))}">−${N(1)}</button>` : ''}
        <button type="button" class="as-btn as-btn-ghost" data-as="complete-item" data-prayer="${prayer}" data-item="${esc(item.id)}">${esc(t('as_markDone'))}</button>
      </div>`;
    }
    return `<div class="as-card-acts">
      <button type="button" class="as-btn as-btn-primary" data-as="complete-item" data-prayer="${prayer}" data-item="${esc(item.id)}">${esc(t('as_markDone'))}</button>
    </div>`;
  }

  if (item.type === 'tasbih') {
    const ts = tasbihFatimahStatus(prog.activeCycle.tasbih);
    const stepChip = (label, val, max) => `<span class="as-sub-chip${val >= max ? ' is-done' : ''}">${esc(label)}: <b>${N(val)}/${N(max)}</b></span>`;
    return `<div class="as-sub-grid">
      ${stepChip(isBn ? 'সুবহানাল্লাহ' : 'SubhanAllah', ts.subhan, 33)}
      ${stepChip(isBn ? 'আলহামদুলিল্লাহ' : 'Alhamdulillah', ts.hamd, 33)}
      ${stepChip(isBn ? 'আল্লাহু আকবার' : 'Allahu Akbar', ts.akbar, 34)}
    </div>
    <p class="as-sub-total muted">${esc(t('as_tasbihTotal'))}: <b>${N(ts.total)} / ${N(ts.targetTotal)}</b>${ts.allCountsMet ? ` · <span class="as-ok-text">${esc(t('as_tasbihReadyConfirm'))}</span>` : ''}</p>
    <div class="as-card-acts">
      ${ts.allCountsMet
        ? `<button type="button" class="as-btn as-btn-primary" data-as="confirm-tasbih" data-prayer="${prayer}">${esc(t('as_confirmTasbihDone'))}</button>
           <button type="button" class="as-btn as-btn-ghost" data-as="open-tasbih" data-prayer="${prayer}">${esc(t('as_openTasbih'))}</button>`
        : `<button type="button" class="as-btn as-btn-primary" data-as="open-tasbih" data-prayer="${prayer}">${esc(t(ts.total > 0 ? 'as_resumeTasbih' : 'as_openTasbih'))}</button>
           <button type="button" class="as-already-link" data-as="open-already" data-prayer="${prayer}" data-item="tasbih_fatimah">${esc(t('as_alreadyRecited'))}</button>`}
    </div>`;
  }

  if (item.type === 'quran_ayah') {
    const s = item.navigation_target?.surah ?? 2;
    const a = item.navigation_target?.ayah ?? 255;
    return `<div class="as-card-acts">
      <button type="button" class="as-btn as-btn-primary" data-as="open-quran-ayah" data-prayer="${prayer}" data-item="${esc(item.id)}" data-surah="${s}" data-ayah="${a}">${esc(t('as_openAyatKursi'))}</button>
      <button type="button" class="as-btn as-btn-ghost" data-as="complete-item" data-prayer="${prayer}" data-item="${esc(item.id)}">${esc(t('as_markDone'))}</button>
    </div>`;
  }

  if (item.type === 'quran_surah_sequence') {
    const qst = threeQulsStatus(prog.activeCycle.threeQuls, prayer, dataset);
    const metaById = Object.fromEntries((item.sub_steps || []).map((st) => [st.id, st]));
    const rows = qst.steps.map((st, idx) => {
      const m = metaById[st.id];
      const lbl = isBn ? (m?.title?.bn || st.id) : (m?.title?.en || st.id);
      return `<li class="as-qul-row${st.done ? ' is-done' : ''}">
        <span class="as-qul-num">${N(idx + 1)}</span>
        <span class="as-qul-name">${esc(lbl)}</span>
        <span class="as-qul-cnt">${N(st.count)}/${N(st.target)}</span>
        <button type="button" class="as-btn as-btn-sm" data-as="open-qul" data-prayer="${prayer}" data-idx="${idx}" data-surah="${st.surah}">${esc(t('as_readSurah'))}</button>
      </li>`;
    }).join('');
    const nextIdx = qst.steps.findIndex((s) => !s.done);
    const openIdx = nextIdx >= 0 ? nextIdx : qst.currentIndex;
    const openSurah = qst.steps[openIdx]?.surah ?? 112;
    return `<p class="as-qul-rule muted">${esc(t('as_qulRule').replace('{n}', N(qst.target)))}</p>
    <ol class="as-qul-list">${rows}</ol>
    <div class="as-card-acts">
      ${qst.allMet
        ? `<button type="button" class="as-btn as-btn-primary" data-as="complete-quls" data-prayer="${prayer}">${esc(t('as_completeThreeQuls'))}</button>
           <button type="button" class="as-btn as-btn-ghost" data-as="open-qul" data-prayer="${prayer}" data-idx="${openIdx}" data-surah="${openSurah}">${esc(t('as_readSurah'))}</button>`
        : `<button type="button" class="as-btn as-btn-primary" data-as="open-qul" data-prayer="${prayer}" data-idx="${openIdx}" data-surah="${openSurah}">${esc(t(qst.steps.some((s) => s.count > 0) ? 'as_continueThreeQuls' : 'as_startThreeQuls'))}</button>
           <button type="button" class="as-already-link" data-as="open-already" data-prayer="${prayer}" data-item="three_quls">${esc(t('as_alreadyRecited'))}</button>`}
    </div>`;
  }

  return '';
}

function renderItemCard(item, prayer, prog, ctx, mode = 'active') {
  const { t, lang } = ctx;
  const isBn = lang === 'bn';
  const N = (v) => num(lang, v);
  const title = isBn ? item.title.bn : item.title.en;
  const subTitle = isBn ? item.title.en : item.title.bn;
  const reps = requiredReps(item, prayer);
  const repText = item.type === 'quran_surah_sequence'
    ? t('as_repsEach').replace('{n}', N(reps))
    : item.type === 'tasbih'
      ? t('as_repsTotal').replace('{n}', N(100))
      : t('as_repsCount').replace('{n}', N(reps));

  if (mode === 'active') {
    return `<article class="as-item as-item-active" id="as-item-${prayer}-${esc(item.id)}" aria-label="${esc(title)}">
      <div class="as-item-head">
        <span class="as-step-num">${esc(t('as_nextStep'))} · ${N(item.display_order)}</span>
        <span class="as-meta-tag">${esc(typeLabel(item.type, t))} · ${esc(repText)}</span>
      </div>
      <h3>${esc(title)} <small class="as-alt-title">${esc(subTitle)}</small></h3>
      ${item.type === 'tasbih' ? `<p class="as-tasbih-note muted">${esc(t('as_tasbihFinalNote'))}</p>` : ''}
      ${contentBlock(item, lang, t)}
      ${virtuesBlock(item, t)}
      ${itemActionHtml(item, prayer, prog, ctx, false)}
    </article>`;
  }

  if (mode === 'pending') {
    return `<details class="as-item as-item-pending" id="as-pend-${prayer}-${esc(item.id)}">
      <summary>
        <span class="as-pend-order">${N(item.display_order)}</span>
        <span class="as-pend-title"><b>${esc(title)}</b><small>${esc(typeLabel(item.type, t))} · ${esc(repText)}</small></span>
      </summary>
      <div class="as-item-body">
        ${contentBlock(item, lang, t)}
        ${virtuesBlock(item, t)}
        ${itemActionHtml(item, prayer, prog, ctx, false)}
      </div>
    </details>`;
  }

  // completed
  return `<div class="as-item as-item-done">
    <div class="as-done-row">
      <span class="as-done-check" aria-hidden="true">✓</span>
      <div class="as-done-meta">
        <b>${esc(title)}</b>
        <small>${esc(typeLabel(item.type, t))} · ${esc(repText)}</small>
      </div>
      <button type="button" class="as-btn as-btn-sm as-btn-ghost" data-as="undo-item" data-prayer="${prayer}" data-item="${esc(item.id)}" aria-label="${esc(t('as_undoItem'))}: ${esc(title)}">${esc(t('as_undoItem'))}</button>
    </div>
  </div>`;
}

function resetDialogHtml(ctx) {
  const { t } = ctx;
  const pName = resetTarget ? t(resetTarget) : '';
  const bodyText = t('as_resetBody').replace('{prayer}', pName);
  return `<dialog id="as-reset-dialog" class="as-dialog" aria-labelledby="as-reset-title">
    <div class="as-dialog-box">
      <h3 id="as-reset-title">${esc(t('as_resetTitle').replace('{prayer}', pName))}</h3>
      <p>${esc(bodyText)}</p>
      <ul class="as-reset-notes">
        <li>${esc(t('as_resetNote1'))}</li>
        <li>${esc(t('as_resetNote2'))}</li>
        <li>${esc(t('as_resetNote3'))}</li>
      </ul>
      <div class="as-dialog-acts">
        <button type="button" class="as-btn as-btn-ghost" data-as="reset-cancel">${esc(t('as_cancel'))}</button>
        <button type="button" class="as-btn as-btn-primary" data-as="reset-confirm">${esc(t('as_resetConfirmBtn'))}</button>
      </div>
    </div>
  </dialog>`;
}

function alreadyDialogHtml(ctx) {
  const { t, lang } = ctx;
  const ds = dataset || getCachedAmalDataset();
  const it = alreadyTarget && ds?.items ? ds.items.find((x) => x.id === alreadyTarget.itemId) : null;
  const itemName = it ? (lang === 'bn' ? it.title.bn : it.title.en) : '';
  return `<dialog id="as-already-dialog" class="as-dialog" aria-labelledby="as-already-title">
    <div class="as-dialog-box">
      <h3 id="as-already-title">${esc(t('as_alreadyTitle').replace('{item}', itemName))}</h3>
      <p>${esc(t('as_alreadyBody').replace('{item}', itemName))}</p>
      <div class="as-dialog-acts">
        <button type="button" class="as-btn as-btn-ghost" data-as="already-cancel">${esc(t('as_cancel'))}</button>
        <button type="button" class="as-btn as-btn-primary" data-as="already-confirm">${esc(t('as_alreadyConfirmBtn'))}</button>
      </div>
    </div>
  </dialog>`;
}

/**
 * Pure helper computing the compact Amal chip state for a prayer row.
 */
export function getAmalChipState(st, prayer, ds = null, now = new Date()) {
  const itemsTotal = Array.isArray(ds?.items) && ds.items.length ? ds.items.length : 5;
  const ps = st?.prayers?.[prayer];
  const completedMap = ps?.activeCycle?.completedItems || {};
  const done = Object.values(completedMap).filter((v) => v === true).length;
  const doneToday = isPrayerDoneToday(st, prayer, now);
  const count = ps?.completedCyclesCount ?? 0;
  return {
    prayer,
    done,
    total: itemsTotal,
    isDoneToday: doneToday,
    completedCyclesCount: count,
    showCheck: done === 0 && doneToday,
  };
}

function renderChipLabel(info, ctx) {
  const N = (v) => num(ctx.lang, v);
  if (info.showCheck) return ctx.t('sl_amalChipDone');
  return ctx.t('sl_amalChip').replace('{done}', N(info.done)).replace('{total}', N(info.total));
}

export function afterSalahChipHtml(prayer, ctx) {
  const st = ensureState();
  const ds = dataset || getCachedAmalDataset();
  const info = getAmalChipState(st, prayer, ds);
  const isOpen = focusPrayer === prayer;
  const label = renderChipLabel(info, ctx);
  const cls = `as-chip${info.showCheck ? ' is-done' : info.done > 0 ? ' is-prog' : ''}${isOpen ? ' is-open' : ''}`;
  return `<button type="button" id="as-chip-${prayer}" class="${cls}" data-as="open-focus" data-prayer="${prayer}" aria-label="${esc(`${ctx.t('as_afterPrayerTitle').replace('{prayer}', ctx.t(prayer))}: ${label}`)}">${esc(label)}</button>`;
}

export function syncAfterSalahChips() {
  if (!lastCtx) return;
  const st = ensureState();
  const ds = dataset || getCachedAmalDataset();
  for (const p of PRAYERS) {
    const btn = document.getElementById(`as-chip-${p}`);
    if (!btn) continue;
    const info = getAmalChipState(st, p, ds);
    const label = renderChipLabel(info, lastCtx);
    btn.textContent = label;
    btn.setAttribute('aria-label', `${lastCtx.t('as_afterPrayerTitle').replace('{prayer}', lastCtx.t(p))}: ${label}`);
    btn.classList.toggle('is-done', info.showCheck);
    btn.classList.toggle('is-prog', !info.showCheck && info.done > 0);
    btn.classList.toggle('is-open', focusPrayer === p);
  }
}

function formatDayHeading(dayKey, lang) {
  try {
    const [y, m, d] = dayKey.split('-').map(Number);
    return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(y, m - 1, d));
  } catch {
    return dayKey;
  }
}

function formatTimeOnly(isoStr, lang) {
  try {
    return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(isoStr));
  } catch {
    return isoStr;
  }
}

export function renderAmalHistoryBody(ctx) {
  const { t, lang } = ctx;
  const N = (v) => num(lang, v);
  const st = ensureState();
  const grouped = groupHistoryByDay(st);

  const renderGroup = (title, entries) => `<div class="sl-ah-day">
    <h4 class="sl-ah-day-title">${esc(title)}</h4>
    <ul class="as-hist-list">${entries.map((h) => `<li><span>${esc(t(h.prayer))}</span><time>${esc(formatTimeOnly(h.completedAt, lang))}</time></li>`).join('')}</ul>
  </div>`;

  const daySections = [];
  if (grouped.today.length) {
    daySections.push(renderGroup(t('as_histToday'), grouped.today));
  }
  if (grouped.earlier.length) {
    for (const grp of grouped.earlier.slice(0, 14)) {
      daySections.push(renderGroup(formatDayHeading(grp.dayKey, lang), grp.entries));
    }
  }

  const lifetimeRows = PRAYERS.map((p) => `<div class="sl-ah-life-item"><span>${esc(t(p))}</span><b>${N(grouped.lifetimeByPrayer[p] ?? 0)}</b></div>`).join('');
  const lifetimeHtml = `<div class="sl-ah-lifetime">
    <div class="sl-ah-life-head">
      <b>${esc(t('as_histLifetime'))}</b>
      <span>${esc(t('as_histTotalRounds').replace('{n}', N(grouped.totalLifetime)))}</span>
    </div>
    <div class="sl-ah-life-grid">${lifetimeRows}</div>
  </div>`;

  if (grouped.totalLifetime === 0) {
    return `<p class="muted sl-small">${esc(t('sl_amalHistoryEmpty'))}</p>${lifetimeHtml}`;
  }
  return `<div class="sl-ah-days">${daySections.join('')}</div>${lifetimeHtml}`;
}

export function afterSalahHistoryHtml(ctx) {
  lastCtx = ctx;
  state = ensureState();
  return `<div id="as-history-body">${renderAmalHistoryBody(ctx)}</div>`;
}

/* ---------------- Phase 3: Inline Quran Loading (reuses existing Quran store) ---------------- */
function ensureFocusQuran(surahNum, forceRetry = false) {
  const n = Number(surahNum);
  if (!n) return;
  const cur = focusQuranCache.get(n);
  if (!forceRetry && cur && (cur.status === 'loading' || cur.status === 'ok')) return;
  // In Node tests without fetch/indexedDB, skip silently so counting tests stay fast & pure.
  if (typeof fetch !== 'function' && typeof indexedDB === 'undefined') return;
  focusQuranCache.set(n, { status: 'loading', verses: new Map() });
  loadSurah(n)
    .then((verses) => {
      const map = new Map();
      if (Array.isArray(verses)) {
        for (const v of verses) {
          if (v && Number.isInteger(v.ayah)) map.set(v.ayah, v);
        }
      }
      focusQuranCache.set(n, { status: map.size ? 'ok' : 'error', verses: map });
      repaint();
    })
    .catch(() => {
      focusQuranCache.set(n, { status: 'error', verses: new Map() });
      repaint();
    });
}

function prefetchQulsIfNeeded() {
  for (const entry of THREE_QULS_ORDER) {
    ensureFocusQuran(entry.surah);
  }
}

function renderInlineQuranBox(surahNum, ayahOnly, prayer, itemId, ctx) {
  const { t, lang } = ctx;
  const N = (v) => num(lang, v);
  const entry = focusQuranCache.get(Number(surahNum));
  const status = entry?.status || 'idle';
  const readerHref = itemId === 'ayat_al_kursi'
    ? `#quran/read/${surahNum}/${ayahOnly || 255}?as=${prayer}&item=ayat_al_kursi`
    : `#quran/read/${surahNum}/1?as=${prayer}&item=three_quls&qidx=${focusQulIdx}`;

  if (status === 'loading' || status === 'idle') {
    return `<div class="as-fq-box is-loading">
      <p class="muted as-fq-msg">${esc(t('as_focusQuranLoading'))}</p>
      <a class="as-fq-link" href="${readerHref}" data-as="focus-reader-link" data-prayer="${prayer}" data-item="${esc(itemId)}">${esc(t('as_focusOpenReader'))} ›</a>
    </div>`;
  }
  if (status === 'error' || !entry?.verses?.size) {
    return `<div class="as-fq-box is-error" role="status">
      <p class="as-fq-msg">${esc(t('as_focusQuranError'))}</p>
      <div class="as-fq-err-acts">
        <button type="button" class="as-btn as-btn-ghost as-btn-sm" data-as="focus-retry-quran" data-surah="${surahNum}">${esc(t('as_focusRetry'))}</button>
        <a class="as-fq-link" href="${readerHref}" data-as="focus-reader-link" data-prayer="${prayer}" data-item="${esc(itemId)}">${esc(t('as_focusOpenReader'))} ›</a>
      </div>
    </div>`;
  }

  let versesHtml = '';
  if (ayahOnly) {
    const v = entry.verses.get(ayahOnly);
    if (v) {
      versesHtml = `<div class="as-fq-verse">
        <p class="as-focus-arabic" lang="ar" dir="rtl">${esc(v.arabic)}</p>
        ${v.bangla ? `<p class="as-fq-bn" lang="bn">${esc(v.bangla)}</p>` : ''}
      </div>`;
    }
  } else {
    const list = [...entry.verses.values()].sort((a, b) => a.ayah - b.ayah);
    versesHtml = `<div class="as-fq-surah">${list.map((v) => `<div class="as-fq-verse">
      <p class="as-focus-arabic" lang="ar" dir="rtl">${esc(v.arabic)} <span class="as-fq-num">﴿${N(v.ayah)}﴾</span></p>
      ${v.bangla ? `<p class="as-fq-bn" lang="bn">${esc(v.bangla)}</p>` : ''}
    </div>`).join('')}</div>`;
  }

  return `<div class="as-fq-box is-ok">
    ${versesHtml}
    <a class="as-fq-link" href="${readerHref}" data-as="focus-reader-link" data-prayer="${prayer}" data-item="${esc(itemId)}">${esc(t('as_focusOpenReader'))} ›</a>
  </div>`;
}

/* ---------------- Phase 3: Focus Mode View (#salah/after/{prayer}) ---------------- */
function setFocusStep(idx, animate = true) {
  focusStepIdx = Math.max(0, idx);
  focusVirtuesOpen = false;
  focusMenuOpen = false;
  focusLastStepAt = Date.now();
  if (animate && !isReducedMotion()) focusEnterAnim = true;
}

function scheduleAutoAdvance(prayer, res, ctx, items, currentIdx) {
  clearAdvanceTimer();
  if (res.cycleCompleted) {
    handleCycleOutcome(prayer, res, ctx);
    repaint();
    return;
  }
  const prog = prayerProgress(res.state, prayer, dataset || getCachedAmalDataset());
  let nextIdx = -1;
  for (let i = currentIdx + 1; i < items.length; i++) {
    if (prog.activeCycle.completedItems[items[i].id] !== true) { nextIdx = i; break; }
  }
  if (nextIdx === -1) {
    nextIdx = items.findIndex((it) => prog.activeCycle.completedItems[it.id] !== true);
  }
  if (nextIdx === -1 || nextIdx === currentIdx) {
    repaint();
    return;
  }
  const delay = isReducedMotion() ? 0 : 260;
  focusAdvancing = true;
  repaint();
  if (delay === 0) {
    focusAdvancing = false;
    setFocusStep(nextIdx, false);
    repaint();
  } else {
    focusAdvanceTimer = setTimeout(() => {
      focusAdvanceTimer = null;
      focusAdvancing = false;
      setFocusStep(nextIdx, true);
      repaint();
    }, delay);
  }
}

function renderFocusInner(prayer, ctx) {
  const { t, lang } = ctx;
  const isBn = lang === 'bn';
  const N = (v) => num(lang, v);
  const st = ensureState();
  const ds = dataset || getCachedAmalDataset();
  const pName = prayerName(prayer, t, ctx.lang);
  const headerTitle = t('as_afterPrayerTitle').replace('{prayer}', pName);

  if (!ds) {
    if (loadError) {
      return `<div class="as-focus-top">
        <a class="as-focus-back" href="#salah" data-as="focus-back">‹ ${esc(t('as_focusBack'))}</a>
        <span class="as-focus-head-title">${esc(headerTitle)}</span>
        <span class="as-focus-spacer"></span>
      </div>
      <div class="as-empty">
        <p>${esc(t('as_loadFail'))}</p>
        <button type="button" class="as-btn as-btn-sm" data-as="retry-load">${esc(t('retry'))}</button>
      </div>${resetDialogHtml(ctx)}${alreadyDialogHtml(ctx)}`;
    }
    return `<div class="as-focus-top">
      <a class="as-focus-back" href="#salah" data-as="focus-back">‹ ${esc(t('as_focusBack'))}</a>
      <span class="as-focus-head-title">${esc(headerTitle)}</span>
      <span class="as-focus-spacer"></span>
    </div>
    <p class="muted as-focus-loading">${esc(t('as_loading'))}</p>${resetDialogHtml(ctx)}${alreadyDialogHtml(ctx)}`;
  }

  const items = sortedItems(ds);
  const prog = prayerProgress(st, prayer, ds);
  const totalSteps = items.length;
  const doneToday = isPrayerDoneToday(st, prayer);
  const isJustCelebrated = celebrated && celebrated.prayer === prayer;
  const showFinish = focusDone && isJustCelebrated || (prog.done === 0 && doneToday && focusForceStartPrayer !== prayer);

  const menuHtml = `<div class="as-focus-menu-wrap">
    <button type="button" class="as-focus-more" id="as-focus-more-btn" data-as="focus-toggle-menu" aria-expanded="${focusMenuOpen}" aria-haspopup="menu" aria-label="${esc(t('as_focusMenu'))}">⋮</button>
    ${focusMenuOpen ? `<div class="as-focus-menu" role="menu">
      <button type="button" role="menuitem" id="as-reset-btn-${prayer}" class="as-focus-menu-item" data-as="open-reset" data-prayer="${prayer}">${esc(t('as_resetTasks'))}</button>
    </div>` : ''}
  </div>`;

  if (showFinish) {
    const canUndo = !!(isJustCelebrated && celebrated.undoSnapshot);
    return `<div class="as-focus-top">
      <a class="as-focus-back" href="#salah" data-as="focus-back">‹ ${esc(t('as_focusBack'))}</a>
      <span class="as-focus-head-title">${esc(headerTitle)}</span>
      ${menuHtml}
    </div>
    <div class="as-focus-done${focusEnterAnim ? ' is-entering' : ''}" role="status" aria-live="polite">
      <span class="as-focus-done-mark" aria-hidden="true">✓</span>
      <h1 class="as-focus-done-title">${esc(t('as_focusDoneTitle'))}</h1>
      <p class="as-focus-done-sub">${esc(t('as_focusDoneSub').replace('{prayer}', pName).replace('{n}', N(prog.completedCyclesCount)))}</p>
      <div class="as-focus-done-acts">
        <a class="as-btn as-btn-primary as-focus-main-btn" href="#salah" data-as="focus-back">${esc(t('as_focusBackSalah'))}</a>
        ${canUndo ? `<button type="button" class="as-btn as-btn-ghost as-focus-sec-btn" id="as-focus-undo-btn" data-as="undo-last-cycle" data-prayer="${prayer}">${esc(t('as_undoLastStep'))}</button>` : ''}
        <button type="button" class="as-btn as-btn-ghost as-focus-sec-btn" id="as-focus-repeat-btn" data-as="focus-repeat" data-prayer="${prayer}">${esc(t('as_focusRepeat'))}</button>
      </div>
    </div>${resetDialogHtml(ctx)}${alreadyDialogHtml(ctx)}`;
  }

  // Clamp step index safely
  const idx = Math.max(0, Math.min(totalSteps - 1, focusStepIdx));
  focusStepIdx = idx;
  const item = items[idx];
  const isDone = prog.activeCycle.completedItems[item.id] === true;
  const title = isBn ? item.title.bn : item.title.en;
  const reps = requiredReps(item, prayer);
  const stepText = t('as_focusStepOf').replace('{cur}', N(idx + 1)).replace('{total}', N(totalSteps));

  const dotsHtml = `<div class="as-focus-dots" role="group" aria-label="${esc(t('as_focusDotsLabel'))}">
    ${items.map((it, i) => {
      const done = prog.activeCycle.completedItems[it.id] === true;
      const cur = i === idx;
      const itName = isBn ? it.title.bn : it.title.en;
      return `<button type="button" class="as-fdot${cur ? ' is-cur' : ''}${done ? ' is-done' : ''}" data-as="focus-step" data-idx="${i}" aria-current="${cur ? 'step' : 'false'}" aria-label="${esc(`${N(i + 1)}. ${itName}${done ? ' ✓' : ''}`)}"><i></i></button>`;
    }).join('')}
  </div>`;

  // Trigger inline Quran loads on demand (non-blocking)
  if (item.type === 'quran_ayah') {
    ensureFocusQuran(item.navigation_target?.surah ?? 2);
  } else if (item.type === 'quran_surah_sequence') {
    prefetchQulsIfNeeded();
  }

  // Step body content
  let bodyHtml = '';
  let mainActionHtml = '';
  if (item.type === 'dhikr') {
    bodyHtml = contentBlock(item, lang, t);
    if (isDone) {
      mainActionHtml = `<div class="as-focus-action">
        <button type="button" class="as-btn as-btn-ghost as-focus-main-btn is-checked" data-as="focus-undo-item" data-prayer="${prayer}" data-item="${esc(item.id)}">✓ ${esc(t('as_undoItem'))}</button>
      </div>`;
    } else if (reps > 1) {
      const curCnt = Math.min(reps, prog.activeCycle.itemCounts?.[item.id] ?? 0);
      mainActionHtml = `<div class="as-focus-action">
        <button type="button" class="as-focus-counter" id="as-focus-main-btn" data-as="focus-tap-dhikr" data-prayer="${prayer}" data-item="${esc(item.id)}" aria-label="${esc(`${t('as_countTap')} ${N(curCnt)}/${N(reps)}`)}">
          <span class="as-fc-num" aria-live="polite">${N(curCnt)}<small> / ${N(reps)}</small></span>
          <span class="as-fc-lbl">${esc(t('as_countTap'))}</span>
        </button>
        <div class="as-rep-bar as-focus-bar" aria-hidden="true"><i style="width:${Math.round((curCnt / reps) * 100)}%"></i></div>
        ${curCnt > 0 ? `<button type="button" class="as-already-link" data-as="undo-dhikr-tap" data-prayer="${prayer}" data-item="${esc(item.id)}">−${N(1)} ${esc(t('as_undoTap'))}</button>` : ''}
      </div>`;
    } else {
      mainActionHtml = `<div class="as-focus-action">
        <button type="button" class="as-btn as-btn-primary as-focus-main-btn" id="as-focus-main-btn" data-as="focus-complete-item" data-prayer="${prayer}" data-item="${esc(item.id)}">${esc(t('as_markDone'))}</button>
      </div>`;
    }
  } else if (item.type === 'tasbih') {
    const ts = tasbihFatimahStatus(prog.activeCycle.tasbih);
    const chip = (label, val, max) => `<span class="as-sub-chip${val >= max ? ' is-done' : ''}">${esc(label)}: <b>${N(val)}/${N(max)}</b></span>`;
    bodyHtml = `<div class="as-sub-grid as-focus-subgrid">
      ${chip(isBn ? 'সুবহানাল্লাহ' : 'SubhanAllah', ts.subhan, 33)}
      ${chip(isBn ? 'আলহামদুলিল্লাহ' : 'Alhamdulillah', ts.hamd, 33)}
      ${chip(isBn ? 'আল্লাহু আকবার' : 'Allahu Akbar', ts.akbar, 34)}
    </div>
    ${contentBlock(item, lang, t)}`;
    if (isDone) {
      mainActionHtml = `<div class="as-focus-action">
        <button type="button" class="as-btn as-btn-ghost as-focus-main-btn is-checked" data-as="focus-undo-item" data-prayer="${prayer}" data-item="${esc(item.id)}">✓ ${esc(t('as_undoItem'))}</button>
      </div>`;
    } else if (ts.allCountsMet) {
      mainActionHtml = `<div class="as-focus-action">
        <button type="button" class="as-btn as-btn-primary as-focus-main-btn" id="as-focus-main-btn" data-as="focus-confirm-tasbih" data-prayer="${prayer}">${esc(t('as_confirmTasbihDone'))}</button>
        <button type="button" class="as-already-link" data-as="open-tasbih" data-prayer="${prayer}">${esc(t('as_openTasbih'))}</button>
      </div>`;
    } else {
      mainActionHtml = `<div class="as-focus-action">
        <button type="button" class="as-btn as-btn-primary as-focus-main-btn" id="as-focus-main-btn" data-as="open-tasbih" data-prayer="${prayer}">${esc(t(ts.total > 0 ? 'as_resumeTasbih' : 'as_openTasbih'))} (${N(ts.total)}/${N(100)})</button>
        <button type="button" class="as-already-link" data-as="open-already" data-prayer="${prayer}" data-item="tasbih_fatimah">${esc(t('as_alreadyRecited'))}</button>
      </div>`;
    }
  } else if (item.type === 'quran_ayah') {
    const s = item.navigation_target?.surah ?? 2;
    const a = item.navigation_target?.ayah ?? 255;
    bodyHtml = renderInlineQuranBox(s, a, prayer, item.id, ctx);
    mainActionHtml = isDone
      ? `<div class="as-focus-action"><button type="button" class="as-btn as-btn-ghost as-focus-main-btn is-checked" data-as="focus-undo-item" data-prayer="${prayer}" data-item="${esc(item.id)}">✓ ${esc(t('as_undoItem'))}</button></div>`
      : `<div class="as-focus-action"><button type="button" class="as-btn as-btn-primary as-focus-main-btn" id="as-focus-main-btn" data-as="focus-complete-item" data-prayer="${prayer}" data-item="${esc(item.id)}">${esc(t('as_markDone'))}</button></div>`;
  } else if (item.type === 'quran_surah_sequence') {
    const qst = threeQulsStatus(prog.activeCycle.threeQuls, prayer, ds);
    const metaById = Object.fromEntries((item.sub_steps || []).map((stItem) => [stItem.id, stItem]));
    const activeQIdx = Math.max(0, Math.min(2, focusQulIdx));
    const activeQ = qst.steps[activeQIdx];
    const qTabs = qst.steps.map((qs, qi) => {
      const m = metaById[qs.id];
      const lbl = isBn ? (m?.title?.bn || qs.id) : (m?.title?.en || qs.id);
      return `<button type="button" class="as-fq-tab${qi === activeQIdx ? ' is-active' : ''}${qs.done ? ' is-done' : ''}" data-as="focus-qul-tab" data-idx="${qi}" aria-pressed="${qi === activeQIdx}">
        <span>${esc(lbl.replace(/^Surah\s+|^সূরা\s+/, ''))}</span>
        <b>${N(qs.count)}/${N(qs.target)}</b>
      </button>`;
    }).join('');
    bodyHtml = `<div class="as-fq-tabs" role="group" aria-label="${esc(t('as_qulOrderLabel'))}">${qTabs}</div>
      ${renderInlineQuranBox(activeQ.surah, null, prayer, 'three_quls', ctx)}`;
    if (isDone) {
      mainActionHtml = `<div class="as-focus-action"><button type="button" class="as-btn as-btn-ghost as-focus-main-btn is-checked" data-as="focus-undo-item" data-prayer="${prayer}" data-item="${esc(item.id)}">✓ ${esc(t('as_undoItem'))}</button></div>`;
    } else if (qst.allMet) {
      mainActionHtml = `<div class="as-focus-action"><button type="button" class="as-btn as-btn-primary as-focus-main-btn" id="as-focus-main-btn" data-as="focus-complete-quls" data-prayer="${prayer}">${esc(t('as_completeThreeQuls'))}</button></div>`;
    } else {
      mainActionHtml = `<div class="as-focus-action">
        <button type="button" class="as-focus-counter" id="as-focus-main-btn" data-as="focus-qul-tap" data-prayer="${prayer}" data-key="${activeQ.id}" data-idx="${activeQIdx}" aria-label="${esc(`${t('as_qulRecitedPlus')} ${N(activeQ.count)}/${N(activeQ.target)}`)}">
          <span class="as-fc-num" aria-live="polite">${N(activeQ.count)}<small> / ${N(activeQ.target)}</small></span>
          <span class="as-fc-lbl">${esc(t('as_qulRecitedPlus'))}</span>
        </button>
        ${activeQ.count > 0 ? `<button type="button" class="as-already-link" data-as="focus-qul-undo" data-prayer="${prayer}" data-key="${activeQ.id}">−${N(1)} ${esc(t('as_undoTap'))}</button>` : ''}
        <button type="button" class="as-already-link" data-as="open-already" data-prayer="${prayer}" data-item="three_quls">${esc(t('as_alreadyRecited'))}</button>
      </div>`;
    }
  }

  const virtuesToggleHtml = item.virtues_bn
    ? `<div class="as-focus-virtues">
        <button type="button" class="as-virtues-btn" id="as-focus-virtues-btn" data-as="focus-toggle-virtues" aria-expanded="${focusVirtuesOpen}" aria-controls="as-focus-virtues-body">${esc(t('as_virtues'))} <span aria-hidden="true">${focusVirtuesOpen ? '▴' : '▾'}</span></button>
        ${focusVirtuesOpen ? `<div class="as-virtues-body" id="as-focus-virtues-body" lang="bn"><p>${formatText(item.virtues_bn)}</p></div>` : ''}
      </div>`
    : '';

  const repText = item.type === 'quran_surah_sequence'
    ? t('as_repsEach').replace('{n}', N(reps))
    : item.type === 'tasbih'
      ? t('as_repsTotal').replace('{n}', N(100))
      : t('as_repsCount').replace('{n}', N(reps));

  return `<div class="as-focus-top">
    <a class="as-focus-back" href="#salah" data-as="focus-back">‹ ${esc(t('as_focusBack'))}</a>
    <span class="as-focus-step">${esc(stepText)}</span>
    ${menuHtml}
  </div>
  ${dotsHtml}
  <article class="as-focus-card${focusEnterAnim ? ' is-entering' : ''}" id="as-focus-card" aria-label="${esc(title)}">
    <p class="as-focus-eyebrow">${esc(headerTitle)} · ${esc(repText)}</p>
    <h1 class="as-focus-title">${esc(title)}</h1>
    <div class="as-focus-content">${bodyHtml}</div>
    ${virtuesToggleHtml}
    ${mainActionHtml}
  </article>
  ${resetDialogHtml(ctx)}${alreadyDialogHtml(ctx)}`;
}

export function afterSalahFocusView(prayer, ctx) {
  lastCtx = ctx;
  const ret = peekAfterSalahReturn();
  const isNewPrayer = focusPrayer !== prayer;
  if (isNewPrayer) {
    clearAdvanceTimer();
    focusPrayer = prayer;
    focusVirtuesOpen = false;
    focusMenuOpen = false;
    focusEnterAnim = false;
    focusLastStepAt = Date.now();
    if (celebrated && celebrated.prayer !== prayer) {
      celebrated = null;
      focusDone = false;
    }
  }
  sessionOpenPrayer = prayer;
  setSavedExpanded(prayer);
  state = loadAfterSalahForDisplay(null, new Date(), { protectPrayers: protectedSessionPrayers() });
  ensureLoaded();

  const ds = dataset || getCachedAmalDataset();
  if (ds && (isNewPrayer || ret)) {
    const items = sortedItems(ds);
    const prog = prayerProgress(state, prayer, ds);
    if (ret && ret.prayer === prayer && ret.itemId) {
      const rIdx = items.findIndex((it) => it.id === ret.itemId);
      if (rIdx >= 0) focusStepIdx = rIdx;
      consumeAfterSalahReturn();
    } else if (isNewPrayer) {
      const firstPending = items.findIndex((it) => prog.activeCycle.completedItems[it.id] !== true);
      focusStepIdx = firstPending >= 0 ? firstPending : 0;
    }
    const qst = prog.activeCycle.threeQuls;
    if (qst && Number.isInteger(qst.currentIndex)) focusQulIdx = qst.currentIndex;
  }

  return `<section class="as-focus" id="as-focus" data-heat="${ctx.state.palette}" data-prayer="${prayer}" aria-label="${esc(ctx.t('as_afterPrayerTitle').replace('{prayer}', ctx.t(prayer)))}">
    <div id="as-focus-root">${renderFocusInner(prayer, ctx)}</div>
  </section>`;
}

function renderInner(ctx) {
  const { t, lang } = ctx;
  const N = (v) => num(lang, v);
  const st = ensureState();
  const ds = dataset || getCachedAmalDataset();

  if (!expandedPrayer || !isValidPrayer(expandedPrayer)) {
    return `${resetDialogHtml(ctx)}${alreadyDialogHtml(ctx)}`;
  }

  if (!ds) {
    if (loadError) {
      return `<div class="as-empty">
        <p>${esc(t('as_loadFail'))}</p>
        <button type="button" class="as-btn as-btn-sm" data-as="retry-load">${esc(t('retry'))}</button>
      </div>${resetDialogHtml(ctx)}${alreadyDialogHtml(ctx)}`;
    }
    return `<p class="muted">${esc(t('as_loading'))}</p>${resetDialogHtml(ctx)}${alreadyDialogHtml(ctx)}`;
  }

  const p = expandedPrayer;
  const pr = prayerProgress(st, p, ds);
  const isHistOpen = !!historyOpen[p];
  const isCeleb = celebrated && celebrated.prayer === p;

  const celebBanner = isCeleb
    ? `<div class="as-celebrate" role="status" aria-live="polite">
        <span class="as-celeb-icon" aria-hidden="true">✓</span>
        <div class="as-celeb-body">
          <b>${esc(t('as_cycleDoneTitle').replace('{prayer}', t(p)).replace('{count}', N(celebrated.count)))}</b>
          <p>${esc(t('as_cycleDoneSub'))}</p>
          ${celebrated.undoSnapshot ? `<div class="as-celeb-acts"><button type="button" class="as-btn as-btn-sm as-btn-ghost" data-as="undo-last-cycle" data-prayer="${p}">${esc(t('as_undoLastStep'))}</button></div>` : ''}
        </div>
      </div>`
    : '';

  const histList = pr.history.length
    ? `<ul class="as-hist-list">${pr.history.slice(0, 30).map((h, i) => `<li><span>${esc(t('as_cycleNum').replace('{n}', N(pr.completedCyclesCount - i)))}</span><time>${esc(formatDateTime(h.completedAt, lang))}</time></li>`).join('')}</ul>`
    : `<p class="muted">${esc(t('as_noHistory'))}</p>`;

  const panelHtml = `<div class="as-panel" id="as-panel-${p}" data-prayer="${p}" role="region" aria-label="${esc(t('as_afterPrayerTitle').replace('{prayer}', prayerName(p, t, ctx.lang)))}">
    <div class="as-panel-head">
      <div>
        <h3>${esc(t('as_afterPrayerTitle').replace('{prayer}', prayerName(p, t, ctx.lang)))}</h3>
        <p class="as-panel-meta">
          <span>${esc(t('as_cyclesLabel'))}: <b>${N(pr.completedCyclesCount)}</b></span>
          <span>·</span>
          <span>${esc(t('as_progressLabel'))}: <b>${N(pr.done)} / ${N(pr.total)}</b></span>
        </p>
      </div>
      <div class="as-panel-acts">
        <button type="button" class="as-btn as-btn-sm as-btn-ghost" data-as="toggle-history" data-prayer="${p}" aria-expanded="${isHistOpen}">${esc(t('as_history'))} (${N(pr.history.length)})</button>
        <button type="button" class="as-btn as-btn-sm as-btn-ghost" id="as-reset-btn-${p}" data-as="open-reset" data-prayer="${p}">${esc(t('as_resetTasks'))}</button>
        <button type="button" class="as-btn as-btn-sm as-btn-ghost" data-as="collapse" aria-label="${esc(t('close'))}">✕</button>
      </div>
    </div>
    <div class="as-main-bar" role="progressbar" aria-valuenow="${pr.done}" aria-valuemin="0" aria-valuemax="${pr.total}" aria-label="${esc(t('as_progressLabel'))}">
      <i style="width:${pr.pct}%"></i>
    </div>
    ${celebBanner}
    ${isHistOpen ? `<div class="as-hist-box"><h4>${esc(t('as_historyTitle').replace('{prayer}', t(p)))}</h4>${histList}</div>` : ''}
    ${pr.nextItem ? renderItemCard(pr.nextItem, p, pr, ctx, 'active') : ''}
    ${pr.otherPendingItems.length ? `<div class="as-pending-group">
      <p class="as-group-lbl">${esc(t('as_otherPending'))} (${N(pr.otherPendingItems.length)})</p>
      ${pr.otherPendingItems.map((it) => renderItemCard(it, p, pr, ctx, 'pending')).join('')}
    </div>` : ''}
    ${pr.completedItems.length ? `<details class="as-done-group" id="as-done-${p}">
      <summary>${esc(t('as_completedSection'))} (${N(pr.completedItems.length)}/${N(pr.total)})</summary>
      <div class="as-done-list">${pr.completedItems.map((it) => renderItemCard(it, p, pr, ctx, 'done')).join('')}</div>
    </details>` : ''}
  </div>`;

  return `${panelHtml}${resetDialogHtml(ctx)}${alreadyDialogHtml(ctx)}`;
}

export function afterSalahSection(ctx) {
  lastCtx = ctx;
  const ret = peekAfterSalahReturn();
  if (ret) {
    setSavedExpanded(ret.prayer);
  } else if (expandedPrayer === null) {
    expandedPrayer = getSavedExpanded();
  }
  // Roll over stale active cycles from earlier Amal days (3:00 AM local boundary),
  // protecting any prayer that has an actively open session right now.
  state = loadAfterSalahForDisplay(null, new Date(), { protectPrayers: protectedSessionPrayers() });
  ensureLoaded();
  return `<section class="box as-section" id="after-salah" aria-label="${esc(ctx.t('as_title'))}"${expandedPrayer ? '' : ' hidden'}>
    <div id="as-root">${renderInner(ctx)}</div>
  </section>`;
}

function ensureLoaded() {
  if (dataset || loading) return;
  loading = true;
  loadError = false;
  loadAmalDataset()
    .then((ds) => {
      dataset = ds;
      loadError = false;
      repaint();
    })
    .catch(() => {
      loadError = true;
      repaint();
    })
    .finally(() => {
      loading = false;
    });
}

function handleCycleOutcome(prayer, res, ctx) {
  if (res.cycleCompleted) {
    const count = res.state.prayers[prayer].completedCyclesCount;
    triggerCycleCelebration(prayer, count, res.undoSnapshot || null);
    toast(ctx.t('as_cycleDoneToast').replace('{prayer}', ctx.t(prayer)).replace('{count}', num(ctx.lang, count)));
  } else if (celebrated?.prayer === prayer) {
    // Starting progress in the next round clears the previous completion Undo banner.
    celebrated = null;
  }
}

function onClick(e) {
  const resetDlg = document.getElementById('as-reset-dialog');
  if (resetDlg && e.target === resetDlg) {
    resetTarget = null;
    resetDlg.close();
    lastFocusedBeforeDialog?.focus?.();
    return;
  }
  const alreadyDlg = document.getElementById('as-already-dialog');
  if (alreadyDlg && e.target === alreadyDlg) {
    alreadyTarget = null;
    alreadyDlg.close();
    lastFocusedBeforeDialog?.focus?.();
    return;
  }

  const el = e.target.closest('#as-focus [data-as], #after-salah [data-as], #sl-amal-prompt [data-as], [data-as="open-focus"], [data-as="toggle-prayer"], #as-reset-dialog [data-as], #as-already-dialog [data-as]');
  if (!el) {
    if (focusMenuOpen) {
      focusMenuOpen = false;
      repaint();
    }
    return;
  }
  if (!lastCtx) return;
  const act = el.dataset.as;
  const prayer = el.dataset.prayer;
  const itemId = el.dataset.item;

  if (focusMenuOpen && act !== 'focus-toggle-menu') {
    focusMenuOpen = false;
  }

  if (act === 'prompt-dismiss') {
    promptPrayer = null;
    document.getElementById('sl-amal-prompt')?.remove();
    return;
  }
  if (act === 'prompt-start' && isValidPrayer(prayer)) {
    promptPrayer = null;
    focusForceStartPrayer = null;
    location.hash = `#salah/after/${prayer}`;
    return;
  }
  if (act === 'open-focus' && isValidPrayer(prayer)) {
    promptPrayer = null;
    focusForceStartPrayer = null;
    location.hash = `#salah/after/${prayer}`;
    return;
  }
  if (act === 'focus-back') {
    clearAdvanceTimer();
    focusMenuOpen = false;
    focusVirtuesOpen = false;
    focusPrayer = null;
    focusForceStartPrayer = null;
    return;
  }
  if (act === 'focus-toggle-menu') {
    focusMenuOpen = !focusMenuOpen;
    repaint();
    return;
  }
  if (act === 'focus-toggle-virtues') {
    focusVirtuesOpen = !focusVirtuesOpen;
    repaint();
    return;
  }
  if (act === 'focus-retry-quran') {
    const sNum = Number(el.dataset.surah);
    if (sNum) {
      ensureFocusQuran(sNum, true);
      repaint();
    }
    return;
  }
  if (act === 'focus-reader-link' && isValidPrayer(prayer)) {
    markAfterSalahReturn(prayer, itemId || null);
    return;
  }
  if (act === 'focus-step') {
    if (focusAdvancing || shouldIgnoreDoubleTap(focusLastStepAt, Date.now(), FOCUS_STEP_GUARD_MS)) return;
    const idx = Number(el.dataset.idx);
    if (Number.isInteger(idx) && idx >= 0) {
      setFocusStep(idx, true);
      repaint();
    }
    return;
  }
  if (act === 'focus-qul-tab') {
    const qi = Math.max(0, Math.min(2, Number(el.dataset.idx) || 0));
    focusQulIdx = qi;
    if (isValidPrayer(focusPrayer)) {
      const st = loadAfterSalah();
      st.prayers[focusPrayer].activeCycle.threeQuls.currentIndex = qi;
      commitAfterSalahState(st);
    }
    repaint();
    return;
  }
  if (act === 'focus-repeat' && isValidPrayer(prayer)) {
    clearAdvanceTimer();
    celebrated = null;
    focusDone = false;
    focusForceStartPrayer = prayer;
    setFocusStep(0, true);
    repaint();
    return;
  }

  if (act === 'retry-load') {
    ensureLoaded();
    return;
  }
  if (act === 'toggle-prayer' && isValidPrayer(prayer)) {
    const nextOpen = expandedPrayer === prayer ? '' : prayer;
    if (celebrated && celebrated.prayer !== nextOpen) celebrated = null;
    setSavedExpanded(nextOpen);
    repaint();
    if (nextOpen) {
      document.getElementById(`as-panel-${nextOpen}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    return;
  }
  if (act === 'collapse') {
    setSavedExpanded('');
    repaint();
    return;
  }
  if (act === 'toggle-history' && isValidPrayer(prayer)) {
    historyOpen[prayer] = !historyOpen[prayer];
    repaint();
    return;
  }
  if (act === 'open-reset' && isValidPrayer(prayer)) {
    lastFocusedBeforeDialog = el;
    resetTarget = prayer;
    repaint();
    const d = document.getElementById('as-reset-dialog');
    if (d && typeof d.showModal === 'function' && !d.open) d.showModal();
    return;
  }
  if (act === 'reset-cancel') {
    resetTarget = null;
    document.getElementById('as-reset-dialog')?.close?.();
    lastFocusedBeforeDialog?.focus?.();
    return;
  }
  if (act === 'reset-confirm' && isValidPrayer(resetTarget)) {
    const p = resetTarget;
    resetTarget = null;
    document.getElementById('as-reset-dialog')?.close?.();
    const next = resetActiveCycle(loadAfterSalah(), p);
    commitAfterSalahState(next);
    if (celebrated?.prayer === p) celebrated = null;
    if (focusPrayer === p) {
      focusDone = false;
      focusForceStartPrayer = p;
      setFocusStep(0, false);
    }
    toast(lastCtx.t('as_resetDoneToast').replace('{prayer}', lastCtx.t(p)));
    repaint();
    document.getElementById(`as-reset-btn-${p}`)?.focus?.({ preventScroll: true });
    return;
  }
  if (act === 'open-already' && isValidPrayer(prayer) && itemId) {
    lastFocusedBeforeDialog = el;
    alreadyTarget = { prayer, itemId };
    repaint();
    const d = document.getElementById('as-already-dialog');
    if (d && typeof d.showModal === 'function' && !d.open) d.showModal();
    return;
  }
  if (act === 'already-cancel') {
    alreadyTarget = null;
    document.getElementById('as-already-dialog')?.close?.();
    lastFocusedBeforeDialog?.focus?.();
    return;
  }
  if (act === 'already-confirm' && alreadyTarget) {
    const { prayer: p, itemId: itId } = alreadyTarget;
    alreadyTarget = null;
    document.getElementById('as-already-dialog')?.close?.();
    const ds = dataset || getCachedAmalDataset();
    if (!ds) return;
    const res = confirmAlreadyRecited(loadAfterSalah(), p, itId, ds);
    commitAfterSalahState(res.state);
    if (focusPrayer === p) {
      const items = sortedItems(ds);
      const curIdx = items.findIndex((it) => it.id === itId);
      scheduleAutoAdvance(p, res, lastCtx, items, curIdx >= 0 ? curIdx : focusStepIdx);
    } else {
      handleCycleOutcome(p, res, lastCtx);
      repaint();
    }
    return;
  }
  if (act === 'undo-last-cycle') {
    if (!celebrated?.undoSnapshot) return;
    const snap = celebrated.undoSnapshot;
    const res = undoCycleCompletion(loadAfterSalah(), snap);
    if (res.undone) {
      commitAfterSalahState(res.state);
      celebrated = null;
      focusDone = false;
      focusForceStartPrayer = snap.prayer;
      const ds = dataset || getCachedAmalDataset();
      if (ds && focusPrayer === snap.prayer) {
        const items = sortedItems(ds);
        const prog = prayerProgress(res.state, snap.prayer, ds);
        const firstPending = items.findIndex((it) => prog.activeCycle.completedItems[it.id] !== true);
        setFocusStep(firstPending >= 0 ? firstPending : items.length - 1, false);
      }
      toast(lastCtx.t('as_cycleUndoneToast').replace('{prayer}', lastCtx.t(snap.prayer)));
      repaint();
    }
    return;
  }

  const ds = dataset || getCachedAmalDataset();
  if (!ds || !isValidPrayer(prayer)) return;

  // Focus-mode actions with double-tap guard & gentle auto-advance
  if (act === 'focus-tap-dhikr' && itemId) {
    if (focusAdvancing || shouldIgnoreDoubleTap(focusLastStepAt, Date.now(), FOCUS_STEP_GUARD_MS)) return;
    const items = sortedItems(ds);
    const curIdx = items.findIndex((it) => it.id === itemId);
    const res = tapDhikrItem(loadAfterSalah(), prayer, itemId, ds);
    commitAfterSalahState(res.state);
    const itemDone = res.state.prayers[prayer].activeCycle.completedItems[itemId] === true || res.cycleCompleted;
    if (itemDone) {
      scheduleAutoAdvance(prayer, res, lastCtx, items, curIdx >= 0 ? curIdx : focusStepIdx);
    } else {
      repaint();
    }
    return;
  }
  if (act === 'focus-complete-item' && itemId) {
    if (focusAdvancing || shouldIgnoreDoubleTap(focusLastStepAt, Date.now(), FOCUS_STEP_GUARD_MS)) return;
    const items = sortedItems(ds);
    const curIdx = items.findIndex((it) => it.id === itemId);
    const res = markItemComplete(loadAfterSalah(), prayer, itemId, ds);
    commitAfterSalahState(res.state);
    scheduleAutoAdvance(prayer, res, lastCtx, items, curIdx >= 0 ? curIdx : focusStepIdx);
    return;
  }
  if (act === 'focus-undo-item' && itemId) {
    const next = reopenItem(loadAfterSalah(), prayer, itemId);
    commitAfterSalahState(next);
    if (celebrated?.prayer === prayer) celebrated = null;
    focusDone = false;
    toast(lastCtx.t('as_undoneToast'));
    repaint();
    return;
  }
  if (act === 'focus-confirm-tasbih') {
    if (focusAdvancing || shouldIgnoreDoubleTap(focusLastStepAt, Date.now(), FOCUS_STEP_GUARD_MS)) return;
    const items = sortedItems(ds);
    const curIdx = items.findIndex((it) => it.id === 'tasbih_fatimah');
    const res = confirmTasbihFatimah(loadAfterSalah(), prayer, ds);
    commitAfterSalahState(res.state);
    scheduleAutoAdvance(prayer, res, lastCtx, items, curIdx >= 0 ? curIdx : focusStepIdx);
    return;
  }
  if (act === 'focus-qul-tap') {
    if (focusAdvancing || shouldIgnoreDoubleTap(focusLastStepAt, Date.now(), FOCUS_STEP_GUARD_MS)) return;
    const key = el.dataset.key;
    const qIdx = Math.max(0, Math.min(2, Number(el.dataset.idx) || 0));
    const curSt = loadAfterSalah();
    const res = incrementThreeQul(curSt, prayer, key, ds);
    const qProg = threeQulsStatus(res.state.prayers[prayer].activeCycle.threeQuls, prayer, ds);
    const thisDone = qProg.steps[qIdx]?.done;
    if (thisDone && !qProg.allMet) {
      const nextQ = qProg.steps.findIndex((s) => !s.done);
      if (nextQ >= 0) {
        focusQulIdx = nextQ;
        res.state.prayers[prayer].activeCycle.threeQuls.currentIndex = nextQ;
        focusLastStepAt = Date.now();
      }
    }
    commitAfterSalahState(res.state);
    repaint();
    return;
  }
  if (act === 'focus-qul-undo') {
    const key = el.dataset.key;
    const next = decrementThreeQul(loadAfterSalah(), prayer, key);
    commitAfterSalahState(next);
    repaint();
    return;
  }
  if (act === 'focus-complete-quls') {
    if (focusAdvancing || shouldIgnoreDoubleTap(focusLastStepAt, Date.now(), FOCUS_STEP_GUARD_MS)) return;
    const items = sortedItems(ds);
    const curIdx = items.findIndex((it) => it.id === 'three_quls');
    const res = completeThreeQuls(loadAfterSalah(), prayer, ds);
    if (res.ok) {
      commitAfterSalahState(res.state);
      scheduleAutoAdvance(prayer, res, lastCtx, items, curIdx >= 0 ? curIdx : focusStepIdx);
    } else {
      toast(lastCtx.t('as_qulNotReady').replace('{n}', num(lastCtx.lang, threeQulsTarget(prayer, ds))));
    }
    return;
  }

  if (act === 'tap-dhikr' && itemId) {
    const res = tapDhikrItem(loadAfterSalah(), prayer, itemId, ds);
    commitAfterSalahState(res.state);
    handleCycleOutcome(prayer, res, lastCtx);
    repaint();
    return;
  }
  if (act === 'undo-dhikr-tap' && itemId) {
    const next = undoDhikrTap(loadAfterSalah(), prayer, itemId);
    commitAfterSalahState(next);
    if (celebrated?.prayer === prayer) celebrated = null;
    repaint();
    return;
  }
  if (act === 'complete-item' && itemId) {
    const res = markItemComplete(loadAfterSalah(), prayer, itemId, ds);
    commitAfterSalahState(res.state);
    handleCycleOutcome(prayer, res, lastCtx);
    repaint();
    return;
  }
  if (act === 'undo-item' && itemId) {
    const next = reopenItem(loadAfterSalah(), prayer, itemId);
    commitAfterSalahState(next);
    if (celebrated?.prayer === prayer) celebrated = null;
    toast(lastCtx.t('as_undoneToast'));
    repaint();
    return;
  }
  if (act === 'open-tasbih') {
    markAfterSalahReturn(prayer, 'tasbih_fatimah');
    location.hash = `#dhikr/after-salah/${prayer}`;
    return;
  }
  if (act === 'confirm-tasbih') {
    const res = confirmTasbihFatimah(loadAfterSalah(), prayer, ds);
    commitAfterSalahState(res.state);
    handleCycleOutcome(prayer, res, lastCtx);
    repaint();
    return;
  }
  if (act === 'open-quran-ayah') {
    markAfterSalahReturn(prayer, itemId || 'ayat_al_kursi');
    const s = Number(el.dataset.surah) || 2;
    const a = Number(el.dataset.ayah) || 255;
    location.hash = `#quran/read/${s}/${a}?as=${prayer}&item=${encodeURIComponent(itemId || 'ayat_al_kursi')}`;
    return;
  }
  if (act === 'open-qul') {
    markAfterSalahReturn(prayer, 'three_quls');
    const idx = Math.max(0, Math.min(2, Number(el.dataset.idx) || 0));
    const entry = THREE_QULS_ORDER[idx];
    const st = loadAfterSalah();
    st.prayers[prayer].activeCycle.threeQuls.currentIndex = idx;
    commitAfterSalahState(st);
    location.hash = `#quran/read/${entry.surah}/1?as=${prayer}&item=three_quls&qidx=${idx}`;
    return;
  }
  if (act === 'complete-quls') {
    const res = completeThreeQuls(loadAfterSalah(), prayer, ds);
    if (res.ok) {
      commitAfterSalahState(res.state);
      handleCycleOutcome(prayer, res, lastCtx);
      repaint();
    } else {
      toast(lastCtx.t('as_qulNotReady').replace('{n}', num(lastCtx.lang, threeQulsTarget(prayer, ds))));
    }
    return;
  }
}

export function initAfterSalah() {
  if (bound) return;
  bound = true;
  document.addEventListener('click', onClick);
  document.addEventListener('cancel', (e) => {
    if (e.target?.id === 'as-reset-dialog') {
      resetTarget = null;
      lastFocusedBeforeDialog?.focus?.();
    }
    if (e.target?.id === 'as-already-dialog') {
      alreadyTarget = null;
      lastFocusedBeforeDialog?.focus?.();
    }
  }, true);
}
