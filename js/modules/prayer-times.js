/* ==========================================================================
   MUWAZIB 0.20.0 — Prayer Times & Precision Qibla Compass
   Separate from #salah completion tracker/heatmap (never merged or replaced).
   - Clean, organized daily & monthly prayer timetables with live countdown
   - Lag-free Qibla compass using requestAnimationFrame + unwrapped shortest-
     angle interpolation (eliminates 359°↔0° spin & CSS transition lag)
   - Prefers true-north deviceorientationabsolute / webkitCompassHeading
   - Clear distinction between Sunrise (non-prayer), Imsak, and Fard prayers
   ========================================================================== */
import {
  getPrayerTimes,
  getMonthlyPrayerTimes,
  getQibla,
  PRAYER_METHODS,
} from '../services/ummah-api.js';
import {
  PRESET_CITIES,
  getLocationPrefs,
  setLocationPrefs,
  requestBrowserLocation,
  calculateQibla,
  computeNextPrayer,
  formatCountdown,
} from '../services/location.js';
import { num } from './salah.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const PRAYER_LABELS = {
  imsak: { en: 'Imsak', bn: 'ইমসাক' },
  fajr: { en: 'Fajr', bn: 'ফজর' },
  sunrise: { en: 'Sunrise', bn: 'সূর্যোদয়' },
  dhuhr: { en: 'Dhuhr', bn: 'যোহর' },
  asr: { en: 'Asr', bn: 'আসর' },
  maghrib: { en: 'Maghrib', bn: 'মাগরিব' },
  isha: { en: 'Isha', bn: 'ইশা' },
};

const st = {
  tab: 'today',         // 'today' | 'month' | 'qibla'
  dayStatus: 'idle',
  dayData: null,
  dayError: '',
  dayOffline: false,
  dayCached: false,
  monthStatus: 'idle',
  monthData: null,
  monthError: '',
  qiblaApi: null,
  locBusy: false,
  locMsg: '',
  settingsOpen: false,
  heading: null,        // raw sensor heading (0-360)
  smoothHeading: null,  // unwrapped continuous angle for lag-free rAF
  headingSource: 'none', // 'webkit' | 'absolute' | 'relative' | 'none'
  sensorState: 'idle',  // 'idle' | 'active' | 'denied' | 'unsupported'
  manualHeading: 0,
  rafId: 0,
  tickTimer: null,
  onChange: () => {},
  lang: 'en',
};

function shortestDelta(from, to) {
  return ((to - from + 540) % 360) - 180;
}

function normalize360(deg) {
  return ((deg % 360) + 360) % 360;
}

function getQiblaData() {
  const loc = getLocationPrefs();
  return st.qiblaApi || calculateQibla(loc.lat, loc.lng);
}

function applyCompassFrame() {
  const dial = document.getElementById('qb-dial');
  const needle = document.getElementById('qb-needle');
  const liveLabel = document.getElementById('qb-live-head');
  const statusEl = document.getElementById('qb-align-status');
  const svgEl = document.querySelector('.qb-svg');
  if (!dial || !needle) {
    st.rafId = 0;
    return;
  }

  const q = getQiblaData();
  const qDeg = Number(q.qibla_direction) || 0;
  const target = st.sensorState === 'active' && st.heading !== null ? st.heading : st.manualHeading;

  if (st.smoothHeading === null) {
    st.smoothHeading = target;
  } else {
    const delta = shortestDelta(st.smoothHeading, target);
    // Responsive low-pass filter (smooth without sluggishness)
    st.smoothHeading = st.smoothHeading + delta * 0.24;
    if (Math.abs(delta) < 0.08) st.smoothHeading = st.smoothHeading + delta;
  }

  const dialAngle = -st.smoothHeading;
  const needleAngle = qDeg - st.smoothHeading;
  dial.setAttribute('transform', `rotate(${dialAngle.toFixed(2)} 120 120)`);
  needle.setAttribute('transform', `rotate(${needleAngle.toFixed(2)} 120 120)`);

  const shownHeading = Math.round(normalize360(st.smoothHeading));
  if (liveLabel) liveLabel.textContent = `${shownHeading}°`;

  const offBy = Math.abs(shortestDelta(normalize360(st.smoothHeading), qDeg));
  const aligned = offBy <= 5;
  if (svgEl) svgEl.classList.toggle('is-aligned', aligned);
  if (statusEl) {
    const isBn = st.lang === 'bn';
    if (aligned) {
      statusEl.textContent = isBn ? '✓ আপনি কিবলার দিকে মুখ করে আছেন' : '✓ Facing Qibla';
      statusEl.className = 'qb-align is-aligned';
    } else {
      const turn = shortestDelta(normalize360(st.smoothHeading), qDeg);
      const dir = turn > 0 ? (isBn ? 'ডানে' : 'right') : (isBn ? 'বামে' : 'left');
      statusEl.textContent = isBn
        ? `${Math.round(offBy)}° ${dir} ঘোরান`
        : `Turn ${Math.round(offBy)}° ${dir}`;
      statusEl.className = 'qb-align';
    }
  }

  if (st.sensorState === 'active' || Math.abs(shortestDelta(st.smoothHeading, target)) > 0.1) {
    st.rafId = requestAnimationFrame(applyCompassFrame);
  } else {
    st.rafId = 0;
  }
}

function scheduleCompassFrame() {
  if (!st.rafId && typeof requestAnimationFrame === 'function') {
    st.rafId = requestAnimationFrame(applyCompassFrame);
  }
}

function handleOrientation(e) {
  let heading = null;
  let src = 'none';

  // Priority 1: iOS Safari true compass heading
  if (typeof e.webkitCompassHeading === 'number' && !Number.isNaN(e.webkitCompassHeading)) {
    heading = e.webkitCompassHeading;
    src = 'webkit';
  }
  // Priority 2: Android Chrome absolute true-north heading
  else if (e.type === 'deviceorientationabsolute' && typeof e.alpha === 'number') {
    heading = (360 - e.alpha) % 360;
    src = 'absolute';
  }
  // Priority 3: Standard absolute flag
  else if (e.absolute === true && typeof e.alpha === 'number' && st.headingSource !== 'absolute') {
    heading = (360 - e.alpha) % 360;
    src = 'absolute';
  }
  // Priority 4: Relative fallback only if no absolute sensor fires
  else if (typeof e.alpha === 'number' && st.headingSource === 'none') {
    heading = (360 - e.alpha) % 360;
    src = 'relative';
  }

  if (heading === null) return;
  st.heading = normalize360(heading);
  st.headingSource = src;
  scheduleCompassFrame();
}

function stopCompass() {
  window.removeEventListener('deviceorientationabsolute', handleOrientation, true);
  window.removeEventListener('deviceorientation', handleOrientation, true);
  if (st.rafId) {
    cancelAnimationFrame(st.rafId);
    st.rafId = 0;
  }
  st.sensorState = 'idle';
  st.heading = null;
  st.headingSource = 'none';
}

async function enableCompass() {
  if (st.sensorState === 'active') {
    stopCompass();
    st.onChange();
    return;
  }
  if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
    st.sensorState = 'unsupported';
    st.onChange();
    return;
  }
  try {
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      const perm = await DeviceOrientationEvent.requestPermission();
      if (perm !== 'granted') {
        st.sensorState = 'denied';
        st.onChange();
        return;
      }
    }
    st.headingSource = 'none';
    st.smoothHeading = null;
    window.addEventListener('deviceorientationabsolute', handleOrientation, true);
    window.addEventListener('deviceorientation', handleOrientation, true);
    st.sensorState = 'active';
    st.onChange();
    scheduleCompassFrame();
  } catch {
    st.sensorState = 'denied';
    st.onChange();
  }
}

function ensureTick() {
  if (st.tickTimer) return;
  st.tickTimer = setInterval(() => {
    const cd = document.getElementById('pt-countdown');
    if (!cd || !st.dayData) return;
    const nxt = computeNextPrayer(st.dayData);
    if (nxt) cd.textContent = formatCountdown(nxt.diffSec);
  }, 1000);
}

export async function loadPrayerDay(force = false) {
  const loc = getLocationPrefs();
  st.dayStatus = 'loading';
  st.dayError = '';
  st.onChange();
  const res = await getPrayerTimes({ lat: loc.lat, lng: loc.lng, method: loc.method, madhab: loc.madhab }, { force });
  if (res.ok && res.data?.prayer_times) {
    st.dayData = res.data;
    st.dayOffline = !!res.offline;
    st.dayCached = !!res.cached;
    st.dayStatus = 'ok';
    ensureTick();
  } else {
    st.dayStatus = 'error';
    st.dayError = res.offline ? 'Offline and today’s prayer times are not cached yet.' : 'Could not fetch prayer times right now.';
  }
  st.onChange();
}

export async function loadPrayerMonth(force = false) {
  const loc = getLocationPrefs();
  const now = new Date();
  st.monthStatus = 'loading';
  st.monthError = '';
  st.onChange();
  const res = await getMonthlyPrayerTimes({
    lat: loc.lat,
    lng: loc.lng,
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    method: loc.method,
    madhab: loc.madhab,
  }, { force });
  if (res.ok && Array.isArray(res.data?.days)) {
    st.monthData = res.data;
    st.monthStatus = 'ok';
  } else {
    st.monthStatus = 'error';
    st.monthError = res.offline ? 'Offline and monthly timetable is not cached yet.' : 'Could not load monthly timetable.';
  }
  st.onChange();
}

async function loadQiblaApi() {
  const loc = getLocationPrefs();
  const res = await getQibla({ lat: loc.lat, lng: loc.lng });
  if (res.ok && res.data?.qibla_direction !== undefined) {
    st.qiblaApi = res.data;
    st.onChange();
  }
}

export function prayerCompactStrip(lang = 'en') {
  const isBn = lang === 'bn';
  const loc = getLocationPrefs();
  const nxt = st.dayData ? computeNextPrayer(st.dayData) : null;
  if (!st.dayData && st.dayStatus === 'idle') {
    loadPrayerDay();
  }
  const cityLabel = isBn ? (loc.nameBn || loc.name) : loc.name;
  if (!nxt) {
    return `<section class="pt-strip">
      <div>
        <small class="muted">${esc(cityLabel)} · ${isBn ? 'নামাজের সময়সূচি' : 'Prayer Times'}</small>
        <p>${st.dayStatus === 'loading' ? (isBn ? 'সময়সূচি লোড হচ্ছে…' : 'Loading prayer times…') : (isBn ? 'ইবাদত পাতায় সম্পূর্ণ সময়সূচি দেখুন' : 'Open Worship for full timetable & Qibla')}</p>
      </div>
      <a class="rd-btn rd-btn-sm" href="#worship">${isBn ? 'সময়সূচি' : 'Timetable'}</a>
    </section>`;
  }
  const lbl = PRAYER_LABELS[nxt.next.key]?.[isBn ? 'bn' : 'en'] || nxt.next.key;
  return `<section class="pt-strip" aria-label="${isBn ? 'পরবর্তী নামাজ' : 'Next prayer'}">
    <div class="pt-strip-main">
      <small class="muted">${esc(cityLabel)} · ${esc(loc.madhab)}</small>
      <p><b>${isBn ? 'পরবর্তী' : 'Next'}: ${esc(lbl)}</b> · ${esc(nxt.next.time)} · <span class="pt-cd" id="pt-countdown">${formatCountdown(nxt.diffSec)}</span></p>
    </div>
    <div class="pt-strip-acts">
      <a class="rd-btn rd-btn-sm" href="#worship">${isBn ? 'সময় ও কিবলা' : 'Times & Qibla'}</a>
      <a class="rd-btn rd-btn-sm rd-btn-ghost" href="#ramadan">${isBn ? 'রমজান' : 'Ramadan'}</a>
    </div>
  </section>`;
}

function settingsDrawer(isBn) {
  if (!st.settingsOpen) return '';
  const loc = getLocationPrefs();
  return `<div class="pt-settings">
    <div class="pt-set-grid">
      <label>
        <span>${isBn ? 'শহর নির্বাচন' : 'City'}</span>
        <select id="pt-city">
          ${PRESET_CITIES.map((c) => `<option value="${c.id}"${loc.id === c.id ? ' selected' : ''}>${esc(isBn ? c.nameBn : c.name)}</option>`).join('')}
          ${loc.source === 'gps' ? `<option value="_gps" selected>${isBn ? 'বর্তমান অবস্থান (GPS)' : 'Current Location (GPS)'}</option>` : ''}
        </select>
      </label>
      <label>
        <span>${isBn ? 'গণনা পদ্ধতি' : 'Calculation Method'}</span>
        <select id="pt-method">
          ${PRAYER_METHODS.map((m) => `<option value="${m.key}"${loc.method === m.key ? ' selected' : ''}>${esc(isBn ? m.nameBn : m.name)}</option>`).join('')}
        </select>
      </label>
      <label>
        <span>${isBn ? 'আসর মাজহাব' : 'Asr School'}</span>
        <select id="pt-madhab">
          <option value="Hanafi"${loc.madhab === 'Hanafi' ? ' selected' : ''}>${isBn ? 'হানাফি (Hanafi)' : 'Hanafi'}</option>
          <option value="Shafi"${loc.madhab === 'Shafi' ? ' selected' : ''}>${isBn ? 'শাফি / সাধারণ (Shafi)' : 'Shafi / Standard'}</option>
        </select>
      </label>
    </div>
    <div class="pt-loc-row">
      <button type="button" class="rd-btn rd-btn-sm" data-pt="gps"${st.locBusy ? ' disabled' : ''}>${st.locBusy ? (isBn ? 'অবস্থান খুঁজছে…' : 'Locating…') : (isBn ? 'আমার অবস্থান ব্যবহার করুন (GPS)' : 'Use my location (GPS)')}</button>
      <span class="muted">${loc.lat.toFixed(3)}, ${loc.lng.toFixed(3)}</span>
    </div>
    ${st.locMsg ? `<p class="muted pt-loc-msg" role="status">${esc(st.locMsg)}</p>` : ''}
  </div>`;
}

function todayTab(isBn) {
  if (st.dayStatus === 'loading' && !st.dayData) return `<p class="rd-status" role="status">${isBn ? 'নামাজের সময় লোড হচ্ছে…' : 'Loading prayer times…'}</p>`;
  if (st.dayStatus === 'error' && !st.dayData) return `<div class="rd-error" role="alert"><p>${esc(st.dayError)}</p><button type="button" class="rd-btn" data-pt="reload-day">${isBn ? 'আবার চেষ্টা করুন' : 'Retry'}</button></div>`;
  const pt = st.dayData?.prayer_times;
  if (!pt) return '';
  const nxt = computeNextPrayer(st.dayData);
  const fardRows = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  const nextKey = nxt?.next?.key;
  const order = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
  const nextIdx = order.indexOf(nextKey);

  return `<div class="pt-hero-next">
    <div class="pt-hn-left">
      <span class="rd-eyebrow">${isBn ? 'পরবর্তী ওয়াক্ত' : 'Next Prayer'}${st.dayData.timezone ? ` · ${esc(st.dayData.timezone)}` : ''}</span>
      <h3>${nxt ? `${esc(PRAYER_LABELS[nextKey]?.[isBn ? 'bn' : 'en'])} — ${esc(nxt.next.time)}` : '—'}</h3>
      <span class="pt-hn-sub muted">${st.dayOffline ? (isBn ? 'অফলাইন ক্যাশ' : 'Offline cache') : st.dayCached ? (isBn ? 'সংরক্ষিত সময়' : 'Cached') : (isBn ? 'লাইভ সময়সূচি' : 'Live schedule')}</span>
    </div>
    <div class="pt-hn-cd">
      <span class="pt-cd-big" id="pt-countdown">${nxt ? formatCountdown(nxt.diffSec) : '--:--:--'}</span>
      <small class="muted">${isBn ? 'বাকি সময়' : 'Remaining'}</small>
    </div>
  </div>

  <div class="pt-meta-strip">
    <div><small>${isBn ? 'ইমসাক (সতর্কতা)' : 'Imsak (precaution)'}</small><b>${esc(pt.imsak || '—')}</b></div>
    <div><small>${isBn ? 'সূর্যোদয় (নামাজ নয়)' : 'Sunrise (no prayer)'}</small><b>${esc(pt.sunrise || '—')}</b></div>
  </div>

  <div class="pt-cards-grid">
    ${fardRows.map((k) => {
      const idx = order.indexOf(k);
      const isNext = nextKey === k;
      const isCurrent = nextIdx > 0 && idx === nextIdx - 1;
      const isPassed = nextIdx > 0 && idx < nextIdx - 1;
      const stateCls = isNext ? 'is-next' : isCurrent ? 'is-current' : isPassed ? 'is-passed' : '';
      const badge = isNext
        ? (isBn ? 'পরবর্তী' : 'Next')
        : isCurrent
          ? (isBn ? 'চলমান' : 'Now')
          : isPassed
            ? (isBn ? 'অতিক্রান্ত' : 'Passed')
            : '';
      return `<div class="pt-row-card ${stateCls}">
        <div class="pt-rc-name">
          <strong>${esc(PRAYER_LABELS[k][isBn ? 'bn' : 'en'])}</strong>
          ${badge ? `<span class="pt-rc-badge">${badge}</span>` : ''}
        </div>
        <b class="pt-rc-time">${esc(pt[k] || '—')}</b>
      </div>`;
    }).join('')}
  </div>

  <p class="muted pt-note">${isBn
    ? 'মসজিদের জামাতের সময়ের সাথে সামান্য পার্থক্য হতে পারে। নামাজ আদায়ের হিসাব ও হিটম্যাপ "সালাহ" পাতায় আলাদাভাবে সংরক্ষিত।'
    : 'Astronomical times may differ slightly from local mosque jama’ah schedules. Daily completion tracking stays separate in the Salah tab.'}</p>`;
}

function monthTab(isBn) {
  if (st.monthStatus === 'idle') loadPrayerMonth();
  if (st.monthStatus === 'loading' && !st.monthData) return `<p class="rd-status" role="status">${isBn ? 'মাসিক সময়সূচি লোড হচ্ছে…' : 'Loading monthly timetable…'}</p>`;
  if (st.monthStatus === 'error' && !st.monthData) return `<div class="rd-error" role="alert"><p>${esc(st.monthError)}</p><button type="button" class="rd-btn" data-pt="reload-month">${isBn ? 'আবার চেষ্টা করুন' : 'Retry'}</button></div>`;
  const days = st.monthData?.days || [];
  const todayIso = new Date().toISOString().slice(0, 10);
  return `<div class="pt-table-wrap">
    <table class="pt-table">
      <thead>
        <tr>
          <th>${isBn ? 'তারিখ' : 'Date'}</th>
          <th>${isBn ? 'ফজর' : 'Fajr'}</th>
          <th>${isBn ? 'সূর্যোদয়' : 'Sunrise'}</th>
          <th>${isBn ? 'যোহর' : 'Dhuhr'}</th>
          <th>${isBn ? 'আসর' : 'Asr'}</th>
          <th>${isBn ? 'মাগরিব' : 'Maghrib'}</th>
          <th>${isBn ? 'ইশা' : 'Isha'}</th>
        </tr>
      </thead>
      <tbody>
        ${days.map((d) => `<tr class="${d.date === todayIso ? 'is-today' : ''}">
          <td><b>${num(isBn ? 'bn' : 'en', d.day)}</b> <small>${esc(String(d.day_name || '').slice(0, 3))}</small></td>
          <td>${esc(d.prayer_times?.fajr || '—')}</td>
          <td>${esc(d.prayer_times?.sunrise || '—')}</td>
          <td>${esc(d.prayer_times?.dhuhr || '—')}</td>
          <td>${esc(d.prayer_times?.asr || '—')}</td>
          <td>${esc(d.prayer_times?.maghrib || '—')}</td>
          <td>${esc(d.prayer_times?.isha || '—')}</td>
        </tr>`).join('')}
      </tbody>
    </table>
  </div>`;
}

function compassTicksSvg() {
  let out = '';
  for (let i = 0; i < 36; i++) {
    const major = i % 3 === 0;
    const angle = i * 10;
    const y1 = major ? 20 : 25;
    const y2 = 31;
    out += `<line x1="120" y1="${y1}" x2="120" y2="${y2}" class="${major ? 'qb-tick-maj' : 'qb-tick'}" transform="rotate(${angle} 120 120)"/>`;
  }
  return out;
}

function qiblaTab(isBn) {
  const loc = getLocationPrefs();
  const q = getQiblaData();
  const deg = Number(q.qibla_direction) || 0;
  const liveActive = st.sensorState === 'active';
  const curHeading = liveActive && st.heading !== null ? st.heading : st.manualHeading;
  const initRot = st.smoothHeading !== null ? st.smoothHeading : curHeading;
  const dialRot = -initRot;
  const needleRot = deg - initRot;
  const offBy = Math.abs(shortestDelta(normalize360(initRot), deg));
  const aligned = offBy <= 5;

  return `<div class="qb-wrap">
    <div class="qb-compass-box">
      <div class="qb-pointer-top" aria-hidden="true"></div>
      <svg class="qb-svg${aligned ? ' is-aligned' : ''}" viewBox="0 0 240 240" role="img" aria-label="Qibla direction ${deg.toFixed(1)} degrees ${esc(q.compass_bearing)}">
        <circle cx="120" cy="120" r="110" class="qb-outer" />
        <circle cx="120" cy="120" r="102" class="qb-ring" />
        <g id="qb-dial" transform="rotate(${dialRot.toFixed(2)} 120 120)">
          ${compassTicksSvg()}
          <text x="120" y="45" text-anchor="middle" class="qb-cardinal qb-n">N</text>
          <text x="196" y="125" text-anchor="middle" class="qb-cardinal">E</text>
          <text x="120" y="205" text-anchor="middle" class="qb-cardinal">S</text>
          <text x="44" y="125" text-anchor="middle" class="qb-cardinal">W</text>
          <circle cx="120" cy="120" r="64" class="qb-inner" />
        </g>
        <g id="qb-needle" transform="rotate(${needleRot.toFixed(2)} 120 120)">
          <line x1="120" y1="120" x2="120" y2="48" class="qb-needle-line" />
          <polygon points="120,30 110,56 120,50 130,56" class="qb-arrow" />
          <rect x="114" y="18" width="12" height="12" rx="2" class="qb-kaaba" />
          <circle cx="120" cy="120" r="7" class="qb-center" />
        </g>
      </svg>
      <div id="qb-align-status" class="qb-align${aligned ? ' is-aligned' : ''}">
        ${aligned ? (isBn ? '✓ আপনি কিবলার দিকে মুখ করে আছেন' : '✓ Facing Qibla') : (isBn ? `${Math.round(offBy)}° ঘোরান` : `${Math.round(offBy)}° off Qibla`)}
      </div>
    </div>

    <div class="qb-info">
      <div class="qb-metrics">
        <div class="qb-metric">
          <small>${isBn ? 'কিবলা কোণ (উত্তর থেকে)' : 'Qibla Bearing (True North)'}</small>
          <b>${deg.toFixed(1)}° ${esc(q.compass_bearing)}</b>
        </div>
        <div class="qb-metric">
          <small>${isBn ? 'কাবা শরীফের দূরত্ব' : 'Distance to Kaaba'}</small>
          <b>${num(isBn ? 'bn' : 'en', Math.round(q.distance_km))} ${isBn ? 'কি.মি.' : 'km'}</b>
        </div>
        <div class="qb-metric">
          <small>${isBn ? 'আপনার দিক' : 'Current Heading'}</small>
          <b id="qb-live-head">${Math.round(normalize360(initRot))}°</b>
        </div>
      </div>

      <div class="qb-sensor-row">
        <button type="button" class="rd-btn${liveActive ? ' rd-btn-done' : ' rd-btn-primary'}" data-pt="compass">
          ${liveActive ? (isBn ? '✓ লাইভ কম্পাস চালু (বন্ধ করুন)' : '✓ Live Compass On (Stop)') : (isBn ? 'লাইভ কম্পাস চালু করুন' : 'Enable Live Compass')}
        </button>
      </div>

      ${!liveActive ? `<label class="qb-manual-box">
        <span>${isBn ? 'ম্যানুয়াল কম্পাস অ্যালাইনমেন্ট (সেন্সর না থাকলে)' : 'Manual heading check (when sensor is off)'}</span>
        <input id="qb-manual-slider" type="range" min="0" max="359" value="${Math.round(st.manualHeading)}">
      </label>` : ''}

      ${liveActive && st.headingSource === 'relative' ? `<p class="qr-warn">${isBn ? 'এই ব্রাউজারে প্রকৃত উত্তর (True North) সেন্সর সীমিত। সঠিক দিকের জন্য উত্তর দিক থেকে ' + deg.toFixed(1) + '° ঘড়ির কাঁটার দিকে মেপে নিন।' : `This browser only provides relative rotation, not true north. For exact alignment, face ${deg.toFixed(1)}° clockwise from North.`}</p>` : ''}
      ${st.sensorState === 'unsupported' ? `<p class="qr-warn">${isBn ? 'এই ডিভাইসে কম্পাস সেন্সর পাওয়া যায়নি। ম্যানুয়ালি উত্তর দিক থেকে ঘড়ির কাঁটার দিকে ' + deg.toFixed(1) + '° ঘুরিয়ে নিন।' : `Device compass sensor is unavailable here. Manually face ${deg.toFixed(1)}° clockwise from True North (${q.compass_bearing}).`}</p>` : ''}
      ${st.sensorState === 'denied' ? `<p class="qr-warn">${isBn ? 'কম্পাস অনুমতি দেওয়া হয়নি। ম্যানুয়াল কোণ ব্যবহার করুন।' : `Motion sensor permission was declined. Use the manual true-north bearing (${deg.toFixed(1)}° ${q.compass_bearing}).`}</p>` : ''}

      <p class="muted pt-note">${isBn
        ? 'সঠিকতার জন্য: ফোনটি সমতল রাখুন, চুম্বকীয় বস্তু বা ধাতব কভার থেকে দূরে রাখুন এবং বাতাসে ৮-এর আকারে ঘোরান। অবস্থান: ' + esc(loc.nameBn || loc.name)
        : 'For accurate readings: hold your phone flat, away from metal or magnetic cases, and calibrate in a figure-8. Location: ' + esc(loc.name)}</p>
    </div>
  </div>`;
}

export function prayerPanelView(lang = 'en', onChange = () => {}) {
  st.lang = lang;
  st.onChange = onChange;
  const isBn = lang === 'bn';
  const loc = getLocationPrefs();
  if (st.dayStatus === 'idle') loadPrayerDay();
  if (!st.qiblaApi && st.tab === 'qibla') loadQiblaApi();

  return `<section class="pt-panel" aria-label="${isBn ? 'নামাজের সময়সূচি ও কিবলা' : 'Prayer times and Qibla'}">
    <div class="pt-head">
      <div>
        <h2>${isBn ? 'নামাজের সময়সূচি ও কিবলা' : 'Prayer Times & Qibla'}</h2>
        <p class="muted">${esc(isBn ? (loc.nameBn || loc.name) : loc.name)} · ${esc(loc.method)} · ${esc(loc.madhab)}</p>
      </div>
      <div class="pt-head-acts">
        <button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-pt="toggle-set" aria-expanded="${st.settingsOpen}">⚙ ${isBn ? 'অবস্থান ও পদ্ধতি' : 'Location'}</button>
        <button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-pt="reload-day">${isBn ? 'রিফ্রেশ' : 'Refresh'}</button>
      </div>
    </div>
    ${settingsDrawer(isBn)}
    <div class="rd-subtabs pt-tabs" role="tablist">
      <button type="button" class="rd-tab${st.tab === 'today' ? ' is-on' : ''}" data-pt="tab" data-tab="today">${isBn ? 'আজকের সময়' : 'Today'}</button>
      <button type="button" class="rd-tab${st.tab === 'month' ? ' is-on' : ''}" data-pt="tab" data-tab="month">${isBn ? 'মাসিক সূচি' : 'Monthly'}</button>
      <button type="button" class="rd-tab${st.tab === 'qibla' ? ' is-on' : ''}" data-pt="tab" data-tab="qibla">${isBn ? 'কিবলা কম্পাস' : 'Qibla'}</button>
    </div>
    ${st.tab === 'today' ? todayTab(isBn) : st.tab === 'month' ? monthTab(isBn) : qiblaTab(isBn)}
  </section>`;
}

let bound = false;
export function bindPrayerPanel() {
  if (bound) return;
  bound = true;
  document.addEventListener('click', async (e) => {
    const b = e.target.closest?.('[data-pt]');
    if (!b) return;
    const a = b.dataset.pt;
    if (a === 'tab') {
      st.tab = b.dataset.tab;
      if (st.tab !== 'qibla' && st.sensorState === 'active') stopCompass();
      if (st.tab === 'month' && st.monthStatus === 'idle') loadPrayerMonth();
      if (st.tab === 'qibla' && !st.qiblaApi) loadQiblaApi();
      st.onChange();
    } else if (a === 'toggle-set') {
      st.settingsOpen = !st.settingsOpen;
      st.onChange();
    } else if (a === 'reload-day') {
      loadPrayerDay(true);
      if (st.tab === 'month') loadPrayerMonth(true);
    } else if (a === 'reload-month') {
      loadPrayerMonth(true);
    } else if (a === 'compass') {
      enableCompass();
    } else if (a === 'gps') {
      st.locBusy = true;
      st.locMsg = '';
      st.onChange();
      try {
        const pos = await requestBrowserLocation();
        setLocationPrefs({
          id: '_gps',
          name: `GPS (${pos.lat.toFixed(2)}, ${pos.lng.toFixed(2)})`,
          nameBn: `GPS (${pos.lat.toFixed(2)}, ${pos.lng.toFixed(2)})`,
          lat: pos.lat,
          lng: pos.lng,
          source: 'gps',
        });
        st.qiblaApi = null;
        st.monthStatus = 'idle';
        st.locMsg = st.lang === 'bn' ? 'অবস্থান আপডেট হয়েছে।' : 'Location updated.';
        loadPrayerDay(true);
        loadQiblaApi();
      } catch (err) {
        st.locMsg = err.message === 'denied'
          ? (st.lang === 'bn' ? 'অবস্থানের অনুমতি দেওয়া হয়নি। নিচে থেকে শহর বেছে নিন।' : 'Location permission denied. Choose a city manually.')
          : (st.lang === 'bn' ? 'অবস্থান পাওয়া যায়নি। ম্যানুয়ালি শহর নির্বাচন করুন।' : 'Could not determine location. Please select a city manually.');
      } finally {
        st.locBusy = false;
        st.onChange();
      }
    }
  });

  document.addEventListener('input', (e) => {
    if (e.target?.id === 'qb-manual-slider') {
      st.manualHeading = Number(e.target.value) || 0;
      scheduleCompassFrame();
    }
  });

  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.id === 'pt-city') {
      const c = PRESET_CITIES.find((x) => x.id === el.value);
      if (!c) return;
      setLocationPrefs({ id: c.id, name: c.name, nameBn: c.nameBn, lat: c.lat, lng: c.lng, method: c.method, madhab: c.madhab, source: 'preset' });
      st.qiblaApi = null;
      st.monthStatus = 'idle';
      loadPrayerDay(true);
      if (st.tab === 'month') loadPrayerMonth(true);
      if (st.tab === 'qibla') loadQiblaApi();
    } else if (el.id === 'pt-method') {
      setLocationPrefs({ method: el.value });
      st.monthStatus = 'idle';
      loadPrayerDay(true);
      if (st.tab === 'month') loadPrayerMonth(true);
    } else if (el.id === 'pt-madhab') {
      setLocationPrefs({ madhab: el.value });
      st.monthStatus = 'idle';
      loadPrayerDay(true);
      if (st.tab === 'month') loadPrayerMonth(true);
    }
  });
}
