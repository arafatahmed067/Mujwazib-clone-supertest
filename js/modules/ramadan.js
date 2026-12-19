/* ==========================================================================
   MUWAZIB 0.20.0 — Ramadan Timetable Module (#ramadan)
   Powered by UmmahAPI /api/ramadan with local offline caching.
   Distinguishes Suhoor end (Fajr) clearly from Sunrise and Moon-sighting rules.
   Designed to stay cleanly compatible with a future dedicated Ramadan mode.
   ========================================================================== */
import { getRamadanTimetable } from '../services/ummah-api.js';
import { getLocationPrefs } from '../services/location.js';
import { num } from './salah.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const st = {
  year: new Date().getFullYear(),
  status: 'idle',
  data: null,
  error: '',
  cached: false,
  offline: false,
};

let ctxRef = null;

function paint() {
  const root = document.getElementById('rm-root');
  if (root && ctxRef) root.innerHTML = innerView(ctxRef);
}

async function fetchYear(year, force = false) {
  const loc = getLocationPrefs();
  st.year = year;
  st.status = 'loading';
  st.error = '';
  paint();
  const res = await getRamadanTimetable({ lat: loc.lat, lng: loc.lng, year, method: loc.method, madhab: loc.madhab }, { force });
  if (st.year !== year) return;
  if (res.ok && res.data && Array.isArray(res.data.days)) {
    st.data = res.data;
    st.cached = !!res.cached;
    st.offline = !!res.offline;
    st.status = 'ok';
  } else {
    st.data = null;
    st.status = 'error';
    st.error = res.offline
      ? 'You are offline and this Ramadan timetable is not cached yet.'
      : 'Could not load Ramadan timetable right now.';
  }
  paint();
}

function innerView(ctx) {
  const { lang } = ctx;
  const isBn = lang === 'bn';
  const loc = getLocationPrefs();
  const locName = isBn ? (loc.nameBn || loc.name) : loc.name;
  const curY = new Date().getFullYear();
  const years = [curY, curY + 1];

  const topBar = `<div class="rm-bar">
    <div>
      <h1>${isBn ? 'রমজানের সময়সূচি' : 'Ramadan Timetable'}</h1>
      <p class="muted">${esc(locName)} · ${esc(loc.method)} · ${esc(loc.madhab)}</p>
    </div>
    <div class="rm-years" role="group" aria-label="Year">
      ${years.map((y) => `<button type="button" class="rd-btn rd-btn-sm${st.year === y ? ' rd-btn-primary' : ' rd-btn-ghost'}" data-rm="year" data-y="${y}">${num(lang, y)}</button>`).join('')}
      <button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" data-rm="refresh">${isBn ? 'রিফ্রেশ' : 'Refresh'}</button>
    </div>
  </div>`;

  if (st.status === 'idle') fetchYear(st.year);
  if (st.status === 'loading' && !st.data) {
    return `${topBar}<p class="rd-status" role="status">${isBn ? 'রমজানের সময়সূচি লোড হচ্ছে…' : 'Loading Ramadan timetable…'}</p>`;
  }
  if (st.status === 'error' && !st.data) {
    return `${topBar}<div class="rd-error" role="alert"><p>${esc(st.error)}</p><button type="button" class="rd-btn" data-rm="refresh">${isBn ? 'আবার চেষ্টা করুন' : 'Retry'}</button></div>`;
  }

  const d = st.data;
  if (!d) return topBar;

  const todayIso = new Date().toISOString().slice(0, 10);
  const todayRow = d.days.find((x) => x.date === todayIso);
  const startDate = new Date(d.ramadan_start + 'T00:00:00');
  const diffDays = Math.ceil((startDate.getTime() - Date.now()) / 86400_000);

  const hero = `<section class="rm-hero">
    <div>
      <span class="rd-kicker">${esc(isBn ? `হিজরি ${num('bn', d.hijri_year)}` : `${d.hijri_year} AH`)} · ${esc(d.calendar || 'Umm al-Qura')}</span>
      <h2>${todayRow
        ? (isBn ? `রমজান দিন ${num('bn', todayRow.day)}` : `Ramadan Day ${todayRow.day}`)
        : diffDays > 0
          ? (isBn ? `রমজান শুরু হতে ${num('bn', diffDays)} দিন বাকি` : `${diffDays} days until Ramadan`)
          : (isBn ? `${esc(d.ramadan_start)} – ${esc(d.ramadan_end)}` : `${d.ramadan_start} – ${d.ramadan_end}`)}</h2>
      <p class="muted">${esc(d.ramadan_start)} — ${esc(d.ramadan_end)} · ${num(lang, d.total_days)} ${isBn ? 'দিন' : 'days'}${st.offline ? (isBn ? ' · অফলাইন ক্যাশ' : ' · Offline cache') : ''}</p>
    </div>
    ${todayRow ? `<div class="rm-today-times">
      <div><small>${isBn ? 'সাহরি শেষ (ফজর)' : 'Suhoor Ends (Fajr)'}</small><b>${esc(todayRow.suhoor_ends)}</b></div>
      <div><small>${isBn ? 'ইফতার (মাগরিব)' : 'Iftar (Maghrib)'}</small><b>${esc(todayRow.iftar)}</b></div>
    </div>` : ''}
  </section>`;

  const notice = `<p class="muted rm-notice">${isBn
    ? 'গুরুত্বপূর্ণ নোট: ফজরের ওয়াক্ত শুরু হলেই সাহরির সময় শেষ হয় — সূর্যোদয়ের আগে নয়। অনেক স্থানে সতর্কতামূলক ইমসাক (ফজরের ~১০ মিনিট আগে) রাখা হয়। চাঁদ দেখা সাপেক্ষে প্রকৃত তারিখ ১–২ দিন পরিবর্তন হতে পারে।'
    : 'Important: The fasting deadline (Suhoor end) is Fajr, clearly distinct from Sunrise. Some communities stop eating slightly earlier as a precaution (Imsak). Actual Ramadan start/end dates depend on local moon sighting and may vary by 1–2 days.'}</p>`;

  const table = `<div class="pt-table-wrap">
    <table class="pt-table rm-table">
      <thead>
        <tr>
          <th>${isBn ? 'দিন' : 'Day'}</th>
          <th>${isBn ? 'তারিখ' : 'Date'}</th>
          <th>${isBn ? 'সাহরি (ফজর)' : 'Suhoor / Fajr'}</th>
          <th>${isBn ? 'সূর্যোদয়' : 'Sunrise'}</th>
          <th>${isBn ? 'যোহর' : 'Dhuhr'}</th>
          <th>${isBn ? 'আসর' : 'Asr'}</th>
          <th>${isBn ? 'ইফতার (মাগরিব)' : 'Iftar / Maghrib'}</th>
          <th>${isBn ? 'ইশা' : 'Isha'}</th>
        </tr>
      </thead>
      <tbody>
        ${d.days.map((row) => `<tr class="${row.date === todayIso ? 'is-today' : ''}">
          <td><b>${num(lang, row.day)}</b></td>
          <td>${esc(row.date)} <small>${esc(String(row.day_name || '').slice(0, 3))}</small></td>
          <td><b>${esc(row.suhoor_ends || row.fajr)}</b></td>
          <td>${esc(row.sunrise)}</td>
          <td>${esc(row.dhuhr)}</td>
          <td>${esc(row.asr)}</td>
          <td><b>${esc(row.iftar || row.maghrib)}</b></td>
          <td>${esc(row.isha)}</td>
        </tr>`).join('')}
      </tbody>
    </table>
  </div>`;

  return `${topBar}${hero}${notice}${table}`;
}

export function ramadanView(ctx) {
  ctxRef = ctx;
  return `<div id="rm-root">${innerView(ctx)}</div>`;
}

let bound = false;
export function ramadanInit() {
  if (bound) return;
  bound = true;
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-rm]');
    if (!b) return;
    if (b.dataset.rm === 'year') fetchYear(Number(b.dataset.y));
    else if (b.dataset.rm === 'refresh') fetchYear(st.year, true);
  });
}
