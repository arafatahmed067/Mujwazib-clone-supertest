/* The MUWAZIB video stage: the frame that holds YouTube's embedded player plus MUWAZIB's own controls.
   Playback itself is the official IFrame Player (services/youtube-player.js). This file only draws the interface and keeps it
   in step with the real player state (play/pause, time, buffering, volume, speed, errors).

   Controls sit below the picture, never on top of it. The iframe takes no pointer events, so a tap on the picture
   toggles play through the API. */
import { createPlayer, STATE } from '../services/youtube-player.js';
import { formatTime, localDigits } from '../services/media-format.js';
import { safeSetItem } from '../services/storage.js';

const I = {
  play: 'M8 5v14l11-7z',
  pause: 'M7 5h4v14H7zm6 0h4v14h-4z',
  prev: 'M6 6h2v12H6zm3.5 6L18 6v12z',
  next: 'M16 6h2v12h-2zM6 18V6l8.5 6z',
  vol: 'M3 9v6h4l5 4V5L7 9zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z',
  mute: 'M3 9v6h4l5 4V5L7 9zm13.6 3 2.4-2.4-1.4-1.4L15.2 10.6 12.8 8.2l-1.4 1.4L13.8 12l-2.4 2.4 1.4 1.4 2.4-2.4 2.4 2.4 1.4-1.4z',
  full: 'M5 5h5v2H7v3H5zm9 0h5v5h-2V7h-3zM5 14h2v3h3v2H5zm12 0h2v5h-5v-2h3z',
  exit: 'M9 5v4H5V7h2V5zm6 0h2v2h2v2h-4zM5 15h4v4H7v-2H5zm10 0h4v2h-2v2h-2z',
  replay: 'M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z',
  alert: 'M12 3 1.5 21h21zm1 14h-2v-2h2zm0-4h-2V9h2z',
  offline: 'M2.4 3.5 1 4.9l3.1 3.1A15 15 0 0 0 1 10.8l1.6 1.6a12.5 12.5 0 0 1 3.1-2l2 2a9.5 9.5 0 0 0-3 1.9L6.3 16a7 7 0 0 1 3.3-1.8l8.5 8.5L19.5 21zM12 20l2-2a2.8 2.8 0 0 0-4 0zm9.4-7.6L23 10.8A15 15 0 0 0 12 6c-.9 0-1.7.1-2.5.2L11.3 8c.2 0 .5-.1.7-.1 3.2 0 6.2 1.2 8.6 3.3z'
};
const svg = (n, cls = '') => `<svg class="lp-i ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;
export const icons = { svg };

const PREFS = 'muwazib-player';
const loadPrefs = () => {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS) ?? '{}');
    return { vol: Number.isFinite(p.vol) ? Math.min(100, Math.max(0, p.vol)) : 100, muted: !!p.muted, rate: [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].includes(p.rate) ? p.rate : 1 };
  } catch {
    return { vol: 100, muted: false, rate: 1 };
  }
};
const savePrefs = (p) => {
  try {
    safeSetItem(PREFS, JSON.stringify(p), { critical: true });
  } catch {
    /* private mode: the choice just lasts for this visit */
  }
};

/* The stage markup. t is the interface translator. */
export function stageHtml(t) {
  return `<div class="lp-stage" tabindex="0" role="group" aria-label="${t('lp_player')}">
  <div class="lp-frame"><div class="lp-mount"></div>
    <div class="lp-overlay" data-kind="loading" role="status" aria-live="polite"><span class="lp-spin" aria-hidden="true"></span><p class="lp-msg"></p><div class="lp-acts"></div></div>
  </div>
  <div class="lp-controls">
    <div class="lp-seekrow"><span class="lp-time" data-lp-cur>0:00</span>
      <input class="lp-seek lp-range" type="range" min="0" max="1000" step="1" value="0" aria-label="${t('lp_seek')}" disabled>
      <span class="lp-time" data-lp-dur>0:00</span></div>
    <div class="lp-btnrow">
      <div class="lp-group">
        <button class="lp-btn" data-lp="prev" aria-label="${t('lp_prev')}" title="${t('lp_prev')}">${svg('prev')}</button>
        <button class="lp-btn lp-play" data-lp="toggle" aria-label="${t('lp_play')}" title="${t('lp_play')}">${svg('play', 'ic-play')}${svg('pause', 'ic-pause')}</button>
        <button class="lp-btn" data-lp="next" aria-label="${t('lp_next')}" title="${t('lp_next')}">${svg('next')}</button>
      </div>
      <div class="lp-group lp-vol"><button class="lp-btn" data-lp="mute" aria-label="${t('lp_mute')}" aria-pressed="false" title="${t('lp_mute')}">${svg('vol', 'ic-vol')}${svg('mute', 'ic-mute')}</button>
        <input class="lp-volume lp-range" type="range" min="0" max="100" step="1" value="100" aria-label="${t('lp_volume')}"></div>
      <div class="lp-group lp-right">
        <div class="lp-speedwrap"><button class="lp-btn lp-speed" data-lp="speed" aria-haspopup="true" aria-expanded="false" aria-label="${t('lp_speed')}" title="${t('lp_speed')}"><span data-lp-rate>1×</span></button>
          <ul class="lp-menu" role="menu" hidden aria-label="${t('lp_speed')}"></ul></div>
        <button class="lp-btn" data-lp="full" aria-label="${t('lp_fullscreen')}" title="${t('lp_fullscreen')}">${svg('full', 'ic-full')}${svg('exit', 'ic-exit')}</button>
      </div>
    </div>
  </div>
</div>`;
}

/* Wires the stage that stageHtml() produced inside `root`.
   options: { t, lang, onEnded(), onStep(delta), onResume?() }
   Returns { open, setOffline, snapshot, canStep, destroy }. */
export function mountStage(root, { t, lang = 'en', onEnded, onStep }) {
  const $ = (s) => root.querySelector(s);
  const el = {
    frame: $('.lp-frame'),
    overlay: $('.lp-overlay'),
    msg: $('.lp-msg'),
    acts: $('.lp-acts'),
    seek: $('.lp-seek'),
    cur: $('[data-lp-cur]'),
    dur: $('[data-lp-dur]'),
    play: $('[data-lp=toggle]'),
    prev: $('[data-lp=prev]'),
    next: $('[data-lp=next]'),
    mute: $('[data-lp=mute]'),
    vol: $('.lp-volume'),
    speed: $('[data-lp=speed]'),
    rate: $('[data-lp-rate]'),
    menu: $('.lp-menu'),
    full: $('[data-lp=full]')
  };
  const D = (s) => localDigits(lang, s);
  const prefs = loadPrefs();
  let player = null;
  let creating = null;
  let item = null;
  let offline = false;
  let playing = false;
  let intent = false; /* the person (or auto-next) asked for playback */
  let dragging = false;
  let destroyed = false;
  let fakeFs = false;
  let blockedTimer = 0;
  let appliedRate = false;
  let step = { prev: false, next: false };
  let last = { autoplay: false, start: 0, index: 0, total: 1 };

  /* ---------- overlay (loading, offline, errors, finished). The iframe is hidden while a message is shown. ---------- */
  const messages = {
    loading: ['lp_loading', []],
    offline: ['lp_offline', ['retry']],
    apiFail: ['lp_apiFail', ['retry', 'yt']],
    unavailable: ['lp_unavailable', ['skip', 'yt']],
    noEmbed: ['lp_noEmbed', ['skip', 'yt']],
    invalid: ['lp_invalid', ['skip', 'yt']],
    playerError: ['lp_playerError', ['retry', 'skip', 'yt']],
    finished: ['lp_finished', ['replay']],
    tapPlay: ['lp_tapPlay', ['play']]
  };
  function overlay(kind) {
    if (!kind) {
      el.overlay.hidden = true;
      el.frame.classList.remove('is-covered');
      return;
    }
    const [key, acts] = messages[kind] ?? messages.playerError;
    el.overlay.hidden = false;
    el.overlay.dataset.kind = kind;
    el.frame.classList.toggle('is-covered', kind !== 'loading');
    el.msg.textContent = t(key);
    const btn = (a, label, extra = '') => `<button class="lp-act" data-lp-act="${a}"${extra}>${label}</button>`;
    el.acts.innerHTML = acts
      .map((a) => {
        if (a === 'retry') return btn('retry', t('lp_retry'));
        if (a === 'skip') return step.next ? btn('skip', t('lp_skip')) : '';
        if (a === 'replay') return btn('replay', t('lp_replay'));
        if (a === 'play') return btn('play', t('lp_play'));
        if (a === 'yt' && item) return `<a class="lp-act" href="https://www.youtube.com/watch?v=${encodeURIComponent(item.id)}" target="_blank" rel="noopener">${t('lp_watchYt')}</a>`;
        return '';
      })
      .join('');
  }

  /* ---------- paint the controls from the real state ---------- */
  function paintButtons() {
    root.classList.toggle('is-playing', playing);
    el.play.setAttribute('aria-label', t(playing ? 'lp_pause' : 'lp_play'));
    el.play.title = t(playing ? 'lp_pause' : 'lp_play');
    el.prev.disabled = !step.prev;
    el.next.disabled = !step.next;
  }
  function paintVolume() {
    const m = player ? player.muted() : prefs.muted;
    const v = player ? player.volume() : prefs.vol;
    el.mute.setAttribute('aria-pressed', String(m));
    el.mute.setAttribute('aria-label', t(m ? 'lp_unmute' : 'lp_mute'));
    el.mute.title = t(m ? 'lp_unmute' : 'lp_mute');
    root.classList.toggle('is-muted', m || v === 0);
    el.vol.value = m ? 0 : v;
    el.vol.style.setProperty('--p', (m ? 0 : v) / 100);
  }
  function paintRate() {
    const r = player ? player.rate() : prefs.rate;
    el.rate.textContent = D(`${r}×`);
    for (const b of el.menu.querySelectorAll('button')) b.setAttribute('aria-checked', String(Number(b.dataset.rate) === r));
  }
  function tick() {
    if (destroyed) return;
    if (!root.isConnected) {
      destroy();
      return;
    }
    if (!player) return;
    const d = player.duration() || item?.duration || 0;
    const c = player.time();
    if (!dragging) {
      el.seek.value = d ? Math.round((c / d) * 1000) : 0;
      el.cur.textContent = D(formatTime(c));
    }
    el.seek.style.setProperty('--p', d ? Math.min(1, c / d) : 0);
    el.seek.style.setProperty('--b', Math.min(1, player.loaded()));
    el.dur.textContent = D(formatTime(d));
    el.seek.disabled = !d;
    el.seek.setAttribute('aria-valuetext', `${D(formatTime(c))} / ${D(formatTime(d))}`);
  }
  const timer = setInterval(tick, 250);

  /* ---------- player events ---------- */
  const handlers = {
    onState(s) {
      if (s === STATE.PLAYING) {
        clearTimeout(blockedTimer);
        playing = true;
        overlay(null);
        if (!appliedRate) {
          appliedRate = true;
          if (player.rate() !== prefs.rate) player.setRate(prefs.rate);
        }
      } else if (s === STATE.PAUSED) {
        playing = false;
        overlay(null);
      } else if (s === STATE.BUFFERING) {
        if (intent) overlay('loading');
      } else if (s === STATE.ENDED) {
        playing = false;
        intent = false;
        if (step.next) onEnded?.();
        else overlay('finished');
      } else if (s === STATE.CUED || s === STATE.UNSTARTED) {
        playing = false;
        if (!intent) overlay(null);
      }
      paintButtons();
      tick();
    },
    onError(kind) {
      playing = false;
      intent = false;
      clearTimeout(blockedTimer);
      overlay(kind);
      paintButtons();
    },
    onRate: () => paintRate()
  };

  function expectPlayback() {
    intent = true;
    clearTimeout(blockedTimer);
    /* Some phones refuse to start a video that was not started by a tap. Then the person gets a clear Play button. */
    blockedTimer = setTimeout(() => {
      if (!playing && intent && player && player.state() !== STATE.BUFFERING) {
        intent = false;
        overlay('tapPlay');
      }
    }, 3500);
  }

  async function ensure(first) {
    if (player) return player;
    if (creating) return creating;
    overlay('loading');
    creating = createPlayer($('.lp-mount') ?? el.frame.appendChild(Object.assign(document.createElement('div'), { className: 'lp-mount' })), {
      videoId: first.id,
      start: first.start ?? 0,
      autoplay: first.autoplay,
      handlers
    })
      .then((p) => {
        creating = null;
        if (destroyed) {
          p.destroy();
          return null;
        }
        player = p;
        player.setVolume(prefs.vol);
        prefs.muted ? player.mute() : player.unmute();
        paintVolume();
        paintRate();
        const rates = player.rates();
        el.menu.innerHTML = rates.map((r) => `<li role="none"><button role="menuitemradio" data-rate="${r}" aria-checked="${r === prefs.rate}">${D(`${r}×`)}</button></li>`).join('');
        paintRate();
        if (!first.autoplay) overlay(null);
        return p;
      })
      .catch(() => {
        creating = null;
        player = null;
        overlay(navigator.onLine === false ? 'offline' : 'apiFail');
        return null;
      });
    return creating;
  }

  /* ---------- public control ---------- */
  async function open(next, { autoplay = false, start = 0, index = 0, total = 1 } = {}) {
    item = next;
    last = { autoplay, start, index, total };
    step = { prev: index > 0, next: index < total - 1 };
    appliedRate = false;
    playing = false;
    paintButtons();
    el.seek.value = 0;
    el.cur.textContent = D('0:00');
    el.dur.textContent = D(formatTime(next.duration ?? 0));
    if (autoplay) expectPlayback();
    else {
      intent = false;
      clearTimeout(blockedTimer);
    }
    if (offline && !player) {
      overlay('offline');
      return;
    }
    if (!player) {
      await ensure({ id: next.id, start, autoplay });
      if (!player) return;
      if (autoplay) expectPlayback();
      return;
    }
    overlay(autoplay ? 'loading' : null);
    player.load(next.id, { autoplay, start });
  }

  const toggle = () => {
    if (!player) {
      if (item) open(item, { ...last, autoplay: true });
      return;
    }
    if (playing || player.state() === STATE.BUFFERING) {
      intent = false;
      player.pause();
    } else {
      overlay(null);
      expectPlayback();
      player.play();
    }
  };
  const seekBy = (d) => {
    if (!player) return;
    const dur = player.duration();
    player.seekTo(Math.min(dur || Infinity, Math.max(0, player.time() + d)));
    tick();
  };
  const setVol = (v) => {
    if (!player) return;
    player.setVolume(v);
    if (v > 0 && player.muted()) player.unmute();
    prefs.vol = v;
    prefs.muted = v === 0 ? true : false;
    savePrefs(prefs);
    paintVolume();
  };
  const toggleMute = () => {
    if (!player) return;
    if (player.muted() || player.volume() === 0) {
      player.unmute();
      if (player.volume() === 0) player.setVolume(prefs.vol || 60);
      prefs.muted = false;
    } else {
      player.mute();
      prefs.muted = true;
    }
    savePrefs(prefs);
    paintVolume();
  };
  const closeMenu = () => {
    el.menu.hidden = true;
    el.speed.setAttribute('aria-expanded', 'false');
  };
  const openMenu = () => {
    el.menu.hidden = false;
    el.speed.setAttribute('aria-expanded', 'true');
    el.menu.querySelector('[aria-checked=true]')?.focus();
  };
  const fsOn = () => document.fullscreenElement === root || fakeFs;
  function paintFull() {
    const on = fsOn();
    root.classList.toggle('is-full', on);
    el.full.setAttribute('aria-label', t(on ? 'lp_exitFull' : 'lp_fullscreen'));
    el.full.title = t(on ? 'lp_exitFull' : 'lp_fullscreen');
  }
  async function toggleFull() {
    if (fsOn()) {
      if (fakeFs) {
        fakeFs = false;
        root.classList.remove('is-fake');
        document.documentElement.classList.remove('lp-noscroll');
      } else await document.exitFullscreen?.().catch(() => {});
    } else if (root.requestFullscreen) {
      await root.requestFullscreen().catch(() => {});
    } else {
      /* iPhone Safari has no element fullscreen. A full-window layout is the honest equivalent. */
      fakeFs = true;
      root.classList.add('is-fake');
      document.documentElement.classList.add('lp-noscroll');
    }
    paintFull();
    root.focus({ preventScroll: true });
  }

  /* ---------- events ---------- */
  const onClick = (e) => {
    const rateBtn = e.target.closest('[data-rate]');
    if (rateBtn && root.contains(rateBtn)) {
      prefs.rate = Number(rateBtn.dataset.rate);
      savePrefs(prefs);
      player?.setRate(prefs.rate);
      paintRate();
      closeMenu();
      el.speed.focus();
      return;
    }
    const act = e.target.closest('[data-lp-act]');
    if (act && root.contains(act)) {
      const a = act.dataset.lpAct;
      if (a === 'retry') open(item, { ...last, autoplay: false });
      else if (a === 'skip') onStep?.(1, true);
      else if (a === 'replay') onStep?.('first', true);
      else if (a === 'play') toggle();
      return;
    }
    const b = e.target.closest('[data-lp]');
    if (b && root.contains(b)) {
      const a = b.dataset.lp;
      if (a === 'toggle') toggle();
      else if (a === 'prev') onStep?.(-1, intent || playing);
      else if (a === 'next') onStep?.(1, intent || playing);
      else if (a === 'mute') toggleMute();
      else if (a === 'full') toggleFull();
      else if (a === 'speed') (el.menu.hidden ? openMenu : closeMenu)();
      return;
    }
    if (e.target.closest('.lp-frame') && !e.target.closest('.lp-overlay')) toggle();
    if (!e.target.closest('.lp-speedwrap')) closeMenu();
  };
  const onInput = (e) => {
    if (e.target === el.seek) {
      dragging = true;
      const d = player?.duration() || item?.duration || 0;
      el.cur.textContent = D(formatTime((el.seek.value / 1000) * d));
      el.seek.style.setProperty('--p', el.seek.value / 1000);
    } else if (e.target === el.vol) setVol(Number(el.vol.value));
  };
  const onChange = (e) => {
    if (e.target === el.seek) {
      const d = player?.duration() || 0;
      if (d) player.seekTo((el.seek.value / 1000) * d);
      dragging = false;
      tick();
    }
  };
  const onKey = (e) => {
    if (e.key === 'Escape') {
      if (!el.menu.hidden) {
        closeMenu();
        el.speed.focus();
        return;
      }
      if (fakeFs) toggleFull();
      return;
    }
    if (!el.menu.hidden && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
      const bs = [...el.menu.querySelectorAll('button')];
      const i = bs.indexOf(document.activeElement);
      bs[(i + (e.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length]?.focus();
      e.preventDefault();
      return;
    }
    if (e.target !== root || e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key.toLowerCase();
    const map = {
      ' ': toggle,
      k: toggle,
      arrowleft: () => seekBy(-5),
      arrowright: () => seekBy(5),
      j: () => seekBy(-10),
      l: () => seekBy(10),
      arrowup: () => setVol(Math.min(100, (player?.volume() ?? 0) + 5)),
      arrowdown: () => setVol(Math.max(0, (player?.volume() ?? 0) - 5)),
      m: toggleMute,
      f: toggleFull
    };
    if (map[k]) {
      e.preventDefault();
      map[k]();
    }
  };
  const onFs = () => paintFull();
  root.addEventListener('click', onClick);
  root.addEventListener('input', onInput);
  root.addEventListener('change', onChange);
  root.addEventListener('keydown', onKey);
  document.addEventListener('fullscreenchange', onFs);
  paintButtons();
  paintVolume();
  paintRate();

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    clearInterval(timer);
    clearTimeout(blockedTimer);
    document.removeEventListener('fullscreenchange', onFs);
    document.documentElement.classList.remove('lp-noscroll');
    if (document.fullscreenElement === root) document.exitFullscreen?.().catch(() => {});
    player?.destroy();
    player = null;
  }

  return {
    open,
    destroy,
    /* Where playback stands, so a repaint of the page can pick up at the same second. */
    snapshot: () => (item ? { id: item.id, time: player?.time() ?? 0, playing } : null),
    setOffline(v) {
      offline = v;
      if (v && !player) overlay('offline');
      else if (!v && el.overlay.dataset.kind === 'offline' && !el.overlay.hidden) overlay(null);
    },
    hasPlayer: () => !!player
  };
}

