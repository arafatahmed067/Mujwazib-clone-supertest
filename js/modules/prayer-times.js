/* ==========================================================================
   MUWAZIB 0.20.0 — Prayer Times & Qibla Compass (UmmahAPI + Offline Math)
   Separate from #salah completion tracker/heatmap (never merged or replaced).
   - Daily & Monthly prayer timetable with method & Hanafi/Shafi Asr selection
   - Next prayer live countdown (timezone-aware via prayer_datetimes)
   - Precision Qibla compass with DeviceOrientation support & honest fallback
   - Full offline caching + manual location & GPS permission handling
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
  imsak: { en: 'Imsak (precaution)', bn: 'ইমসাক (সতর্কতা)' },
  fajr: { en: 'Fajr', bn: 'ফজর' },
  sunrise: { en: 'Sunrise', bn: 'সূর্যোদয়' },
  dhuhr: { en: 'Dhuhr', bn: 'যোহর' },
  asr: { en: 'Asr', bn: 'আসর' },
  maghrib: { en: 'Maghrib', bn: 'মাগরিব' },
  isha: { en: 'Isha', bn: 'ইশা' },
};

const st = {
  tab: 'today', // 'today' | 'month' | 'qibla'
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
  heading: null,      // live magnetic/compass heading in degrees (0=N)
  sensorState: 'idle', // 'idle' | 'active' | 'denied' | 'unsupported'
  tickTimer: null,
  onChange: () => {},
  lang: 'en',
};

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

function handleOrientation(e) {
  let heading = null;
  if (typeof e.webkitCompassHeading === 'number' && Number.isFinite(e.webkitCompassHeading)) {
    heading = e.webkitCompassHeading;
  } else if (typeof e.alpha === 'number' && Number.isFinite(e.alpha)) {
    heading = (360 - e.alpha) % 360;
  }
  if (heading === null) return;
  st.heading = heading;
  st.sensorState = 'active';
  const loc = getLocationPrefs();
  const q = st.qiblaApi || calculateQibla(loc.lat, loc.lng);
  const needle = document.getElementById('qb-needle');
  const dial = document.getElementById('qb-dial');
  const readout = document.getElementById('qb-live-head');
  if (dial) dial.style.transform = `rotate(${-heading}deg)`;
  if (needle) needle.style.transform = `rotate(${q.qibla_direction - heading}deg)`;
  if (readout) readout.textContent = `${Math.round(heading)}°`;
}

async function enableCompass() {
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
    window.addEventListener('deviceorientationabsolute', handleOrientation, true);
    window.addEventListener('deviceorientation', handleOrientation, true);
    st.sensorState = 'active';
    st.onChange();
  } catch {
    st.sensorState = 'denied';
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
  const rows = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
  return `<div class="pt-next-card">
    <div>
      <small class="muted">${isBn ? 'পরবর্তী ওয়াক্ত' : 'Next Prayer'} · ${esc(st.dayData.timezone || '')}</small>
      <h3>${nxt ? `${esc(PRAYER_LABELS[nxt.next.key]?.[isBn ? 'bn' : 'en'])} — ${esc(nxt.next.time)}` : '—'}</h3>
    </div>
    <div class="pt-cd-box">
      <span class="pt-cd-big" id="pt-countdown">${nxt ? formatCountdown(nxt.diffSec) : '--:--:--'}</span>
      <small class="muted">${st.dayOffline ? (isBn ? 'অফলাইন ক্যাশ' : 'Offline cache') : st.dayCached ? (isBn ? 'ক্যাশ' : 'Cached') : (isBn ? 'লাইভ' : 'Live')}</small>
    </div>
  </div>
  <ul class="pt-list">
    ${rows.map((k) => {
      const isNext = nxt?.next?.key === k;
      return `<li class="${isNext ? 'is-next' : ''}"><span>${esc(PRAYER_LABELS[k][isBn ? 'bn' : 'en'])}</span><b>${esc(pt[k] || '—')}</b></li>`;
    }).join('')}
  </ul>
  <p class="muted pt-note">${isBn
    ? `সতর্কতা: ইমসাক ${esc(pt.imsak || '—')} (ফজরের প্রায় ১০ মিনিট আগে)। নামাজ ট্র্যাকার ও হিটম্যাপ "সালাহ" পাতায় আলাদাভাবে সংরক্ষিত আছে।`
    : `Precautionary Imsak: ${esc(pt.imsak || '—')} (approx. 10 min before Fajr). Astronomical estimates may vary slightly from local mosque times. Prayer completion tracking remains separate in the Salah tab.`}</p>`;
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

function qiblaTab(isBn) {
  const loc = getLocationPrefs();
  const q = st.qiblaApi || calculateQibla(loc.lat, loc.lng);
  const deg = q.qibla_direction;
  const liveActive = st.sensorState === 'active' && st.heading !== null;
  const needleRot = liveActive ? deg - st.heading : deg;
  const dialRot = liveActive ? -st.heading : 0;

  return `<div class="qb-wrap">
    <div class="qb-compass-box">
      <svg class="qb-svg" viewBox="0 0 240 240" role="img" aria-label="Qibla direction ${deg} degrees ${q.compass_bearing}">
        <circle cx="120" cy="120" r="108" class="qb-ring" />
        <g id="qb-dial" style="transform-origin:120px 120px;transform:rotate(${dialRot}deg);transition:transform 180ms ease-out">
          <text x="120" y="30" text-anchor="middle" class="qb-cardinal qb-n">N</text>
          <text x="212" y="125" text-anchor="middle" class="qb-cardinal">E</text>
          <text x="120" y="220" text-anchor="middle" class="qb-cardinal">S</text>
          <text x="28" y="125" text-anchor="middle" class="qb-cardinal">W</text>
          <circle cx="120" cy="120" r="82" class="qb-inner" />
        </g>
        <g id="qb-needle" style="transform-origin:120px 120px;transform:rotate(${needleRot}deg);transition:transform 180ms ease-out">
          <polygon points="120,38 111,122 120,114 129,122" class="qb-arrow" />
          <circle cx="120" cy="36" r="5" class="qb-kaaba-dot" />
          <circle cx="120" cy="120" r="6" class="qb-center" />
        </g>
      </svg>
    </div>
    <div class="qb-info">
      <h3>${deg.toFixed(1)}° <span class="muted">(${esc(q.compass_bearing)})</span></h3>
      <p class="muted">${isBn ? `মক্কার কাবা শরীফ থেকে দূরত্ব: ${num('bn', Math.round(q.distance_km))} কি.মি.` : `Distance to Kaaba: ${Math.round(q.distance_km).toLocaleString()} km`}</p>
      <div class="qb-sensor-row">
        <button type="button" class="rd-btn rd-btn-sm" data-pt="compass">${liveActive ? (isBn ? `লাইভ কম্পাস চালু` : 'Live Compass Active') : (isBn ? 'ডিভাইস কম্পাস চালু করুন' : 'Enable Device Compass')}</button>
        ${liveActive ? `<span class="muted">${isBn ? 'বর্তমান দিক' : 'Heading'}: <b id="qb-live-head">${Math.round(st.heading)}°</b></span>` : ''}
      </div>
      ${st.sensorState === 'unsupported' ? `<p class="qr-warn">${isBn ? 'এই ডিভাইসে কম্পাস সেন্সর পাওয়া যায়নি। ম্যানুয়ালি উত্তর দিক থেকে ঘড়ির কাঁটার দিকে ' + deg.toFixed(1) + '° ঘুরিয়ে নিন।' : `Device compass sensor is unavailable here. Manually face ${deg.toFixed(1)}° clockwise from True North (${q.compass_bearing}).`}</p>` : ''}
      ${st.sensorState === 'denied' ? `<p class="qr-warn">${isBn ? 'কম্পাস অনুমতি দেওয়া হয়নি। ম্যানুয়াল কোণ ব্যবহার করুন।' : `Motion sensor permission was declined. Use the manual true-north bearing (${deg.toFixed(1)}° ${q.compass_bearing}).`}</p>` : ''}
      <p class="muted pt-note">${isBn
        ? 'সঠিক নির্দেশনার জন্য: কম্পাস ব্যবহারের আগে ফোনটি বাতাসে ৮-এর আকারে ঘোরান ও চুম্বকীয় বস্তু থেকে দূরে রাখুন। এটি ভৌগোলিক উত্তর (True North) ভিত্তিক হিসাব।'
        : 'Bearing is computed from True North (geographic north), not magnetic north. If using the live compass, move your device in a figure-8 to calibrate away from metal/magnets. Do not rely on live sensor readings if unavailable.'}</p>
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

  return `<section class="pt-panel" id="pt-panel" aria-label="${isBn ? 'নামাজের সময় ও কিবলা' : 'Prayer Times & Qibla'}">
    <div class="pt-head">
      <div>
        <h2>${isBn ? 'নামাজের সময়সূচি ও কিবলা' : 'Prayer Times & Qibla'}</h2>
        <p class="muted">${esc(isBn ? (loc.nameBn || loc.name) : loc.name)} · ${esc(loc.method)} · ${esc(loc.madhab)}</p>
      </div>
      <div class="pt-head-acts">
        <button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-pt="toggle-set" aria-expanded="${st.settingsOpen}">${isBn ? 'অবস্থান / পদ্ধতি' : 'Location'}</button>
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
        st.locMsg = st.lang === 'bn' ? 'অবস্থান আপডেট হয়েছে।' : 'Location updated.';
        loadPrayerDay(true);
        loadQiblaApi();
      } catch (err) {
        st.locMsg = err.message === 'denied'
          ? (st.lang === 'bn' ? 'অবস্থানের অনুমতি দেওয়া হয়নি। নিচে থেকে শহর বেছে নিন।' : 'Location permission denied. Choose a city manually.')
          : (st.lang === 'bn' ? 'অবস্থান পাওয়া যায়নি। ম্যানুয়ালি শহর নির্বাচন করুন।' : 'Could not determine location. Please select a city manually.');
      } finally {
        st.locBusy = false;
        st.onChange();
      }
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
